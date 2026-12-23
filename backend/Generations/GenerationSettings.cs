namespace ArtifyMe.Generations;

public class GenerationSettings
{
    public TimeSpan PollInterval { get; set; } = TimeSpan.FromSeconds(1);

    // For one job, counted from when the image service took it
    public TimeSpan Timeout { get; set; } = TimeSpan.FromMinutes(15);

    // With the waits between them, about seven minutes or more
    public int MaxAttempts { get; set; } = 12;

    // Safe to leave on in every instance
    public bool WorkerEnabled { get; set; } = true;
}
