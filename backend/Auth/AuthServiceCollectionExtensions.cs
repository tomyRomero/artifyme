using System.Text;
using System.Threading.RateLimiting;
using ArtifyMe.Users;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;

namespace ArtifyMe.Auth;

public static class AuthServiceCollectionExtensions
{
    public static IServiceCollection AddJwtAuth(this IServiceCollection services, IConfiguration configuration)
    {
        var section = configuration.GetSection("JwtSettings");
        services.Configure<JwtSettings>(section);
        var settings = section.Get<JwtSettings>() ?? new JwtSettings();
        if (Encoding.UTF8.GetByteCount(settings.Secret ?? "") < 32)
        {
            throw new InvalidOperationException(
                "JwtSettings:Secret must be at least 32 bytes. For local development run: " +
                "dotnet user-secrets set \"JwtSettings:Secret\" \"$(openssl rand -base64 48)\" --project backend");
        }

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                // Keep "sub" and "email" instead of the long .NET claim URIs
                options.MapInboundClaims = false;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = settings.Issuer,
                    ValidAudience = settings.Audience,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Secret!)),
                    ValidateIssuerSigningKey = true,
                    ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                    ClockSkew = TimeSpan.FromMinutes(1),
                };
            });

        // Endpoints require auth unless marked [AllowAnonymous]
        services.AddAuthorization(options =>
            options.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

        var permitLimit = configuration.GetValue("RateLimiting:AuthPermitLimit", 10);
        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = (context, _) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString();
                return ValueTask.CompletedTask;
            };
            options.AddPolicy(RateLimitPolicies.Auth, httpContext => RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: RateLimitPolicies.CallerOf(httpContext),
                factory: _ => new FixedWindowRateLimiterOptions { PermitLimit = permitLimit, Window = TimeSpan.FromMinutes(1) }));
        });

        // UserService checks this one, because a policy on the endpoint would also count refused registrations
        var newAccountsPerDay = configuration.GetValue("RateLimiting:NewAccountsPerDay", 5);
        services.AddSingleton(_ => PartitionedRateLimiter.Create<string, string>(caller => RateLimitPartition.GetFixedWindowLimiter(
            caller, _ => new FixedWindowRateLimiterOptions { PermitLimit = newAccountsPerDay, Window = TimeSpan.FromDays(1) })));

        services.AddScoped<AuthService>();
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddScoped<PasswordService>();
        services.AddScoped<TokenService>();
        services.AddScoped<SessionService>();
        services.AddScoped<ISessionRepository, SessionRepository>();
        return services;
    }
}
