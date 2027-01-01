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
    const expectedKey = process.env.CHARTOVIA_API_KEY;
    const providedKey = (
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
      request.headers.get("x-api-key") ||
      ""
    ).trim();

    // Allow same-origin Admin Dashboard requests or authenticated API requests
    const isAdminUi = request.nextUrl.searchParams.get("admin") === "1";

    if (!isAdminUi && (!expectedKey || providedKey !== expectedKey)) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: getChartoviaCorsHeaders() }
      );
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
      { status: 500, headers: getChartoviaCorsHeaders() }
    );
  }
}

export async function POST(request: NextRequest) {
  let rawBody = "";
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400, headers: getChartoviaCorsHeaders() }
    );
  }

  // 1. Authenticate & verify HMAC signature or API key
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
      { status: 401, headers: getChartoviaCorsHeaders() }
    );
  }

  // 2. Parse and validate payload (supports snake_case and camelCase fields)
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    await prisma.transactionAuditLog.create({
      data: {
        eventType: "INVALID_PAYLOAD",
        statusCode: 400,
        details: "Malformed JSON body",
      },
    });
    return NextResponse.json(
      { error: "Malformed JSON body" },
      { status: 400, headers: getChartoviaCorsHeaders() }
    );
  }

  const eventId = String(payload.event_id ?? payload.eventId ?? "").trim() || null;
  const transactionId = String(
    payload.transaction_id ?? payload.transactionId ?? ""
  ).trim();
  const username = String(payload.username ?? "").trim();
  const amount = Number(payload.amount);
  const currency = String(payload.currency ?? "KES")
    .trim()
    .toUpperCase();
  const externalReference =
    String(
      payload.transaction_reference ?? payload.transactionReference ?? ""
    ).trim() || null;
  const transactionStatus = String(
    payload.transaction_status ?? payload.transactionStatus ?? ""
  )
    .trim()
    .toUpperCase();
  const paymentStatus = String(
    payload.payment_status ?? payload.paymentStatus ?? ""
  )
    .trim()
    .toUpperCase();
  const paymentMethod =
    String(payload.payment_method ?? payload.paymentMethod ?? "").trim() ||
    null;
  const rawTimestamp = String(
    payload.transaction_timestamp ?? payload.transactionTimestamp ?? ""
  ).trim();
  const txDate = rawTimestamp ? new Date(rawTimestamp) : new Date();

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
          "Missing or invalid transaction_id, username, positive amount, transaction_status, or transaction_timestamp.",
      },
    });
    return NextResponse.json(
      {
        error:
          "transaction_id, username, positive amount, transaction_status, and valid transaction_timestamp are required.",
      },
      { status: 400, headers: getChartoviaCorsHeaders() }
    );
  }

  const paymentConfirmedFlag =
    payload.payment_confirmed === true ||
    payload.paymentConfirmed === true ||
    CONFIRMED_STATUSES.has(paymentStatus);

  const isConfirmed =
    paymentConfirmedFlag && CONFIRMED_STATUSES.has(transactionStatus);

  const nairobiDate = getNairobiDateString(txDate);
  const dailyPrefixRecord = await ensureDailyPrefixForDate(nairobiDate);
  const dailyPrefix = dailyPrefixRecord.prefix;

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Check event_id conflict
      if (eventId) {
        const existingEvent = await tx.chartoviaTransaction.findUnique({
          where: { eventId },
        });
        if (existingEvent) {
          const isConflicting =
            existingEvent.externalTransactionId !== transactionId ||
            existingEvent.amount !== amount;
          if (isConflicting) {
            await tx.transactionAuditLog.create({
              data: {
                externalTransactionId: transactionId,
                eventType: "CONFLICT_DUPLICATE",
                statusCode: 409,
                details: `Conflicting event_id ${eventId} for transaction ${transactionId}.`,
              },
            });
            return {
              status: 409,
              body: {
                error: "Conflicting duplicate event_id",
                event_id: eventId,
                transaction_id: transactionId,
              },
            };
          }

          await tx.transactionAuditLog.create({
            data: {
              externalTransactionId: transactionId,
              eventType: "DUPLICATE_IGNORED",
              statusCode: 200,
              details: `Duplicate event_id ${eventId} ignored; retained reference ${existingEvent.referenceCode} and balance ${existingEvent.newBalance.toFixed(2)}.`,
            },
          });
          return {
            status: 200,
            body: {
              duplicate: true,
              event_id: eventId,
              transaction_id: transactionId,
              reference_code: existingEvent.referenceCode,
              referenceCode: existingEvent.referenceCode,
              payment_confirmed: existingEvent.paymentConfirmed,
              previous_balance: existingEvent.previousBalance,
              new_balance: existingEvent.newBalance,
              newBalance: existingEvent.newBalance,
              message_id: existingEvent.messageId,
            },
          };
        }
      }

      const existing = await tx.chartoviaTransaction.findUnique({
        where: { externalTransactionId: transactionId },
      });

      // Duplicate confirmed transaction_id -> 409 if conflicting amount, 200 if idempotent retry
      if (existing && existing.paymentConfirmed) {
        const isConflicting =
          existing.amount !== amount || existing.username !== username;
        if (isConflicting) {
          await tx.transactionAuditLog.create({
            data: {
              externalTransactionId: transactionId,
              eventType: "CONFLICT_DUPLICATE",
              statusCode: 409,
              details: `Conflicting duplicate transaction_id ${transactionId} (existing amount ${existing.amount}, incoming ${amount}).`,
            },
          });
          return {
            status: 409,
            body: {
              error: "Conflicting duplicate transaction_id",
              transaction_id: transactionId,
              reference_code: existing.referenceCode,
            },
          };
        }

        await tx.transactionAuditLog.create({
          data: {
            externalTransactionId: transactionId,
            eventType: "DUPLICATE_IGNORED",
            statusCode: 200,
            details: `Duplicate confirmed transaction ${transactionId} ignored; retained reference ${existing.referenceCode} and balance ${existing.newBalance.toFixed(2)}.`,
          },
        });
        return {
          status: 200,
          body: {
            duplicate: true,
            event_id: eventId,
            transaction_id: transactionId,
            reference_code: existing.referenceCode,
            referenceCode: existing.referenceCode,
            payment_confirmed: true,
            previous_balance: existing.previousBalance,
            new_balance: existing.newBalance,
            newBalance: existing.newBalance,
            message_id: existing.messageId,
          },
        };
      }

      const latestConfirmed = await tx.chartoviaTransaction.findFirst({
        where: { paymentConfirmed: true },
        orderBy: [{ createdAt: "desc" }],
      });
      const currentBalance = latestConfirmed?.newBalance ?? 0;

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
                eventId: eventId ?? existing.eventId,
                transactionStatus,
                paymentStatus: paymentStatus || existing.paymentStatus,
                paymentMethod: paymentMethod ?? existing.paymentMethod,
                paymentConfirmed: false,
                previousBalance: currentBalance,
                newBalance: currentBalance,
              },
            })
          : await tx.chartoviaTransaction.create({
              data: {
                eventId,
                externalTransactionId: transactionId,
                externalReference,
                referenceCode,
                username,
                amount,
                currency,
                transactionStatus,
                paymentStatus: paymentStatus || null,
                paymentMethod,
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
            details: `Non-confirmed status (${transactionStatus}/${paymentStatus || "N/A"}); balance unchanged at ${currentBalance.toFixed(2)}.`,
          },
        });

        return {
          status: 202,
          body: {
            duplicate: false,
            event_id: eventId,
            transaction_id: transactionId,
            reference_code: saved.referenceCode,
            referenceCode: saved.referenceCode,
            payment_confirmed: false,
            previous_balance: currentBalance,
            new_balance: currentBalance,
            newBalance: currentBalance,
            message: null,
          },
        };
      }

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
              eventId: eventId ?? existing.eventId,
              transactionStatus,
              paymentStatus: paymentStatus || "PAID",
              paymentMethod: paymentMethod ?? existing.paymentMethod,
              paymentConfirmed: true,
              previousBalance: currentBalance,
              newBalance,
              transactionTimestamp: txDate,
              messageId: message.id,
            },
          })
        : await tx.chartoviaTransaction.create({
            data: {
              eventId,
              externalTransactionId: transactionId,
              externalReference,
              referenceCode,
              username,
              amount,
              currency,
              transactionStatus,
              paymentStatus: paymentStatus || "PAID",
              paymentMethod,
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
          )} from ${username} (${paymentMethod || "MPESA"}); ref=${referenceCode}; balance ${currentBalance.toFixed(
            2
          )} -> ${newBalance.toFixed(2)}.`,
        },
      });

      return {
        status: 201,
        body: {
          duplicate: false,
          event_id: savedTx.eventId,
          transaction_id: savedTx.externalTransactionId,
          reference_code: savedTx.referenceCode,
          referenceCode: savedTx.referenceCode,
          daily_prefix: dailyPrefix,
          payment_confirmed: true,
          previous_balance: savedTx.previousBalance,
          new_balance: savedTx.newBalance,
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
      { error: "Internal server error processing Chartovia withdrawal" },
      { status: 500, headers: getChartoviaCorsHeaders() }
    );
  }
}
