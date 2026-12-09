using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace SportShop.Api.Tests;

public sealed partial class CustomerOrderTests
{
    [SqlDevelopmentFact]
    public Task BankTransferInstructionsUseTheCheckoutSnapshotAndBelongOnlyToTheOwner() => Run(async s =>
    {
        s.Config["Payment:BankName"] = "Fixture Bank A";
        s.Config["Payment:BankAccountNumber"] = "00001234";
        var buyer = await s.Account("buyer");
        var other = await s.Account("other");
        var admin = await s.Account("admin", "Admin");
        var variant = await s.Variant("shoe", 300000m, 5);
        await s.Fill(buyer, variant);
        var receipt = await s.Place(buyer, 2);
        Assert.Equal(201, receipt.Status);
        var id = receipt.Data.GetProperty("orderId").GetInt32();
        var code = receipt.Data.GetProperty("orderCode").GetString();
        var suffix = $"/{id}";
        var saved = await s.Db.Payments.AsNoTracking().SingleAsync(p => p.OrderId == id);
        Assert.Equal("Fixture Bank A", saved.BankName);
        Assert.Equal("00001234", saved.BankAccountNumber);
        Assert.Equal(code, saved.BankTransferReference);

        s.Config["Payment:BankName"] = "Fixture Bank B";
        s.Config["Payment:BankAccountNumber"] = "00005678";
        foreach (var status in new[] { "PENDING", "CONFIRMED" })
        {
            if (status == "CONFIRMED") Success(await Change(s, admin, id, status), status);
            var payment = Success(await s.Send(buyer, HttpMethod.Get, suffix), status).GetProperty("payment");
            var instructions = payment.GetProperty("bankTransferInstructions");
            Assert.Equal("Fixture Bank A", instructions.GetProperty("bankName").GetString());
            Assert.Equal("00001234", instructions.GetProperty("accountNumber").GetString());
            Assert.Equal(code, instructions.GetProperty("transferReference").GetString());
            Assert.True(instructions.GetProperty("validForMilliseconds").GetInt64() > 0);
            Assert.Equal(saved.Amount, payment.GetProperty("amount").GetDecimal());
            Assert.Equal(saved.ExpiresAt, payment.GetProperty("expiresAt").GetDateTime());
            Assert.False(payment.TryGetProperty("transactionCode", out _));
        }

        (await s.Send(other, HttpMethod.Get, suffix)).Error(404, "NOT_FOUND");
        (await s.Send(null, HttpMethod.Get, suffix)).Error(401, "UNAUTHORIZED");
        var list = await s.Send(buyer, HttpMethod.Get);
        Assert.Equal(200, list.Status);
        Assert.DoesNotContain("bankTransferInstructions", list.Body.GetRawText());
        Assert.DoesNotContain("00001234", list.Body.GetRawText());
        var adminDetail = await s.SendTo(admin, HttpMethod.Get, AdminOrders + suffix);
        Assert.Equal(200, adminDetail.Status);
        Assert.False(adminDetail.Data.GetProperty("payment").TryGetProperty("bankTransferInstructions", out _));
        Assert.DoesNotContain("00001234", adminDetail.Body.GetRawText());

        var cod = await Buy(s, buyer, variant);
        var codPayment = Success(await s.Send(buyer, HttpMethod.Get, $"/{cod}"), "PENDING").GetProperty("payment");
        Assert.Equal(JsonValueKind.Null, codPayment.GetProperty("bankTransferInstructions").ValueKind);
        var codSnapshot = await s.Db.Payments.AsNoTracking().SingleAsync(p => p.OrderId == cod);
        Assert.Null(codSnapshot.BankName);
        Assert.Null(codSnapshot.BankAccountNumber);
        Assert.Null(codSnapshot.BankTransferReference);
    });

    [SqlDevelopmentFact]
    public Task BankTransferInstructionsAreNullForLegacyIneligibleAndExpiredPayments() => Run(async s =>
    {
        EnableTestBank(s);
        var buyer = await s.Account("buyer");
        var admin = await s.Account("admin", "Admin");
        var variant = await s.Variant("shoe", 300000m, 6);

        async Task AssertHidden(int id, string orderStatus, string paymentStatus, bool overdue = false)
        {
            var payment = Success(await s.Send(buyer, HttpMethod.Get, $"/{id}"), orderStatus).GetProperty("payment");
            Assert.Equal(paymentStatus, payment.GetProperty("paymentStatus").GetString());
            Assert.Equal(overdue, payment.GetProperty("isOverdue").GetBoolean());
            Assert.Equal(JsonValueKind.Null, payment.GetProperty("bankTransferInstructions").ValueKind);
        }

        var legacy = await Buy(s, buyer, variant, 2);
        await s.Db.Payments.Where(p => p.OrderId == legacy).ExecuteUpdateAsync(update => update
            .SetProperty(p => p.BankName, (string?)null).SetProperty(p => p.BankAccountNumber, (string?)null)
            .SetProperty(p => p.BankTransferReference, (string?)null));
        await AssertHidden(legacy, "PENDING", "Pending");

        var expired = await Buy(s, buyer, variant, 2);
        var cutoff = await s.Db.Database.SqlQuery<DateTime>($"SELECT SYSUTCDATETIME() AS [Value]").SingleAsync();
        await SetDeadline(s, expired, cutoff);
        await AssertHidden(expired, "PENDING", "Pending", overdue: true);
        await s.Sweep();
        await AssertHidden(expired, "CANCELLED", "Expired");

        var cancelled = await Buy(s, buyer, variant, 2);
        Success(await Cancel(s, buyer, cancelled), "CANCELLED");
        await AssertHidden(cancelled, "CANCELLED", "Failed");

        var paid = await Buy(s, buyer, variant, 2);
        Success(await Confirm(s, admin, paid), "PENDING");
        await AssertHidden(paid, "PENDING", "Paid");
        Success(await Cancel(s, buyer, paid), "CANCELLED");
        await AssertHidden(paid, "CANCELLED", "RefundPending");
        Success(await Refund(s, admin, paid), "CANCELLED");
        await AssertHidden(paid, "CANCELLED", "Refunded");
    });
}
