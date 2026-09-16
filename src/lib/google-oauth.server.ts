import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { sql } from './db.server';
import { createJwt, type AuthSession, type AuthUser } from './auth.server';

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  if (code !== 'ENOENT') console.error('[google-oauth] could not load runtime .env', error);
}

const APP_URL =
  process.env.APP_URL ||
  process.env.PUBLIC_APP_URL ||
  'https://orbitchatbot.com';

export async function getGoogleCredentials(): Promise<{ clientId: string; clientSecret: string }> {
  let clientId = process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  let clientSecret = process.env.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';

  if (!clientId || !clientSecret) {
    try {
      const res = await sql<{ key: string; value: any }>(
        `SELECT key, value FROM public.platform_settings WHERE key IN ('google_oauth_client_id', 'google_oauth_client_secret')`
      );
      for (const row of res.rows) {
        const val = typeof row.value === 'object' && row.value !== null ? row.value.value : row.value;
        if (row.key === 'google_oauth_client_id' && !clientId) clientId = String(val ?? '').trim();
        if (row.key === 'google_oauth_client_secret' && !clientSecret) clientSecret = String(val ?? '').trim();
      }
    } catch (e) {
      console.error('[google-oauth] Failed to load credentials from DB:', e);
    }
  }

  return { clientId, clientSecret };
}

