import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  component: TermsOfServiceComponent,
});

function TermsOfServiceComponent() {
  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8 rounded-xl border bg-card p-6 sm:p-10 shadow-sm">
        <div className="border-b pb-6">
          <Link to="/" className="text-sm font-semibold text-primary hover:underline">
            &larr; Back to Orbit Chatbot
          </Link>
          <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">Terms of Service</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: August 13, 2026</p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">1. Agreement to Terms</h2>
            <p>
              By accessing or using <strong>Orbit Chatbot</strong> ("Platform", "we", "us"), accessible at https://orbit.allahcan.cyou, you agree to be bound by these Terms of Service. If you disagree with any part of the terms, you may not access the Platform.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">2. Description of Service</h2>
            <p>
              Orbit Chatbot provides an AI-powered business operating system, multi-channel messaging inbox, CRM, and automation suite that integrates with third-party platforms including Meta (Facebook Messenger, Instagram, WhatsApp) and TikTok.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">3. User Accounts & Security</h2>
            <p>
              You are responsible for maintaining the confidentiality of your account credentials and for all activities conducted under your account. You agree to notify us immediately of any unauthorized access or security breach.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">4. Acceptable Use Policy</h2>
            <p>You agree not to use the Platform for:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>Sending unsolicited commercial communications (spam) in violation of applicable laws.</li>
              <li>Impersonating any person or entity or misrepresenting affiliation with Meta, TikTok, or third parties.</li>
              <li>Attempting to compromise the security, integrity, or functionality of our services or infrastructure.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">5. Third-Party Services and APIs</h2>
            <p>
              Orbit Chatbot interacts with third-party APIs (such as Meta Graph API and TikTok Open Platform). Your use of those features is subject to the terms and privacy policies of the respective third-party platforms.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">6. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, Orbit Chatbot shall not be liable for any indirect, incidental, special, consequential, or punitive damages resulting from your access to or use of our services.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">7. Contact Information</h2>
            <p>
              If you have any questions about these Terms of Service, please contact us:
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
