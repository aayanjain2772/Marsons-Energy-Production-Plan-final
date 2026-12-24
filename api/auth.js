// Sign-in and user accounts for the Marsons planning app.
// GET  ?op=me                  -> { user } | 401 { needsSetup }
// POST ?op=login    {email,password}
// POST ?op=logout
// POST ?op=bootstrap {key,name,email,password}   first owner account; needs PLAN_KEY; only while no users exist
// GET  ?op=invite&token=...    -> { name, email }
// POST ?op=setpw    {token,password}             set own password from an invite / reset link, then signed in
// POST ?op=changepw {current,password}
// Admin (owner or Production Head):
// GET  ?op=users               -> { users }
// POST ?op=saveuser {id?,name,email,role,dept,active,admin?} -> { user, link? }
// POST ?op=link     {id}        -> { link }       new set-password link (7 days)
const L = require('./_lib');
const VALID_ROLES = ['pm', 'dept', 'sales', 'mgmt', 'view'];
const INVITE_DAYS = 7;

function origin(req) { const h = req.headers['x-forwarded-host'] || req.headers.host || 'meplprodplan.vercel.app'; return 'https://' + h; }
async function newLink(req, id) {
  const token = L.rand(24);
  await L.sql`UPDATE app_users SET invite_hash = ${L.sha256(token)}, invite_expires = now() + make_interval(days => ${INVITE_DAYS}), updated_at = now() WHERE id = ${id}`;
  return origin(req) + '/?invite=' + token;
}

