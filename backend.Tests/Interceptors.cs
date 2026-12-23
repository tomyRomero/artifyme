using System.Data.Common;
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

// Fails the first command that contains the given SQL, either before it runs or once it has
public sealed class CommandFault(string sql, Exception error, bool onceItHasRun = false) : DbCommandInterceptor
{
    private bool _failed;

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData,
        InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        if (!onceItHasRun)
            FailOnce(command);
        return ValueTask.FromResult(result);
    }

    public override async ValueTask<DbDataReader> ReaderExecutedAsync(DbCommand command, CommandExecutedEventData eventData,
        DbDataReader result, CancellationToken cancellationToken = default)
    {
        if (onceItHasRun && command.CommandText.Contains(sql))
        {
            await result.DisposeAsync();
            FailOnce(command);
        }
        return result;
    }

    private void FailOnce(DbCommand command)
    {
        if (_failed || !command.CommandText.Contains(sql))
            return;
        _failed = true;
        throw error;
    }
}

// The first commit goes through, but the connection breaks before the answer arrives
public sealed class LostCommitAnswer : DbTransactionInterceptor
{
    private bool _lost;

    public override Task TransactionCommittedAsync(DbTransaction transaction, TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        if (_lost)
            return Task.CompletedTask;
        _lost = true;
        throw new TransientFault();
    }
}

public sealed class CommandLog : DbCommandInterceptor
{
    public List<string> Commands { get; } = [];

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData,
        InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        Commands.Add(command.CommandText);
        return ValueTask.FromResult(result);
    }
}

public static class InterceptorExtensions
{
    public static WebApplicationFactory<Program> With(this ApiFactory factory, IInterceptor interceptor) =>
        factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.ConfigureDbContext<ApplicationDbContext>(options => options.AddInterceptors(interceptor))));
}
