using System.Net;
using ArtifyMe.Auth;
using ArtifyMe.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Auth;

public class RefreshTokenTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;
    private readonly HttpClient _client;

    public RefreshTokenTests(ApiFactory factory)
    {
        _factory = factory;
        _factory.Clock.Stop();
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task A_refresh_can_be_sent_again_when_its_answer_was_lost()
    {
        var first = await SignInAsync();
        await ExchangeAsync(first);
        _factory.Clock.Advance(TimeSpan.FromSeconds(30));
        await ExchangeAsync(first);
        _factory.Clock.Advance(TimeSpan.FromSeconds(30));

        var received = await ExchangeAsync(first);

        await ExchangeAsync(received);
    }

    [Fact]
    public async Task A_replaced_token_ends_the_session_after_a_minute()
    {
        var first = await SignInAsync();
        await ExchangeAsync(first);
        _factory.Clock.Advance(TimeSpan.FromSeconds(30));
        var newest = await ExchangeAsync(first);
        _factory.Clock.Advance(TimeSpan.FromSeconds(31));

        await AssertRefusedAsync(first);

        await AssertRefusedAsync(newest);
    }

    [Fact]
    public async Task A_replaced_token_ends_the_session_once_the_new_one_was_used()
    {
        var first = await SignInAsync();
        var newest = await ExchangeAsync(await ExchangeAsync(first));

        await AssertRefusedAsync(first);

        await AssertRefusedAsync(newest);
    }

    [Fact]
    public async Task The_token_of_a_lost_answer_no_longer_works_and_ends_the_session()
    {
        var first = await SignInAsync();
        var lost = await ExchangeAsync(first);
        var newest = await ExchangeAsync(first);

        await AssertRefusedAsync(lost);

        await AssertRefusedAsync(newest);
    }

    [Fact]
    public async Task Sending_a_refresh_again_twice_at_once_never_leaves_two_live_tokens()
    {
        var first = await SignInAsync();
        await ExchangeAsync(first);
        // The other one is saved between this one's read and save
        using var api = _factory.With(new BeforeSaving<RefreshToken>(_ => ExchangeAsync(first)));

        var response = await api.CreateClient().RefreshAsync(first);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(0, await CountLiveTokensAsync(first));
    }

    private async Task<string> SignInAsync()
    {
        var email = $"refresh.{Guid.NewGuid():N}@example.com";
        (await _client.RegisterAsync(email)).EnsureSuccessStatusCode();
        return await ReadTokenAsync(await _client.SignInAsync(email));
    }

    private async Task<string> ExchangeAsync(string refreshToken) =>
        await ReadTokenAsync(await _client.RefreshAsync(refreshToken));

    private static async Task<string> ReadTokenAsync(HttpResponseMessage response)
    {
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return (await response.ReadJsonAsync()).GetProperty("refreshToken").GetString()!;
    }

    private async Task AssertRefusedAsync(string refreshToken) =>
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.RefreshAsync(refreshToken)).StatusCode);

    // Of the session that the token belongs to
    private async Task<int> CountLiveTokensAsync(string refreshToken)
    {
        using var scope = _factory.Services.CreateScope();
        var hash = scope.ServiceProvider.GetRequiredService<TokenService>().HashRefreshToken(refreshToken);
        var tokens = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().RefreshTokens;
        return await tokens.CountAsync(t => t.RevokedAt == null && tokens.Any(own => own.TokenHash == hash && own.SessionId == t.SessionId));
    }
}
