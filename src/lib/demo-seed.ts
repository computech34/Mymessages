import { prisma } from "@/lib/prisma";

const KENYAN_THREAD_TEMPLATES = [
  {
    name: "MPESA",
    phone: "MPESA",
    avatarColor: "#10b981",
    notes: "Safaricom M-PESA",
    body: "VA13H8XTCK Confirmed. Ksh24.00 sent to KPLC PREPAID for account 371904821 on 1/1/27 at 2:40 PM. New M-PESA balance is Ksh1,482.50. See all your balances now https://saf.cx/kWQpy.",
    offsetMins: 5,
    status: "RECEIVED",
  },
  {
    name: "Safaricom",
    phone: "Safaricom",
    avatarColor: "#16a34a",
    notes: "Safaricom Bundles",
    body: "Thank You For Purchasing 1024.0 MBs valid for 24 hrs at Ksh50. Dial *544# to check balance or buy more data.",
    offsetMins: 12,
    status: "RECEIVED",
  },
  {
    name: "SAFARICOM",
    phone: "SAFARICOM",
    avatarColor: "#22c55e",
    notes: "Safaricom Alerts",
    body: "The M-Pesa PIN entered is incorrect. You have 2 attempts remaining before your M-PESA account is locked.",
    offsetMins: 18,
    status: "RECEIVED",
  },
  {
    name: "AIRTEL",
    phone: "AIRTEL",
    avatarColor: "#ef4444",
    notes: "Airtel Kenya",
    body: "Cheers to 2027! New goals, New connections. Enjoy 50% bonus airtime when you top up via Airtel Money today.",
    offsetMins: 95,
    status: "RECEIVED",
  },
  {
    name: "KIPCOM_SOLN",
    phone: "KIPCOM_SOLN",
    avatarColor: "#3b82f6",
    notes: "Kipcom Solutions",
    body: "Buy New year Data ukiwa na Okoa Bundles! Dial *131# to get instant 2GB valid for 48 hours.",
    offsetMins: 155,
    status: "RECEIVED",
  },
  {
    name: "SAF_Balance",
    phone: "SAF_Balance",
    avatarColor: "#14b8a6",
    notes: "Safaricom Balance",
    body: "Dear customer, your deal of the day data balance is 75MBs. Simply dial *544# to top up and stay connected.",
    offsetMins: 420,
    status: "UNREAD",
  },
  {
    name: "Equity Bank",
    phone: "Equity Bank",
    avatarColor: "#8b5cf6",
    notes: "Equity Bank Kenya",
    body: "Dear EVANS, your access to the Equity Mobile App has been verified. Never share your OTP with anyone.",
    offsetMins: 480,
    status: "RECEIVED",
  },
  {
    name: "IANDMBANK",
    phone: "IANDMBANK",
    avatarColor: "#6366f1",
    notes: "I&M Bank Kenya",
    body: "Dear Customer, thank you for your continued banking with I&M Bank. Your monthly e-statement is ready.",
    offsetMins: 1500,
    status: "RECEIVED",
  },
  {
    name: "AirtelData",
    phone: "AirtelData",
    avatarColor: "#f59e0b",
    notes: "Airtel Data Offers",
    body: "Share your dreams, wishes & special moments with Tubonge! Dial *544*1# for unlimited calls & 1.5GB.",
    offsetMins: 1800,
    status: "RECEIVED",
  },
];

/**
 * Ensures the 9 Kenyan SMS conversations exist in order (MPESA leading at the top,
 * followed by Safaricom, SAFARICOM, AIRTEL, KIPCOM_SOLN, SAF_Balance, Equity Bank,
 * IANDMBANK, AirtelData) for either the public demo inbox (null) or a logged-in user.
 */
export async function ensureKenyanDemoInboxSeeded(userId: string | null = null) {
  const existing = await prisma.contact.findMany({
    where: { userId },
    select: { phone: true },
  });

  const existingPhones = new Set(existing.map((c) => c.phone));
  if (existingPhones.size >= KENYAN_THREAD_TEMPLATES.length) {
    return;
  }

  const now = Date.now();

  for (const c of KENYAN_THREAD_TEMPLATES) {
    if (existingPhones.has(c.phone)) continue;
    const createdAt = new Date(now - c.offsetMins * 60 * 1000);
    await prisma.contact.create({
      data: {
        userId,
        name: c.name,
        phone: c.phone,
        avatarColor: c.avatarColor,
        notes: c.notes,
        updatedAt: createdAt,
        messages: {
          create: {
            direction: "INBOUND",
            body: c.body,
            status: c.status,
            provider: "simulator",
            providerSid: `SIM-KE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            createdAt,
          },
        },
      },
    });
  }
}
