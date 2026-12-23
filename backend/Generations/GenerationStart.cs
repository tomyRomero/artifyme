namespace ArtifyMe.Generations;

// Counts toward the limit for everyone. It names nobody, because it stays when an account is deleted.
public class GenerationStart
{
    public int Id { get; set; }

    public DateTime StartedAt { get; set; }
}
