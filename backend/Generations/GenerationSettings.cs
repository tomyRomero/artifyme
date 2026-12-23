using System.ComponentModel.DataAnnotations;

namespace ArtifyMe.Generations;

public class GenerationSettings
{
    // What both daily limits look back on
    public static readonly TimeSpan DailyLimitWindow = TimeSpan.FromHours(24);

    // How many may be started in that time, whether or not they finish
    [Range(1, int.MaxValue)]
    public int DailyLimitPerPerson { get; set; } = 30;

    [Range(1, int.MaxValue)]
    public int DailyLimit { get; set; } = 500;

    public TimeSpan PollInterval { get; set; } = TimeSpan.FromSeconds(1);

    // For one job, counted from when the image service took it
    public TimeSpan Timeout { get; set; } = TimeSpan.FromMinutes(15);

    // The waits between them add up to about seven minutes
    [Range(1, int.MaxValue)]
    public int MaxAttempts { get; set; } = 12;

    // Safe to leave on in every instance
    public bool WorkerEnabled { get; set; } = true;
}
