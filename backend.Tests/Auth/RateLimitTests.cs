using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests.Auth;

public class RateLimitTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public RateLimitTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Too_many_login_attempts_get_429_with_a_retry_after_header()
    {
        using var limitedApi = _factory.WithWebHostBuilder(builder => builder.UseSetting("RateLimiting:AuthPermitLimit", "3"));
        var client = limitedApi.CreateClient();

        for (var attempt = 1; attempt <= 3; attempt++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.SignInAsync("guesser@example.com", $"guess number {attempt}")).StatusCode);
        }
        var blocked = await client.SignInAsync("guesser@example.com", "guess number 4");

        Assert.Equal(HttpStatusCode.TooManyRequests, blocked.StatusCode);
        Assert.True(blocked.Headers.RetryAfter?.Delta > TimeSpan.Zero);
    }

    [Theory]
    [InlineData("ForwardedHeaders:KnownProxies:0", "10.0.0.7")]
    [InlineData("ForwardedHeaders:KnownNetworks:0", "10.0.0.0/24")]
    public async Task Behind_a_proxy_named_in_the_settings_each_caller_has_their_own_limit(string setting, string proxy)
    {
        using var api = LimitedToOneAttempt(connectionFrom: "10.0.0.7", (setting, proxy));

        Assert.Equal(HttpStatusCode.Unauthorized, await GuessAsync(api, forwardedFor: "203.0.113.1"));
        Assert.Equal(HttpStatusCode.Unauthorized, await GuessAsync(api, forwardedFor: "203.0.113.2"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await GuessAsync(api, forwardedFor: "203.0.113.1"));
        // The proxy adds the real address at the end; what comes before it is the caller's word
        Assert.Equal(HttpStatusCode.TooManyRequests, await GuessAsync(api, forwardedFor: "198.51.100.9, 203.0.113.1"));
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("ForwardedHeaders:KnownProxies:0", "10.0.0.7")]
    public async Task A_caller_from_anywhere_else_cannot_choose_an_address(string? setting, string? proxy)
    {
        using var api = LimitedToOneAttempt(connectionFrom: "203.0.113.9", (setting, proxy));

        Assert.Equal(HttpStatusCode.Unauthorized, await GuessAsync(api, forwardedFor: "198.51.100.1"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await GuessAsync(api, forwardedFor: "198.51.100.2"));
    }

    private WebApplicationFactory<Program> LimitedToOneAttempt(string connectionFrom, (string? Setting, string? Value) proxy) =>
        _factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("RateLimiting:AuthPermitLimit", "1");
            if (proxy.Setting is not null)
                builder.UseSetting(proxy.Setting, proxy.Value);
            builder.ConfigureTestServices(services =>
                services.AddSingleton<IStartupFilter>(new ConnectionsFrom(IPAddress.Parse(connectionFrom))));
        });

    private static async Task<HttpStatusCode> GuessAsync(WebApplicationFactory<Program> api, string forwardedFor)
    {
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Add("X-Forwarded-For", forwardedFor);
        return (await client.SignInAsync("guesser@example.com", "a guess")).StatusCode;
    }

    // The test server has no real connection, so it has no address either
    private sealed class ConnectionsFrom(IPAddress address) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((context, following) =>
            {
                context.Connection.RemoteIpAddress = address;
                return following(context);
            });
            next(app);
        };
    }
}
