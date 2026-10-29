import nodemailer from 'nodemailer';
import { wrapInHtmlDocument, stripHtmlToText, generateMessageId } from './email-dispatch.server';

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  if (code !== 'ENOENT') console.error('[email-service] could not load runtime .env', error);
}

const isProduction = process.platform === 'linux';
const smtpHost = isProduction ? '127.0.0.1' : (process.env.SMTP_HOST || '66.29.143.196');
const smtpPort = Number(process.env.SMTP_PORT || (isProduction ? 25 : 25));

const transporter = nodemailer.createTransport({
  host: smtpHost,
  port: smtpPort,
  secure: false,
  tls: {
    rejectUnauthorized: false,
  },
});

export const APP_URL =
  process.env.APP_URL ||
  process.env.PUBLIC_APP_URL ||
  'https://orbitchatbot.com';

const DEFAULT_FROM = `Orbit Chatbot <${process.env.DEFAULT_FROM_EMAIL || 'support@orbitchatbot.com'}>`;

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
}

export async function sendSystemMail(opts: SendMailOptions): Promise<{ success: boolean; messageId?: string; error?: string }> {
  try {
    const fromAddress = opts.from || DEFAULT_FROM;
    const msgId = generateMessageId('orbitchatbot.com');
    const fullHtml = wrapInHtmlDocument(opts.html, opts.subject);
    const plainText = opts.text || stripHtmlToText(opts.html);

    const info = await transporter.sendMail({
      from: fromAddress,
      to: opts.to,
      subject: opts.subject,
      html: fullHtml,
      text: plainText,
      headers: {
        'Message-ID': msgId,
        'X-Mailer': 'Orbit Chatbot Mailer (https://orbitchatbot.com)',
        'X-Auto-Response-Suppress': 'OOF, AutoReply',
      },
    });

    return { success: true, messageId: info.messageId };
  } catch (err: any) {
    console.error('[email-service.server] Failed to send email:', err?.message || err);
    return { success: false, error: err?.message || 'Failed to send email' };
  }
}

export async function sendVerificationEmail(params: {
  to: string;
  fullName?: string;
  token: string;
}): Promise<{ success: boolean; error?: string }> {
  const confirmUrl = `${APP_URL}/api/auth/verify?token=${encodeURIComponent(params.token)}`;
  const greeting = params.fullName ? `Hello ${params.fullName},` : 'Hello,';

  const bodyHtml = `
    <h2 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#111827;letter-spacing:-0.02em;">
      Verify your email address
    </h2>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:#374151;">
      ${greeting}
    </p>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:24px;color:#374151;">
      Welcome to Orbit Chatbot! Please click the button below to confirm your email address and activate your workspace.
    </p>
    <div style="margin:28px 0;text-align:center;">
      <a href="${confirmUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-size:15px;font-weight:600;line-height:44px;text-align:center;text-decoration:none;padding:0 28px;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
        Verify Email &amp; Activate Account
      </a>
    </div>
    <p style="margin:24px 0 8px 0;font-size:13px;line-height:20px;color:#6b7280;">
      Or copy and paste this link in your browser:
    </p>
    <p style="margin:0 0 24px 0;font-size:13px;line-height:20px;word-break:break-all;">
      <a href="${confirmUrl}" style="color:#2563eb;text-decoration:underline;">${confirmUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
    <p style="margin:0;font-size:12px;line-height:18px;color:#9ca3af;">
      If you did not sign up for Orbit Chatbot, you can safely disregard this email.
    </p>
  `;

  return sendSystemMail({
    to: params.to,
    subject: 'Verify your email address — Orbit Chatbot',
    html: bodyHtml,
  });
}

export async function sendPasswordResetEmail(params: {
  to: string;
  token: string;
}): Promise<{ success: boolean; error?: string }> {
  const resetUrl = `${APP_URL}/reset-password?token=${encodeURIComponent(params.token)}`;

  const bodyHtml = `
    <h2 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#111827;letter-spacing:-0.02em;">
      Reset your password
    </h2>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:#374151;">
      We received a request to reset the password for your Orbit Chatbot account.
    </p>
    <p style="margin:0 0 24px 0;font-size:15px;line-height:24px;color:#374151;">
      Click the button below to choose a new password. This link will expire in 1 hour.
    </p>
    <div style="margin:28px 0;text-align:center;">
      <a href="${resetUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-size:15px;font-weight:600;line-height:44px;text-align:center;text-decoration:none;padding:0 28px;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
        Reset Password
      </a>
    </div>
    <p style="margin:24px 0 8px 0;font-size:13px;line-height:20px;color:#6b7280;">
      Or copy and paste this link in your browser:
    </p>
    <p style="margin:0 0 24px 0;font-size:13px;line-height:20px;word-break:break-all;">
      <a href="${resetUrl}" style="color:#2563eb;text-decoration:underline;">${resetUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
    <p style="margin:0;font-size:12px;line-height:18px;color:#9ca3af;">
      If you did not request a password reset, no further action is needed and your account remains secure.
    </p>
  `;

  return sendSystemMail({
    to: params.to,
    subject: 'Reset your password — Orbit Chatbot',
    html: bodyHtml,
  });
}

