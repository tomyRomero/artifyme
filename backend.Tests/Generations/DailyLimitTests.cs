using System.Net;
using System.Net.Http.Json;
using ArtifyMe.Data;
using ArtifyMe.Generations;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace ArtifyMe.Tests.Generations;

public sealed class DailyLimitTests : IDisposable
{
    private readonly ApiFactory _factory = new();

    public DailyLimitTests() => _factory.Clock.Stop();

    public void Dispose() => _factory.Dispose();

    [Fact]
    public async Task A_person_at_the_limit_is_told_when_the_next_one_can_start()
    {
        var api = WithLimits(perPerson: 2, inAll: 100);
        var client = await api.CreateSignedInClientAsync("limit@example.com");
        await StartedAsync("limit@example.com", hoursAgo: 25);
        await StartedAsync("limit@example.com", hoursAgo: 20.5);
        await StartedAsync("limit@example.com", hoursAgo: 1);

        var response = await StartAsync(client);

        await AssertRefusedAsync(response, TimeSpan.FromHours(3.5),
            "You’ve had 2 paintings in the last 24 hours. You can start another in 4 hours.");
        Assert.Empty(_factory.R2.Keys);
        // Someone else still can
        Assert.Equal(HttpStatusCode.Accepted, (await StartAsync(await api.CreateSignedInClientAsync("other@example.com"))).StatusCode);
    }

    [Fact]
    public async Task The_next_one_can_start_as_soon_as_the_answer_said()
    {
        var api = WithLimits(perPerson: 1, inAll: 100);
        var client = await api.CreateSignedInClientAsync("limit.wait@example.com");
        await StartedAsync("limit.wait@example.com", hoursAgo: 23.99);
        var refused = await StartAsync(client);
        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);

        _factory.Clock.Advance(refused.Headers.RetryAfter!.Delta!.Value);

        Assert.Equal(HttpStatusCode.Accepted, (await StartAsync(client)).StatusCode);
    }

    [Fact]
    public async Task Everyone_together_has_a_limit_too()
    {
        var api = WithLimits(perPerson: 10, inAll: 2);
        await api.CreateSignedInClientAsync("first@example.com");
        await api.CreateSignedInClientAsync("second@example.com");
        await StartedAsync("first@example.com", hoursAgo: 23.5);
        await StartedAsync("second@example.com", hoursAgo: 2);

        var response = await StartAsync(await api.CreateSignedInClientAsync("third@example.com"));

        await AssertRefusedAsync(response, TimeSpan.FromMinutes(30),
            "The studio has no paintings left for today. Try again in 30 minutes.");
    }

    [Fact]
    public async Task Deleting_an_account_leaves_its_paintings_in_the_limit_for_everyone()
    {
        var api = WithLimits(perPerson: 10, inAll: 1);
        var leaving = await api.CreateSignedInClientAsync("leaving@example.com");
        await leaving.StartGenerationAsync();
        (await leaving.DeleteAsJsonAsync("/api/v1/users/me", new { password = "correct horse battery staple" })).EnsureSuccessStatusCode();

        var response = await StartAsync(await api.CreateSignedInClientAsync("staying@example.com"));

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
    }

    [Fact]
    public async Task Starts_that_no_longer_count_are_not_kept()
    {
        var api = WithLimits(perPerson: 10, inAll: 10);
        var client = await api.CreateSignedInClientAsync("old.starts@example.com");
        await StartedAsync("old.starts@example.com", hoursAgo: 24.1);
        await StartedAsync("old.starts@example.com", hoursAgo: 23.9);

        await client.StartGenerationAsync();

        using var scope = _factory.Services.CreateScope();
        Assert.Equal(2, await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().GenerationStarts.CountAsync());
    }

    [Fact]
    public void The_limits_are_30_for_each_person_and_500_in_all_unless_set()
    {
        var settings = _factory.Services.GetRequiredService<IOptions<GenerationSettings>>().Value;

        Assert.Equal((30, 500), (settings.DailyLimitPerPerson, settings.DailyLimit));
    }

    [Fact]
    public void The_API_does_not_start_with_a_limit_of_nothing()
    {
        Assert.Throws<OptionsValidationException>(() => WithLimits(perPerson: 0, inAll: 500).CreateClient());
    }

    private WebApplicationFactory<Program> WithLimits(int perPerson, int inAll) => _factory.WithWebHostBuilder(builder => builder
        .UseSetting("Generation:DailyLimitPerPerson", perPerson.ToString())
        .UseSetting("Generation:DailyLimit", inAll.ToString()));

    private static Task<HttpResponseMessage> StartAsync(HttpClient client) => client.PostAsJsonAsync("/api/v1/generations",
        new
        {
            sketch = ApiClientExtensions.PngDataUri,
            title = "Couch",
            description = "A couch",
            paths = new[] { new { path = new[] { "M1,1", "L9,9" }, color = "#171A21", size = 6 } },
        });

    // A finished generation from earlier
    private async Task StartedAsync(string email, double hoursAgo)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var startedAt = _factory.Clock.GetUtcNow().UtcDateTime.AddHours(-hoursAgo);
        db.GenerationStarts.Add(new GenerationStart { StartedAt = startedAt });
        db.Generations.Add(new Generation
        {
            UserId = (await db.Users.SingleAsync(u => u.Email == email)).UserId,
            Title = "Earlier",
            Description = "Earlier",
            Prompt = "Earlier",
            SketchImage = "earlier.png",
            Status = GenerationStatus.Succeeded,
            CreatedAt = startedAt,
        });
        await db.SaveChangesAsync();
    }

    private static async Task AssertRefusedAsync(HttpResponseMessage response, TimeSpan retryAfter, string title)
    {
        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Equal(retryAfter, response.Headers.RetryAfter?.Delta);
        var problem = await response.ReadJsonAsync();
        Assert.Equal((title, "daily_limit"), (problem.GetProperty("title").GetString(), problem.GetProperty("code").GetString()));
    }
}
