import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sql } from "./db.server";
import {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendMagicLinkEmail,
} from "./email-service.server";

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && "code" in error ? error.code : null;
  if (code !== "ENOENT") console.error("[auth.server] could not load runtime .env", error);
}

const JWT_SECRET =
  process.env.JWT_SECRET || "4f25f50edc9a1d43cdf931dd2706d46e7d44c9aa2c417cd8be2b49e5852368ed";

export interface AuthUser {
  id: string;
  email: string;
  user_metadata?: Record<string, any>;
  created_at?: string;
}

export interface AuthSession {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: AuthUser;
}

export function createJwt(user: { id: string; email: string; role?: string }): string {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      role: user.role || "authenticated",
      iss: "orbit",
    },
    JWT_SECRET,
    { expiresIn: "30d" },
  );
}

export function verifyJwt(token: string): { sub: string; email: string; role: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded && decoded.sub) {
      return {
        sub: decoded.sub,
        email: decoded.email,
        role: decoded.role || "authenticated",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function signUpUser(params: {
  email: string;
  password: string;
  fullName?: string;
  autoConfirm?: boolean;
}): Promise<{ data: { user: AuthUser | null; session: AuthSession | null }; error: Error | null }> {
  try {
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !params.password) {
      return {
        data: { user: null, session: null },
        error: new Error("Email and password are required"),
      };
    }

    // Check if email already exists
    const existing = await sql<{ id: string }>(
      `SELECT id FROM auth.users WHERE lower(email) = $1 LIMIT 1`,
      [cleanEmail],
    );

    if (existing.rows.length > 0) {
      return {
        data: { user: null, session: null },
        error: new Error("User with this email already exists"),
      };
    }

    const userId = crypto.randomUUID();
    const hashedPassword = await bcrypt.hash(params.password, 10);
    const confirmationToken = crypto.randomBytes(32).toString("hex");
    const autoConfirm = params.autoConfirm ?? false;
    const metadata = {
      full_name: params.fullName || "",
      name: params.fullName || "",
    };

    await sql(
      `INSERT INTO auth.users (
        id,
        instance_id,
        email,
        encrypted_password,
        email_confirmed_at,
        confirmation_token,
        raw_user_meta_data,
        raw_app_meta_data,
        aud,
        role,
        is_sso_user,
        is_anonymous,
        created_at,
        updated_at
      ) VALUES (
        $1,
        '00000000-0000-0000-0000-000000000000',
        $2,
        $3,
        $4,
        $5,
        $6,
        '{"provider":"email","providers":["email"]}',
        'authenticated',
        'authenticated',
        false,
        false,
        NOW(),
        NOW()
      )`,
      [
        userId,
        cleanEmail,
        hashedPassword,
        autoConfirm ? new Date().toISOString() : null,
        autoConfirm ? "" : confirmationToken,
        JSON.stringify(metadata),
      ],
    );

    // Ensure profile row has proper values (trigger handle_new_user handles initial insert)
    if (params.fullName) {
      await sql(`UPDATE public.profiles SET full_name = $1 WHERE id = $2`, [
        params.fullName,
        userId,
      ]);
    }

    const userObj: AuthUser = {
      id: userId,
      email: cleanEmail,
      user_metadata: metadata,
      created_at: new Date().toISOString(),
    };

    if (!autoConfirm) {
      // Send verification email via native SMTP
      await sendVerificationEmail({
        to: cleanEmail,
        fullName: params.fullName,
        token: confirmationToken,
      });

      return { data: { user: userObj, session: null }, error: null };
    }

    const token = createJwt({ id: userId, email: cleanEmail });
    const sessionObj: AuthSession = {
      access_token: token,
      token_type: "bearer",
      expires_in: 30 * 24 * 3600,
      user: userObj,
    };

    return { data: { user: userObj, session: sessionObj }, error: null };
  } catch (err: any) {
    console.error("[auth.server] signUpUser error:", err);
    return {
      data: { user: null, session: null },
      error: new Error(err?.message || "Failed to sign up"),
    };
  }
}

export async function signInUser(params: {
  email: string;
  password: string;
}): Promise<{ data: { user: AuthUser | null; session: AuthSession | null }; error: Error | null }> {
  try {
    const cleanEmail = params.email.trim().toLowerCase();
    if (!cleanEmail || !params.password) {
      return {
        data: { user: null, session: null },
        error: new Error("Email and password are required"),
      };
    }

    const res = await sql<{
      id: string;
      email: string;
      encrypted_password: string;
      email_confirmed_at: string | null;
      raw_user_meta_data: any;
      banned_until: string | null;
    }>(
      `SELECT id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, banned_until
       FROM auth.users
       WHERE lower(email) = $1
       LIMIT 1`,
      [cleanEmail],
    );

    if (res.rows.length === 0) {
      return { data: { user: null, session: null }, error: new Error("Invalid email or password") };
    }

    const user = res.rows[0];

    if (user.banned_until && new Date(user.banned_until) > new Date()) {
      return {
        data: { user: null, session: null },
        error: new Error("Your account has been suspended"),
      };
    }

    const passwordMatch = await bcrypt.compare(params.password, user.encrypted_password);
    if (!passwordMatch) {
      return { data: { user: null, session: null }, error: new Error("Invalid email or password") };
    }

    if (!user.email_confirmed_at) {
      return {
        data: { user: null, session: null },
        error: new Error("Email not confirmed. Please check your inbox for the verification link."),
      };
    }

    // Update last sign in
    await sql(`UPDATE auth.users SET last_sign_in_at = NOW() WHERE id = $1`, [user.id]);

    const token = createJwt({ id: user.id, email: user.email });
    const userObj: AuthUser = {
      id: user.id,
      email: user.email,
      user_metadata:
        typeof user.raw_user_meta_data === "string"
          ? JSON.parse(user.raw_user_meta_data)
          : user.raw_user_meta_data || {},
    };

    const sessionObj: AuthSession = {
      access_token: token,
      token_type: "bearer",
      expires_in: 30 * 24 * 3600,
      user: userObj,
    };

    // Check if user already has a workspace
    const wsCheck = await sql<{ id: string }>(
      `SELECT id FROM public.workspaces WHERE owner_id = $1
       UNION
       SELECT workspace_id AS id FROM public.workspace_members WHERE user_id = $1
       LIMIT 1`,
      [user.id],
    );
    const hasWorkspace = (wsCheck.rows?.length ?? 0) > 0;

    return {
      data: { user: userObj, session: sessionObj, has_workspace: hasWorkspace } as any,
      error: null,
    };
  } catch (err: any) {
    console.error("[auth.server] signInUser error:", err);
    return {
      data: { user: null, session: null },
      error: new Error(err?.message || "Authentication failed"),
    };
  }
}

export async function verifyEmailToken(
  token: string,
): Promise<{ success: boolean; email?: string; session?: AuthSession; error?: string }> {
  try {
    if (!token) return { success: false, error: "Confirmation token is required" };

    const res = await sql<{ id: string; email: string; raw_user_meta_data: any }>(
      `SELECT id, email, raw_user_meta_data FROM auth.users WHERE confirmation_token = $1 OR recovery_token = $1 LIMIT 1`,
      [token],
    );

    if (res.rows.length === 0) {
      return { success: false, error: "Invalid or already verified token" };
    }

    const user = res.rows[0];
    await sql(
      `UPDATE auth.users
       SET email_confirmed_at = NOW(), confirmation_token = '', recovery_token = '', updated_at = NOW()
       WHERE id = $1`,
      [user.id],
    );

    const jwtToken = createJwt({ id: user.id, email: user.email });
    const authUser: AuthUser = {
      id: user.id,
      email: user.email,
      user_metadata:
        typeof user.raw_user_meta_data === "string"
          ? JSON.parse(user.raw_user_meta_data)
          : user.raw_user_meta_data || {},
    };
    const session: AuthSession = {
      access_token: jwtToken,
      token_type: "bearer",
      expires_in: 30 * 24 * 3600,
      user: authUser,
    };

    return { success: true, email: user.email, session };
  } catch (err: any) {
    console.error("[auth.server] verifyEmailToken error:", err);
    return { success: false, error: err?.message || "Verification failed" };
  }
}

export async function requestPasswordReset(
  email: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { success: false, error: "Email is required" };

    const res = await sql<{ id: string; email: string }>(
      `SELECT id, email FROM auth.users WHERE lower(email) = $1 LIMIT 1`,
      [cleanEmail],
    );

    // To prevent email enumeration, return success even if user not found
    if (res.rows.length === 0) {
      return { success: true };
    }

    const user = res.rows[0];
    const recoveryToken = crypto.randomBytes(32).toString("hex");

    await sql(
      `UPDATE auth.users
       SET recovery_token = $1, recovery_sent_at = NOW(), updated_at = NOW()
       WHERE id = $2`,
      [recoveryToken, user.id],
    );

    await sendPasswordResetEmail({
      to: user.email,
      token: recoveryToken,
    });

    return { success: true };
  } catch (err: any) {
    console.error("[auth.server] requestPasswordReset error:", err);
    return { success: false, error: err?.message || "Failed to send reset link" };
  }
}

