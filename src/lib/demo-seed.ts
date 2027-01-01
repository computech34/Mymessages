import { prisma } from "@/lib/prisma";

let seededOnce = false;

/**
 * Ensures the 9 Kenyan SMS conversations (MPESA, Safaricom, AIRTEL, Equity Bank, etc.)
 * exist in the public demo inbox (userId: null) if the database is empty.
 */
export async function ensureKenyanDemoInboxSeeded() {
  if (seededOnce) return;

  const count = await prisma.contact.count({ where: { userId: null } });
  if (count > 0) {
    seededOnce = true;
    return;
  }

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000);

  const contactsData = [
    {
      name: "MPESA",
      phone: "MPESA",
      avatarColor: "#10b981",
      notes: "Safaricom M-PESA",
      body: "VA13H8XTCK Confirmed. Ksh24.00 sent to KPLC PREPAID for account 371904821 on 1/1/27 at 2:40 PM. New M-PESA balance is Ksh1,482.50. See all your balances now https://saf.cx/kWQpy.",
      createdAt: minsAgo(5),
    },
    {
      name: "Safaricom",
      phone: "Safaricom",
      avatarColor: "#16a34a",
      notes: "Safaricom Bundles",
      body: "Thank You For Purchasing 1024.0 MBs valid for 24 hrs at Ksh50. Dial *544# to check balance or buy more data.",
      createdAt: minsAgo(12),
    },
    {
      name: "SAFARICOM",
      phone: "SAFARICOM",
      avatarColor: "#22c55e",
      notes: "Safaricom Alerts",
      body: "The M-Pesa PIN entered is incorrect. You have 2 attempts remaining before your M-PESA account is locked.",
      createdAt: minsAgo(18),
    },
    {
      name: "AIRTEL",
      phone: "AIRTEL",
      avatarColor: "#ef4444",
      notes: "Airtel Kenya",
      body: "Cheers to 2027! New goals, New connections. Enjoy 50% bonus airtime when you top up via Airtel Money today.",
      createdAt: minsAgo(95),
    },
    {
      name: "KIPCOM_SOLN",
      phone: "KIPCOM_SOLN",
      avatarColor: "#3b82f6",
      notes: "Kipcom Solutions",
      body: "Buy New year Data ukiwa na Okoa Bundles! Dial *131# to get instant 2GB valid for 48 hours.",
      createdAt: minsAgo(155),
    },
    {
      name: "SAF_Balance",
      phone: "SAF_Balance",
      avatarColor: "#14b8a6",
      notes: "Safaricom Balance",
      body: "Dear customer, your deal of the day data balance is 75MBs. Simply dial *544# to top up and stay connected.",
      createdAt: minsAgo(420),
    },
    {
      name: "Equity Bank",
      phone: "Equity Bank",
      avatarColor: "#8b5cf6",
      notes: "Equity Bank Kenya",
      body: "Dear EVANS, your access to the Equity Mobile App has been verified. Never share your OTP with anyone.",
      createdAt: minsAgo(480),
    },
    {
      name: "IANDMBANK",
      phone: "IANDMBANK",
      avatarColor: "#6366f1",
      notes: "I&M Bank Kenya",
      body: "Dear Customer, thank you for your continued banking with I&M Bank. Your monthly e-statement is ready.",
      createdAt: minsAgo(1500),
    },
    {
      name: "AirtelData",
      phone: "AirtelData",
      avatarColor: "#f59e0b",
      notes: "Airtel Data Offers",
      body: "Share your dreams, wishes & special moments with Tubonge! Dial *544*1# for unlimited calls & 1.5GB.",
      createdAt: minsAgo(1800),
    },
  ];

  for (const c of contactsData) {
    await prisma.contact.create({
      data: {
        userId: null,
        name: c.name,
        phone: c.phone,
        avatarColor: c.avatarColor,
        notes: c.notes,
        updatedAt: c.createdAt,
        messages: {
          create: {
            direction: "INBOUND",
            body: c.body,
            status: "RECEIVED",
            provider: "simulator",
            providerSid: `SIM-KE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            createdAt: c.createdAt,
          },
        },
      },
    });
  }

  seededOnce = true;
}
