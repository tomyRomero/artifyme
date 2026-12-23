using System.Security.Cryptography;
using System.Text;
using ArtifyMe.Users;
using Microsoft.AspNetCore.Identity;

namespace ArtifyMe.Auth;

public class PasswordService
{
    // Checked when there is no PBKDF2 hash to check, so the time taken doesn't tell which emails have an account
    private static readonly string NoOnesHash = new PasswordHasher<User>().HashPassword(null!, Guid.NewGuid().ToString());

    private readonly IPasswordHasher<User> _hasher;

    public PasswordService(IPasswordHasher<User> hasher)
    {
        _hasher = hasher;
    }

    // PBKDF2, with the salt and parameters stored in the hash
    public string HashPassword(string password) => _hasher.HashPassword(null!, password);

    // Fails for no user too, and takes as long as a wrong password. Legacy accounts have an
    // HMAC-SHA512 hash with a separate salt.
    public PasswordVerificationResult VerifyPassword(User? user, string password)
    {
        if (user is { Salt: null or "" })
            return _hasher.VerifyHashedPassword(user, user.PasswordHash!, password);
        if (user is { Salt: { } salt } && VerifyLegacyPassword(password, user.PasswordHash!, salt))
            return PasswordVerificationResult.SuccessRehashNeeded;

        _hasher.VerifyHashedPassword(null!, NoOnesHash, password);
        return PasswordVerificationResult.Failed;
    }

    private static bool VerifyLegacyPassword(string password, string storedHash, string storedSalt)
    {
        using var hmac = new HMACSHA512(Convert.FromBase64String(storedSalt));
        var computedHash = hmac.ComputeHash(Encoding.UTF8.GetBytes(password));
        return CryptographicOperations.FixedTimeEquals(computedHash, Convert.FromBase64String(storedHash));
    }
}
