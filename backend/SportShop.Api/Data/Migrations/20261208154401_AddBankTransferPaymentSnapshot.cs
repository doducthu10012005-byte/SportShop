using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SportShop.Api.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddBankTransferPaymentSnapshot : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "BankAccountNumber",
                table: "Payments",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BankName",
                table: "Payments",
                type: "nvarchar(200)",
                maxLength: 200,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BankTransferReference",
                table: "Payments",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Payments_BankTransferSnapshot",
                table: "Payments",
                sql: "([BankName] IS NULL AND [BankAccountNumber] IS NULL AND [BankTransferReference] IS NULL) OR ([BankName] IS NOT NULL AND [BankAccountNumber] IS NOT NULL AND [BankTransferReference] IS NOT NULL AND [ExpiresAt] IS NOT NULL)");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Payments_BankTransferSnapshot",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "BankAccountNumber",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "BankName",
                table: "Payments");

            migrationBuilder.DropColumn(
                name: "BankTransferReference",
                table: "Payments");
        }
    }
}
