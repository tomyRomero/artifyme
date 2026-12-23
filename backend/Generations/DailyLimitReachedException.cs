namespace ArtifyMe.Generations;

public class DailyLimitReachedException : Exception
{
    public TimeSpan RetryAfter { get; }

    public DailyLimitReachedException(string message, TimeSpan retryAfter) : base(message)
    {
        RetryAfter = retryAfter;
    }
}
