// Shared plan storage for the Marsons Production Planning app. Needs a signed-in user (see api/auth).
// GET  /api/plan            -> { version, data, savedAt }
// GET  /api/plan?v=1        -> { version, savedAt }          cheap check used for live updates
// PUT  /api/plan            body { version, data } -> { version } | 409 { version } | 403 { error }
// GET  /api/plan?history=1  -> list of saved versions;  GET /api/plan?version=N -> that version (Production Head / owner)
const L = require('./_lib');
const DEPT_NAMES = { lv: 'LV Winding', hv: 'HV Winding', core: 'Core Assembly', cca: 'CCA', tankf: 'Tank Fabrication', tank: 'Tank Up', oven: 'Ovening', test: 'Testing', disp: 'Dispatch' };
const deptName = (data, k) => (data && data.customDepts && data.customDepts[k] && (data.customDepts[k].name || data.customDepts[k])) || DEPT_NAMES[k] || k;
// Postgres jsonb re-orders object keys, so compare with keys sorted.
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x === undefined ? null : x);
const same = (a, b) => canon(a) === canon(b);

// What each role may change. Production Head and the owner may change anything.
// Work that has started (Start or Done recorded) may never be deleted, only cancelled with a reason.
function startedPlans(data) { const ov = (data && data.overrides) || {}, out = new Set(); Object.keys(ov).forEach(k => { const o = ov[k]; if (o && (o.aStart || o.done)) out.add(k.split('|')[0]); }); return out; }
// The sales plan belongs to the sales department: production may not change, add or delete its orders.
// Production may accept a cancellation (status), attach documents, and add its own orders (marked src: 'prod').
const SALES_FIELDS = ['cust', 'rating', 'qty', 'pri', 'delivery', 'kv', 'month', 'utility', 'epc', 'type', 'material', 'phase', 'bis', 'poNo', 'poDate'];
function salesPlanFrozen(cur, next) {
  const A = new Map(((cur || {}).orders || []).map(o => [o.id, o])), B = new Map(((next || {}).orders || []).map(o => [o.id, o]));
  for (const [id, a] of A) { if (a.src === 'prod') continue; const b = B.get(id);
    if (!b) return 'Orders in the sales plan are removed by the sales department, not by production.';
    if (b.src === 'prod') { if (/added by production/i.test(a.remarks || '')) continue; return 'A sales order cannot be marked as added by production.'; }
    for (const k of SALES_FIELDS) if (!same(a[k], b[k])) return 'The sales plan is frozen for production. Ask the sales department to change ' + k + ' on ' + (a.cust || 'this order') + '.'; }
  for (const [id, b] of B) if (!A.has(id) && b.src !== 'prod') return 'Orders added by production are marked “Added by production head”.';
  return '';
}
function checkChange(user, cur, next) {
  if (user.is_admin || user.role === 'pm') {
    const started = startedPlans(cur), nextIds = new Set(((next || {}).plans || []).map(p => p.id));
    for (const id of started) if (!nextIds.has(id)) return 'Work on this order has started. Cancel it with a reason instead of deleting it.';
    if (user.role === 'pm') { const e = salesPlanFrozen(cur, next); if (e) return e; }
    return '';
  }
  if (user.role === 'mgmt') return 'Management accounts can view the plan but not change it.';
  if (user.role === 'view') return 'View-only accounts can see the plan but not change it.';
  const keys = new Set([...Object.keys(cur || {}), ...Object.keys(next || {})]);
  const changed = [...keys].filter(k => k !== 'history' && !same((cur || {})[k], (next || {})[k]));
  if (user.role === 'sales') {
    const monthsOnly = () => { const a = { ...(cur.settings || {}) }, b = { ...(next.settings || {}) }; delete a.extraMonths; delete b.extraMonths; return same(a, b); };
    const bad = changed.filter(k => k !== 'orders' && k !== 'plans' && !(k === 'settings' && monthsOnly())); if (bad.length) return 'Sales accounts can only change orders.';
    if (changed.includes('plans')) return 'Sales accounts cannot change the production plan. Production accepts Sales changes.';
    for (const a of cur.orders || []) { if (a.src !== 'prod') continue; const b = (next.orders || []).find(x => x.id === a.id); if (!b || !same(a, b)) return 'Orders added by the production head are managed in Production Inputs.'; }
    // A planned order cannot be removed by Sales: request cancellation instead.
    const plannedIds = new Set((cur.plans || []).map(p => p.orderId)), nextOrders = new Set((next.orders || []).map(o => o.id));
    for (const id of plannedIds) if ((cur.orders || []).some(o => o.id === id) && !nextOrders.has(id)) return 'This order is in the production plan. Request cancellation instead of deleting it.';
    // Sales cannot mark an order Cancelled themselves once it is planned.
    for (const o of next.orders || []) { const was = (cur.orders || []).find(x => x.id === o.id); if (was && plannedIds.has(o.id) && o.status === 'Cancelled' && was.status !== 'Cancelled') return 'Production accepts cancellations.'; }
    return '';
  }
  if (user.role === 'dept') {
    const bad = changed.filter(k => k !== 'overrides'); if (bad.length) return 'Supervisor accounts can only record Start, Done and delays.';
    const A = cur.overrides || {}, B = next.overrides || {};
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      if (same(A[k], B[k])) continue;
      const [pid, , stage] = k.split('|'); const plan = (next.plans || []).find(p => p.id === pid) || (cur.plans || []).find(p => p.id === pid);
      const st = plan && (plan.stages || []).find(s => s.key === stage);
      const mine = String(user.dept || '').split(',').map(x => x.trim()).filter(Boolean);
      if (!st || !mine.includes(st.dept)) return 'You can only update ' + mine.map(k => deptName(next, k)).join(', ') + ' work.';
    }
    return '';
  }
  return 'This account cannot change the plan.';
}

