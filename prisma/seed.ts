import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.message.deleteMany();
  await prisma.contact.deleteMany();

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000);

  const contactsData = [
    {
      name: "MPESA",
      phone: "MPESA",
      avatarColor: "#10b981",
      notes: "Safaricom M-PESA",
      messages: [
        {
          direction: "INBOUND",
          body: "VA13H8XTCK Confirmed. Ksh24.00 sent to KPLC PREPAID for account 371904821 on 1/1/27 at 2:40 PM. New M-PESA balance is Ksh1,482.50.",
          status: "RECEIVED",
          createdAt: minsAgo(5),
        },
      ],
    },
    {
      name: "Safaricom",
      phone: "Safaricom",
      avatarColor: "#16a34a",
      notes: "Safaricom Bundles",
      messages: [
        {
          direction: "INBOUND",
          body: "Thank You For Purchasing 1024.0 MBs valid for 24 hrs at Ksh50. Dial *544# to check balance or buy more data.",
          status: "RECEIVED",
          createdAt: minsAgo(12),
        },
      ],
    },
    {
      name: "SAFARICOM",
      phone: "SAFARICOM",
      avatarColor: "#22c55e",
      notes: "Safaricom Alerts",
      messages: [
        {
          direction: "INBOUND",
          body: "The M-Pesa PIN entered is incorrect. You have 2 attempts remaining before your M-PESA account is locked.",
          status: "RECEIVED",
          createdAt: minsAgo(18),
        },
      ],
    },
    {
      name: "AIRTEL",
      phone: "AIRTEL",
      avatarColor: "#ef4444",
      notes: "Airtel Kenya",
      messages: [
        {
          direction: "INBOUND",
          body: "Cheers to 2027! New goals, New connections. Enjoy 50% bonus airtime when you top up via Airtel Money today.",
          status: "RECEIVED",
          createdAt: minsAgo(95),
        },
      ],
    },
    {
      name: "KIPCOM_SOLN",
      phone: "KIPCOM_SOLN",
      avatarColor: "#3b82f6",
      notes: "Kipcom Solutions",
      messages: [
        {
          direction: "INBOUND",
          body: "Buy New year Data ukiwa na Okoa Bundles! Dial *131# to get instant 2GB valid for 48 hours.",
          status: "RECEIVED",
          createdAt: minsAgo(155),
        },
      ],
    },
    {
      name: "SAF_Balance",
      phone: "SAF_Balance",
      avatarColor: "#14b8a6",
      notes: "Safaricom Balance",
      messages: [
        {
          direction: "INBOUND",
          body: "Dear customer, your deal of the day data balance is 75MBs. Simply dial *544# to top up and stay connected.",
          status: "RECEIVED",
          createdAt: minsAgo(420),
        },
      ],
    },
    {
      name: "Equity Bank",
      phone: "Equity Bank",
      avatarColor: "#8b5cf6",
      notes: "Equity Bank Kenya",
      messages: [
        {
          direction: "INBOUND",
          body: "Dear EVANS, your access to the Equity Mobile App has been verified. Never share your OTP with anyone.",
          status: "RECEIVED",
          createdAt: minsAgo(480),
        },
      ],
    },
    {
      name: "IANDMBANK",
      phone: "IANDMBANK",
      avatarColor: "#6366f1",
      notes: "I&M Bank Kenya",
      messages: [
        {
          direction: "INBOUND",
          body: "Dear Customer, thank you for your continued banking with I&M Bank. Your monthly e-statement is ready.",
          status: "RECEIVED",
          createdAt: minsAgo(1500),
        },
      ],
    },
    {
      name: "AirtelData",
      phone: "AirtelData",
      avatarColor: "#f59e0b",
      notes: "Airtel Data Offers",
      messages: [
        {
          direction: "INBOUND",
          body: "Share your dreams, wishes & special moments with Tubonge! Dial *544*1# for unlimited calls & 1.5GB.",
          status: "RECEIVED",
          createdAt: minsAgo(1800),
        },
      ],
    },
  ];

  for (const c of contactsData) {
    await prisma.contact.create({
      data: {
        name: c.name,
        phone: c.phone,
        avatarColor: c.avatarColor,
        notes: c.notes,
        updatedAt: c.messages[0].createdAt,
        messages: {
          create: c.messages.map((m) => ({
            direction: m.direction,
            body: m.body,
            status: m.status,
            provider: "simulator",
            providerSid: `SIM-KE-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
            createdAt: m.createdAt,
          })),
        },
      },
    });
  }

  console.log("Seeded 9 Kenyan SMS conversations.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
