namespace ArtifyMe.Users;

// How many accounts one caller may make in 24 hours, from the first one on. ASP.NET's own limiter
// would do, but in .NET 10 it always gives the whole 24 hours as the wait.
public class NewAccountLimit
{
    private static readonly TimeSpan Window = TimeSpan.FromHours(24);

    private readonly int _perDay;
    private readonly TimeProvider _time;
    private readonly Dictionary<string, (DateTimeOffset EndsAt, int Accounts)> _callers = [];

    public NewAccountLimit(int perDay, TimeProvider time)
    {
        _perDay = perDay;
        _time = time;
    }

    // Counts one more account, or returns how long the caller has to wait
    public TimeSpan? Take(string caller)
    {
        lock (_callers)
        {
            var now = _time.GetUtcNow();
            foreach (var (other, window) in _callers)
            {
                if (window.EndsAt <= now)
                    _callers.Remove(other);
            }

            var (endsAt, accounts) = _callers.GetValueOrDefault(caller, (now + Window, 0));
            if (accounts >= _perDay)
                return endsAt - now;
            _callers[caller] = (endsAt, accounts + 1);
            return null;
        }
    }
}
