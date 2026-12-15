// File attachments for the Marsons Production Planning app (PO, GTP, work orders, drawings).
// Files live in a PRIVATE Vercel Blob store. The browser never holds a storage token:
//   POST /api/files?op=upload  body { name, orderId }  -> { putUrl, path }   (browser then PUTs the file to putUrl)
//   GET  /api/files?op=open&path=...                    -> { url }           (short-lived signed download link)
//   POST /api/files?op=delete  body { path }            -> { ok: true }
//   GET  /api/files?op=status                           -> { ready: true|false }
// Every request needs header X-Plan-Key when PLAN_KEY is set (same key as the shared plan).
const { issueSignedToken, presignUrl } = require('@vercel/blob');

const MAX_BYTES = 100 * 1024 * 1024; // 100 MB per file

function send(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  const chunks = []; for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const blobReady = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || Object.keys(process.env).some(k => /BLOB_READ_WRITE_TOKEN$/.test(k)));
const rwToken = () => process.env.BLOB_READ_WRITE_TOKEN || (Object.entries(process.env).find(([k]) => /BLOB_READ_WRITE_TOKEN$/.test(k)) || [])[1];
const auth = () => { const t = rwToken(); return t ? { token: t } : {}; };

// Only paths this app created are allowed: orders/<id>/<file>
const okPath = p => typeof p === 'string' && /^orders\/[A-Za-z0-9_-]{1,40}\/[^/]{1,200}$/.test(p) && !p.includes('..');
const safeName = n => String(n || 'file').normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '_').replace(/^\.+/, '').slice(-120) || 'file';

module.exports = async (req, res) => {
  try {
    const key = (process.env.PLAN_KEY || '').trim();
    if (key && (req.headers['x-plan-key'] || '').trim() !== key) return send(res, 401, { error: 'Wrong data key' });
    const q = req.query || {}, op = q.op || '';
    if (op === 'status') return send(res, 200, { ready: blobReady() });
    if (!blobReady()) return send(res, 503, { error: 'File storage is not set up yet (no Blob store connected).' });

    if (op === 'upload' && req.method === 'POST') {
      const b = await readBody(req);
      const oid = String(b.orderId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
      if (!oid) return send(res, 400, { error: 'orderId missing' });
      const path = 'orders/' + oid + '/' + Date.now().toString(36) + '-' + safeName(b.name);
      const token = await issueSignedToken({ pathname: path, operations: ['put'], maximumSizeInBytes: MAX_BYTES, validUntil: Date.now() + 15 * 60 * 1000, ...auth() });
      const { presignedUrl } = await presignUrl(token, { operation: 'put', pathname: path, access: 'private', maximumSizeInBytes: MAX_BYTES, addRandomSuffix: false, allowOverwrite: false, validUntil: Date.now() + 15 * 60 * 1000 });
      return send(res, 200, { putUrl: presignedUrl, path });
    }

    if (op === 'open' && req.method === 'GET') {
      const path = String(q.path || '');
      if (!okPath(path)) return send(res, 400, { error: 'Bad path' });
      const token = await issueSignedToken({ pathname: path, operations: ['get'], validUntil: Date.now() + 15 * 60 * 1000, ...auth() });
      const { presignedUrl } = await presignUrl(token, { operation: 'get', pathname: path, access: 'private', validUntil: Date.now() + 10 * 60 * 1000 });
      return send(res, 200, { url: presignedUrl });
    }

    if (op === 'delete' && req.method === 'POST') {
      const b = await readBody(req); const path = String(b.path || '');
      if (!okPath(path)) return send(res, 400, { error: 'Bad path' });
      const token = await issueSignedToken({ pathname: path, operations: ['delete'], validUntil: Date.now() + 5 * 60 * 1000, ...auth() });
      const { presignedUrl } = await presignUrl(token, { operation: 'delete', pathname: path, access: 'private' });
      const r = await fetch(presignedUrl, { method: 'DELETE' });
      if (!r.ok && r.status !== 404) return send(res, 502, { error: 'Delete failed (' + r.status + ')' });
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: 'Unknown operation' });
  } catch (e) {
    return send(res, 500, { error: 'Server error', detail: String(e && e.message || e).slice(0, 300) });
  }
};
