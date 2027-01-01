import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Administrator Accounts & Chartovia Matching Overview.
 * Strictly omits password hashes and auth tokens.
 */
export async function GET() {
  try {
    const [users, unmatchedTransactions, recentMatched, failedMatchLogs] =
      await Promise.all([
        prisma.user.findMany({
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            fullName: true,
            email: true,
            emailVerified: true,
            chartoviaUserId: true,
            chartoviaLinked: true,
            role: true,
            createdAt: true,
            _count: {
              select: { chartoviaTxs: true },
            },
          },
        }),
        prisma.chartoviaTransaction.findMany({
          where: { userId: null },
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            externalTransactionId: true,
            referenceCode: true,
            email: true,
            chartoviaUserId: true,
            username: true,
            amount: true,
            currency: true,
            transactionStatus: true,
            paymentConfirmed: true,
            matchStatus: true,
            createdAt: true,
          },
        }),
        prisma.chartoviaTransaction.findMany({
          where: { userId: { not: null } },
          orderBy: { createdAt: "desc" },
          take: 30,
          select: {
            id: true,
            externalTransactionId: true,
            referenceCode: true,
            email: true,
            amount: true,
            newBalance: true,
            matchStatus: true,
            createdAt: true,
            user: {
              select: { id: true, fullName: true, email: true },
            },
          },
        }),
        prisma.transactionAuditLog.findMany({
          where: {
            eventType: {
              in: [
                "UNMATCHED_ACCOUNT",
                "UNVERIFIED_ACCOUNT",
                "CONFLICT_DUPLICATE",
                "UNAUTHORIZED",
              ],
            },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
      ]);

    return NextResponse.json({
      accounts: users,
      unmatchedTransactions,
      recentMatched,
      failedMatchLogs,
    });
  } catch (error) {
    console.error("GET /api/admin/accounts error:", error);
    return NextResponse.json(
      { error: "Failed to load administrator account overview" },
      { status: 500 }
    );
  }
}
