import type { ContactSummary, SmsMessage } from "@/components/SmsWorkspace";

const STORAGE_KEY = "pulsesms_static_store_v2";

interface StoredState {
  contacts: Array<{
    id: string;
    name: string;
    phone: string;
    avatarColor: string;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  messages: SmsMessage[];
}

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

function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  // Default Kenyan local 07xx / 01xx numbers to +254
  if (digits.length === 10 && digits.startsWith("0")) {
    return `+254${digits.slice(1)}`;
  }
  return `+${digits}`;
}

function createSeedState(): StoredState {
  const now = Date.now();
  const isoMinsAgo = (m: number) => new Date(now - m * 60 * 1000).toISOString();

  const contacts = [
    {
      id: "c-mpesa",
      name: "MPESA",
      phone: "MPESA",
      avatarColor: "#10b981",
      notes: "Safaricom M-PESA",
      createdAt: isoMinsAgo(120),
      updatedAt: isoMinsAgo(5),
    },
    {
      id: "c-safaricom",
      name: "Safaricom",
      phone: "Safaricom",
      avatarColor: "#16a34a",
      notes: "Safaricom Bundles",
      createdAt: isoMinsAgo(180),
      updatedAt: isoMinsAgo(12),
    },
    {
      id: "c-safaricom-alert",
      name: "SAFARICOM",
      phone: "SAFARICOM",
      avatarColor: "#22c55e",
      notes: "Safaricom Alerts",
      createdAt: isoMinsAgo(240),
      updatedAt: isoMinsAgo(18),
    },
    {
      id: "c-airtel",
      name: "AIRTEL",
      phone: "AIRTEL",
      avatarColor: "#ef4444",
      notes: "Airtel Kenya",
      createdAt: isoMinsAgo(300),
      updatedAt: isoMinsAgo(95),
    },
    {
      id: "c-kipcom",
      name: "KIPCOM_SOLN",
      phone: "KIPCOM_SOLN",
      avatarColor: "#3b82f6",
      notes: "Kipcom Solutions",
      createdAt: isoMinsAgo(360),
      updatedAt: isoMinsAgo(155),
    },
    {
      id: "c-saf-balance",
      name: "SAF_Balance",
      phone: "SAF_Balance",
      avatarColor: "#14b8a6",
      notes: "Safaricom Balance",
      createdAt: isoMinsAgo(500),
      updatedAt: isoMinsAgo(420),
    },
    {
      id: "c-equity",
      name: "Equity Bank",
      phone: "Equity Bank",
      avatarColor: "#8b5cf6",
      notes: "Equity Bank Kenya",
      createdAt: isoMinsAgo(600),
      updatedAt: isoMinsAgo(480),
    },
    {
      id: "c-imbank",
      name: "IANDMBANK",
      phone: "IANDMBANK",
      avatarColor: "#6366f1",
      notes: "I&M Bank Kenya",
      createdAt: isoMinsAgo(1600),
      updatedAt: isoMinsAgo(1500),
    },
    {
      id: "c-airtel-data",
      name: "AirtelData",
      phone: "AirtelData",
      avatarColor: "#f59e0b",
      notes: "Airtel Data Offers",
      createdAt: isoMinsAgo(2000),
      updatedAt: isoMinsAgo(1800),
    },
  ];

  const messages: SmsMessage[] = [
    {
      id: "m-mpesa-1",
      contactId: "c-mpesa",
      direction: "INBOUND",
      body: "VA13H8XTCK Confirmed. Ksh24.00 sent to KPLC PREPAID for account 371904821 on 1/1/27 at 2:40 PM. New M-PESA balance is Ksh1,482.50.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1001",
      errorMessage: null,
      createdAt: isoMinsAgo(5),
    },
    {
      id: "m-saf-1",
      contactId: "c-safaricom",
      direction: "INBOUND",
      body: "Thank You For Purchasing 1024.0 MBs valid for 24 hrs at Ksh50. Dial *544# to check balance or buy more data.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1002",
      errorMessage: null,
      createdAt: isoMinsAgo(12),
    },
    {
      id: "m-safalert-1",
      contactId: "c-safaricom-alert",
      direction: "INBOUND",
      body: "The M-Pesa PIN entered is incorrect. You have 2 attempts remaining before your M-PESA account is locked.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1003",
      errorMessage: null,
      createdAt: isoMinsAgo(18),
    },
    {
      id: "m-airtel-1",
      contactId: "c-airtel",
      direction: "INBOUND",
      body: "Cheers to 2027! New goals, New connections. Enjoy 50% bonus airtime when you top up via Airtel Money today.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1004",
      errorMessage: null,
      createdAt: isoMinsAgo(95),
    },
    {
      id: "m-kipcom-1",
      contactId: "c-kipcom",
      direction: "INBOUND",
      body: "Buy New year Data ukiwa na Okoa Bundles! Dial *131# to get instant 2GB valid for 48 hours.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1005",
      errorMessage: null,
      createdAt: isoMinsAgo(155),
    },
    {
      id: "m-safbal-1",
      contactId: "c-saf-balance",
      direction: "INBOUND",
      body: "Dear customer, your deal of the day data balance is 75MBs. Simply dial *544# to top up and stay connected.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1006",
      errorMessage: null,
      createdAt: isoMinsAgo(420),
    },
    {
      id: "m-equity-1",
      contactId: "c-equity",
      direction: "INBOUND",
      body: "Dear EVANS, your access to the Equity Mobile App has been verified. Never share your OTP with anyone.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1007",
      errorMessage: null,
      createdAt: isoMinsAgo(480),
    },
    {
      id: "m-imbank-1",
      contactId: "c-imbank",
      direction: "INBOUND",
      body: "Dear Customer, thank you for your continued banking with I&M Bank. Your monthly e-statement is ready.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1008",
      errorMessage: null,
      createdAt: isoMinsAgo(1500),
    },
    {
      id: "m-airteldata-1",
      contactId: "c-airtel-data",
      direction: "INBOUND",
      body: "Share your dreams, wishes & special moments with Tubonge! Dial *544*1# for unlimited calls & 1.5GB.",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-KE-1009",
      errorMessage: null,
      createdAt: isoMinsAgo(1800),
    },
  ];

  return { contacts, messages };
}