export async function resetPasswordWithToken(params: {
  token: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!params.token || !params.newPassword) {
      return { success: false, error: "Token and new password are required" };
    }
    if (params.newPassword.length < 8) {
      return { success: false, error: "Password must be at least 8 characters" };
    }

    const res = await sql<{ id: string; recovery_sent_at: string | null }>(
      `SELECT id, recovery_sent_at FROM auth.users
       WHERE recovery_token = $1 AND recovery_token != ''
       LIMIT 1`,
      [params.token],
    );

    if (res.rows.length === 0) {
      return { success: false, error: "Invalid or expired password reset link" };
    }

    const user = res.rows[0];
    if (user.recovery_sent_at) {
      const sentTime = new Date(user.recovery_sent_at).getTime();
      const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
      if (sentTime < twoHoursAgo) {
        return {
          success: false,
          error: "Password reset link has expired. Please request a new one.",
        };
      }
    }

    const hashedPassword = await bcrypt.hash(params.newPassword, 10);

    await sql(
      `UPDATE auth.users
       SET encrypted_password = $1, recovery_token = '', updated_at = NOW()
       WHERE id = $2`,
      [hashedPassword, user.id],
    );

    return { success: true };
  } catch (err: any) {
    console.error("[auth.server] resetPasswordWithToken error:", err);
    return { success: false, error: err?.message || "Failed to update password" };
  }
}

