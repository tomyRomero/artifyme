using System.Linq.Expressions;
using ArtifyMe.Artworks;
using ArtifyMe.Data;
using Microsoft.EntityFrameworkCore;

namespace ArtifyMe.Generations;

public class GenerationRepository : IGenerationRepository
{
    // Matches the unique index's filter so the query can use it
    private static readonly Expression<Func<Generation, bool>> InProgress =
        g => g.Status == GenerationStatus.Queued || g.Status == GenerationStatus.Running;

    private readonly ApplicationDbContext _context;

    public GenerationRepository(ApplicationDbContext context)
    {
        _context = context;
    }

    public Task<Generation?> FindByIdAsync(Guid id, int ownerId) =>
        _context.Generations.FirstOrDefaultAsync(g => g.Id == id && g.UserId == ownerId);

    public Task<Generation?> FindByIdAsync(Guid id) =>
        _context.Generations.FirstOrDefaultAsync(g => g.Id == id);

    public Task<GenerationView?> FindViewAsync(Guid id, int ownerId) =>
        _context.Generations
            .Where(g => g.Id == id && g.UserId == ownerId)
            .Select(GenerationView.FromGeneration)
            .FirstOrDefaultAsync();

    public Task<GenerationView?> FindActiveViewAsync(int ownerId) =>
        _context.Generations
            .Where(InProgress)
            .Where(g => g.UserId == ownerId)
            .Select(GenerationView.FromGeneration)
            .FirstOrDefaultAsync();

    public Task<List<Guid>> ListActiveIdsAsync() =>
        _context.Generations
            .Where(InProgress)
            .OrderBy(g => g.CreatedAt)
            .Select(g => g.Id)
            .ToListAsync();

    public Task<DateTime?> FindStartOfNthNewestAsync(int n, int? ownerId = null) =>
        _context.Generations
            .Where(g => ownerId == null || g.UserId == ownerId)
            .OrderByDescending(g => g.CreatedAt)
            .Skip(n - 1)
            .Select(g => (DateTime?)g.CreatedAt)
            .FirstOrDefaultAsync();

    public async Task<bool> TryInsertAsync(Generation generation)
    {
        _context.Generations.Add(generation);
        try
        {
            await _context.SaveChangesAsync();
            return true;
        }
        catch (DbUpdateException)
        {
            _context.ChangeTracker.Clear();
            // Refused by the unique index, either for another generation or, when a lost answer made
            // the save run twice, for this one
            if (await FindActiveViewAsync(generation.UserId) is { } active)
                return active.Id == generation.Id;
            throw;
        }
    }

    public async Task<bool> TrySaveAsync(Generation generation, Artwork? createdArtwork = null)
    {
        var versionBefore = _context.Entry(generation).OriginalValues.GetValue<Guid>(nameof(Generation.Version));
        if (createdArtwork is not null)
            _context.Artworks.Add(createdArtwork);
        try
        {
            await _context.SaveChangesAsync();
            return true;
        }
        catch (DbUpdateException)
        {
            var storedVersion = await _context.Generations
                .Where(g => g.Id == generation.Id)
                .Select(g => (Guid?)g.Version)
                .FirstOrDefaultAsync();
            if (storedVersion == generation.Version)
            {
                // It was saved, but the answer was lost and the save ran twice
                _context.ChangeTracker.AcceptAllChanges();
                return true;
            }

            _context.ChangeTracker.Clear();
            if (storedVersion == versionBefore)
                throw;
            return false;
        }
    }
}