function readState(): StoredState {
  if (typeof window === "undefined") return createSeedState();
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    const seed = createSeedState();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    return JSON.parse(raw) as StoredState;
  } catch {
    const seed = createSeedState();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

function writeState(state: StoredState) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

export function localListContacts(query = ""): ContactSummary[] {
  const state = readState();
  const q = query.trim().toLowerCase();
  const filtered = q
    ? state.contacts.filter(
        (c) =>
          c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
      )
    : state.contacts;

  return [...filtered]
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    )
    .map((c) => {
      const thread = state.messages
        .filter((m) => m.contactId === c.id)
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      return {
        ...c,
        messageCount: thread.length,
        lastMessage: thread[0] ?? null,
      };
    });
}

export function localGetMessages(contactId: string): SmsMessage[] {
  const state = readState();
  return state.messages
    .filter((m) => m.contactId === contactId)
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
}

export function localCreateContact(input: {
  name: string;
  phone: string;
  notes?: string;
}): ContactSummary {
  const state = readState();
  const phone = normalizePhone(input.phone);
  if (!input.name.trim() || !phone) {
    throw new Error("Name and a valid phone number are required.");
  }
  if (state.contacts.some((c) => c.phone === phone)) {
    throw new Error("A contact with this phone number already exists.");
  }

  const now = new Date().toISOString();
  const contact = {
    id: `c-${Date.now().toString(36)}`,
    name: input.name.trim(),
    phone,
    avatarColor:
      AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    notes: input.notes?.trim() || null,
    createdAt: now,
    updatedAt: now,
  };

  state.contacts.push(contact);
  writeState(state);

  return {
    ...contact,
    messageCount: 0,
    lastMessage: null,
  };
}

export function localDeleteContact(contactId: string) {
  const state = readState();
  state.contacts = state.contacts.filter((c) => c.id !== contactId);
  state.messages = state.messages.filter((m) => m.contactId !== contactId);
  writeState(state);
}

export function localAddMessage(
  contactId: string,
  direction: "OUTBOUND" | "INBOUND",
  body: string
): SmsMessage {
  const state = readState();
  const now = new Date().toISOString();
  const msg: SmsMessage = {
    id: `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    contactId,
    direction,
    body: body.trim(),
    status: direction === "OUTBOUND" ? "DELIVERED" : "RECEIVED",
    provider: "simulator",
    providerSid: `SIM-${Date.now().toString(36).toUpperCase()}`,
    errorMessage: null,
    createdAt: now,
  };
  state.messages.push(msg);
  state.contacts = state.contacts.map((c) =>
    c.id === contactId ? { ...c, updatedAt: now } : c
  );
  writeState(state);
  return msg;
}
