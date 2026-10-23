/**
 * Native PostgreSQL Query Engine for Orbit Chatbot.
 * Executes direct parameterized SQL queries over node-postgres connection pool.
 */
import { sql, pool } from './db.server';

export interface QueryResultWrapper<T = any> {
  data: T | null;
  error: Error | null;
  count?: number | null;
}

interface Filter {
  column: string;
  operator: '=' | '!=' | '>' | '>=' | '<' | '<=' | 'LIKE' | 'ILIKE' | 'IS' | 'IS NOT' | 'IN';
  value: any;
}

export class OrbitQuery<T = any> implements PromiseLike<QueryResultWrapper<T>> {
  private tableName: string;
  private operation: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private selectedColumns = '*';
  private filters: Filter[] = [];
  private orderColumn?: string;
  private isAscending = true;
  private limitNum?: number;
  private offsetNum?: number;
  private payload: any = null;
  private onConflictColumn?: string;
  private wantSingle = false;
  private wantMaybeSingle = false;

  constructor(table: string) {
    this.tableName = table;
  }

  select(columns = '*'): this {
    this.selectedColumns = columns;
    return this;
  }

  eq(column: string, value: any): this {
    this.filters.push({ column, operator: '=', value });
    return this;
  }

  neq(column: string, value: any): this {
    this.filters.push({ column, operator: '!=', value });
    return this;
  }

  gt(column: string, value: any): this {
    this.filters.push({ column, operator: '>', value });
    return this;
  }

  gte(column: string, value: any): this {
    this.filters.push({ column, operator: '>=', value });
    return this;
  }

  lt(column: string, value: any): this {
    this.filters.push({ column, operator: '<', value });
    return this;
  }

  lte(column: string, value: any): this {
    this.filters.push({ column, operator: '<=', value });
    return this;
  }

  like(column: string, pattern: string): this {
    this.filters.push({ column, operator: 'LIKE', value: pattern });
    return this;
  }

  ilike(column: string, pattern: string): this {
    this.filters.push({ column, operator: 'ILIKE', value: pattern });
    return this;
  }

  is(column: string, value: any): this {
    if (value === null) {
      this.filters.push({ column, operator: 'IS', value: null });
    } else {
      this.filters.push({ column, operator: '=', value });
    }
    return this;
  }

  not(column: string, operator: string, value: any): this {
    if (operator === 'is' && value === null) {
      this.filters.push({ column, operator: 'IS NOT', value: null });
    } else if (operator === 'eq') {
      this.filters.push({ column, operator: '!=', value });
    } else {
      this.filters.push({ column, operator: '!=', value });
    }
    return this;
  }

  in(column: string, values: any[]): this {
    this.filters.push({ column, operator: 'IN', value: values });
    return this;
  }

  contains(column: string, value: any): this {
    this.filters.push({
      column,
      operator: '@>',
      value: typeof value === 'object' && value !== null ? JSON.stringify(value) : value,
    });
    return this;
  }

  order(column: string, options: { ascending?: boolean } = {}): this {
    this.orderColumn = column;
    this.isAscending = options.ascending !== false;
    return this;
  }

  limit(count: number): this {
    this.limitNum = count;
    return this;
  }

  range(from: number, to: number): this {
    this.offsetNum = from;
    this.limitNum = Math.max(0, to - from + 1);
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
    this.operation = 'insert';
    this.payload = values;
    return this;
  }

  update(values: any): this {
    this.operation = 'update';
    this.payload = values;
    return this;
  }

  upsert(values: any, options: { onConflict?: string } = {}): this {
    this.operation = 'upsert';
    this.payload = values;
    if (options.onConflict) this.onConflictColumn = options.onConflict;
    return this;
  }

  delete(): this {
    this.operation = 'delete';
    return this;
  }

  async execute(): Promise<QueryResultWrapper<T>> {
    try {
      const sanitizedTable = sanitizeIdentifier(this.tableName);

      if (this.operation === 'select') {
        return await this.executeSelect(sanitizedTable);
      }
      if (this.operation === 'insert') {
        return await this.executeInsert(sanitizedTable);
      }
      if (this.operation === 'update') {
        return await this.executeUpdate(sanitizedTable);
      }
      if (this.operation === 'upsert') {
        return await this.executeUpsert(sanitizedTable);
      }
      if (this.operation === 'delete') {
        return await this.executeDelete(sanitizedTable);
      }

      throw new Error(`Unsupported operation: ${this.operation}`);
    } catch (err: any) {
      console.error(`[orbit-db.server] Query execution failed on ${this.tableName}:`, err?.message || err);
      return { data: null, error: err instanceof Error ? err : new Error(String(err)), count: null };
    }
  }

