import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/auth";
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
import { sendPushForNewMessage } from "@/lib/push-notifications";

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
        where: { paymentConfirmed: true, matchStatus: "MATCHED" },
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
      { status: 401, headers: getChartoviaCorsHeaders() }
    );
  }

  // 2. Parse and validate payload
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

  const eventId =
    String(payload.event_id ?? payload.eventId ?? "").trim() || null;
  const transactionId = String(
    payload.transaction_id ?? payload.transactionId ?? ""
  ).trim();
  const rawEmail = String(
    payload.email ?? payload.user_email ?? payload.userEmail ?? ""
  );
  const email = rawEmail ? normalizeEmail(rawEmail) : "";
  const chartoviaUserId =
    String(
      payload.chartovia_user_id ?? payload.chartoviaUserId ?? ""
    ).trim() || null;
  const username = String(payload.username ?? email ?? "").trim();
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
      // Duplicate event_id check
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
              details: `Duplicate event_id ${eventId} ignored; retained reference ${existingEvent.referenceCode}.`,
            },
          });
          return {
            status: 200,
            body: {
              duplicate: true,
              event_id: eventId,
              transaction_id: transactionId,
              reference_code: existingEvent.referenceCode,
              matched: existingEvent.matchStatus === "MATCHED",
              match_status: existingEvent.matchStatus,
              payment_confirmed: existingEvent.paymentConfirmed,
              previous_balance: existingEvent.previousBalance,
              new_balance: existingEvent.newBalance,
              message_id: existingEvent.messageId,
            },
          };
        }
      }

      const existing = await tx.chartoviaTransaction.findUnique({
        where: { externalTransactionId: transactionId },
      });

      if (existing && existing.paymentConfirmed) {
        const isConflicting =
          existing.amount !== amount || existing.username !== username;
        if (isConflicting) {
          await tx.transactionAuditLog.create({
            data: {
              externalTransactionId: transactionId,
              eventType: "CONFLICT_DUPLICATE",
              statusCode: 409,
              details: `Conflicting duplicate transaction_id ${transactionId}.`,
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
            details: `Duplicate transaction ${transactionId} ignored; retained reference ${existing.referenceCode}.`,
          },
        });
        return {
          status: 200,
          body: {
            duplicate: true,
            event_id: eventId,
            transaction_id: transactionId,
            reference_code: existing.referenceCode,
            matched: existing.matchStatus === "MATCHED",
            match_status: existing.matchStatus,
            payment_confirmed: true,
            previous_balance: existing.previousBalance,
            new_balance: existing.newBalance,
            message_id: existing.messageId,
          },
        };
      }

      // 3. Allocate or retain 10-char reference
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
            recipient: email || username,
          },
        });
      }

      // 4. Match Chartovia account to SMS platform User by normalized email
      const matchedUser = email
        ? await tx.user.findUnique({ where: { email } })
        : null;
      const isVerifiedMatch = Boolean(matchedUser && matchedUser.emailVerified);

      // Non-confirmed event -> do not credit balance
      if (!isConfirmed) {
        const currentUserBal = matchedUser
          ? (
              await tx.chartoviaTransaction.findFirst({
                where: {
                  userId: matchedUser.id,
                  paymentConfirmed: true,
                  matchStatus: "MATCHED",
                },
                orderBy: { createdAt: "desc" },
              })
            )?.newBalance ?? 0
          : 0;

        const matchStatus = isVerifiedMatch
          ? "MATCHED"
          : matchedUser
          ? "UNVERIFIED_ACCOUNT"
          : "UNMATCHED";

        const saved = existing
          ? await tx.chartoviaTransaction.update({
              where: { id: existing.id },
              data: {
                eventId: eventId ?? existing.eventId,
                email: email || existing.email,
                chartoviaUserId: chartoviaUserId ?? existing.chartoviaUserId,
                transactionStatus,
                paymentStatus: paymentStatus || existing.paymentStatus,
                paymentMethod: paymentMethod ?? existing.paymentMethod,
                paymentConfirmed: false,
                matchStatus,
                previousBalance: currentUserBal,
                newBalance: currentUserBal,
              },
            })
          : await tx.chartoviaTransaction.create({
              data: {
                userId: isVerifiedMatch ? matchedUser!.id : null,
                eventId,
                externalTransactionId: transactionId,
                externalReference,
                referenceCode,
                chartoviaUserId,
                email: email || null,
                username,
                amount,
                currency,
                transactionStatus,
                paymentStatus: paymentStatus || null,
                paymentMethod,
                paymentConfirmed: false,
                matchStatus,
                previousBalance: currentUserBal,
                newBalance: currentUserBal,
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
            details: `Non-confirmed (${transactionStatus}/${paymentStatus || "N/A"}) for ${
              email || username
            }; balance unchanged.`,
          },
        });

        return {
          status: 202,
          body: {
            duplicate: false,
            event_id: eventId,
            transaction_id: transactionId,
            reference_code: saved.referenceCode,
            matched: isVerifiedMatch,
            match_status: matchStatus,
            payment_confirmed: false,
            previous_balance: currentUserBal,
            new_balance: currentUserBal,
            message: null,
          },
        };
      }

      // 5. Confirmed payout, but no verified matching SMS user -> store unmatched for deferred reconciliation
      if (!isVerifiedMatch || !matchedUser) {
        const matchStatus = matchedUser ? "UNVERIFIED_ACCOUNT" : "UNMATCHED";
        const saved = existing
          ? await tx.chartoviaTransaction.update({
              where: { id: existing.id },
              data: {
                userId: null,
                eventId: eventId ?? existing.eventId,
                email: email || existing.email,
                chartoviaUserId: chartoviaUserId ?? existing.chartoviaUserId,
                transactionStatus,
                paymentStatus: paymentStatus || "PAID",
                paymentMethod: paymentMethod ?? existing.paymentMethod,
                paymentConfirmed: true,
                matchStatus,
                previousBalance: 0,
                newBalance: 0,
              },
            })
          : await tx.chartoviaTransaction.create({
              data: {
                userId: null,
                eventId,
                externalTransactionId: transactionId,
                externalReference,
                referenceCode,
                chartoviaUserId,
                email: email || null,
                username,
                amount,
                currency,
                transactionStatus,
                paymentStatus: paymentStatus || "PAID",
                paymentMethod,
                paymentConfirmed: true,
                matchStatus,
                previousBalance: 0,
                newBalance: 0,
                transactionTimestamp: txDate,
              },
            });

        await tx.transactionAuditLog.create({
          data: {
            externalTransactionId: transactionId,
            eventType: matchStatus,
            statusCode: 202,
            details: `Confirmed payout stored as ${matchStatus} for email=${
              email || "(none)"
            }; awaiting user registration/verification.`,
          },
        });

        return {
          status: 202,
          body: {
            duplicate: false,
            event_id: eventId,
            transaction_id: transactionId,
            reference_code: saved.referenceCode,
            matched: false,
            match_status: matchStatus,
            payment_confirmed: true,
            previous_balance: 0,
            new_balance: 0,
            message: null,
          },
        };
      }

      // 6. Verified matching user -> atomically credit ONLY that user's ledger & MPESA inbox
      const latestForUser = await tx.chartoviaTransaction.findFirst({
        where: {
          userId: matchedUser.id,
          paymentConfirmed: true,
          matchStatus: "MATCHED",
        },
        orderBy: { createdAt: "desc" },
      });
      const currentBalance = latestForUser?.newBalance ?? 0;
      const newBalance = Number((currentBalance + amount).toFixed(2));

      const smsBody = formatChartoviaWithdrawalMessage({
        referenceCode,
        amount,
        newBalance,
        transactionTimestamp: txDate,
      });

      const mpesaContact = await tx.contact.upsert({
        where: {
          userId_phone: { userId: matchedUser.id, phone: "MPESA" },
        },
        update: { updatedAt: txDate },
        create: {
          userId: matchedUser.id,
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

      await tx.user.update({
        where: { id: matchedUser.id },
        data: {
          chartoviaLinked: true,
          ...(chartoviaUserId && !matchedUser.chartoviaUserId
            ? { chartoviaUserId }
            : {}),
        },
      });

      const savedTx = existing
        ? await tx.chartoviaTransaction.update({
            where: { id: existing.id },
            data: {
              userId: matchedUser.id,
              eventId: eventId ?? existing.eventId,
              email: email || existing.email,
              chartoviaUserId: chartoviaUserId ?? existing.chartoviaUserId,
              transactionStatus,
              paymentStatus: paymentStatus || "PAID",
              paymentMethod: paymentMethod ?? existing.paymentMethod,
              paymentConfirmed: true,
              matchStatus: "MATCHED",
              previousBalance: currentBalance,
              newBalance,
              transactionTimestamp: txDate,
              messageId: message.id,
            },
          })
        : await tx.chartoviaTransaction.create({
            data: {
              userId: matchedUser.id,
              eventId,
              externalTransactionId: transactionId,
              externalReference,
              referenceCode,
              chartoviaUserId,
              email: email || null,
              username,
              amount,
              currency,
              transactionStatus,
              paymentStatus: paymentStatus || "PAID",
              paymentMethod,
              paymentConfirmed: true,
              matchStatus: "MATCHED",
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
          details: `Matched ${email} -> user ${matchedUser.id}; Ksh${amount.toFixed(
            2
          )} ref=${referenceCode}; balance ${currentBalance.toFixed(
            2
          )} -> ${newBalance.toFixed(2)}.`,
        },
      });

      return {
        status: 201,
        pushPayload: {
          userId: matchedUser.id,
          contactId: mpesaContact.id,
          messageId: message.id,
          referenceCode: savedTx.referenceCode,
          body: smsBody,
          timestampIso: txDate.toISOString(),
        },
        body: {
          duplicate: false,
          event_id: savedTx.eventId,
          transaction_id: savedTx.externalTransactionId,
          reference_code: savedTx.referenceCode,
          daily_prefix: dailyPrefix,
          matched: true,
          match_status: "MATCHED",
          user_id: matchedUser.id,
          payment_confirmed: true,
          previous_balance: savedTx.previousBalance,
          new_balance: savedTx.newBalance,
          message,
        },
      };
    });

    if (result.status === 201 && "pushPayload" in result && result.pushPayload) {
      await sendPushForNewMessage({
        userId: result.pushPayload.userId,
        contactId: result.pushPayload.contactId,
        messageId: result.pushPayload.messageId,
        title: "MPESA",
        subtitle: "New message.",
        body: result.pushPayload.body,
        referenceCode: result.pushPayload.referenceCode,
        timestampIso: result.pushPayload.timestampIso,
      }).catch((err) => console.error("Push dispatch error:", err));
    }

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
