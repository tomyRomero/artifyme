namespace ArtifyMe.Inference;

// Jobs live in the inference service's memory, so a restart forgets them
public interface IInferenceClient
{
    // Returns the job the service already has when the id was sent before
    Task<InferenceJob> SubmitAsync(Guid id, byte[] sketch, string prompt, string? style, long? seed,
        CancellationToken cancellationToken = default);

    // Null when the service doesn't know the job
    Task<InferenceJob?> GetAsync(Guid id, CancellationToken cancellationToken = default);

    Task CancelAsync(Guid id, CancellationToken cancellationToken = default);
}