export async function getUserFromSessionToken(token: string): Promise<AuthUser | null> {
  const verified = verifyJwt(token);
  if (!verified) return null;

  const res = await sql<{ id: string; email: string; raw_user_meta_data: any }>(
    `SELECT id, email, raw_user_meta_data FROM auth.users WHERE id = $1 LIMIT 1`,
    [verified.sub],
  );

  if (res.rows.length === 0) return null;
  const row = res.rows[0];

  return {
    id: row.id,
    email: row.email,
    user_metadata:
      typeof row.raw_user_meta_data === "string"
        ? JSON.parse(row.raw_user_meta_data)
        : row.raw_user_meta_data || {},
  };
}

// [SESSION-EXPIRY · Ahasanul] A fresh 30-day token for a signed-in user, so an
// active user is never logged out mid-work. Accepts a token that is still
// valid, or one that ran out at most RENEW_GRACE_DAYS ago (its signature must
// still be ours and the user must still exist); anything older means log in.
export const RENEW_GRACE_DAYS = 7;

export async function renewSession(token: string): Promise<AuthSession | null> {
  let decoded: { sub?: string; email?: string; role?: string; exp?: number };
  try {
    decoded = jwt.verify(token, JWT_SECRET, { ignoreExpiration: true }) as typeof decoded;
  } catch {
    return null;
  }
  if (!decoded?.sub || !decoded.exp) return null;
  if (Date.now() / 1000 - decoded.exp > RENEW_GRACE_DAYS * 24 * 3600) return null;

  const res = await sql<{ id: string; email: string; raw_user_meta_data: any }>(
    `SELECT id, email, raw_user_meta_data FROM auth.users WHERE id = $1 LIMIT 1`,
    [decoded.sub],
  );
  const row = res.rows[0];
  if (!row) return null;
  const user: AuthUser = {
    id: row.id,
    email: row.email,
    user_metadata:
      typeof row.raw_user_meta_data === "string"
        ? JSON.parse(row.raw_user_meta_data)
        : row.raw_user_meta_data || {},
  };
  return {
    access_token: createJwt({ id: row.id, email: row.email, role: decoded.role }),
    token_type: "bearer",
    expires_in: 30 * 24 * 3600,
    user,
  };
}

