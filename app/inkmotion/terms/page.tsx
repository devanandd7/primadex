import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";
import { Scale, CreditCard, Sparkles, ShieldAlert, FileCheck2 } from "lucide-react";

export const metadata = {
  title: "InkMotion Terms & Conditions | Primadex",
  description:
    "Official Terms & Conditions for InkMotion Android App (com.primadex.drawingandstory) by Primadex.",
};

export default function InkMotionTermsPage() {
  return (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-brand-accent/30">
      <Navbar />

      <main className="pt-32 pb-20 px-6 max-w-4xl mx-auto">
        <header className="mb-14 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-brand-accent/30 bg-brand-accent/10 text-brand-accent text-sm font-medium mb-6">
            <Scale size={14} />
            InkMotion Legal Agreement
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            InkMotion Terms &amp; Conditions
          </h1>
          <p className="text-white/50 text-base">
            Package: <span className="text-white/80 font-mono">com.primadex.drawingandstory</span>{" "}
            • Effective Date: December 17, 2026
          </p>
        </header>

        <div className="space-y-8 text-white/75 leading-relaxed">
          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <FileCheck2 className="text-brand-accent shrink-0" />
              1. Acceptance &amp; Eligibility
            </h2>
            <p>
              By installing, opening, or using <strong>InkMotion</strong> (developed by{" "}
              <strong>Primadex</strong>), you agree to be bound by these Terms &amp; Conditions and
              our{" "}
              <Link href="/inkmotion/privacy-policy" className="text-brand-accent underline">
                InkMotion Privacy Policy
              </Link>
              . You must be at least <strong>13 years of age</strong> to use this application. If you
              are under 18, you confirm you have permission from a parent or legal guardian.
            </p>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Sparkles className="text-brand-accent shrink-0" />
              2. AI Generation Modes (Free Offline vs. Cloud Pro)
            </h2>
            <ul className="list-disc pl-6 space-y-3">
              <li>
                <strong>Offline Gemma 4 E2B (Free):</strong> Runs locally on compatible Android
                devices without consuming paid cloud video seconds. Performance depends on your
                device hardware.
              </li>
              <li>
                <strong>Cloud DeepSeek AI (Pro Quota Required):</strong> Generates long-form
                educational scripts and whiteboard animations via cloud servers. Use of Cloud
                DeepSeek requires a valid active quota balance purchased in the app.
              </li>
              <li>
                <strong>AI Output Accuracy:</strong> AI-generated explanations, diagrams, equations,
                and animations may occasionally contain inaccuracies. Always review generated videos
                before publishing or teaching.
              </li>
            </ul>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <CreditCard className="text-brand-accent shrink-0" />
              3. Pro Video Packs, Quota Rules &amp; Refunds
            </h2>
            <ul className="list-disc pl-6 space-y-3">
              <li>
                <strong>Video Quota Packs:</strong> Pro packs grant video generation duration in
                seconds (for example: 15 Minutes = 900s, 35 Minutes = 2,100s, 1 Hour = 3,600s).
              </li>
              <li>
                <strong>Minimum 60-Second Charge:</strong> Each Cloud DeepSeek video generation
                (including regenerations) deducts a minimum of <strong>60 seconds</strong> from
                your quota to cover AI orchestration and token costs. Failed cloud requests where no
                content is produced are automatically refunded to your quota balance.
              </li>
              <li>
                <strong>Google Play Billing &amp; Refunds:</strong> All purchases are processed
                exclusively through Google Play Store Billing (UPI, cards, or Play balance). Pricing
                may change with advance notice in the app. Refund requests are governed by Google
                Play&apos;s refund policy, or you may contact{" "}
                <a
                  href="mailto:primadex.online@gmail.com"
                  className="text-brand-accent underline"
                >
                  primadex.online@gmail.com
                </a>{" "}
                with your Google Play Order ID (<span className="font-mono">GPA....</span>).
              </li>
            </ul>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <ShieldAlert className="text-brand-accent shrink-0" />
              4. Acceptable Use, Content Ownership &amp; Termination
            </h2>
            <ul className="list-disc pl-6 space-y-3">
              <li>
                You retain rights to export and share the whiteboard videos you generate with
                InkMotion for personal, educational, or commercial content creation.
              </li>
              <li>
                You agree not to use InkMotion to generate illegal, hateful, sexually explicit,
                copyright-infringing, or deceptive content, and not to abuse, reverse-engineer, or
                bypass quota/billing protections.
              </li>
              <li>
                Primadex reserves the right to suspend accounts involved in payment fraud, chargeback
                abuse, or automated API scraping.
              </li>
            </ul>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4">5. Limitation of Liability &amp; Contact</h2>
            <p>
              InkMotion is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
              To the maximum extent permitted by applicable law in India, Primadex shall not be
              liable for indirect, incidental, or consequential damages resulting from device storage
              issues, third-party API downtime, or reliance on AI outputs.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/inkmotion/privacy-policy"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white font-medium text-sm hover:bg-white/10 transition"
              >
                Privacy Policy
              </Link>
              <Link
                href="/inkmotion/account-deletion"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-red-500/30 bg-red-500/10 text-red-200 font-medium text-sm hover:bg-red-500/20 transition"
              >
                Account Deletion Request
              </Link>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