  private async executeSelect(table: string): Promise<QueryResultWrapper<T>> {
    const params: any[] = [];
    const whereParts: string[] = [];

    this.buildWhere(whereParts, params);

    // Normalize selected columns
    let cols = this.selectedColumns.trim();
    if (!cols || cols === '*') {
      cols = '*';
    } else {
      // Split by commas taking parentheses into account
      const rawCols: string[] = [];
      let current = '';
      let depth = 0;
      for (let i = 0; i < cols.length; i++) {
        const char = cols[i];
        if (char === '(') depth++;
        else if (char === ')') depth = Math.max(0, depth - 1);
        else if (char === ',' && depth === 0) {
          if (current.trim()) rawCols.push(current.trim());
          current = '';
          continue;
        }
        current += char;
      }
      if (current.trim()) rawCols.push(current.trim());

      cols = rawCols
        .map((c) => {
          const relMatch = c.match(/^(?:([a-zA-Z0-9_]+):)?([a-zA-Z0-9_]+)\((.*?)\)$/);
          if (relMatch) {
            const [, explicitAlias, relTable, innerCols] = relMatch;
            const alias = explicitAlias || relTable;
            let fk = `${alias}_id`;
            if (this.tableName === 'workspace_members' || this.tableName === 'integrations') {
              fk = 'workspace_id';
            } else if (relTable === 'catalog_categories') {
              fk = 'category_id';
            } else if (!explicitAlias && relTable.endsWith('s')) {
              fk = `${relTable.slice(0, -1)}_id`;
            }
            const selectedFields = innerCols.trim() || '*';
            return `(SELECT row_to_json(_sub) FROM (SELECT ${selectedFields} FROM "public"."${relTable}" WHERE "public"."${relTable}"."id" = "${this.tableName}"."${fk}") _sub) AS "${alias}"`;
          }
          return c.includes('(') || c.includes('*') ? c : sanitizeIdentifier(c);
        })
        .join(', ');
    }

    let queryText = `SELECT ${cols} FROM ${table}`;
    if (whereParts.length > 0) {
      queryText += ` WHERE ${whereParts.join(' AND ')}`;
    }

    if (this.orderColumn) {
      const orderCol = sanitizeIdentifier(this.orderColumn);
      queryText += ` ORDER BY ${orderCol} ${this.isAscending ? 'ASC' : 'DESC'}`;
    }

    if (this.limitNum !== undefined) {
      params.push(this.limitNum);
      queryText += ` LIMIT $${params.length}`;
    }

    if (this.offsetNum !== undefined) {
      params.push(this.offsetNum);
      queryText += ` OFFSET $${params.length}`;
    }

    const res = await sql(queryText, params);

    if (this.wantSingle) {
      if (res.rows.length === 0) {
        return { data: null, error: new Error('JSON object requested, multiple (or no) rows returned'), count: 0 };
      }
      return { data: res.rows[0] as unknown as T, error: null, count: 1 };
    }

    if (this.wantMaybeSingle) {
      return { data: (res.rows[0] ?? null) as unknown as T, error: null, count: res.rows.length };
    }

    return { data: res.rows as unknown as T, error: null, count: res.rowCount };
  }

  private async executeInsert(table: string): Promise<QueryResultWrapper<T>> {
    const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
    if (rows.length === 0) return { data: [] as unknown as T, error: null, count: 0 };

    const keys = Object.keys(rows[0]);
    const quotedCols = keys.map(sanitizeIdentifier).join(', ');

    const params: any[] = [];
    const valuesRows: string[] = [];

    for (const row of rows) {
      const valPlaceholders: string[] = [];
      for (const k of keys) {
        params.push(serializeParam(row[k], k));
        valPlaceholders.push(`$${params.length}`);
      }
      valuesRows.push(`(${valPlaceholders.join(', ')})`);
    }

    const queryText = `INSERT INTO ${table} (${quotedCols}) VALUES ${valuesRows.join(', ')} RETURNING *`;
    const res = await sql(queryText, params);

    const resultData = Array.isArray(this.payload) ? res.rows : (res.rows[0] ?? null);
    return { data: resultData as unknown as T, error: null, count: res.rowCount };
  }

