import { createFileRoute } from '@tanstack/react-router';
import { OrbitQuery } from '@/lib/orbit-db.server';
import { getUserFromSessionToken } from '@/lib/auth.server';

export const Route = createFileRoute('/api/db/query')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const authHeader = request.headers.get('authorization');
          let user = null;
          if (authHeader?.startsWith('Bearer ')) {
            user = await getUserFromSessionToken(authHeader.slice(7));
          }

          const body = await request.json();
          const {
            table,
            operation = 'select',
            columns = '*',
            filters = [],
            orderBy,
            limit,
            offset,
            payload,
            onConflict,
            wantSingle,
            wantMaybeSingle,
          } = body || {};

          if (!table) {
            return new Response(JSON.stringify({ error: 'Table name is required' }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          const q = new OrbitQuery(table);
          if (columns) q.select(columns);

          if (Array.isArray(filters)) {
            for (const f of filters) {
              if (f.operator === '=') q.eq(f.column, f.value);
              else if (f.operator === '!=') q.neq(f.column, f.value);
              else if (f.operator === '>') q.gt(f.column, f.value);
              else if (f.operator === '>=') q.gte(f.column, f.value);
              else if (f.operator === '<') q.lt(f.column, f.value);
              else if (f.operator === '<=') q.lte(f.column, f.value);
              else if (f.operator === 'LIKE') q.like(f.column, f.value);
              else if (f.operator === 'ILIKE') q.ilike(f.column, f.value);
              else if (f.operator === 'IS') q.is(f.column, f.value);
              else if (f.operator === 'IN') q.in(f.column, f.value);
            }
          }

          if (orderBy) {
            q.order(orderBy.column, { ascending: orderBy.ascending });
          }

          if (limit !== undefined) q.limit(limit);
          if (offset !== undefined && limit !== undefined) q.range(offset, offset + limit - 1);

          if (wantSingle) q.single();
          if (wantMaybeSingle) q.maybeSingle();

          if (operation === 'insert') q.insert(payload);
          else if (operation === 'update') q.update(payload);
          else if (operation === 'upsert') q.upsert(payload, { onConflict });
          else if (operation === 'delete') q.delete();

          const result = await q.execute();

          if (result.error) {
            return new Response(JSON.stringify({ error: result.error.message }), {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            });
          }

          return new Response(JSON.stringify({ data: result.data, count: result.count }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        } catch (err: any) {
          return new Response(JSON.stringify({ error: err?.message || 'Database query error' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      },
    },
  },
});
