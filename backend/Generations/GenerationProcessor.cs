using ArtifyMe.Artworks;
using ArtifyMe.Images;
using ArtifyMe.Inference;
using ArtifyMe.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ArtifyMe.Generations;

// Sends a generation to the image service, then follows it until it ends. Sending twice is
// harmless: the service keeps one job per generation id.
public class GenerationProcessor
{
    // How long a worker has to send a generation, or to store its images, before another may try
    private static readonly TimeSpan ClaimLimit = TimeSpan.FromMinutes(1);

    private static readonly TimeSpan LongestWait = TimeSpan.FromMinutes(1);

    private readonly IGenerationRepository _generations;
    private readonly IArtworkRepository _artworks;
    private readonly IImageStorage _imageStorage;
    private readonly IInferenceClient _inference;
    private readonly GenerationNotifier _notifier;
    private readonly TimeProvider _time;
    private readonly GenerationSettings _settings;
    private readonly ILogger<GenerationProcessor> _logger;

    public GenerationProcessor(IGenerationRepository generations, IArtworkRepository artworks, IImageStorage imageStorage,
        IInferenceClient inference, GenerationNotifier notifier, TimeProvider time, IOptions<GenerationSettings> settings,
        ILogger<GenerationProcessor> logger)
    {
        _generations = generations;
        _artworks = artworks;
        _imageStorage = imageStorage;
        _inference = inference;
        _notifier = notifier;
        _time = time;
        _settings = settings.Value;
        _logger = logger;
    }

    public Task<List<Guid>> ListActiveAsync() => _generations.ListActiveIdsAsync();

    public async Task ProcessAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var generation = await _generations.FindByIdAsync(id);
        if (generation is null || !generation.IsActive || generation.RetryAt > Now())
            return;