// History is append-only from the app; new entries are stamped with the real signed-in user.
function stampHistory(user, cur, next) {
  const seen = new Set(((cur && cur.history) || []).map(h => canon([h.t, h.what])));
  const by = L.who(user, deptName(next, user.dept));
  (next.history || []).forEach(h => { if (h && !seen.has(canon([h.t, h.what]))) h.who = by; });
}

module.exports = async (req, res) => {
  try {
    await L.setup();
    const user = await L.currentUser(req);
    if (!user) return L.send(res, 401, { error: 'Not signed in' });
    const sql = L.sql, q = req.query || {};

    if (req.method === 'GET') {
      if (q.v) { const r = await sql`SELECT version, saved_at FROM plan WHERE id = 1`; return L.send(res, 200, r.length ? { version: r[0].version, savedAt: r[0].saved_at } : { version: 0 }); }
      if (q.history || q.version) {
        if (!(user.is_admin || user.role === 'pm')) return L.send(res, 403, { error: 'Only the Production Head can open old versions.' });
        if (q.history) { const rows = await sql`SELECT version, saved_at, who, length(data::text) AS bytes FROM plan_history ORDER BY id DESC LIMIT 500`; return L.send(res, 200, { history: rows }); }
        const rows = await sql`SELECT version, data, saved_at FROM plan_history WHERE version = ${+q.version} ORDER BY id DESC LIMIT 1`;
        return rows.length ? L.send(res, 200, rows[0]) : L.send(res, 404, { error: 'No such version' });
      }
      const rows = await sql`SELECT version, data, saved_at FROM plan WHERE id = 1`;
      if (!rows.length) return L.send(res, 200, { version: 0, data: null });
      return L.send(res, 200, { version: rows[0].version, data: rows[0].data, savedAt: rows[0].saved_at });
    }

    if (req.method === 'PUT' || req.method === 'POST') {
      const body = await L.readBody(req);
      const base = +body.version || 0, data = body.data;
      if (!data || typeof data !== 'object' || !Array.isArray(data.orders) || !Array.isArray(data.plans)) return L.send(res, 400, { error: 'Not a valid plan' });
      const curRows = await sql`SELECT version, data FROM plan WHERE id = 1`; const cur = curRows[0];
      if (cur && cur.version !== base) return L.send(res, 409, { error: 'Someone else saved first', version: cur.version });
      if (!cur && base !== 0) return L.send(res, 409, { error: 'Someone else saved first', version: 0 });
      if (!cur && !(user.is_admin || user.role === 'pm')) return L.send(res, 403, { error: 'The Production Head has to open the plan first.' });
      if (cur) { const why = checkChange(user, cur.data, data); if (why) return L.send(res, 403, { error: why, version: cur.version }); }
      stampHistory(user, cur && cur.data, data);
      const json = JSON.stringify(data);
      let rows = await sql`UPDATE plan SET data = ${json}::jsonb, version = version + 1, saved_at = now() WHERE id = 1 AND version = ${base} RETURNING version`;
      if (!rows.length && base === 0) rows = await sql`INSERT INTO plan (id, version, data) VALUES (1, 1, ${json}::jsonb) ON CONFLICT (id) DO NOTHING RETURNING version`;
      if (!rows.length) { const c = await sql`SELECT version FROM plan WHERE id = 1`; return L.send(res, 409, { error: 'Someone else saved first', version: c.length ? c[0].version : 0 }); }
      const v = rows[0].version;
      await sql`INSERT INTO plan_history (version, data, who) VALUES (${v}, ${json}::jsonb, ${L.who(user, deptName(data, user.dept))})`;
      // Keep every version for 30 days, then one per day forever.
      if (v % 50 === 0) await sql`DELETE FROM plan_history WHERE saved_at < now() - interval '30 days' AND id NOT IN (SELECT DISTINCT ON (saved_at::date) id FROM plan_history ORDER BY saved_at::date, saved_at DESC)`;
      return L.send(res, 200, { version: v, data: json.length < 400000 ? data : undefined });
    }

    res.setHeader('Allow', 'GET, PUT');
    return L.send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    return L.send(res, 500, { error: 'Server error', detail: String(e && e.message || e).slice(0, 300) });
  }
};
