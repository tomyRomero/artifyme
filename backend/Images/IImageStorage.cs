namespace ArtifyMe.Images;

public interface IImageStorage
{
    Task<string> SaveAsync(int ownerId, byte[] content, string extension);

    // Null when there's no such image
    Task<byte[]?> ReadAsync(string key);

    Task<string> GetUrlAsync(string key, TimeSpan lifetime);

    Task DeleteAsync(string key);

    Task DeleteOwnerFolderAsync(int ownerId);
}
