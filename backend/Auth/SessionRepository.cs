using ArtifyMe.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace ArtifyMe.Auth;

public class SessionRepository : ISessionRepository
{
    private const int MaxCreateAttempts = 3;

    private readonly ApplicationDbContext _context;

    public SessionRepository(ApplicationDbContext context)
    {
        _context = context;
    }

    public Task<Session?> FindActiveAsync(Guid id, int ownerId) =>
        _context.Sessions.FirstOrDefaultAsync(s => s.Id == id && s.UserId == ownerId && s.RevokedAt == null);

    public Task<List<Session>> ListActiveAsync(int ownerId) =>
        _context.Sessions
            .Where(s => s.UserId == ownerId && s.RevokedAt == null)
            .OrderByDescending(s => s.LastSeenAt)
            .ToListAsync();

    public Task<RefreshToken?> FindTokenAsync(string tokenHash) =>
        _context.RefreshTokens.Include(t => t.Session).Include(t => t.ReplacedBy).FirstOrDefaultAsync(t => t.TokenHash == tokenHash);

    public async Task CreateAsync(Session session, RefreshToken firstToken)
    {
        _context.Sessions.Add(session);
        _context.RefreshTokens.Add(firstToken);
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                await _context.Database.CreateExecutionStrategy().ExecuteInTransactionAsync(
                    async () =>
                    {
                        // First, because the database allows one active session per install
                        await RevokeByInstallAsync(session.UserId, session.InstallId, session.CreatedAt);
                        await _context.SaveChangesAsync(acceptAllChangesOnSuccess: false);
                    },
                    () => _context.Sessions.AnyAsync(s => s.Id == session.Id));
                _context.ChangeTracker.AcceptAllChanges();
                return;
            }
            catch (DbUpdateException) when (attempt < MaxCreateAttempts)
            {
                // Another sign-in on the same install was saved in between
            }
        }
    }

    private async Task RevokeByInstallAsync(int ownerId, string installId, DateTime now)
    {
        var sessions = _context.Sessions.Where(s => s.UserId == ownerId && s.InstallId == installId && s.RevokedAt == null);
        await _context.RefreshTokens
            .Where(t => t.RevokedAt == null && sessions.Any(s => s.Id == t.SessionId))
            .ExecuteUpdateAsync(t => t.SetProperty(x => x.RevokedAt, now));
        await sessions.ExecuteUpdateAsync(s => s
            .SetProperty(x => x.RevokedAt, now)
            .SetProperty(x => x.PushToken, (string?)null));
    }

    public async Task RevokeAsync(Session session, DateTime now)
    {
        session.RevokedAt ??= now;
        session.PushToken = null;
        var liveTokens = await _context.RefreshTokens
            .Where(t => t.SessionId == session.Id && t.RevokedAt == null)
            .ToListAsync();
        foreach (var token in liveTokens)
            token.RevokedAt = now;
    }

    public async Task SetPushTokenAsync(Session session, string? pushToken)
    {
        if (pushToken is not null)
        {
            await _context.Sessions
                .Where(s => s.PushToken == pushToken && s.Id != session.Id)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.PushToken, (string?)null));
        }
        session.PushToken = pushToken;
        await _context.SaveChangesAsync();
    }

    public Task<List<string>> ListPushTokensAsync(int ownerId) =>
        _context.Sessions
            .Where(s => s.UserId == ownerId && s.RevokedAt == null && s.PushToken != null)
            .Select(s => s.PushToken!)
            .ToListAsync();

    public Task ForgetPushTokensAsync(IReadOnlyCollection<string> pushTokens) =>
        _context.Sessions
            .Where(s => s.PushToken != null && pushTokens.Contains(s.PushToken))
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.PushToken, (string?)null));

    public async Task<bool> TrySaveAsync(RefreshToken? newToken = null)
    {
        try
        {
            await _context.SaveChangesAsync();
            return true;
        }
        catch (Exception e) when (e is DbUpdateException or RetryLimitExceededException)
        {
            _context.ChangeTracker.Clear();
            if (newToken is not null && await _context.RefreshTokens.AnyAsync(t => t.TokenHash == newToken.TokenHash))
                return true;
            if (e is DbUpdateConcurrencyException)
                return false;
            throw;
        }
    }
}
