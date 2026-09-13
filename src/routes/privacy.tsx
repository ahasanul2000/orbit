import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Lock } from "lucide-react";
import { OrbitLogo } from "@/components/orbit/logo";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Orbit Chatbot" },
      {
        name: "description",
        content: "Privacy Policy and data protection guidelines for Orbit Chatbot.",
      },
    ],
  }),
  component: PrivacyPolicyComponent,
});

function PrivacyPolicyComponent() {
  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8 rounded-2xl border border-border bg-card p-6 sm:p-10 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <OrbitLogo size="md" />
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Back to Orbit Chatbot
          </Link>
        </div>

        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            <Lock className="h-3.5 w-3.5" /> Privacy & Security
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Privacy Policy</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: September 13, 2026</p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">1. Introduction</h2>
            <p>
              Welcome to <strong>Orbit Chatbot</strong> ("we", "our", or "us"). We respect your privacy and are committed to protecting your personal data. This Privacy Policy explains how we collect, use, process, and safeguard your information when you use our platform, services, and integrations (including Meta, WhatsApp, Facebook Messenger, Instagram, and TikTok).
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">2. Information We Collect</h2>
            <p>We collect information to provide and improve our services, including:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Account & Profile Data:</strong> Your name, email address, phone number, and business details when you register.</li>
              <li><strong>Third-Party Integration Data:</strong> When you connect Facebook Messenger, WhatsApp, Instagram, or TikTok, we process incoming messages, page IDs, phone number IDs, and user tokens necessary to deliver automated customer communications.</li>
              <li><strong>Usage & Technical Data:</strong> IP addresses, browser types, device information, and interaction logs.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">3. How We Use Your Information</h2>
            <p>We use collected data solely for the following purposes:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>To provide CRM, AI automation, and multi-channel messaging services.</li>
              <li>To authenticate your identity and connect third-party platforms via official APIs.</li>
              <li>To respond to customer support inquiries and maintain system security.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">4. Data Sharing and Protection</h2>
            <p>
              We do not sell, rent, or trade your personal information. We store your data securely using industry-standard encryption and access controls. Data is shared only with essential infrastructure providers (such as secure cloud servers) strictly for operating Orbit Chatbot.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">5. Data Deletion and Your Rights</h2>
            <p>
              You have the right to request access to, correction of, or deletion of your personal data at any time. To request data deletion or disconnect third-party integrations, you may contact our support team at <strong>support@orbitchatbot.com</strong> or use the settings panel inside your Orbit Chatbot workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">6. Contact Us</h2>
            <p>
              If you have any questions or concerns regarding this Privacy Policy, please contact us at:
              <br />
              <strong>Email:</strong> support@orbitchatbot.com / orbitacimotors@gmail.com
              <br />
              <strong>Website:</strong>{" "}
              <a href="https://orbitchatbot.com" className="text-primary hover:underline">
                https://orbitchatbot.com
              </a>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
