using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArtifyMe.Migrations
{
    /// <inheritdoc />
    public partial class SendGenerationsFromTheWorker : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "InferenceJobId",
                table: "Generations");

            migrationBuilder.AddColumn<int>(
                name: "Attempts",
                table: "Generations",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "RetryAt",
                table: "Generations",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "SentAt",
                table: "Generations",
                type: "datetime2",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Attempts",
                table: "Generations");

            migrationBuilder.DropColumn(
                name: "RetryAt",
                table: "Generations");

            migrationBuilder.DropColumn(
                name: "SentAt",
                table: "Generations");

            migrationBuilder.AddColumn<string>(
                name: "InferenceJobId",
                table: "Generations",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);
        }
    }
}
