using System.Net;
using System.Net.Http.Json;
using ArtifyMe.Artworks;
using ArtifyMe.Data;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Artworks;

public class ArtworkTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ArtworkTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task The_gallery_leaves_out_strokes_which_only_the_single_artwork_endpoint_returns_in_order()
    {
        var client = await _factory.CreateSignedInClientAsync("strokes.owner@example.com");
        var id = await _factory.CreateArtworkAsync(client);

        var galleryItem = Assert.Single((await (await client.GetAsync("/api/v1/artworks")).ReadJsonAsync()).GetProperty("items").EnumerateArray());
        var single = await (await client.GetAsync($"/api/v1/artworks/{id}")).ReadJsonAsync();

        Assert.False(galleryItem.TryGetProperty("paths", out _));
        var strokes = single.GetProperty("paths").EnumerateArray().ToList();
        Assert.Equal(["#171A21", "#FF0000"], strokes.Select(s => s.GetProperty("color").GetString()));
    }

    [Fact]
    public async Task An_edit_changes_the_words_and_nothing_else()
    {
        var client = await _factory.CreateSignedInClientAsync("editor@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var before = await _factory.StoredArtworkAsync(id);

        var response = await client.PatchAsJsonAsync($"/api/v1/artworks/{id}", new
        {
            title = "  Sofa ",
            description = "A comfier couch",
            aiImage = "someone-elses.png",
            paths = Array.Empty<object>(),
        });

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var after = await _factory.StoredArtworkAsync(id);
        Assert.Equal(("Sofa", "A comfier couch"), (after.Title, after.Description));
        Assert.Equal(before.AiImage, after.AiImage);
        Assert.Equal(before.Paths.Count, after.Paths.Count);
    }

    [Fact]
    public async Task An_edit_while_a_redraw_finishes_keeps_the_new_images()
    {
        var client = await _factory.CreateSignedInClientAsync("edit.redraw@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var redraw = await client.StartGenerationAsync(artworkId: id);
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(redraw));

        var editor = RedrawnAfterEachRead(client);
        (await editor.PatchAsJsonAsync($"/api/v1/artworks/{id}", new { title = "Sofa" })).EnsureSuccessStatusCode();

        var stored = await _factory.StoredArtworkAsync(id);
        Assert.Equal("Sofa", stored.Title);
        Assert.All([stored.SketchedImage, stored.AiImage, stored.ThumbnailImage, stored.OutlineImage],
            image => Assert.True(_factory.R2.Contains(image!)));
    }

    [Theory]
    [InlineData("title", "Sofa", "Sofa", "A blue couch")]
    [InlineData("description", "Our sofa", "Blue couch", "Our sofa")]
    public async Task Words_edited_during_a_redraw_are_kept_when_it_finishes(string field, string value, string title, string description)
    {
        var client = await _factory.CreateSignedInClientAsync($"edit.during.{field}@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        var redraw = await client.StartGenerationAsync("Blue couch", "A blue couch", artworkId: id);
        await _factory.ProcessGenerationsAsync();

        (await client.PatchAsJsonAsync($"/api/v1/artworks/{id}", new Dictionary<string, string> { [field] = value })).EnsureSuccessStatusCode();
        _factory.Inference.Succeed(Guid.Parse(redraw));
        await _factory.ProcessGenerationsAsync();

        var stored = await _factory.StoredArtworkAsync(id);
        Assert.Equal((title, description), (stored.Title, stored.Description));
        Assert.Contains("A blue couch", stored.Making!.Prompt);
    }

    // Old artworks can have no description
    [Fact]
    public async Task A_first_description_written_during_a_redraw_is_kept_when_it_finishes()
    {
        var client = await _factory.CreateSignedInClientAsync("edit.first@example.com");
        var id = await _factory.CreateArtworkAsync(client);
        using (var scope = _factory.Services.CreateScope())
        {
            await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Artworks.Where(a => a.Id == id)
                .ExecuteUpdateAsync(a => a.SetProperty(x => x.Description, (string?)null));
        }
        var redraw = await client.StartGenerationAsync("Blue couch", "A blue couch", artworkId: id);
        await _factory.ProcessGenerationsAsync();

        (await client.PatchAsJsonAsync($"/api/v1/artworks/{id}", new { description = "Our sofa" })).EnsureSuccessStatusCode();
        _factory.Inference.Succeed(Guid.Parse(redraw));
        await _factory.ProcessGenerationsAsync();

        Assert.Equal("Our sofa", (await _factory.StoredArtworkAsync(id)).Description);
    }

    [Theory]
    [InlineData("title", "")]
    [InlineData("title", "   ")]
    [InlineData("description", " ab ")]
    [InlineData("title", "a title that goes on and on and on and on and on and on and on")]
    public async Task An_edit_that_would_leave_bad_words_is_refused_and_changes_nothing(string field, string value)
    {
        var client = await _factory.CreateSignedInClientAsync($"bad.edit.{Guid.NewGuid():N}@example.com");
        var id = await _factory.CreateArtworkAsync(client, title: "Couch");

        var response = await client.PatchAsJsonAsync($"/api/v1/artworks/{id}", new Dictionary<string, string> { [field] = value });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var stored = await _factory.StoredArtworkAsync(id);
        Assert.Equal(("Couch", "A comfy couch"), (stored.Title, stored.Description));
    }

    [Fact]
    public async Task Deleted_artwork_is_gone()
    {
        var client = await _factory.CreateSignedInClientAsync("deleter@example.com");
        var id = await _factory.CreateArtworkAsync(client);

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/v1/artworks/{id}")).StatusCode);

        var response = await client.GetAsync($"/api/v1/artworks/{id}");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal("Artwork not found.", (await response.ReadJsonAsync()).GetProperty("title").GetString());
    }

    [Fact]
    public async Task Deleting_an_artwork_while_a_redraw_finishes_leaves_no_images()
    {
        var client = await _factory.CreateSignedInClientAsync("delete.redraw@example.com");
        var before = _factory.R2.Keys.Count;
        var id = await _factory.CreateArtworkAsync(client);
        var redraw = await client.StartGenerationAsync(artworkId: id);
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(redraw));

        var response = await RedrawnAfterEachRead(client).DeleteAsync($"/api/v1/artworks/{id}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/v1/artworks/{id}")).StatusCode);
        Assert.Equal(before, _factory.R2.Keys.Count);
    }

    // The same person, on an API where the redraw is saved right after a request has read the artwork
    private HttpClient RedrawnAfterEachRead(HttpClient client)
    {
        var api = _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.AddScoped<IArtworkRepository>(provider => new RedrawnAfterReadRepository(
                ActivatorUtilities.CreateInstance<ArtworkRepository>(provider), _factory.ProcessGenerationsAsync))));
        var other = api.CreateClient();
        other.DefaultRequestHeaders.Authorization = client.DefaultRequestHeaders.Authorization;
        return other;
    }

    private sealed class RedrawnAfterReadRepository(IArtworkRepository inner, Func<Task> redraw) : IArtworkRepository
    {
        public async Task<Artwork?> FindByIdAsync(string id, int ownerId)
        {
            var artwork = await inner.FindByIdAsync(id, ownerId);
            await redraw();
            return artwork;
        }

        public Task<List<ArtworkSummary>> ListAsync(int ownerId, ArtworkQuery query, int skip, int take) =>
            inner.ListAsync(ownerId, query, skip, take);
        public Task SaveAsync() => inner.SaveAsync();
        public Task<bool> TryDeleteAsync(Artwork artwork) => inner.TryDeleteAsync(artwork);
        public Task<List<string>> GetImageKeysAsync(int ownerId) => inner.GetImageKeysAsync(ownerId);
    }
}
