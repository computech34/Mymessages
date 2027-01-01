import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existingCount = await prisma.contact.count();
  if (existingCount > 0) {
    console.log("Database already seeded.");
    return;
  }

  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60 * 1000);

  const contactsData = [
    {
      name: "Alex Rivera",
      phone: "+15550101001",
      avatarColor: "#6366f1",
      notes: "Product design lead — prefers quick SMS updates.",
      messages: [
        {
          direction: "INBOUND",
          body: "Hey! Are we still on for the demo review at 3pm?",
          status: "RECEIVED",
          createdAt: minsAgo(48),
        },
        {
          direction: "OUTBOUND",
          body: "Yes! Just wrapping up the final build now. I'll text you the link in 10 mins.",
          status: "DELIVERED",
          createdAt: minsAgo(45),
        },
        {
          direction: "INBOUND",
          body: "Awesome, sounds good 👍",
          status: "RECEIVED",
          createdAt: minsAgo(42),
        },
      ],
    },
    {
      name: "Maya Lin",
      phone: "+15550102002",
      avatarColor: "#ec4899",
      notes: "Logistics coordinator",
      messages: [
        {
          direction: "OUTBOUND",
          body: "Hi Maya, shipment #4829 has been dispatched from the warehouse.",
          status: "DELIVERED",
          createdAt: minsAgo(180),
        },
        {
          direction: "INBOUND",
          body: "Got it, thanks! Expected arrival is tomorrow morning?",
          status: "RECEIVED",
          createdAt: minsAgo(172),
        },
        {
          direction: "OUTBOUND",
          body: "Correct, between 9:00 AM and 11:00 AM.",
          status: "DELIVERED",
          createdAt: minsAgo(168),
        },
      ],
    },
    {
      name: "Jordan Taylor",
      phone: "+15550103003",
      avatarColor: "#10b981",
      notes: "Beta tester",
      messages: [
        {
          direction: "INBOUND",
          body: "Your verification code is 849201. Wait—wrong thread haha, testing the new SMS gateway!",
          status: "RECEIVED",
          createdAt: minsAgo(320),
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
        messages: {
          create: c.messages.map((m) => ({
            direction: m.direction,
            body: m.body,
            status: m.status,
            provider: "simulator",
            providerSid: `SIM-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
            createdAt: m.createdAt,
          })),
        },
      },
    });
  }

  console.log("Seeded 3 sample contacts and conversations.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
