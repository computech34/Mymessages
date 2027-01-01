"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  CircleUserRound,
  MessageSquarePlus,
  RotateCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  X,
} from "lucide-react";
import PrefixAdminModal from "@/components/PrefixAdminModal";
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

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatListTimestamp(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isToday) {
    return date.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }

  const diffDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: "short" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function isNonReplyableSender(contact: ContactSummary): boolean {
  const nameUpper = contact.name.trim().toUpperCase();
  if (nameUpper === "MPESA") return true;
  // Alphanumeric sender IDs (no 7+ digit phone number) cannot accept SMS replies
  return !/^\+?\d{7,}$/.test(contact.phone.trim());
}

function renderMessageWithLinks(body: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = body.split(urlRegex);
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part.replace(/[.,;!?]+$/, "")}
        target="_blank"
        rel="noopener noreferrer"
        className="underline text-[#e3e3e3] hover:text-[#a8c7fa]"
      >
        {part}
      </a>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [simReply, setSimReply] = useState("");
  const [showSimPanel, setShowSimPanel] = useState(false);
  const [loadedPreviews, setLoadedPreviews] = useState<Record<string, boolean>>({});
  const [showPrefixAdmin, setShowPrefixAdmin] = useState(false);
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
        return null;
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
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const deepContactId = params.get("contactId");
    if (deepContactId) {
      setSelectedId(deepContactId);
    }

    if ("serviceWorker" in navigator && !IS_STATIC_MODE) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      const onSwMessage = (event: MessageEvent) => {
        if (event.data?.type === "OPEN_CONVERSATION" && event.data.contactId) {
          setSelectedId(event.data.contactId);
          loadContacts(searchQuery);
        }
      };
      navigator.serviceWorker.addEventListener("message", onSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      };
    }
  }, [loadContacts, searchQuery]);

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
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#121316] sm:min-h-screen sm:items-center sm:justify-center sm:bg-[#090a0c] sm:p-4">
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#121316] text-[#e3e3e3] sm:h-[820px] sm:max-h-[92vh] sm:max-w-[420px] sm:rounded-[2.25rem] sm:border-[6px] sm:border-[#2a2c32] sm:shadow-2xl">
        {/* Google Messages-style Inbox List View */}
        {!selectedContact && (
          <div className="relative flex flex-1 flex-col overflow-hidden bg-[#121316]">
            {/* Top App Bar */}
            <header className="flex items-center justify-between px-4 pt-1 pb-1.5">
              {searchOpen ? (
                <div className="flex flex-1 items-center gap-2 rounded-full bg-[#1e1f23] px-3.5 py-2">
                  <Search className="h-4 w-4 shrink-0 text-[#9aa0a6]" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search messages or contacts..."
                    className="min-w-0 flex-1 bg-transparent text-base text-[#e3e3e3] placeholder:text-[#9aa0a6] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchOpen(false);
                    }}
                    aria-label="Close search"
                    className="rounded-full p-1 text-[#9aa0a6] hover:bg-[#2c2e34] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <h1 className="text-[22px] font-normal tracking-tight text-[#e3e3e3]">
                    Messages
                  </h1>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setSearchOpen(true)}
                      aria-label="Search"
                      className="rounded-full p-2 text-[#e3e3e3] transition hover:bg-[#1e1f23] cursor-pointer"
                    >
                      <Search className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPrefixAdmin(true)}
                      title="MPESA Daily Prefix Admin"
                      aria-label="Open Daily Prefix Admin"
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#a8c7fa] transition hover:bg-[#1e1f23] cursor-pointer"
                    >
                      <CircleUserRound className="h-6 w-6 stroke-[1.75]" />
                    </button>
                  </div>
                </>
              )}
            </header>

            {/* Rounded-top Material You Conversation Card */}
            <div className="flex-1 overflow-y-auto rounded-t-[24px] bg-[#1e1f23] pt-1 pb-24">
              {loadingContacts ? (
                <div className="p-8 text-center text-sm text-[#9aa0a6]">
                  Loading conversations...
                </div>
              ) : contacts.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <p className="text-base font-medium text-[#e3e3e3]">
                    No conversations yet
                  </p>
                  <p className="mt-1.5 text-sm text-[#9aa0a6]">
                    Tap the blue chat button below to start messaging.
                  </p>
                </div>
              ) : (
                <ul>
                  {contacts.map((contact) => {
                    const isUnread =
                      contact.lastMessage?.status === "UNREAD" ||
                      contact.lastMessage?.provider === "chartovia";
                    return (
                      <li key={contact.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(contact.id)}
                          className="flex min-h-[76px] w-full items-center gap-4 px-5 py-3 text-left transition active:bg-[#2a2c32] hover:bg-[#25272c] cursor-pointer"
                        >
                          {/* Avatar */}
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#3c4043] text-[#c4c7c5]">
                            <User className="h-6 w-6 fill-[#c4c7c5]/20" />
                          </div>

                          {/* Contact Name + Preview */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span
                                className={`truncate text-[16px] ${
                                  isUnread
                                    ? "font-semibold text-white"
                                    : "font-normal text-[#e3e3e3]"
                                }`}
                              >
                                {contact.name}
                              </span>
                              {contact.lastMessage && (
                                <span
                                  className={`shrink-0 text-[12px] ${
                                    isUnread
                                      ? "font-medium text-[#e3e3e3]"
                                      : "text-[#9aa0a6]"
                                  }`}
                                >
                                  {formatListTimestamp(
                                    contact.lastMessage.createdAt
                                  )}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <p
                                className={`truncate text-[14px] ${
                                  isUnread
                                    ? "font-medium text-[#e3e3e3]"
                                    : "text-[#9aa0a6]"
                                }`}
                              >
                                {contact.lastMessage ? (
                                  <>
                                    {contact.lastMessage.direction ===
                                      "OUTBOUND" && "You: "}
                                    {contact.lastMessage.body}
                                  </>
                                ) : (
                                  "Start a conversation"
                                )}
                              </p>
                              {isUnread && (
                                <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#a8c7fa] px-1.5 text-[11px] font-semibold text-[#062e6f]">
                                  1
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Floating Action Button (Start Chat) */}
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              aria-label="Start new chat"
              className="absolute right-5 bottom-[max(1.5rem,env(safe-area-inset-bottom))] flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0b57d0] text-[#d3e3fd] shadow-lg transition hover:bg-[#1b6ef3] active:scale-95 cursor-pointer"
            >
              <MessageSquarePlus className="h-6 w-6" />
            </button>
          </div>
        )}

        {/* Google Messages-style Dark Chat View */}
        {selectedContact && (
          <main className="flex flex-1 flex-col overflow-hidden bg-[#121316]">
            {errorBanner && (
              <div className="flex items-center justify-between border-b border-rose-900/50 bg-rose-950/60 px-4 py-2 text-xs text-rose-200">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorBanner}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="rounded p-0.5 hover:bg-rose-900/60 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Chat Top Bar */}
            <header className="flex items-center justify-between gap-2 bg-[#1e1f23] px-2.5 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(null);
                    setShowSimPanel(false);
                  }}
                  aria-label="Back to messages"
                  className="rounded-full p-2 text-[#e3e3e3] transition hover:bg-[#2a2c32] cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#3c4043] text-[#c4c7c5]">
                  <User className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[16px] font-medium text-[#e3e3e3]">
                    {selectedContact.name}
                  </h2>
                  <p className="truncate text-[12px] text-[#9aa0a6]">
                    {selectedContact.phone}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowSimPanel((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    showSimPanel
                      ? "bg-[#a8c7fa] text-[#062e6f]"
                      : "bg-[#2a2c32] text-[#e3e3e3] hover:bg-[#34373e]"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteContact(selectedContact.id)}
                  title="Delete conversation"
                  className="rounded-full p-2 text-[#9aa0a6] transition hover:bg-[#2a2c32] hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Messages Feed */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-2.5">
              {loadingThread ? (
                <div className="py-12 text-center text-sm text-[#9aa0a6]">
                  Loading messages...
                </div>
              ) : messages.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="text-sm font-medium text-[#e3e3e3]">
                    No messages with {selectedContact.name} yet
                  </p>
                  <p className="mt-1 text-xs text-[#9aa0a6]">
                    Send an SMS below or tap &ldquo;Sim&rdquo; to simulate a reply.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isOutbound = msg.direction === "OUTBOUND";
                  const urlMatch = !isOutbound
                    ? msg.body.match(/https?:\/\/[^\s]+/)
                    : null;
                  const cleanUrl = urlMatch
                    ? urlMatch[0].replace(/[.,;!?]+$/, "")
                    : null;
                  const previewLoaded = Boolean(loadedPreviews[msg.id]);
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[82%] overflow-hidden rounded-[20px] ${
                          isOutbound
                            ? "bg-[#0b57d0] text-[#ffffff] rounded-br-sm px-4 py-2.5"
                            : "bg-[#28292e] text-[#e3e3e3] rounded-bl-sm"
                        }`}
                      >
                        <div className={isOutbound ? "" : "px-4 pt-2.5 pb-2"}>
                          <p className="whitespace-pre-wrap text-[15px] leading-snug">
                            {renderMessageWithLinks(msg.body)}
                          </p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                              isOutbound ? "text-[#d3e3fd]" : "text-[#9aa0a6]"
                            }`}
                          >
                            <span>{formatTime(msg.createdAt)}</span>
                            {isOutbound &&
                              (msg.status === "FAILED" ? (
                                <AlertCircle className="h-3 w-3 text-rose-300" />
                              ) : msg.status === "DELIVERED" ? (
                                <CheckCheck className="h-3 w-3" />
                              ) : (
                                <Check className="h-3 w-3" />
                              ))}
                          </div>
                        </div>

                        {cleanUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setLoadedPreviews((prev) => ({
                                ...prev,
                                [msg.id]: !prev[msg.id],
                              }))
                            }
                            className="w-full border-t border-[#3c4043] bg-[#202126] px-4 py-3 text-center transition hover:bg-[#25272d] cursor-pointer"
                          >
                            {previewLoaded ? (
                              <div className="text-left">
                                <p className="text-xs font-semibold text-[#a8c7fa] truncate">
                                  {new URL(cleanUrl).hostname}
                                </p>
                                <p className="mt-0.5 text-[11px] text-[#9aa0a6] truncate">
                                  {cleanUrl}
                                </p>
                              </div>
                            ) : (
                              <>
                                <RotateCw className="mx-auto mb-1.5 h-5 w-5 text-[#e3e3e3]" />
                                <span className="block text-[13px] font-medium text-[#e3e3e3]">
                                  Tap to load preview
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              {messages.length > 0 &&
                isNonReplyableSender(selectedContact) && (
                  <div className="px-1 pt-0.5 text-[11px] text-[#7cacf8]">
                    • Safaricom
                  </div>
                )}
              <div ref={threadEndRef} />
            </div>

            {/* Simulator Reply Drawer */}
            {showSimPanel && (
              <div className="border-t border-[#2a2c32] bg-[#1e1f23] px-3.5 py-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#a8c7fa]">
                    Simulate reply from {selectedContact.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSimPanel(false)}
                    className="p-1 text-[#9aa0a6] hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {QUICK_SIM_REPLIES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={simulating}
                      onClick={() => handleSimulateInbound(preset)}
                      className="rounded-full border border-[#3c4043] bg-[#28292e] px-2.5 py-1 text-xs text-[#e3e3e3] transition hover:bg-[#34373e] cursor-pointer disabled:opacity-50"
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
                    placeholder="Type simulated reply..."
                    className="min-w-0 flex-1 rounded-full bg-[#28292e] px-4 py-2 text-base text-[#e3e3e3] placeholder:text-[#9aa0a6] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={simulating || !simReply.trim()}
                    onClick={() => handleSimulateInbound(simReply)}
                    className="shrink-0 rounded-full bg-[#a8c7fa] px-4 py-2 text-xs font-semibold text-[#062e6f] transition hover:bg-[#d3e3fd] disabled:opacity-40 cursor-pointer"
                  >
                    {simulating ? "..." : "Receive"}
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Area: Non-Replyable Sender Card OR SMS Composer */}
            {isNonReplyableSender(selectedContact) ? (
              <div className="bg-[#121316] px-3 pt-1 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <div className="rounded-[24px] bg-[#1e1f23] px-5 py-4 text-[14px] leading-relaxed text-[#e3e3e3]">
                  Sender can&apos;t accept replies. Contact them directly.{" "}
                  <button
                    type="button"
                    onClick={() => setShowSimPanel((v) => !v)}
                    className="underline text-[#e3e3e3] hover:text-[#a8c7fa] cursor-pointer"
                  >
                    Learn more
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSendMessage}
                className="bg-[#121316] px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]"
              >
                {draft.length > 0 && (
                  <div className="mb-1 flex justify-end px-2 text-[10px] text-[#9aa0a6]">
                    {segmentInfo.chars} · {segmentInfo.segments} SMS
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendMessage();
                      }
                    }}
                    placeholder="Text message"
                    className="min-h-[44px] max-h-28 flex-1 resize-none rounded-3xl bg-[#1e1f23] px-4 py-2.5 text-base text-[#e3e3e3] placeholder:text-[#9aa0a6] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label="Send SMS"
                    className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-[#0b57d0] text-[#d3e3fd] transition hover:bg-[#1b6ef3] active:scale-95 disabled:cursor-not-allowed disabled:bg-[#28292e] disabled:text-[#5f6368] cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}
          </main>
        )}
      </div>

      {/* MPESA Daily Prefix Admin Dashboard */}
      {showPrefixAdmin && (
        <PrefixAdminModal
          isStaticMode={IS_STATIC_MODE}
          onClose={() => setShowPrefixAdmin(false)}
          onWithdrawalCreated={async () => {
            await loadContacts(searchQuery);
            if (selectedId) {
              await loadThread(selectedId);
            }
          }}
        />
      )}

      {/* New Contact Bottom-Sheet Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#1e1f23] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#e3e3e3] shadow-2xl border border-[#2a2c32]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-white">
                New conversation
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-full p-1.5 text-[#9aa0a6] hover:bg-[#2a2c32] hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateContact} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#9aa0a6]">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. MPESA or Samira Patel"
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3.5 py-2.5 text-base text-[#e3e3e3] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#a8c7fa]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9aa0a6]">
                  Phone number
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="e.g. +15550104004"
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3.5 py-2.5 text-base text-[#e3e3e3] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#a8c7fa]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#9aa0a6]">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Customer, VIP, beta tester..."
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3.5 py-2.5 text-base text-[#e3e3e3] placeholder:text-[#747775] focus:outline-none focus:ring-2 focus:ring-[#a8c7fa]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="min-h-[44px] rounded-full px-4 py-2 text-sm font-medium text-[#a8c7fa] hover:bg-[#2a2c32] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-full bg-[#0b57d0] px-5 py-2 text-sm font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] cursor-pointer"
                >
                  Start chat
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
