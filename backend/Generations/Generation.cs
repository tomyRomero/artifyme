using System.ComponentModel.DataAnnotations;
using ArtifyMe.Artworks;

namespace ArtifyMe.Generations;

public class Generation
{
    [Key]
    public Guid Id { get; set; } = Guid.NewGuid();

    public int UserId { get; set; }

    // The artwork being redrawn, or the one created when a new drawing succeeds. Not a foreign
    // key: an artwork deleted mid-generation is handled when the result arrives.
    [StringLength(64)]
    public string? ArtworkId { get; set; }

    [Required]
    [StringLength(100)]
    public string Title { get; set; } = string.Empty;

    // The user's words, which become the artwork's description
    [Required]
    [StringLength(500)]
    public string Description { get; set; } = string.Empty;

    // The artwork's words when its redraw started, to tell whether they were edited since
    [StringLength(100)]
    public string? TitleBefore { get; set; }

    [StringLength(500)]
    public string? DescriptionBefore { get; set; }

    [StringLength(32)]
    public string? Style { get; set; }

    // The description and the style's words, as the artwork's "how it was made" shows them
    [Required]
    [StringLength(1000)]
    public string Prompt { get; set; } = string.Empty;

    // Only until it finishes; the artwork has its own copy
    public ICollection<PathData> Paths { get; set; } = new List<PathData>();

    [Required]
    [StringLength(255)]
    public string SketchImage { get; set; } = string.Empty;

    // How often it was sent to the image service, busy answers aside, and when to try next
    public int Attempts { get; set; }
    public DateTime? RetryAt { get; set; }

    // When the service took it. Null until then, and again when the service loses it.
    public DateTime? SentAt { get; set; }

    public GenerationStatus Status { get; set; } = GenerationStatus.Queued;
    public GenerationError? Error { get; set; }

    public int Step { get; set; }
    public int TotalSteps { get; set; }
    public int? Position { get; set; }
    public long? Seed { get; set; }

    // The latest step as a small WebP, while it runs
    public byte[]? Preview { get; set; }

    [StringLength(100)]
    public string? Model { get; set; }

    [StringLength(20)]
    public string? Device { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public DateTime? StartedAt { get; set; }
    public DateTime? CompletedAt { get; set; }

    // Concurrency token: when a cancel and a result race, one is refused
    public Guid Version { get; set; } = Guid.NewGuid();

    public bool IsActive => Status is GenerationStatus.Queued or GenerationStatus.Running;

    public void Touch(DateTime now)
    {
        UpdatedAt = now;
        Version = Guid.NewGuid();
    }

    public void Finish(GenerationStatus status, GenerationError? error, DateTime now)
    {
        Status = status;
        Error = error;
        Position = null;
        Preview = null;
        Paths.Clear();
        CompletedAt = now;
        Touch(now);
    }
}

public enum GenerationStatus
{
    Queued,
    Running,
    Succeeded,
    Failed,
    Cancelled
}

public enum GenerationError
{
    Filtered,
    GenerationFailed,
    // Every attempt was used up, or the job ran past the time limit
    Interrupted
}