export async function getGoogleAuthUrl(options: {
  redirectTo?: string;
  redirectUri?: string;
}): Promise<string> {
  const { clientId } = await getGoogleCredentials();
  if (!clientId) {
    throw new Error('Google OAuth is not configured. Please set Google Client ID in Admin settings.');
  }

  const callbackUrl = options.redirectUri || `${APP_URL.replace(/\/$/, '')}/auth/v1/callback`;
  const stateData = JSON.stringify({
    redirectTo: options.redirectTo || `${APP_URL.replace(/\/$/, '')}/dashboard`,
    redirectUri: callbackUrl,
    nonce: crypto.randomBytes(16).toString('hex'),
  });
  const state = Buffer.from(stateData).toString('base64url');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function handleGoogleCallback(
  code: string,
  redirectUri: string
): Promise<{ session: AuthSession; redirectTo: string }> {
  const { clientId, clientSecret } = await getGoogleCredentials();
  if (!clientId || !clientSecret) {
    throw new Error('Google OAuth is not configured. Missing Client ID or Secret.');
  }

  // 1. Exchange code for access token
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenData?.access_token) {
    console.error('[google-oauth] Token exchange failed:', tokenData);
    throw new Error(tokenData?.error_description || tokenData?.error || 'Google token exchange failed');
  }

  // 2. Fetch user profile from Google
  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });

  const profile = await profileRes.json().catch(() => null);
  if (!profileRes.ok || !profile?.email) {
    throw new Error('Failed to retrieve user profile from Google');
  }

  const cleanEmail = String(profile.email).trim().toLowerCase();
  const fullName = profile.name || cleanEmail.split('@')[0];
  const avatarUrl = profile.picture || null;

  // 3. Check or create user in auth.users
  const userRes = await sql<any>(
    `SELECT * FROM auth.users WHERE lower(email) = $1 LIMIT 1`,
    [cleanEmail]
  );

  let userId: string;
  let userRecord: any;

  if (userRes.rows.length > 0) {
    userRecord = userRes.rows[0];
    userId = userRecord.id;

    // Confirm email and update last sign in
    await sql(
      `UPDATE auth.users
       SET email_confirmed_at = COALESCE(email_confirmed_at, NOW()),
           last_sign_in_at = NOW(),
           raw_user_meta_data = jsonb_set(
             COALESCE(raw_user_meta_data::jsonb, '{}'::jsonb),
             '{avatar_url}',
             to_jsonb($2::text)
           ),
           updated_at = NOW()
       WHERE id = $1`,
      [userId, avatarUrl || '']
    );

    // Sync profile
    await sql(
      `INSERT INTO public.profiles (id, email, full_name, avatar_url, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE
       SET full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
           avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
           updated_at = NOW()`,
      [userId, cleanEmail, fullName, avatarUrl]
    );

    // Check if user has ANY workspace. If none, auto-provision one!
    const wsCheck = await sql(
      `SELECT w.id FROM public.workspaces w
       LEFT JOIN public.workspace_members wm ON wm.workspace_id = w.id
       WHERE w.owner_id = $1 OR wm.user_id = $1
       LIMIT 1`,
      [userId]
    );

    if (wsCheck.rows.length === 0) {
      const workspaceName = `${fullName}'s Workspace`;
      const baseSlug = fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
      const finalSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 8)}`;

      const wsInsert = await sql<{ id: string }>(
        `INSERT INTO public.workspaces (name, slug, owner_id, plan, status, created_at, updated_at)
         VALUES ($1, $2, $3, 'trial', 'active', NOW(), NOW())
         RETURNING id`,
        [workspaceName, finalSlug, userId]
      );

      if (wsInsert.rows.length > 0) {
        await sql(
          `INSERT INTO public.workspace_members (workspace_id, user_id, role, created_at)
           VALUES ($1, $2, 'owner', NOW())
           ON CONFLICT DO NOTHING`,
          [wsInsert.rows[0].id, userId]
        );
      }
    }
  } else {
    // Create new user in auth.users
    userId = crypto.randomUUID();
    const randomPassword = crypto.randomBytes(32).toString('hex');
    const hashedPassword = await bcrypt.hash(randomPassword, 10);
    const userMeta = JSON.stringify({
      full_name: fullName,
      avatar_url: avatarUrl,
      provider: 'google',
    });
    const appMeta = JSON.stringify({
      provider: 'google',
      providers: ['google'],
    });

    await sql(
      `INSERT INTO auth.users (
        id, instance_id, email, encrypted_password, email_confirmed_at,
        invited_at, confirmation_token, confirmation_sent_at, recovery_token,
        recovery_sent_at, email_change_token_new, email_change, email_change_sent_at,
        last_sign_in_at, raw_app_meta_data, raw_user_meta_data, is_super_admin,
        created_at, updated_at, phone, phone_confirmed_at, phone_change,
        phone_change_token, phone_change_sent_at, confirmed_at, email_change_token_current,
        email_change_confirm_status, banned_until, reauthentication_token, reauthentication_sent_at,
        is_sso_user, deleted_at, is_anonymous
      ) VALUES (
        $1, '00000000-0000-0000-0000-000000000000', $2, $3, NOW(),
        NULL, '', NULL, '',
        NULL, '', '', NULL,
        NOW(), $4, $5, false,
        NOW(), NOW(), NULL, NULL, '',
        '', NULL, NOW(), '',
        0, NULL, '', NULL,
        false, NULL, false
      )`,
      [userId, cleanEmail, hashedPassword, appMeta, userMeta]
    );

    // Check / create profile
    await sql(
      `INSERT INTO public.profiles (id, email, full_name, avatar_url, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (id) DO UPDATE
       SET full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name),
           avatar_url = COALESCE(public.profiles.avatar_url, EXCLUDED.avatar_url),
           updated_at = NOW()`,
      [userId, cleanEmail, fullName, avatarUrl]
    );

    // Automatically create a default workspace for new Google sign-up
    const workspaceName = `${fullName}'s Workspace`;
    const baseSlug = fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
    const finalSlug = `${baseSlug}-${Math.random().toString(36).substring(2, 8)}`;

    const wsInsert = await sql<{ id: string }>(
      `INSERT INTO public.workspaces (name, slug, owner_id, plan, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'trial', 'active', NOW(), NOW())
       RETURNING id`,
      [workspaceName, finalSlug, userId]
    );

    if (wsInsert.rows.length > 0) {
      await sql(
        `INSERT INTO public.workspace_members (workspace_id, user_id, role, created_at)
         VALUES ($1, $2, 'owner', NOW())
         ON CONFLICT DO NOTHING`,
        [wsInsert.rows[0].id, userId]
      );
    }
  }

  // Generate JWT token
  const token = createJwt({ id: userId, email: cleanEmail });
  const authUser: AuthUser = {
    id: userId,
    email: cleanEmail,
    user_metadata: {
      full_name: fullName,
      avatar_url: avatarUrl,
      provider: 'google',
    },
  };

  const session: AuthSession = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 30 * 24 * 3600,
    user: authUser,
  };

  return { session, redirectTo: `${APP_URL.replace(/\/$/, '')}/dashboard` };
}
