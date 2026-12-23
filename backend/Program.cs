using System.Net;
using System.Text.Json;
using System.Text.Json.Serialization;
using ArtifyMe.Artworks;
using ArtifyMe.Auth;
using ArtifyMe.Data;
using ArtifyMe.Generations;
using ArtifyMe.Images;
using ArtifyMe.Inference;
using ArtifyMe.Notifications;
using ArtifyMe.Users;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Net.Http.Headers;
using IPNetwork = System.Net.IPNetwork;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "ConnectionStrings:DefaultConnection must be set. For local development run: " +
        "dotnet user-secrets set \"ConnectionStrings:DefaultConnection\" " +
        "\"Server=localhost,14331;Database=ArtifyMe;User ID=sa;Password=<MSSQL_SA_PASSWORD from .env>;TrustServerCertificate=True\" --project backend");
}
builder.Services.AddDbContext<ApplicationDbContext>(options => options.UseSqlServer(connectionString,
    sqlServer => sqlServer.EnableRetryOnFailure()));
builder.Services.AddHealthChecks().AddDbContextCheck<ApplicationDbContext>("database");

builder.Services.AddJwtAuth(builder.Configuration);
var imageStorage = builder.Services.AddImageStorage(builder.Configuration);
builder.Services.AddInferenceClient(builder.Configuration);
builder.Services.AddGenerations(builder.Configuration);
builder.Services.AddPushNotifications(builder.Configuration);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddScoped<UserService>();
builder.Services.AddScoped<UserRepository>();
builder.Services.AddScoped<ArtworkService>();
builder.Services.AddScoped<IArtworkRepository, ArtworkRepository>();

// Only browser clients need CORS
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy =>
    policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().WithExposedHeaders(HeaderNames.RetryAfter)));

// Sign-ins and new accounts are limited by address. Behind a proxy the caller's address is in a
// header anyone can write, so it is read only from the proxies named here. The alternative,
// ASPNETCORE_FORWARDEDHEADERS_ENABLED, reads it from every sender.
var knownProxies = builder.Configuration.GetSection("ForwardedHeaders:KnownProxies").Get<string[]>() ?? [];
var knownNetworks = builder.Configuration.GetSection("ForwardedHeaders:KnownNetworks").Get<string[]>() ?? [];
var hasKnownProxies = knownProxies.Length + knownNetworks.Length > 0;
if (hasKnownProxies)
{
    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        // The default trusts this machine
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();
        foreach (var proxy in knownProxies)
            options.KnownProxies.Add(IPAddress.Parse(proxy));
        foreach (var network in knownNetworks)
            options.KnownIPNetworks.Add(IPNetwork.Parse(network));

        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = null;
    });
}

builder.Services.AddControllers()
    .AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.SnakeCaseLower)));
builder.Services.AddOpenApi();
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
{
    // The app shows a title as it is, and some only name the status
    var problem = context.ProblemDetails;
    if (problem.Status is { } status && (problem.Title is null || problem.Title == ReasonPhrases.GetReasonPhrase(status)))
    {
        problem.Title = status switch
        {
            StatusCodes.Status401Unauthorized => "Your session has ended. Sign in again.",
            StatusCodes.Status404NotFound => "That couldn’t be found.",
            StatusCodes.Status429TooManyRequests => "Too many attempts. Wait a minute and try again.",
            _ => problem.Title,
        };
    }
});

var app = builder.Build();

if (imageStorage.Store == ImageStore.LocalFolder)
{
    app.Logger.LogInformation(
        "Images are kept in the local folder {Folder}. Set {MissingSettings} to store them in Cloudflare R2.",
        imageStorage.LocalFolder, string.Join(", ", imageStorage.MissingR2Settings));
}
else if (imageStorage.Store == ImageStore.Unavailable)
{
    app.Logger.LogWarning(
        "Image storage isn't set up, so requests that need images will answer 503. Set {MissingSettings}; see .env-example.",
        string.Join(", ", imageStorage.MissingR2Settings));
}

// ASPNETCORE_FORWARDEDHEADERS_ENABLED adds this by itself; twice, it would believe one address too many
if (hasKnownProxies)
    app.UseForwardedHeaders();
app.UseExceptionHandler();
// An error without a body gets one with a message the app can show
app.UseStatusCodePages();

if (app.Environment.IsDevelopment())
{
    // Anywhere else they are applied by hand while the API is stopped, see "Running it" in the README
    using var scope = app.Services.CreateScope();
    scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.Migrate();

    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(options => options.SwaggerEndpoint("/openapi/v1.json", "ArtifyMe API"));
}
else
{
    // Only outside development: there, plain HTTP lets a phone on the same network reach the API
    app.UseHttpsRedirection();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapHealthChecks("/health").AllowAnonymous();

app.Run();

// For WebApplicationFactory in the tests
public partial class Program { }