        if (generation.SentAt is null)
            await SendAsync(generation, cancellationToken);
        else
            await FollowAsync(generation, cancellationToken);
    }

    private async Task SendAsync(Generation generation, CancellationToken cancellationToken)
    {
        generation.Attempts++;
        if (!await TryClaimAsync(generation))
            return;

        try
        {
            var sketch = await _imageStorage.ReadAsync(generation.SketchImage);
            if (sketch is null)
            {
                _logger.LogError("The sketch of generation {GenerationId} is missing", generation.Id);
                await FinishAsync(generation, GenerationStatus.Failed, GenerationError.GenerationFailed);
                return;
            }
            await _inference.SubmitAsync(generation.Id, sketch, generation.Description, Styles.Find(generation.Style)?.Words,
                generation.Seed, cancellationToken);
        }
        catch (InferenceRejectedException e)
        {
            _logger.LogWarning(e, "The image service refused generation {GenerationId}", generation.Id);
            await FinishAsync(generation, GenerationStatus.Failed, GenerationError.GenerationFailed);
            return;
        }
        catch (InferenceBusyException e)
        {
            _logger.LogInformation("The image service is busy, so generation {GenerationId} waits", generation.Id);
            // Its turn will come, however often it has to ask
            generation.Attempts--;
            await RetryLaterAsync(generation, e.RetryAfter);
            return;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            _logger.LogWarning(e, "Couldn't send generation {GenerationId}", generation.Id);
            await RetryLaterAsync(generation);
            return;
        }

        generation.SentAt = Now();
        generation.RetryAt = null;
        await SaveOrStopAsync(generation);
    }

    // Saved before the work: it keeps other workers away, and after a crash RetryAt still comes
    private Task<bool> TryClaimAsync(Generation generation)
    {
        generation.RetryAt = Now() + ClaimLimit;
        generation.Touch(Now());
        return _generations.TrySaveAsync(generation);
    }

    private async Task FollowAsync(Generation generation, CancellationToken cancellationToken)
    {
        InferenceJob? job;
        try
        {
            job = await _inference.GetAsync(generation.Id, cancellationToken);
        }
        catch (InferenceUnavailableException e)
        {
            _logger.LogWarning(e, "Couldn't check generation {GenerationId}", generation.Id);
            await RetryLaterAsync(generation);
            return;
        }

        switch (job?.Status)
        {
            case null:
                _logger.LogWarning("The image service no longer knows generation {GenerationId}", generation.Id);
                await RetryLaterAsync(generation);
                break;
            case InferenceJobStatus.Queued or InferenceJobStatus.Running when Now() - generation.SentAt > _settings.Timeout:
                await GiveUpAsync(generation);
                break;
            case InferenceJobStatus.Queued or InferenceJobStatus.Running:
                await CopyProgressAsync(generation, job);
                break;
            case InferenceJobStatus.Succeeded:
                await CompleteAsync(generation, job);
                break;
            case InferenceJobStatus.Failed:
                var error = job.Error == InferenceJobError.Filtered ? GenerationError.Filtered : GenerationError.GenerationFailed;
                await FinishAsync(generation, GenerationStatus.Failed, error);
                break;
            case InferenceJobStatus.Cancelled:
                await FinishAsync(generation, GenerationStatus.Cancelled, null);
                break;
        }
    }

    // Waits 2 seconds after the first attempt and twice as long after each one, up to a minute
    private async Task RetryLaterAsync(Generation generation, TimeSpan? atLeast = null)
    {
        if (generation.Attempts >= _settings.MaxAttempts)
        {
            await GiveUpAsync(generation);
            return;
        }

        var wait = TimeSpan.FromSeconds(Math.Min(Math.Pow(2, generation.Attempts), LongestWait.TotalSeconds));
        generation.SentAt = null;
        generation.RetryAt = Now() + (atLeast > wait ? atLeast.Value : wait);
        await SaveOrStopAsync(generation);
    }

    // Not saved when it was cancelled meanwhile, or when another worker sent it too. The cancel may
    // have reached the image service before the job did.
    private async Task SaveOrStopAsync(Generation generation)
    {
        generation.Touch(Now());
        if (!await _generations.TrySaveAsync(generation) &&
            await _generations.FindByIdAsync(generation.Id) is not { IsActive: true })
            await _inference.CancelQuietlyAsync(generation.Id, _logger);
    }

    private async Task GiveUpAsync(Generation generation)
    {
        await _inference.CancelQuietlyAsync(generation.Id, _logger);
        await FinishAsync(generation, GenerationStatus.Failed, GenerationError.Interrupted);
    }

    private async Task CopyProgressAsync(Generation generation, InferenceJob job)
    {
        var status = job.Status == InferenceJobStatus.Running ? GenerationStatus.Running : GenerationStatus.Queued;
        if (generation.Status == status && generation.Step == job.Step && generation.TotalSteps == job.TotalSteps &&
            generation.Position == job.Position)
            return;

        var now = Now();
        // A job sent again after it was lost starts over
        generation.StartedAt = status == GenerationStatus.Running ? generation.StartedAt ?? now : null;
        generation.Status = status;
        generation.Step = job.Step;
        generation.TotalSteps = job.TotalSteps;
        generation.Position = job.Position;
        generation.Preview = job.Preview ?? generation.Preview;
        generation.Touch(now);
        // Refused if it was cancelled meanwhile; the next pass picks that up
        await _generations.TrySaveAsync(generation);
    }

    private async Task CompleteAsync(Generation generation, InferenceJob job)
    {
        if (job.Image is null)
        {
            await FinishAsync(generation, GenerationStatus.Failed, GenerationError.GenerationFailed);
            return;
        }

        if (!await TryClaimAsync(generation))
            return;

        string?[] uploaded;
        try
        {
            uploaded = await UploadAsync(generation.UserId, job.Image, job.Thumbnail, job.Outline);
        }
        catch (Exception e)
        {
            _logger.LogWarning(e, "Couldn't store the images of generation {GenerationId}", generation.Id);
            await RetryLaterAsync(generation);
            return;
        }

        var (aiImage, thumbnail, outline) = (uploaded[0]!, uploaded[1], uploaded[2]);
        var now = Now();
        var making = new ArtworkMaking
        {
            Prompt = generation.Prompt,
            Model = job.Model,
            Device = job.Device,
            Seed = job.Seed,
            Steps = job.TotalSteps,
            StartedAt = generation.StartedAt,
            FinishedAt = now,
        };
        Artwork? created = null;
        string?[] replaced = [];

        if (generation.ArtworkId is null)
        {
            created = new Artwork
            {
                // The generation's id: one generation can never make two artworks
                Id = generation.Id.ToString(),
                UserId = generation.UserId,
                Title = generation.Title,
                Description = generation.Description,
                Style = generation.Style,
                Paths = Strokes.Copy(generation.Paths),
                SketchedImage = generation.SketchImage,
                AiImage = aiImage,
                ThumbnailImage = thumbnail,
                OutlineImage = outline,
                Making = making,
                CreationDateTime = now,
            };
            generation.ArtworkId = created.Id;
        }
        else
        {
            var artwork = await _artworks.FindByIdAsync(generation.ArtworkId, generation.UserId);
            if (artwork is null)
            {
                // The artwork was deleted while it was being redrawn
                await _imageStorage.DeleteQuietlyAsync(uploaded, _logger);
                await FinishAsync(generation, GenerationStatus.Cancelled, null);
                return;
            }

            replaced = [artwork.SketchedImage, artwork.AiImage, artwork.ThumbnailImage, artwork.OutlineImage];
            // Words edited during the redraw are newer than the ones it started with
            if (generation.TitleBefore is not null)
            {
                if (artwork.Title != generation.TitleBefore)
                    generation.Title = artwork.Title;
                if (artwork.Description != generation.DescriptionBefore)
                    generation.Description = artwork.Description!;
            }
            artwork.Title = generation.Title;
            artwork.Description = generation.Description;
            artwork.Style = generation.Style;
            artwork.Paths = Strokes.Copy(generation.Paths);
            artwork.SketchedImage = generation.SketchImage;
            artwork.AiImage = aiImage;
            artwork.ThumbnailImage = thumbnail;
            artwork.OutlineImage = outline;
            artwork.Making = making;
        }

        generation.Model = job.Model;
        generation.Device = job.Device;
        generation.Seed = job.Seed;
        generation.Step = job.TotalSteps;
        generation.TotalSteps = job.TotalSteps;
        generation.Finish(GenerationStatus.Succeeded, null, now);

        bool saved;
        try
        {
            saved = await _generations.TrySaveAsync(generation, created);
        }
        catch (DbUpdateException e)
        {
            _logger.LogError(e, "Couldn't save the artwork of generation {GenerationId}", generation.Id);
            await _imageStorage.DeleteQuietlyAsync(uploaded, _logger);
            // The service still has the result for the next attempt
            if (await _generations.FindByIdAsync(generation.Id) is { IsActive: true } stored)
                await RetryLaterAsync(stored);
            return;
        }
        // Also not saved when it was cancelled, or finished by another worker, during the upload
        if (!saved)
        {
            await _imageStorage.DeleteQuietlyAsync(uploaded, _logger);
            return;
        }
        await _imageStorage.DeleteQuietlyAsync(replaced, _logger);
        await _notifier.ArtworkReadyAsync(generation);
    }

    // If one upload fails, the ones before it are deleted, and the next try uploads them all again
    private async Task<string?[]> UploadAsync(int ownerId, params byte[]?[] images)
    {
        var keys = new string?[images.Length];
        try
        {
            for (var i = 0; i < images.Length; i++)
                keys[i] = images[i] is { } image ? await _imageStorage.SaveAsync(ownerId, image, "webp") : null;
            return keys;
        }
        catch
        {
            await _imageStorage.DeleteQuietlyAsync(keys, _logger);
            throw;
        }
    }

    // Only delete the sketch, and tell the owner, once the final state is saved
    private async Task FinishAsync(Generation generation, GenerationStatus status, GenerationError? error)
    {
        generation.Finish(status, error, Now());
        if (!await _generations.TrySaveAsync(generation))
            return;

        await _imageStorage.DeleteQuietlyAsync([generation.SketchImage], _logger);
        if (status == GenerationStatus.Failed)
            await _notifier.ArtworkFailedAsync(generation);
    }

    private DateTime Now() => _time.GetUtcNow().UtcDateTime;
}
