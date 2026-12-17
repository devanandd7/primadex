import Link from "next/link";
import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";
import { Shield, Lock, Eye, Database, Trash2, Smartphone } from "lucide-react";

export const metadata = {
  title: "InkMotion Privacy Policy | Primadex",
  description:
    "Official Privacy Policy for InkMotion Android App (com.primadex.drawingandstory) by Primadex.",
};

export default function InkMotionPrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#050505] text-white selection:bg-brand-accent/30">
      <Navbar />

      <main className="pt-32 pb-20 px-6 max-w-4xl mx-auto">
        <header className="mb-14 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-brand-accent/30 bg-brand-accent/10 text-brand-accent text-sm font-medium mb-6">
            <Shield size={14} />
            InkMotion App Privacy Policy
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            InkMotion Privacy Policy
          </h1>
          <p className="text-white/50 text-base">
            Package: <span className="text-white/80 font-mono">com.primadex.drawingandstory</span>{" "}
            • Effective Date: December 17, 2026
          </p>
        </header>

        <div className="space-y-8 text-white/75 leading-relaxed">
          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Eye className="text-brand-accent shrink-0" />
              1. Who We Are
            </h2>
            <p>
              <strong>InkMotion</strong> is developed and operated by <strong>Primadex</strong>{" "}
              (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;us&rdquo;). This Privacy Policy
              explains what information the InkMotion Android mobile application collects, how we
              use and safeguard it, and how you can access or delete your data.
            </p>
            <p className="mt-3 text-sm text-white/60">
              Developer Contact:{" "}
              <a
                href="mailto:primadex.online@gmail.com"
                className="text-brand-accent underline"
              >
                primadex.online@gmail.com
              </a>{" "}
              • Website:{" "}
              <Link href="/" className="text-brand-accent underline">
                https://www.primadex.online
              </Link>
            </p>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Database className="text-brand-accent shrink-0" />
              2. Information We Collect
            </h2>
            <ul className="list-disc pl-6 space-y-3">
              <li>
                <strong>Account &amp; Authentication Information (Supabase Auth):</strong> When you
                create an account or sign in via Google Sign-In or Email/Password, we receive your
                email address, display name, profile avatar URL (when provided by Google), and a
                unique user identifier.
              </li>
              <li>
                <strong>AI Prompts &amp; Generated Scripts:</strong> Prompts you submit using the
                optional <em>Cloud DeepSeek</em> mode are securely forwarded through our Cloudflare
                Worker proxy (<span className="font-mono text-white/80">inkmotion-api</span>) to
                generate educational whiteboard scripts and scene plans. Prompts processed using the
                offline <em>Gemma 4 E2B</em> model run locally on your device without being uploaded
                for AI generation.
              </li>
              <li>
                <strong>Purchase &amp; Quota Records (Google Play &amp; RevenueCat):</strong> When you
                buy a Pro Video Pack via Google Play Billing, Google Play handles your card or UPI
                payment details. We receive only the product ID, Play transaction/order identifier,
                subscription status, and allocated video quota balance (stored in seconds).
              </li>
              <li>
                <strong>Device Files &amp; Media Storage:</strong> If you choose to import local AI
                model files or script documents, we read only the specific files you select via
                Android&apos;s document picker. Exported whiteboard MP4 videos are saved locally to{" "}
                <span className="font-mono text-white/80">Movies/InkMotion</span>. If you grant
                optional media permissions (<span className="font-mono text-white/80">READ_MEDIA_VIDEO</span>{" "}
                / <span className="font-mono text-white/80">READ_MEDIA_IMAGES</span>), they are used
                solely to manage and share your exported media creations on your device.
              </li>
              <li>
                <strong>App Diagnostics &amp; Monthly Telemetry (MongoDB Atlas):</strong> To fix
                crashes and monitor reliability, the app records pseudonymous technical diagnostics
                (device model, Android OS version, app version, crash stack traces, export timing,
                and feature usage counts) synced periodically to encrypted MongoDB Atlas clusters.
              </li>
              <li>
                <strong>Approximate Region (Optional):</strong> Only if device location permission is
                granted, coarse network region/timezone metadata may be recorded alongside crash
                diagnostics. InkMotion never tracks continuous GPS background location.
              </li>
            </ul>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Smartphone className="text-brand-accent shrink-0" />
              3. Third-Party Service Providers
            </h2>
            <p className="mb-3">
              We rely on trusted infrastructure providers under strict data protection obligations.
              We do <strong>not</strong> sell your personal data to advertisers or third parties, and
              no third-party advertising SDK is active in this release.
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>
                <strong>Supabase:</strong> User authentication, account profile, quota wallet, and AI
                usage ledger.
              </li>
              <li>
                <strong>Cloudflare Workers:</strong> Encrypted HTTPS API routing and token quota
                verification.
              </li>
              <li>
                <strong>DeepSeek API:</strong> Cloud AI generation when you explicitly choose Cloud
                DeepSeek mode.
              </li>
              <li>
                <strong>Google Play Billing &amp; RevenueCat:</strong> Payment processing, license
                verification, and entitlement syncing.
              </li>
              <li>
                <strong>MongoDB Atlas:</strong> Monthly crash logs and app performance diagnostics.
              </li>
            </ul>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Lock className="text-brand-accent shrink-0" />
              4. Data Security, Encryption &amp; Children&apos;s Privacy
            </h2>
            <p>
              All network traffic between the InkMotion app, Cloudflare Workers, Supabase,
              RevenueCat, and MongoDB Atlas is encrypted in transit using HTTPS/TLS.
            </p>
            <p className="mt-3">
              <strong>Age Requirement (13+):</strong> InkMotion is intended for users aged 13 years
              and older. We do not knowingly collect personal information from children under 13. If
              you believe a child under 13 has created an account, contact{" "}
              <a
                href="mailto:primadex.online@gmail.com"
                className="text-brand-accent underline"
              >
                primadex.online@gmail.com
              </a>{" "}
              for immediate removal.
            </p>
          </section>

          <section className="bg-white/5 border border-white/10 rounded-[28px] p-7 md:p-10">
            <h2 className="text-2xl font-bold text-white mb-4 flex items-center gap-3">
              <Trash2 className="text-brand-accent shrink-0" />
              5. Data Retention &amp; Account Deletion
            </h2>
            <p>
              We retain your account profile and purchase ledger only for as long as your account is
              active or required to fulfill tax/payment audit obligations. You can request permanent
              deletion of your InkMotion account and associated data at any time using our online
              Account Deletion portal or by emailing{" "}
              <a
                href="mailto:primadex.online@gmail.com"
                className="text-brand-accent underline"
              >
                primadex.online@gmail.com
              </a>
              .
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/inkmotion/account-deletion"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-accent text-black font-semibold text-sm hover:opacity-90 transition"
              >
                Request Account Deletion →
              </Link>
              <Link
                href="/inkmotion/terms"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/5 text-white font-medium text-sm hover:bg-white/10 transition"
              >
                Read Terms &amp; Conditions
              </Link>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
