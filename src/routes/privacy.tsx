import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPolicyComponent,
});

function PrivacyPolicyComponent() {
  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8 rounded-xl border bg-card p-6 sm:p-10 shadow-sm">
        <div className="border-b pb-6">
          <Link to="/" className="text-sm font-semibold text-primary hover:underline">
            &larr; Back to Orbit Chatbot
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Privacy Policy</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: August 13, 2026</p>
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
              You have the right to request access to, correction of, or deletion of your personal data at any time. To request data deletion or disconnect third-party integrations, you may contact our support team at <strong>support@allahcan.cyou</strong> or use the settings panel inside your Orbit Chatbot workspace.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">6. Contact Us</h2>
            <p>
              If you have any questions or concerns regarding this Privacy Policy, please contact us at:
              <br />
              <strong>Email:</strong> support@allahcan.cyou
              <br />
              <strong>Website:</strong> https://orbit.allahcan.cyou
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
