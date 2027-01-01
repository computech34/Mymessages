"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Edit3,
  History,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  localGetPrefixDashboard,
  localSaveSeriesRule,
  localSimulateMpesaWithdrawal,
  localUpdatePrefix,
  type DailyPrefixItem,
  type ReferenceRecordItem,
  type SeriesRuleItem,
  type TransitionHistoryItem,
} from "@/lib/local-store";
import ProfileAuthSection from "@/components/ProfileAuthSection";
import AdminAccountsSection from "@/components/AdminAccountsSection";

interface ChartoviaLedgerItem {
  id: string;
  eventId: string | null;
  externalTransactionId: string;
  referenceCode: string;
  username: string;
  amount: number;
  currency: string;
  transactionStatus: string;
  paymentStatus: string | null;
  paymentMethod: string | null;
  paymentConfirmed: boolean;
  newBalance: number;
  createdAt: string;
}

interface WebhookAuditItem {
  id: string;
  externalTransactionId: string | null;
  eventType: string;
  statusCode: number;
  details: string;
  createdAt: string;
}

interface PrefixAdminModalProps {
  isStaticMode: boolean;
  onClose: () => void;
  onWithdrawalCreated: () => Promise<void>;
}

export default function PrefixAdminModal({
  isStaticMode,
  onClose,
  onWithdrawalCreated,
}: PrefixAdminModalProps) {
  const [tab, setTab] = useState<
    "profile" | "accounts" | "prefixes" | "test" | "webhooks" | "rules" | "history"
  >("profile");
  const [timezone, setTimezone] = useState("Africa/Nairobi");
  const [todayDate, setTodayDate] = useState("");
  const [todayPrefix, setTodayPrefix] = useState<DailyPrefixItem | null>(null);
  const [prefixes, setPrefixes] = useState<DailyPrefixItem[]>([]);
  const [rules, setRules] = useState<SeriesRuleItem[]>([]);
  const [history, setHistory] = useState<TransitionHistoryItem[]>([]);
  const [references, setReferences] = useState<ReferenceRecordItem[]>([]);
  const [chartoviaBalance, setChartoviaBalance] = useState<number>(0);
  const [chartoviaTxs, setChartoviaTxs] = useState<ChartoviaLedgerItem[]>([]);
  const [webhookLogs, setWebhookLogs] = useState<WebhookAuditItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("500");
  const [withdrawRecipient, setWithdrawRecipient] = useState("Agent 482910");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    if (isStaticMode) {
      const data = localGetPrefixDashboard();
      setTimezone(data.timezone);
      setTodayDate(data.todayDate);
      setTodayPrefix(data.todayPrefix);
      setPrefixes(data.prefixes);
      setRules(data.rules);
      setHistory(data.history);
      setReferences(data.recentReferences);

      const whRes = await fetch("/api/chartovia/withdrawals?admin=1");
      if (whRes.ok) {
        const whData = (await whRes.json()) as {
          currentBalance: number;
          transactions: ChartoviaLedgerItem[];
          auditLogs: WebhookAuditItem[];
        };
        setChartoviaBalance(whData.currentBalance ?? 0);
        setChartoviaTxs(whData.transactions ?? []);
        setWebhookLogs(whData.auditLogs ?? []);
      }
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/prefixes");
      if (!res.ok) throw new Error("Failed to load prefix dashboard");
      const data = (await res.json()) as {
        timezone: string;
        todayDate: string;
        todayPrefix: DailyPrefixItem;
        prefixes: DailyPrefixItem[];
        rules: SeriesRuleItem[];
        history: TransitionHistoryItem[];
        recentReferences: ReferenceRecordItem[];
      };
      setTimezone(data.timezone);
      setTodayDate(data.todayDate);
      setTodayPrefix(data.todayPrefix);
      setPrefixes(data.prefixes);
      setRules(data.rules);
      setHistory(data.history);
      setReferences(data.recentReferences);

      const whRes = await fetch("/api/chartovia/withdrawals?admin=1");
      if (whRes.ok) {
        const whData = (await whRes.json()) as {
          currentBalance: number;
          transactions: ChartoviaLedgerItem[];
          auditLogs: WebhookAuditItem[];
        };
        setChartoviaBalance(whData.currentBalance ?? 0);
        setChartoviaTxs(whData.transactions ?? []);
        setWebhookLogs(whData.auditLogs ?? []);
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [isStaticMode]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handlePrefixAction(
    id: string,
    action: "approve" | "reject" | "correct",
    prefixValue?: string
  ) {
    setStatusMsg(null);
    if (isStaticMode) {
      localUpdatePrefix(id, action, prefixValue);
      setEditingId(null);
      await loadDashboard();
      return;
    }

    try {
      const res = await fetch(`/api/prefixes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, prefix: prefixValue }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      setEditingId(null);
      await loadDashboard();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Action failed");
    }
  }

  async function handleSaveRule(rule: SeriesRuleItem) {
    setStatusMsg(null);
    if (isStaticMode) {
      localSaveSeriesRule(rule);
      setStatusMsg(`Saved ${rule.seriesIdentifier} rules`);
      await loadDashboard();
      return;
    }

    try {
      const res = await fetch("/api/prefixes/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rule),
      });
      if (!res.ok) throw new Error("Failed to save rule");
      setStatusMsg(`Saved ${rule.seriesIdentifier} rules`);
      await loadDashboard();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleTestWithdrawal(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setStatusMsg(null);

    if (isStaticMode) {
      const res = localSimulateMpesaWithdrawal({
        amount: amt,
        recipient: withdrawRecipient.trim() || "Agent 482910",
      });
      setStatusMsg(`Generated MPESA Ref: ${res.referenceCode}`);
      await onWithdrawalCreated();
      await loadDashboard();
      return;
    }

    try {
      const res = await fetch("/api/mpesa/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          recipient: withdrawRecipient.trim() || "Agent 482910",
        }),
      });
      const data = (await res.json()) as {
        referenceCode?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Withdrawal API error");
      setStatusMsg(`Generated MPESA Ref: ${data.referenceCode}`);
      await onWithdrawalCreated();
      await loadDashboard();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "API error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4 backdrop-blur-xs">
      <div className="flex h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-[#1e1f23] text-[#e3e3e3] border border-[#2a2c32] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#2a2c32] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#a8c7fa]" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                MPESA Daily Prefix Admin
              </h3>
              <p className="text-[11px] text-[#9aa0a6]">
                {timezone} · {todayDate || "..."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#9aa0a6] hover:bg-[#2a2c32] hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Today's Active Prefix Banner */}
        <div className="flex items-center justify-between bg-[#121316] px-4 py-2.5 border-b border-[#2a2c32]">
          <div>
            <span className="text-[11px] uppercase tracking-wider text-[#9aa0a6]">
              Today&apos;s MPESA Prefix
            </span>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="font-mono text-xl font-bold tracking-widest text-[#a8c7fa]">
                {todayPrefix?.prefix || "..."}
              </span>
              {todayPrefix && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    todayPrefix.status === "observed"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : todayPrefix.status === "confirmed"
                      ? "bg-blue-500/20 text-blue-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {todayPrefix.status}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => loadDashboard()}
            className="rounded-full p-2 text-[#9aa0a6] hover:bg-[#2a2c32] hover:text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex overflow-x-auto border-b border-[#2a2c32] bg-[#18191d] px-2 pt-1.5 gap-1">
          {[
            { id: "profile", label: "Profile" },
            { id: "accounts", label: "Accounts" },
            { id: "prefixes", label: "Prefixes" },
            { id: "webhooks", label: "Webhooks" },
            { id: "test", label: "MPESA" },
            { id: "rules", label: "Rules" },
            { id: "history", label: "History" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() =>
                setTab(
                  t.id as
                    | "profile"
                    | "accounts"
                    | "prefixes"
                    | "webhooks"
                    | "rules"
                    | "history"
                    | "test"
                )
              }
              className={`shrink-0 rounded-t-lg px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                tab === t.id
                  ? "bg-[#1e1f23] text-[#a8c7fa] border-b-2 border-[#a8c7fa]"
                  : "text-[#9aa0a6] hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="bg-[#0b57d0]/25 px-4 py-2 text-xs text-[#d3e3fd] border-b border-[#0b57d0]/40">
            {statusMsg}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {tab === "profile" ? (
            <ProfileAuthSection onAuthChanged={onWithdrawalCreated} />
          ) : tab === "accounts" ? (
            <AdminAccountsSection />
          ) : loading ? (
            <p className="py-8 text-center text-sm text-[#9aa0a6]">
              Loading prefix engine...
            </p>
          ) : tab === "prefixes" ? (
            <div className="space-y-2">
              {prefixes.map((p) => {
                const isToday = p.calendarDate === todayDate;
                const isEditing = editingId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl border p-3 ${
                      isToday
                        ? "border-[#a8c7fa]/50 bg-[#121316]"
                        : "border-[#2a2c32] bg-[#18191d]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold text-white">
                            {p.prefix}
                          </span>
                          <span className="text-xs text-[#9aa0a6]">
                            {p.calendarDate}
                          </span>
                          {isToday && (
                            <span className="rounded bg-[#a8c7fa] px-1.5 py-0.5 text-[10px] font-bold text-[#062e6f]">
                              TODAY
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#9aa0a6]">
                          {p.seriesIdentifier} · {p.status}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        {p.status === "predicted" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePrefixAction(p.id, "approve")}
                              title="Approve predicted prefix"
                              className="rounded-lg bg-emerald-600/20 p-1.5 text-emerald-300 hover:bg-emerald-600/40 cursor-pointer"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrefixAction(p.id, "reject")}
                              title="Reject & recalculate"
                              className="rounded-lg bg-rose-600/20 p-1.5 text-rose-300 hover:bg-rose-600/40 cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(isEditing ? null : p.id);
                            setEditValue(p.prefix);
                          }}
                          title="Manually correct prefix"
                          className="rounded-lg bg-[#2a2c32] p-1.5 text-[#c4c7c5] hover:bg-[#34373e] cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-2.5 flex gap-2">
                        <input
                          type="text"
                          maxLength={3}
                          value={editValue}
                          onChange={(e) =>
                            setEditValue(e.target.value.toUpperCase())
                          }
                          className="w-24 rounded-lg bg-[#28292e] px-3 py-1.5 font-mono text-base uppercase text-white focus:outline-none focus:ring-1 focus:ring-[#a8c7fa]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handlePrefixAction(p.id, "correct", editValue)
                          }
                          className="rounded-lg bg-[#0b57d0] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                        >
                          Save Prefix
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : tab === "test" ? (
            <div className="space-y-4">
              <form
                onSubmit={handleTestWithdrawal}
                className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5"
              >
                <p className="text-xs text-[#9aa0a6]">
                  Simulates an external platform calling{" "}
                  <code className="text-[#a8c7fa]">POST /api/mpesa/withdraw</code>.
                  Generates a 10-char reference with today&apos;s prefix and delivers
                  only to the <strong>MPESA</strong> thread.
                </p>
                <div>
                  <label className="block text-xs text-[#9aa0a6]">
                    Withdrawal Amount (Ksh)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9aa0a6]">
                    Recipient / Agent
                  </label>
                  <input
                    type="text"
                    value={withdrawRecipient}
                    onChange={(e) => setWithdrawRecipient(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  Send Withdrawal SMS to MPESA
                </button>
              </form>

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#9aa0a6]">
                  Recent Generated References
                </h4>
                {references.length === 0 ? (
                  <p className="text-xs text-[#747775]">
                    No generated MPESA withdrawal references yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {references.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between rounded-xl bg-[#18191d] px-3 py-2 text-xs"
                      >
                        <span className="font-mono font-semibold text-[#a8c7fa]">
                          {r.referenceCode}
                        </span>
                        <span className="text-[#9aa0a6]">
                          {r.calendarDate} ·{" "}
                          {r.amount ? `Ksh${r.amount}` : r.referenceType}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : tab === "rules" ? (
            <div className="space-y-3">
              {rules.map((r) => (
                <div
                  key={r.seriesIdentifier}
                  className="rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-white">
                      <Settings2 className="h-4 w-4 text-[#a8c7fa]" />
                      {r.seriesIdentifier}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSaveRule(r)}
                      className="rounded-full bg-[#0b57d0] px-3 py-1 text-xs font-medium text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-[#9aa0a6]">
                    <div>
                      Pos 1: <strong className="text-white">{r.pos1Mode}</strong>{" "}
                      ({r.pos1Min}-{r.pos1Max})
                    </div>
                    <div>
                      Pos 2: <strong className="text-white">{r.pos2Mode}</strong>{" "}
                      ({r.pos2Min}-{r.pos2Max})
                    </div>
                    <div>
                      Pos 3: <strong className="text-white">{r.pos3Mode}</strong>{" "}
                      ({r.pos3Min}-{r.pos3Max})
                    </div>
                  </div>
                  {r.nextSeries && (
                    <p className="text-[11px] text-[#a8c7fa]">
                      Transition → {r.nextSeries} ({r.transitionStartPrefix})
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : tab === "webhooks" ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5 flex items-center justify-between">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-[#9aa0a6]">
                    Chartovia Ledger Balance
                  </span>
                  <div className="text-lg font-bold text-emerald-300">
                    Ksh{chartoviaBalance.toFixed(2)}
                  </div>
                </div>
                <span className="rounded-full bg-[#2a2c32] px-2.5 py-1 text-[11px] text-[#a8c7fa]">
                  {chartoviaTxs.length} txns
                </span>
              </div>

              <div>
                <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#9aa0a6]">
                  Webhook Processing Logs
                </h4>
                {webhookLogs.length === 0 ? (
                  <p className="text-xs text-[#747775]">
                    No webhook delivery logs recorded yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {webhookLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#18191d] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">
                            {log.eventType}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                              log.statusCode >= 200 && log.statusCode < 300
                                ? "bg-emerald-500/20 text-emerald-300"
                                : log.statusCode === 409
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-rose-500/20 text-rose-300"
                            }`}
                          >
                            HTTP {log.statusCode}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#9aa0a6]">
                          {log.details}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-start gap-2.5 rounded-xl bg-[#18191d] p-2.5 text-xs"
                >
                  <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8c7fa]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-white">
                        {h.previousPrefix ? `${h.previousPrefix} → ` : ""}
                        {h.newPrefix}
                      </span>
                      <span className="text-[10px] text-[#9aa0a6]">
                        {h.calendarDate}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9aa0a6]">
                      {h.action} · {h.reason || h.seriesIdentifier}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
