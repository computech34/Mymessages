"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  AlertCircle,
  MessageSquarePlus,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  X,
  Radio,
  ArrowDownLeft,
} from "lucide-react";
import {
  localAddMessage,
  localCreateContact,
  localDeleteContact,
  localGetMessages,
  localListContacts,
} from "@/lib/local-store";

const IS_STATIC_MODE = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

export interface SmsMessage {
  id: string;
  contactId: string;
  direction: "OUTBOUND" | "INBOUND" | string;
  body: string;
  status: string;
  provider: string;
  providerSid: string | null;
  errorMessage: string | null;
  createdAt: string;
}

export interface ContactSummary {
  id: string;
  name: string;
  phone: string;
  avatarColor: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastMessage: SmsMessage | null;
}

export interface ProviderInfo {
  activeProvider: "simulator" | "twilio";
  twilioConfigured: boolean;
  fromNumber: string;
}

const QUICK_SIM_REPLIES = [
  "Sounds good, thank you!",
  "Can you send that again?",
  "Running 10 minutes late.",
  "Confirmed ✅",
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

function calculateSmsSegments(text: string): { chars: number; segments: number } {
  const chars = text.length;
  if (chars === 0) return { chars: 0, segments: 0 };
  if (chars <= 160) return { chars, segments: 1 };
  return { chars, segments: Math.ceil(chars / 153) };
}

export default function SmsWorkspace() {
  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [provider, setProvider] = useState<ProviderInfo>({
    activeProvider: "simulator",
    twilioConfigured: false,
    fromNumber: "+15550199999 (Simulator)",
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SmsMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [simReply, setSimReply] = useState("");
  const [showSimPanel, setShowSimPanel] = useState(false);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId]
  );

  const loadContacts = useCallback(async (query = "") => {
    if (IS_STATIC_MODE) {
      const list = localListContacts(query);
      setContacts(list);
      setProvider({
        activeProvider: "simulator",
        twilioConfigured: false,
        fromNumber: "+15550199999 (Browser Simulator)",
      });
      setSelectedId((prev) => {
        if (prev && list.some((c) => c.id === prev)) return prev;
        return null;
      });
      setLoadingContacts(false);
      return;
    }
    try {
      const url = query
        ? `/api/contacts?q=${encodeURIComponent(query)}`
        : "/api/contacts";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load contacts");
      const data = (await res.json()) as {
        contacts: ContactSummary[];
        provider: ProviderInfo;
      };
      setContacts(data.contacts);
      setProvider(data.provider);
      setSelectedId((prev) => {
        if (prev && data.contacts.some((c) => c.id === prev)) return prev;
        return data.contacts[0]?.id ?? null;
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Error loading inbox");
    } finally {
      setLoadingContacts(false);
    }
  }, []);

  const loadThread = useCallback(async (contactId: string) => {
    if (IS_STATIC_MODE) {
      setMessages(localGetMessages(contactId));
      setLoadingThread(false);
      return;
    }
    setLoadingThread(true);
    try {
      const res = await fetch(`/api/contacts/${contactId}`);
      if (!res.ok) throw new Error("Failed to load messages");
      const data = (await res.json()) as {
        contact: ContactSummary & { messages: SmsMessage[] };
      };
      setMessages(data.contact.messages);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : "Error loading conversation"
      );
    } finally {
      setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContacts(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery, loadContacts]);

  useEffect(() => {
    if (selectedId) {
      loadThread(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadThread]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedId]);

  async function handleSendMessage(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selectedContact || !draft.trim() || sending) return;

    setSending(true);
    setErrorBanner(null);
    const body = draft.trim();
    setDraft("");

    if (IS_STATIC_MODE) {
      const msg = localAddMessage(selectedContact.id, "OUTBOUND", body);
      setMessages((prev) => [...prev, msg]);
      await loadContacts(searchQuery);
      setSending(false);
      return;
    }

    try {
      const res = await fetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: selectedContact.id,
          body,
        }),
      });

      const data = (await res.json()) as {
        message?: SmsMessage;
        error?: string;
      };

      if (data.message) {
        setMessages((prev) => [...prev, data.message!]);
      }
      if (!res.ok) {
        setErrorBanner(data.error || "Failed to send SMS");
      }

      await loadContacts(searchQuery);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Network error");
      setDraft(body);
    } finally {
      setSending(false);
    }
  }

  async function handleSimulateInbound(text: string) {
    if (!selectedContact || !text.trim() || simulating) return;

    setSimulating(true);
    setErrorBanner(null);

    if (IS_STATIC_MODE) {
      const msg = localAddMessage(selectedContact.id, "INBOUND", text.trim());
      setMessages((prev) => [...prev, msg]);
      setSimReply("");
      await loadContacts(searchQuery);
      setSimulating(false);
      return;
    }

    try {
      const res = await fetch("/api/messages/inbound", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: selectedContact.id,
          body: text.trim(),
        }),
      });

      const data = (await res.json()) as {
        message?: SmsMessage;
        error?: string;
      };

      if (!res.ok || !data.message) {
        throw new Error(data.error || "Failed to simulate inbound reply");
      }

      setMessages((prev) => [...prev, data.message!]);
      setSimReply("");
      await loadContacts(searchQuery);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimulating(false);
    }
  }

  async function handleCreateContact(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    setErrorBanner(null);

    if (IS_STATIC_MODE) {
      try {
        const contact = localCreateContact({
          name: newName.trim(),
          phone: newPhone.trim(),
          notes: newNotes.trim(),
        });
        setShowNewModal(false);
        setNewName("");
        setNewPhone("");
        setNewNotes("");
        await loadContacts(searchQuery);
        setSelectedId(contact.id);
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : "Failed to add contact"
        );
      }
      return;
    }

    try {
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          phone: newPhone.trim(),
          notes: newNotes.trim(),
        }),
      });
      const data = (await res.json()) as {
        contact?: ContactSummary;
        error?: string;
      };

      if (!res.ok || !data.contact) {
        throw new Error(data.error || "Could not create contact");
      }

      setShowNewModal(false);
      setNewName("");
      setNewPhone("");
      setNewNotes("");
      await loadContacts(searchQuery);
      setSelectedId(data.contact.id);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to add contact");
    }
  }

  async function handleDeleteContact(contactId: string) {
    if (IS_STATIC_MODE) {
      localDeleteContact(contactId);
      if (selectedId === contactId) {
        setSelectedId(null);
      }
      await loadContacts(searchQuery);
      return;
    }
    try {
      const res = await fetch(`/api/contacts/${contactId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete conversation");
      if (selectedId === contactId) {
        setSelectedId(null);
      }
      await loadContacts(searchQuery);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Delete failed");
    }
  }

  const segmentInfo = calculateSmsSegments(draft);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-slate-200/80 sm:p-4">
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white sm:h-[820px] sm:max-h-[92vh] sm:max-w-[420px] sm:rounded-[2.25rem] sm:border-[6px] sm:border-slate-900 sm:shadow-2xl">
        {/* Phone Inbox List View */}
        {!selectedContact && (
          <aside className="flex flex-1 flex-col overflow-hidden bg-white">
        {/* Brand & Provider Status */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-slate-900">
                PulseSMS
              </h1>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    provider.activeProvider === "twilio"
                      ? "bg-emerald-500"
                      : "bg-amber-500"
                  }`}
                />
                <span>
                  {provider.activeProvider === "twilio"
                    ? "Twilio Live"
                    : "Local Simulator"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 cursor-pointer"
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        {/* Search Input */}
        <div className="border-b border-slate-100 p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search contacts or numbers..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Thread List */}
        <div className="flex-1 overflow-y-auto">
          {loadingContacts ? (
            <div className="p-6 text-center text-sm text-slate-400">
              Loading conversations...
            </div>
          ) : contacts.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-600">
                No conversations yet
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Add a contact to start sending simulated or live SMS.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {contacts.map((contact) => {
                const isSelected = contact.id === selectedId;
                return (
                  <li key={contact.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(contact.id)}
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition cursor-pointer ${
                        isSelected
                          ? "bg-indigo-50/80 border-l-4 border-l-indigo-600"
                          : "hover:bg-slate-50 border-l-4 border-l-transparent"
                      }`}
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white shadow-xs"
                        style={{ backgroundColor: contact.avatarColor }}
                      >
                        {getInitials(contact.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {contact.name}
                          </span>
                          {contact.lastMessage && (
                            <span className="shrink-0 text-[11px] text-slate-400">
                              {formatRelative(contact.lastMessage.createdAt)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400">{contact.phone}</p>
                        <p className="mt-1 truncate text-xs text-slate-600">
                          {contact.lastMessage ? (
                            <>
                              {contact.lastMessage.direction === "OUTBOUND" && (
                                <span className="text-slate-400">You: </span>
                              )}
                              {contact.lastMessage.body}
                            </>
                          ) : (
                            <span className="italic text-slate-400">
                              No messages yet
                            </span>
                          )}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer Info */}
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-500 flex items-center justify-between">
          <span className="truncate">From: {provider.fromNumber}</span>
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <Radio className="h-3 w-3 text-indigo-500" />
            Ready
          </span>
        </div>
      </aside>
        )}

        {/* Phone Chat View */}
        {selectedContact && (
          <main className="flex flex-1 flex-col overflow-hidden bg-slate-50">
        {errorBanner && (
          <div className="flex items-center justify-between bg-rose-50 px-4 py-2 text-xs text-rose-700 border-b border-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="rounded p-0.5 hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {selectedContact ? (
          <>
            {/* Conversation Header */}
            <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setShowSimPanel(false);
                  }}
                  aria-label="Back to messages"
                  className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: selectedContact.avatarColor }}
                >
                  {getInitials(selectedContact.name)}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-900">
                    {selectedContact.name}
                  </h2>
                  <p className="truncate text-[11px] text-slate-500">
                    {selectedContact.phone}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowSimPanel((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                    showSimPanel
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteContact(selectedContact.id)}
                  title="Delete conversation"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3">
              {loadingThread ? (
                <div className="py-12 text-center text-sm text-slate-400">
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm font-medium text-slate-500">
                    No messages with {selectedContact.name} yet
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Send an SMS below or use &ldquo;Simulate Reply&rdquo; to test an inbound message.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isOutbound = msg.direction === "OUTBOUND";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[72%] rounded-2xl px-4 py-2.5 shadow-xs ${
                          isOutbound
                            ? "bg-indigo-600 text-white rounded-br-sm"
                            : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                        }`}
                      >
                        <p className="whitespace-pre-wrap text-sm leading-relaxed">
                          {msg.body}
                        </p>
                        <div
                          className={`mt-1.5 flex items-center justify-end gap-1.5 text-[10px] ${
                            isOutbound ? "text-indigo-100" : "text-slate-400"
                          }`}
                        >
                          <span>{formatTime(msg.createdAt)}</span>
                          {isOutbound ? (
                            msg.status === "FAILED" ? (
                              <span className="inline-flex items-center gap-0.5 text-rose-200">
                                <AlertCircle className="h-3 w-3" /> Failed
                              </span>
                            ) : msg.status === "DELIVERED" ? (
                              <span className="inline-flex items-center gap-0.5">
                                <CheckCheck className="h-3 w-3" /> Delivered
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-0.5">
                                <Check className="h-3 w-3" /> Sent
                              </span>
                            )
                          ) : (
                            <span className="inline-flex items-center gap-0.5">
                              <ArrowDownLeft className="h-3 w-3" /> Received
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            {/* Optional Inbound Simulator Drawer */}
            {showSimPanel && (
              <div className="border-t border-amber-200 bg-amber-50/90 px-6 py-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-amber-900">
                    Inbound SMS Simulator — Reply as {selectedContact.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSimPanel(false)}
                    className="text-amber-700 hover:text-amber-900 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {QUICK_SIM_REPLIES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={simulating}
                      onClick={() => handleSimulateInbound(preset)}
                      className="rounded-full border border-amber-300 bg-white px-2.5 py-1 text-xs text-amber-900 transition hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={simReply}
                    onChange={(e) => setSimReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSimulateInbound(simReply);
                      }
                    }}
                    placeholder={`Type a simulated reply from ${selectedContact.phone}...`}
                    className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-amber-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={simulating || !simReply.trim()}
                    onClick={() => handleSimulateInbound(simReply)}
                    className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    {simulating ? "Receiving..." : "Receive SMS"}
                  </button>
                </div>
              </div>
            )}

            {/* Outbound Message Composer */}
            <form
              onSubmit={handleSendMessage}
              className="border-t border-slate-200 bg-white px-6 py-3.5"
            >
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <textarea
                    rows={2}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder={`Message ${selectedContact.name} (${selectedContact.phone})...`}
                    className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Press Enter to send · Shift+Enter for new line</span>
                    <span>
                      {segmentInfo.chars} chars · {segmentInfo.segments}{" "}
                      {segmentInfo.segments === 1 ? "SMS segment" : "SMS segments"}
                    </span>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="mb-5 inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  {sending ? "Sending..." : "Send"}
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
              <Smartphone className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Select a conversation
            </h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Choose a contact on the left or start a new SMS thread to send and
              simulate two-way text messages.
            </p>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              New Contact
            </button>
          </div>
        )}
      </main>
        )}
      </div>

      {/* New Contact / Conversation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                New SMS Contact
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContact} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Samira Patel"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Phone Number (E.164 or 10-digit)
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="e.g. +15550104004"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Customer, VIP, beta tester..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Create &amp; Message
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
