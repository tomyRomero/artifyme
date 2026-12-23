using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using ArtifyMe.Data;
using ArtifyMe.Generations;
using ArtifyMe.Inference;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Generations;

// What happens to a painting when the image service, the API or a worker fails on the way.
// Each test has its own API and a clock that only moves when it says.
public sealed class GenerationSendingTests : IDisposable
{
    private const string PhoneToken = "ExponentPushToken[phone]";

    private readonly ApiFactory _factory = new();

    public GenerationSendingTests() => _factory.Clock.Stop();

    private FakeInferenceClient Inference => _factory.Inference;

    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task Starting_works_while_the_image_service_is_down_and_the_painting_is_made_once_it_is_back()
    {
        var client = await SignedInAsync();
        Inference.Unreachable = true;

        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Assert.Equal("queued", await StatusAsync(client, id));

        Inference.Unreachable = false;
        await WorkAsync(after: TimeSpan.FromSeconds(2));
        await FinishAsync(id);

        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task Each_wait_is_twice_as_long_as_the_last_up_to_a_minute()
    {
        var client = await SignedInAsync();
        await client.StartGenerationAsync();
        Inference.Unreachable = true;

        var sentAt = new List<int>();
        for (var second = 0; second <= 185; second++)
        {
            var before = Inference.SubmitRequests.Count;
            await WorkAsync();
            if (Inference.SubmitRequests.Count > before)
                sentAt.Add(second);
            _factory.Clock.Advance(TimeSpan.FromSeconds(1));
        }

        Assert.Equal([0, 2, 6, 14, 30, 62, 122, 182], sentAt);
    }

    [Fact]
    public async Task A_busy_service_is_left_alone_for_as_long_as_it_asks()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.NextSubmitError = new InferenceBusyException(TimeSpan.FromSeconds(45));
        await WorkAsync();

        await WorkAsync(after: TimeSpan.FromSeconds(30));
        Assert.Single(Inference.SubmitRequests);

        await WorkAsync(after: TimeSpan.FromSeconds(15));
        Assert.Equal(2, Inference.SubmitRequests.Count);
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task A_busy_service_never_uses_up_the_attempts()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();

        for (var answer = 1; answer <= 2 * new GenerationSettings().MaxAttempts; answer++)
        {
            Inference.NextSubmitError = new InferenceBusyException(TimeSpan.FromSeconds(30));
            await WorkAsync(after: TimeSpan.FromMinutes(1));
            Assert.Equal((answer, "queued"), (Inference.SubmitRequests.Count, await StatusAsync(client, id)));
        }

        await WorkAsync(after: TimeSpan.FromMinutes(1));
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task When_the_answer_is_lost_the_same_job_is_found_again()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.LoseNextAnswer = true;
        await WorkAsync();
        // The service took the job, and starts on it
        Inference.Run(Guid.Parse(id), step: 4);

        await WorkAsync(after: TimeSpan.FromSeconds(2));
        await WorkAsync();

        Assert.Equal([Guid.Parse(id), Guid.Parse(id)], Inference.SubmitRequests);
        Assert.Equal("running", await StatusAsync(client, id));
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task A_job_the_service_forgot_is_sent_again_with_the_same_sketch_words_and_seed()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync(style: "oil");
        await WorkAsync();
        Inference.Run(Guid.Parse(id), step: 9);
        await WorkAsync();
        var (prompt, style, seed, sketch) = (Inference.LastPrompt, Inference.LastStyle, Inference.LastSeed, Inference.LastSketch);

        Inference.Forget(Guid.Parse(id));
        await WorkAsync();
        Assert.Equal("running", await StatusAsync(client, id));
        await WorkAsync(after: TimeSpan.FromSeconds(2));

        Assert.Equal(2, Inference.SubmitRequests.Count);
        Assert.NotNull(seed);
        Assert.Equal((prompt, style, seed), (Inference.LastPrompt, Inference.LastStyle, Inference.LastSeed));
        Assert.Equal(sketch, Inference.LastSketch);
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task While_the_service_cannot_be_reached_a_running_generation_waits_and_then_catches_up()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Inference.Succeed(Guid.Parse(id));

        Inference.Unreachable = true;
        await WorkAsync();
        Assert.Equal("queued", await StatusAsync(client, id));

        Inference.Unreachable = false;
        await WorkAsync(after: TimeSpan.FromSeconds(2));
        await WorkAsync();
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task An_api_that_stops_while_sending_sends_again_after_it_restarts()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.DuringNextSubmit = () => throw new OperationCanceledException("The API is stopping.");
        await Assert.ThrowsAsync<OperationCanceledException>(() => WorkAsync());

        using var restarted = _factory.WithWebHostBuilder(_ => { });
        await WorkAsync(restarted, after: TimeSpan.FromMinutes(1));
        Inference.Succeed(Guid.Parse(id));
        await WorkAsync(restarted);

        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task An_api_that_was_off_for_a_day_still_makes_the_painting()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();

        // Off before it was sent
        await WorkAsync(after: TimeSpan.FromDays(1));
        Assert.Single(Inference.SubmitRequests);

        // Off after it was sent, for longer than the service keeps a finished job
        Inference.Forget(Guid.Parse(id));
        await WorkAsync(after: TimeSpan.FromDays(1));
        await WorkAsync(after: TimeSpan.FromSeconds(2));
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task Two_workers_send_a_generation_once()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        using var other = _factory.WithWebHostBuilder(_ => { });
        Inference.DuringNextSubmit = () => WorkAsync(other);

        await WorkAsync();

        Assert.Single(Inference.SubmitRequests);
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task A_second_worker_that_takes_over_a_slow_send_leaves_one_job_running()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        using var other = _factory.WithWebHostBuilder(_ => { });
        Inference.DuringNextSubmit = () => WorkAsync(other, after: TimeSpan.FromMinutes(2));

        await WorkAsync();

        Assert.Equal(2, Inference.SubmitRequests.Count);
        Assert.Empty(Inference.CancelRequests);
        await FinishAsync(id);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task Two_workers_that_finish_a_generation_together_save_and_announce_it_once()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Inference.Succeed(Guid.Parse(id));

        // The first image takes so long that the other worker does the whole job meanwhile
        using var other = _factory.WithWebHostBuilder(_ => { });
        _factory.R2.FailUpload = _ =>
        {
            _factory.R2.FailUpload = null;
            Task.Run(() => WorkAsync(other, after: TimeSpan.FromMinutes(2))).GetAwaiter().GetResult();
            return false;
        };
        await WorkAsync();

        await AssertPaintedOnceAsync(client, id);
        // The sketch, the image, its thumbnail and its outline
        Assert.Equal(4, _factory.R2.Keys.Count);
    }