export async function sendMagicLinkEmail(params: {
  to: string;
  token: string;
}): Promise<{ success: boolean; error?: string }> {
  const loginUrl = `${APP_URL}/api/auth/verify?token=${encodeURIComponent(params.token)}&type=magiclink`;

  const bodyHtml = `
    <h2 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#111827;letter-spacing:-0.02em;">
      Your sign-in link
    </h2>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:#374151;">
      Click the button below to instantly sign in to your Orbit Chatbot workspace. No password required.
    </p>
    <div style="margin:28px 0;text-align:center;">
      <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-size:15px;font-weight:600;line-height:44px;text-align:center;text-decoration:none;padding:0 28px;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
        Sign In to Orbit Chatbot
      </a>
    </div>
    <p style="margin:24px 0 8px 0;font-size:13px;line-height:20px;color:#6b7280;">
      Or copy and paste this link in your browser:
    </p>
    <p style="margin:0 0 24px 0;font-size:13px;line-height:20px;word-break:break-all;">
      <a href="${loginUrl}" style="color:#2563eb;text-decoration:underline;">${loginUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
    <p style="margin:0;font-size:12px;line-height:18px;color:#9ca3af;">
      This link will expire in 15 minutes. If you did not request this link, you can safely ignore this message.
    </p>
  `;

  return sendSystemMail({
    to: params.to,
    from: `Orbit Chatbot <${process.env.DEFAULT_FROM_EMAIL || 'support@orbitchatbot.com'}>`,
    subject: 'Sign in to Orbit Chatbot',
    html: bodyHtml,
  });
}

export async function sendUserCredentialsEmail(params: {
  to: string;
  fullName: string;
  roleTitle: string;
  workspaceName: string;
  password: string;
}): Promise<{ success: boolean; error?: string }> {
  const loginUrl = `${APP_URL}/login`;
  const greeting = params.fullName ? `Hello ${params.fullName},` : "Hello,";

  const bodyHtml = `
    <h2 style="margin:0 0 16px 0;font-size:22px;font-weight:600;color:#111827;letter-spacing:-0.02em;">
      You've been invited to ${params.workspaceName}
    </h2>
    <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:#374151;">
      ${greeting}
    </p>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:24px;color:#374151;">
      You have been added as <strong>${params.roleTitle}</strong> to <strong>${params.workspaceName}</strong> on Orbit Chatbot.
    </p>
    <div style="background-color:#f3f4f6;border-radius:8px;padding:20px;margin:20px 0;border:1px solid #e5e7eb;">
      <p style="margin:0 0 8px 0;font-size:14px;color:#4b5563;">Your login credentials:</p>
      <p style="margin:4px 0;font-size:15px;color:#111827;"><strong>Email:</strong> ${params.to}</p>
      <p style="margin:4px 0;font-size:15px;color:#111827;"><strong>Password:</strong> <code style="background:#e5e7eb;padding:2px 6px;border-radius:4px;font-family:monospace;font-size:14px;">${params.password}</code></p>
    </div>
    <div style="margin:28px 0;text-align:center;">
      <a href="${loginUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#2563eb;color:#ffffff;font-size:15px;font-weight:600;line-height:44px;text-align:center;text-decoration:none;padding:0 28px;border-radius:6px;box-shadow:0 1px 2px rgba(0,0,0,0.05);">
        Sign In to Dashboard
      </a>
    </div>
    <p style="margin:24px 0 8px 0;font-size:13px;line-height:20px;color:#6b7280;">
      Or navigate to: <a href="${loginUrl}" style="color:#2563eb;text-decoration:underline;">${loginUrl}</a>
    </p>
    <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
    <p style="margin:0;font-size:12px;line-height:18px;color:#9ca3af;">
      We recommend changing your password after signing in under Settings.
    </p>
  `;

  return sendSystemMail({
    to: params.to,
    subject: `You've been added to ${params.workspaceName} — Orbit Chatbot`,
    html: bodyHtml,
  });
}

