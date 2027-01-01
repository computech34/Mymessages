import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/sms-provider";
import { generateMpesaReference } from "@/lib/reference-generator";

/**
 * Receives inbound SMS messages either from the built-in local simulator (JSON)
 * or from a Twilio webhook (application/x-www-form-urlencoded).
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let contactId: string | undefined;
    let rawPhone = "";
    let senderName = "";
    let messageBody = "";
    let provider: "simulator" | "twilio" = "simulator";
    let providerSid: string | null = null;

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await request.formData();
      rawPhone = String(formData.get("From") || "");
      messageBody = String(formData.get("Body") || "").trim();
      providerSid = formData.get("MessageSid")
        ? String(formData.get("MessageSid"))
        : null;
      provider = "twilio";
    } else {
      const json = (await request.json()) as {
        contactId?: string;
        phone?: string;
        name?: string;
        body?: string;
      };
      contactId = json.contactId;
      rawPhone = json.phone || "";
      senderName = json.name?.trim() || "";
      messageBody = json.body?.trim() || "";
      providerSid = `SIM-IN-${Date.now().toString(36).toUpperCase()}`;
    }

    if (!messageBody) {
      return NextResponse.json(
        { error: "Inbound message body is required." },
        { status: 400 }
      );
    }

    let contact = null;

    if (contactId) {
      contact = await prisma.contact.findUnique({ where: { id: contactId } });
    } else if (rawPhone) {
      const normalized = normalizePhone(rawPhone);
      if (!normalized) {
        return NextResponse.json(
          { error: "Valid sender phone number is required." },
          { status: 400 }
        );
      }

      contact = await prisma.contact.findFirst({
        where: { userId: null, phone: normalized },
      });
      if (!contact) {
        contact = await prisma.contact.create({
          data: {
            userId: null,
            name: senderName || normalized,
            phone: normalized,
            avatarColor: "#10b981",
          },
        });
      }
    }

    if (!contact) {
      return NextResponse.json(
        { error: "Target contact or phone number is required." },
        { status: 400 }
      );
    }

    const isMpesaContact =
      contact.name.toUpperCase() === "MPESA" ||
      contact.phone.toUpperCase() === "MPESA";

    let finalBody = messageBody;
    let generatedRefCode: string | null = null;

    if (isMpesaContact && finalBody.includes("{{REF}}")) {
      const { record } = await generateMpesaReference({
        referenceType: "MPESA_WITHDRAWAL",
        recipient: contact.phone,
      });
      generatedRefCode = record.referenceCode;
      finalBody = finalBody.replace(/\{\{REF\}\}/g, record.referenceCode);
      providerSid = record.referenceCode;
    }

    const message = await prisma.message.create({
      data: {
        contactId: contact.id,
        direction: "INBOUND",
        body: finalBody,
        status: "RECEIVED",
        provider,
        providerSid,
      },
    });

    await prisma.contact.update({
      where: { id: contact.id },
      data: { updatedAt: new Date() },
    });

    if (provider === "twilio") {
      return new NextResponse(
        '<?xml version="1.0" encoding="UTF-8"?><Response></Response>',
        {
          status: 200,
          headers: { "Content-Type": "text/xml" },
        }
      );
    }

    return NextResponse.json({ message, contact }, { status: 201 });
  } catch (error) {
    console.error("POST /api/messages/inbound error:", error);
    return NextResponse.json(
      { error: "Failed to record inbound message" },
      { status: 500 }
    );
  }
}
