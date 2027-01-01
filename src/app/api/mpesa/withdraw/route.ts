import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateMpesaReference } from "@/lib/reference-generator";
import { DEFAULT_TIMEZONE } from "@/lib/prefix-engine";

export async function GET() {
  try {
    const records = await prisma.referenceRecord.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ records });
  } catch (error) {
    console.error("GET /api/mpesa/withdraw error:", error);
    return NextResponse.json(
      { error: "Failed to load reference records" },
      { status: 500 }
    );
  }
}

/**
 * External API endpoint for linked platforms to deliver MPESA withdrawal SMS
 * messages using the dynamic daily 3-char prefix + 7-char unique identifier.
 * Only targets the MPESA conversation; all other conversations are untouched.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      amount?: number | string;
      recipient?: string;
      phone?: string;
      referenceType?: string;
      balance?: number | string;
    };

    const numericAmount = Number(body.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { error: "A valid positive withdrawal amount is required." },
        { status: 400 }
      );
    }

    const recipientLabel =
      body.recipient?.trim() || body.phone?.trim() || "Agent 482910";
    const formattedAmount = numericAmount.toLocaleString("en-KE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const balanceVal =
      body.balance !== undefined && Number.isFinite(Number(body.balance))
        ? Number(body.balance)
        : 1482.5;
    const formattedBalance = balanceVal.toLocaleString("en-KE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

    const { record, dailyPrefixRecord } = await generateMpesaReference({
      referenceType: body.referenceType || "MPESA_WITHDRAWAL",
      amount: numericAmount,
      recipient: recipientLabel,
    });

    const now = new Date();
    const dateDisplay = new Intl.DateTimeFormat("en-GB", {
      timeZone: DEFAULT_TIMEZONE,
      day: "numeric",
      month: "numeric",
      year: "2-digit",
    }).format(now);
    const timeDisplay = new Intl.DateTimeFormat("en-US", {
      timeZone: DEFAULT_TIMEZONE,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(now);

    const smsBody = `${record.referenceCode} Confirmed. Ksh${formattedAmount} withdrawn to ${recipientLabel} on ${dateDisplay} at ${timeDisplay}. New M-PESA balance is Ksh${formattedBalance}.`;

    let mpesaContact = await prisma.contact.findFirst({
      where: { userId: null, phone: "MPESA" },
    });
    if (mpesaContact) {
      mpesaContact = await prisma.contact.update({
        where: { id: mpesaContact.id },
        data: { updatedAt: now },
      });
    } else {
      mpesaContact = await prisma.contact.create({
        data: {
          userId: null,
          name: "MPESA",
          phone: "MPESA",
          avatarColor: "#10b981",
          notes: "Safaricom M-PESA",
        },
      });
    }

    const message = await prisma.message.create({
      data: {
        contactId: mpesaContact.id,
        direction: "INBOUND",
        body: smsBody,
        status: "RECEIVED",
        provider: "api",
        providerSid: record.referenceCode,
      },
    });

    await prisma.referenceRecord.update({
      where: { id: record.id },
      data: { messageId: message.id },
    });

    return NextResponse.json(
      {
        referenceCode: record.referenceCode,
        dailyPrefix: record.dailyPrefix,
        prefixStatus: dailyPrefixRecord.status,
        calendarDate: record.calendarDate,
        message,
        contact: mpesaContact,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/mpesa/withdraw error:", error);
    return NextResponse.json(
      { error: "Failed to process MPESA withdrawal" },
      { status: 500 }
    );
  }
}
