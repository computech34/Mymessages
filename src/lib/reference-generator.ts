import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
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

/**
 * Generates a unique 10-character MPESA transaction reference:
 * [3-char daily prefix] + [3-char identifier] + [4-char variable identifier]
 * Uses cryptographically secure randomness and guarantees DB uniqueness.
 */
export async function generateMpesaReference(options?: {
  referenceType?: string;
  amount?: number;
  recipient?: string;
  messageId?: string;
  calendarDate?: string;
}) {
  const calendarDate = options?.calendarDate || getNairobiDateString();
  const dailyPrefixRecord = await ensureDailyPrefixForDate(calendarDate);
  const dailyPrefix = dailyPrefixRecord.prefix;

  for (let attempt = 0; attempt < 25; attempt++) {
    const mid = randomUpperAlnum(3);
    const tail = randomUpperAlnum(4);
    const referenceCode = `${dailyPrefix}${mid}${tail}`;

    if (!/^[A-Z0-9]{10}$/.test(referenceCode)) {
      continue;
    }

    const existing = await prisma.referenceRecord.findUnique({
      where: { referenceCode },
    });
    if (existing) continue;

    const record = await prisma.referenceRecord.create({
      data: {
        referenceCode,
        dailyPrefix,
        calendarDate,
        referenceType: options?.referenceType || "MPESA_WITHDRAWAL",
        amount: options?.amount ?? null,
        recipient: options?.recipient ?? null,
        messageId: options?.messageId ?? null,
      },
    });

    return {
      record,
      dailyPrefixRecord,
    };
  }

  throw new Error("Unable to generate a unique 10-character MPESA reference");
}