module.exports = async (req, res) => {
  try {
    await L.setup();
    const q = req.query || {}, op = q.op || 'me', sql = L.sql;

    if (op === 'me') {
      const u = await L.currentUser(req);
      if (u) return L.send(res, 200, { user: L.publicUser(u) });
      const n = await sql`SELECT count(*)::int AS n FROM app_users`;
      return L.send(res, 401, { error: 'Not signed in', needsSetup: n[0].n === 0 });
    }

    if (op === 'login' && req.method === 'POST') {
      const b = await L.readBody(req); const email = String(b.email || '').trim().toLowerCase();
      const rows = await sql`SELECT * FROM app_users WHERE email = ${email}`; const u = rows[0];
      const fail = msg => L.send(res, 401, { error: msg || 'Email or password is wrong.' });
      if (!u || !u.active) return fail();
      if (u.locked_until && new Date(u.locked_until) > new Date()) return fail('Too many wrong tries. Wait 10 minutes and try again.');
      if (!u.pw_hash) return fail('Your account is ready but has no password yet. Open the set-password link the Production Head sent you.');
      if (!L.checkPw(String(b.password || ''), u.pw_hash)) {
        await sql`UPDATE app_users SET failed = failed + 1, locked_until = CASE WHEN failed + 1 >= 8 THEN now() + interval '10 minutes' ELSE locked_until END WHERE id = ${u.id}`;
        return fail();
      }
      await L.startSession(res, u, req);
      return L.send(res, 200, { user: L.publicUser(u) });
    }

    if (op === 'logout' && req.method === 'POST') { await L.endSession(req, res); return L.send(res, 200, { ok: true }); }

    if (op === 'bootstrap' && req.method === 'POST') {
      const n = await sql`SELECT count(*)::int AS n FROM app_users`;
      if (n[0].n > 0) return L.send(res, 409, { error: 'Accounts already exist. Sign in instead.' });
      const b = await L.readBody(req); const key = (process.env.PLAN_KEY || '').trim();
      // Preview deployments sit behind Vercel's own login and use their own empty database; PLAN_KEY is set for production only,
      // so on a preview without PLAN_KEY the first owner account can be created without the key.
      const previewOpen = L.IS_PREVIEW && !key;
      if (!previewOpen && (!key || String(b.key || '').trim() !== key)) return L.send(res, 401, { error: 'Wrong data key.' });
      const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase();
      if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return L.send(res, 400, { error: 'Enter your name and a valid email.' });
      const bad = L.pwProblem(b.password); if (bad) return L.send(res, 400, { error: bad });
      const role = VALID_ROLES.includes(b.role) ? b.role : 'pm';
      const id = L.newId();
      await sql`INSERT INTO app_users (id, email, name, role, is_admin, pw_hash, created_by) VALUES (${id}, ${email}, ${name}, ${role}, true, ${L.hashPw(b.password)}, 'setup')`;
      const u = (await sql`SELECT * FROM app_users WHERE id = ${id}`)[0];
      await L.startSession(res, u, req);
      return L.send(res, 200, { user: L.publicUser(u) });
    }

    if (op === 'invite') {
      const t = String(q.token || ''); if (!t) return L.send(res, 400, { error: 'Link is incomplete.' });
      const rows = await sql`SELECT name, email FROM app_users WHERE invite_hash = ${L.sha256(t)} AND invite_expires > now() AND active`;
      return rows.length ? L.send(res, 200, rows[0]) : L.send(res, 404, { error: 'This link has expired or was already used. Ask the Production Head for a new one.' });
    }

    if (op === 'setpw' && req.method === 'POST') {
      const b = await L.readBody(req); const t = String(b.token || '');
      const rows = await sql`SELECT * FROM app_users WHERE invite_hash = ${L.sha256(t)} AND invite_expires > now() AND active`; const u = rows[0];
      if (!u) return L.send(res, 404, { error: 'This link has expired or was already used. Ask the Production Head for a new one.' });
      const bad = L.pwProblem(b.password); if (bad) return L.send(res, 400, { error: bad });
      await sql`UPDATE app_users SET pw_hash = ${L.hashPw(b.password)}, invite_hash = NULL, invite_expires = NULL, failed = 0, locked_until = NULL, updated_at = now() WHERE id = ${u.id}`;
      await sql`DELETE FROM app_sessions WHERE user_id = ${u.id}`; // a reset signs out old devices
      await L.startSession(res, u, req);
      return L.send(res, 200, { user: L.publicUser({ ...u, pw_hash: 'x', invite_hash: null }) });
    }

    const me = await L.currentUser(req);
    if (!me) return L.send(res, 401, { error: 'Not signed in' });

    if (op === 'changepw' && req.method === 'POST') {
      const b = await L.readBody(req);
      if (!L.checkPw(String(b.current || ''), me.pw_hash)) return L.send(res, 400, { error: 'Current password is wrong.' });
      const bad = L.pwProblem(b.password); if (bad) return L.send(res, 400, { error: bad });
      await sql`UPDATE app_users SET pw_hash = ${L.hashPw(b.password)}, updated_at = now() WHERE id = ${me.id}`;
      return L.send(res, 200, { ok: true });
    }

    if (!L.canManageUsers(me)) return L.send(res, 403, { error: 'Only the owner or Production Head can manage accounts.' });

    if (op === 'users') {
      const rows = await sql`SELECT * FROM app_users ORDER BY active DESC, role, name`;
      return L.send(res, 200, { users: rows.map(L.publicUser) });
    }

    if (op === 'saveuser' && req.method === 'POST') {
      const b = await L.readBody(req);
      const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase();
      const role = String(b.role || ''), dept = role === 'dept' ? String(b.dept || '').split(',').map(x => x.trim()).filter(Boolean).join(',').slice(0, 120) : null;
      if (!name) return L.send(res, 400, { error: 'Enter the person’s name.' });
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return L.send(res, 400, { error: 'Enter a valid email address.' });
      if (!VALID_ROLES.includes(role)) return L.send(res, 400, { error: 'Pick a role.' });
      if (role === 'dept' && !dept) return L.send(res, 400, { error: 'Pick the supervisor’s department.' });
      const dup = await sql`SELECT id FROM app_users WHERE email = ${email} AND id <> ${b.id || ''}`;
      if (dup.length) return L.send(res, 409, { error: 'Someone already has that email.' });
      if (b.id) {
        const cur = (await sql`SELECT * FROM app_users WHERE id = ${b.id}`)[0]; if (!cur) return L.send(res, 404, { error: 'Not found' });
        if (cur.is_admin && !me.is_admin) return L.send(res, 403, { error: 'Only the owner can change the owner account.' });
        if (cur.id === me.id && b.active === false) return L.send(res, 400, { error: 'You cannot disable your own account.' });
        const active = b.active !== false, admin = me.is_admin && cur.id !== me.id ? !!b.admin : cur.is_admin;
        await sql`UPDATE app_users SET name = ${name}, email = ${email}, role = ${role}, dept = ${dept}, active = ${active}, is_admin = ${admin}, updated_at = now() WHERE id = ${b.id}`;
        if (!active) await sql`DELETE FROM app_sessions WHERE user_id = ${b.id}`;
        if (cur.role !== role || (cur.dept || null) !== dept) await sql`DELETE FROM app_sessions WHERE user_id = ${b.id}`; // new role takes effect at next sign-in
        const u = (await sql`SELECT * FROM app_users WHERE id = ${b.id}`)[0];
        return L.send(res, 200, { user: L.publicUser(u) });
      }
      const id = L.newId();
      await sql`INSERT INTO app_users (id, email, name, role, dept, is_admin, created_by) VALUES (${id}, ${email}, ${name}, ${role}, ${dept}, ${me.is_admin && !!b.admin}, ${me.id})`;
      const link = await newLink(req, id);
      const u = (await sql`SELECT * FROM app_users WHERE id = ${id}`)[0];
      return L.send(res, 200, { user: L.publicUser(u), link });
    }

    if (op === 'link' && req.method === 'POST') {
      const b = await L.readBody(req); const cur = (await sql`SELECT * FROM app_users WHERE id = ${b.id || ''}`)[0];
      if (!cur) return L.send(res, 404, { error: 'Not found' });
      if (cur.is_admin && !me.is_admin) return L.send(res, 403, { error: 'Only the owner can reset the owner account.' });
      return L.send(res, 200, { link: await newLink(req, cur.id) });
    }

    return L.send(res, 405, { error: 'Unknown operation' });
  } catch (e) {
    return L.send(res, 500, { error: 'Server error', detail: String(e && e.message || e).slice(0, 300) });
  }
};
