using System.Threading.RateLimiting;
using ArtifyMe.Artworks;
using ArtifyMe.Auth;
using ArtifyMe.Generations;
using ArtifyMe.Images;
using Microsoft.AspNetCore.Identity;

namespace ArtifyMe.Users;

public class UserService
{
    private readonly UserRepository _users;
    private readonly PasswordService _passwords;
    private readonly IArtworkRepository _artworks;
    private readonly GenerationService _generations;
    private readonly IImageStorage _imageStorage;
    private readonly PartitionedRateLimiter<string> _newAccounts;
    private readonly TimeProvider _time;
    private readonly ILogger<UserService> _logger;

    public UserService(UserRepository users, PasswordService passwords, IArtworkRepository artworks,
        GenerationService generations, IImageStorage imageStorage, PartitionedRateLimiter<string> newAccounts,
        TimeProvider time, ILogger<UserService> logger)
    {
        _users = users;
        _passwords = passwords;
        _artworks = artworks;
        _generations = generations;
        _imageStorage = imageStorage;
        _newAccounts = newAccounts;
        _time = time;
        _logger = logger;
    }

    public async Task<UserProfile> RegisterAsync(RegisterRequest request, string caller)
    {
        var email = EmailNormalizer.Normalize(request.Email);
        if (await _users.GetUserByEmailAsync(email) is not null)
            throw new EmailAlreadyRegisteredException();

        using var permit = _newAccounts.AttemptAcquire(caller);
        if (!permit.IsAcquired)
        {
            permit.TryGetMetadata(MetadataName.RetryAfter, out var wait);
            throw new DailyLimitReachedException("Too many accounts were made from your network today. Try again tomorrow.", wait);
        }

        var user = new User
        {
            FirstName = request.FirstName!.Trim(),
            LastName = request.LastName!.Trim(),
            Email = email,
            PasswordHash = _passwords.HashPassword(request.Password!),
            CreatedAt = _time.GetUtcNow().UtcDateTime,
        };
        // Someone else can register the email after the check above
        if (!await _users.TryAddUserAsync(user))
            throw new EmailAlreadyRegisteredException();
        return ToProfile(user);
    }

    public async Task<UserProfile?> GetProfileAsync(int userId)
    {
        var user = await _users.GetUserByIdAsync(userId);
        return user is null ? null : ToProfile(user);
    }

    public async Task<AccountDeletion> DeleteAccountAsync(int userId, string password)
    {
        var user = await _users.GetUserByIdAsync(userId);
        if (user is null)
            return AccountDeletion.NoAccount;

        if (_passwords.VerifyPassword(user, password) == PasswordVerificationResult.Failed)
            return AccountDeletion.WrongPassword;

        // Stop any generation in progress first
        if (await _generations.GetActiveAsync(userId) is { } active)
            await _generations.CancelAsync(active.Id, userId);

        // Older images aren't in the user's folder
        var imageKeys = await _artworks.GetImageKeysAsync(userId);

        // Artworks, generations and sessions cascade with the user
        await _users.DeleteUserAsync(userId);

        await _imageStorage.DeleteQuietlyAsync(imageKeys, _logger);
        try
        {
            await _imageStorage.DeleteOwnerFolderAsync(userId);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not delete the image folder of deleted account {UserId}", userId);
        }

        return AccountDeletion.Deleted;
    }

    private static UserProfile ToProfile(User user) => new()
    {
        UserId = user.UserId,
        Email = user.Email,
        FirstName = user.FirstName,
        LastName = user.LastName,
        CreatedAt = user.CreatedAt,
    };
}
