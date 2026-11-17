/**
 * Native Orbit Client.
 * Handles Auth and Database operations directly against Orbit's self-hosted API.
 */

type AuthChangeEvent =
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "TOKEN_REFRESHED"
  | "USER_UPDATED"
  | "PASSWORD_RECOVERY"
  | "INITIAL_SESSION";

type AuthListener = (event: AuthChangeEvent, session: any) => void;

const listeners = new Set<AuthListener>();

const TOKEN_KEY = "orbit_token";
const SESSION_KEY = "orbit_session";

const storage = {
  getToken: (): string | null => {
    if (typeof localStorage === "undefined") return null;
    return localStorage.getItem(TOKEN_KEY);
  },
  getSession: (): any => {
    if (typeof localStorage === "undefined") return null;
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setSession: (session: any) => {
    if (typeof localStorage === "undefined") return;
    if (session && session.access_token) {
      localStorage.setItem(TOKEN_KEY, session.access_token);
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
  },
};

class ClientQuery<T = any> implements PromiseLike<{
  data: T | null;
  error: Error | null;
  count?: number | null;
}> {
  private tableName: string;
  private operation = "select";
  private selectedColumns = "*";
  private filters: Array<{ column: string; operator: string; value: any }> = [];
  private orderBy?: { column: string; ascending: boolean };
  private limitCount?: number;
  private offsetCount?: number;
  private payload: any = null;
  private onConflictColumn?: string;
  private wantSingle = false;
  private wantMaybeSingle = false;

  constructor(table: string) {
    this.tableName = table;
  }

  select(columns = "*"): this {
    this.selectedColumns = columns;
    return this;
  }

  eq(column: string, value: any): this {
    this.filters.push({ column, operator: "=", value });
    return this;
  }

  neq(column: string, value: any): this {
    this.filters.push({ column, operator: "!=", value });
    return this;
  }

  gt(column: string, value: any): this {
    this.filters.push({ column, operator: ">", value });
    return this;
  }

  gte(column: string, value: any): this {
    this.filters.push({ column, operator: ">=", value });
    return this;
  }

  lt(column: string, value: any): this {
    this.filters.push({ column, operator: "<", value });
    return this;
  }

  lte(column: string, value: any): this {
    this.filters.push({ column, operator: "<=", value });
    return this;
  }

  like(column: string, pattern: string): this {
    this.filters.push({ column, operator: "LIKE", value: pattern });
    return this;
  }

  ilike(column: string, pattern: string): this {
    this.filters.push({ column, operator: "ILIKE", value: pattern });
    return this;
  }

  is(column: string, value: any): this {
    this.filters.push({ column, operator: "IS", value });
    return this;
  }

  in(column: string, values: any[]): this {
    this.filters.push({ column, operator: "IN", value: values });
    return this;
  }

  order(column: string, options: { ascending?: boolean } = {}): this {
    this.orderBy = { column, ascending: options.ascending !== false };
    return this;
  }

  limit(count: number): this {
    this.limitCount = count;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetCount = from;
    this.limitCount = Math.max(0, to - from + 1);
    return this;
  }

  single(): this {
    this.wantSingle = true;
    return this;
  }

  maybeSingle(): this {
    this.wantMaybeSingle = true;
    return this;
  }

  insert(values: any): this {
    this.operation = "insert";
    this.payload = values;
    return this;
  }

  update(values: any): this {
    this.operation = "update";
    this.payload = values;
    return this;
  }

  upsert(values: any, options: { onConflict?: string } = {}): this {
    this.operation = "upsert";
    this.payload = values;
    if (options.onConflict) this.onConflictColumn = options.onConflict;
    return this;
  }

  delete(): this {
    this.operation = "delete";
    return this;
  }

  async run(): Promise<{ data: T | null; error: Error | null; count?: number | null }> {
    try {
      const token = storage.getToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch("/api/db/query", {
        method: "POST",
        headers,
        body: JSON.stringify({
          table: this.tableName,
          operation: this.operation,
          columns: this.selectedColumns,
          filters: this.filters,
          orderBy: this.orderBy,
          limit: this.limitCount,
          offset: this.offsetCount,
          payload: this.payload,
          onConflict: this.onConflictColumn,
          wantSingle: this.wantSingle,
          wantMaybeSingle: this.wantMaybeSingle,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: new Error(json?.error || `HTTP ${res.status}`), count: null };
      }

      return { data: json.data as T, error: null, count: json.count };
    } catch (err: any) {
      return {
        data: null,
        error: err instanceof Error ? err : new Error(String(err)),
        count: null,
      };
    }
  }

  then<TResult1 = { data: T | null; error: Error | null; count?: number | null }, TResult2 = never>(
    onfulfilled?:
      | ((value: {
          data: T | null;
          error: Error | null;
          count?: number | null;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.run().then(onfulfilled, onrejected);
  }
}

// [SESSION-EXPIRY · Ahasanul] Login tokens last 30 days. The browser renews
// one a week before it runs out (or up to a week after, see renewSession), and
// when it can't be renewed it signs out and sends the user to log in, instead
// of showing pages whose data fails with "Unauthorized: Invalid token".
const RENEW_BEFORE_MS = 7 * 24 * 3600 * 1000;

/** When the token stops working (ms), from its own payload; null if unreadable. */
function tokenExpiry(token: string): number | null {
  try {
    const part = token.split(".")[1];
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = JSON.parse(json)?.exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

let renewing: Promise<boolean> | null = null;

function emit(event: AuthChangeEvent, session: any) {
  listeners.forEach((cb) => {
    try {
      cb(event, session);
    } catch (e) {
      console.error("[auth] listener error", e);
    }
  });
}

export const nativeAuth = {
  async signInWithPassword({ email, password }: { email: string; password: string }) {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          data: { user: null, session: null },
          error: new Error(json?.error || "Invalid credentials"),
        };
      }

      storage.setSession(json.session);
      if (typeof localStorage !== "undefined" && json?.session?.user?.id && json.has_workspace) {
        localStorage.setItem(`orbit:has_ws:${json.session.user.id}`, "true");
      }
      listeners.forEach((cb) => {
        try {
          cb("SIGNED_IN", json.session);
        } catch (e) {
          console.error("[auth] listener error", e);
        }
      });

      return { data: json, error: null };
    } catch (err: any) {
      return {
        data: { user: null, session: null },
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  async signUp({
    email,
    password,
    options,
  }: {
    email: string;
    password: string;
    options?: { data?: { full_name?: string; name?: string }; emailRedirectTo?: string };
  }) {
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          fullName: options?.data?.full_name || options?.data?.name || "",
          autoConfirm: false,
        }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return {
          data: { user: null, session: null },
          error: new Error(json?.error || "Sign up failed"),
        };
      }

      if (json.session) {
        storage.setSession(json.session);
        listeners.forEach((cb) => cb("SIGNED_IN", json.session));
      }

      return { data: json, error: null };
    } catch (err: any) {
      return {
        data: { user: null, session: null },
        error: err instanceof Error ? err : new Error(String(err)),
      };
    }
  },

  async signInWithOtp({ email }: { email: string; options?: any }) {
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: new Error(json?.error || "Failed to send login link") };
      }
      return { data: json, error: null };
    } catch (err: any) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },

  async signInWithOAuth({ provider, options }: { provider: string; options?: any }) {
    // Redirect to OAuth endpoint
    if (typeof window !== "undefined") {
      window.location.href = `/api/public/oauth/${provider}/start?redirect_to=${encodeURIComponent(options?.redirectTo || window.location.origin)}`;
    }
    return { data: null, error: null };
  },

  async getSession() {
    const session = storage.getSession();
    return { data: { session }, error: null };
  },

  async getUser() {
    const session = storage.getSession();
    if (session?.user) {
      return { data: { user: session.user }, error: null };
    }

    const token = storage.getToken();
    if (!token) return { data: { user: null }, error: null };

    try {
      const res = await fetch("/api/auth/user", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.user) {
        storage.setSession(null);
        return { data: { user: null }, error: null };
      }
      return { data: { user: json.user }, error: null };
    } catch {
      return { data: { user: null }, error: null };
    }
  },

  /**
   * [SESSION-EXPIRY · Ahasanul] Renew the login if it is near its end (or
   * always, with force). False when the user has been signed out because it
   * can't be renewed. Calls made together share one request.
   */
  async keepSessionFresh(force = false): Promise<boolean> {
    const token = storage.getToken();
    if (!token) return false;
    const exp = tokenExpiry(token);
    if (!force && exp && exp - Date.now() > RENEW_BEFORE_MS) return true;
    renewing ??= (async () => {
      try {
        const res = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (json?.session?.access_token) {
            storage.setSession(json.session);
            emit("TOKEN_REFRESHED", json.session);
            return true;
          }
        }
        if (res.status === 401) {
          storage.setSession(null);
          emit("SIGNED_OUT", null);
          if (typeof window !== "undefined") {
            const { toast } = await import("sonner");
            // After the login page (and its toaster) is on screen.
            setTimeout(
              () => toast.error("Your login has expired. Please log in again.", { duration: 10_000 }),
              1500,
            );
          }
          return false;
        }
        // Server or network trouble: keep the login while it still works.
        return !exp || exp > Date.now();
      } catch {
        return !exp || exp > Date.now();
      } finally {
        renewing = null;
      }
    })();
    return renewing;
  },

  async signOut() {
    storage.setSession(null);
    listeners.forEach((cb) => {
      try {
        cb("SIGNED_OUT", null);
      } catch (e) {
        console.error("[auth] listener error", e);
      }
    });
    return { error: null };
  },

  onAuthStateChange(callback: AuthListener) {
    listeners.add(callback);

    // Initial check
    if (typeof window !== "undefined") {
      // [SESSION-EXPIRY · Ahasanul] An ended login is renewed (or cleared) first,
      // so pages never start with a token the server refuses.
      const token = storage.getToken();
      const exp = token ? tokenExpiry(token) : null;
      const expired = !!exp && exp <= Date.now();
      const ready = expired ? nativeAuth.keepSessionFresh() : Promise.resolve(true);
      if (!expired && token) void nativeAuth.keepSessionFresh();
      void ready.then(() => {
        try {
          callback("INITIAL_SESSION", storage.getSession());
        } catch (e) {
          console.error("[auth] initial session listener error", e);
        }
      });
    }

    return {
      data: {
        subscription: {
          unsubscribe: () => {
            listeners.delete(callback);
          },
        },
      },
    };
  },

  async resetPasswordForEmail(email: string, _options?: { redirectTo?: string }) {
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: new Error(json?.error || "Failed to send reset email") };
      }
      return { data: json, error: null };
    } catch (err: any) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },

  async updateUser({ password }: { password?: string }) {
    try {
      // Find token from URL search or hash
      let token = "";
      if (typeof window !== "undefined") {
        const searchParams = new URLSearchParams(window.location.search);
        token = searchParams.get("token") || "";
      }

      if (!token) {
        return { data: null, error: new Error("Missing password reset token") };
      }

      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: new Error(json?.error || "Failed to update password") };
      }
      return { data: json, error: null };
    } catch (err: any) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },

  async changePassword({
    currentPassword,
    newPassword,
  }: {
    currentPassword: string;
    newPassword: string;
  }) {
    try {
      const token = storage.getToken();
      if (!token) {
        return { data: null, error: new Error("You must be logged in to change your password") };
      }

      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { data: null, error: new Error(json?.error || "Failed to update password") };
      }

      return { data: json, error: null };
    } catch (err: any) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  },
};

export const orbit = {
  from: <T = any>(table: string) => new ClientQuery<T>(table),
  auth: nativeAuth,
  channel: (_name: string) => ({
    on: function (..._args: any[]) {
      return this;
    },
    subscribe: function (..._args: any[]) {
      return this;
    },
  }),
  removeChannel: (_channel?: any) => {},
  rpc: async (_name: string, _args: any = {}) => {
    return { data: null, error: null };
  },
  storage: {
    from: (_bucket: string) => ({
      upload: async () => ({
        data: null,
        error: new Error("Direct upload via server functions is recommended"),
      }),
      getPublicUrl: (path: string) => ({ data: { publicUrl: `/uploads/${path}` } }),
    }),
  },
};

export type OrbitClient<T = any> = any;
