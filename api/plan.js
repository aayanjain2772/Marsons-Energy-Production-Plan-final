// Shared plan storage for the Marsons Production Planning app.
// GET  /api/plan            -> { version, data, savedAt }
// PUT  /api/plan            body { version, data } -> { version } | 409 { version }
// GET  /api/plan?history=1  -> list of saved versions (backup / undo)
// GET  /api/plan?version=N  -> that saved version's data
// If PLAN_KEY is set in Vercel, every request must send header X-Plan-Key with that value.
const { neon } = require('@neondatabase/serverless');

const url = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || process.env.NEON_POSTGRES_URL || process.env.POSTGRES_URL;
const sql = url ? neon(url) : null;
let ready = null;

function setup() {
  if (!ready) ready = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS plan (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS plan_history (id bigserial PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(), who text)`;
    await sql`CREATE INDEX IF NOT EXISTS plan_history_saved ON plan_history (saved_at)`;
  })().catch(e => { ready = null; throw e; });
  return ready;
}

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

module.exports = async (req, res) => {
  try {
    if (!sql) return send(res, 500, { error: 'Database is not connected (NEON_DATABASE_URL missing).' });
    const key = (process.env.PLAN_KEY || '').trim();
    if (key && (req.headers['x-plan-key'] || '').trim() !== key) return send(res, 401, { error: 'Wrong data key' });
    await setup();

    if (req.method === 'GET') {
      const q = req.query || {};
      if (q.history) {
        const rows = await sql`SELECT version, saved_at, who, length(data::text) AS bytes FROM plan_history ORDER BY id DESC LIMIT 500`;
        return send(res, 200, { history: rows });
      }
      if (q.version) {
        const rows = await sql`SELECT version, data, saved_at FROM plan_history WHERE version = ${+q.version} ORDER BY id DESC LIMIT 1`;
        return rows.length ? send(res, 200, rows[0]) : send(res, 404, { error: 'No such version' });
      }
      const rows = await sql`SELECT version, data, saved_at FROM plan WHERE id = 1`;
      if (!rows.length) return send(res, 200, { version: 0, data: null });
      return send(res, 200, { version: rows[0].version, data: rows[0].data, savedAt: rows[0].saved_at });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = await readBody(req);
      const base = +body.version || 0, data = body.data;
      if (!data || typeof data !== 'object' || !Array.isArray(data.orders) || !Array.isArray(data.plans)) return send(res, 400, { error: 'Not a valid plan' });
      const json = JSON.stringify(data);
      let rows = await sql`UPDATE plan SET data = ${json}::jsonb, version = version + 1, saved_at = now() WHERE id = 1 AND version = ${base} RETURNING version`;
      if (!rows.length && base === 0) rows = await sql`INSERT INTO plan (id, version, data) VALUES (1, 1, ${json}::jsonb) ON CONFLICT (id) DO NOTHING RETURNING version`;
      if (!rows.length) {
        const cur = await sql`SELECT version FROM plan WHERE id = 1`;
        return send(res, 409, { error: 'Someone else saved first', version: cur.length ? cur[0].version : 0 });
      }
      const v = rows[0].version;
      const who = ((data.history || [])[0] || {}).who || null;
      await sql`INSERT INTO plan_history (version, data, who) VALUES (${v}, ${json}::jsonb, ${who})`;
      // Keep every version for 30 days, then one per day forever.
      if (v % 50 === 0) await sql`DELETE FROM plan_history WHERE saved_at < now() - interval '30 days' AND id NOT IN (SELECT DISTINCT ON (saved_at::date) id FROM plan_history ORDER BY saved_at::date, saved_at DESC)`;
      return send(res, 200, { version: v });
    }

    res.setHeader('Allow', 'GET, PUT');
    return send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    return send(res, 500, { error: 'Server error', detail: String(e && e.message || e).slice(0, 300) });
  }
};
