import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Trash2 } from "lucide-react";
import { OrbitLogo } from "@/components/orbit/logo";

export const Route = createFileRoute("/data-deletion")({
  head: () => ({
    meta: [
      { title: "Data Deletion Instructions — Orbit Chatbot" },
      {
        name: "description",
        content:
          "How to request deletion of your data from Orbit Chatbot, including data received through Facebook, Instagram, WhatsApp and TikTok.",
      },
    ],
  }),
  component: DataDeletionComponent,
});

function DataDeletionComponent() {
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
            <Trash2 className="h-3.5 w-3.5" /> Data Deletion
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Data Deletion Instructions
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">Last updated: September 13, 2026</p>
        </div>

        <div className="space-y-6 text-sm leading-relaxed text-muted-foreground">
          <section className="space-y-2">
            <p>
              This page explains how to have your data deleted from{" "}
              <strong>Orbit Chatbot</strong>, including any data we received through Facebook,
              Instagram, WhatsApp or TikTok. Choose the section below that describes you.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              A. You have an Orbit Chatbot account
            </h2>
            <p>
              If you signed up for Orbit Chatbot and connected your own business channels, you can
              remove your data in two ways.
            </p>

            <h3 className="pt-2 font-semibold text-foreground">
              1. Disconnect a channel yourself (immediate)
            </h3>
            <p>
              Sign in and go to <strong>Settings &rarr; Integrations</strong>, then choose{" "}
              <strong>Disconnect</strong> on the channel you want to remove. This deletes the stored
              access token for that channel straight away and stops Orbit Chatbot from sending or
              receiving any further messages on it.
            </p>
            <p>
              You can also revoke our access from the platform itself — on Facebook, go to{" "}
              <strong>Settings &amp; Privacy &rarr; Settings &rarr; Business Integrations</strong>,
              select Orbit Chatbot and choose <strong>Remove</strong>. Instagram, WhatsApp Business
              and TikTok have an equivalent screen in their own settings.
            </p>

            <h3 className="pt-2 font-semibold text-foreground">
              2. Delete your whole account and its data
            </h3>
            <p>
              Send an email to <strong>support@orbitchatbot.com</strong> from the email address
              registered on your account, with the subject line{" "}
              <strong>Data Deletion Request</strong>, and include:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>your name and the email address on the account;</li>
              <li>your business or workspace name;</li>
              <li>
                whether you want everything deleted, or only the data of a specific channel
                (Facebook, Instagram, WhatsApp or TikTok).
              </li>
            </ul>
            <p>
              We will confirm your request within <strong>3 business days</strong> and complete the
              deletion within <strong>30 days</strong> of confirming your identity.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              B. You messaged a business that uses Orbit Chatbot
            </h2>
            <p>
              If you are a customer who sent a message to a business on Facebook, Instagram, WhatsApp
              or TikTok, that business — not Orbit Chatbot — decides what happens to your
              conversation. We only store and process it on their behalf.
            </p>
            <p>
              The fastest route is to contact that business directly and ask them to delete your
              conversation and contact record. If you cannot reach them, email us at{" "}
              <strong>support@orbitchatbot.com</strong> with the subject line{" "}
              <strong>Data Deletion Request</strong> and tell us:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>the name of the business or the Page you messaged;</li>
              <li>the platform you used (Facebook, Instagram, WhatsApp or TikTok);</li>
              <li>
                the phone number or profile name you messaged from, so we can find the right
                conversation.
              </li>
            </ul>
            <p>
              We will pass your request to that business and follow up so that it is acted on within{" "}
              <strong>30 days</strong>.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">C. What gets deleted</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Access tokens and connection details for every channel covered by your request,
                including Facebook Page IDs, WhatsApp Business phone number IDs, Instagram account
                IDs and TikTok account identifiers.
              </li>
              <li>
                Conversations and message content, including attachments, along with the profile
                names and profile pictures received from the platform.
              </li>
              <li>Contact records, tags, notes and segments in the CRM.</li>
              <li>Knowledge base documents and AI assistant configuration.</li>
              <li>Account and workspace data, where you asked for the whole account to be removed.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">D. What we may keep</h2>
            <p>
              We keep invoices and transaction records for as long as tax and accounting law
              requires, and we may keep limited security or audit logs where we are legally obliged
              to. These records do not contain the content of your conversations.
            </p>
            <p>
              Deleted data is removed from our live systems first. Backup copies are cleared on their
              own cycle, and no later than <strong>90 days</strong> after the deletion.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">E. Contact</h2>
            <p>
              For anything related to deleting your data, write to us and we will help:
              <br />
              <strong>Email:</strong> support@orbitchatbot.com
              <br />
              <strong>Website:</strong>{" "}
              <a href="https://orbitchatbot.com" className="text-primary hover:underline">
                https://orbitchatbot.com
              </a>
            </p>
            <p>
              For the full picture of what we collect and why, see our{" "}
              <Link to="/privacy" className="text-primary hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
