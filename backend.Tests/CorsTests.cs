namespace ArtifyMe.Tests;

public class CorsTests : IClassFixture<ApiFactory>
{
    private const string WebApp = "https://app.example.com";

    private readonly ApiFactory _factory;

    public CorsTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Only_an_address_named_in_the_settings_may_call_from_a_browser()
    {
        using var api = _factory.WithWebHostBuilder(builder => builder.UseSetting("Cors:AllowedOrigins:0", WebApp));

        Assert.Equal([WebApp], await AllowedOriginAsync(api.CreateClient(), WebApp));
        Assert.Empty(await AllowedOriginAsync(api.CreateClient(), "https://elsewhere.example.com"));
        Assert.Empty(await AllowedOriginAsync(_factory.CreateClient(), WebApp));
    }

    [Fact]
    public async Task The_web_app_can_read_how_long_to_wait()
    {
        using var api = _factory.WithWebHostBuilder(builder => builder.UseSetting("Cors:AllowedOrigins:0", WebApp));

        var response = await GetAsync(api.CreateClient(), WebApp);

        Assert.Equal(["Retry-After"], response.Headers.GetValues("Access-Control-Expose-Headers"));
    }

    private static async Task<IEnumerable<string>> AllowedOriginAsync(HttpClient client, string origin) =>
        (await GetAsync(client, origin)).Headers.TryGetValues("Access-Control-Allow-Origin", out var allowed) ? allowed : [];

    private static Task<HttpResponseMessage> GetAsync(HttpClient client, string origin) =>
        client.SendAsync(new HttpRequestMessage(HttpMethod.Get, "/health") { Headers = { { "Origin", origin } } });
}
