namespace ArtifyMe.Auth;

public interface ISessionRepository
{
    Task<Session?> FindActiveAsync(Guid id, int ownerId);

    Task<List<Session>> ListActiveAsync(int ownerId);

    Task<RefreshToken?> FindTokenAsync(string tokenHash);

    // Ends the install's earlier session, if it has one
    Task CreateAsync(Session session, RefreshToken firstToken);

    Task RevokeAsync(Session session, DateTime now);

    // A phone has one token; it moves to whichever session signed in there last
    Task SetPushTokenAsync(Session session, string? pushToken);

    Task<List<string>> ListPushTokensAsync(int ownerId);

    Task ForgetPushTokensAsync(IReadOnlyCollection<string> pushTokens);

    // False on a concurrency conflict; nothing is saved. With a new token, a save that went through
    // although its answer was lost is found by that token.
    Task<bool> TrySaveAsync(RefreshToken? newToken = null);
}
