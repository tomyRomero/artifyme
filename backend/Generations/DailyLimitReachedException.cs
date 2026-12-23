namespace ArtifyMe.Generations;

public class DailyLimitReachedException : Exception
{
    public TimeSpan RetryAfter { get; }

    // The message ends with the wait: "Try again" becomes "Try again in 4 hours."
    public DailyLimitReachedException(string message, TimeSpan retryAfter) : base($"{message} in {InWords(retryAfter)}.")
    {
        RetryAfter = retryAfter;
    }

    private static string InWords(TimeSpan wait) => wait switch
    {
        { TotalMinutes: <= 1 } => "a minute",
        { TotalMinutes: <= 60 } => $"{Math.Ceiling(wait.TotalMinutes)} minutes",
        _ => $"{Math.Ceiling(wait.TotalHours)} hours",
    };
}
