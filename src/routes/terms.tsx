import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { OrbitLogo } from "@/components/orbit/logo";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms & Conditions — Orbit Chatbot" },
      {
        name: "description",
        content: "Terms of Service and Conditions for using the Orbit Chatbot platform.",
      },
    ],
  }),
  component: TermsOfServiceComponent,
});

function TermsOfServiceComponent() {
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
            <ShieldCheck className="h-3.5 w-3.5" /> Legal Document
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Terms & Conditions</h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: November 25, 2026</p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">1. Agreement to These Terms</h2>
            <p>
              These Terms and Conditions ("Terms") govern your access to and use of{" "}
              <strong>Orbit Chatbot</strong> ("Platform", "Service", "we", "us", "our"), available at{" "}
              <a href="https://orbitchatbot.com" className="text-primary hover:underline">
                https://orbitchatbot.com
              </a>
              . By creating an account or using the Service, you agree to these Terms. If you do not
              agree, do not use the Service.
            </p>
            <p>
              If you are accepting these Terms on behalf of a company or organisation, you confirm
              that you have the authority to bind that organisation, and "you" refers to that
              organisation.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">2. The Service</h2>
            <p>
              Orbit Chatbot is a business communication platform. It provides a shared inbox that
              connects WhatsApp Business, Facebook Messenger, Instagram, TikTok and YouTube, a
              customer database (CRM), AI assistants that can draft or send replies, automation
              workflows, a knowledge base, team collaboration tools and analytics.
            </p>
            <p>
              We may add, change or remove features over time. If a change materially reduces the
              functionality of a paid plan, we will give you reasonable notice.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">3. Eligibility and Accounts</h2>
            <p>
              You must be at least 18 years old and legally able to enter into a contract. The
              Service is intended for business use, not personal use.
            </p>
            <p>
              You are responsible for keeping your login credentials confidential, for all activity
              that happens under your account, and for the actions of every team member you invite.
              Tell us immediately at support@orbitchatbot.com if you suspect unauthorised access. You
              must provide accurate registration information and keep it up to date.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              4. Connecting Third-Party Channels
            </h2>
            <p>
              To use the inbox and comment automation features you must connect your own business
              accounts on Meta (Facebook Messenger, Instagram, WhatsApp Business), TikTok, and/or
              YouTube (Google). When you connect a channel:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                You confirm that you own or are authorised to manage that business account or
                YouTube channel.
              </li>
              <li>
                You grant Orbit Chatbot permission to send and receive messages or manage comments on
                your behalf through the official APIs, using only the permissions listed in our
                Privacy Policy.
              </li>
              <li>
                You remain bound by the terms and policies of those platforms, including the{" "}
                <strong>Meta Platform Terms</strong>, the{" "}
                <strong>WhatsApp Business Messaging Policy</strong>, the{" "}
                <strong>Instagram Platform Policy</strong>, the{" "}
                <strong>TikTok Developer Terms</strong>, and the{" "}
                <a
                  href="https://www.youtube.com/t/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary hover:underline"
                >
                  YouTube Terms of Service
                </a>{" "}
                (and{" "}
                <a
                  href="https://policies.google.com/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary hover:underline"
                >
                  Google Privacy Policy
                </a>
                ). By using Orbit Chatbot&apos;s YouTube integration, you expressly agree to be
                bound by the YouTube Terms of Service. Where those platform rules conflict with these
                Terms in relation to platform data, the rules of the platform take precedence.
              </li>
              <li>
                You may disconnect any channel at any time from Settings &rarr; Integrations, or
                revoke our access from the settings of the platform itself (including{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  Google Security Settings
                </a>{" "}
                for YouTube/Google accounts). Doing so stops message delivery and comment syncing for
                that channel.
              </li>
            </ul>
            <p>
              We are not responsible if a third-party platform changes its API, suspends your
              business account, or restricts your messaging capability.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              5. Your Responsibilities and Acceptable Use
            </h2>
            <p>
              You are responsible for the content of every message sent from your connected channels,
              whether written by a person or generated by an AI assistant, and for having a lawful
              basis and any required consent to message your customers.
            </p>
            <p>You must not use the Service to:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Send unsolicited bulk or spam messages, or message people who have opted out.
              </li>
              <li>
                Send content that is unlawful, deceptive, fraudulent, defamatory, obscene, harassing,
                or that infringes intellectual property or privacy rights.
              </li>
              <li>
                Impersonate any person or business, or misrepresent an affiliation with Orbit
                Chatbot, Meta, TikTok, Google/YouTube or any other party.
              </li>
              <li>
                Sell or promote goods or services prohibited by the commerce policies of the
                connected platform.
              </li>
              <li>
                Collect or process sensitive personal data (such as financial account credentials,
                health records or national ID numbers) through the Service without an appropriate
                legal basis and safeguards.
              </li>
              <li>
                Reverse engineer, scrape, overload, probe or interfere with the Service or its
                infrastructure, or bypass usage limits.
              </li>
              <li>
                Resell, sublicense or provide the Service to a third party except as expressly
                permitted by your plan.
              </li>
            </ul>
            <p>
              We may suspend or terminate an account that breaches this section, and we may do so
              without notice where a breach threatens the security of the Service, exposes us to
              legal liability, or risks our standing with a platform provider.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">6. Plans, Fees and Payment</h2>
            <p>
              Paid plans are billed in advance for the subscription period shown at checkout.
              Payments are processed by our payment partner; by subscribing you authorise recurring
              charges for the plan you have selected until it is cancelled.
            </p>
            <p>
              Prices are stated inclusive or exclusive of taxes as indicated at checkout; you are
              responsible for any applicable taxes, VAT or bank charges. We may change our prices
              with at least 30 days notice, effective from your next renewal.
            </p>
            <p>
              Usage of certain features may be metered (for example the number of conversations,
              contacts, AI messages or connected channels). Exceeding a plan limit may require an
              upgrade or may pause the affected feature.
            </p>
            <p>
              If a payment fails, we may retry it and may suspend access until the balance is paid.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">7. Cancellation and Refunds</h2>
            <p>
              You may cancel your subscription at any time by emailing support@orbitchatbot.com from
              the address registered on your account. Cancellation takes effect at the end of the
              current billing period, and you keep access until then. Fees already paid are
              non-refundable except where required by law or where we expressly agree otherwise in
              writing.
            </p>
            <p>
              We may terminate or suspend your account for a material breach of these Terms. If we
              terminate your account without cause, we will refund the unused portion of any prepaid
              fee.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">8. Your Data</h2>
            <p>
              You own the data that you and your customers put into the Service — messages, contacts,
              notes, knowledge base content and settings. You grant us a limited licence to host,
              process, transmit and display that data solely to operate the Service for you.
            </p>
            <p>
              We handle personal data as described in our{" "}
              <Link to="/privacy" className="text-primary hover:underline">
                Privacy Policy
              </Link>
              , which forms part of these Terms. You are the data controller for the data of your
              customers and are responsible for having any notices and consents that the law
              requires. Where we process that data on your behalf, we act on your instructions.
            </p>
            <p>
              While your account is active you may email us to request a copy of the data held in
              your workspace. After termination you may make that request within 30 days; after that
              period, data is deleted as described in the Privacy Policy.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              9. AI Features — What You Should Expect
            </h2>
            <p>
              The Service can generate replies, summaries and suggestions using artificial
              intelligence. AI output is probabilistic: it may be inaccurate, incomplete or
              unsuitable, and it is not professional, legal, medical or financial advice.
            </p>
            <p>
              You control whether an AI assistant is switched on for a channel, what instructions it
              follows, and which keywords hand a conversation over to a human. When an assistant is
              switched on it replies on its own, so you are solely responsible for the messages that
              go out from your channels. We recommend reviewing AI configuration and monitoring
              conversations regularly. You must not present AI-generated output as human-authored
              where the rules of a platform or applicable law require disclosure.
            </p>
            <p>
              Some models run on our own servers, and some are provided by third parties. Model
              availability may change; we may substitute a comparable model if a provider retires
              one.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">10. Intellectual Property</h2>
            <p>
              The Service, including its software, design, trademarks and documentation, is owned by
              Orbit Chatbot and its licensors and is protected by intellectual property law. We grant
              you a limited, non-exclusive, non-transferable, revocable right to use the Service
              during your subscription, for your internal business purposes only.
            </p>
            <p>
              You may not copy, modify, distribute, sell or create derivative works from any part of
              the Service. Any feedback you give us may be used freely to improve the Service without
              obligation to you.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">11. Availability and Support</h2>
            <p>
              We aim to keep the Service available continuously, but we do not guarantee
              uninterrupted operation. Access may be affected by planned maintenance, by faults, or
              by outages at our hosting provider or at a third-party messaging platform. Where
              practicable we give advance notice of planned maintenance.
            </p>
            <p>
              Support is provided by email at support@orbitchatbot.com during business hours.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">12. Disclaimer of Warranties</h2>
            <p>
              To the maximum extent permitted by law, the Service is provided "as is" and "as
              available", without warranties of any kind, express or implied, including
              merchantability, fitness for a particular purpose, non-infringement, and any warranty
              that the Service will be error-free, secure, or that AI output will be accurate.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">13. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, Orbit Chatbot will not be liable for any
              indirect, incidental, special, consequential or punitive damages, or for loss of
              profits, revenue, goodwill, business opportunity or data, arising out of or relating to
              the Service.
            </p>
            <p>
              Our total aggregate liability for all claims arising in any twelve-month period will
              not exceed the amount you actually paid us for the Service during that period.
            </p>
            <p>Nothing in these Terms excludes liability that cannot be excluded by law.</p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">14. Indemnity</h2>
            <p>
              You agree to indemnify and hold harmless Orbit Chatbot, its officers and employees from
              any claim, demand, loss or expense (including reasonable legal fees) arising from your
              content, your messages, your use of the Service, your breach of these Terms, or your
              violation of the policies of a third-party platform or of applicable law.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">15. Governing Law and Disputes</h2>
            <p>
              These Terms are governed by the laws of the People's Republic of Bangladesh, without
              regard to conflict-of-law rules. The courts of Dhaka, Bangladesh have exclusive
              jurisdiction over any dispute, except that either party may seek injunctive relief in
              any competent court to protect its intellectual property or confidential information.
            </p>
            <p>
              Before starting formal proceedings, please contact us so we can try to resolve the
              matter directly.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">16. Changes to These Terms</h2>
            <p>
              We may update these Terms as the Service changes. The "Last updated" date shows the
              current version. For material changes we will give notice by email or in the
              application before they take effect. Continuing to use the Service after a change takes
              effect means you accept the revised Terms.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">17. General</h2>
            <p>
              If any provision of these Terms is held unenforceable, the rest remains in force. Our
              failure to enforce a provision is not a waiver of it. You may not assign these Terms
              without our written consent; we may assign them in connection with a merger,
              acquisition or sale of assets. These Terms, together with the Privacy Policy, are the
              entire agreement between you and Orbit Chatbot regarding the Service.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">18. Contact</h2>
            <p>
              If you have any questions about these Terms & Conditions, please contact us:
              <br />
              <strong>Email:</strong> support@orbitchatbot.com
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
