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

// --- Static-mode Daily Prefix Engine & MPESA Reference Generator ---

export interface DailyPrefixItem {
  id: string;
  calendarDate: string;
  prefix: string;
  status: "observed" | "predicted" | "confirmed" | string;
  seriesIdentifier: string;
  notes: string | null;
}

export interface SeriesRuleItem {
  seriesIdentifier: string;
  pos1Mode: "FIXED" | "ALPHA_INC" | "NUM_INC" | string;
  pos1Step: number;
  pos1Min: string;
  pos1Max: string;
  pos2Mode: "FIXED" | "ALPHA_INC" | "NUM_INC" | string;
  pos2Step: number;
  pos2Min: string;
  pos2Max: string;
  pos3Mode: "FIXED" | "ALPHA_INC" | "NUM_INC" | string;
  pos3Step: number;
  pos3Min: string;
  pos3Max: string;
  nextSeries: string | null;
  transitionStartPrefix: string | null;
}

export interface TransitionHistoryItem {
  id: string;
  calendarDate: string;
  previousPrefix: string | null;
  newPrefix: string;
  action: string;
  seriesIdentifier: string;
  reason: string | null;
  createdAt: string;
}

export interface ReferenceRecordItem {
  id: string;
  referenceCode: string;
  dailyPrefix: string;
  calendarDate: string;
  referenceType: string;
  amount: number | null;
  recipient: string | null;
  createdAt: string;
}

interface PrefixStoreState {
  prefixes: DailyPrefixItem[];
  rules: SeriesRuleItem[];
  history: TransitionHistoryItem[];
  references: ReferenceRecordItem[];
}

const PREFIX_STORAGE_KEY = "pulsesms_prefix_engine_v1";

function getNairobiToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addDaysStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const u = new Date(Date.UTC(y, m - 1, d + days));
  return `${u.getUTCFullYear()}-${String(u.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}-${String(u.getUTCDate()).padStart(2, "0")}`;
}

function stepCharLocal(
  ch: string,
  mode: string,
  step: number,
  minCh: string,
  maxCh: string
) {
  if (mode === "FIXED" || step === 0) return { next: ch, overflowed: false };
  if (mode === "ALPHA_INC") {
    const nxt = ch.charCodeAt(0) + step;
    if (nxt > maxCh.charCodeAt(0)) return { next: minCh, overflowed: true };
    return { next: String.fromCharCode(nxt), overflowed: false };
  }
  const cur = parseInt(ch, 10);
  const maxN = parseInt(maxCh, 10);
  if (Number.isNaN(cur) || cur + step > maxN) {
    return { next: minCh, overflowed: !Number.isNaN(cur) };
  }
  return { next: String(cur + step), overflowed: false };
}

function computeNextLocal(prefix: string, rule: SeriesRuleItem) {
  const [c1, c2, c3] = prefix.toUpperCase().split("");
  const r1 = stepCharLocal(c1, rule.pos1Mode, rule.pos1Step, rule.pos1Min, rule.pos1Max);
  const r2 = stepCharLocal(c2, rule.pos2Mode, rule.pos2Step, rule.pos2Min, rule.pos2Max);
  const r3 = stepCharLocal(c3, rule.pos3Mode, rule.pos3Step, rule.pos3Min, rule.pos3Max);
  if ((r1.overflowed || r2.overflowed || r3.overflowed) && rule.nextSeries && rule.transitionStartPrefix) {
    return {
      nextPrefix: rule.transitionStartPrefix.toUpperCase(),
      nextSeries: rule.nextSeries,
      transitioned: true,
    };
  }
  return {
    nextPrefix: `${r1.next}${r2.next}${r3.next}`,
    nextSeries: rule.seriesIdentifier,
    transitioned: false,
  };
}