    [Fact]
    public async Task Two_workers_upload_a_painting_once()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Inference.Succeed(Guid.Parse(id));

        var uploads = 0;
        using var other = _factory.WithWebHostBuilder(_ => { });
        _factory.R2.FailUpload = _ =>
        {
            if (++uploads == 1)
                Task.Run(() => WorkAsync(other)).GetAwaiter().GetResult();
            return false;
        };
        await WorkAsync();

        // The image, its thumbnail and its outline
        Assert.Equal(3, uploads);
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task A_painting_is_not_uploaded_while_the_database_takes_no_writes()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Inference.Succeed(Guid.Parse(id));
        var uploads = 0;
        _factory.R2.FailUpload = _ => { uploads++; return false; };
        using var readOnly = _factory.With(
            new CommandFault("UPDATE \"Generations\"", new InvalidOperationException("Read only."), times: int.MaxValue));

        await WorkAsync(readOnly);
        await WorkAsync(readOnly, after: TimeSpan.FromMinutes(2));
        Assert.Equal(0, uploads);

        await WorkAsync();
        await AssertPaintedOnceAsync(client, id);
    }

    [Fact]
    public async Task Cancelling_before_it_is_sent_means_it_never_is()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();

        (await client.DeleteAsync($"/api/v1/generations/{id}")).EnsureSuccessStatusCode();
        await WorkAsync();

        Assert.Equal("cancelled", await StatusAsync(client, id));
        Assert.Empty(Inference.SubmitRequests);
        Assert.Empty(_factory.R2.Keys);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Cancelling_while_it_is_being_sent_stops_the_job(bool answerIsLost)
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.LoseNextAnswer = answerIsLost;
        Inference.DuringNextSubmit = async () => (await client.DeleteAsync($"/api/v1/generations/{id}")).EnsureSuccessStatusCode();

        await WorkAsync();

        Assert.True(Inference.IsCancelled(Guid.Parse(id)));
        await WorkAsync();
        Assert.Equal("cancelled", await StatusAsync(client, id));
        Assert.Empty(await GalleryAsync(client));
        Assert.Empty(_factory.R2.Keys);
        Assert.Empty(_factory.Push.Sent);
    }

    [Fact]
    public async Task When_every_attempt_fails_the_owner_is_told_and_can_start_again()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.Unreachable = true;

        for (var attempt = 1; attempt <= new GenerationSettings().MaxAttempts; attempt++)
        {
            Assert.Equal("queued", await StatusAsync(client, id));
            await WorkAsync(after: TimeSpan.FromMinutes(1));
        }

        await AssertFailedAsync(client, id, "interrupted");
        Assert.Equal(HttpStatusCode.NoContent, (await client.GetAsync("/api/v1/generations/active")).StatusCode);

        Inference.Unreachable = false;
        var again = await client.StartGenerationAsync();
        await WorkAsync();
        await FinishAsync(again);
        Assert.Equal("succeeded", await StatusAsync(client, again));
    }

    [Fact]
    public async Task When_the_images_can_never_be_stored_the_owner_is_told()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await WorkAsync();
        Inference.Succeed(Guid.Parse(id));
        _factory.R2.FailUpload = _ => true;

        // Each attempt sends the generation in one pass and finishes it in the next
        for (var pass = 0; pass < 2 * new GenerationSettings().MaxAttempts; pass++)
            await WorkAsync(after: TimeSpan.FromMinutes(1));

        await AssertFailedAsync(client, id, "interrupted");
    }

    [Fact]
    public async Task A_sketch_the_service_refuses_fails_without_another_attempt()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        Inference.NextSubmitError = new InferenceRejectedException("The sketch isn't a PNG, JPEG or WebP image.");

        await WorkAsync();
        await WorkAsync(after: TimeSpan.FromMinutes(5));

        Assert.Single(Inference.SubmitRequests);
        await AssertFailedAsync(client, id, "generation_failed");
    }

    [Fact]
    public async Task A_generation_whose_sketch_is_gone_fails()
    {
        var client = await SignedInAsync();
        var id = await client.StartGenerationAsync();
        await _factory.R2.DeleteObjectAsync(new() { BucketName = FakeR2.Bucket, Key = Assert.Single(_factory.R2.Keys) });

        await WorkAsync();

        Assert.Empty(Inference.SubmitRequests);
        await AssertFailedAsync(client, id, "generation_failed");
    }

    // Signed in on a phone that gets notifications
    private async Task<HttpClient> SignedInAsync()
    {
        var client = await _factory.CreateSignedInClientAsync("owner@example.com");
        (await client.PutAsJsonAsync("/api/v1/auth/sessions/current/push-token", new { token = PhoneToken })).EnsureSuccessStatusCode();
        return client;
    }

    // One pass of the worker, by default in the API under test
    private async Task WorkAsync(WebApplicationFactory<Program>? api = null, TimeSpan after = default)
    {
        _factory.Clock.Advance(after);
        await (api ?? _factory).Services.GetRequiredService<GenerationWorker>().RunOnceAsync();
    }

    private async Task FinishAsync(string id)
    {
        Inference.Succeed(Guid.Parse(id));
        await WorkAsync();
    }

    private static async Task<string?> StatusAsync(HttpClient client, string id) =>
        (await GenerationAsync(client, id)).GetProperty("status").GetString();

    private static async Task<JsonElement> GenerationAsync(HttpClient client, string id) =>
        await (await client.GetAsync($"/api/v1/generations/{id}")).ReadJsonAsync();

    private static async Task<List<JsonElement>> GalleryAsync(HttpClient client) =>
        (await (await client.GetAsync("/api/v1/artworks")).ReadJsonAsync()).GetProperty("items").EnumerateArray().ToList();

    // Succeeded, with one artwork whose images are all there, and one notification
    private async Task AssertPaintedOnceAsync(HttpClient client, string id)
    {
        Assert.Equal("succeeded", await StatusAsync(client, id));
        var artworkId = Assert.Single(await GalleryAsync(client)).GetProperty("id").GetString();
        Assert.Equal(artworkId, (await GenerationAsync(client, id)).GetProperty("artworkId").GetString());

        var artwork = await _factory.StoredArtworkAsync(artworkId!);
        Assert.All([artwork.SketchedImage, artwork.AiImage, artwork.ThumbnailImage, artwork.OutlineImage],
            image => Assert.True(_factory.R2.Contains(image!)));
        Assert.Equal("Your artwork is ready", Assert.Single(_factory.Push.SentTo(PhoneToken)).Title);
    }

    // Failed, with one notification and no images left
    private async Task AssertFailedAsync(HttpClient client, string id, string error)
    {
        var generation = await GenerationAsync(client, id);
        Assert.Equal(("failed", error), (generation.GetProperty("status").GetString(), generation.GetProperty("error").GetString()));
        Assert.Equal("Your artwork wasn’t made", Assert.Single(_factory.Push.SentTo(PhoneToken)).Title);
        Assert.Empty(_factory.R2.Keys);
        Assert.Empty(await GalleryAsync(client));

        using var scope = _factory.Services.CreateScope();
        Assert.False(await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Artworks.AnyAsync());
    }
}
