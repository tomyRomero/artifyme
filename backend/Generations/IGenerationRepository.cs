using ArtifyMe.Artworks;

namespace ArtifyMe.Generations;

public interface IGenerationRepository
{
    Task<Generation?> FindByIdAsync(Guid id, int ownerId);

    Task<Generation?> FindByIdAsync(Guid id);

    // Without the strokes, which can be large; the app asks every second or so
    Task<GenerationView?> FindViewAsync(Guid id, int ownerId);

    Task<GenerationView?> FindActiveViewAsync(int ownerId);

    Task<List<Guid>> ListActiveIdsAsync();

    // When the nth newest was started, of the owner's or of everyone's. Null when there are fewer.
    Task<DateTime?> FindStartOfNthNewestAsync(int n, int? ownerId = null);

    // Both saves throw a DbUpdateException only when nothing was saved. Any other exception leaves
    // that unknown, and then no image may be deleted.

    // False when the owner already has a generation in progress
    Task<bool> TryInsertAsync(Generation generation);

    // False on a concurrency conflict or when the generation is gone; nothing is saved
    Task<bool> TrySaveAsync(Generation generation, Artwork? createdArtwork = null);
}
