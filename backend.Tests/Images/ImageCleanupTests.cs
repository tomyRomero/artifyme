using System.Net;
using System.Net.Http.Json;
using ArtifyMe.Generations;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Images;

public class ImageCleanupTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ImageCleanupTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Deleting_an_artwork_removes_all_its_images()
    {
        var client = await _factory.CreateSignedInClientAsync("cleanup.delete@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var stored = await _factory.StoredArtworkAsync(id);

        (await client.DeleteAsync($"/api/v1/artworks/{id}")).EnsureSuccessStatusCode();

        Assert.False(_factory.R2.Contains(stored.SketchedImage!));
        Assert.False(_factory.R2.Contains(stored.AiImage!));
        Assert.False(_factory.R2.Contains(stored.ThumbnailImage!));
        Assert.False(_factory.R2.Contains(stored.OutlineImage!));
    }

    [Fact]
    public async Task An_artwork_that_was_deleted_while_the_answer_got_lost_leaves_no_images()
    {
        var client = await _factory.CreateSignedInClientAsync("cleanup.lost@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var stored = await _factory.StoredArtworkAsync(id);
        using var api = _factory.With(new CommandFault("DELETE FROM \"Artworks\"", new TransientFault(), onceItHasRun: true));
        var retrying = api.CreateClient();
        retrying.DefaultRequestHeaders.Authorization = client.DefaultRequestHeaders.Authorization;

        var response = await retrying.DeleteAsync($"/api/v1/artworks/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.All([stored.SketchedImage, stored.AiImage, stored.ThumbnailImage, stored.OutlineImage],
            image => Assert.False(_factory.R2.Contains(image!)));
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"/api/v1/artworks/{id}")).StatusCode);
    }

    // A save that is refused, and one that fails for as long as it is tried again
    public static TheoryData<Exception, int> FailedSaves => new()
    {
        { new InvalidOperationException("Refused."), 1 },
        { new TransientFault(), RetryAfterTransientFaults.Attempts },
    };

    [Theory]
    [MemberData(nameof(FailedSaves), DisableDiscoveryEnumeration = true)]
    public async Task A_sketch_whose_generation_cannot_be_saved_is_removed(Exception error, int times)
    {
        using var api = _factory.With(new CommandFault("INSERT INTO \"Generations\"", error, times: times));
        var client = await api.CreateSignedInClientAsync($"cleanup.start.{times}@example.com");
        var before = _factory.R2.Keys.Count;

        await Assert.ThrowsAsync<HttpRequestException>(() => client.StartGenerationAsync());

        Assert.Equal(before, _factory.R2.Keys.Count);
    }

    [Theory]
    [MemberData(nameof(FailedSaves), DisableDiscoveryEnumeration = true)]
    public async Task Images_whose_artwork_cannot_be_saved_are_removed_and_a_later_try_saves_it(Exception error, int times)
    {
        var client = await _factory.CreateSignedInClientAsync($"cleanup.finish.{times}@example.com");
        var id = await client.StartGenerationAsync();
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(id));
        var before = _factory.R2.Keys.Count;
        _factory.Clock.Stop();
        using var api = _factory.With(new CommandFault("INSERT INTO \"Artworks\"", error, times: times));
        var worker = api.Services.GetRequiredService<GenerationWorker>();

        await worker.RunOnceAsync();
        Assert.Equal(before, _factory.R2.Keys.Count);

        // Not at once
        await worker.RunOnceAsync();
        Assert.Equal(before, _factory.R2.Keys.Count);

        _factory.Clock.Advance(TimeSpan.FromSeconds(2));
        await worker.RunOnceAsync();
        await worker.RunOnceAsync();
        // The image, its thumbnail and its outline
        Assert.Equal(before + 3, _factory.R2.Keys.Count);
    }

    [Fact]
    public async Task Images_stay_while_nobody_can_tell_whether_their_artwork_was_saved()
    {
        var client = await _factory.CreateSignedInClientAsync("cleanup.unknown@example.com");
        var id = await client.StartGenerationAsync();
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(id));

        // It was saved, but the answer is lost, and so is the look at what was saved
        using var api = _factory.With(new LostCommitAnswer(),
            new CommandFault("SELECT \"g\".\"Version\"", new TransientFault(), times: RetryAfterTransientFaults.Attempts));
        await api.Services.GetRequiredService<GenerationWorker>().RunOnceAsync();

        var artwork = await _factory.StoredArtworkAsync(id);
        Assert.All([artwork.SketchedImage, artwork.AiImage, artwork.ThumbnailImage, artwork.OutlineImage],
            image => Assert.True(_factory.R2.Contains(image!)));
    }

    [Fact]
    public async Task Editing_the_words_keeps_every_image()
    {
        var client = await _factory.CreateSignedInClientAsync("cleanup.edit@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var stored = await _factory.StoredArtworkAsync(id);

        (await client.PatchAsJsonAsync($"/api/v1/artworks/{id}", new { title = "Sofa" })).EnsureSuccessStatusCode();

        Assert.True(_factory.R2.Contains(stored.SketchedImage!));
        Assert.True(_factory.R2.Contains(stored.AiImage!));
        Assert.True(_factory.R2.Contains(stored.ThumbnailImage!));
    }
}
