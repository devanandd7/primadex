"use client";

import { useState } from "react";
import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";
import { Trash2, CheckCircle2, AlertTriangle } from "lucide-react";

export default function InkMotionAccountDeletionPage() {
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    referenceId: string;
    message: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter the valid email address linked to your InkMotion account.");
      return;
    }
    if (!confirmed) {
      setError("Please confirm that you understand account deletion is permanent.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/inkmotion/account-deletion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), reason: reason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not submit request. Please email primadex.online@gmail.com.");
      } else {
        setResult({
          referenceId: data.referenceId || "REQ-SUBMITTED",
          message:
            data.message ||
            "Your account deletion request has been logged and will be completed within 48 hours.",
        });
      }
    } catch {
      setError("Network error while submitting. Please email primadex.online@gmail.com.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-brand-accent/30">
      <Navbar />

      <main className="pt-32 pb-20 px-6 max-w-3xl mx-auto">
        <header className="mb-10 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-red-500/30 bg-red-500/10 text-red-300 text-sm font-medium mb-6">
            <Trash2 size={14} />
            InkMotion Account &amp; Data Deletion
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
            Delete Your InkMotion Account
          </h1>
          <p className="text-white/60 text-base">
            Request permanent deletion of your InkMotion (<span className="font-mono">com.primadex.drawingandstory</span>)
            account, email profile, saved quota wallet, and usage logs.
          </p>
          <p className="text-white/50 text-sm mt-3">
            Tip: You can also delete your account instantly inside the InkMotion app — open your Profile
            (top-right avatar) → <strong>Delete Account</strong>.
          </p>
        </header>

        <div className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10 space-y-6">
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100 flex gap-3 items-start">
            <AlertTriangle className="text-amber-300 shrink-0 mt-0.5" size={18} />
            <div>
              <strong>What gets deleted:</strong> Your Supabase authentication account, user profile,
              remaining Pro Video seconds quota, and AI usage history are permanently removed within{" "}
              <strong>48 hours</strong>. Payment invoices required by tax/Play Store compliance laws
              may be retained in anonymized form. Local videos exported to your phone remain on
              your device unless you delete them manually.
            </div>
          </div>

          {result ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 space-y-3">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-lg">
                <CheckCircle2 size={20} />
                Deletion Request Received
              </div>
              <p className="text-white/80 text-sm">{result.message}</p>
              <p className="text-xs text-white/50 font-mono">
                Reference ID: {result.referenceId}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">
                  Registered Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@gmail.com"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:border-brand-accent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-white/80 mb-2">
                  Reason (Optional)
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional feedback..."
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:border-brand-accent"
                />
              </div>

              <label className="flex items-start gap-3 cursor-pointer text-sm text-white/75">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 accent-red-500"
                />
                <span>
                  I confirm that I want to permanently delete my InkMotion account and forfeit any
                  unused video seconds quota. This action cannot be undone.
                </span>
              </label>

              {error && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 px-6 py-3.5 text-sm font-bold text-white transition"
              >
                {submitting ? "Submitting Request..." : "Submit Permanent Deletion Request"}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-white/10 flex flex-wrap justify-between gap-3 text-xs text-white/50">
            <span>
              Direct support:{" "}
              <a
                href="mailto:primadex.online@gmail.com"
                className="text-brand-accent underline"
              >
                primadex.online@gmail.com
              </a>
            </span>
            <div className="flex gap-4">
              <Link href="/inkmotion/privacy-policy" className="hover:text-white">
                Privacy Policy
              </Link>
              <Link href="/inkmotion/terms" className="hover:text-white">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
