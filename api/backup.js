// Backups of the whole plan for the Marsons planning app.
// Nightly: Vercel Cron calls GET /api/backup?op=cron (see vercel.json) -> snapshot saved to private Blob storage.
// GET  ?op=status   (signed in)            -> { last, count }
// GET  ?op=list     (Head / owner / Mgmt)  -> { backups }
// GET  ?op=open&id= (Head / owner / Mgmt)  -> { url }  short-lived download link
// POST ?op=run      (Head / owner)         -> snapshot now
// POST ?op=restore {id} (Head / owner)     -> the backup becomes the newest version (nothing is lost: the version before it stays in history)
const { put, get, del, issueSignedToken, presignUrl } = require('@vercel/blob');
const L = require('./_lib');
const KEEP_DAYS = 120;

async function snapshot(kind, by) {
  const sql = L.sql; const r = await sql`SELECT version, data, saved_at FROM plan WHERE id = 1`;
  if (!r.length) return null;
  const { version, data, saved_at } = r[0];
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
  const path = `${L.BLOB_PREFIX}backups/plan-${stamp}-v${version}.json`;
  const body = JSON.stringify({ app: 'marsons-prodplan', version, savedAt: saved_at, backedUpAt: new Date().toISOString(), kind, data });
  await put(path, body, { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true });
  const row = await sql`INSERT INTO backups (path, version, bytes, kind, created_by) VALUES (${path}, ${version}, ${Buffer.byteLength(body)}, ${kind}, ${by || null}) RETURNING id, path, version, bytes, kind, created_at`;
  // prune: keep everything for KEEP_DAYS, manual backups forever
  const old = await sql`SELECT id, path FROM backups WHERE kind = 'nightly' AND created_at < now() - make_interval(days => ${KEEP_DAYS})`;
  for (const o of old) { try { await del(o.path); } catch (e) {} await sql`DELETE FROM backups WHERE id = ${o.id}`; }
  return row[0];
}

module.exports = async (req, res) => {
  try {
    await L.setup();
    const q = req.query || {}, op = q.op || 'status', sql = L.sql;
    if (op === 'cron') {
      // Vercel sends "Authorization: Bearer <CRON_SECRET>" when CRON_SECRET is set. Without it the call is refused.
      const secret = process.env.CRON_SECRET; const auth = req.headers.authorization || '';
      if (!secret) { console.error('backup cron refused: CRON_SECRET is not set'); return L.send(res, 503, { error: 'CRON_SECRET is not set.' }); }
      if (auth !== 'Bearer ' + secret) return L.send(res, 401, { error: 'Only the scheduler can call this.' });
      try { const b = await snapshot('nightly', 'scheduler'); console.log('backup cron ok', b && b.version); return L.send(res, 200, { ok: true, version: b && b.version }); }
      catch (e) { console.error('backup cron failed', e && e.message); throw e; }
    }
    const user = await L.currentUser(req);
    if (!user) return L.send(res, 401, { error: 'Not signed in' });
    const head = user.is_admin || user.role === 'pm', viewer = head || user.role === 'mgmt';
    if (op === 'status') {
      const last = await sql`SELECT id, version, kind, created_at FROM backups ORDER BY id DESC LIMIT 1`; const n = await sql`SELECT count(*)::int AS n FROM backups`;
      const ageH = last[0] ? (Date.now() - new Date(last[0].created_at).getTime()) / 3600000 : null;
      return L.send(res, 200, { last: last[0] || null, count: n[0].n, ageHours: ageH, stale: ageH == null || ageH > 26, preview: L.IS_PREVIEW });
    }
    if (!viewer) return L.send(res, 403, { error: 'Only the Production Head and Management can see backups.' });
    if (op === 'list') { const rows = await sql`SELECT id, version, bytes, kind, created_at, created_by FROM backups ORDER BY id DESC LIMIT 200`; return L.send(res, 200, { backups: rows }); }
    if (op === 'open') {
      const row = (await sql`SELECT path FROM backups WHERE id = ${+q.id || 0}`)[0]; if (!row) return L.send(res, 404, { error: 'No such backup' });
      const token = await issueSignedToken({ pathname: row.path, operations: ['get'], validUntil: Date.now() + 10 * 60 * 1000 });
      const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname: row.path, access: 'private', validUntil: Date.now() + 10 * 60 * 1000 });
      return L.send(res, 200, { url: presignedUrl });
    }
    if (!head) return L.send(res, 403, { error: 'Only the Production Head can run or restore backups.' });
    if (op === 'run' && req.method === 'POST') { const b = await snapshot('manual', user.name); return b ? L.send(res, 200, { backup: b }) : L.send(res, 400, { error: 'Nothing to back up yet.' }); }
    if (op === 'import' && req.method === 'POST') {
      // Load a plan file (a downloaded backup) as the newest version. A backup of the current plan is taken first.
      const body = await L.readBody(req); const snap = body && body.file; const data = snap && (snap.data || snap);
      if (!data || !Array.isArray(data.orders) || !Array.isArray(data.plans)) return L.send(res, 400, { error: 'That file is not a plan backup.' });
      await snapshot('before-restore', user.name);
      data.history = [{ t: new Date().toISOString(), who: L.who(user), what: 'Restored the plan from a backup file' + (snap.backedUpAt ? ' of ' + String(snap.backedUpAt).slice(0, 16).replace('T', ' ') + ' UTC' : '') }, ...(data.history || [])];
      const json = JSON.stringify(data); const cur = await sql`SELECT version FROM plan WHERE id = 1`;
      const up = cur.length ? await sql`UPDATE plan SET data = ${json}::jsonb, version = version + 1, saved_at = now() WHERE id = 1 RETURNING version` : await sql`INSERT INTO plan (id, version, data) VALUES (1, 1, ${json}::jsonb) RETURNING version`;
      await sql`INSERT INTO plan_history (version, data, who) VALUES (${up[0].version}, ${json}::jsonb, ${L.who(user)})`;
      return L.send(res, 200, { ok: true, version: up[0].version });
    }
    if (op === 'restore' && req.method === 'POST') {
      const body = await L.readBody(req); const row = (await sql`SELECT * FROM backups WHERE id = ${+body.id || 0}`)[0]; if (!row) return L.send(res, 404, { error: 'No such backup' });
      const g = await get(row.path, { access: 'private', useCache: false }); if (!g || !g.stream) return L.send(res, 404, { error: 'Backup file is missing.' });
      const txt = await new Response(g.stream).text(); const snap = JSON.parse(txt); const data = snap.data;
      if (!data || !Array.isArray(data.orders) || !Array.isArray(data.plans)) return L.send(res, 400, { error: 'Backup file is not a valid plan.' });
      await snapshot('before-restore', user.name);
      data.history = [{ t: new Date().toISOString(), who: L.who(user), what: 'Restored the plan from the backup of ' + new Date(row.created_at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC (version ' + row.version + ')' }, ...(data.history || [])];
      const json = JSON.stringify(data);
      const up = await sql`UPDATE plan SET data = ${json}::jsonb, version = version + 1, saved_at = now() WHERE id = 1 RETURNING version`;
      await sql`INSERT INTO plan_history (version, data, who) VALUES (${up[0].version}, ${json}::jsonb, ${L.who(user)})`;
      return L.send(res, 200, { ok: true, version: up[0].version });
    }
    return L.send(res, 405, { error: 'Unknown operation' });
  } catch (e) {
    return L.send(res, 500, { error: 'Server error', detail: String(e && e.message || e).slice(0, 300) });
  }
};
