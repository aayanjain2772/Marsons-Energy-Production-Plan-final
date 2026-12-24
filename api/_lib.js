// Shared helpers for the Marsons planning API: database, password hashing, sessions, roles.
// Files starting with "_" are not deployed as their own endpoint.
const crypto = require('crypto');
const { neon } = require('@neondatabase/serverless');

const liveUrl = process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || process.env.NEON_POSTGRES_URL || process.env.POSTGRES_URL;
// Preview deployments never touch live data: they use their own database (created on first use) on the same Neon server,
// and their own folder in Blob storage. If that database cannot be created, the preview refuses to start.
const IS_PREVIEW = process.env.VERCEL_ENV === 'preview';
const PREVIEW_DB = (process.env.PREVIEW_DB_NAME || 'mepl_preview').replace(/[^a-z0-9_]/gi, '');
const BLOB_PREFIX = IS_PREVIEW ? 'preview/' : '';
function previewUrl(u) { try { const x = new URL(u); x.pathname = '/' + PREVIEW_DB; return x.toString(); } catch (e) { return null; } }
const url = IS_PREVIEW ? (process.env.PREVIEW_DATABASE_URL || (liveUrl && previewUrl(liveUrl))) : liveUrl;
let sql = url ? neon(url) : null;
let previewReady = !IS_PREVIEW || !!process.env.PREVIEW_DATABASE_URL;
async function ensurePreviewDb() {
  if (previewReady) return;
  const admin = neon(liveUrl);
  const have = await admin`SELECT 1 FROM pg_database WHERE datname = ${PREVIEW_DB}`;
  if (!have.length) await admin.query('CREATE DATABASE ' + PREVIEW_DB);
  previewReady = true;
}
const COOKIE = 'mepl_s';
const SESSION_DAYS = 30;
const ROLES = { pm: 'Production Head', dept: 'Supervisor', sales: 'Sales Team', mgmt: 'Management', view: 'Others' };

let ready = null;
function setup() {
  if (!sql) throw new Error('Database is not connected (NEON_DATABASE_URL missing).');
  if (!ready) ready = (async () => {
    if (IS_PREVIEW) { await ensurePreviewDb(); const r = await sql`SELECT current_database() AS db`; if (r[0].db !== PREVIEW_DB && !process.env.PREVIEW_DATABASE_URL) throw new Error('Preview is not on its own database; refusing to start.'); }
    await sql`CREATE TABLE IF NOT EXISTS plan (id int PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS plan_history (id bigserial PRIMARY KEY, version int NOT NULL, data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(), who text)`;
    await sql`CREATE INDEX IF NOT EXISTS plan_history_saved ON plan_history (saved_at)`;
    await sql`CREATE TABLE IF NOT EXISTS app_users (
      id text PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL, role text NOT NULL, dept text, is_admin boolean NOT NULL DEFAULT false,
      pw_hash text, active boolean NOT NULL DEFAULT true, invite_hash text, invite_expires timestamptz,
      failed int NOT NULL DEFAULT 0, locked_until timestamptz, last_login timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), created_by text)`;
    await sql`CREATE INDEX IF NOT EXISTS app_users_role ON app_users (role, dept)`;
    await sql`CREATE TABLE IF NOT EXISTS app_sessions (token_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES app_users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL, user_agent text)`;
    await sql`CREATE INDEX IF NOT EXISTS app_sessions_user ON app_sessions (user_id)`;
    await sql`CREATE TABLE IF NOT EXISTS backups (id bigserial PRIMARY KEY, path text NOT NULL, version int NOT NULL, bytes int NOT NULL, kind text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), created_by text)`;
  })().catch(e => { ready = null; throw e; });
  return ready;
}

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
const rand = n => crypto.randomBytes(n).toString('base64url');
const newId = () => 'u' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

function hashPw(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return 'scrypt$' + salt.toString('base64') + '$' + key.toString('base64');
}
function checkPw(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, s, k] = stored.split('$'); const key = Buffer.from(k, 'base64');
  const got = crypto.scryptSync(pw, Buffer.from(s, 'base64'), key.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(got, key);
}
const pwProblem = pw => (typeof pw !== 'string' || pw.length < 8) ? 'Use at least 8 characters.' : pw.length > 200 ? 'That password is too long.' : /^\d+$/.test(pw) ? 'Use letters as well as numbers.' : '';

function send(res, code, obj, headers) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  Object.entries(headers || {}).forEach(([k, v]) => res.setHeader(k, v));
  res.end(JSON.stringify(obj));
}
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}
function cookies(req) {
  const out = {}; (req.headers.cookie || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
const sessionCookie = (token, days) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.round(days * 86400)}`;

function publicUser(u) {
  return u && { id: u.id, email: u.email, name: u.name, role: u.role, dept: u.dept || null, admin: !!u.is_admin, active: !!u.active,
    roleName: ROLES[u.role] || u.role, hasPassword: !!u.pw_hash, invitePending: !!u.invite_hash && !u.pw_hash, lastLogin: u.last_login };
}
// display name used in the change history: "Rajesh Sharma (Production Head)" / "Suresh (LV Winding supervisor)"
function who(u, deptName) { return u.name + ' (' + (u.role === 'dept' ? (deptName || u.dept || 'Department') + ' supervisor' : (ROLES[u.role] || u.role)) + ')'; }

async function startSession(res, user, req) {
  const token = rand(32);
  await sql`INSERT INTO app_sessions (token_hash, user_id, expires_at, user_agent) VALUES (${sha256(token)}, ${user.id}, now() + make_interval(days => ${SESSION_DAYS}), ${String(req.headers['user-agent'] || '').slice(0, 200)})`;
  await sql`UPDATE app_users SET last_login = now(), failed = 0, locked_until = NULL WHERE id = ${user.id}`;
  res.setHeader('Set-Cookie', sessionCookie(token, SESSION_DAYS));
}
async function currentUser(req) {
  const t = cookies(req)[COOKIE]; if (!t) return null;
  const rows = await sql`SELECT u.* FROM app_sessions s JOIN app_users u ON u.id = s.user_id WHERE s.token_hash = ${sha256(t)} AND s.expires_at > now() AND u.active`;
  return rows[0] || null;
}
async function endSession(req, res) {
  const t = cookies(req)[COOKIE]; if (t) await sql`DELETE FROM app_sessions WHERE token_hash = ${sha256(t)}`;
  res.setHeader('Set-Cookie', sessionCookie('', 0));
}
const canManageUsers = u => !!u && (u.is_admin || u.role === 'pm');

module.exports = { IS_PREVIEW, BLOB_PREFIX, sql, _setSql: x => { sql = x; module.exports.sql = x; ready = null; }, setup, send, readBody, hashPw, checkPw, pwProblem, sha256, rand, newId, startSession, currentUser, endSession, publicUser, who, ROLES, canManageUsers };
