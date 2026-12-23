using Microsoft.EntityFrameworkCore.Storage;

namespace ArtifyMe.Tests;

// A short fault, like SQL Server restarting or a dropped connection
public class TransientFault() : Exception("The connection was lost.");

// Stands in for SQL Server's retries, and like those it refuses a transaction that can't be retried as a whole
public class RetryAfterTransientFaults(ExecutionStrategyDependencies dependencies)
    : ExecutionStrategy(dependencies, maxRetryCount: Attempts - 1, maxRetryDelay: TimeSpan.FromMilliseconds(1))
{
    public const int Attempts = 4;

    protected override bool ShouldRetryOn(Exception exception) => exception is TransientFault;
}
