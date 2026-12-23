namespace ArtifyMe.Inference;

public static class InferenceClientExtensions
{
    // The caller is waiting, and a service that is starting up can take half a minute to answer
    private static readonly TimeSpan CancelLimit = TimeSpan.FromSeconds(5);

    public static async Task CancelQuietlyAsync(this IInferenceClient inference, Guid id, ILogger logger)
    {
        using var limit = new CancellationTokenSource(CancelLimit);
        try
        {
            await inference.CancelAsync(id, limit.Token);
        }
        catch (Exception e) when (e is InferenceUnavailableException or OperationCanceledException)
        {
            logger.LogWarning(e, "Couldn't tell the image generation service to stop job {JobId}", id);
        }
    }
}
