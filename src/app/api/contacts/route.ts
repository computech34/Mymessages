import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { ensureKenyanDemoInboxSeeded } from "@/lib/demo-seed";
import { getProviderStatus, normalizePhone } from "@/lib/sms-provider";

const AVATAR_COLORS = [
  "#6366f1",
  "#ec4899",
  "#10b981",
  "#f59e0b",
  "#3b82f6",
  "#8b5cf6",
  "#ef4444",
  "#14b8a6",
];

export async function GET(request: NextRequest) {
  try {
    const search = request.nextUrl.searchParams.get("q")?.trim() || "";
    const user = await getSessionUser();
    const ownerUserId = user ? user.id : null;

    if (ownerUserId === null) {
      await ensureKenyanDemoInboxSeeded();
    }

    const contacts = await prisma.contact.findMany({
      where: {
        userId: ownerUserId,
        ...(search
          ? {
              OR: [
                { name: { contains: search } },
                { phone: { contains: search } },
                {
                  messages: {
                    some: {
                      OR: [
                        { body: { contains: search } },
                        { providerSid: { contains: search } },
                      ],
                    },
                  },
                },
              ],
            }
          : {}),
      },
      include: {
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        _count: {
          select: { messages: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const formatted = contacts.map((contact) => ({
      id: contact.id,
      name: contact.name,
      phone: contact.phone,
      avatarColor: contact.avatarColor,
      notes: contact.notes,
      createdAt: contact.createdAt,
      updatedAt: contact.updatedAt,
      messageCount: contact._count.messages,
      lastMessage: contact.messages[0] ?? null,
    }));

    return NextResponse.json({
      contacts: formatted,
      provider: getProviderStatus(),
    });
  } catch (error) {
    console.error("GET /api/contacts error:", error);
    return NextResponse.json(
      { error: "Failed to load contacts" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    const ownerUserId = user ? user.id : null;

    const body = (await request.json()) as {
      name?: string;
      phone?: string;
      notes?: string;
    };

    const name = body.name?.trim();
    const phone = normalizePhone(body.phone || "");

    if (!name || !phone) {
      return NextResponse.json(
        { error: "Name and a valid phone number are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.contact.findFirst({
      where: { userId: ownerUserId, phone },
    });
    if (existing) {
      return NextResponse.json(
        {
          error: "A contact with this phone number already exists.",
          contact: existing,
        },
        { status: 409 }
      );
    }

    const avatarColor =
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    const contact = await prisma.contact.create({
      data: {
        userId: ownerUserId,
        name,
        phone,
        notes: body.notes?.trim() || null,
        avatarColor,
      },
    });

    return NextResponse.json({ contact }, { status: 201 });
  } catch (error) {
    console.error("POST /api/contacts error:", error);
    return NextResponse.json(
      { error: "Failed to create contact" },
      { status: 500 }
    );
  }
}
