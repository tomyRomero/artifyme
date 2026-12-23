using ArtifyMe.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace ArtifyMe.Users;

public class UserRepository
{
    private readonly ApplicationDbContext _context;

    public UserRepository(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task<User?> GetUserByIdAsync(int userId)
    {
        return await _context.Users.FindAsync(userId);
    }

    public async Task<User?> GetUserByEmailAsync(string email)
    {
        return await _context.Users
            .FirstOrDefaultAsync(u => u.Email == email);
    }

    // False when the email already has an account
    public async Task<bool> TryAddUserAsync(User user)
    {
        _context.Users.Add(user);
        try
        {
            await _context.SaveChangesAsync();
            return true;
        }
        catch (Exception e) when (e is DbUpdateException or RetryLimitExceededException)
        {
            _context.ChangeTracker.Clear();
            if (await GetUserByEmailAsync(user.Email!) is not { } registered)
                throw;
            if (registered.PasswordHash != user.PasswordHash)
                return false;
            // The hash is salted, so this save made the account. Its answer was lost and it ran twice.
            user.UserId = registered.UserId;
            return true;
        }
    }

    public async Task UpdateUserAsync(User user)
    {
        _context.Users.Update(user);
        await _context.SaveChangesAsync();
    }

    public async Task DeleteUserAsync(int userId)
    {
        var user = await _context.Users.FindAsync(userId);
        if (user != null)
        {
            _context.Users.Remove(user);
            await _context.SaveChangesAsync();
        }
    }
}
