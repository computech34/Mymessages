"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Link2,
  LogOut,
  MailCheck,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import NotificationSettingsCard from "@/components/NotificationSettingsCard";

interface AuthUserProfile {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  chartoviaLinked: boolean;
  chartoviaUserId: string | null;
  role: string;
  confirmedTransactionCount: number;
  accumulatedBalance: number;
  verificationCodePreview: string | null;
}

const IS_STATIC_MODE = process.env.NEXT_PUBLIC_STATIC_MODE === "true";

interface ProfileAuthSectionProps {
  onAuthChanged: () => Promise<void>;
}

export default function ProfileAuthSection({
  onAuthChanged,
}: ProfileAuthSectionProps) {
  const [user, setUser] = useState<AuthUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">(
    "login"
  );

  // Auth form fields
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [verifyCode, setVerifyCode] = useState("");
  const [chartoviaIdInput, setChartoviaIdInput] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetCodePreview, setResetCodePreview] = useState<string | null>(null);

  // Logged-in settings & password change
  const [editName, setEditName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showChangePw, setShowChangePw] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me");
      const data = (await res.json()) as { user: AuthUserProfile | null };
      setUser(data.user);
      if (data.user) {
        setEditName(data.user.fullName);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Login failed");
      setPassword("");
      await loadProfile();
      await onAuthChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password, confirmPassword }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setPassword("");
      setConfirmPassword("");
      setInfoMsg(data.message || "Account created. Please verify your email.");
      await loadProfile();
      await onAuthChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, code: verifyCode }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setVerifyCode("");
      setInfoMsg(data.message || "Email verified!");
      await loadProfile();
      await onAuthChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLinkChartovia(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/link-chartovia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chartoviaUserId: chartoviaIdInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || "Failed to link Chartovia");
      setChartoviaIdInput("");
      setInfoMsg(data.message || "Chartovia account linked!");
      await loadProfile();
      await onAuthChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Link failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        error?: string;
        message?: string;
        resetCodePreview?: string;
      };
      if (!res.ok) throw new Error(data.error || "Request failed");
      setResetCodePreview(data.resetCodePreview ?? null);
      setInfoMsg(data.message || "Reset code generated.");
      setMode("reset");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          code: resetCode,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || "Reset failed");
      setResetCode("");
      setNewPassword("");
      setConfirmNewPassword("");
      setResetCodePreview(null);
      setInfoMsg(data.message || "Password reset. Please log in.");
      setMode("login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateName(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: editName }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      setInfoMsg("Profile name updated.");
      await loadProfile();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) throw new Error(data.error || "Password change failed");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      setShowChangePw(false);
      setInfoMsg(data.message || "Password changed.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Change failed");
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setInfoMsg("Logged out.");
    await onAuthChanged();
  }

  if (IS_STATIC_MODE) {
    return (
      <div className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-4 text-xs text-[#c4c7c5]">
        <p className="font-semibold text-white">
          Account &amp; Chartovia Sync Require the Live Server
        </p>
        <p className="text-[#9aa0a6]">
          You are viewing the static GitHub Pages preview, which has no
          backend database. Open the live full-stack app to register, log in,
          and receive Chartovia withdrawals:
        </p>
        <a
          href="https://pulsesms-chartovia.netlify.app/"
          className="inline-flex w-full items-center justify-center rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] hover:bg-[#1b6ef3]"
        >
          Open Live App (pulsesms-chartovia.netlify.app)
        </a>
      </div>
    );
  }

  if (loading) {
    return (
      <p className="py-8 text-center text-sm text-[#9aa0a6]">
        Loading profile...
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {errorMsg && (
        <div className="rounded-xl border border-rose-800/60 bg-rose-950/60 px-3 py-2 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}
      {infoMsg && (
        <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/50 px-3 py-2 text-xs text-emerald-200">
          {infoMsg}
        </div>
      )}

      {!user ? (
        <div className="space-y-3">
          {/* Auth Mode Switcher */}
          <div className="flex rounded-xl bg-[#121316] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-medium cursor-pointer ${
                mode === "login"
                  ? "bg-[#2a2c32] text-white"
                  : "text-[#9aa0a6] hover:text-white"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setErrorMsg(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-medium cursor-pointer ${
                mode === "register"
                  ? "bg-[#2a2c32] text-white"
                  : "text-[#9aa0a6] hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          {mode === "login" && (
            <form
              onSubmit={handleLogin}
              className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-4"
            >
              <div>
                <label className="block text-xs text-[#9aa0a6]">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9aa0a6]">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Signing in..." : "Login"}
              </button>
              <button
                type="button"
                onClick={() => setMode("forgot")}
                className="w-full text-center text-xs text-[#a8c7fa] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </form>
          )}

          {mode === "register" && (
            <form
              onSubmit={handleRegister}
              className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-4"
            >
              <div>
                <label className="block text-xs text-[#9aa0a6]">Full name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Evans Mutwiri"
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9aa0a6]">
                  Email address (must match Chartovia)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9aa0a6]">
                  Password (8+ chars, upper, lower, number)
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9aa0a6]">
                  Confirm password
                </label>
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? "Creating..." : "Create Account"}
              </button>
            </form>
          )}

          {mode === "forgot" && (
            <form
              onSubmit={handleForgotPassword}
              className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-4"
            >
              <p className="text-xs text-[#9aa0a6]">
                Enter your registered email to receive a password reset code.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] cursor-pointer"
              >
                Send Reset Code
              </button>
            </form>
          )}

          {mode === "reset" && (
            <form
              onSubmit={handleResetPassword}
              className="space-y-3 rounded-2xl border border-[#2a2c32] bg-[#121316] p-4"
            >
              {resetCodePreview && (
                <div className="rounded-lg bg-[#2a2c32] px-3 py-1.5 text-xs text-[#a8c7fa]">
                  Reset code: <strong className="font-mono">{resetCodePreview}</strong>
                </div>
              )}
              <input
                type="text"
                required
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value)}
                placeholder="6-digit reset code"
                className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
              />
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password"
                className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
              />
              <input
                type="password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-[#0b57d0] py-2.5 text-sm font-medium text-[#d3e3fd] cursor-pointer"
              >
                Reset Password
              </button>
            </form>
          )}
        </div>
      ) : (
        /* Logged-in Profile View */
        <div className="space-y-3">
          <div className="rounded-2xl border border-[#2a2c32] bg-[#121316] p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-base font-semibold text-white">
                  {user.fullName}
                </h4>
                <p className="text-xs text-[#9aa0a6]">{user.email}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                  user.emailVerified
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {user.emailVerified ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Verified
                  </>
                ) : (
                  <>
                    <ShieldAlert className="h-3 w-3" /> Unverified
                  </>
                )}
              </span>
            </div>

            {/* Chartovia Link Indicator */}
            <div className="flex items-center justify-between rounded-xl bg-[#18191d] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-[#c4c7c5]">
                <Link2 className="h-3.5 w-3.5 text-[#a8c7fa]" />
                Chartovia Account
              </span>
              <span
                className={`font-semibold ${
                  user.chartoviaLinked ? "text-emerald-300" : "text-amber-300"
                }`}
              >
                {user.chartoviaLinked ? "Linked" : "Not linked"}
              </span>
            </div>

            {user.emailVerified && !user.chartoviaLinked && (
              <form
                onSubmit={handleLinkChartovia}
                className="flex gap-2 pt-1"
              >
                <input
                  type="text"
                  value={chartoviaIdInput}
                  onChange={(e) => setChartoviaIdInput(e.target.value)}
                  placeholder="Chartovia User ID (optional)"
                  className="min-w-0 flex-1 rounded-xl bg-[#28292e] px-3 py-1.5 text-base text-white placeholder:text-[#747775] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="shrink-0 rounded-xl bg-[#0b57d0] px-3 py-1.5 text-xs font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] cursor-pointer"
                >
                  Link Chartovia
                </button>
              </form>
            )}

            {/* User Balance & Tx Count */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-xl bg-[#18191d] p-2.5">
                <span className="text-[10px] uppercase text-[#9aa0a6]">
                  Confirmed Payouts
                </span>
                <div className="text-base font-bold text-white">
                  {user.confirmedTransactionCount}
                </div>
              </div>
              <div className="rounded-xl bg-[#18191d] p-2.5">
                <span className="text-[10px] uppercase text-[#9aa0a6]">
                  Your Balance
                </span>
                <div className="text-base font-bold text-emerald-300">
                  Ksh{user.accumulatedBalance.toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          {/* Email Verification Box if Unverified */}
          {!user.emailVerified && (
            <form
              onSubmit={handleVerifyEmail}
              className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-950/20 p-3.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-amber-200">
                <MailCheck className="h-4 w-4" />
                Verify your email to receive Chartovia payouts
              </div>
              {user.verificationCodePreview && (
                <p className="text-[11px] text-amber-300">
                  Verification code:{" "}
                  <strong className="font-mono">
                    {user.verificationCodePreview}
                  </strong>
                </p>
              )}
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                  placeholder="6-digit code"
                  className="min-w-0 flex-1 rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-black cursor-pointer"
                >
                  Verify
                </button>
              </div>
            </form>
          )}

          {/* Account Settings */}
          <form
            onSubmit={handleUpdateName}
            className="space-y-2 rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-[#a8c7fa]">
              <UserCheck className="h-3.5 w-3.5" />
              Account Settings
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-w-0 flex-1 rounded-xl bg-[#28292e] px-3 py-1.5 text-base text-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#2a2c32] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#34373e] cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>

          {/* Notification Settings */}
          <NotificationSettingsCard />

          {/* Change Password & Logout */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowChangePw((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#2a2c32] bg-[#121316] py-2 text-xs font-medium text-[#e3e3e3] hover:bg-[#18191d] cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#a8c7fa]" />
              {showChangePw ? "Hide Change Password" : "Change Password"}
            </button>

            {showChangePw && (
              <form
                onSubmit={handleChangePassword}
                className="space-y-2 rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5"
              >
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New strong password"
                  className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
                <input
                  type="password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full rounded-xl bg-[#28292e] px-3 py-2 text-base text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-[#0b57d0] py-2 text-xs font-medium text-white cursor-pointer"
                >
                  Update Password
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-rose-600/20 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-600/30 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
