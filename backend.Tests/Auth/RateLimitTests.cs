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
    [InlineData("203.0.113.1", "203.0.113.1", "203.0.113.2")]
    [InlineData("::ffff:203.0.113.3", "203.0.113.3", "::ffff:203.0.113.4")]
    // The first half of an IPv6 address is one home's network
    [InlineData("2001:db8:0:1::1", "2001:db8:0:1:ffff::2", "2001:db8:0:2::1")]
    public async Task One_address_can_only_make_so_many_accounts_a_day(string address, string sameCaller, string otherCaller)
    {
        using var api = BehindAProxy(newAccountsPerDay: 2);

        for (var account = 1; account <= 2; account++)
            Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, address)).StatusCode);
        var refused = await RegisterAsync(api, sameCaller);

        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.InRange(refused.Headers.RetryAfter!.Delta!.Value, TimeSpan.FromHours(23), TimeSpan.FromHours(24));
        var problem = await refused.ReadJsonAsync();
        Assert.Equal("Too many accounts were made from your network today. Try again in 24 hours.", problem.GetProperty("title").GetString());
        Assert.Equal("daily_limit", problem.GetProperty("code").GetString());
        Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, otherCaller)).StatusCode);
    }

    [Fact]
    public async Task A_refused_registration_says_how_long_the_wait_still_is()
    {
        using var api = BehindAProxy(newAccountsPerDay: 1);
        _factory.Clock.Stop();
        Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, "203.0.113.1")).StatusCode);
        _factory.Clock.Advance(TimeSpan.FromHours(20));

        var refused = await RegisterAsync(api, "203.0.113.1");

        Assert.Equal(TimeSpan.FromHours(4), refused.Headers.RetryAfter?.Delta);
        Assert.Equal("Too many accounts were made from your network today. Try again in 4 hours.",
            (await refused.ReadJsonAsync()).GetProperty("title").GetString());
        _factory.Clock.Advance(TimeSpan.FromHours(4));
        Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, "203.0.113.1")).StatusCode);
    }

    [Fact]
    public async Task A_registration_that_makes_no_account_does_not_count()
    {
        using var api = BehindAProxy(newAccountsPerDay: 2);
        var email = $"counted.{Guid.NewGuid():N}@example.com";

        Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, "203.0.113.1", email)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await RegisterAsync(api, "203.0.113.1", email)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await RegisterAsync(api, "203.0.113.1", "not an email")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await RegisterAsync(api, "203.0.113.1")).StatusCode);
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

    [Fact]
    public async Task A_host_that_turns_forwarded_headers_on_does_not_let_a_caller_choose_an_address()
    {
        // What the host's ASPNETCORE_FORWARDEDHEADERS_ENABLED sets. Its proxy adds the last address.
        using var api = LimitedToOneAttempt(connectionFrom: null, ("ForwardedHeaders_Enabled", "true"));

        Assert.Equal(HttpStatusCode.Unauthorized, await GuessAsync(api, forwardedFor: "198.51.100.1, 203.0.113.9"));
        Assert.Equal(HttpStatusCode.TooManyRequests, await GuessAsync(api, forwardedFor: "198.51.100.2, 203.0.113.9"));
        Assert.Equal(HttpStatusCode.Unauthorized, await GuessAsync(api, forwardedFor: "198.51.100.1, 203.0.113.10"));
    }

    private WebApplicationFactory<Program> LimitedToOneAttempt(string? connectionFrom, (string? Setting, string? Value) proxy) =>
        ApiWith(connectionFrom, ("RateLimiting:AuthPermitLimit", "1"), proxy);

    private WebApplicationFactory<Program> BehindAProxy(int newAccountsPerDay) =>
        ApiWith("10.0.0.7", ("RateLimiting:NewAccountsPerDay", newAccountsPerDay.ToString()), ("ForwardedHeaders:KnownProxies:0", "10.0.0.7"));

    private WebApplicationFactory<Program> ApiWith(string? connectionFrom, params (string? Name, string? Value)[] settings) =>
        _factory.WithWebHostBuilder(builder =>
        {
            foreach (var (name, value) in settings.Where(s => s.Name is not null))
                builder.UseSetting(name!, value);
            if (connectionFrom is not null)
                builder.ConfigureTestServices(services =>
                    services.AddSingleton<IStartupFilter>(new ConnectionsFrom(IPAddress.Parse(connectionFrom))));
        });

    private static async Task<HttpStatusCode> GuessAsync(WebApplicationFactory<Program> api, string forwardedFor) =>
        (await ClientFrom(api, forwardedFor).SignInAsync("guesser@example.com", "a guess")).StatusCode;

    private static Task<HttpResponseMessage> RegisterAsync(WebApplicationFactory<Program> api, string forwardedFor, string? email = null) =>
        ClientFrom(api, forwardedFor).RegisterAsync(email ?? $"new.{Guid.NewGuid():N}@example.com");

    private static HttpClient ClientFrom(WebApplicationFactory<Program> api, string forwardedFor)
    {
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Add("X-Forwarded-For", forwardedFor);
        return client;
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