function createInitialPrefixStore(): PrefixStoreState {
  const now = new Date().toISOString();
  return {
    prefixes: [
      {
        id: "dp-1",
        calendarDate: "2026-12-30",
        prefix: "ULU",
        status: "observed",
        seriesIdentifier: "UL-SERIES",
        notes: "Historical observation (30 Dec 2026)",
      },
      {
        id: "dp-2",
        calendarDate: "2026-12-31",
        prefix: "ULV",
        status: "observed",
        seriesIdentifier: "UL-SERIES",
        notes: "Historical observation (31 Dec 2026)",
      },
      {
        id: "dp-3",
        calendarDate: "2027-01-01",
        prefix: "VA1",
        status: "observed",
        seriesIdentifier: "V-SERIES",
        notes: "Observed series transition to V-SERIES (1 Jan 2027)",
      },
    ],
    rules: [
      {
        seriesIdentifier: "UL-SERIES",
        pos1Mode: "FIXED",
        pos1Step: 0,
        pos1Min: "U",
        pos1Max: "U",
        pos2Mode: "FIXED",
        pos2Step: 0,
        pos2Min: "L",
        pos2Max: "L",
        pos3Mode: "ALPHA_INC",
        pos3Step: 1,
        pos3Min: "A",
        pos3Max: "V",
        nextSeries: "V-SERIES",
        transitionStartPrefix: "VA1",
      },
      {
        seriesIdentifier: "V-SERIES",
        pos1Mode: "FIXED",
        pos1Step: 0,
        pos1Min: "V",
        pos1Max: "V",
        pos2Mode: "ALPHA_INC",
        pos2Step: 1,
        pos2Min: "A",
        pos2Max: "Z",
        pos3Mode: "NUM_INC",
        pos3Step: 1,
        pos3Min: "1",
        pos3Max: "9",
        nextSeries: "X-SERIES",
        transitionStartPrefix: "XA1",
      },
      {
        seriesIdentifier: "X-SERIES",
        pos1Mode: "FIXED",
        pos1Step: 0,
        pos1Min: "X",
        pos1Max: "X",
        pos2Mode: "ALPHA_INC",
        pos2Step: 1,
        pos2Min: "A",
        pos2Max: "Z",
        pos3Mode: "NUM_INC",
        pos3Step: 1,
        pos3Min: "1",
        pos3Max: "9",
        nextSeries: null,
        transitionStartPrefix: null,
      },
    ],
    history: [
      {
        id: "h-1",
        calendarDate: "2026-12-30",
        previousPrefix: null,
        newPrefix: "ULU",
        action: "OBSERVED_SEED",
        seriesIdentifier: "UL-SERIES",
        reason: "Historical observation",
        createdAt: now,
      },
      {
        id: "h-2",
        calendarDate: "2026-12-31",
        previousPrefix: "ULU",
        newPrefix: "ULV",
        action: "OBSERVED_SEED",
        seriesIdentifier: "UL-SERIES",
        reason: "Historical observation",
        createdAt: now,
      },
      {
        id: "h-3",
        calendarDate: "2027-01-01",
        previousPrefix: "ULV",
        newPrefix: "VA1",
        action: "OBSERVED_SEED",
        seriesIdentifier: "V-SERIES",
        reason: "Observed series transition to V-SERIES",
        createdAt: now,
      },
    ],
    references: [],
  };
}

function readPrefixStore(): PrefixStoreState {
  if (typeof window === "undefined") return createInitialPrefixStore();
  const raw = window.localStorage.getItem(PREFIX_STORAGE_KEY);
  if (!raw) {
    const init = createInitialPrefixStore();
    window.localStorage.setItem(PREFIX_STORAGE_KEY, JSON.stringify(init));
    return init;
  }
  try {
    return JSON.parse(raw) as PrefixStoreState;
  } catch {
    const init = createInitialPrefixStore();
    window.localStorage.setItem(PREFIX_STORAGE_KEY, JSON.stringify(init));
    return init;
  }
}

function writePrefixStore(st: PrefixStoreState) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PREFIX_STORAGE_KEY, JSON.stringify(st));
  }
}

function ensureLocalPrefixUpTo(targetDate: string): PrefixStoreState {
  const store = readPrefixStore();
  const sorted = [...store.prefixes].sort((a, b) =>
    a.calendarDate.localeCompare(b.calendarDate)
  );
  let last = sorted[sorted.length - 1];
  while (last && last.calendarDate < targetDate) {
    const nextDate = addDaysStr(last.calendarDate, 1);
    const exists = store.prefixes.find((p) => p.calendarDate === nextDate);
    if (exists) {
      last = exists;
      continue;
    }
    const rule =
      store.rules.find((r) => r.seriesIdentifier === last.seriesIdentifier) ??
      store.rules[1];
    const { nextPrefix, nextSeries, transitioned } = computeNextLocal(
      last.prefix,
      rule
    );
    const created: DailyPrefixItem = {
      id: `dp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      calendarDate: nextDate,
      prefix: nextPrefix,
      status: "predicted",
      seriesIdentifier: nextSeries,
      notes: transitioned
        ? `Series transition from ${last.seriesIdentifier}`
        : `Auto-predicted from ${last.prefix}`,
    };
    store.prefixes.push(created);
    store.history.unshift({
      id: `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      calendarDate: nextDate,
      previousPrefix: last.prefix,
      newPrefix: nextPrefix,
      action: transitioned ? "SERIES_TRANSITION" : "AUTO_PREDICTED",
      seriesIdentifier: nextSeries,
      reason: created.notes,
      createdAt: new Date().toISOString(),
    });
    last = created;
  }
  writePrefixStore(store);
  return store;
}

export function localGetPrefixDashboard() {
  const todayDate = getNairobiToday();
  const targetFuture = addDaysStr(todayDate, 5);
  const store = ensureLocalPrefixUpTo(targetFuture);
  const prefixes = [...store.prefixes].sort((a, b) =>
    a.calendarDate.localeCompare(b.calendarDate)
  );
  const todayPrefix =
    prefixes.find((p) => p.calendarDate === todayDate) ??
    prefixes[prefixes.length - 1];
  return {
    timezone: "Africa/Nairobi",
    todayDate,
    todayPrefix,
    prefixes,
    rules: store.rules,
    history: store.history.slice(0, 40),
    recentReferences: store.references.slice(0, 30),
  };
}

