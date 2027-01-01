import crypto from "node:crypto";
import { DEFAULT_TIMEZONE } from "@/lib/prefix-engine";

export const CHARTOVIA_BASE_URL = (
  process.env.CHARTOVIA_BASE_URL || "https://chartovia.com/"
).replace(/\/+$/, "");

export function getChartoviaCorsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": CHARTOVIA_BASE_URL,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, x-api-key, x-chartovia-signature",
  };
}

export function verifyChartoviaAuth(params: {
  authHeader: string | null;
  apiKeyHeader: string | null;
  signatureHeader: string | null;
  rawBody: string;
}): { ok: boolean; reason?: string } {
  const expectedKey = process.env.CHARTOVIA_API_KEY;
  const expectedSecret = process.env.CHARTOVIA_WEBHOOK_SECRET;

  if (!expectedKey || !expectedSecret) {
    return {
      ok: false,
      reason: "Chartovia server credentials are not configured.",
    };
  }

  const bearerToken = params.authHeader?.startsWith("Bearer ")
    ? params.authHeader.slice(7).trim()
    : null;
  const providedKey = (bearerToken || params.apiKeyHeader || "").trim();

  const keyBuf = Buffer.from(providedKey);
  const expectedKeyBuf = Buffer.from(expectedKey);
  if (
    keyBuf.length !== expectedKeyBuf.length ||
    !crypto.timingSafeEqual(keyBuf, expectedKeyBuf)
  ) {
    return { ok: false, reason: "Invalid or missing API key." };
  }

  const providedSig = (params.signatureHeader || "")
    .replace(/^sha256=/i, "")
    .trim()
    .toLowerCase();

  const computedSig = crypto
    .createHmac("sha256", expectedSecret)
    .update(params.rawBody, "utf8")
    .digest("hex")
    .toLowerCase();

  const sigBuf = Buffer.from(providedSig);
  const computedBuf = Buffer.from(computedSig);

  if (
    sigBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, computedBuf)
  ) {
    return { ok: false, reason: "Invalid webhook signature." };
  }

  return { ok: true };
}

/**
 * Formats a UTC Date into Nairobi time: "DD/MM/YY h:mm AM/PM"
 * Example: "29/12/26 3:05 PM"
 */
export function formatNairobiChartoviaTimestamp(
  date: Date,
  timeZone: string = DEFAULT_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const day = get("day");
  const month = get("month");
  const year = get("year");
  const hour = get("hour");
  const minute = get("minute");
  const dayPeriod = get("dayPeriod").toUpperCase();

  return `${day}/${month}/${year} ${hour}:${minute} ${dayPeriod}`;
}

/**
 * Formats the exact Chartovia withdrawal notification SMS:
 * ULT3H8JKTO Confirmed.You have received Ksh220.00 from CHARTOVIA AGENCY on 29/12/26 3:05 PM. New M-PESA balance is Ksh220.00. See all your balances now https://saf.cx/kWQpy.
 */
export function formatChartoviaWithdrawalMessage(params: {
  referenceCode: string;
  amount: number;
  newBalance: number;
  transactionTimestamp: Date;
}): string {
  const formattedAmount = params.amount.toFixed(2);
  const formattedBalance = params.newBalance.toFixed(2);
  const formattedTime = formatNairobiChartoviaTimestamp(
    params.transactionTimestamp
  );

  return `${params.referenceCode} Confirmed.You have received Ksh${formattedAmount} from CHARTOVIA AGENCY on ${formattedTime}. New M-PESA balance is Ksh${formattedBalance}. See all your balances now https://saf.cx/kWQpy.`;
}
