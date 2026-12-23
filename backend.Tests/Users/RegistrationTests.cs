using System.Net;
using ArtifyMe.Users;

namespace ArtifyMe.Tests.Users;

public class RegistrationTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public RegistrationTests(ApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Registering_one_email_twice_at_once_makes_one_account()
    {
        using var api = _factory.With(new BeforeSaving<User>(async _ =>
            (await _factory.CreateClient().RegisterAsync("twice@example.com")).EnsureSuccessStatusCode()));

        var second = await api.CreateClient().RegisterAsync("twice@example.com");

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal("An account with this email already exists.", (await second.ReadJsonAsync()).GetProperty("title").GetString());
    }
}
