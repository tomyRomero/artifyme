using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArtifyMe.Migrations
{
    /// <inheritdoc />
    public partial class AddGenerationStarts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Generations_CreatedAt",
                table: "Generations");

            migrationBuilder.CreateTable(
                name: "GenerationStarts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GenerationStarts", x => x.Id);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GenerationStarts_StartedAt",
                table: "GenerationStarts",
                column: "StartedAt");

            migrationBuilder.Sql("INSERT INTO GenerationStarts (StartedAt) SELECT CreatedAt FROM Generations");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GenerationStarts");

            migrationBuilder.CreateIndex(
                name: "IX_Generations_CreatedAt",
                table: "Generations",
                column: "CreatedAt");
        }
    }
}
