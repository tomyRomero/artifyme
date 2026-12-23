using ArtifyMe.Artworks;
using ArtifyMe.Images;
using ArtifyMe.Inference;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ArtifyMe.Generations;

public class GenerationService : IGenerationService
{
    private const int MaxCancelAttempts = 3;

    private readonly IGenerationRepository _generations;
    private readonly IArtworkRepository _artworks;
    private readonly IImageStorage _imageStorage;
    private readonly IInferenceClient _inference;
    private readonly TimeProvider _time;
    private readonly GenerationSettings _settings;
    private readonly ILogger<GenerationService> _logger;

    public GenerationService(IGenerationRepository generations, IArtworkRepository artworks, IImageStorage imageStorage,
        IInferenceClient inference, TimeProvider time, IOptions<GenerationSettings> settings, ILogger<GenerationService> logger)
    {
        _generations = generations;
        _artworks = artworks;
        _imageStorage = imageStorage;
        _inference = inference;
        _time = time;
        _settings = settings.Value;
        _logger = logger;
    }

    public async Task<GenerationView?> StartAsync(GenerationRequest request, int ownerId)
    {
        // The inference service reads PNG, JPEG and WebP
        if (!ImageData.TryParseDataUri(request.Sketch, out var sketch, out var extension) || extension == "gif")
            throw new InvalidArtworkException("The sketch must be a base64 PNG, JPEG or WebP data URI.");
        if (sketch.Length > ArtworkLimits.MaxSketchBytes)
            throw new InvalidArtworkException($"The sketch must be at most {ArtworkLimits.MaxSketchBytes / 1024 / 1024} MB.");
        Strokes.EnsureValid(request.Paths);
        var style = request.Style is null ? null : Styles.Find(request.Style)
            ?? throw new InvalidArtworkException($"There's no style called \"{request.Style}\".");

        if (request.ArtworkId is not null && await _artworks.FindByIdAsync(request.ArtworkId, ownerId) is null)
            return null;

        if (await _generations.FindActiveAsync(ownerId) is { } active)
            throw new GenerationInProgressException(active.Id);
        await EnsureWithinDailyLimitsAsync(ownerId);

        var now = Now();
        var generation = new Generation
        {
            UserId = ownerId,
            ArtworkId = request.ArtworkId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Style = style?.Id,
            Prompt = Styles.Prompt(request.Description.Trim(), style),
            Paths = Strokes.Copy(request.Paths),
            SketchImage = await _imageStorage.SaveAsync(ownerId, sketch, extension),
            // Chosen here: a generation that is sent again must give the same picture
            Seed = request.Seed ?? Random.Shared.NextInt64(uint.MaxValue + 1L),
            CreatedAt = now,
            UpdatedAt = now,
        };

        try
        {
            if (!await _generations.TryInsertAsync(generation))
                throw new GenerationInProgressException((await _generations.FindActiveAsync(ownerId))?.Id);
        }
        catch (Exception e) when (e is GenerationInProgressException or DbUpdateException)
        {
            await _imageStorage.DeleteQuietlyAsync([generation.SketchImage], _logger);
            throw;
        }

        return GenerationView.From(generation);
    }

    public async Task<GenerationView?> GetAsync(Guid id, int ownerId)
    {
        var generation = await _generations.FindByIdAsync(id, ownerId);
        return generation is null ? null : GenerationView.From(generation);
    }

    public async Task<GenerationView?> GetActiveAsync(int ownerId)
    {
        var generation = await _generations.FindActiveAsync(ownerId);
        return generation is null ? null : GenerationView.From(generation);
    }

    public async Task<GenerationView?> CancelAsync(Guid id, int ownerId)
    {
        // A cancel can collide with the worker's progress updates, so re-read and retry
        for (var attempt = 1; ; attempt++)
        {
            var generation = await _generations.FindByIdAsync(id, ownerId);
            if (generation is null || !generation.IsActive)
                return generation is null ? null : GenerationView.From(generation);

            generation.Finish(GenerationStatus.Cancelled, null, Now());
            if (await _generations.TrySaveAsync(generation))
            {
                if (generation.Attempts > 0)
                    await _inference.CancelQuietlyAsync(generation.Id, _logger);
                await _imageStorage.DeleteQuietlyAsync([generation.SketchImage], _logger);
                return GenerationView.From(generation);
            }

            if (attempt == MaxCancelAttempts)
                return await GetAsync(id, ownerId);
        }
    }

    private async Task EnsureWithinDailyLimitsAsync(int ownerId)
    {
        if (await WaitForDailyLimitAsync(_settings.DailyLimitPerPerson, ownerId) is { } wait)
        {
            throw new DailyLimitReachedException(
                $"You've had {_settings.DailyLimitPerPerson} paintings in the last 24 hours. You can start another in {InWords(wait)}.", wait);
        }
        if (await WaitForDailyLimitAsync(_settings.DailyLimit) is { } waitForAll)
        {
            throw new DailyLimitReachedException(
                $"The studio has no paintings left for today. Try again in {InWords(waitForAll)}.", waitForAll);
        }
    }

    // A limit is reached while the generation that many places back is less than a day old
    private async Task<TimeSpan?> WaitForDailyLimitAsync(int limit, int? ownerId = null)
    {
        var oldest = await _generations.FindStartOfNthNewestAsync(limit, ownerId);
        var wait = oldest + TimeSpan.FromDays(1) - Now();
        return wait > TimeSpan.Zero ? wait : null;
    }

    private static string InWords(TimeSpan wait) => wait switch
    {
        { TotalMinutes: <= 1 } => "a minute",
        { TotalMinutes: <= 60 } => $"{Math.Ceiling(wait.TotalMinutes)} minutes",
        _ => $"{Math.Ceiling(wait.TotalHours)} hours",
    };

    private DateTime Now() => _time.GetUtcNow().UtcDateTime;
}