  private async executeUpdate(table: string): Promise<QueryResultWrapper<T>> {
    const keys = Object.keys(this.payload || {});
    if (keys.length === 0) {
      return { data: null, error: new Error('Update requires at least one column'), count: 0 };
    }

    const params: any[] = [];
    const setClauses: string[] = [];

    for (const k of keys) {
      params.push(serializeParam(this.payload[k], k));
      setClauses.push(`${sanitizeIdentifier(k)} = $${params.length}`);
    }

    const whereParts: string[] = [];
    this.buildWhere(whereParts, params);

    let queryText = `UPDATE ${table} SET ${setClauses.join(', ')}`;
    if (whereParts.length > 0) {
      queryText += ` WHERE ${whereParts.join(' AND ')}`;
    } else {
      throw new Error('Update statement without where filter is prohibited');
    }

    queryText += ' RETURNING *';
    const res = await sql(queryText, params);

    const resultData = this.wantSingle || this.wantMaybeSingle ? (res.rows[0] ?? null) : res.rows;
    return { data: resultData as unknown as T, error: null, count: res.rowCount };
  }

  private async executeUpsert(table: string): Promise<QueryResultWrapper<T>> {
    const rows = Array.isArray(this.payload) ? this.payload : [this.payload];
    if (rows.length === 0) return { data: [] as unknown as T, error: null, count: 0 };

    const keys = Object.keys(rows[0]);
    const quotedCols = keys.map(sanitizeIdentifier).join(', ');

    // Support single or composite conflict columns (e.g. "workspace_id,provider,external_account_id")
    const rawConflict = (this.onConflictColumn || 'id').trim();
    const conflictColsArray = rawConflict
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const conflictCol = conflictColsArray.map(sanitizeIdentifier).join(', ');
    const conflictSet = new Set(conflictColsArray);

    const updateCols = keys
      .filter((k) => !conflictSet.has(k))
      .map((k) => `${sanitizeIdentifier(k)} = EXCLUDED.${sanitizeIdentifier(k)}`)
      .join(', ');

    const params: any[] = [];
    const valuesRows: string[] = [];

    for (const row of rows) {
      const valPlaceholders: string[] = [];
      for (const k of keys) {
        params.push(serializeParam(row[k], k));
        valPlaceholders.push(`$${params.length}`);
      }
      valuesRows.push(`(${valPlaceholders.join(', ')})`);
    }

    const doUpdate = updateCols.length > 0 ? `DO UPDATE SET ${updateCols}` : 'DO NOTHING';
    const queryText = `INSERT INTO ${table} (${quotedCols}) VALUES ${valuesRows.join(', ')} ON CONFLICT (${conflictCol}) ${doUpdate} RETURNING *`;

    const res = await sql(queryText, params);
    let resultData: any;
    if (this.wantSingle) {
      if (res.rows.length === 0) {
        return { data: null, error: new Error('JSON object requested, multiple (or no) rows returned'), count: 0 };
      }
      resultData = res.rows[0];
    } else if (this.wantMaybeSingle) {
      resultData = res.rows[0] ?? null;
    } else {
      resultData = Array.isArray(this.payload) ? res.rows : (res.rows[0] ?? null);
    }
    return { data: resultData as unknown as T, error: null, count: res.rowCount };
  }

  private async executeDelete(table: string): Promise<QueryResultWrapper<T>> {
    const params: any[] = [];
    const whereParts: string[] = [];
    this.buildWhere(whereParts, params);

    let queryText = `DELETE FROM ${table}`;
    if (whereParts.length > 0) {
      queryText += ` WHERE ${whereParts.join(' AND ')}`;
    } else {
      throw new Error('Delete statement without where filter is prohibited');
    }

    queryText += ' RETURNING *';
    const res = await sql(queryText, params);

    const resultData = this.wantSingle || this.wantMaybeSingle ? (res.rows[0] ?? null) : res.rows;
    return { data: resultData as unknown as T, error: null, count: res.rowCount };
  }

  private buildWhere(whereParts: string[], params: any[]): void {
    for (const filter of this.filters) {
      const col = sanitizeIdentifier(filter.column);
      if (filter.operator === 'IS') {
        whereParts.push(`${col} IS NULL`);
      } else if (filter.operator === 'IS NOT') {
        whereParts.push(`${col} IS NOT NULL`);
      } else if (filter.operator === 'IN') {
        const arr = Array.isArray(filter.value) ? filter.value : [filter.value];
        if (arr.length === 0) {
          whereParts.push('FALSE');
        } else {
          const inPlaceholders = arr.map((v) => {
            params.push(v);
            return `$${params.length}`;
          });
          whereParts.push(`${col} IN (${inPlaceholders.join(', ')})`);
        }
      } else if (filter.operator === '@>') {
        params.push(filter.value);
        whereParts.push(`${col} @> $${params.length}::jsonb`);
      } else {
        params.push(filter.value);
        whereParts.push(`${col} ${filter.operator} $${params.length}`);
      }
    }
  }

