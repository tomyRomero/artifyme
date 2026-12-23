using ArtifyMe.Data;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;

namespace ArtifyMe.Tests;

// Runs once, just before a T is added or changed in the database
public sealed class BeforeSaving<T>(Func<DbContext, Task> action) : SaveChangesInterceptor where T : class
{
    private bool _ran;

    public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData,
        InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (!_ran && eventData.Context!.ChangeTracker.Entries<T>().Any(entry => entry.State is EntityState.Added or EntityState.Modified))
        {
            _ran = true;
            await action(eventData.Context);
        }
        return result;
    }
}

public static class InterceptorExtensions
{
    public static WebApplicationFactory<Program> With(this ApiFactory factory, IInterceptor interceptor) =>
        factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.ConfigureDbContext<ApplicationDbContext>(options => options.AddInterceptors(interceptor))));
}
