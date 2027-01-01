import type { ContactSummary, SmsMessage } from "@/components/SmsWorkspace";

const STORAGE_KEY = "pulsesms_static_store_v1";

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
  if (digits.length === 10) return `+1${digits}`;
  return `+${digits}`;
}

function createSeedState(): StoredState {
  const now = Date.now();
  const isoMinsAgo = (m: number) => new Date(now - m * 60 * 1000).toISOString();

  const contacts = [
    {
      id: "c-alex",
      name: "Alex Rivera",
      phone: "+15550101001",
      avatarColor: "#6366f1",
      notes: "Product design lead — prefers quick SMS updates.",
      createdAt: isoMinsAgo(60),
      updatedAt: isoMinsAgo(42),
    },
    {
      id: "c-maya",
      name: "Maya Lin",
      phone: "+15550102002",
      avatarColor: "#ec4899",
      notes: "Logistics coordinator",
      createdAt: isoMinsAgo(200),
      updatedAt: isoMinsAgo(168),
    },
    {
      id: "c-jordan",
      name: "Jordan Taylor",
      phone: "+15550103003",
      avatarColor: "#10b981",
      notes: "Beta tester",
      createdAt: isoMinsAgo(340),
      updatedAt: isoMinsAgo(320),
    },
  ];

  const messages: SmsMessage[] = [
    {
      id: "m-1",
      contactId: "c-alex",
      direction: "INBOUND",
      body: "Hey! Are we still on for the demo review at 3pm?",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-IN-1001",
      errorMessage: null,
      createdAt: isoMinsAgo(48),
    },
    {
      id: "m-2",
      contactId: "c-alex",
      direction: "OUTBOUND",
      body: "Yes! Just wrapping up the final build now. I'll text you the link in 10 mins.",
      status: "DELIVERED",
      provider: "simulator",
      providerSid: "SIM-OUT-1002",
      errorMessage: null,
      createdAt: isoMinsAgo(45),
    },
    {
      id: "m-3",
      contactId: "c-alex",
      direction: "INBOUND",
      body: "Awesome, sounds good 👍",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-IN-1003",
      errorMessage: null,
      createdAt: isoMinsAgo(42),
    },
    {
      id: "m-4",
      contactId: "c-maya",
      direction: "OUTBOUND",
      body: "Hi Maya, shipment #4829 has been dispatched from the warehouse.",
      status: "DELIVERED",
      provider: "simulator",
      providerSid: "SIM-OUT-1004",
      errorMessage: null,
      createdAt: isoMinsAgo(180),
    },
    {
      id: "m-5",
      contactId: "c-maya",
      direction: "INBOUND",
      body: "Got it, thanks! Expected arrival is tomorrow morning?",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-IN-1005",
      errorMessage: null,
      createdAt: isoMinsAgo(172),
    },
    {
      id: "m-6",
      contactId: "c-maya",
      direction: "OUTBOUND",
      body: "Correct, between 9:00 AM and 11:00 AM.",
      status: "DELIVERED",
      provider: "simulator",
      providerSid: "SIM-OUT-1006",
      errorMessage: null,
      createdAt: isoMinsAgo(168),
    },
    {
      id: "m-7",
      contactId: "c-jordan",
      direction: "INBOUND",
      body: "Your verification code is 849201. Wait—wrong thread haha, testing the new SMS gateway!",
      status: "RECEIVED",
      provider: "simulator",
      providerSid: "SIM-IN-1007",
      errorMessage: null,
      createdAt: isoMinsAgo(320),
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
