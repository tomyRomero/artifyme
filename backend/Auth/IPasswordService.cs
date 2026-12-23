using ArtifyMe.Users;
using Microsoft.AspNetCore.Identity;

namespace ArtifyMe.Auth;

public interface IPasswordService
{
    string HashPassword(string password);

    // Fails for no user too, and takes as long as a wrong password
    PasswordVerificationResult VerifyPassword(User? user, string password);
}
