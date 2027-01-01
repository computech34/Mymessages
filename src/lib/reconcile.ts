import { prisma } from "@/lib/prisma";
import { formatChartoviaWithdrawalMessage } from "@/lib/chartovia";

/**
 * Reconciles any previously unmatched confirmed Chartovia withdrawal transactions
 * for an email address once that user registers and verifies their email.
 */
export async function reconcileUnmatchedChartoviaTransactions(
  userId: string,
  normalizedEmail: string
) {
  return prisma.$transaction(async (tx) => {
    const pendingMatches = await tx.chartoviaTransaction.findMany({
      where: {
        email: normalizedEmail,
        userId: null,
        paymentConfirmed: true,
      },
      orderBy: { transactionTimestamp: "asc" },
    });

    if (pendingMatches.length === 0) {
      return { reconciledCount: 0 };
    }

    const latestForUser = await tx.chartoviaTransaction.findFirst({
      where: { userId, paymentConfirmed: true },
      orderBy: { createdAt: "desc" },
    });
    let runningBalance = latestForUser?.newBalance ?? 0;

    const mpesaContact = await tx.contact.upsert({
      where: { userId_phone: { userId, phone: "MPESA" } },
      update: { updatedAt: new Date() },
      create: {
        userId,
        name: "MPESA",
        phone: "MPESA",
        avatarColor: "#10b981",
        notes: "Safaricom M-PESA",
      },
    });

    let linkedChartoviaUserId: string | null = null;

    for (const item of pendingMatches) {
      const prevBal = runningBalance;
      const nextBal = Number((prevBal + item.amount).toFixed(2));
      runningBalance = nextBal;

      if (item.chartoviaUserId) {
        linkedChartoviaUserId = item.chartoviaUserId;
      }

      const smsBody = formatChartoviaWithdrawalMessage({
        referenceCode: item.referenceCode,
        amount: item.amount,
        newBalance: nextBal,
        transactionTimestamp: item.transactionTimestamp,
      });

      const msg = await tx.message.create({
        data: {
          contactId: mpesaContact.id,
          direction: "INBOUND",
          body: smsBody,
          status: "RECEIVED",
          provider: "chartovia",
          providerSid: item.referenceCode,
          createdAt: item.transactionTimestamp,
        },
      });

      await tx.chartoviaTransaction.update({
        where: { id: item.id },
        data: {
          userId,
          matchStatus: "MATCHED",
          previousBalance: prevBal,
          newBalance: nextBal,
          messageId: msg.id,
        },
      });

      await tx.transactionAuditLog.create({
        data: {
          externalTransactionId: item.externalTransactionId,
          eventType: "RECONCILED_ON_VERIFICATION",
          statusCode: 200,
          details: `Matched deferred transaction ${item.externalTransactionId} (ref=${item.referenceCode}) to verified user ${normalizedEmail}; balance ${prevBal.toFixed(
            2
          )} -> ${nextBal.toFixed(2)}.`,
        },
      });
    }

    await tx.user.update({
      where: { id: userId },
      data: {
        chartoviaLinked: true,
        ...(linkedChartoviaUserId ? { chartoviaUserId: linkedChartoviaUserId } : {}),
      },
    });

    return { reconciledCount: pendingMatches.length };
  });
}
