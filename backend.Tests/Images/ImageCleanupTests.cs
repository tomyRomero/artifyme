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
    public async Task A_sketch_whose_generation_cannot_be_saved_is_removed()
    {
        using var api = _factory.With(new CommandFault("INSERT INTO \"Generations\"", new InvalidOperationException("Refused.")));
        var client = await api.CreateSignedInClientAsync("cleanup.start@example.com");
        var before = _factory.R2.Keys.Count;

        await Assert.ThrowsAsync<HttpRequestException>(() => client.StartGenerationAsync());

        Assert.Equal(before, _factory.R2.Keys.Count);
    }

    [Fact]
    public async Task Images_whose_artwork_cannot_be_saved_are_removed_and_the_next_try_saves_it()
    {
        var client = await _factory.CreateSignedInClientAsync("cleanup.finish@example.com");
        var id = await client.StartGenerationAsync();
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(id));
        var before = _factory.R2.Keys.Count;
        using var api = _factory.With(new CommandFault("INSERT INTO \"Artworks\"", new InvalidOperationException("Refused.")));
        var worker = api.Services.GetRequiredService<GenerationWorker>();

        await worker.RunOnceAsync();
        Assert.Equal(before, _factory.R2.Keys.Count);

        await worker.RunOnceAsync();
        // The image, its thumbnail and its outline
        Assert.Equal(before + 3, _factory.R2.Keys.Count);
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
