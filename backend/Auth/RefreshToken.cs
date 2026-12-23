using System.ComponentModel.DataAnnotations;

namespace ArtifyMe.Auth;

// Refresh tokens rotate: each refresh revokes the token and points it at its replacement
public class RefreshToken
{
    [Key]
    public long Id { get; set; }

    public Guid SessionId { get; set; }
    public Session Session { get; set; } = null!;

    [Required]
    [StringLength(64)]
    public string TokenHash { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; }
    public DateTime ExpiresAt { get; set; }

    // Concurrency check: when two refreshes race with one token, one is refused
    [ConcurrencyCheck]
    public DateTime? RevokedAt { get; set; }

    // Set by a refresh, and set again when the phone had to repeat it
    public long? ReplacedById { get; set; }
    public RefreshToken? ReplacedBy { get; set; }
}
