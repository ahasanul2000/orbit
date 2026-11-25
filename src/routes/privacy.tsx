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
          <p className="mt-2 text-sm text-muted-foreground">Last updated: November 25, 2026</p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">1. Who We Are</h2>
            <p>
              <strong>Orbit Chatbot</strong> ("Orbit Chatbot", "we", "our", or "us") operates the
              platform available at{" "}
              <a href="https://orbitchatbot.com" className="text-primary hover:underline">
                https://orbitchatbot.com
              </a>
              . We provide businesses with a unified customer communication workspace: a shared inbox
              across WhatsApp, Facebook Messenger, Instagram, TikTok and YouTube, a contact database
              (CRM), AI assistants, automation and analytics.
            </p>
            <p>
              This Privacy Policy explains what information we collect, why we collect it, who we
              share it with, how long we keep it, and the choices you have. It applies to business
              users who create an account with us, and to the end customers whose messages are
              processed through our platform on behalf of those businesses.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">2. Our Role</h2>
            <p>
              When a business connects its messaging channels to Orbit Chatbot, that business decides
              what messages are sent and received and for what purpose. In that relationship the
              business is the <strong>data controller</strong> and Orbit Chatbot acts as a{" "}
              <strong>data processor</strong>, handling information on the instructions of that
              business. For the account information of the business user itself, Orbit Chatbot is the
              controller.
            </p>
            <p>
              If you are an end customer who messaged a business through one of our supported
              channels and you want your data removed, please contact that business directly, or
              write to us using the details in section 15 and we will route the request to them.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">3. Information We Collect</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Account and workspace data:</strong> name, email address, password hash,
                phone number, business name, workspace settings and team member roles.
              </li>
              <li>
                <strong>Channel connection data:</strong> when you connect a channel, we store the
                access tokens, refresh tokens, page IDs, WhatsApp Business phone number IDs,
                Instagram professional account IDs, TikTok account identifiers and YouTube channel
                IDs that are required to send and receive messages or manage comments on your
                behalf.
              </li>
              <li>
                <strong>Conversation and comment data:</strong> the content of messages and YouTube
                video comments exchanged between your business and your customers or viewers,
                including attachments, timestamps, sender and recipient identifiers, and the profile
                name and profile picture that the platform makes available to you.
              </li>
              <li>
                <strong>Contact records (CRM):</strong> customer names, phone numbers, email
                addresses, tags, notes, segments and any custom fields your business chooses to
                store.
              </li>
              <li>
                <strong>AI configuration and knowledge base:</strong> the instructions you write for
                your AI assistants and any documents or text you upload as reference material.
              </li>
              <li>
                <strong>Billing data:</strong> subscription plan, invoices and payment status. Card
                numbers and mobile banking credentials are entered directly with our payment
                processor and never reach our servers. We store only what the processor reports back
                about a completed payment — the card type, the issuing bank, the amount and the
                transaction reference.
              </li>
              <li>
                <strong>Security and audit logs:</strong> a record of significant actions taken
                inside your workspace — who performed them, on what, and when — kept so that account
                activity can be traced and abuse investigated.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">4. Meta Platform Data</h2>
            <p>
              When you connect Facebook Messenger, Instagram or WhatsApp, we request only the
              permissions needed to operate the features you have enabled:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>pages_messaging</strong> — to receive messages sent to your Facebook Page and
                to reply to them from your Orbit Chatbot inbox.
              </li>
              <li>
                <strong>pages_show_list</strong> and <strong>pages_manage_metadata</strong> — to let
                you pick which Page to connect and to subscribe that Page to message webhooks.
              </li>
              <li>
                <strong>instagram_basic</strong> and <strong>instagram_manage_messages</strong> — to
                identify your connected Instagram professional account and to receive and reply to
                Instagram direct messages.
              </li>
              <li>
                <strong>whatsapp_business_management</strong> and{" "}
                <strong>whatsapp_business_messaging</strong> — to read your WhatsApp Business account
                configuration and to send and receive WhatsApp messages.
              </li>
              <li>
                <strong>business_management</strong> — to verify which business assets your account
                is permitted to connect.
              </li>
            </ul>
            <p>
              We use Meta Platform Data only to provide the messaging features you have asked for. We
              do not sell it, we do not use it for advertising or profiling, and we do not transfer
              it to data brokers. Our use of information received from Meta APIs follows the Meta
              Platform Terms and Developer Policies. When you connect TikTok, we request the basic
              profile scopes needed to identify your account and handle business messages.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              4.1 Google &amp; YouTube API Services Data
            </h2>
            <p>
              Orbit Chatbot integrates with Google OAuth and YouTube Data API v3 so you can sign in
              or connect your YouTube channels to view video comments and publish automated or manual
              replies. When you connect a YouTube channel, we request only the permissions needed for
              these features:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>youtube.readonly</strong> — to read your connected YouTube channel details,
                uploaded video list, and viewer comment threads.
              </li>
              <li>
                <strong>youtube.force-ssl</strong> — to publish your manual, canned, or AI-generated
                replies and comment likes on your connected YouTube videos on your behalf.
              </li>
              <li>
                <strong>openid, email, and profile</strong> — to authenticate your Google account and
                identify your connected channel.
              </li>
            </ul>
            <p>
              <strong>Google API Services User Data Policy (Limited Use):</strong> Orbit
              Chatbot&apos;s use and transfer to any other app of information received from Google
              APIs will adhere to the{" "}
              <a
                href="https://developers.google.com/terms/api-data-user-data-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements. We do not sell Google or YouTube user data,
              we do not use it for advertising or data brokering, and we do not use Google or
              YouTube user data to train generalized artificial intelligence or machine learning
              models. Our YouTube integration is also governed by the{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                Google Privacy Policy
              </a>
              .
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">5. How We Use Information</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                To deliver, maintain and secure the messaging inbox, CRM, automation and analytics
                features.
              </li>
              <li>To generate AI replies and suggestions when you enable an AI assistant (see section 6).</li>
              <li>To authenticate you and keep your channel connections working.</li>
              <li>To process subscriptions, issue invoices and prevent fraud.</li>
              <li>To provide customer support and respond to your requests.</li>
              <li>To detect abuse, troubleshoot faults and meet legal obligations.</li>
            </ul>
            <p>
              We do not sell or rent personal information, and we do not use the message content of
              your customers to train third-party AI models.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">6. AI Processing</h2>
            <p>
              Orbit Chatbot lets each business choose which AI model answers its conversations. The
              choice determines where message content is processed:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Orbit local AI (default):</strong> runs on our own server. Message content
                used to generate a reply stays on our infrastructure and is not sent to any external
                AI provider.
              </li>
              <li>
                <strong>Google Gemini (optional):</strong> if a business selects a Gemini model, the
                message content, the instructions of the assistant and any relevant knowledge base
                text needed to answer are transmitted to Google for processing and are handled under
                the terms of Google for that service.
              </li>
            </ul>
            <p>
              AI-generated replies can be inaccurate. Businesses are responsible for reviewing AI
              behaviour, configuring it appropriately, and for the messages sent from their channels.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              7. Service Providers We Share Data With
            </h2>
            <p>
              We share information only with providers that help us operate the platform, and only to
              the extent required for their function:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Self-Hosted Infrastructure (PostgreSQL 18)</strong> — secure, isolated database
                and authentication services running on our dedicated servers where account data,
                contacts and conversations are stored.
              </li>
              <li>
                <strong>Google</strong> — Google OAuth sign-in, YouTube Data API v3 for connected
                YouTube channels, and AI processing (only when a business selects a Gemini model, see
                section 6).
              </li>
              <li>
                <strong>Meta Platforms and TikTok</strong> — message delivery over their official
                APIs.
              </li>
              <li>
                <strong>SSLCommerz</strong> — payment processing for subscriptions.
              </li>
              <li>
                <strong>Our hosting provider</strong> — the server that runs the application and our
                local AI.
              </li>
            </ul>
            <p>
              We may also disclose information where required by applicable law, or to protect our
              rights, our users and platform security.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">8. International Transfers</h2>
            <p>
              Orbit Chatbot serves businesses in Bangladesh, but some of our service providers store
              or process data on servers located outside Bangladesh. Where that happens, we rely on
              the contractual and technical safeguards of the provider to protect the information.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">9. Data Retention</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>Account and workspace data — kept while your account is active.</li>
              <li>
                Conversations, contacts and knowledge base content — kept while your account is
                active, or until you delete them from within the application.
              </li>
              <li>
                Channel access tokens — deleted as soon as you disconnect a channel, or when the
                token is revoked on the side of the platform.
              </li>
              <li>
                When you close your account or ask us to delete your data, we remove it from our
                live systems within 30 days of confirming the request, and from our backup copies
                within 90 days. We do not delete active workspaces automatically.
              </li>
              <li>
                Invoices and transaction records are retained for as long as tax and accounting law
                requires.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">10. Your Rights and Choices</h2>
            <p>You may at any time:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Access and correct the data held in your workspace, or email us for a copy of it.
              </li>
              <li>
                Disconnect any channel from <strong>Settings &rarr; Integrations</strong>, which
                removes the stored access token for that channel.
              </li>
              <li>
                Request deletion of your account and associated data — see our{" "}
                <Link to="/data-deletion" className="text-primary hover:underline">
                  Data Deletion Instructions
                </Link>
                .
              </li>
              <li>
                Revoke access of Orbit Chatbot directly from Facebook Settings &rarr; Business
                Integrations, or from the equivalent screen on Instagram, WhatsApp or TikTok.
              </li>
              <li>
                Revoke Orbit Chatbot&apos;s access to your Google and YouTube data at any time via
                your{" "}
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  Google Security Settings
                </a>{" "}
                (or by disconnecting your channel in <strong>Settings &rarr; Integrations</strong>,
                which immediately removes stored YouTube OAuth tokens).
              </li>
              <li>
                Withdraw consent or object to processing, where applicable law provides that right.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">11. Security</h2>
            <p>
              Access to the platform requires authentication, data is transmitted over encrypted
              HTTPS connections, and each workspace is isolated so that one business cannot read the
              data of another. Administrative access to our servers is restricted to authorised
              personnel. No system can be guaranteed completely secure; if a breach affects your data
              we will notify you and the relevant authorities as required by law.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">12. Children's Privacy</h2>
            <p>
              Orbit Chatbot is a business tool and is not directed at children. We do not knowingly
              collect personal information from anyone under 18. If you believe the information of a
              child has been provided to us, contact us and we will delete it.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">13. Cookies</h2>
            <p>
              We use strictly necessary cookies and similar browser storage to keep you signed in and
              to remember interface preferences. We do not use advertising or cross-site tracking
              cookies.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">14. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy as the service evolves. The "Last updated" date above
              always reflects the current version, and we will notify account holders of material
              changes by email or an in-app notice before they take effect.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">15. Contact Us</h2>
            <p>
              For any privacy question, data request or complaint, contact us at:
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
