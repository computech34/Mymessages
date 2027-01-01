import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { getSmsProvider, normalizePhone } from "@/lib/sms-provider";

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as {
      contactId?: string;
      phone?: string;
      name?: string;
      body?: string;
    };

    const messageBody = payload.body?.trim();
    if (!messageBody) {
      return NextResponse.json(
        { error: "Message body cannot be empty." },
        { status: 400 }
      );
    }

    const user = await getSessionUser();
    const ownerUserId = user ? user.id : null;

    let contact = null;

    if (payload.contactId) {
      contact = await prisma.contact.findUnique({
        where: { id: payload.contactId },
      });
      if (contact && contact.userId !== ownerUserId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    } else if (payload.phone) {
      const normalized = normalizePhone(payload.phone);
      if (!normalized) {
        return NextResponse.json(
          { error: "Invalid phone number." },
          { status: 400 }
        );
      }

      contact = await prisma.contact.findFirst({
        where: { userId: ownerUserId, phone: normalized },
      });
      if (!contact) {
        contact = await prisma.contact.create({
          data: {
            userId: ownerUserId,
            name: payload.name?.trim() || normalized,
            phone: normalized,
            avatarColor: "#6366f1",
          },
        });
      }
    }

    if (!contact) {
      return NextResponse.json(
        { error: "Contact not found." },
        { status: 404 }
      );
    }

    const provider = getSmsProvider();
    const result = await provider.sendSms({
      to: contact.phone,
      body: messageBody,
    });

    const message = await prisma.message.create({
      data: {
        contactId: contact.id,
        direction: "OUTBOUND",
        body: messageBody,
        status: result.status,
        provider: result.provider,
        providerSid: result.sid || null,
        errorMessage: result.errorMessage || null,
      },
    });

    await prisma.contact.update({
      where: { id: contact.id },
      data: { updatedAt: new Date() },
    });

    if (result.status === "FAILED") {
      return NextResponse.json(
        { error: result.errorMessage || "Failed to send SMS", message, contact },
        { status: 502 }
      );
    }

    return NextResponse.json({ message, contact }, { status: 201 });
  } catch (error) {
    console.error("POST /api/messages/send error:", error);
    return NextResponse.json(
      { error: "Failed to send message" },
      { status: 500 }
    );
  }
}
