# Orbit AI — Unified Customer Communication Platform

Orbit is an AI-powered customer business operating system that unifies messaging channels (**WhatsApp, Messenger, Instagram, and TikTok Direct Messages**), CRM contacts, AI Agents, automations, and unified inbox into one seamless workspace.

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v24 LTS (or Node.js v18+)
- **Supabase**: Active Supabase project with database & service role credentials.

### 2. Environment Setup (`.env`)
Create or edit your `.env` file with the required credentials:

```env
VITE_API_URL=https://orbitchatbot.com/api
API_URL=https://orbitchatbot.com/api

# Supabase Credentials
SUPABASE_PROJECT_ID="your_supabase_project_id"
SUPABASE_PUBLISHABLE_KEY="your_supabase_publishable_key"
SUPABASE_URL="https://your_supabase_project.supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your_supabase_service_role_key"

# TikTok App OAuth Credentials (TikTok Business Messaging API)
TIKTOK_CLIENT_KEY="YOUR_TIKTOK_APP_CLIENT_KEY"
TIKTOK_CLIENT_SECRET="YOUR_TIKTOK_APP_CLIENT_SECRET"
VITE_TIKTOK_CLIENT_KEY="YOUR_TIKTOK_APP_CLIENT_KEY"
```

### 3. Install & Run Development Server
```bash
npm install
npm run dev
```
Access the application at `http://localhost:8080/`.

---

## 🎵 TikTok Direct Messaging & AI Chat Automation

The TikTok messaging integration enables automated direct messaging and AI chat automation for **TikTok Business Accounts**.

### Architecture & AI Auto-Reply Flow

```
[TikTok User Message]
        ↓ (1. TikTok Inbound Webhook)
[/api/public/webhooks/tiktok]
        ↓ (2. Save to Unified Inbox & Upsert Contact)
[Orbit AI Agent Turn Engine (`runAgentTurn`)]
        ↓ (3. Generate Answer using Context & System Prompt)
[TikTok Business Messaging API (`sendTikTokMessage`)]
        ↓ (4. Send DM Reply)
[Customer receives AI Reply on TikTok]
```

### Key Components

1. **1-Click OAuth Authentication**
   - **File**: [`src/lib/tiktok-oauth.server.ts`](file:///f:/orbit/src/lib/tiktok-oauth.server.ts) & [`src/lib/tiktok-oauth.functions.ts`](file:///f:/orbit/src/lib/tiktok-oauth.functions.ts)
   - Initiates 1-Click OAuth using official TikTok scopes: `user.info.basic,user.info.profile,im.direct_message,business.get`.
   - Callback handler [`src/routes/api/public/oauth/tiktok/callback.ts`](file:///f:/orbit/src/routes/api/public/oauth/tiktok/callback.ts) exchanges authorization codes for tokens and verifies account safety.

2. **TikTok Business Account Safety Verification**
   - **File**: [`src/lib/tiktok.server.ts`](file:///f:/orbit/src/lib/tiktok.server.ts)
   - Enforces `account_type === 'BUSINESS'` check. TikTok API policies strictly require a **TikTok Business Account** for DM chat automation. Personal and Creator accounts are rejected automatically to prevent API errors.

3. **Inbound Webhook & AI Auto-Reply Engine**
   - **File**: [`src/lib/tiktok-webhook.server.ts`](file:///f:/orbit/src/lib/tiktok-webhook.server.ts)
   - Receives incoming DMs from TikTok at `/api/public/webhooks/tiktok`.
   - Performs HMAC signature validation (`X-TikTok-Signature`), message deduplication, contact upserting (`custom_fields.tiktok_open_id`), and passes incoming text to `runAgentTurn()`.
   - Automatically sends AI responses back to the user via TikTok Direct Messaging API.

4. **Integration Settings UI**
   - **File**: [`src/components/orbit/tiktok-integration-card.tsx`](file:///f:/orbit/src/components/orbit/tiktok-integration-card.tsx)
   - Located in **Settings → Integrations → TikTok Direct Messages**.
   - Provides a **Continue with TikTok** 1-Click login button, manual credential overrides, auto pre-filling upon login, and webhook copy URLs.

---

## 🛠️ Project Directory Structure

```
src/
├── components/orbit/
│   ├── tiktok-integration-card.tsx    # TikTok Integration UI Card
│   ├── meta-integration-card.tsx      # Meta (WhatsApp/Messenger/IG) UI Card
│   └── channel-badge.tsx              # Unified channel badges & icons
├── lib/
│   ├── tiktok.server.ts               # TikTok API helpers & ping provider
│   ├── tiktok-webhook.server.ts       # TikTok inbound webhook & AI auto-reply
│   ├── tiktok-oauth.server.ts         # TikTok OAuth server logic
│   └── tiktok-oauth.functions.ts      # TikTok TanStack Start server functions
└── routes/api/public/
    ├── oauth/tiktok/callback.ts       # Public TikTok OAuth redirect callback
    └── webhooks/tiktok.ts             # Public TikTok webhook HTTP route
```