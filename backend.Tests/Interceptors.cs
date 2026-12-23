using System.Data.Common;
using ArtifyMe.Data;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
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

// Fails as many commands with this SQL as `times` says, before they run. With `onceItHasRun`, the
// first of them runs and then fails, as when the connection drops before the answer.
public sealed class CommandFault(string sql, Exception error, bool onceItHasRun = false, int times = 1) : DbCommandInterceptor
{
    private int _failures;

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData,
        InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        if (!onceItHasRun || _failures > 0)
            Fail(command);
        return ValueTask.FromResult(result);
    }

    public override async ValueTask<DbDataReader> ReaderExecutedAsync(DbCommand command, CommandExecutedEventData eventData,
        DbDataReader result, CancellationToken cancellationToken = default)
    {
        if (onceItHasRun && command.CommandText.Contains(sql))
        {
            await result.DisposeAsync();
            Fail(command);
        }
        return result;
    }

    public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(DbCommand command, CommandEventData eventData,
        InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        if (!onceItHasRun || _failures > 0)
            Fail(command);
        return ValueTask.FromResult(result);
    }

    public override ValueTask<int> NonQueryExecutedAsync(DbCommand command, CommandExecutedEventData eventData,
        int result, CancellationToken cancellationToken = default)
    {
        if (onceItHasRun)
            Fail(command);
        return ValueTask.FromResult(result);
    }

    private void Fail(DbCommand command)
    {
        if (_failures == times || !command.CommandText.Contains(sql))
            return;
        _failures++;
        throw error;
    }
}

// The first commit goes through, but the connection breaks before the answer arrives, and no other
// transaction starts for as many tries as given
public sealed class LostCommitAnswer(int downFor = 0) : DbTransactionInterceptor
{
    private bool _lost;
    private int _refused;

    public override ValueTask<InterceptionResult<DbTransaction>> TransactionStartingAsync(DbConnection connection,
        TransactionStartingEventData eventData, InterceptionResult<DbTransaction> result, CancellationToken cancellationToken = default)
    {
        if (_lost && _refused < downFor)
        {
            _refused++;
            throw new TransientFault();
        }
        return ValueTask.FromResult(result);
    }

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
    public static WebApplicationFactory<Program> With(this ApiFactory factory, params IInterceptor[] interceptors) =>
        factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.ConfigureDbContext<ApplicationDbContext>(options => options.AddInterceptors(interceptors))));
}
