/**
 * Native Orbit Server Client.
 * 100% independent from Supabase: connects directly to PostgreSQL 18.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createOrbitQueryClient } from '@/lib/orbit-db.server';
import { getUserFromSessionToken, verifyJwt } from '@/lib/auth.server';
import { sql } from '@/lib/db.server';
import type { Database } from './types';

try {
  process.loadEnvFile?.();
} catch (error) {
  const code = error instanceof Error && 'code' in error ? error.code : null;
  if (code !== 'ENOENT') console.error('[orbit] could not load runtime .env', error);
}

export const orbitUrl =
  process.env.ORBIT_API_URL ||
  process.env.VITE_ORBIT_API_URL ||
  'https://orbitchatbot.com';

export const orbitAnonKey =
  process.env.ORBIT_ANON_KEY ||
  process.env.VITE_ORBIT_ANON_KEY ||
  'orbit_anon_key_native_2026';

export const orbitServiceKey =
  process.env.ORBIT_SERVICE_ROLE_KEY ||
  'orbit_service_key_native_2026';

const APP_URL =
  process.env.APP_URL ||
  process.env.PUBLIC_APP_URL ||
  orbitUrl;

function createStorageClient() {
  return {
    from: (bucket: string) => ({
      upload: async (
        filePath: string,
        fileData: Uint8Array | Buffer | ArrayBuffer | string,
        _options?: { contentType?: string; upsert?: boolean }
      ) => {
        try {
          const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads', bucket);
          const fullPath = path.join(uploadsDir, filePath);
          await fs.mkdir(path.dirname(fullPath), { recursive: true });

          const buffer =
            Buffer.isBuffer(fileData)
              ? fileData
              : typeof fileData === 'string'
              ? Buffer.from(fileData)
              : Buffer.from(fileData as ArrayBuffer);

          await fs.writeFile(fullPath, buffer);
          return { data: { path: filePath }, error: null };
        } catch (err: any) {
          console.error('[orbit.storage] Upload error:', err);
          return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
        }
      },
      getPublicUrl: (filePath: string) => {
        const publicUrl = `${APP_URL}/uploads/${bucket}/${filePath}`;
        return { data: { publicUrl } };
      },
      download: async (filePath: string) => {
        try {
          const fullPath = path.resolve(process.cwd(), 'public', 'uploads', bucket, filePath);
          const data = await fs.readFile(fullPath);
          return { data, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
      remove: async (paths: string[]) => {
        try {
          for (const p of paths) {
            const fullPath = path.resolve(process.cwd(), 'public', 'uploads', bucket, p);
            await fs.unlink(fullPath).catch(() => null);
          }
          return { data: paths, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
    }),
  };
}

function createAuthServerApi() {
  return {
    getUser: async (token?: string) => {
      if (!token) return { data: { user: null }, error: new Error('Token required') };
      const user = await getUserFromSessionToken(token);
      if (!user) return { data: { user: null }, error: new Error('Invalid token') };
      return { data: { user }, error: null };
    },
    admin: {
      getUserById: async (uid: string) => {
        try {
          const res = await sql<{ id: string; email: string; raw_user_meta_data: any }>(
            `SELECT id, email, raw_user_meta_data FROM auth.users WHERE id = $1 LIMIT 1`,
            [uid]
          );
          if (res.rows.length === 0) return { data: { user: null }, error: new Error('User not found') };
          const row = res.rows[0];
          return {
            data: {
              user: {
                id: row.id,
                email: row.email,
                user_metadata: typeof row.raw_user_meta_data === 'string' ? JSON.parse(row.raw_user_meta_data) : (row.raw_user_meta_data || {}),
              },
            },
            error: null,
          };
        } catch (err: any) {
          return { data: { user: null }, error: err };
        }
      },
      deleteUser: async (uid: string) => {
        try {
          await sql(`DELETE FROM auth.users WHERE id = $1`, [uid]);
          return { data: { user: null }, error: null };
        } catch (err: any) {
          return { data: null, error: err };
        }
      },
    },
  };
}

export function createOrbitServer() {
  const queryClient = createOrbitQueryClient();
  const storageClient = createStorageClient();
  const authApi = createAuthServerApi();

  return {
    ...queryClient,
    storage: storageClient,
    auth: authApi,
  };
}

// orbitAdmin uses direct PostgreSQL connection pool
export const orbitAdmin = createOrbitServer() as any;

export const createOrbitServerClient = () => createOrbitServer() as any;

// Aliases for backwards compatibility with any remaining code
export const supabaseUrl = orbitUrl;
export const supabaseAnonKey = orbitAnonKey;
export const supabaseServiceKey = orbitServiceKey;
export const supabaseAdmin = orbitAdmin;
export const createSupabaseServerClient = createOrbitServerClient;