export async function requestMagicLink(
  email: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return { success: false, error: "Email is required" };

    // Check if user exists, if not create them
    const userRes = await sql<{ id: string; email: string }>(
      `SELECT id, email FROM auth.users WHERE lower(email) = $1 LIMIT 1`,
      [cleanEmail],
    );

    let userId: string;
    if (userRes.rows.length === 0) {
      // Auto-create user for magic link sign-in
      const signUpRes = await signUpUser({
        email: cleanEmail,
        password: crypto.randomBytes(24).toString("hex"),
        autoConfirm: true,
      });
      if (signUpRes.error || !signUpRes.data.user) {
        return {
          success: false,
          error: signUpRes.error?.message || "Failed to create user account",
        };
      }
      userId = signUpRes.data.user.id;
    } else {
      userId = userRes.rows[0].id;
    }

    const magicToken = crypto.randomBytes(32).toString("hex");

    await sql(
      `UPDATE auth.users
       SET recovery_token = $1, recovery_sent_at = NOW(), updated_at = NOW()
       WHERE id = $2`,
      [magicToken, userId],
    );

    await sendMagicLinkEmail({
      to: cleanEmail,
      token: magicToken,
    });

    return { success: true };
  } catch (err: any) {
    console.error("[auth.server] requestMagicLink error:", err);
    return { success: false, error: err?.message || "Failed to send magic link" };
  }
}

export async function changePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!params.userId) {
      return { success: false, error: "User is not authenticated" };
    }
    const cleanCurrent = params.currentPassword ? String(params.currentPassword) : "";
    const cleanNew = params.newPassword ? String(params.newPassword) : "";

    if (!cleanCurrent) {
      return { success: false, error: "Current password is required" };
    }
    if (!cleanNew) {
      return { success: false, error: "New password is required" };
    }
    if (cleanNew.length < 8) {
      return { success: false, error: "New password must be at least 8 characters long" };
    }
    if (cleanCurrent === cleanNew) {
      return { success: false, error: "New password must be different from current password" };
    }

    const res = await sql<{
      id: string;
      encrypted_password: string | null;
    }>(`SELECT id, encrypted_password FROM auth.users WHERE id = $1 LIMIT 1`, [params.userId]);

    if (res.rows.length === 0) {
      return { success: false, error: "User not found" };
    }

    const user = res.rows[0];

    // If the user already has an encrypted password, verify it matches
    if (user.encrypted_password) {
      const match = await bcrypt.compare(cleanCurrent, user.encrypted_password);
      if (!match) {
        return { success: false, error: "Current password is incorrect" };
      }
    }

    const hashedPassword = await bcrypt.hash(cleanNew, 10);

    await sql(
      `UPDATE auth.users
       SET encrypted_password = $1, recovery_token = '', updated_at = NOW()
       WHERE id = $2`,
      [hashedPassword, user.id],
    );

    return { success: true };
  } catch (err: any) {
    console.error("[auth.server] changePassword error:", err);
    return { success: false, error: err?.message || "Failed to update password" };
  }
}
