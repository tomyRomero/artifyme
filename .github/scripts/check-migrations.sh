#!/usr/bin/env bash
# Applies every EF Core migration to a real SQL Server and checks that existing drawings and
# generations are kept, both when migrating forward and when rolling back.
#
# In CI, SQL Server runs as the "mssql" container on port 1433. To run it locally against the
# compose database, after `dotnet build backend`:
#   MSSQL_CONTAINER=artifyme-sqlserver-1 MSSQL_PORT=14331 SA_PASSWORD=<from .env> .github/scripts/check-migrations.sh
# It works in its own artifyme_ci database, which it recreates at the start and drops at the end.
set -euo pipefail

: "${SA_PASSWORD:?SA_PASSWORD must be set}"
MSSQL_CONTAINER="${MSSQL_CONTAINER:-mssql}"
MSSQL_PORT="${MSSQL_PORT:-1433}"
export ConnectionStrings__DefaultConnection="Server=localhost,${MSSQL_PORT};Database=artifyme_ci;User ID=sa;Password=${SA_PASSWORD};TrustServerCertificate=True"
BEFORE_JSON=20240906161010_artworkadditon
BEFORE_WORKER=20261002131112_AddSessionPushTokens

sqlcmd() {
  docker exec "$MSSQL_CONTAINER" /opt/mssql-tools18/bin/sqlcmd -C -S localhost -U sa -P "$SA_PASSWORD" "$@"
}
# -I: SQL Server needs quoted identifiers on to write to a table with a filtered index
sql() {
  sqlcmd -I -d artifyme_ci -h -1 -W -b -Q "SET NOCOUNT ON; $1" | tr -d '\r' | sed 's/[[:space:]]*$//'
}
ef() { dotnet ef "$@" --project backend --no-build; }
expect() {
  if [ "$3" != "$2" ]; then
    echo "$1. Expected: $2 Actual: $3"
    exit 1
  fi
}

echo "Starting from an empty artifyme_ci database"
sqlcmd -b -Q "DROP DATABASE IF EXISTS artifyme_ci;"

echo "Checking the model and migrations are in sync"
ef migrations has-pending-model-changes

echo "Creating the schema as it was before strokes moved to JSON, with one user and one drawing"
ef database update "$BEFORE_JSON"
sql "INSERT INTO Users (FirstName, LastName, Email, PasswordHash, Salt, CreatedAt)
     VALUES ('CI', 'User', 'CI@Example.com', 'legacy-hash', 'legacy-salt', SYSUTCDATETIME());
     INSERT INTO Artworks (Id, UserEmail, Title, CreationDateTime) VALUES ('ci-art', 'ci@example.com', 'CI', SYSUTCDATETIME());
     INSERT INTO PathData (ArtworkId, Color, Paths, Size)
     VALUES ('ci-art', '#000', '[\"M1,1 \",\"2,2 \"]', 2), ('ci-art', '#f00', '[\"M5,5 \"]', 6);"

echo "Adding a generation in progress and a finished one, from before the worker sent them"
ef database update "$BEFORE_WORKER"
strokes='[{"Brush":"pen","Color":"#000","Path":["M1,1 "],"Size":2}]'
sql "INSERT INTO Generations (Id, UserId, Title, Description, Prompt, SketchImage, InferenceJobId, Status, Step, TotalSteps, CreatedAt, UpdatedAt, Version, Paths)
     SELECT NEWID(), UserId, 'Active', 'CI', 'CI', 'ci.png', 'job-1', 'Running', 3, 21, SYSUTCDATETIME(), SYSUTCDATETIME(), NEWID(), '$strokes' FROM Users
     UNION ALL
     SELECT NEWID(), UserId, 'Finished', 'CI', 'CI', 'ci.png', 'job-2', 'Succeeded', 21, 21, SYSUTCDATETIME(), SYSUTCDATETIME(), NEWID(), '$strokes' FROM Users;"

echo "Applying the remaining migrations"
ef database update
expected='[{"Color":"#000","Path":["M1,1 ","2,2 "],"Size":2},{"Color":"#f00","Path":["M5,5 "],"Size":6}]'
expect "The strokes should be copied" "$expected" "$(sql "SELECT Paths FROM Artworks WHERE Id = 'ci-art';")"
expect "The artwork should be linked to its owner, with the email in lower case" "ci@example.com" \
  "$(sql "SELECT u.Email FROM Artworks a JOIN Users u ON u.UserId = a.UserId WHERE a.Id = 'ci-art';")"

generation() { sql "SELECT CONCAT(Status, ' ', $1, ' ', Paths) FROM Generations WHERE Title = '$2';"; }
expect "The generation in progress should be sent again, with its strokes" \
  "Running 0 not sent $strokes" "$(generation "Attempts, ' ', IIF(SentAt IS NULL, 'not sent', 'sent')" Active)"
expect "The finished generation should keep no strokes" "Succeeded 0 []" "$(generation Attempts Finished)"
expect "Both generations should count toward the limit for everyone" "2" \
  "$(sql "SELECT COUNT(*) FROM GenerationStarts WHERE StartedAt IN (SELECT CreatedAt FROM Generations);")"

echo "Rolling back to before the worker sent generations"
ef database update "$BEFORE_WORKER"
expect "The generation in progress should be kept without a job" \
  "Running no job $strokes" "$(generation "ISNULL(InferenceJobId, 'no job')" Active)"
expect "The finished generation should be kept" "Succeeded no job []" "$(generation "ISNULL(InferenceJobId, 'no job')" Finished)"

echo "Rolling back and checking the owner email and strokes return in order"
ef database update "$BEFORE_JSON"
expect "The strokes should return in order" "#000,#f00" \
  "$(sql "SELECT STRING_AGG(Color, ',') WITHIN GROUP (ORDER BY Id) FROM PathData WHERE ArtworkId = 'ci-art';")"
expect "The owner's email should return" "ci@example.com" \
  "$(sql "SELECT UserEmail FROM Artworks WHERE Id = 'ci-art';")"

sqlcmd -b -Q "ALTER DATABASE artifyme_ci SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE artifyme_ci;"
echo "Migrations OK"
