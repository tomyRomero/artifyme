using System.Net;
using System.Net.Http.Headers;

namespace ArtifyMe.Tests;

// The app shows a problem's title as it is, so none may be empty or technical
public class ProblemDetailsTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public ProblemDetailsTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task A_missing_or_refused_token_says_to_sign_in_again()
    {
        var client = _factory.CreateClient();
        await AssertProblemAsync(await client.GetAsync("/api/v1/users/me"), HttpStatusCode.Unauthorized, "Your session has ended. Sign in again.");

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "not-a-token");
        await AssertProblemAsync(await client.GetAsync("/api/v1/users/me"), HttpStatusCode.Unauthorized, "Your session has ended. Sign in again.");
    }

    [Theory]
    [InlineData("/api/v1/nothing-here")]
    [InlineData("/api/v1/images/missing.webp")]
    public async Task Something_that_does_not_exist_says_so(string url)
    {
        var client = await _factory.CreateSignedInClientAsync($"missing.{url.Length}@example.com");

        await AssertProblemAsync(await client.GetAsync(url), HttpStatusCode.NotFound, "That couldn’t be found.");
    }

    [Fact]
    public async Task Too_many_attempts_say_when_to_try_again()
    {
        using var api = _factory.WithWebHostBuilder(builder => builder.UseSetting("RateLimiting:AuthPermitLimit", "1"));
        var client = api.CreateClient();
        await client.SignInAsync("someone@example.com");

        var response = await client.SignInAsync("someone@example.com");

        await AssertProblemAsync(response, HttpStatusCode.TooManyRequests, "Too many attempts. Wait a minute and try again.");
    }

    [Fact]
    public async Task A_message_of_its_own_is_kept()
    {
        var response = await _factory.CreateClient().SignInAsync("nobody@example.com");

        await AssertProblemAsync(response, HttpStatusCode.Unauthorized, "Invalid email or password.");
    }

    private static async Task AssertProblemAsync(HttpResponseMessage response, HttpStatusCode status, string title)
    {
        Assert.Equal(status, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal(title, (await response.ReadJsonAsync()).GetProperty("title").GetString());
    }
}
