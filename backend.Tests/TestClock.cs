namespace ArtifyMe.Tests;

// The real time until a test stops it or moves it forward
public class TestClock : TimeProvider
{
    private DateTimeOffset? _stoppedAt;
    private TimeSpan _ahead;

    public override DateTimeOffset GetUtcNow() => (_stoppedAt ?? base.GetUtcNow()) + _ahead;

    public void Stop() => _stoppedAt = base.GetUtcNow();

    public void Advance(TimeSpan time) => _ahead += time;
}
