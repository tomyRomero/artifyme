using System.Linq.Expressions;
using ArtifyMe.Artworks;
using ArtifyMe.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace ArtifyMe.Generations;

public class GenerationRepository : IGenerationRepository
{
    // The unique index's filter, which lets the queries use it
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

    public Task<DateTime?> FindStartOfNthNewestAsync(int n, int? ownerId = null)
    {
        // Generations go with their account, and must still count for everyone
        var starts = ownerId is null
            ? _context.GenerationStarts.Select(s => s.StartedAt)
            : _context.Generations.Where(g => g.UserId == ownerId).Select(g => g.CreatedAt);
        return starts.OrderDescending().Skip(n - 1).Select(start => (DateTime?)start).FirstOrDefaultAsync();
    }

    public async Task<bool> TryInsertAsync(Generation generation)
    {
        _context.Generations.Add(generation);
        _context.GenerationStarts.Add(new GenerationStart { StartedAt = generation.CreatedAt });
        try
        {
            // The limit looks back one day
            var dayBefore = generation.CreatedAt.AddDays(-1);
            await _context.GenerationStarts.Where(s => s.StartedAt < dayBefore).ExecuteDeleteAsync();
            await _context.SaveChangesAsync();
            return true;
        }
        catch (Exception e) when (e is DbUpdateException or RetryLimitExceededException)
        {
            _context.ChangeTracker.Clear();
            // It can be there although the answer was lost
            if (await FindByIdAsync(generation.Id) is not null)
                return true;
            if (await FindActiveViewAsync(generation.UserId) is not null)
                return false;
            throw new DbUpdateException("The generation wasn't saved.", e);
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
        catch (Exception e) when (e is DbUpdateException or RetryLimitExceededException)
        {
            var storedVersion = await _context.Generations
                .Where(g => g.Id == generation.Id)
                .Select(g => (Guid?)g.Version)
                .FirstOrDefaultAsync();
            if (storedVersion == generation.Version)
            {
                // It was saved, but the answer was lost
                _context.ChangeTracker.AcceptAllChanges();
                return true;
            }

            _context.ChangeTracker.Clear();
            if (storedVersion == versionBefore)
                throw new DbUpdateException("The generation wasn't saved.", e);
            return false;
        }
    }
}