  then<TResult1 = QueryResultWrapper<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResultWrapper<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

function sanitizeIdentifier(name: string): string {
  if (!/^[a-zA-Z0-9_.]+$/.test(name)) {
    throw new Error(`Invalid SQL identifier: ${name}`);
  }
  // Support schema.table format (e.g. auth.users or public.profiles)
  if (name.includes('.')) {
    return name
      .split('.')
      .map((part) => `"${part}"`)
      .join('.');
  }
  return `"${name}"`;
}

function serializeParam(val: any, colName?: string): any {
  if (val === undefined) return null;
  if (val !== null && typeof val === 'object') {
    if (val instanceof Date || Buffer.isBuffer(val)) return val;
    if (Array.isArray(val)) {
      const hasComplex = val.some((item) => item !== null && typeof item === 'object');
      if (
        hasComplex ||
        colName === 'attachments' ||
        colName === 'tools' ||
        colName === 'features' ||
        colName === 'items' ||
        colName === 'media' ||
        colName === 'deliverables' ||
        colName === 'variants'
      ) {
        return JSON.stringify(val);
      }
      return val;
    }
    return JSON.stringify(val);
  }
  return val;
}

let cachedSuperAdminId: string | null = null;
let lastSuperAdminLookup = 0;

async function getDefaultSuperAdminId(): Promise<string | null> {
  const now = Date.now();
  if (cachedSuperAdminId && now - lastSuperAdminLookup < 60_000) {
    return cachedSuperAdminId;
  }
  try {
    const res = await pool.query<{ user_id: string }>(
      "SELECT user_id FROM public.platform_admins WHERE role = 'super_admin' LIMIT 1"
    );
    if (res.rows.length > 0) {
      cachedSuperAdminId = res.rows[0].user_id;
      lastSuperAdminLookup = now;
      return cachedSuperAdminId;
    }
  } catch (e) {
    console.warn('[orbit-db.server] Failed to query default super admin ID:', e);
  }
  return null;
}

export function createOrbitQueryClient(userId?: string) {
  return {
    from: <T = any>(table: string) => new OrbitQuery<T>(table),
    rpc: async (functionName: string, args: Record<string, any> = {}): Promise<QueryResultWrapper> => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        let effectiveUid = userId;
        if (!effectiveUid) {
          effectiveUid = (await getDefaultSuperAdminId()) ?? undefined;
        }

        if (effectiveUid) {
          await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [effectiveUid]);
        }

        const keys = Object.keys(args);
        const params: any[] = [];
        const placeholders: string[] = [];

        for (const k of keys) {
          const val = args[k];
          if (val === undefined) {
            params.push(null);
          } else if (val !== null && typeof val === 'object') {
            if (val instanceof Date || Buffer.isBuffer(val)) {
              params.push(val);
            } else if (Array.isArray(val)) {
              const hasComplex = val.some((item) => item !== null && typeof item === 'object');
              if (hasComplex || k.includes('json') || k.includes('chat_agents')) {
                params.push(JSON.stringify(val));
              } else {
                params.push(val);
              }
            } else {
              params.push(JSON.stringify(val));
            }
          } else {
            params.push(val);
          }
          placeholders.push(`$${params.length}`);
        }

        const queryText = `SELECT * FROM ${sanitizeIdentifier(functionName)}(${placeholders.join(', ')})`;
        const res = await client.query(queryText, params);
        await client.query('COMMIT');

        let resultData: any = res.rows;
        if (
          res.rows.length === 1 &&
          Object.keys(res.rows[0]).length === 1 &&
          Object.prototype.hasOwnProperty.call(res.rows[0], functionName)
        ) {
          resultData = res.rows[0][functionName];
        }

        return { data: resultData, error: null };
      } catch (err: any) {
        await client.query('ROLLBACK').catch(() => {});
        console.error(`[orbit-db.server] RPC call ${functionName} failed:`, err?.message || err);
        return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
      } finally {
        client.release();
      }
    },
  };
}
