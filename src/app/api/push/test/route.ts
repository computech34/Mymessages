import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { sendPushForNewMessage } from "@/lib/push-notifications";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const mpesaContact = await prisma.contact.findFirst({
      where: { userId: user.id, phone: "MPESA" },
    });

    const testMsgId = `test-push-${Date.now().toString(36)}`;
    const result = await sendPushForNewMessage({
      userId: user.id,
      contactId: mpesaContact?.id || "",
      messageId: testMsgId,
      title: "MPESA",
      subtitle: "New message.",
      body: "VA1TEST999 Confirmed.You have received Ksh220.00 from CHARTOVIA AGENCY on 1/1/27 9:00 PM. New M-PESA balance is Ksh220.00. See all your balances now https://saf.cx/kWQpy.",
      referenceCode: "VA1TEST999",
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error("POST /api/push/test error:", error);
    return NextResponse.json(
      { error: "Failed to send test push notification." },
      { status: 500 }
    );
  }
}
