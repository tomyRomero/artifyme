using System.Collections.Concurrent;
using ArtifyMe.Inference;

namespace ArtifyMe.Tests;

public class FakeInferenceClient : IInferenceClient
{
    public static readonly byte[] Image = [0x52, 0x49, 0x46, 0x46, 1, 2, 3];
    public static readonly byte[] Thumbnail = [0x52, 0x49, 0x46, 0x46, 4, 5];
    public static readonly byte[] Outline = [0x52, 0x49, 0x46, 0x46, 6];
    public static readonly byte[] Preview = [0x52, 0x49, 0x46, 0x46, 7];
    public const string Model = "Test model";
    public const string Device = "mps";

    private readonly ConcurrentDictionary<Guid, InferenceJob> _jobs = new();

    // Thrown once, by the next SubmitAsync
    public Exception? NextSubmitError { get; set; }

    // The next job is taken, but the answer never arrives
    public bool LoseNextAnswer { get; set; }

    // Runs once, while the next job is being sent
    public Func<Task>? DuringNextSubmit { get; set; }

    // Every call fails as if the service were down
    public bool Unreachable { get; set; }

    public Guid? LastJobId { get; private set; }
    public string? LastPrompt { get; private set; }
    public string? LastStyle { get; private set; }
    public long? LastSeed { get; private set; }
    public byte[]? LastSketch { get; private set; }
    public ConcurrentBag<Guid> CancelRequests { get; } = [];

    // Every attempt to send, whether or not it arrived
    public ConcurrentQueue<Guid> SubmitRequests { get; } = [];

    public async Task<InferenceJob> SubmitAsync(Guid id, byte[] sketch, string prompt, string? style, long? seed,
        CancellationToken cancellationToken = default)
    {
        SubmitRequests.Enqueue(id);
        ThrowIfUnreachable();
        if (NextSubmitError is { } error)
        {
            NextSubmitError = null;
            throw error;
        }
        if (DuringNextSubmit is { } during)
        {
            DuringNextSubmit = null;
            await during();
        }

        (LastJobId, LastPrompt, LastStyle, LastSeed, LastSketch) = (id, prompt, style, seed, sketch);
        var job = _jobs.GetOrAdd(id, new InferenceJob
        { Id = id, Status = InferenceJobStatus.Queued, Position = 0, Seed = seed ?? 1234 });
        if (LoseNextAnswer)
        {
            LoseNextAnswer = false;
            throw new InferenceUnavailableException("The image generation service didn't answer in time.");
        }
        return job;
    }

    public Task<InferenceJob?> GetAsync(Guid id, CancellationToken cancellationToken = default)
    {
        ThrowIfUnreachable();
        return Task.FromResult(_jobs.GetValueOrDefault(id));
    }

    public Task CancelAsync(Guid id, CancellationToken cancellationToken = default)
    {
        ThrowIfUnreachable();
        CancelRequests.Add(id);
        if (_jobs.TryGetValue(id, out var job) && job.Status is InferenceJobStatus.Queued or InferenceJobStatus.Running)
            _jobs[id] = job with { Status = InferenceJobStatus.Cancelled, Position = null };
        return Task.CompletedTask;
    }

    public void Run(Guid id, int step, int totalSteps = 21) =>
        _jobs[id] = _jobs[id] with
        {
            Status = InferenceJobStatus.Running,
            Step = step,
            TotalSteps = totalSteps,
            Position = null,
            Preview = Preview,
            Model = Model,
            Device = Device,
        };

    public void Succeed(Guid id, bool withThumbnail = true) =>
        _jobs[id] = _jobs[id] with
        {
            Status = InferenceJobStatus.Succeeded,
            Step = 21,
            TotalSteps = 21,
            Position = null,
            Image = Image,
            Thumbnail = withThumbnail ? Thumbnail : null,
            Outline = Outline,
            Preview = null,
            Model = Model,
            Device = Device,
        };

    public bool IsCancelled(Guid id) => _jobs[id].Status == InferenceJobStatus.Cancelled;

    public void Fail(Guid id, InferenceJobError error) =>
        _jobs[id] = _jobs[id] with { Status = InferenceJobStatus.Failed, Error = error, Position = null };

    // As if the service restarted and lost its jobs
    public void Forget(Guid id) => _jobs.TryRemove(id, out _);

    private void ThrowIfUnreachable()
    {
        if (Unreachable)
            throw new InferenceUnavailableException("The image generation service couldn't be reached.");
    }
}
