import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  CHARTOVIA_BASE_URL,
  formatChartoviaWithdrawalMessage,
  getChartoviaCorsHeaders,
  verifyChartoviaAuth,
} from "@/lib/chartovia";
import {
  ensureDailyPrefixForDate,
  getNairobiDateString,
} from "@/lib/prefix-engine";

const ALPHANUM = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function randomUpperAlnum(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ALPHANUM[bytes[i] % ALPHANUM.length];
  }
  return out;
}

const CONFIRMED_STATUSES = new Set([
  "CONFIRMED",
  "COMPLETED",
  "SUCCESS",
  "PAID",
]);

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: getChartoviaCorsHeaders(),
  });
}

export async function GET(request: NextRequest) {
  try {
    const auth = verifyChartoviaAuth({
      authHeader: request.headers.get("authorization"),
      apiKeyHeader: request.headers.get("x-api-key"),
      signatureHeader: request.headers.get("x-chartovia-signature"),
      rawBody: "",
    });

    // Allow GET with API key alone for admin/ledger inspection
    const expectedKey = process.env.CHARTOVIA_API_KEY;
    const providedKey = (
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      request.headers.get("x-api-key") ||
      ""
    ).trim();

    if (!auth.ok && (!expectedKey || providedKey !== expectedKey)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [transactions, auditLogs, latestConfirmed] = await Promise.all([
      prisma.chartoviaTransaction.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.transactionAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.chartoviaTransaction.findFirst({
        where: { paymentConfirmed: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json(
      {
        platformUrl: CHARTOVIA_BASE_URL,
        currentBalance: latestConfirmed?.newBalance ?? 0,
        transactions,
        auditLogs,
      },
      { headers: getChartoviaCorsHeaders() }
    );
  } catch (error) {
    console.error("GET /api/chartovia/withdrawals error:", error);
    return NextResponse.json(
      { error: "Failed to load Chartovia ledger" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  // 1. Authenticate & verify HMAC signature
  const auth = verifyChartoviaAuth({
    authHeader: request.headers.get("authorization"),
    apiKeyHeader: request.headers.get("x-api-key"),
    signatureHeader: request.headers.get("x-chartovia-signature"),
    rawBody,
  });

  if (!auth.ok) {
    await prisma.transactionAuditLog.create({
      data: {
        externalTransactionId: null,
        eventType: "UNAUTHORIZED",
        statusCode: 401,
        details: auth.reason || "Authentication failed",
      },
    });
    return NextResponse.json(
      { error: auth.reason || "Unauthorized" },
      { status: 401 }
    );
  }

  // 2. Parse and validate payload
  let payload: {
    transactionId?: string;
    username?: string;
    amount?: number | string;
    currency?: string;
    transactionReference?: string;
    transactionStatus?: string;
    transactionTimestamp?: string;
    paymentConfirmed?: boolean;
  };

  try {
    payload = JSON.parse(rawBody);
  } catch {
    await prisma.transactionAuditLog.create({
      data: {
        eventType: "INVALID_PAYLOAD",
        statusCode: 400,
        details: "Malformed JSON body",
      },
    });
    return NextResponse.json({ error: "Malformed JSON body" }, { status: 400 });
  }

  const transactionId = payload.transactionId?.trim();
  const username = payload.username?.trim();
  const amount = Number(payload.amount);
  const currency = (payload.currency || "KES").trim().toUpperCase();
  const externalReference = payload.transactionReference?.trim() || null;
  const transactionStatus = (payload.transactionStatus || "")
    .trim()
    .toUpperCase();
  const txDate = payload.transactionTimestamp
    ? new Date(payload.transactionTimestamp)
    : new Date();

  if (
    !transactionId ||
    !username ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !transactionStatus ||
    Number.isNaN(txDate.getTime())
  ) {
    await prisma.transactionAuditLog.create({
      data: {
        externalTransactionId: transactionId || null,
        eventType: "INVALID_PAYLOAD",
        statusCode: 400,
        details:
          "Missing or invalid transactionId, username, positive amount, transactionStatus, or transactionTimestamp.",
      },
    });
    return NextResponse.json(
      {
        error:
          "transactionId, username, positive amount, transactionStatus, and valid transactionTimestamp are required.",
      },
      { status: 400 }
    );
  }

  const isConfirmed =
    payload.paymentConfirmed === true &&
    CONFIRMED_STATUSES.has(transactionStatus);

  // Resolve daily prefix for the transaction's Nairobi calendar date before entering SQLite transaction
  const nairobiDate = getNairobiDateString(txDate);
  const dailyPrefixRecord = await ensureDailyPrefixForDate(nairobiDate);
  const dailyPrefix = dailyPrefixRecord.prefix;

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.chartoviaTransaction.findUnique({
        where: { externalTransactionId: transactionId },
      });

      // Duplicate confirmed event -> idempotent return, do not increase balance
      if (existing && existing.paymentConfirmed) {
        await tx.transactionAuditLog.create({
          data: {
            externalTransactionId: transactionId,
            eventType: "DUPLICATE_IGNORED",
            statusCode: 200,
            details: `Duplicate confirmed event ignored; retained reference ${existing.referenceCode} and balance ${existing.newBalance.toFixed(2)}.`,
          },
        });
        return {
          status: 200,
          body: {
            duplicate: true,
            transactionId,
            referenceCode: existing.referenceCode,
            paymentConfirmed: true,
            previousBalance: existing.previousBalance,
            newBalance: existing.newBalance,
            messageId: existing.messageId,
          },
        };
      }

      const latestConfirmed = await tx.chartoviaTransaction.findFirst({
        where: { paymentConfirmed: true },
        orderBy: [{ createdAt: "desc" }],
      });
      const currentBalance = latestConfirmed?.newBalance ?? 0;

      // Retain existing reference if transaction was previously seen as pending/unconfirmed
      let referenceCode = existing?.referenceCode ?? "";
      if (!referenceCode) {
        for (let attempt = 0; attempt < 25; attempt++) {
          const candidate = `${dailyPrefix}${randomUpperAlnum(3)}${randomUpperAlnum(4)}`;
          const clash = await tx.referenceRecord.findUnique({
            where: { referenceCode: candidate },
          });
          if (!clash) {
            referenceCode = candidate;
            break;
          }
        }
        if (!referenceCode) {
          throw new Error("Failed to allocate unique 10-character reference");
        }

        await tx.referenceRecord.create({
          data: {
            referenceCode,
            dailyPrefix,
            calendarDate: nairobiDate,
            referenceType: "CHARTOVIA_WITHDRAWAL",
            amount,
            recipient: username,
          },
        });
      }

      if (!isConfirmed) {
        const saved = existing
          ? await tx.chartoviaTransaction.update({
              where: { id: existing.id },
              data: {
                transactionStatus,
                paymentConfirmed: false,
                previousBalance: currentBalance,
                newBalance: currentBalance,
              },
            })
          : await tx.chartoviaTransaction.create({
              data: {
                externalTransactionId: transactionId,
                externalReference,
                referenceCode,
                username,
                amount,
                currency,
                transactionStatus,
                paymentConfirmed: false,
                previousBalance: currentBalance,
                newBalance: currentBalance,
                transactionTimestamp: txDate,
              },
            });

        await tx.transactionAuditLog.create({
          data: {
            externalTransactionId: transactionId,
            eventType:
              transactionStatus === "PENDING"
                ? "PENDING_IGNORED"
                : "FAILED_IGNORED",
            statusCode: 202,
            details: `Non-confirmed status (${transactionStatus}, paymentConfirmed=${String(
              payload.paymentConfirmed
            )}); balance unchanged at ${currentBalance.toFixed(2)}.`,
          },
        });

        return {
          status: 202,
          body: {
            duplicate: false,
            transactionId,
            referenceCode: saved.referenceCode,
            paymentConfirmed: false,
            previousBalance: currentBalance,
            newBalance: currentBalance,
            message: null,
          },
        };
      }

      // Genuinely confirmed payout -> atomically increment balance & post SMS to MPESA inbox
      const newBalance = Number((currentBalance + amount).toFixed(2));
      const smsBody = formatChartoviaWithdrawalMessage({
        referenceCode,
        amount,
        newBalance,
        transactionTimestamp: txDate,
      });

      const mpesaContact = await tx.contact.upsert({
        where: { phone: "MPESA" },
        update: { updatedAt: txDate },
        create: {
          name: "MPESA",
          phone: "MPESA",
          avatarColor: "#10b981",
          notes: "Safaricom M-PESA",
        },
      });

      const message = await tx.message.create({
        data: {
          contactId: mpesaContact.id,
          direction: "INBOUND",
          body: smsBody,
          status: "RECEIVED",
          provider: "chartovia",
          providerSid: referenceCode,
          createdAt: txDate,
        },
      });

      await tx.referenceRecord.update({
        where: { referenceCode },
        data: { messageId: message.id },
      });

      const savedTx = existing
        ? await tx.chartoviaTransaction.update({
            where: { id: existing.id },
            data: {
              transactionStatus,
              paymentConfirmed: true,
              previousBalance: currentBalance,
              newBalance,
              transactionTimestamp: txDate,
              messageId: message.id,
            },
          })
        : await tx.chartoviaTransaction.create({
            data: {
              externalTransactionId: transactionId,
              externalReference,
              referenceCode,
              username,
              amount,
              currency,
              transactionStatus,
              paymentConfirmed: true,
              previousBalance: currentBalance,
              newBalance,
              transactionTimestamp: txDate,
              messageId: message.id,
            },
          });

      await tx.transactionAuditLog.create({
        data: {
          externalTransactionId: transactionId,
          eventType: "CONFIRMED_PAYOUT",
          statusCode: 201,
          details: `Confirmed Ksh${amount.toFixed(
            2
          )} from ${username}; ref=${referenceCode}; balance ${currentBalance.toFixed(
            2
          )} -> ${newBalance.toFixed(2)}.`,
        },
      });

      return {
        status: 201,
        body: {
          duplicate: false,
          transactionId: savedTx.externalTransactionId,
          referenceCode: savedTx.referenceCode,
          dailyPrefix,
          paymentConfirmed: true,
          previousBalance: savedTx.previousBalance,
          newBalance: savedTx.newBalance,
          message,
        },
      };
    });

    return NextResponse.json(
      {
        platformUrl: CHARTOVIA_BASE_URL,
        ...result.body,
      },
      { status: result.status, headers: getChartoviaCorsHeaders() }
    );
  } catch (error) {
    console.error("POST /api/chartovia/withdrawals error:", error);
    return NextResponse.json(
      { error: "Failed to process Chartovia withdrawal" },
      { status: 500 }
    );
  }
}
