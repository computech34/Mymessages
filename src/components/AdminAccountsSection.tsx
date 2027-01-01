"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Link2, Users } from "lucide-react";

interface AdminAccountRow {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  chartoviaUserId: string | null;
  chartoviaLinked: boolean;
  role: string;
  _count: { chartoviaTxs: number };
}

interface UnmatchedTxRow {
  id: string;
  externalTransactionId: string;
  referenceCode: string;
  email: string | null;
  amount: number;
  matchStatus: string;
  createdAt: string;
}

export default function AdminAccountsSection() {
  const [accounts, setAccounts] = useState<AdminAccountRow[]>([]);
  const [unmatched, setUnmatched] = useState<UnmatchedTxRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/accounts")
      .then((r) => r.json())
      .then((data) => {
        setAccounts(data.accounts ?? []);
        setUnmatched(data.unmatchedTransactions ?? []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-[#9aa0a6]">
        Loading accounts...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9aa0a6]">
          <Users className="h-3.5 w-3.5 text-[#a8c7fa]" />
          Registered Accounts ({accounts.length})
        </h4>
        {accounts.length === 0 ? (
          <p className="text-xs text-[#747775]">No registered accounts yet.</p>
        ) : (
          <div className="space-y-1.5">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="rounded-xl border border-[#2a2c32] bg-[#121316] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">
                    {acc.fullName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] ${
                      acc.emailVerified ? "text-emerald-300" : "text-amber-300"
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {acc.emailVerified ? "Verified" : "Unverified"}
                  </span>
                </div>
                <p className="text-[11px] text-[#9aa0a6]">{acc.email}</p>
                <div className="mt-1 flex items-center justify-between text-[10px] text-[#9aa0a6]">
                  <span className="inline-flex items-center gap-1">
                    <Link2 className="h-3 w-3 text-[#a8c7fa]" />
                    {acc.chartoviaLinked ? "Chartovia Linked" : "Not Linked"}
                  </span>
                  <span>{acc._count.chartoviaTxs} txns</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#9aa0a6]">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          Unmatched Transactions ({unmatched.length})
        </h4>
        {unmatched.length === 0 ? (
          <p className="text-xs text-[#747775]">
            No unmatched Chartovia transactions.
          </p>
        ) : (
          <div className="space-y-1.5">
            {unmatched.map((tx) => (
              <div
                key={tx.id}
                className="rounded-xl bg-[#18191d] p-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-amber-300">
                    {tx.referenceCode}
                  </span>
                  <span className="text-[10px] text-[#9aa0a6]">
                    {tx.matchStatus}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#9aa0a6]">
                  {tx.email || "(no email)"} · Ksh{tx.amount.toFixed(2)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
