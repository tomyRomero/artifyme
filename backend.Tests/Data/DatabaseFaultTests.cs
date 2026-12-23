using System.Net;
using ArtifyMe.Data;
using ArtifyMe.Generations;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Data;

public class DatabaseFaultTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public DatabaseFaultTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public void The_API_retries_after_a_short_fault_of_SQL_Server()
    {
        using var api = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Testing")
            .UseSetting("ConnectionStrings:DefaultConnection", "Server=never-reached")
            .UseSetting("JwtSettings:Secret", ApiFactory.JwtSecret)
            .UseSetting("Generation:WorkerEnabled", "false"));
        using var scope = api.Services.CreateScope();

        var database = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database;

        Assert.True(database.IsSqlServer());
        Assert.True(database.CreateExecutionStrategy().RetriesOnFailure);
    }

    // The answer is lost once, or every later try fails too
    [Theory]
    [InlineData(1)]
    [InlineData(RetryAfterTransientFaults.Attempts)]
    public async Task A_registration_that_was_saved_while_the_answer_got_lost_counts_as_saved(int faults)
    {
        var email = $"fault.register.{faults}@example.com";
        using var api = _factory.With(new CommandFault("INSERT INTO \"Users\"", new TransientFault(), onceItHasRun: true, times: faults));

        var response = await api.CreateClient().RegisterAsync(email);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var client = _factory.CreateClient();
        var tokens = await (await client.SignInAsync(email)).ReadJsonAsync();
        client.DefaultRequestHeaders.Authorization = new("Bearer", tokens.GetProperty("accessToken").GetString());
        var me = await (await client.GetAsync("/api/v1/users/me")).ReadJsonAsync();
        Assert.Equal(me.GetProperty("userId").GetInt32(), (await response.ReadJsonAsync()).GetProperty("userId").GetInt32());
    }

    [Theory]
    [InlineData(1)]
    [InlineData(RetryAfterTransientFaults.Attempts)]
    public async Task A_refresh_that_was_saved_while_the_answer_got_lost_counts_as_saved(int faults)
    {
        var email = $"fault.refresh.{faults}@example.com";
        await _factory.CreateClient().RegisterAsync(email);
        var tokens = await (await _factory.CreateClient().SignInAsync(email)).ReadJsonAsync();
        using var api = _factory.With(new LostCommitAnswer(downFor: faults - 1));

        var refreshed = await api.CreateClient().RefreshAsync(tokens.GetProperty("refreshToken").GetString()!);

        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var next = (await refreshed.ReadJsonAsync()).GetProperty("refreshToken").GetString()!;
        Assert.Equal(HttpStatusCode.OK, (await api.CreateClient().RefreshAsync(next)).StatusCode);
    }

    public static TheoryData<IInterceptor> SignInFaults => new()
    {
        new CommandFault("INSERT INTO \"Sessions\"", new TransientFault()),
        new CommandFault("INSERT INTO \"RefreshTokens\"", new TransientFault()),
        new LostCommitAnswer(),
    };

    [Theory]
    [MemberData(nameof(SignInFaults), DisableDiscoveryEnumeration = true)]
    public async Task Signing_in_survives_a_short_fault(IInterceptor fault)
    {
        var email = $"fault.{Guid.NewGuid():N}@example.com";
        await _factory.CreateClient().RegisterAsync(email);
        await _factory.CreateClient().SignInAsync(email);

        var response = await _factory.With(fault).CreateClient().SignInAsync(email);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var sessionId = (await response.ReadJsonAsync()).GetProperty("sessionId").GetGuid();
        Assert.Equal(sessionId, Assert.Single(await ActiveSessionsAsync(email)));
    }

    public static TheoryData<IInterceptor> StartFaults => new()
    {
        new CommandFault("INSERT INTO \"Generations\"", new TransientFault()),
        new LostCommitAnswer(),
    };

    [Theory]
    [MemberData(nameof(StartFaults), DisableDiscoveryEnumeration = true)]
    public async Task Starting_a_generation_survives_a_short_fault(IInterceptor fault)
    {
        var signedIn = await _factory.CreateSignedInClientAsync($"fault.{Guid.NewGuid():N}@example.com");
        var client = _factory.With(fault).CreateClient();
        client.DefaultRequestHeaders.Authorization = signedIn.DefaultRequestHeaders.Authorization;

        var id = await client.StartGenerationAsync();

        var active = await (await client.GetAsync("/api/v1/generations/active")).ReadJsonAsync();
        Assert.Equal(id, active.GetProperty("id").GetString());
        var generation = await StoredGenerationAsync(id);
        Assert.True(_factory.R2.Contains(generation.SketchImage));
        using var scope = _factory.Services.CreateScope();
        Assert.Equal(1, await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().GenerationStarts
            .CountAsync(s => s.StartedAt == generation.CreatedAt));
    }

    [Fact]
    public async Task A_result_that_was_saved_while_the_answer_got_lost_counts_as_saved()
    {
        var client = await _factory.CreateSignedInClientAsync("fault.finish@example.com");
        var id = await client.StartGenerationAsync();
        await _factory.ProcessGenerationsAsync();
        _factory.Inference.Succeed(Guid.Parse(id));

        await _factory.With(new LostCommitAnswer()).Services.GetRequiredService<GenerationWorker>().RunOnceAsync();

        var generation = await StoredGenerationAsync(id);
        Assert.Equal(GenerationStatus.Succeeded, generation.Status);
        var artwork = await _factory.StoredArtworkAsync(generation.ArtworkId!);
        Assert.All([artwork.SketchedImage, artwork.AiImage, artwork.ThumbnailImage, artwork.OutlineImage],
            image => Assert.True(_factory.R2.Contains(image!)));
    }

    private async Task<Generation> StoredGenerationAsync(string id)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Generations
            .AsNoTracking()
            .SingleAsync(g => g.Id == Guid.Parse(id));
    }

    private async Task<List<Guid>> ActiveSessionsAsync(string email)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.Sessions
            .Where(s => s.RevokedAt == null && db.Users.Any(u => u.UserId == s.UserId && u.Email == email))
            .Select(s => s.Id)
            .ToListAsync();
    }
}