export function localUpdatePrefix(
  id: string,
  action: "approve" | "reject" | "correct",
  newPrefix?: string
) {
  const store = readPrefixStore();
  const idx = store.prefixes.findIndex((p) => p.id === id);
  if (idx === -1) return;
  const item = store.prefixes[idx];
  const prev = item.prefix;

  if (action === "approve") {
    item.status = "confirmed";
    item.notes = "Approved by administrator";
    store.history.unshift({
      id: `h-${Date.now().toString(36)}`,
      calendarDate: item.calendarDate,
      previousPrefix: prev,
      newPrefix: item.prefix,
      action: "APPROVED",
      seriesIdentifier: item.seriesIdentifier,
      reason: "Predicted prefix approved",
      createdAt: new Date().toISOString(),
    });
  } else if (action === "correct" && newPrefix && /^[A-Z0-9]{3}$/.test(newPrefix.toUpperCase())) {
    item.prefix = newPrefix.toUpperCase();
    item.status = "confirmed";
    item.notes = "Manually corrected";
    store.history.unshift({
      id: `h-${Date.now().toString(36)}`,
      calendarDate: item.calendarDate,
      previousPrefix: prev,
      newPrefix: item.prefix,
      action: "MANUAL_OVERRIDE",
      seriesIdentifier: item.seriesIdentifier,
      reason: "Manual prefix correction",
      createdAt: new Date().toISOString(),
    });
  } else if (action === "reject") {
    const prevDate = addDaysStr(item.calendarDate, -1);
    const prevItem = store.prefixes.find((p) => p.calendarDate === prevDate);
    const rule =
      store.rules.find(
        (r) => r.seriesIdentifier === (prevItem?.seriesIdentifier || item.seriesIdentifier)
      ) ?? store.rules[1];
    if (prevItem) {
      const comp = computeNextLocal(prevItem.prefix, rule);
      item.prefix = comp.nextPrefix;
      item.seriesIdentifier = comp.nextSeries;
    }
    item.status = "predicted";
    item.notes = "Rejected and recalculated";
    store.history.unshift({
      id: `h-${Date.now().toString(36)}`,
      calendarDate: item.calendarDate,
      previousPrefix: prev,
      newPrefix: item.prefix,
      action: "REJECTED",
      seriesIdentifier: item.seriesIdentifier,
      reason: "Rejected and recalculated",
      createdAt: new Date().toISOString(),
    });
  }

  writePrefixStore(store);
}

export function localSaveSeriesRule(rule: SeriesRuleItem) {
  const store = readPrefixStore();
  const idx = store.rules.findIndex(
    (r) => r.seriesIdentifier === rule.seriesIdentifier
  );
  if (idx >= 0) {
    store.rules[idx] = rule;
  } else {
    store.rules.push(rule);
  }
  writePrefixStore(store);
}

export function localSimulateMpesaWithdrawal(input: {
  amount: number;
  recipient: string;
}) {
  const todayDate = getNairobiToday();
  const store = ensureLocalPrefixUpTo(todayDate);
  const todayPrefix =
    store.prefixes.find((p) => p.calendarDate === todayDate)?.prefix || "VA1";

  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const arr = new Uint8Array(7);
  if (typeof window !== "undefined" && window.crypto) {
    window.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < 7; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  let suffix = "";
  for (let i = 0; i < 7; i++) suffix += chars[arr[i] % chars.length];
  const referenceCode = `${todayPrefix}${suffix}`;

  const now = new Date();
  const refRec: ReferenceRecordItem = {
    id: `ref-${Date.now().toString(36)}`,
    referenceCode,
    dailyPrefix: todayPrefix,
    calendarDate: todayDate,
    referenceType: "MPESA_WITHDRAWAL",
    amount: input.amount,
    recipient: input.recipient,
    createdAt: now.toISOString(),
  };
  store.references.unshift(refRec);
  writePrefixStore(store);

  const formattedAmt = input.amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const body = `${referenceCode} Confirmed. Ksh${formattedAmt} withdrawn to ${input.recipient} on 1/1/27 at ${now.toLocaleTimeString(
    [],
    { hour: "numeric", minute: "2-digit" }
  )}. New M-PESA balance is Ksh1,482.50.`;

  const smsState = readState();
  let mpesa = smsState.contacts.find(
    (c) => c.name.toUpperCase() === "MPESA" || c.phone.toUpperCase() === "MPESA"
  );
  if (!mpesa) {
    mpesa = {
      id: "c-mpesa",
      name: "MPESA",
      phone: "MPESA",
      avatarColor: "#10b981",
      notes: "Safaricom M-PESA",
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    smsState.contacts.unshift(mpesa);
  }
  const msg: SmsMessage = {
    id: `m-${Date.now().toString(36)}`,
    contactId: mpesa.id,
    direction: "INBOUND",
    body,
    status: "RECEIVED",
    provider: "api",
    providerSid: referenceCode,
    errorMessage: null,
    createdAt: now.toISOString(),
  };
  smsState.messages.push(msg);
  mpesa.updatedAt = now.toISOString();
  writeState(smsState);

  return { referenceCode, dailyPrefix: todayPrefix, message: msg, contact: mpesa };
}
