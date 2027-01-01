
class Component extends DCLogic {
  state = { ready: false };
  KEY = 'marsons-pp-v3';
  DEV_KEY = 'marsons-pp-device';
  ME_KEY = 'marsons-pp-me';
  componentDidMount() { try { window.__mepl = this; } catch (e) {} try { if (localStorage.getItem('mepl_navmin')) setTimeout(() => this.setUI({ navMin: true }), 0); } catch (e) {}
    const go = () => { if (window.MarsonsEngine && window.MarsonsSync) this.boot(); else setTimeout(go, 50); }; go();
    this._rs = () => this.setState({ w: window.innerWidth }); window.addEventListener('resize', this._rs);
    this._fo = () => this.peek(); window.addEventListener('focus', this._fo); window.addEventListener('online', this._fo);
    this._act = Date.now(); this._ac = () => { const was = Date.now() - this._act > 20 * 60 * 1000; this._act = Date.now(); if (was) this.peek(); }; ['pointerdown', 'keydown'].forEach(e => window.addEventListener(e, this._ac, { passive: true }));
    this._vis = () => { if (!document.hidden) this.peek(); }; document.addEventListener('visibilitychange', this._vis);
  }
  componentWillUnmount() { window.removeEventListener('resize', this._rs); window.removeEventListener('focus', this._fo); window.removeEventListener('online', this._fo); clearInterval(this._poll); ['pointerdown', 'keydown'].forEach(e => window.removeEventListener(e, this._ac)); document.removeEventListener('visibilitychange', this._vis); }
  componentDidUpdate() { if (!this.state.ready) return; clearTimeout(this._sv); this._sv = setTimeout(() => this.save(), 400);
    if (this.state.data !== this._lastData) { this._lastData = this.state.data; if (this._syncOn) { clearTimeout(this._ps); this._ps = setTimeout(() => this.push(), 900); } } }
  boot() {
    const E = this.E = window.MarsonsEngine; let sv = null; try { sv = JSON.parse(localStorage.getItem(this.KEY) || 'null'); } catch (e) {}
    let dev = {}; try { dev = JSON.parse(localStorage.getItem(this.DEV_KEY) || '{}') || {}; } catch (e) {}
    const ok = sv && sv.data && sv.data.v === 7; const data = ok ? sv.data : E.seed(); const mk = this.curMonth(), today = E.todayISO();
    this._memo = new WeakMap(); this._base = ok ? sv.base || null : null; this._ver = ok && sv.ver != null ? sv.ver : null; this._lastData = data;
    const lock = dev.lockDept || null, signed = ok && sv.role;
    this.setState({ ready: true, w: window.innerWidth, dev, screen: signed ? 'app' : 'splash', role: signed ? sv.role : null, user: (ok && sv.user) || '', pick: lock ? 'dept' : null, deptRole: lock || (ok && sv.deptRole) || 'lv',
      login: { name: lock ? ((dev.names || {})['dept:' + lock] || '') : '', pin: '', err: '', all: !lock }, sync: { mode: 'local', msg: 'Saved on this device only' },
      page: (ok && sv.page) || 'dashboard', data, draft: ok ? sv.draft || null : null,
      ui: { salesMonth: 'all', piMonth: 'all', mpMonth: mk, mpView: 'plan', calView: 'week', calAnchor: today, calShed: 'all', dept: lock || (ok && sv.deptRole) || 'lv', dView: 'today', capMonth: mk, repMonth: mk, piTab: 'sales', form: null, modal: null, toast: null, dragOver: null } }, () => this.authInit());
    try { this._cachedMe = JSON.parse(localStorage.getItem(this.ME_KEY) || 'null'); } catch (e) {}
  }
  // ---------- sign-in (email + password, checked by the server) ----------
  setHead() { try { const d = document; d.title = 'Production Planning · Marsons Energy';
    [['icon', '/favicon.png', '64x64', 'image/png'], ['icon', '/favicon-32.png', '32x32', 'image/png'], ['shortcut icon', '/favicon.ico'], ['apple-touch-icon', '/apple-touch-icon.png']].forEach(([rel, href, sizes, type]) => {
      if (d.head.querySelector('link[rel="' + rel + '"][href="' + href + '"]')) return; const l = d.createElement('link'); l.rel = rel; l.href = href; if (sizes) l.sizes = sizes; if (type) l.type = type; d.head.appendChild(l); }); } catch (e) {} }
  async authInit() { this.setHead();
    if (!/^https?:/.test(location.protocol)) { this._legacy = true; return this.syncInit(); }
    const boot = { screen: this.state.screen, role: this.state.role }; this.setState({ screen: 'checking' });
    const inv = new URLSearchParams(location.search).get('invite');
    try {
      if (inv) { const r = await fetch('api/auth?op=invite&token=' + encodeURIComponent(inv), { cache: 'no-store' }); if (r.status === 404 && !(r.headers.get('content-type') || '').includes('json')) throw new Error('noauth');
        const j = await r.json().catch(() => ({})); this.setState({ screen: 'login', auth: r.ok ? { mode: 'invite', token: inv, name: j.name, email: j.email } : { mode: 'login', err: j.error || 'This link is not valid.' } }); return; }
      const r = await fetch('api/auth?op=me', { cache: 'no-store' });
      if (r.status === 404 && !(r.headers.get('content-type') || '').includes('json')) throw new Error('noauth');
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.user) return this.signedIn(j.user, true);
      this.setState({ screen: 'login', auth: { mode: j.needsSetup ? 'setup' : 'login', email: (this.state.dev || {}).lastEmail || '', pick: (this.state.dev || {}).lastPick || '' } });
    } catch (e) {
      if (e && e.message === 'noauth') { this._legacy = true; this.setState({ screen: boot.screen }); return this.syncInit(); }
      if (this._cachedMe) return this.signedIn(this._cachedMe, true, true);
      this.setState({ screen: 'login', auth: { mode: 'login', email: (this.state.dev || {}).lastEmail || '', pick: (this.state.dev || {}).lastPick || '', err: 'Cannot reach the server. Check the internet connection and try again.' } });
    }
  }
  signedIn(u, keepPage, offline) {
    const landing = u.role === 'sales' ? 'sales' : u.role === 'dept' ? 'dept' : 'dashboard';
    if (!this._cachedMe || this._cachedMe.id !== u.id) { this._base = null; this._ver = null; this.setState({ draft: null }); }
    this._cachedMe = u; try { localStorage.setItem(this.ME_KEY, JSON.stringify(u)); } catch (e) {}
    this.setDev({ lastEmail: u.email, lastPick: u.role === 'dept' ? 'view' : u.role });
    try { if (location.search.includes('invite=')) history.replaceState(null, '', location.pathname); } catch (e) {}
    this.setState(s => ({ screen: 'app', me: u, auth: null, role: u.role, user: u.name, deptRole: u.role === 'dept' ? (u.dept || s.deptRole) : s.deptRole,
      page: keepPage && s.role === u.role && this.navFor(u.role).some(([k]) => k === s.page) ? s.page : landing,
      ui: { ...s.ui, dept: u.role === 'dept' ? u.dept : 'all', dView: 'today', form: null, modal: null, qSales: '', qMP: '', qDept: '', qCal: '', linkModal: null } }),
      () => { if (offline) { this.setSync({ mode: 'off', msg: 'Offline · changes kept on this device' }); setTimeout(() => this.authInit(), 15000); } else { this.syncInit(); this.loadStatus(); } });
  }
  get WHO() { return [['pm', 'Production Head', 'Plan production and record work'], ['sales', 'Sales team', 'Add and prioritise orders'], ['mgmt', 'Management', 'View plans and reports'], ['view', 'Others', 'View only']]; }
  setAuth(p) { this.setState(s => ({ auth: { ...(s.auth || {}), ...p } })); }
  async authPost(op, body) { const r = await fetch('api/auth?op=' + op, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), cache: 'no-store' }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Something went wrong (' + r.status + ')'); return j; }
  async authSubmit() { const a = this.state.auth || {}; if (a.busy) return;
    try { this.setAuth({ busy: true, err: '' }); let j;
      if (a.mode === 'login') { if (!a.pick) throw new Error('Choose who you are first.'); if (!a.email || !a.password) throw new Error('Enter your email and password.'); j = await this.authPost('login', { email: a.email, password: a.password });
        const got = j.user.role === 'dept' ? 'view' : j.user.role; if (got !== a.pick) { try { await fetch('api/auth?op=logout', { method: 'POST' }); } catch (e) {} const nm = this.WHO.find(w => w[0] === got); throw new Error('This email is set up as ' + (nm ? nm[1] : this.roleName(got)) + '. Choose “' + (nm ? nm[1] : this.roleName(got)) + '” above and sign in again.'); }
        this.setDev({ lastPick: a.pick }); }
      else if (a.mode === 'invite' || a.mode === 'setup') { if ((a.password || '') !== (a.password2 || '')) throw new Error('The two passwords are not the same.');
        j = a.mode === 'invite' ? await this.authPost('setpw', { token: a.token, password: a.password }) : await this.authPost('bootstrap', { key: a.key, name: a.name, email: a.email, password: a.password }); }
      this.signedIn(j.user, false);
    } catch (e) { this.setAuth({ busy: false, err: e.message || 'Sign-in failed', password: '', password2: '' }); } }
  async signOut() { try { await fetch('api/auth?op=logout', { method: 'POST' }); } catch (e) {} clearInterval(this._poll); this._syncOn = false; this._cachedMe = null; try { localStorage.removeItem(this.ME_KEY); } catch (e) {}
    this.setState(s => ({ screen: 'login', me: null, role: null, user: '', auth: { mode: 'login', email: (s.dev || {}).lastEmail || '', pick: (s.dev || {}).lastPick || '' }, ui: { ...s.ui, form: null, modal: null, qSales: '', qMP: '', qDept: '', qCal: '' } })); }
  sessionGone() { clearInterval(this._poll); this._syncOn = false; this.setState(s => ({ screen: 'login', auth: { mode: 'login', email: (s.dev || {}).lastEmail || '', pick: (s.dev || {}).lastPick || '', err: 'You were signed out. Please sign in again.' } })); }
  isAdmin() { const m = this.state.me; return !!m && (m.admin || m.role === 'pm'); }
  async loadStatus() { const r = this.state.role; if (r !== 'pm' && r !== 'mgmt' && !(this.state.me || {}).admin) return; try { const x = await fetch('api/backup?op=status', { cache: 'no-store' }); if (x.ok) { const j = await x.json(); this.setState({ bk: j });
      // Brief 6: if the last backup is older than 26 hours, the Production Head's app takes one when it opens (once per session), then rechecks.
      if (j.stale && r === 'pm' && !this._autoBk) { this._autoBk = true; const y = await fetch('api/backup?op=run', { method: 'POST', cache: 'no-store' }); if (y.ok) { const z = await fetch('api/backup?op=status', { cache: 'no-store' }); if (z.ok) this.setState({ bk: await z.json() }); } } } } catch (e) {} }
  async loadTeam() { this.setState(s => ({ team: { ...(s.team || {}), loading: true, err: '' } }));
    try { const [u, b] = await Promise.all([fetch('api/auth?op=users', { cache: 'no-store' }), fetch('api/backup?op=list', { cache: 'no-store' })]);
      const ju = await u.json().catch(() => ({})), jb = await b.json().catch(() => ({})); if (!u.ok) throw new Error(ju.error || 'Could not load accounts');
      this.setState({ team: { users: ju.users || [], backups: jb.backups || [], loading: false, err: '' } }); this.loadStatus(); }
    catch (e) { this.setState({ team: { users: [], backups: [], loading: false, err: e.message } }); } }
  async teamPost(op, body, okMsg) { try { const r = await fetch('api/' + (op.startsWith('b:') ? 'backup?op=' + op.slice(2) : 'auth?op=' + op), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Failed (' + r.status + ')'); if (okMsg) this.toast(okMsg); this.loadTeam(); return j; } catch (e) { this.toast(e.message); return null; } }
  showLink(u, link) { this.setUI({ linkModal: { name: u.name, email: u.email, link, copied: false } }); }
  curMonth() { return window.MarsonsEngine.todayISO().slice(0, 7); }
  months(V) { return this.E.monthsFor(V || this.state.draft || this.state.data); }
  save() { try { const s = this.state; localStorage.setItem(this.KEY, JSON.stringify({ data: s.data, draft: s.draft, role: s.role, user: s.user, deptRole: s.deptRole, page: s.page, base: this._base, ver: this._ver })); } catch (e) {} }
  setDev(p) { this.setState(s => { const dev = { ...s.dev, ...p }; try { localStorage.setItem(this.DEV_KEY, JSON.stringify(dev)); } catch (e) {} return { dev }; }); }
  clone(o) { return JSON.parse(JSON.stringify(o)); }
  sched(d) { if (!this._memo.has(d)) this._memo.set(d, this.E.schedule(d)); return this._memo.get(d); }
  prog(V, S) { const k = '_pg'; if (this[k] && this[k + 'S'] === S) return this[k]; this[k + 'S'] = S; this[k] = this.E.progress(S, V); return this[k]; }
  roleName(r) { return { sales: 'Sales Team', pm: 'Production Head', dept: 'Department Supervisor', mgmt: 'Management', view: 'Others' }[r] || 'User'; }
  who() { const s = this.state; const role = s.role === 'dept' ? this.E.deptName(s.deptRole, s.data) + ' supervisor' : this.roleName(s.role); return s.user ? s.user + ' (' + role + ')' : role; }
  liveMsg() { return (this._legacy ? 'Synced ' : 'Live · synced ') + this.hhmm(); }
  // ---------- shared data between tablets ----------
  syncUrl() { const d = this.state.dev || {}; return (d.syncUrl || '').trim() || this._auto || ''; }
  setSync(p) { this.setState(s => ({ sync: { ...s.sync, ...p } })); }
  async syncInit() {
    clearInterval(this._poll); this._syncOn = false;
    if (!(this.state.dev || {}).syncUrl && /^https?:/.test(location.protocol) && !this._autoTried) { this._autoTried = true;
      if (!this._legacy) this._auto = 'api/plan';
      else try { const r = await fetch('api/plan', { cache: 'no-store', headers: this.syncHeaders() }); if (r.ok) { const j = await r.json(); if (j && 'version' in j) this._auto = 'api/plan'; } } catch (e) {} }
    if (!this.syncUrl()) { this.setSync({ mode: 'local', msg: 'Saved on this device only' }); return; }
    this._syncOn = true; this.setSync({ mode: 'wait', msg: 'Connecting…' }); await this.pull(); this._poll = setInterval(() => this.tick(), 4000);
  }
  tick() { if (document.hidden) return; this._tk = (this._tk || 0) + 1; const idle = Date.now() - (this._act || 0) > 20 * 60 * 1000; if (idle && this._tk % 15) return; this.peek(); }
  async peek() { if (!this._syncOn || this._busy || this._peeking) return; this._peeking = true; const u = this.syncUrl();
    try { const r = await fetch(u + (u.includes('?') ? '&' : '?') + 'v=1', { cache: 'no-store', headers: this.syncHeaders() }); this._peeking = false;
      if (r.status === 401 && !this._legacy) return this.sessionGone(); if (!r.ok) throw new Error('x'); const j = await r.json();
      if (j.version !== this._ver) return this.pull(); this.setSync({ mode: 'ok', msg: this.liveMsg() }); }
    catch (e) { this._peeking = false; this.setSync({ mode: 'off', msg: 'Offline · changes kept on this device' }); }
  }
  syncHeaders() { const k = ((this.state.dev || {}).syncKey || '').trim(); return k ? { 'X-Plan-Key': k } : {}; }
  async pull() {
    if (!this._syncOn || this._busy) return; this._busy = true;
    try { const r = await fetch(this.syncUrl(), { cache: 'no-store', headers: this.syncHeaders() });
      if (r.status === 401 && !this._legacy) { this._busy = false; return this.sessionGone(); }
      if (r.status === 401 || r.status === 403) throw new Error('Wrong data key');
      if (!r.ok) throw new Error('Server error ' + r.status);
      const j = await r.json(); this._busy = false;
      if (!j.data) { this._ver = j.version || 0; this._base = null; return this.push(true); }
      if (!this._migT) this._migT = setTimeout(() => { this._migT = null; this.migrateStages(); }, 400);
      if (j.version === this._ver) { this.setSync({ mode: 'ok', msg: this.liveMsg() }); if (this._base && JSON.stringify(this.state.data) !== JSON.stringify(this._base)) setTimeout(() => this.push(), 50); return; }
      const M = window.MarsonsSync.merge3, s = this.state;
      if (!this._base) { this._base = j.data; this._ver = j.version; this._memo = new WeakMap(); this._lastData = j.data; this.setState({ data: j.data, draft: null }); this.setSync({ mode: 'ok', msg: this.liveMsg() }); return; }
      const merged = M(this._base, s.data, j.data); const draft = s.draft ? M(s.data, s.draft, merged) : null;
      const mine = JSON.stringify(merged) !== JSON.stringify(j.data); this._base = j.data; this._ver = j.version; if (!mine) this._lastData = merged;
      this.setState({ data: merged, draft }); this.setSync({ mode: 'ok', msg: this.liveMsg() }); if (mine) setTimeout(() => this.push(), 50);
    } catch (e) { this._busy = false; this.setSync({ mode: 'off', msg: 'Offline · changes kept on this device' + (e && e.message && /key/i.test(e.message) ? ' (' + e.message + ')' : '') }); }
  }
  async push(first) {
    if (!this._syncOn) return; if (this._busy) { clearTimeout(this._ps); this._ps = setTimeout(() => this.push(), 1500); return; } const data = this.state.data;
    if (!first && this._base && JSON.stringify(data) === JSON.stringify(this._base)) return; this._busy = true;
    try { const r = await fetch(this.syncUrl(), { method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...this.syncHeaders() }, body: JSON.stringify({ version: this._ver || 0, data }) });
      this._busy = false;
      if (r.status === 401 && !this._legacy) return this.sessionGone();
      if (r.status === 403) { const j = await r.json().catch(() => ({})); this.toast((j.error || 'You cannot change that.') + ' Your change was undone.'); this._base = null; this._ver = null; return this.pull(); }
      if (r.status === 409) { this._conf = (this._conf || 0) + 1; if (this._conf < 5) return this.pull(); }
      if (!r.ok) throw new Error('Server error ' + r.status); this._conf = 0;
      const j = await r.json(); const fresh = j.data && this.state.data === data ? j.data : null; this._base = fresh || data; this._ver = j.version;
      if (fresh) { this._lastData = fresh; this._memo = new WeakMap(); this.setState({ data: fresh }); }
      this.setSync({ mode: 'ok', msg: this.liveMsg() }); this.save();
    } catch (e) { this._busy = false; this.setSync({ mode: 'off', msg: 'Offline · changes kept on this device' }); }
  }
  hhmm() { return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  can(cap, dept) { const s = this.state; if (!s.role) return false; const p = (s.data.perms[s.role] || {})[cap]; if (!p) return false; if (cap === 'progress' && s.role === 'dept' && dept && dept !== s.deptRole) return false; return true; }
  setUI(p) { this.setState(s => ({ ui: { ...s.ui, ...p } })); }
  // Number boxes: keep what is being typed (even an empty box) and only save valid numbers, so clearing a box never writes 0.
  num(key, model, set, min) { const nb = this.state.ui.nb; min = min == null ? 0 : min;
    return { value: nb && nb.k === key ? nb.v : (model == null ? '' : String(model)),
      onChange: e => { const v = e.target.value; this.setUI({ nb: { k: key, v } }); if (v !== '' && !isNaN(+v) && +v >= min) set(+v); },
      onBlur: () => { if (this.state.ui.nb && this.state.ui.nb.k === key) this.setUI({ nb: null }); } }; }
  // In-app confirmation dialog (replaces browser confirm()). ok: function or null for an information-only box. need: a word the user must type.
  ask(o) { this._dlg = o; this.setUI({ dlg: { title: o.title || '', body: o.body || '', okLabel: o.okLabel || 'OK', hasOk: !!o.ok, danger: !!o.danger, list: o.list || [], need: o.need || '', typed: '' } }); }
  dlgVals() { const g = this.state.ui.dlg; if (!g) return { dlgShow: false };
    const close = () => { this._dlg = null; this.setUI({ dlg: null }); };
    return { dlgShow: true, dlgTitle: g.title, dlgBody: g.body, dlgList: (g.list || []).map(t => ({ t })), dlgHasList: !!(g.list || []).length, dlgHasOk: g.hasOk, dlgOkLbl: g.okLabel, dlgCancelLbl: g.hasOk ? 'Cancel' : 'Close', dlgOkBg: g.danger ? '#B42318' : '#2E2878',
      dlgNeed: g.need, dlgNeedShow: !!g.need, dlgTyped: g.typed || '', dlgOnType: e => this.setUI({ dlg: { ...this.state.ui.dlg, typed: e.target.value } }), dlgOkOff: !!g.need && (g.typed || '').trim().toUpperCase() !== g.need,
      dlgOk: () => { if (g.need && (g.typed || '').trim().toUpperCase() !== g.need) return; const f = this._dlg && this._dlg.ok; close(); if (f) f(); }, dlgCancel: close }; }
  toast(m, undo) { this._undo = undo || null; this.setUI({ toast: m, toastUndo: !!undo }); clearTimeout(this._tt); this._tt = setTimeout(() => { this._undo = null; this.setUI({ toast: null, toastUndo: false }); }, undo ? 7000 : 2600); }
  commit(fn, msg, key) {
    this.setState(s => { const d = this.clone(s.data); fn(d); if (this.can('prod') && d.plans !== s.data.plans && JSON.stringify(d.plans) !== JSON.stringify(s.data.plans)) this.stampPlanned(d); const h = { t: new Date().toISOString(), who: this.who(), what: msg, key: key || null }; const top = d.history[0];
      if (key && top && top.key === key && Date.now() - new Date(top.t).getTime() < 60000) d.history[0] = h; else d.history = [h, ...d.history].slice(0, 600);
      let dr = s.draft; if (dr) { dr = this.clone(dr); fn(dr); } return { data: d, draft: dr }; });
  }
  propose(fn, key, msg) { this.setState(s => { const d = this.clone(s.draft || s.data); fn(d); d._log = Object.assign({}, d._log, { [key]: msg }); return { draft: d }; }); }
  applyDraft = () => { this.setState(s => { if (!s.draft) return null; const d = this.clone(s.draft); const log = Object.values(d._log || {}); delete d._log; const now = new Date().toISOString(); if (this.can('prod')) this.stampPlanned(d);
    d.history = [...log.map(w => ({ t: now, who: this.who(), what: w })), ...s.data.history].slice(0, 600); return { data: d, draft: null, ui: { ...s.ui, modal: null } }; }); this.toast('Saved. All screens updated.'); };
  discardDraft = () => { this.setState(s => ({ draft: null, ui: { ...s.ui, modal: null } })); this.toast('Changes cancelled'); };
  diff() {
    const s = this.state; if (!s.draft) return null; if (this._dk === s.draft && this._dd === s.data) return this._dv;
    const E = this.E, A = this.sched(s.data), B = this.sched(s.draft), rows = []; let moved = 0;
    Object.values(B.P).forEach(b => { const a = A.P[b.plan.id], name = b.order.cust + ' · ' + b.order.rating;
      if (!a) { rows.push({ name, from: 'new', to: E.fmt(b.endDate), shift: 'Added', sc: '#2549A6' }); return; }
      if (a.endDate !== b.endDate) { const sh = b.endI - a.endI; rows.push({ name, from: E.fmt(a.endDate), to: E.fmt(b.endDate), shift: sh > 0 ? sh + (sh === 1 ? ' day later' : ' days later') : (-sh) + (sh === -1 ? ' day earlier' : ' days earlier'), sc: sh > 0 ? '#B42318' : '#12693A' }); } });
    Object.values(A.P).forEach(a => { if (!B.P[a.plan.id]) rows.push({ name: a.order.cust + ' · ' + a.order.rating, from: E.fmt(a.endDate), to: 'removed', shift: 'Removed', sc: '#B42318' }); });
    B.tasks.forEach(t => { const o = A.byId[t.id]; if (!o || o.sI !== t.sI || o.eI !== t.eI) moved++; });
    this._dk = s.draft; this._dd = s.data; this._dv = { rows, moved, log: Object.values(s.draft._log || {}) }; return this._dv;
  }
  navFor(role) { const A = { dashboard: 'Home', sales: 'Sales Plan', inputs: 'Production Inputs', monthly: 'Monthly Plan', calendar: 'Calendar', dept: 'Departments', reports: 'Reports' };
    const keys = ({ sales: ['dashboard', 'sales', 'monthly', 'calendar', 'reports'], dept: ['dept', 'calendar', 'monthly'], pm: ['dashboard', 'sales', 'monthly', 'inputs', 'dept', 'calendar', 'reports'], mgmt: ['dashboard', 'sales', 'monthly', 'inputs', 'dept', 'calendar', 'reports'] }[role] || Object.keys(A)).slice(); if (!this._legacy && this.isAdmin()) { A.team = 'Team & backups'; keys.push('team'); }
    return keys.map(k => [k, role === 'dept' && k === 'dept' ? 'My work' : A[k]]); }
  go(page) { const ok = this.navFor(this.state.role).some(([k]) => k === page); const pg = ok ? page : this.navFor(this.state.role)[0][0]; this.setState(s => ({ page: pg, ui: { ...s.ui, qSales: '', qMP: '', qDept: '', qCal: '' } })); if (pg === 'team') this.loadTeam(); if (pg === 'dashboard') this.loadStatus(); try { window.scrollTo(0, 0); } catch (e) {} }
  pill(s) { const c = this.E.ST[s] || ['#EEF0F4', '#4A4960']; return { stBg: c[0], stFg: c[1] }; }
  // 'Delayed by n working days' against the last saved planned date (brief 3.5)
  slipOf(ts) { return Math.max(0, ...ts.map(t => Math.max(+t.slip || 0, +(t.ov && t.ov.delay) || 0))); }
  stTxt(status, ts) { if (status !== 'Delayed') return status; const n = this.slipOf(ts); return n ? 'Delayed by ' + n + ' working day' + (n === 1 ? '' : 's') : 'Delayed'; }
  utilColor(p, t) { return p > 100 ? '#C8372D' : p >= t ? '#C27C0E' : '#2E8B57'; }
  utilWord(p, t) { return p > 100 ? 'Overloaded' : p >= t ? 'Near limit' : 'Room for more'; }
  get TONE() { return { late: { fg: '#B4232A', bg: '#FCEEEC', bd: '#F2C9C4' }, ok: { fg: '#1E7A46', bg: '#EAF5EE', bd: '#C3E3CF' }, warn: { fg: '#8A5A00', bg: '#FFF5DF', bd: '#F0D9A6' }, info: { fg: '#2549A6', bg: '#EEF3FC', bd: '#C9D7F2' }, none: { fg: '#3B3A52', bg: '#fff', bd: '#E4E4EC' } }; }
  tabs(list, cur, set) { return list.map(([k, l, x]) => ({ label: l, extra: x == null ? '' : String(x), onClick: () => set(k), bg: k === cur ? '#2E2878' : '#fff', fg: k === cur ? '#fff' : '#3B3A52', bd: k === cur ? '#2E2878' : '#DCDCE6' })); }
  cols(V) { return this.E.depts(V).map(k => ({ key: k, name: this.E.deptName(k, V), color: this.E.deptColor(k, V), custom: !this.E.STAGES.some(s => s.key === k) })); }
  monthChoices(V) { return this.months(V).map(m => [m, this.E.mLabel(m)]); }
  // Month chips: a sliding window of 6 months with ‹ › to see earlier/later months and "+ Month" to open a new month.
  monthTabs(key, cur, set, all) { const E = this.E, M = this.months(), cm = this.curMonth(), N = 6, ui = this.state.ui;
    let st = ui['mw_' + key]; if (st == null) st = Math.max(0, M.indexOf(cur && cur !== 'all' ? cur : cm) - 1); st = Math.max(0, Math.min(st, M.length - N));
    const canAdd = this.can('sales') || this.can('prod'); const list = []; if (all) list.push(['all', 'All months']);
    list.push(['<', '‹']); M.slice(st, st + N).forEach(m => list.push([m, E.mLabel(m, true)])); list.push(['>', '›']); if (canAdd) list.push(['+', '+ Month']);
    return this.tabs(list, cur, k => {
      if (k === '<') this.setUI({ ['mw_' + key]: Math.max(0, st - 3) });
      else if (k === '>') { if (st + N >= M.length) { this.toast(canAdd ? 'Last month shown. Press “+ Month” to open another month.' : 'No later months yet.'); return; } this.setUI({ ['mw_' + key]: st + 3 }); }
      else if (k === '+') { const nx = E.monthAdd(M[M.length - 1], 1); this.commit(d => { d.settings.extraMonths = (+d.settings.extraMonths || 0) + 1; }, 'Month opened for planning: ' + E.mLabel(nx)); this.setUI({ ['mw_' + key]: Math.max(0, M.length + 1 - N) }); this.toast(E.mLabel(nx) + ' added'); }
      else { set(k); this.setUI({ qSales: '', qMP: '', qDept: '', qCal: '' }); } }).map(t => (t.label === '‹' || t.label === '›') ? { ...t, label: t.label, bg: '#fff', fg: '#2E2878', bd: '#DCDCE6' } : t.label === '+ Month' ? { ...t, bg: '#fff', fg: '#2E2878', bd: '#2E2878' } : t); }
  boundMonth(m) { const M = this.months(); return m < M[0] ? M[0] : m > M[M.length - 1] ? M[M.length - 1] : m; }
  shedChoices() { return this.E.SHEDS.map(s => [s.id, s.name]); }
  // ---------- order details & documents ----------
  // Details that print on the Monthly Production Plan or are needed to plan. Tentative start is optional.
  missing(o) { const need = [['cust', 'customer'], ['poNo', 'PO number'], ['poDate', 'PO date'], ['delivery', 'expected delivery'], ['kv', 'voltage class']].concat(o && o.type === 'Distribution' ? [['utility', 'utility'], ['bis', 'BIS level']] : []); return need.filter(([k]) => !o || !String(o[k] || '').trim()).map(x => x[1]); }
  missTxt(o) { const m = this.missing(o); return m.length ? 'Missing: ' + m.join(', ') : ''; }
  DOC_KINDS = ['PO', 'GTP', 'Work order', 'Drawing', 'Other'];
  filesUrl() { const u = this.syncUrl(); return u ? u.replace(/plan(\?.*)?$/, 'files') : 'api/files'; }
  canDocs() { return this.can('sales') || this.can('prod'); }
  fmtSize(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  async uploadDocs(orderId, kind, files, done) {
    files = Array.from(files || []); if (!files.length) return;
    if (!/^https?:/.test(location.protocol)) { this.toast('Documents can be uploaded only on the live app.'); return; }
    const out = [];
    for (let i = 0; i < files.length; i++) { const file = files[i];
      this.setUI({ upl: { txt: 'Uploading ' + file.name + (files.length > 1 ? ' (' + (i + 1) + ' of ' + files.length + ')' : '') + '…', err: false } });
      try {
        const r = await fetch(this.filesUrl() + '?op=upload', { method: 'POST', headers: { 'Content-Type': 'application/json', ...this.syncHeaders() }, body: JSON.stringify({ name: file.name, orderId }) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) throw new Error('Wrong data key. Connect this device in Holidays & settings → Shared data.');
        if (r.status === 503) throw new Error('File storage is not set up on the server yet.');
        if (!r.ok || !j.putUrl) throw new Error(j.error || ('Server error ' + r.status));
        const u = await fetch(j.putUrl, { method: 'PUT', body: file });
        if (!u.ok) throw new Error('Upload failed (' + u.status + ')' + (u.status === 413 ? ': file is larger than 100 MB' : ''));
        out.push({ id: 'f' + Date.now().toString(36) + i, kind, name: file.name, path: j.path, size: file.size, at: new Date().toISOString(), by: this.who() });
      } catch (e) { this.setUI({ upl: { txt: (e && e.message) || 'Upload failed', err: true } }); if (out.length) done(out); return; } }
    this.setUI({ upl: { txt: out.length + ' file' + (out.length === 1 ? '' : 's') + ' uploaded.', err: false } }); done(out);
  }
  async openDoc(f) {
    const w = window.open('', '_blank');
    try { const r = await fetch(this.filesUrl() + '?op=open&path=' + encodeURIComponent(f.path), { headers: this.syncHeaders(), cache: 'no-store' }); const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(r.status === 401 ? 'Wrong data key' : (j.error || 'Could not open the file'));
      if (w) w.location = j.url; else location.href = j.url; }
    catch (e) { if (w) w.close(); this.toast((e && e.message) || 'Could not open the file'); }
  }
  docUrl(path) { const c = (this.state.ui.docUrls || {})[path]; return c && Date.now() - c.t < 8 * 60 * 1000 ? c.url : ''; }
  prefetchDocs(list) { this._dpend = this._dpend || {}; const need = (list || []).filter(f => f.path && !this.docUrl(f.path) && !this._dpend[f.path]); if (!need.length || !/^https?:/.test(location.protocol)) return;
    need.forEach(f => { this._dpend[f.path] = 1; fetch(this.filesUrl() + '?op=open&path=' + encodeURIComponent(f.path), { headers: this.syncHeaders(), cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(j => { delete this._dpend[f.path]; if (j && j.url) this.setState(s => ({ ui: { ...s.ui, docUrls: { ...(s.ui.docUrls || {}), [f.path]: { url: j.url, t: Date.now() } } } })); }).catch(() => { delete this._dpend[f.path]; }); }); }
  async removeDocBlob(path) { try { await fetch(this.filesUrl() + '?op=delete', { method: 'POST', headers: { 'Content-Type': 'application/json', ...this.syncHeaders() }, body: JSON.stringify({ path }) }); } catch (e) {} }
  docsField(orderId, list, onAdd, onRemove) { const ui = this.state.ui, can = this.canDocs(), kind = ui.docKind || 'PO';
    return { files: true, span: 2, label: 'Documents · PO, GTP, work order, drawings (optional)', can, list: (list || []).map(f => ({ ...f })), kind, orderId, onAdd, onRemove }; }
  openDocs(o) { this.setUI({ upl: null }); this.openForm('docs', o.id, {}, { label: o.cust + ' · ' + o.rating }); }
  planLabel(d, pid) { const p = d.plans.find(x => x.id === pid); const o = p && d.orders.find(x => x.id === p.orderId); return o ? o.cust + ' ' + o.rating : 'Order'; }

  // ---------- generic Add / Edit form ----------
  openForm(kind, id, values, extra) { this.setUI({ form: { kind, id, values, extra: extra || {} }, fsec: kind === 'order' && id ? { po: true } : {} }); }
  fv(k, v) { this.setState(s => { const f = s.ui.form, vals = { ...f.values, [k]: v };
      // Suggest the shed from rating and type (shed rules) until the user picks a shed themselves.
      if (k === 'shed') vals._shedSet = true;
      // shed is chosen by the production head; no automatic suggestion
      return { ui: { ...s.ui, form: { ...f, values: vals } } }; }); }
  formSpec(V, S) {
    const f = this.state.ui.form; if (!f) return null; const E = this.E, v = f.values;
    const inp = (k, label, type, o) => ({ k, label, type: type || 'text', ...(o || {}) });
    const ch = (k, label, opts, o) => ({ k, label, choice: opts, ...(o || {}) });
    const head = label => ({ head: true, label }); const sel = (k, label, opts, o) => ({ k, label, select: opts, ...(o || {}) });
    if (f.kind === 'order') { const sec = this.state.ui.fsec || {}, miss = this.missing(v).filter(x => x !== 'customer'), nf = (v.files || []).length;
      const S_ = (key, label, info, tone) => ({ sect: true, key, label, info, tone, open: !!sec[key], onT: () => this.setUI({ fsec: { ...sec, [key]: !sec[key] } }) });
      const techN = ['epc', 'utility', 'kv', 'bis'].filter(k => String(v[k] || '').trim()).length;
      const techInfo = [v.material === 'CU' ? 'Copper' : 'Aluminium', (v.phase || '3') + ' phase', v.kv || '', techN ? '' : 'EPC, utility, voltage optional'].filter(Boolean).join(' · ');
      const sh = this.shedChoices().find(x => x[0] === v.shed);
      return { title: f.id ? 'Edit order' : 'Add order', sub: f.id ? 'Sales priority plan' : 'Only the first four boxes are needed now. Open the other sections when you have the details.', save: f.id ? 'Save order' : 'Add order', del: f.id ? 'Delete order' : null, fields: [
      inp('cust', 'Customer name', 'text', { ph: 'e.g. ACME Solar Holdings', span: 2 }), inp('rating', 'Rating', 'text', { ph: 'e.g. 3.8 MVA or 250 kVA' }), inp('qty', 'Quantity (nos)', 'number'),
      ch('type', 'Type', [['IDT', 'IDT'], ['Power', 'Power'], ['Distribution', 'Distribution']], { span: 2 }),
      sel('month', 'Production month', this.monthChoices(V)), inp('pri', 'Priority number (1 = most important)', 'number'), ch('spl', 'Sales priority', this.LV(), { span: 2 }),
      S_('po', 'PO & dates', miss.length ? miss.length + ' missing · can be added later' : 'Complete', miss.length ? 'warn' : 'ok'),
      ...(sec.po ? [inp('poNo', 'PO number', 'text', { ph: 'e.g. ACME/PO/2026/118' }), inp('poDate', 'PO date', 'date'), inp('delivery', 'Expected delivery', 'date'), inp('startPlan', 'Tentative production start', 'date')] : []),
      S_('tech', 'Customer & technical details', techInfo, 'none'),
      ...(sec.tech ? [inp('epc', 'EPC contractor', 'text'), inp('utility', 'Utility name', 'text'), inp('kv', 'Voltage class', 'text', { ph: 'e.g. 33/0.690 kV' }), inp('bis', 'BIS level', 'text'),
        ch('material', 'Winding material', [['AL', 'Aluminium'], ['CU', 'Copper']]), ch('phase', 'Phase', [['1', '1 phase'], ['3', '3 phase']])] : []),
      S_('plan', 'Status & remarks', [v.status || 'Approved', v.remarks ? 'has remarks' : ''].filter(Boolean).join(' · '), v.status && v.status !== 'Approved' ? 'warn' : 'none'),
      ...(sec.plan ? [ch('status', 'Status', [['Approved', 'Approved'], ['Under approval', 'Under approval'], ['Submission pending', 'Submission pending'], ['LOI pending', 'LOI pending'], ['Hold', 'Hold']], { span: 2 }), inp('remarks', 'Remarks', 'text', { span: 2 })] : []),
      S_('docs', 'Documents', nf ? nf + ' file' + (nf === 1 ? '' : 's') + ' attached' : 'PO, GTP, work order, drawings', 'none'),
      ...(sec.docs ? [this.docsField(f.id || f.extra.newId, v.files || [], add => this.fv('files', [...(this.state.ui.form.values.files || []), ...add]), x => this.fv('files', (this.state.ui.form.values.files || []).filter(y => y.id !== x.id)))] : [])] }; }
    if (f.kind === 'planorders') { const ids = f.extra.ids || [], fs = [];
      ids.forEach(id => { const o = V.orders.find(x => x.id === id); if (!o) return; const m0 = v['m0_' + id] || this.curMonth(); const rsv = Math.max(0, Math.round(+v['rs_' + id] || 0)), qs = [0, 1, 2].map(i => Math.max(0, Math.round(+v['q_' + id + '_' + i] || 0))), tot = qs[0] + qs[1] + qs[2], bal = (+o.qty || 0) - rsv - tot;
        fs.push(head(o.cust + ' · ' + o.rating + ' · order qty ' + o.qty + ' nos · sales priority ' + o.pri + ' (' + this.spl(o) + ')'));
        fs.push(ch('sh_' + id, 'Shed (you choose)', this.shedChoices(), { span: 2 }));
        fs.push(ch('ppl_' + id, 'Production priority (sales said: ' + this.spl(o) + ')', this.LV(), { span: 2 }));
        fs.push(inp('seq_' + id, 'Production sequence no.', 'number'), sel('m0_' + id, 'First month', this.monthChoices(V)), inp('rs_' + id, 'Ready stock (nos already made)', 'number'));
        [0, 1, 2].forEach(i => fs.push(inp('q_' + id + '_' + i, 'Qty for ' + E.mLabel(E.monthAdd(m0, i)), 'number')));
        fs.push({ note: true, span: 2, color: bal < 0 ? '#B4232A' : '#3B3A52', bg: bal < 0 ? '#FCEEEC' : '#FBFBFD', text: bal < 0 ? 'Ready stock + months = ' + (rsv + tot) + ' nos, more than the total order quantity of ' + o.qty + '. Reduce a month.' : 'Total order qty ' + o.qty + ' · ready stock ' + rsv + ' · total scheduled ' + tot + ' · balance order qty ' + bal + (bal ? '' : ' (whole order covered)') + ' · balance after ' + E.mLabel(m0) + ': ' + Math.max(0, (+o.qty || 0) - rsv - qs[0]) + ' nos.' }); });
      return { title: ids.length === 1 ? 'Plan this order' : 'Plan ' + ids.length + ' orders', sub: 'Choose the shed and how many nos you will make in each month, like the monthly production plan.', save: 'Add to plan', fields: fs }; }
    if (f.kind === 'xl') { const mk = v.mk || this.curMonth(), dirty = !!this.state.draft, bl = this.blOf(this.state.data, mk), mon = E.mLabel(mk) + ' to ' + E.mLabel(E.monthAdd(mk, 2));
      const units = [...new Set(E.SHEDS.map(s => s.unit))];
      const dl = which => dirty ? this.ask({ title: 'Unsaved changes', body: 'The Excel file is made from the saved plan. Save your changes first, or download the last saved plan.', okLabel: 'Save and download', ok: () => { this.applyDraft(); setTimeout(() => this.xlMonthly(mk, which), 120); } }) : this.xlMonthly(mk, which);
      const lastSaved = which => ({ action: true, span: 2, label: '', act: 'Download last saved plan', onAct: () => this.xlMonthly(mk, which) });
      return { title: 'Download Excel', sub: 'Form MEPL/Prod./PP/05 layout: header, logo, columns, totals and the capacity sheet.', save: 'Close', fields: [
        sel('mk', 'Month', this.monthChoices(V), { span: 2 }),
        ...(dirty ? [{ note: true, span: 2, text: 'You have unsaved changes. The file uses the saved plan unless you save first.', color: '#8A5800', bg: '#FFF8E6' }] : []),
        { action: true, span: 2, label: '', act: 'Monthly Production Plan · ' + mon + (bl ? ' · current' : ''), onAct: () => dl('current') },
        ...(dirty ? [lastSaved('current')] : []),
        ...(bl && (bl.original.rows || []).length ? [{ action: true, span: 2, label: '', act: 'Monthly Production Plan · ' + mon + ' · Original (frozen ' + E.fmtS(bl.original.at.slice(0, 10)) + ')', onAct: () => this.xlMonthly(mk, 'orig') }] : []),
        ...((bl && bl.revs) || []).map((r, i) => ({ action: true, span: 2, label: '', act: 'Monthly Production Plan · ' + mon + ' · Revision ' + (i + 1) + ' (' + E.fmtS(r.at.slice(0, 10)) + ')', onAct: () => this.xlMonthly(mk, 'rev:' + (i + 1)) })),
        head('More downloads'),
        ...units.map(u => ({ action: true, span: 2, label: '', act: 'Daily Production Record · ' + u + ' · ' + E.mLabel(mk), onAct: () => this.xlDaily(u, mk) })),
        { action: true, span: 2, label: '', act: 'Stage dates for every transformer (CSV)', onAct: () => this.planCsvFor(mk) }] }; }
    if (f.kind === 'docs') { const o = V.orders.find(x => x.id === f.id) || this.state.data.orders.find(x => x.id === f.id); if (!o) return null; const m = this.missTxt(o);
      return { title: 'Documents', sub: f.extra.label + (o.poNo ? ' · PO ' + o.poNo : '') + (o.poDate ? ' · ' + E.fmt(o.poDate) : ''), save: 'Close', fields: [
        ...(m ? [{ note: true, span: 2, text: m + (this.can('sales') ? '. Fill these in with Edit on the Sales Plan.' : ''), color: '#8A5800', bg: '#FFF8E6' }] : []),
        this.docsField(o.id, o.files || [], add => this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x.files = [...(x.files || []), ...add]; }, 'Documents added to ' + o.cust + ' ' + o.rating + ': ' + add.map(a => a.kind + ' ' + a.name).join(', ')),
          x => { this.removeDocBlob(x.path); this.commit(d => { const y = d.orders.find(z => z.id === o.id); if (y) y.files = (y.files || []).filter(z => z.id !== x.id); }, 'Document removed from ' + o.cust + ' ' + o.rating + ': ' + x.name); })] }; }
    if (f.kind === 'split' || f.kind === 'jsplit') { const tot = f.extra.qty; return { title: f.kind === 'jsplit' ? 'Split this order into two parts' : 'Split into two priorities', sub: f.extra.label + ' · ' + tot + ' nos. The second part becomes a separate line with its own priority, shed and months.', save: 'Split', fields: [
      inp('a', 'Keep in this line (nos)', 'number'), { k: '_b', label: 'New line gets (nos)', type: 'number', value: String(Math.max(0, tot - (+v.a || 0))), ro: true }, inp('pri', 'Priority of new line', 'number'), ...(f.kind === 'jsplit' ? [ch('shed', 'Shed for the new part', this.shedChoices(), { span: 2 }), { note: true, span: 2, color: '#3B3A52', bg: '#FBFBFD', text: 'Give the new part its own months in Production Inputs or the Monthly Plan.' }] : [])] }; }
    if (f.kind === 'job') {
      const p = V.plans.find(x => x.id === f.id); const fields = [head('1 · Basic'), inp('seq', 'Production priority', 'number'), inp('qty', 'Quantity (nos)', 'number'), inp('batch', 'Lot size (nos made together)', 'number', { ph: '1 for IDT; 25 for distribution lots' }),
        sel('month', 'Production month', this.monthChoices(V)),
        head('2 · Production dates'), { note: true, span: 2, text: this.autoTxt(S, f.id), color: '#2E2878', bg: '#EFEEF8' },
        inp('start', 'Start production on (blank = app decides)', 'date'), inp('target', 'Finish production by', 'date'),
        { action: true, span: 2, label: '', act: 'Suggest a start date to finish by that date', onAct: () => this.suggestStart(f.id) },
        { action: true, span: 2, label: '', act: 'Plan dates per transformer and department (staging) →', onAct: () => this.openDates(f.id) },
        ch('paused', 'Production', [['no', 'Running'], ['yes', 'Paused']], { span: 2 }),
        head('3 · Technical details'), inp('i_kv', 'Voltage class (kV)', 'text', { ph: 'e.g. 33/4×0.690 kV' }), ch('i_material', 'Winding material', [['AL', 'Aluminium'], ['CU', 'Copper']]), ch('i_phase', 'Phase', [['1', '1 phase'], ['3', '3 phase']]),
        inp('i_bis', 'BIS / energy level'), inp('i_utility', 'Utility / end customer')];
      (V.settings.infoFields || []).forEach(x => fields.push(inp('i_' + x.key, x.label)));
      fields.push(inp('remarks', 'Remarks', 'text', { span: 2 }), head('4 · Shed (you choose)'), ch('shed', 'Shed', this.shedChoices(), { span: 2 }),
        head('5 · Stages · days, and machines or manpower per transformer (0 days = not needed)'));
      (p ? p.stages : []).forEach(s => { fields.push(inp('d_' + s.key, s.name + ' · days', 'number', { step: '0.5' })); fields.push(inp('n_' + s.key, s.name + ' · machines per transformer', 'number')); });
      return { title: 'Edit order inputs', sub: f.extra.label, save: 'Save', del: 'Remove from plan', fields };
    }
    if (f.kind === 'dates') return this.datesSpec(V, S, f);
    if (f.kind === 'user') { const v = f.values; return { title: f.id ? 'Edit ' + (v.name || 'person') : 'Add a person', sub: f.id ? 'Changing the role or department signs them out so it takes effect at their next sign-in.' : 'They get a link to set their own password.', save: f.id ? 'Save' : 'Add and get link', fields: [
      inp('name', 'Full name', 'text', { ph: 'e.g. Rajesh Sharma' }), inp('email', 'Email (used to sign in)', 'email', { ph: 'name@marsons.co.in' }),
      ch('role', 'Role', [['pm', 'Production Head (edit everything)'], ['sales', 'Sales (orders only)'], ['mgmt', 'Management · view only'], ['view', 'Others · view only'], ['dept', 'Supervisor (one department)']], { span: 2 }),
      ...(v.role === 'dept' ? [ch('dept', 'Department', E.depts(V).map(k => [k, E.deptName(k, V)]), { span: 2 })] : []),
      ...(f.id ? [ch('active', 'Account', [['yes', 'Active'], ['no', 'Disabled']], { span: 2 })] : []),
      { note: true, span: 2, text: { pm: 'Production Head: full access. Plans the month, records Start / Done / delays for every department, and manages this Team page.', dept: 'Supervisor: sees the plan; can only press Start / Done / Report delay for their own department.', sales: 'Sales: adds, edits, splits and prioritises orders and uploads documents. Cannot change the production plan.', mgmt: 'Management: can see everything, including the live shop-floor feed and backups, but cannot change anything.', view: 'Others: can see the plan, calendar, departments and reports, but cannot change anything.' }[v.role] || '', color: '#3B3A52', bg: '#FBFBFD' }] }; }
    if (f.kind === 'newjob') return { title: 'Add order to production', sub: 'Goes straight into the monthly plan, marked “Added by production head”. The sales department’s plan is not changed.', save: 'Add to plan', fields: [
      inp('cust', 'Customer name', 'text', { span: 2 }), inp('rating', 'Rating', 'number', { ph: v.runit === 'kVA' ? 'e.g. 250' : 'e.g. 3.6', step: 'any' }), sel('runit', 'Rating unit', [['MVA', 'MVA'], ['kVA', 'kVA']]), inp('kv', 'Voltage class', 'text'), inp('qty', 'Quantity (nos)', 'number'),
      ch('material', 'Winding material', [['AL', 'Aluminium'], ['CU', 'Copper']]), ch('phase', 'Phase', [['1', '1 phase'], ['3', '3 phase']]),
      ch('type', 'Type', [['IDT', 'IDT'], ['Power', 'Power'], ['Distribution', 'Distribution']], { span: 2 }),
      ch('shed', 'Shed', this.shedChoices(), { span: 2 }), sel('month', 'Production month', this.monthChoices(V)), inp('delivery', 'Delivery date', 'date')] };
    if (f.kind === 'input') return { title: f.id ? 'Edit production input' : 'Add production input', sub: f.id ? 'Renaming applies to every order.' : 'Adds a new stage for every order, e.g. Painting or Customer inspection.', save: f.id ? 'Save' : 'Add input', del: f.id ? 'Delete this input' : null, fields: [
      inp('name', 'Name', 'text', { ph: 'e.g. Painting', span: 2 }), ...(f.id ? [] : [inp('days', 'Days per transformer (default)', 'number', { step: '0.5' })]),
      ch('after', 'Comes after', this.cols(V).filter(c => c.key !== f.id).map(c => [c.key, c.name]).concat([['', 'Nothing (runs in parallel)']]), { span: 2 }), ...(f.id || !f.extra.pid ? [] : [ch('scope', 'Add to', [['one', 'Only this order'], ['all', 'All orders']], { span: 2 })])] };
    if (f.kind === 'task') { const t = S.byId[f.id], pm = this.can('prod'); return { title: pm ? 'Update activity' : 'Update / report delay', sub: t ? t.cust + ' · ' + t.rating + ' · ' + t.job + ' · ' + t.name + ' · planned ' + E.fmt(t.startDate) + ' – ' + E.fmt(t.endDate) + (t.ov.delay ? ' · already +' + t.ov.delay + ' day(s) reported' : '') : '', save: 'Save', del: pm ? 'Skip this stage for this transformer' : null, fields: [
      ch('state', 'Status', [['Scheduled', 'Not started'], ['In progress', 'Started'], ['Completed', 'Done']], { span: 2 }),
      ...(pm ? [inp('start', 'Planned start date', 'date')] : []), inp('extra', 'Extra days needed (delay)', 'number', { step: '0.5', ph: 'e.g. 1' }), inp('reason', 'Reason for delay', 'text', { span: pm ? 2 : 1, ph: 'e.g. copper not received' }),
      ch('reasonPick', 'Common reasons', [['Material not received', 'Material not received'], ['Machine breakdown', 'Machine breakdown'], ['Manpower short', 'Manpower short'], ['Rework / quality', 'Rework / quality'], ['Power cut', 'Power cut']], { span: 2 }),
      inp('note', 'Note for the production head', 'text', { span: 2 })] }; }
    if (f.kind === 'stage') { const p = V.plans.find(x => x.id === f.extra.pid); return { title: 'Edit stage', sub: f.extra.label, save: 'Save', fields: [inp('name', 'Stage name', 'text', { span: 2 }),
      ch('after', 'Starts after (pick all that must finish first)', (p ? p.stages : []).filter(s => s.key !== f.id).map(s => [s.key, s.name]), { span: 2, multi: true })] }; }
    if (f.kind === 'field') return { title: f.id ? 'Edit field' : (v.group === 'prod' ? 'Add production variable' : 'Add detail field'), sub: 'Appears on every order. Examples: Cooling type, Tap changer, Drawing no.', save: 'Save', del: f.id ? 'Delete field' : null, fields: [
      inp('label', 'Name', 'text', { span: 2, ph: 'e.g. Capacity utilisation %' }), ch('type', 'Value is', [['text', 'Text'], ['number', 'Number']]), ch('group', 'Show under', [['tech', 'Technical details'], ['prod', 'Production variables']])] };
    if (f.kind === 'holiday') return { title: f.id != null ? 'Edit holiday' : 'Add holiday', sub: 'No production on this day.', save: 'Save', del: f.id != null ? 'Delete holiday' : null, fields: [inp('date', 'Date', 'date'), inp('name', 'Name')] };
    return null;
  }
  autoTxt(S, pid) { const E = this.E, P = S.P[pid]; if (!P || !P.tasks.length) return 'Not scheduled yet.'; const p = P.plan;
    const staged = p.ustart && Object.values(p.ustart).some(Boolean), pins = P.tasks.filter(t => t.pinned && !t.ov.aStart).length;
    return 'Current plan: starts ' + E.fmtL(P.startDate) + ', ready ' + E.fmtL(P.endDate) + (p.target ? (P.late ? ' · after the finish-by date' : ' · on time') : '') + '.' + (staged ? ' Some transformers have their own start dates.' : '') + (pins ? ' ' + pins + ' stage date' + (pins === 1 ? ' is' : 's are') + ' fixed by hand.' : '') + ' Leave the start blank and the app picks the earliest slot the machines allow.'; }
  suggestStart(pid) { const E = this.E, f = this.state.ui.form, v = f.values, V = this.state.draft || this.state.data, S0 = this.sched(V);
    const target = v.target; if (!target) { this.toast('Enter a “Finish production by” date first.'); return; }
    const base = this.clone(V), p = base.plans.find(x => x.id === pid); if (!p) return; const cal = S0.cal; const ti = S0.todayI;
    const endFor = i => { p.start = cal[i]; const S = E.schedule(base); const P = S.P[pid]; return P && P.tasks.length ? P.endDate : cal[i]; };
    let lo = ti, hi = Math.max(ti, S0.T(target)); if (endFor(lo) > target) { this.fv('start', ''); this.toast('Cannot finish by ' + E.fmt(target) + '. Earliest possible finish is ' + E.fmt(endFor(lo)) + '. Start left blank so it starts as soon as possible.'); return; }
    while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (endFor(mid) <= target) lo = mid; else hi = mid - 1; }
    this.fv('start', cal[lo]); this.toast('Suggested start ' + E.fmt(cal[lo]) + ' → ready ' + E.fmt(endFor(lo)) + '. Press Save to keep it.'); }
  openDates(pid) { const V = this.state.draft || this.state.data, S = this.sched(V), P = S.P[pid]; if (!P) return; const p = P.plan, v = { hPer: '', hFrom: this.curMonth() };
    P.units.forEach(u => { v['us_' + u.u] = (p.ustart || {})[u.u] || ''; u.tasks.forEach(t => { v['pin_' + u.u + '_' + t.key] = t.ov.pin || ''; }); });
    this.openForm('dates', pid, v, { label: P.order.cust + ' · ' + P.order.rating }); }
  datesSpec(V, S, f) { const E = this.E, P = S.P[f.id]; if (!P) return null; const v = f.values, p = P.plan; const keys = p.stages.filter(s => s.on && +s.days > 0);
    const U = P.units.slice(0, 80); const short = s => { const x = E.STAGES.find(y => y.key === s.key); return x ? x.short || s.name : s.name; };
    const head = [{ name: 'No. / Lot', color: 'transparent' }, { name: 'Can start from', color: '#2E2878' }, ...keys.map(s => ({ name: s.name + ' · start', color: E.deptColor(s.dept, V) }))];
    const cells = []; U.forEach(u => { cells.push({ isLabel: true, label: this.lotL(P, u), sub: (u.cm ? 'for ' + E.mLabel(u.cm).slice(0, 3) + ' · ' : '') + 'ready ' + E.fmt(u.endDate) + (u.done ? ' · done' : ''), bg: '#fff' });
      cells.push({ isDate: true, value: v['us_' + u.u] || '', ro: u.started, onChange: e => this.fv('us_' + u.u, e.target.value), sub: u.started ? 'already started' : v['us_' + u.u] ? 'held until this date' : 'with the order', subFg: '#6E6D82', bd: v['us_' + u.u] ? '#2E2878' : '#DCDCE6', bg: '#FBFBFE' });
      keys.forEach(s => { const t = u.tasks.find(x => x.key === s.key); const k = 'pin_' + u.u + '_' + s.key, val = v[k] || '', lock = !t || !!t.ov.aStart || t.done;
        cells.push({ isDate: true, value: val, ro: lock, onChange: e => this.fv(k, e.target.value), bd: val ? '#2E2878' : '#DCDCE6', bg: '#fff', subFg: t && t.status === 'Delayed' ? '#B42318' : '#6E6D82',
          sub: !t ? '—' : t.done ? 'done ' + E.fmt(t.ov.aEnd || t.endDate) : t.ov.aStart ? 'started ' + E.fmt(t.ov.aStart) : (val ? 'fixed · ' : 'auto · ') + E.fmt(t.startDate) + (t.eI > t.sI ? '–' + E.fmt(t.endDate) : '') }); }); });
    return { title: 'Plan dates · per transformer and department', sub: f.extra.label + ' · order qty ' + P.plan.qty + ' nos · now ' + E.fmt(P.startDate) + ' → ' + E.fmt(P.endDate), save: 'Apply dates', wide: true, fields: [
      { note: true, span: 2, color: '#3B3A52', bg: '#FBFBFD', text: 'Leave a box empty to let the app decide. “Can start from” holds that transformer or lot until the date. A date under a department fixes when that department starts it (e.g. tank on 10 Jan); the stages after it follow automatically. Grey boxes have already started.' },
      { k: 'hPer', label: 'Quick fill: nos per month', type: 'number', ph: 'e.g. 2' }, { k: 'hFrom', label: 'Starting from month', select: this.monthChoices(V) },
      { action: true, span: 2, label: '', act: 'Fill “Can start from” month by month', onAct: () => { const n = Math.max(1, Math.round(+this.state.ui.form.values.hPer || 0)); if (!+this.state.ui.form.values.hPer) { this.toast('Enter how many nos per month'); return; } let m = this.state.ui.form.values.hFrom || this.curMonth();
        const vals = { ...this.state.ui.form.values }; const floor = [p.start || '', E.todayISO()].sort().pop(); U.filter(u => !u.started).forEach((u, i) => { const mk = E.monthAdd(m, Math.floor(i / n)); let dt = mk + '-01'; if (floor > dt) dt = floor.slice(0, 7) === mk ? floor : (floor > E.monthAdd(mk, 1) + '-01' ? floor : dt); vals['us_' + u.u] = dt; }); this.setUI({ form: { ...this.state.ui.form, values: vals } }); this.toast('Filled. Check the dates, then Apply.'); } },
      { action: true, span: 2, label: '', act: 'Clear all dates (let the app decide)', onAct: () => { const vals = { ...this.state.ui.form.values }; Object.keys(vals).forEach(k => { if (/^(us|pin)_/.test(k)) vals[k] = ''; }); this.setUI({ form: { ...this.state.ui.form, values: vals } }); } },
      { grid: true, span: 2, label: P.jobs > 80 ? 'First 80 shown' : '', gh: head, cols: '120px 150px repeat(' + keys.length + ', minmax(140px, 1fr))', minW: (270 + keys.length * 145) + 'px', cells }] }; }
  formSave() {
    const f = this.state.ui.form, v = f.values, E = this.E, V = this.state.draft || this.state.data, S = this.sched(V); const close = () => this.setUI({ form: null });
    if (f.kind === 'order') { if (!v.cust || !v.rating) { this.toast('Please enter customer and rating'); return; }
      if (!this.E.mva(v.rating)) { this.toast('Rating must include MVA or kVA, e.g. 3.6 MVA or 250 kVA'); return; }
      const dn = f.id ? ((this.prog(V, S)[f.id] || {}).done || 0) : 0; if (f.id && Math.round(+v.qty || 0) < dn) { this.toast(dn + ' nos already completed. Quantity cannot be less than ' + dn + '.'); return; }
      const o = { spl: v.spl || 'Medium', cust: v.cust, epc: v.epc || '', utility: v.utility || '', rating: v.rating, kv: v.kv || '', material: v.material || '', phase: v.phase || '3', bis: v.bis || '', type: v.type, qty: Math.max(1, +v.qty || 1), shed: v.shed, month: v.month, delivery: v.delivery || '', status: v.status, remarks: v.remarks || '', poNo: (v.poNo || '').trim(), poDate: v.poDate || '', startPlan: v.startPlan || '', files: v.files || [] };
      const old = f.id ? (this.state.data.orders.find(y => y.id === f.id) || {}) : {}; (old.files || []).filter(a => !o.files.some(b => b.id === a.id)).forEach(a => this.removeDocBlob(a.path)); this._keepUploads = true;
      if (f.id) this.commit(d => { const x = d.orders.find(y => y.id === f.id); const was = { s: x.startPlan || '', t: x.delivery || '' }; Object.assign(x, o); if (+v.pri && +v.pri !== x.pri) this.reorder(d, x.id, +v.pri);
        d.plans.filter(p => p.orderId === x.id).forEach(p => { if ((p.start || '') === was.s) p.start = o.startPlan; if ((p.target || '') === was.t) p.target = o.delivery; }); }, 'Sales: edited ' + o.cust + ' ' + o.rating);
      else this.commit(d => { const id = f.extra.newId || ('o' + Date.now().toString(36)); d.orders.push({ id, pri: 9999, extra: {}, ...o }); this.reorder(d, id, +v.pri || d.orders.length); }, 'Sales: added ' + o.cust + ' ' + o.rating + ' × ' + o.qty);
      close(); this.toast('Order saved'); return; }
    if (f.kind === 'split') { const a = Math.max(1, Math.round(+v.a || 0)), b = f.extra.qty - a; if (b < 1) { this.toast('Both parts need at least 1'); return; }
      const bal = (this.prog(V, S)[f.id] || {}).balance; if (bal != null && b > bal) { this.toast('Only ' + bal + ' nos are still to be made. The new line can get at most ' + bal + '.'); return; }
      this.commit(d => { const x = d.orders.find(y => y.id === f.id); x.qty = a; const id = 'o' + Date.now().toString(36); d.orders.push({ ...x, id, qty: b, pri: 9999, remarks: (x.remarks ? x.remarks + ' · ' : '') + 'split' }); this.reorder(d, id, +v.pri || x.pri + 1); }, 'Sales: split ' + f.extra.label + ' into ' + a + ' + ' + b);
      close(); this.toast('Split done. Production manager will see the new line.'); return; }
    if (f.kind === 'jsplit') { const a = Math.max(1, Math.round(+v.a || 0)), b = f.extra.qty - a; if (b < 1) { this.toast('Both parts need at least 1'); return; }
      const PP = S.P[f.id], dn = PP ? PP.units.filter(u => u.done).reduce((x, u) => x + u.unitsIn, 0) : 0; if (a < dn) { this.toast(dn + ' nos are already done, so keep at least ' + dn + ' in this line.'); return; }
      this.propose(d => { const p = d.plans.find(y => y.id === f.id); p.qty = a; const np = JSON.parse(JSON.stringify(p)); np.id = p.id + '_' + Date.now().toString(36).slice(-4); np.qty = b; np.seq = +v.pri || p.seq + 0.5; delete np.mq; delete np.rs; delete np.readyF; if (v.shed) np.shed = v.shed; if (Object.values(p.mq || {}).reduce((x, n) => x + (+n || 0), 0) + (+p.rs || 0) > a) delete p.mq; d.plans.push(np); }, 'jsplit:' + f.id + Date.now(), f.extra.label + ': split into ' + a + ' + ' + b + ' (new part priority ' + (v.pri || '') + ')');
      close(); return; }
    if (f.kind === 'job') { const lbl = f.extra.label;
      this.propose(d => { const p = d.plans.find(y => y.id === f.id); if (!p) return; p.seq = +v.seq; p.qty = +v.qty; p.batch = Math.max(1, +v.batch || 1); p.shed = v.shed; p.month = v.month; p.start = v.start || ''; p.target = v.target || ''; p.remarks = v.remarks || ''; p.paused = v.paused === 'yes'; p.flex = v.flex === 'yes'; p.info = p.info || {}; Object.keys(v).forEach(k => { if (k.startsWith('i_')) p.info[k.slice(2)] = v[k]; });
        p.stages.forEach(s => { if (v['d_' + s.key] !== undefined) s.days = v['d_' + s.key] === '' ? 0 : +v['d_' + s.key]; if (v['n_' + s.key] !== undefined) s.need = Math.max(1, +v['n_' + s.key] || 1); }); }, 'job:' + f.id + Date.now(), lbl + ': order inputs edited');
      close(); return; }
    if (f.kind === 'docs' || f.kind === 'xl') { close(); return; }
    if (f.kind === 'planorders') { const ids = f.extra.ids || [], orders = ids.map(id => V.orders.find(x => x.id === id)).filter(Boolean);
      const miss = orders.filter(o => !v['sh_' + o.id]); if (miss.length) { this.toast('Choose a shed for ' + miss.map(o => o.cust).join(', ')); return; }
      const over = orders.filter(o => [0, 1, 2].reduce((a, i) => a + Math.max(0, Math.round(+v['q_' + o.id + '_' + i] || 0)), 0) + Math.max(0, Math.round(+v['rs_' + o.id] || 0)) > (+o.qty || 0)); if (over.length) { this.toast('Ready stock + monthly quantities are more than the order quantity for ' + over.map(o => o.cust).join(', ')); return; }
      this.propose(d => { let nextSeq = (d.plans.length ? Math.max(...d.plans.map(x => +x.seq || 0)) : 0) + 1; orders.slice().sort((a, b) => a.pri - b.pri).forEach(o0 => { const o = d.orders.find(x => x.id === o0.id); if (!o || d.plans.some(p => p.orderId === o.id)) return; const m0 = v['m0_' + o.id] || this.curMonth(), mq = {};
        [0, 1, 2].forEach(i => { const n = Math.max(0, Math.round(+v['q_' + o.id + '_' + i] || 0)); if (n) mq[E.monthAdd(m0, i)] = n; });
        const pp = this.planFromOrder(d, o, { shed: v['sh_' + o.id], seq: +v['seq_' + o.id] || nextSeq++, mq: Object.keys(mq).length ? mq : null }); pp.ppl = v['ppl_' + o.id] || this.spl(o); }); }, 'plan' + Date.now(), (orders.length === 1 ? orders[0].cust : orders.length + ' orders') + ' added to the production plan');
      close(); return; }
    if (f.kind === 'user') { const body = { id: f.id || undefined, name: (v.name || '').trim(), email: (v.email || '').trim(), role: v.role, dept: v.role === 'dept' ? v.dept : null, active: v.active !== 'no' };
      if (!body.name || !body.email) { this.toast('Enter the name and email'); return; }
      this.teamPost('saveuser', body, f.id ? 'Saved ' + body.name : null).then(j => { if (!j) return; close(); if (j.link) this.showLink(j.user, j.link); }); return; }
    if (f.kind === 'dates') { const P = S.P[f.id]; if (!P) { close(); return; } let n = 0;
      this.propose(d => { const p = d.plans.find(y => y.id === f.id); if (!p) return; const us = {};
        P.units.forEach(u => { const x = v['us_' + u.u]; if (x) us[u.u] = x; if (((p.ustart || {})[u.u] || '') !== (x || '')) n++;
          u.tasks.forEach(t => { if (t.ov.aStart || t.done) return; const k = 'pin_' + u.u + '_' + t.key, nv = v[k] || '', cur = (d.overrides[t.id] || {}).pin || ''; if (nv === cur) return; n++;
            if (nv) d.overrides[t.id] = { ...(d.overrides[t.id] || {}), pin: nv, shed: t.shed }; else if (d.overrides[t.id]) { const o = { ...d.overrides[t.id] }; delete o.pin; if (Object.keys(o).filter(z => z !== 'shed').length) d.overrides[t.id] = o; else delete d.overrides[t.id]; } }); });
        if (Object.keys(us).length) p.ustart = us; else delete p.ustart; }, 'dates:' + f.id + Date.now(), f.extra.label + ': dates per transformer and department planned');
      close(); if (n) this.toast('Dates set. Press Save to keep them.'); return; }
    if (f.kind === 'newjob') { if (!v.cust || !v.rating) { this.toast('Please enter customer and rating'); return; } if (!v.shed) { this.toast('Choose the shed'); return; }
      if (/^\s*[0-9.]+\s*$/.test(String(v.rating))) v.rating = String(v.rating).trim() + ' ' + (v.runit || 'MVA');
      if (!E.mva(v.rating)) { this.toast('Enter the rating as a number, e.g. 3.6 (MVA) or 250 (kVA)'); return; }
      const id = 'o' + Date.now().toString(36);
      this.propose(d => { const q = Math.max(1, +v.qty || 1), npri = 1000 + d.orders.filter(x => x.src === 'prod').length + 1;
        const o = { id, src: 'prod', by: this.who(), pri: npri, cust: v.cust, epc: '', utility: '', rating: v.rating, kv: v.kv || '', material: v.material || 'AL', phase: v.phase || '3', bis: '', extra: {}, type: v.type, qty: q, shed: v.shed, month: v.month, delivery: v.delivery || '', status: 'Approved', remarks: '' }; d.orders.push(o);
        const p = E.newPlan(o, (d.plans.length ? Math.max(...d.plans.map(x => +x.seq || 0)) : 0) + 1, (d.settings || {}).stageDays); p.id = 'p' + id; p.mq = { [v.month || this.curMonth()]: q }; p.month = v.month || this.curMonth(); if (v.delivery) p.target = v.delivery; p.acc = this.accOf(o); const same = d.plans.find(x => { const oo = d.orders.find(y => y.id === x.orderId); return oo && oo.rating === o.rating && oo.type === o.type; }); if (same) p.stages = JSON.parse(JSON.stringify(same.stages)); this.applyStd(d, p, o); d.plans.push(p); }, 'newjob:' + id, 'Order added by production head: ' + v.cust + ' ' + v.rating + ' × ' + (v.qty || 1));
      this.setUI({ selJob: 'p' + id, piTab: 'jobs', piMonth: 'all' }); close(); return; }
    if (f.kind === 'input') { if (!v.name) { this.toast('Please enter a name'); return; }
      if (f.id) this.propose(d => { if (d.customDepts[f.id] != null) d.customDepts[f.id] = v.name; else { d.stageNames = d.stageNames || {}; d.stageNames[f.id] = v.name; } d.plans.forEach(p => p.stages.forEach(s => { if (s.key === f.id) { s.name = v.name; s.after = v.after ? [v.after] : []; } })); }, 'inp:' + f.id, 'Production input renamed to ' + v.name);
      else { const key = 'c' + Date.now().toString(36); this.propose(d => { d.customDepts[key] = v.name; d.plans.forEach(p => { if (v.scope === 'one' && f.extra.pid && p.id !== f.extra.pid) return; p.stages.push({ key, name: v.name, dept: key, days: +v.days || 0, need: 1, on: true, after: v.after ? [v.after] : [] }); }); d.resources.s1[key] = { m: 1, ops: 0 }; d.resources.s2[key] = { m: 1, ops: 0 }; d.resources.e17[key] = { m: 1, ops: 0 }; }, 'inp:' + key, 'New production input added: ' + v.name); }
      close(); return; }
    if (f.kind === 'task') { const t = S.byId[f.id]; if (!t) { close(); return; } const today = E.todayISO(); const lbl = t.cust + ' ' + t.rating + ' ' + t.job + ' ' + t.name;
      const st0 = t.done ? 'Completed' : t.ov.aStart ? 'In progress' : 'Scheduled';
      if (v.state !== st0 || (v.note || '') !== (t.ov.note || '')) this.commit(d => { const o = d.overrides[t.id] = d.overrides[t.id] || {}; o.note = v.note || ''; o.shed = t.shed;
        if (v.state === 'Completed') { o.aStart = o.aStart || (t.startDate <= today ? t.startDate : today); o.done = true; o.aEnd = today; o.pEnd = t.endDate; } else if (v.state === 'In progress') { o.aStart = o.aStart || today; delete o.done; delete o.aEnd; } else { delete o.aStart; delete o.done; delete o.aEnd; } }, lbl + ': ' + (v.state !== st0 ? 'status → ' + v.state : 'note updated'));
      const why = [v.reasonPick, v.reason].filter(Boolean).join(' · '); const pm = this.can('prod');
      if (+v.extra > 0) { const fn = d => { const o = d.overrides[t.id] = d.overrides[t.id] || {}; o.delay = (+o.delay || 0) + (+v.extra); o.reason = why; o.shed = o.shed || t.shed; }, msg = 'Delay reported: ' + lbl + ' +' + v.extra + ' day(s)' + (why ? ' — ' + why : '');
        if (pm) this.propose(fn, 'delay:' + t.id + Date.now(), msg); else this.commit(fn, msg); }
      else if (why && why !== (t.ov.reason || '')) this.commit(d => { const o = d.overrides[t.id] = d.overrides[t.id] || {}; o.reason = why; }, lbl + ': reason noted — ' + why);
      if (pm && v.start && v.start !== t.startDate && !t.ov.aStart) this.propose(d => { d.overrides[t.id] = { ...(d.overrides[t.id] || {}), pin: v.start, shed: t.shed }; }, 'pin:' + t.id, lbl + ': start moved to ' + E.fmt(v.start));
      close(); if (+v.extra > 0 && pm) this.setUI({ modal: 'review' }); else if (+v.extra > 0) this.toast('Delay sent to the production head. Dates updated.'); else this.toast('Saved'); return; }
    if (f.kind === 'stage') { this.propose(d => { const p = d.plans.find(x => x.id === f.extra.pid); const s = p && p.stages.find(x => x.key === f.id); if (!s) return; s.name = v.name || s.name; s.after = (v.after || []).slice(); }, 'stg:' + f.extra.pid + f.id, f.extra.label + ': stage ' + v.name + ' edited'); close(); return; }
    if (f.kind === 'field') { if (!v.label) { this.toast('Please enter a name'); return; }
      if (f.id) this.commit(d => { const x = d.settings.infoFields.find(y => y.key === f.id); if (x) Object.assign(x, { label: v.label, type: v.type || 'text', group: v.group || 'tech' }); }, 'Field edited: ' + v.label);
      else this.commit(d => { d.settings.infoFields = d.settings.infoFields || []; d.settings.infoFields.push({ key: 'f' + Date.now().toString(36), label: v.label, type: v.type || 'text', group: v.group || 'tech' }); }, 'Field added: ' + v.label);
      close(); this.toast('Field added to every order'); return; }
    if (f.kind === 'holiday') { if (f.id != null) this.propose(d => { d.settings.holidays[f.id] = { date: v.date, name: v.name }; }, 'hol:' + f.id, 'Holiday ' + v.name + ' on ' + v.date); else this.propose(d => d.settings.holidays.push({ date: v.date, name: v.name || 'Holiday' }), 'hol+' + Date.now(), 'Holiday added: ' + (v.name || '') + ' ' + v.date); close(); return; }
  }
  formDelete() {
    const f = this.state.ui.form, V = this.state.draft || this.state.data, S = this.sched(V); const close = () => this.setUI({ form: null });
    if (f.kind === 'order') { const o = this.state.data.orders.find(x => x.id === f.id); this.ask({ title: 'Please confirm', body: 'Delete ' + (o ? o.cust + ' ' + o.rating : 'order') + '?', okLabel: 'Delete', danger: true, ok: () => { this.commit(d => { d.orders = d.orders.filter(x => x.id !== f.id); d.orders.filter(x => x.src !== 'prod').sort((a, b) => a.pri - b.pri).forEach((x, i) => x.pri = i + 1); }, 'Sales: deleted ' + (o ? o.cust + ' ' + o.rating : 'order')); } });}
    if (f.kind === 'job') { this.ask({ title: 'Please confirm', body: 'Remove ' + f.extra.label + ' from the production plan?', okLabel: 'Remove', danger: true, ok: () => { this.propose(d => { d.plans = d.plans.filter(x => x.id !== f.id); }, 'rm:' + f.id, 'Removed from plan: ' + f.extra.label); } });}
    if (f.kind === 'input') { const nm = this.E.deptName(f.id, V); this.ask({ title: 'Please confirm', body: 'Delete "' + nm + '" from every order?', okLabel: 'Delete', danger: true, ok: () => { this.propose(d => { d.plans.forEach(p => { const rm = p.stages.find(s => s.key === f.id); p.stages = p.stages.filter(s => s.key !== f.id); p.stages.forEach(s => { if ((s.after || []).includes(f.id)) s.after = [...new Set(s.after.filter(k => k !== f.id).concat(rm ? rm.after || [] : []))]; }); }); delete d.customDepts[f.id]; }, 'inprm:' + f.id, 'Production input deleted: ' + nm); } });}
    if (f.kind === 'task') { const t = S.byId[f.id]; if (t) this.propose(d => { d.overrides[t.id] = { ...(d.overrides[t.id] || {}), skip: true }; }, 'skip:' + t.id, t.cust + ' ' + t.rating + ' ' + t.job + ': ' + t.name + ' skipped'); }
    if (f.kind === 'holiday') this.propose(d => d.settings.holidays.splice(f.id, 1), 'holrm' + Date.now(), 'Holiday removed');
    if (f.kind === 'field') { this.ask({ title: 'Please confirm', body: 'Delete this field from every order?', okLabel: 'Delete', danger: true, ok: () => { this.commit(d => { d.settings.infoFields = (d.settings.infoFields || []).filter(x => x.key !== f.id); }, 'Detail field deleted'); } });}
    close();
  }
  formVals(V, S) {
    const spec = this.formSpec(V, S); if (!spec) return { formOpen: false };
    const v = this.state.ui.form.values;
    const fm = this.state.ui.form, upl = this.state.ui.upl;
    const cancel = () => { if (fm.kind === 'order') { const old = fm.id ? ((this.state.data.orders.find(o => o.id === fm.id) || {}).files || []) : []; (v.files || []).filter(a => !old.some(b => b.id === a.id)).forEach(a => this.removeDocBlob(a.path)); } this.setUI({ form: null, upl: null }); };
    return { formOpen: true, formTitle: spec.title, formSub: spec.sub, formSaveLabel: spec.save, formCanDelete: !!spec.del, formDeleteLabel: spec.del || '', formW: spec.wide ? '1180px' : '720px', formCancelShow: fm.kind !== 'docs' && fm.kind !== 'xl',
      closeForm: cancel, formSave: () => this.formSave(), formDelete: () => this.formDelete(),
      formFields: spec.fields.map(f => ({ label: f.sect ? '' : (f.label || ''), isSect: !!f.sect, sLabel: f.sect ? f.label : '', sInfo: f.info || '', sArrow: f.open ? '▾' : '▸', onSect: f.onT || (() => {}), sFg: f.tone === 'warn' ? '#8A5A00' : f.tone === 'ok' ? '#1E7A46' : '#6E6D82', sBg: f.tone === 'warn' ? '#FFF5DF' : f.tone === 'ok' ? '#EAF5EE' : 'transparent', span: f.sect || f.head === true || f.grid || f.files || f.note || f.action ? '1 / -1' : f.span === 2 ? '1 / -1' : 'auto', lSize: f.head === true ? '14px' : '12.5px', lColor: f.head === true ? '#2E2878' : '#6E6D82',
        isNote: !!f.note, text: f.text || '', color: f.color || '#3B3A52', nbg: f.bg || '#FBFBFD', isAction: !!f.action, actLabel: f.act || '', onAct: f.onAct || (() => {}),
        isGrid: !!f.grid, gcols: f.cols || '', gmin: f.minW || '0', ghead: f.grid ? f.gh : [], gcells: f.cells || [],
        isFiles: !!f.files, canUpload: !!(f.files && f.can), noFiles: !!(f.files && !(f.list || []).length),
        flist: f.files ? (setTimeout(() => this.prefetchDocs(f.list), 0), f.list).map(x => ({ kind: x.kind, name: x.name, href: this.docUrl(x.path), noHref: !this.docUrl(x.path), meta: this.fmtSize(x.size) + ' · ' + this.E.fmt((x.at || '').slice(0, 10)) + (x.by ? ' · ' + x.by.replace(/ \(.*\)$/, '') : ''), onOpen: () => this.openDoc(x), canDel: !!f.can, onDel: () => { this.ask({ title: 'Please confirm', body: 'Remove ' + x.name + '?', okLabel: 'Remove', danger: true, ok: () => { f.onRemove(x); } }); } })) : [],
        kinds: f.files ? this.DOC_KINDS.map(k => ({ label: k, onClick: () => this.setUI({ docKind: k }), bg: f.kind === k ? '#2E2878' : '#fff', fg: f.kind === k ? '#fff' : '#3B3A52', bd: f.kind === k ? '#2E2878' : '#DCDCE6' })) : [],
        onPick: e => { const files = Array.from((e.target && e.target.files) || []); const tgt = e.target; if (!files.length) return; this.uploadDocs(f.orderId, this.state.ui.docKind || 'PO', files, add => f.onAdd(add)); try { tgt.value = ''; } catch (x) {} },
        upTxt: f.files && upl ? upl.txt : 'Pick a type, then choose one or more files (PDF, images, Excel, DWG…). Max 100 MB each.', upColor: upl && upl.err ? '#B42318' : '#6E6D82',
        isInput: !f.sect && f.head !== true && !f.choice && !f.select && !f.note && !f.action && !f.grid && !f.files, isChoice: !!f.choice, isSelect: !!f.select, options: (f.select || []).map(([k, l]) => ({ k, l })), type: f.type, step: f.step || (f.type === 'number' ? '1' : undefined), ph: f.ph || '',
        value: f.value != null ? f.value : (v[f.k] == null ? '' : String(v[f.k])), onChange: e => { if (!f.ro) this.fv(f.k, e.target.value); },
        choices: (f.choice || []).map(([k, l]) => { const on = f.multi ? (v[f.k] || []).includes(k) : v[f.k] === k; return { label: (f.multi && on ? '✓ ' : '') + l, onClick: () => this.fv(f.k, f.multi ? (on ? (v[f.k] || []).filter(x => x !== k) : [...(v[f.k] || []), k]) : k), bg: on ? '#2E2878' : '#fff', fg: on ? '#fff' : '#3B3A52', bd: on ? '#2E2878' : '#DCDCE6' }; }) })) };
  }
  reorder(d, id, n) { const a = d.orders.filter(o => o.src !== 'prod').sort((x, y) => x.pri - y.pri); const i = a.findIndex(o => o.id === id); if (i < 0) return; const [o] = a.splice(i, 1); a.splice(Math.max(0, Math.min(a.length, n - 1)), 0, o); a.forEach((x, j) => x.pri = j + 1); }
  editTask(t) { this.openForm('task', t.id, { state: t.done ? 'Completed' : t.ov.aStart ? 'In progress' : 'Scheduled', start: t.startDate, extra: '', reason: '', reasonPick: '', note: t.ov.note || '' }); }
  planFromOrder(d, o, opt) { const E = this.E, p = E.newPlan(o, opt && opt.seq != null ? opt.seq : o.pri, (d.settings || {}).stageDays); p.salesMonth = o.month; p.acc = this.accOf(o); if (!this.approved(o)) p.provisional = true; p.id = 'p' + o.id.slice(1) + Date.now().toString(36).slice(-3) + Math.random().toString(36).slice(2, 4);
    const same = d.plans.find(x => { const oo = d.orders.find(y => y.id === x.orderId); return oo && oo.rating === o.rating && oo.type === o.type; }); if (same) p.stages = JSON.parse(JSON.stringify(same.stages)); this.applyStd(d, p, o);
    if (opt && opt.shed) p.shed = opt.shed; if (opt && opt.mq) { p.mq = opt.mq; const ks = Object.keys(opt.mq).filter(k => +opt.mq[k] > 0).sort(); if (ks[0]) p.month = ks[0]; } d.plans.push(p); return p; }
  workLeft(V, mk, whole) { const st = V.settings || {}, hol = new Set((st.holidays || []).map(h => h.date)), wk = +st.week || 6, t0 = whole ? '0000' : this.E.todayISO(); let n = 0; const d = new Date(mk + '-01T00:00:00Z'), m = d.getUTCMonth();
    for (; d.getUTCMonth() === m; d.setUTCDate(d.getUTCDate() + 1)) { const s = d.toISOString().slice(0, 10), w = d.getUTCDay(); if (s < t0) continue; if (hol.has(s)) continue; if (wk < 7 && w === 0) continue; if (wk < 6 && w === 6) continue; n++; } return n; }
  leadDays(V, o) { const E = this.E, t = E.stdDays(E.mva(o.rating), o.type, (V.settings || {}).stageDays); const [lv, hv, core, cca, tankf, tank, oven, test, disp] = t; return Math.ceil(Math.max(Math.max(lv, hv, core) + cca, tankf) + tank + oven + test + disp); }
  LVR(l) { return { Urgent: 0, High: 1, Medium: 2, Low: 3 }[l] ?? 2; }
  // Capacity-based phasing: fills this month, next month and the month after in priority order, inside the formal capacity (and the shed's own capacity when a shed is chosen).
  recommend(V, S, items, m0, skipPlanIds) { const key = JSON.stringify([m0, items.map(it => [it.key, it.qty, it.shed, it.lvl, it.seq, it.keep || 0, it.target || '', it.share === false ? 0 : 1]), skipPlanIds ? [...skipPlanIds].sort() : 0]);
    if (this._rc && this._rc.V === V && this._rc.key === key) return this._rc.out; const out = this.recommendChecked(V, S, items, m0, skipPlanIds); this._rc = { V, key, out }; return out; }
  // Check the capacity split against the real schedule; anything that cannot be ready in its month moves to the next month (if capacity allows) or to the balance.
  recommendChecked(V, S, items, m0, skipPlanIds) { const E = this.E, RC = this.recommendRaw(V, S, items, m0, skipPlanIds), months = RC.months, left = RC.left;
    for (let it = 0; it < 3; it++) { const d = this.clone(V), pid = {};
      items.forEach(x => { const rc = RC.rec[x.key]; if (!rc) return; const mq = {}; rc.q.forEach((n, k) => { if (n) mq[months[k]] = n; }); const has = Object.keys(mq).length;
        let p = d.plans.find(y => y.id === x.key); if (p) { const keep = {}; Object.entries(p.mq || {}).forEach(([k, n]) => { if (k < m0) keep[k] = n; }); p.mq = has ? { ...keep, ...mq } : (Object.keys(keep).length ? keep : null); p.shed = rc.shed || p.shed; if (!has) p.month = E.monthAdd(m0, 3); }
        else { p = this.planFromOrder(d, x.o, { shed: rc.shed, seq: +x.seq || x.o.pri, mq: has ? mq : null }); if (+x.o.qty - x.qty > 0) p.rs = +x.o.qty - x.qty; if (!has) p.month = E.monthAdd(m0, 3); }
        pid[x.key] = p.id; });
      let changed = false; const S2 = E.schedule(d);
      items.forEach(x => { const rc = RC.rec[x.key], P = S2.P[pid[x.key]]; if (!rc || !P) return; const r = E.mva(x.o.rating) || 0.001;
        months.forEach((m, k) => { if (!rc.q[k]) return; const late = P.units.filter(u => u.cm === m && this.rdy(u).slice(0, 7) > m).reduce((a, u) => a + u.unitsIn, 0); if (!late) return; const n = Math.min(late, rc.q[k] - ((rc.keep || [])[k] || 0)); if (n <= 0) return;
          rc.q[k] -= n; left[k] += n * r; changed = true; let mv = 0; if (k < 2) { mv = Math.min(n, Math.max(0, Math.floor((left[k + 1] + 1e-9) / r))); if ((rc.batch || 1) > 1 && mv < n) mv = Math.floor(mv / rc.batch) * rc.batch; rc.q[k + 1] += mv; left[k + 1] -= mv * r; } rc.rem += n - mv; rc.moved = (rc.moved || 0) + n; rc.why = (rc.why || []).concat(E.mLabel(m, true) + ': ' + n + ' cannot be ready in time'); }); });
      items.forEach(x => { const rc = RC.rec[x.key], P = S2.P[pid[x.key]]; if (!rc || !P) return; const us = P.units.filter(u => months.includes(u.cm)).map(u => this.rdy(u)).sort(); rc.ready = us.length ? us[us.length - 1] : ''; });
      if (!changed) break; }
    Object.values(RC.rec).forEach(rc => { if (rc.why) rc.note = rc.why.join(' · ') + '. ' + (rc.rem ? rc.rem + ' nos do not fit in these 3 months' : 'Rest fits inside capacity'); });
    RC.after = months.map((m, k) => ({ m, cap: this.capOf(V, m), used: RC.cap0[k] - left[k] }));
    return RC; }
  // Suggest monthly quantities (Recommend phasing). items: { key, o, qty (still to plan), shed, lvl, seq, keep: [3] typed qty kept, batch }.
  // Order of importance: keep typed cells; delivery date, then the month Sales asked for, then production priority;
  // E-17 gets its own monthly share (whole lots); small orders (1–2 nos) first where they fit; large orders spread over months; shed rule.
  shedRule(o) { const E = this.E; return o.type === 'Distribution' ? 'e17' : E.mva(o.rating) >= 10 ? 's2' : 's1'; }
  recommendRaw(V, S, items, m0, skipPlanIds) { const E = this.E, months = [0, 1, 2].map(i => E.monthAdd(m0, i)), shifts = +(V.settings.shifts || 1);
    const cur = this.curMonth(), frac = months.map(m => { if (m !== cur) return 1; const all = this.workLeft(V, m, true), lf = this.workLeft(V, m); return all ? lf / all : 1; });
    const left = months.map((m, k) => this.capOf(V, m) * frac[k]), cap0 = left.slice(), shedCap = V.shedCap || {}, shedLeft = {};
    E.SHEDS.forEach(sh => { shedLeft[sh.id] = months.map((m, k) => +shedCap[sh.id] > 0 ? +shedCap[sh.id] * shifts * frac[k] : Infinity); });
    const use = (shed, k, mv) => { left[k] -= mv; if (shedLeft[shed]) shedLeft[shed][k] -= mv; };
    Object.values(S.P).forEach(P => { if (skipPlanIds && skipPlanIds.has(P.plan.id)) return; const r = E.mva(P.order.rating); months.forEach((m, k) => use(P.plan.shed, k, this.cq(P, m) * r)); });
    const wl0 = this.workLeft(V, months[0]), out = {};
    const its = items.map(it0 => { const o = it0.o, shed = it0.shed || this.shedRule(o), r = E.mva(o.rating) || 0.001, keep = (it0.keep || [0, 0, 0]).map(n => Math.max(0, Math.round(+n || 0))), batch = o.type === 'Distribution' ? Math.max(1, +it0.batch || 25) : 1;
      keep.forEach((n, k) => use(shed, k, n * r));
      const due = (it0.target || o.delivery || '') || '9999', req = o.month || '9999';
      return { ...it0, shed, r, keep, batch, q: keep.slice(), rem: Math.max(0, it0.qty), due, req, lead: this.leadDays(V, o), small: (+it0.qty || 0) <= 2, why: [] }; });
    const rank = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || (a.req < b.req ? -1 : a.req > b.req ? 1 : 0) || ((+a.seq || 0) - (+b.seq || 0)) || (this.LVR(a.lvl) - this.LVR(b.lvl));
    const room = (it, k) => Math.max(0, Math.min(left[k], shedLeft[it.shed] ? shedLeft[it.shed][k] : Infinity));
    // share=true: E-17's monthly share is given even when typed C-13 work already fills the plant (over capacity warns, never blocks); an E-17 shed limit still applies.
    const give = (it, k, want, share) => { if (it.keep[k] > 0) return 0; let n = Math.min(it.rem, want, Math.floor((room(it, k) + 1e-9) / it.r));
      if (share && n < it.batch) { const sl = shedLeft[it.shed] ? shedLeft[it.shed][k] : Infinity; if (sl >= it.batch * it.r - 1e-9) n = Math.min(it.rem, it.batch); }
      if (it.batch > 1 && n < it.rem) n = Math.floor(n / it.batch) * it.batch; if (n <= 0) return 0; it.q[k] += n; it.rem -= n; use(it.shed, k, n * it.r); return n; };
    const canMonth = (it, k) => !(k === 0 && wl0 < it.lead) && months[k] >= (it.req && it.req < months[0] ? months[0] : (it.req === '9999' ? months[0] : (it.req > months[2] ? months[2] : months[0])));
    // E-17 share first so distribution work runs every month; then small C-13 orders; then large orders spread, then top-up.
    const e17 = its.filter(it => it.shed === 'e17').sort(rank), c13 = its.filter(it => it.shed !== 'e17').sort(rank);
    months.forEach((m, k) => {
      e17.forEach(it => { if (!it.rem || !canMonth(it, k)) return; const monthsLeft = 3 - k; if (give(it, k, Math.ceil(it.rem / monthsLeft / it.batch) * it.batch, it.share !== false) && left[k] < -1e-9) it.over = true; });
      c13.filter(it => it.small).forEach(it => { if (it.rem && canMonth(it, k)) give(it, k, it.rem); });
      c13.filter(it => !it.small).forEach(it => { if (!it.rem || !canMonth(it, k)) return; give(it, k, Math.ceil(it.rem / (3 - k))); });
      c13.forEach(it => { if (it.rem && canMonth(it, k)) give(it, k, it.rem); });
      e17.forEach(it => { if (it.rem && canMonth(it, k)) give(it, k, it.rem); }); });
    its.forEach(it => { const why = []; if (it.keep.some(Boolean)) why.push('typed quantities kept'); if (wl0 < it.lead && !it.keep[0]) why.push(E.mLabel(months[0], true) + ': needs ~' + it.lead + ' working days, ' + wl0 + ' left');
      if (it.due !== '9999') why.push('delivery ' + E.fmtS(it.due)); if (it.small && (it.q[0] || it.q[1])) why.push('small order finished early'); if (it.shed === 'e17') why.push('E-17 monthly share' + (it.over ? ' (plant over capacity: warning only)' : ''));
      out[it.key] = { q: it.q, keep: it.keep, batch: it.batch, rem: it.rem, shed: it.shed, note: (why.length ? why.join(' · ') + '. ' : '') + (it.rem ? it.rem + ' nos do not fit in these 3 months' : 'Fits inside capacity') }; });
    const fracNote = frac[0] < 1 ? E.mLabel(months[0], true) + ': ' + wl0 + ' of ' + this.workLeft(V, months[0], true) + ' working days left (' + Math.round(frac[0] * 100) + '% of capacity available).' : '';
    return { rec: out, months, fracNote, left, cap0, after: left.map((x, k) => ({ m: months[k], cap: this.capOf(V, months[k]), used: cap0[k] - x })) }; }
  openPlanOrders(V, list) { const rows = {}; list.forEach(o => { rows[o.id] = { sh: '', pl: this.spl(o), seq: o.pri, rs: '', q: ['', '', ''] }; }); this.setUI({ pf: { ids: list.map(o => o.id), m0: this.curMonth(), rows, allSh: '' }, form: null }); }
  pfSet(id, patch) { this.setState(s => { const pf = s.ui.pf; if (!pf) return null; return { ui: { ...s.ui, pf: { ...pf, rows: { ...pf.rows, [id]: { ...pf.rows[id], ...patch } } } } }; }); }
  pfVals(V, S) { const pf = this.state.ui.pf; if (!pf) return { pfOpen: false }; const E = this.E, months = [0, 1, 2].map(i => E.monthAdd(pf.m0, i)), cur = this.curMonth();
    const rel = ['this month', 'next month', 'month after']; const mHead = months.map((m, k) => E.mLabel(m, true) + (pf.m0 === cur ? ' · ' + rel[k] : ''));
    const orders = pf.ids.map(id => V.orders.find(o => o.id === id)).filter(Boolean);
    const items = orders.map(o => { const r = pf.rows[o.id]; return { key: o.id, o, qty: (+o.qty || 0) - Math.max(0, Math.round(+r.rs || 0)), shed: r.sh, lvl: r.pl, seq: r.seq }; });
    const RC = this.recommend(V, S, items, pf.m0); const num = v => Math.max(0, Math.round(+v || 0));
    const rows = orders.map(o => { const r = pf.rows[o.id], q = r.q.map(num), rs = num(r.rs), tot = q[0] + q[1] + q[2], bal = (+o.qty || 0) - rs - tot, rc = RC.rec[o.id], same = rc && rc.q.some(x => x > 0) && rc.q.every((x, k) => x === q[k]) && (!r.sh || r.sh === rc.shed) && !!r.sh;
      const qIn = k => ({ value: r.q[k], onChange: e => { const nq = r.q.slice(); nq[k] = e.target.value; this.pfSet(o.id, { q: nq }); } });
      return { id: o.id, rowKey: o.cust + ' · ' + o.rating, cust: o.cust, spec: o.rating + ' · ' + (o.kv || '') + ' · ' + (o.material === 'CU' ? 'Cu' : 'Al'), qty: String(o.qty), sTxt: 'S' + o.pri + ' · ' + this.spl(o), sBg: this.lvCol(this.spl(o))[0], sFg: this.lvCol(this.spl(o))[1],
        seq: { value: r.seq, onChange: e => this.pfSet(o.id, { seq: e.target.value }) }, sh: { value: r.sh, onChange: e => this.pfSet(o.id, { sh: e.target.value }), options: [{ k: '', l: 'Choose…' }].concat(this.shedChoices().map(([k, l]) => ({ k, l }))) }, shBd: r.sh ? '#DCDCE6' : '#E8A33A',
        pl: { value: r.pl, onChange: e => this.pfSet(o.id, { pl: e.target.value }), options: this.LV().map(([k, l]) => ({ k, l })) },
        q0: qIn(0), q1: qIn(1), q2: qIn(2), rs: { value: r.rs, onChange: e => this.pfSet(o.id, { rs: e.target.value }) },
        tot: String(tot), bal: String(bal), balFg: bal < 0 ? '#B42318' : bal > 0 ? '#8A5300' : '#1E7A46', balBg: bal < 0 ? '#FDECEA' : 'transparent',
        rec: rc ? E.shedName(rc.shed) + ' · ' + rc.q.join(' · ') : '', recNote: rc ? rc.note : '', recSame: !!same, recDiff: !same, recFg: rc && rc.rem ? '#8A5300' : '#6E6D82',
        useRec: () => rc && this.pfSet(o.id, { sh: r.sh || rc.shed, q: rc.q.map(x => x ? String(x) : ''), later: !rc.q.some(x => x > 0) }) }; });
    const use = months.map((m, k) => { const cap = this.capOf(V, m); let used = 0, nos = 0; Object.values(S.P).forEach(P => { used += this.cq(P, m) * E.mva(P.order.rating); });
      orders.forEach(o => { const n = num(pf.rows[o.id].q[k]); nos += n; used += n * E.mva(o.rating); }); const pct = cap ? Math.round(used / cap * 1000) / 10 : 0, over = used > cap + 1e-9;
      return { m: mHead[k], nos: String(nos), mv: used.toFixed(1) + ' / ' + cap + ' MVA', pct: pct + '%' + (over ? ' · over capacity' : ''), w: Math.min(100, pct), bar: over ? '#B42318' : pct >= (+V.settings.target || 85) ? '#C98A16' : '#1E7A46', fg: over ? '#B42318' : '#17162B' }; });
    const recUse = RC.after.map(a => E.mLabel(a.m, true) + ' ' + (a.cap ? Math.round(a.used / a.cap * 100) : 0) + '%').join(' · ');
    const noShed = orders.filter(o => !pf.rows[o.id].sh).length;
    return { pfOpen: true, pfTitle: 'Quarterly schedule · ' + orders.length + ' order' + (orders.length === 1 ? '' : 's'), pfM: { value: pf.m0, onChange: e => this.setUI({ pf: { ...this.state.ui.pf, m0: e.target.value } }), options: this.monthChoices(V).map(([k, l]) => ({ k, l })) },
      pfH0: mHead[0], pfH1: mHead[1], pfH2: mHead[2], pfRows: rows, pfUse: use, pfRecUse: 'Recommended split uses ' + recUse + ' of capacity.' + (RC.fracNote ? ' ' + RC.fracNote : ''),
      pfAll: { value: pf.allSh || '', onChange: e => this.setUI({ pf: { ...this.state.ui.pf, allSh: e.target.value } }), options: [{ k: '', l: 'Shed…' }].concat(this.shedChoices().map(([k, l]) => ({ k, l }))) },
      pfFillSh: () => { const p2 = this.state.ui.pf; if (!p2.allSh) { this.toast('Pick a shed first'); return; } const rows2 = { ...p2.rows }; Object.keys(rows2).forEach(id => { if (!rows2[id].sh) rows2[id] = { ...rows2[id], sh: p2.allSh }; }); this.setUI({ pf: { ...p2, rows: rows2 } }); },
      pfUseAll: () => { const p2 = this.state.ui.pf, rows2 = { ...p2.rows }; Object.keys(rows2).forEach(id => { const rc = RC.rec[id]; if (rc) rows2[id] = { ...rows2[id], sh: rows2[id].sh || rc.shed, q: rc.q.map(x => x ? String(x) : ''), later: !rc.q.some(x => x > 0) }; }); this.setUI({ pf: { ...p2, rows: rows2 } }); },
      pfClear: () => { const p2 = this.state.ui.pf, rows2 = { ...p2.rows }; Object.keys(rows2).forEach(id => { rows2[id] = { ...rows2[id], q: ['', '', ''] }; }); this.setUI({ pf: { ...p2, rows: rows2 } }); },
      pfNoShed: noShed ? noShed + ' order' + (noShed === 1 ? '' : 's') + ' still need a shed' : '', pfSaveLbl: 'Add ' + orders.length + ' to plan', pfClose: () => this.setUI({ pf: null }), pfSave: () => this.pfSave(V) }; }
  pfSave(V) { const pf = this.state.ui.pf, E = this.E, months = [0, 1, 2].map(i => E.monthAdd(pf.m0, i)), num = v => Math.max(0, Math.round(+v || 0));
    const orders = pf.ids.map(id => V.orders.find(o => o.id === id)).filter(Boolean);
    const miss = orders.filter(o => !pf.rows[o.id].sh); if (miss.length) { this.toast('Choose a shed for ' + miss.map(o => o.cust + ' ' + o.rating).slice(0, 3).join(', ') + (miss.length > 3 ? ' and ' + (miss.length - 3) + ' more' : '')); return; }
    const over = orders.filter(o => { const r = pf.rows[o.id]; return r.q.reduce((a, x) => a + num(x), 0) + num(r.rs) > (+o.qty || 0); }); if (over.length) { this.toast('Ready stock + months are more than the total order qty for ' + over.map(o => o.cust + ' ' + o.rating).join(', ')); return; }
    const anyQ = orders.some(o => pf.rows[o.id].q.some(x => num(x) > 0));
    this.propose(d => { orders.forEach(o => { const r = pf.rows[o.id], mq = {}; r.q.forEach((x, k) => { if (num(x)) mq[months[k]] = num(x); }); const pp = this.planFromOrder(d, o, { shed: r.sh, seq: +r.seq || o.pri, mq: Object.keys(mq).length ? mq : null }); pp.ppl = r.pl || this.spl(o); if (num(r.rs)) pp.rs = num(r.rs); if (!Object.keys(mq).length) pp.month = (r.later || anyQ) ? E.monthAdd(pf.m0, 3) : pf.m0; }); },
      'planorders' + Date.now(), orders.length === 1 ? 'Added to plan: ' + orders[0].cust + ' ' + orders[0].rating : orders.length + ' orders added to the production plan');
    this.setUI({ pf: null }); }
  phaseItems(V, S, mk, mode) { const E = this.E, months = [0, 1, 2].map(i => E.monthAdd(mk, i)), Ps = Object.values(S.P).filter(P => !P.plan.paused);
    return Ps.map(P => { const keep = mode === 'replace' ? [0, 0, 0] : months.map(m => this.cq(P, m)), before = Object.entries(P.plan.mq || {}).filter(([k]) => k < mk).reduce((a, [, n]) => a + (+n || 0), 0), after = Object.entries(P.plan.mq || {}).filter(([k]) => k > months[2]).reduce((a, [, n]) => a + (+n || 0), 0);
      const qty = Math.max(0, (+P.plan.qty || 0) - (this.rsOf(P) || 0) - Math.max(before, this.madeOf(P)) - keep.reduce((a, b) => a + b, 0) - (mode === 'replace' ? 0 : after));
      return { key: P.plan.id, o: P.order, qty, shed: P.plan.shed, lvl: this.ppl(P.plan, P.order), seq: P.plan.seq, keep, batch: P.plan.batch, target: P.plan.target || P.order.delivery || '' }; }); }
  openPhase(mk) { if (!this.can('setup')) return; this.setUI({ ph: { mk, mode: (this.state.ui.ph || {}).mode || 'fill' } }); }
  phVals(V, S) { const ph = this.state.ui.ph; if (!ph) return { phShow: false }; const E = this.E, mk = ph.mk, months = [0, 1, 2].map(i => E.monthAdd(mk, i)), mode = ph.mode || 'fill';
    const items = this.phaseItems(V, S, mk, mode), RC = this.recommend(V, S, items, mk, new Set(items.map(x => x.key)));
    const mon = m => E.mLabel(m).slice(0, 3) + '-' + m.slice(2, 4);
    const all = items.map(it => { const P = S.P[it.key], rc = RC.rec[it.key]; if (!P || !rc) return null; const curQ = months.map(m => this.cq(P, m)); const same = curQ.every((n, k) => n === rc.q[k]) && (!rc.shed || rc.shed === P.plan.shed);
        const tgt = it.target, late = tgt && rc.ready && rc.ready > tgt, has = rc.q.some(Boolean);
        const note = (+rc.rem || 0) > 0 ? rc.rem + ' nos do not fit in these 3 months' : late ? 'Cannot meet delivery ' + E.fmtS(tgt) + ' at current capacity' : '';
        return { cust: P.order.cust, rating: P.order.rating, qty: (+P.plan.qty || 0) + ' nos', chg: !same, has, q: rc.q.map(n => +n || 0),
          chips: months.map((m, k) => ({ m: mon(m), n: rc.q[k] ? String(rc.q[k]) : '–', bg: rc.q[k] !== curQ[k] ? '#2E2878' : rc.q[k] ? '#EFEEF8' : '#F6F6F9', fg: rc.q[k] !== curQ[k] ? '#fff' : rc.q[k] ? '#2E2878' : '#A0A0B4', was: rc.q[k] !== curQ[k] ? 'was ' + (curQ[k] || '–') : '' })),
          shed: rc.shed && rc.shed !== P.plan.shed ? 'Shed: ' + E.shedName(P.plan.shed) + ' → ' + E.shedName(rc.shed) : '',
          ready: rc.ready ? 'Ready ' + E.fmtS(rc.ready) : has ? '' : 'After this quarter', del: tgt ? (late ? 'after delivery ' + E.fmtS(tgt) : 'on time for ' + E.fmtS(tgt)) : 'no delivery date', dfg: !tgt ? '#8E8DA3' : late ? '#B42318' : '#12693A', note }; }).filter(Boolean);
    const rows = all.filter(r => r.chg), rest = all.filter(r => !r.chg && r.has), nChg = rows.length;
    const msum = months.map((m, k) => { const a = RC.after[k] || { used: 0, cap: this.capOf(V, m) }, nos = all.reduce((t, r) => t + r.q[k], 0), pct = a.cap ? Math.round(a.used / a.cap * 1000) / 10 : 0;
      return { m: E.mLabel(m), nos: nos + ' nos', mva: (+a.used || 0).toFixed(2) + ' MVA', pct: pct + '% of ' + a.cap + ' MVA', w: Math.min(100, pct), bar: pct > 100 ? '#B42318' : pct >= 90 ? '#C98A12' : '#1B9447' }; });
    return { phShow: true, phTitle: 'Recommended phasing · ' + mon(months[0]) + ' to ' + mon(months[2]), phRows: rows, phNone: !rows.length, phRest: rest.length ? rest.length + ' other order' + (rest.length === 1 ? ' is' : 's are') + ' already phased this way.' : '', phMsum: msum,
      phSum: mode === 'fill' ? 'To deliver on time within capacity, phase production like this. Numbers you typed are kept; only empty months are filled.' : 'To deliver on time within capacity, phase production like this. Every order in these 3 months is re-planned.', phM: months.map(mon).join(' / '),
      phModes: this.tabs([['fill', 'Keep my numbers'], ['replace', 'Re-plan all']], mode, k => this.setUI({ ph: { ...ph, mode: k } })), phClose: () => this.setUI({ ph: null }), phApplyOff: !nChg,
      phApply: () => { this.propose(d => d.plans.forEach(x => { const rc = RC.rec[x.id]; if (!rc) return; const mq = {}; Object.entries(x.mq || {}).forEach(([k, n]) => { if (!months.includes(k)) mq[k] = n; }); rc.q.forEach((n, k) => { if (n) mq[months[k]] = n; }); if (rc.shed && rc.shed !== x.shed && mode === 'replace') x.shed = rc.shed; if (!x.shed) x.shed = rc.shed; x.mq = Object.keys(mq).length ? mq : null; const ks = Object.keys(mq).sort(); if (ks[0]) x.month = ks[0]; }), 'phase:' + mk + Date.now(), 'Recommended phasing applied for ' + months.map(mon).join(' · ') + ' (' + nChg + ' orders)');
        this.setUI({ ph: null }); this.toast('Applied. Nothing is saved until you press Save.'); } }; }
  wdBetween(V, a, b) { try { const S = this.sched(V); return S.T(b) - S.T(a); } catch (e) { return null; } }
  openPlanOrdersOld(V, list) { const E = this.E, mk0 = this.curMonth(), vals = {}; list.forEach(o => { const m0 = o.month && o.month >= mk0 ? o.month : mk0; vals['sh_' + o.id] = ''; vals['seq_' + o.id] = o.pri; vals['ppl_' + o.id] = this.spl(o); vals['rs_' + o.id] = ''; for (let i = 0; i < 3; i++) vals['q_' + o.id + '_' + i] = i === 0 ? o.qty : ''; vals['m0_' + o.id] = m0; });
    this.openForm('planorders', null, vals, { ids: list.map(o => o.id) }); }
  rdy(u) { return ((u.tasks || []).find(t => t.key === 'test') || {}).endDate || u.endDate; }
  hasMq(P) { const mq = P.plan.mq || {}; return Object.keys(mq).some(k => +mq[k] > 0); }
  // The one definition of "planned in a month": the quantity typed in the Monthly Plan grid (plan.mq).
  cq(P, mk) { return Math.max(0, Math.round(+((P.plan || P).mq || {})[mk] || 0)); }
  madeOf(P) { return P.units.filter(u => u.done || (u.tasks || []).some(t => t.key === 'test' && t.done)).reduce((a, u) => a + u.unitsIn, 0); }
  // Shared model for the quarter grid. Home, Monthly Plan, Reports, freeze, print and Excel all read from this.
  grid(V, S, mk) { const key = mk; if (this._gm && this._gm.S === S && this._gm.V === V && this._gm[key]) return this._gm[key]; if (!this._gm || this._gm.S !== S || this._gm.V !== V) this._gm = { S, V };
    const E = this.E, months = [0, 1, 2].map(i => E.monthAdd(mk, i)), Ps = Object.values(S.P);
    const needSug = Ps.filter(P => !this.hasMq(P) && !P.plan.paused && (+P.plan.qty || 0) - (this.rsOf(P) || 0) - this.madeOf(P) > 0);
    let SUG = {}; if (needSug.length) { try { const RC = this.recommend(V, S, needSug.map(P => ({ key: P.plan.id, o: P.order, qty: Math.max(0, (+P.plan.qty || 0) - (this.rsOf(P) || 0) - this.madeOf(P)), shed: P.plan.shed, lvl: this.ppl(P.plan, P.order), seq: P.plan.seq, share: false })), mk, new Set(needSug.map(P => P.plan.id))); SUG = RC.rec || {}; } catch (e) { SUG = {}; } }
    const rows = Ps.map(P => { const o = P.order, qty = +P.plan.qty || 0, q = months.map(m => this.cq(P, m)), rs = this.rsOf(P) || 0, made = this.madeBefore(P, mk), madeAll = this.madeOf(P);
      const plannedAll = Object.values(P.plan.mq || {}).reduce((a, n) => a + Math.max(0, Math.round(+n || 0)), 0), sg = SUG[P.plan.id];
      const late = months.map(m => this.lateCommit(P, m)), lateN = late.map(l => l.reduce((a, u) => a + u.unitsIn, 0));
      const lastUnit = m => { const us = P.units.filter(u => u.cm === m).map(u => this.rdy(u)).sort(); return us.length ? us[us.length - 1] : null; };
      const inW = months.map(lastUnit).filter(Boolean).sort(), ready = inW.length ? inW[inW.length - 1] : '';
      return { P, o, id: P.plan.id, unit: this.unitOf(P.plan.shed), kva: Math.round(E.mva(o.rating) * 1000), mva: E.mva(o.rating), qty, q, rs, made, madeAll, ready, readyByMonth: months.map(lastUnit), late, lateN,
        sug: !this.hasMq(P) && sg ? sg.q.slice() : null, sugNote: sg ? sg.note : '', seq: +P.plan.seq || 999,
        balAfter: Math.max(0, qty - rs - made - q[0]), notPlanned: Math.max(0, qty - rs - plannedAll), notMade: Math.max(0, qty - rs - madeAll),
        tkva: q[0] * Math.round(E.mva(o.rating) * 1000) }; })
      .filter(r => r.q.some(n => n > 0) || r.balAfter > 0 || r.rs > 0)
      .sort((a, b) => ((a.unit === 'E-17') - (b.unit === 'E-17')) || a.seq - b.seq);
    const tot = months.map((m, k) => rows.reduce((a, r) => a + r.q[k], 0)), mvaT = months.map((m, k) => Math.round(rows.reduce((a, r) => a + r.q[k] * r.mva, 0) * 1000) / 1000);
    const cap = months.map(m => this.capOf(V, m)), sub = ['C-13', 'E-17'].map(u => ({ unit: u, nos: months.map((m, k) => rows.filter(r => r.unit === u).reduce((a, r) => a + r.q[k], 0)), mva: months.map((m, k) => Math.round(rows.filter(r => r.unit === u).reduce((a, r) => a + r.q[k] * r.mva, 0) * 1000) / 1000) }));
    const hasSug = months.map((m, k) => rows.some(r => r.sug && r.sug[k] > 0));
    const out = { mk, months, rows, tot, mva: mvaT, cap, vac: cap.map((c, k) => Math.round((c - mvaT[k]) * 1000) / 1000), pct: cap.map((c, k) => c ? Math.round(mvaT[k] / c * 10000) / 100 : 0), sub, hasSug, tkva: rows.reduce((a, r) => a + r.tkva, 0), rsTot: rows.reduce((a, r) => a + r.rs, 0) };
    this._gm[key] = out; return out; }
  madeBefore(P, mk) { return P.units.filter(u => (u.tasks || []).some(t => t.key === 'test' && t.done) && this.rdy(u) < mk + '-01').reduce((a, u) => a + u.unitsIn, 0); }
  LV() { return [['Urgent', 'Urgent'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']]; }
  lvCol(l) { return { Urgent: ['#FDECEA', '#B42318'], High: ['#FFF3DD', '#8A5300'], Medium: ['#E8F0FB', '#1D4F91'], Low: ['#F1F2F4', '#6E6D82'] }[l] || ['#F1F2F4', '#6E6D82']; }
  spl(o) { return (o && o.spl) || 'Medium'; }
  ppl(p, o) { return (p && p.ppl) || this.spl(o); }
  rsOf(P) { const x = P.plan.rs; return x != null && x !== '' ? Math.max(0, Math.round(+x || 0)) : null; }
  schedTot(P) { return Object.values(P.plan.mq || {}).reduce((a, n) => a + (+n || 0), 0); }
  readyStock(P) { const m = this.rsOf(P); if (m != null) return m; return P.units.filter(u => (u.tasks || []).some(t => t.key === 'test' && t.done) && !(u.tasks || []).some(t => t.key === 'disp' && t.done)).reduce((a, u) => a + u.unitsIn, 0); }
  lateCommit(P, mk) { if (!this.hasMq(P)) return []; return P.units.filter(u => u.cm === mk && this.rdy(u).slice(0, 7) > mk); }
  unitOf(id) { return (this.E.SHEDS.find(x => x.id === id) || {}).unit || ''; }
  dashboard(V, S) { const E = this.E, ui = this.state.ui, mk = ui.dbM || this.curMonth(), q = (ui.dbQ || '').toLowerCase(), fS = ui.dbShed || '', fP = ui.dbPri || '', fT = ui.dbType || '';
    const plansOf = o => Object.values(S.P).filter(P => P.order.id === o.id);
    const ordOK = o => (!q || (o.cust + ' ' + o.rating + ' ' + (o.utility || '')).toLowerCase().includes(q)) && (!fT || o.type === fT);
    const PpOK = P => (!fS || P.plan.shed === fS) && (!fP || this.ppl(P.plan, P.order) === fP);
    const orders = V.orders.filter(ordOK).filter(o => { const ps = plansOf(o); if (!fS && !fP) return true; return ps.some(PpOK) || (!fS && !ps.length && (!fP || this.spl(o) === fP)); });
    const Ps = Object.values(S.P).filter(P => ordOK(P.order) && PpOK(P));
    const schedOf = P => this.hasMq(P) ? this.schedTot(P) : Math.max(0, (+P.plan.qty || 0) - (this.rsOf(P) || 0));
    const tq = orders.reduce((a, o) => a + (+o.qty || 0), 0), trs = Ps.reduce((a, P) => a + this.readyStock(P), 0), tsch = Ps.reduce((a, P) => a + schedOf(P), 0);
    const tm = Ps.reduce((a, P) => a + this.cq(P, mk), 0), tmv = Ps.reduce((a, P) => a + this.cq(P, mk) * E.mva(P.order.rating), 0);
    const unplanned = orders.filter(o => !plansOf(o).length).reduce((a, o) => a + (+o.qty || 0), 0), tbal = Math.max(0, tq - trs - tsch);
    const kp = (l, v, sub) => ({ l, v: String(v), sub });
    const kpis = [kp('Orders received', orders.length, orders.filter(o => !plansOf(o).length).length + ' not planned yet'), kp('Total order qty', tq + ' nos', 'all orders shown'), kp('Ready stock', trs + ' nos', 'already made'),
      kp('Total scheduled', tsch + ' nos', 'all months'), kp('Not planned yet', tbal + ' nos', unplanned ? unplanned + ' nos in orders not added to the plan' : 'order qty without a month'), kp('Production qty · ' + E.mLabel(mk), tm + ' nos', tmv.toFixed(1) + ' MVA')];
    const byShed = E.SHEDS.map(sh => { const ps = Ps.filter(P => P.plan.shed === sh.id), n = ps.reduce((a, P) => a + this.cq(P, mk), 0), mv = ps.reduce((a, P) => a + this.cq(P, mk) * E.mva(P.order.rating), 0); return { a: sh.name, b: String(new Set(ps.map(P => P.order.id)).size), c: String(n), d: mv.toFixed(1) }; });
    const rmap = {}; Ps.forEach(P => { const k = Math.round(E.mva(P.order.rating) * 1000); const r = rmap[k] = rmap[k] || { kva: k, o: new Set(), q: 0, n: 0 }; r.o.add(P.order.id); r.q += +P.plan.qty || 0; r.n += this.cq(P, mk); });
    const byRating = Object.values(rmap).filter(r => r.n > 0).sort((a, b) => b.kva - a.kva).map(r => ({ a: r.kva.toLocaleString('en-IN') + ' kVA', b: String(r.o.size), c: String(r.q), d: String(r.n), e: (r.n * r.kva / 1000).toFixed(1) }));
    const pri = Ps.slice().sort((a, b) => (+a.plan.seq || 0) - (+b.plan.seq || 0)).map(P => { const o = P.order, sl = this.spl(o), pl = this.ppl(P.plan, o); return { cust: o.cust, rating: o.rating, qty: String(P.plan.qty), s: 'S' + o.pri + ' · ' + sl, p: 'P' + P.plan.seq + ' · ' + pl, sFg: this.lvCol(sl)[1], sBg: this.lvCol(sl)[0], pFg: this.lvCol(pl)[1], pBg: this.lvCol(pl)[0], m: String(this.cq(P, mk) || ''), shed: E.shedName(P.plan.shed), diff: sl !== pl || +o.pri !== +P.plan.seq ? 'changed by production' : '' }; });
    const res = {}; Ps.forEach(P => { const n = this.cq(P, mk); if (!n) return; const b = Math.max(1, +P.plan.batch || 1), lots = Math.ceil(n / b);
      (P.plan.stages || []).forEach(st => { if (st.on === false || !(+st.days > 0)) return; const k = st.dept || st.key; const r = res[k] = res[k] || { k, tot: 0 }; r.tot += lots * Math.max(1, Math.round(+st.need || 1)); }); });
    const resRows = E.depts(V).filter(k => res[k]).map(k => { const mp = E.deptKind(V, k) === 'manpower', t = res[k].tot; return { a: E.deptName(k, V), b: mp ? 'Manpower' : 'Machine', c: mp ? t + ' pairs' : t + ' machine allocations', d: mp ? (t * 2) + ' people' : '—', fg: mp ? '#1E7A46' : '#1D4F91' }; });
    const cu = this.capUse(V, S, mk), pct = cu.cap ? Math.round(cu.used / cu.cap * 10000) / 100 : 0;
    const sel = (key, list) => ({ value: ui[key] || '', onChange: e => this.setUI({ [key]: e.target.value }), options: list.map(([k, l]) => ({ k, l })) });
    return { dbKpis: kpis, dbShed: byShed, dbRating: byRating, dbRatingNone: !byRating.length, dbPri: pri.slice(0, 14), dbPriMore: pri.length > 14 ? '+ ' + (pri.length - 14) + ' more in Production Inputs' : '', dbPriNone: !pri.length, dbRes: resRows, dbResNone: !resRows.length,
      dbMonthL: E.mLabel(mk), dbCap: 'Formal ' + cu.cap + ' MVA · utilised ' + cu.used.toFixed(1) + ' MVA (' + pct + '%) · vacant ' + cu.vac.toFixed(1) + ' MVA' + (cu.used > cu.cap ? ' · OVER CAPACITY' : ''), dbCapFg: cu.used > cu.cap ? '#B42318' : '#17162B',
      dbFM: { ...sel('dbM', this.monthChoices(V)), value: mk }, dbFS: sel('dbShed', [['', 'All sheds']].concat(this.shedChoices())), dbFP: sel('dbPri', [['', 'All production priorities']].concat(this.LV())), dbFT: sel('dbType', [['', 'All types'], ['IDT', 'IDT'], ['Power', 'Power'], ['Distribution', 'Distribution']]),
      dbQ: ui.dbQ || '', dbOnQ: e => this.setUI({ dbQ: e.target.value }), dbFiltered: !!(q || fS || fP || fT), dbMore: !!ui.dbMore, dbMoreLbl: ui.dbMore ? 'Hide detail' : 'More detail: by rating, sales vs production priority', dbMoreToggle: () => this.setUI({ dbMore: !ui.dbMore }), dbClear: () => this.setUI({ dbQ: '', dbShed: '', dbPri: '', dbType: '' }) }; }
  // Total capacity = C-13 Shed 1 + C-13 Shed 2 + E-17 (per month per shift), times shifts. The three shed limits are the only inputs.
  totalCap(V) { const c = V.shedCap || {}, t = this.E.SHEDS.reduce((a, sh) => a + (+c[sh.id] || 0), 0); return t > 0 ? Math.round(t * 1000) / 1000 : +((V.settings || {}).capMva || 175); }
  capOf(V, mk) { return Math.round(this.totalCap(V) * (+(V.settings || {}).shifts || 1) * 1000) / 1000; }
  capUse(V, S, mk) { const E = this.E, cap = this.capOf(V, mk); let used = 0; Object.values(S.P).forEach(P => { used += this.cq(P, mk) * E.mva(P.order.rating); }); used = Math.round(used * 1000) / 1000; const pct = cap ? Math.round(used / cap * 10000) / 100 : 0; return { cap, used, vac: Math.round((cap - used) * 1000) / 1000, pct }; }
  lotL(P, u) { const b = Math.max(1, +P.plan.batch || 1); return b > 1 ? 'Lot ' + (u.u + 1) + ' of ' + P.jobs + ' · ' + u.unitsIn + ' nos' : 'No. ' + (u.u + 1) + ' of ' + P.plan.qty; }
  editJob(P) { const p = P.plan, v = { seq: p.seq, qty: p.qty, batch: p.batch, shed: p.shed, month: p.month, start: p.start || '', target: p.target || '', remarks: p.remarks || '', paused: p.paused ? 'yes' : 'no', flex: p.flex ? 'yes' : 'no' }; Object.entries(p.info || {}).forEach(([k, x]) => v['i_' + k] = x); p.stages.forEach(s => { v['d_' + s.key] = s.days; v['n_' + s.key] = s.need || 1; }); this.openForm('job', p.id, v, { label: P.order.cust + ' · ' + P.order.rating }); }
  quick(t, what) { const E = this.E, today = E.todayISO(), lbl = t.cust + ' ' + t.rating + ' ' + t.job + ' ' + t.name;
    const prev = (this.state.data.overrides || {})[t.id]; const undo = () => this.commit(d => { if (prev) d.overrides[t.id] = JSON.parse(JSON.stringify(prev)); else delete d.overrides[t.id]; }, 'Undone: ' + what + ' · ' + lbl);
    if (what === 'start') { this.commit(d => { d.overrides[t.id] = { ...(d.overrides[t.id] || {}), aStart: today, shed: t.shed }; }, 'Started: ' + lbl); this.toast('Started: ' + t.cust + ' ' + t.rating + ' · ' + t.job, undo); }
    if (what === 'done') { this.commit(d => { const o = d.overrides[t.id] || {}; d.overrides[t.id] = { ...o, aStart: o.aStart || (t.startDate <= today ? t.startDate : today), done: true, aEnd: today, pEnd: t.endDate, shed: t.shed }; }, 'Done: ' + lbl); this.toast('Done: ' + t.cust + ' ' + t.rating + ' · ' + t.job, undo); } }
  taskRow(t, S) { const E = this.E, can = this.can('progress', t.dept), canP = this.can('prod'), P = S.P[t.planId];
    return { ...t, ...this.pill(t.status), status: this.stTxt(t.status, [t]), rowBar: t.status === 'Delayed' ? '#E0645C' : 'transparent', dnBg: t.ov.aStart ? '#1E7A46' : '#fff', dnFg: t.ov.aStart ? '#fff' : '#1E7A46', dnBd: t.ov.aStart ? '#1E7A46' : '#BFDCC9', rowBg: t.status === 'Delayed' ? '#FFFBFA' : '#fff', shedName: E.shedName(t.shed), planned: E.fmt(t.startDate) + (t.eI > t.sI ? ' – ' + E.fmt(t.endDate) : ''), note: t.ov.note || t.ov.reason || '', qtyTxt: t.unitsIn > 1 ? t.unitsIn + ' nos' : '',
      canStart: can && !t.ov.aStart && !t.done, canDone: can && !t.done, canEdit: can || canP, editLabel: canP ? 'Edit' : t.done ? 'Edit' : 'Report delay / note', shedJob: t.job + (t.unitsIn > 1 ? ' · ' + t.unitsIn + ' nos' : '') + ' · ' + E.shedName(t.shed), delayed: t.status === 'Delayed', aS: t.ov.aStart ? E.fmt(t.ov.aStart) : '—', aE: t.ov.aEnd ? E.fmt(t.ov.aEnd) : '—', ready: E.fmt(P.units[t.u].endDate),
      docsN: String(((P && P.order.files) || []).length), hasDocs: !!((P && P.order.files) || []).length, onDocs: () => P && this.openDocs(P.order),
      onStart: () => this.quick(t, 'start'), onDone: () => this.quick(t, 'done'), onEdit: () => this.editTask(t) }; }

  renderVals() {
    const st = this.state; if (!st.ready || st.screen === 'checking') return { loading: true, isSplash: false, isApp: false, isLogin: false };
    const E = this.E, ui = st.ui;
    const bkS = st.bk || null, bkWarn = !!(bkS && bkS.stale && (st.role === 'pm' || st.role === 'mgmt')), bkTxt = bkWarn ? (bkS.last ? 'Last backup was ' + Math.round(bkS.ageHours) + ' hours ago (more than 26). ' : 'No backup has been taken yet. ') + 'Open Team & backups and press Back up now.' : '';
    const R = [['pm', 'Production Head', 'Plan the month and the day, set machines and capacity'], ['dept', 'Department Supervisor', 'See today’s work and log Start / Done'], ['sales', 'Sales Team', 'Add and prioritise customer orders'], ['mgmt', 'Management', 'View plans and reports']];
    const lg = st.login || {}, lock = (st.dev || {}).lockDept, D0 = st.data, pins = (D0.settings && D0.settings.pins) || {};
    const pinFor = (r, dk) => r === 'dept' ? ((pins.depts || {})[dk] || pins.dept || '') : (pins[r] || '');
    const needPin = !!(st.pick && pinFor(st.pick, st.deptRole));
    const setL = p => this.setState(s => ({ login: { ...s.login, ...p, err: p.err || '' } }));
    const enter = () => { const s = this.state, l = s.login || {}; if (!s.pick) return; const nm = (l.name || '').trim();
      if (!nm) { setL({ err: 'Please type your name. It is shown next to every update you make.' }); return; }
      const pin = pinFor(s.pick, s.deptRole); if (pin && String(l.pin || '').trim() !== String(pin)) { setL({ err: 'Wrong PIN. Ask the production head if you have forgotten it.', pin: '' }); return; }
      this.setDev({ names: { ...((s.dev || {}).names || {}), [s.pick === 'dept' ? 'dept:' + s.deptRole : s.pick]: nm } }); const pg = s.pick === 'sales' ? 'sales' : s.pick === 'dept' ? 'dept' : 'dashboard';
      this.setState(x => ({ screen: 'app', role: x.pick, user: nm, page: pg, login: { ...x.login, pin: '', err: '' }, ui: { ...x.ui, dept: x.deptRole, dView: 'today', form: null, modal: null } })); };
    const showAll = !lock || lg.all;
    const au = st.auth || {}, setA = k => e => this.setAuth({ [k]: e.target.value, err: '' }), am = au.mode || 'login';
    const authV = { isLogin: st.screen === 'login', aLogin: am === 'login', aInvite: am === 'invite', aSetup: am === 'setup', aForgot: !!au.forgot,
      aTitle: am === 'invite' ? 'Welcome' + (au.name ? ', ' + au.name : '') + '. Set your password' : am === 'setup' ? 'First-time setup · create the owner account' : au.pick ? 'Sign in · ' + this.WHO.find(w => w[0] === au.pick)[1] : 'Who are you?',
      aSub: am === 'invite' ? 'Account for ' + (au.email || '') + '. Choose a password you will remember (at least 8 characters, not only numbers).' : am === 'setup' ? 'No accounts exist yet. Use the data key you set in Vercel (PLAN_KEY) to create your own account. You can then add the team.' : au.pick ? 'Use the email and password for your Marsons account.' : 'Choose one to sign in.',
      aEmail: au.email || '', aPass: au.password || '', aPass2: au.password2 || '', aName: au.name || '', aKey: au.key || '', aErr: au.err || '', aBusy: !!au.busy, aBtn: au.busy ? 'Please wait…' : am === 'login' ? 'Sign in →' : am === 'invite' ? 'Set password and sign in →' : 'Create account and sign in →',
      onAEmail: setA('email'), onAPass: setA('password'), onAPass2: setA('password2'), onAName: setA('name'), onAKey: setA('key'), onAKeyDown: e => { if (e.key === 'Enter') this.authSubmit(); }, aSubmit: () => this.authSubmit(),
      aShowForgot: () => this.setAuth({ forgot: !au.forgot }), aPicked: am === 'login' && !!au.pick, aNeedPick: am === 'login' && !au.pick, aShowForm: !(am === 'login' && !au.pick), aWho: am === 'login',
      whoCards: this.WHO.map(([k, l, d]) => ({ label: l, desc: d, on: au.pick === k, onClick: () => this.setAuth({ pick: k, err: '' }), bg: au.pick === k ? '#2E2878' : '#fff', fg: au.pick === k ? '#fff' : '#17162B', sub: au.pick === k ? '#D9D6F2' : '#6E6D82', bd: au.pick === k ? '#2E2878' : '#DCDCE6' })), legacyLogin: st.screen === 'splash' };
    const base = { loading: false, ...authV, bkWarn, bkTxt, isSplash: st.screen === 'splash', isApp: st.screen === 'app',
      roleCards: showAll ? R.map(([k, l, d]) => ({ label: l, desc: d, onClick: () => this.setState(s => ({ pick: k, login: { ...s.login, pin: '', err: '', name: ((s.dev || {}).names || {})[k === 'dept' ? 'dept:' + s.deptRole : k] || '' } })), bg: st.pick === k ? '#F2F1FA' : '#fff', bd: st.pick === k ? '#2E2878' : '#E4E4EC' })) : [],
      showRoles: showAll, isLocked: !!lock && !lg.all, lockName: lock ? E.deptName(lock, D0) : '', otherUser: () => setL({ all: true }), backToLock: () => this.setState(s => ({ pick: 'dept', deptRole: lock, login: { ...s.login, all: false, pin: '', err: '', name: ((s.dev || {}).names || {})['dept:' + lock] || '' } })), canBackToLock: !!lock && !!lg.all,
      pickIsDept: st.pick === 'dept' && showAll, deptPick: E.depts(D0).map(k => ({ label: E.deptName(k, D0), onClick: () => this.setState(s => ({ deptRole: k, login: { ...s.login, pin: '', err: '', name: ((s.dev || {}).names || {})['dept:' + k] || '' } })), bg: st.deptRole === k ? '#2E2878' : '#fff', fg: st.deptRole === k ? '#fff' : '#3B3A52', bd: st.deptRole === k ? '#2E2878' : '#DCDCE6' })),
      hasPick: !!st.pick, pickTitle: st.pick ? (st.pick === 'dept' ? E.deptName(st.deptRole, D0) + ' · supervisor sign-in' : this.roleName(st.pick) + ' · sign-in') : '',
      loginName: lg.name || '', onLoginName: e => setL({ name: e.target.value }), loginPin: lg.pin || '', onLoginPin: e => setL({ pin: e.target.value.replace(/\D/g, '').slice(0, 6) }), needPin, loginErr: lg.err || '',
      onLoginKey: e => { if (e.key === 'Enter') enter(); },
      noPick: !st.pick, enterBg: st.pick ? '#2E2878' : '#B9BCCB', enter };
    if (st.screen !== 'app') return base;
    const V = st.draft || st.data, S = this.sched(V); const delayedN = S.tasks.filter(t => t.status === 'Delayed').length;
    const NAV = this.navFor(st.role); if (!NAV.some(([k]) => k === st.page)) { setTimeout(() => this.go(NAV[0][0]), 0); }
    // Sidebar groups and small markers, in the style of the Contract Review Register app.
    const GRP = { dashboard: '', sales: '', monthly: 'Planning', inputs: 'Planning', dept: 'Shop floor', calendar: 'Shop floor', reports: 'Reports & admin', team: 'Reports & admin' };
    const GLY = { dashboard: '◧', sales: '≡', monthly: '▦', inputs: '✎', dept: '◫', calendar: '▤', reports: '▥', team: '◎' }; let lastG = '';
    const meta = { dashboard: ['Home', 'This month’s capacity, delays and the quarter at a glance.'], sales: ['Sales Plan', 'Sales plan from the sales department, in sales priority (S1 = most important). Production priority is shown in green.'],
      inputs: ['Production Inputs', 'Shed, monthly quantity, priority and stage days for each order.'],
      monthly: ['Monthly Plan', 'Quarterly schedule, capacity utilisation and Excel export.'], calendar: ['Calendar', 'Day, week or month view by department.'],
      dept: st.role === 'dept' ? ['My work · ' + E.deptName(st.deptRole, V), 'Press Start when work begins and Done when it is finished. Use Report delay if it will take longer.'] : ['Departments', 'Work list by department. Press Start and Done as work happens.'], reports: ['Reports', 'Completion, delays, utilisation and change history.'], team: ['Team & backups', 'Logins, roles and backups.'] }[st.page] || ['', ''];
    if (false) { const b = (st.bk || {}).last; meta[1] = meta[1] + ' · System: ' + (st.sync.mode === 'ok' ? 'live' : st.sync.mode === 'off' ? 'offline' : 'connecting') + ' · ' + (b ? 'last backup ' + E.fmtL(String(b.created_at).slice(0, 10)) + ' ' + new Date(b.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'first automatic backup tonight at 2:00'); }
    const dif = this.diff();
    const out = { ...base, pg: Object.fromEntries(NAV.map(([k]) => [k, st.page === k])),
      nav: NAV.map(([k, l]) => { const n = k === 'dept' ? (st.role === 'dept' ? S.tasks.filter(t => t.status === 'Delayed' && t.dept === st.deptRole).length : delayedN) : 0; const on = st.page === k, g = GRP[k] || '', gs = g && g !== lastG; lastG = g || lastG;
        return { label: l, onClick: () => this.go(k), fg: on ? '#FFFFFF' : '#4A4960', ico: on ? '#FFFFFF' : '#8E8DA3', line: on ? '#2E2878' : 'transparent', glyph: GLY[k] || '·', grp: g, grpShow: !!gs, badge: n ? String(n) : '' }; }),
      initials: (String(this.who() || '').replace(/\(.*\)/, '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('') || '·').toUpperCase(), pageEyebrow: ({ dashboard: 'Overview', sales: 'Sales' })[st.page] || GRP[st.page] || '',
      sideCls: 'mx-side' + (ui.navMin ? ' mx-min' : ''), sideArrow: ui.navMin ? '»' : '«', sideTip: ui.navMin ? 'Show menu' : 'Hide menu',
      toggleSide: () => { const v = !this.state.ui.navMin; try { localStorage.setItem('mepl_navmin', v ? '1' : ''); } catch (e) {} this.setUI({ navMin: v }); },
      roleLabel: this.who(), signOutLabel: this._legacy ? 'Sign out' : 'Sign out', switchRole: () => { if (!this._legacy) return this.signOut(); const lock = (st.dev || {}).lockDept; this.setState(s => ({ screen: 'splash', role: null, user: '', pick: lock ? 'dept' : null, deptRole: lock || s.deptRole, login: { ...s.login, pin: '', err: '', all: !lock, name: lock ? ((s.dev || {}).names || {})['dept:' + lock] || '' : '' }, ui: { ...s.ui, form: null, modal: null } })); },
      syncTxt: st.sync.msg, syncDot: { ok: '#1B9447', wait: '#C98310', off: '#B42318', local: '#8E8DA3' }[st.sync.mode] || '#8E8DA3',
      toastUndo: !!ui.toastUndo, onUndo: () => { const u = this._undo; this._undo = null; clearTimeout(this._tt); this.setUI({ toast: null, toastUndo: false }); if (u) u(); },
      pageTitle: meta[0], pageSub: meta[1], todayLong: E.fmtL(E.todayISO()),
      hasDraft: !!st.draft, canApply: this.can('prod'), cannotApply: !this.can('prod'),
      draftSummary: dif ? dif.rows.length + ' order' + (dif.rows.length === 1 ? '' : 's') + ' get new dates.' : '',
      openReview: () => this.setUI({ modal: 'review' }), applyDraft: this.applyDraft, discardDraft: this.discardDraft, closeModal: () => this.setUI({ modal: null }),
      modalReview: ui.modal === 'review' && !!dif, diffRows: dif ? dif.rows : [], diffNone: dif ? !dif.rows.length : true, diffLog: dif ? dif.log.map(t => ({ txt: t })) : [],
      ...this.dlgVals(), ...this.phVals(V, S), toast: ui.toast || '', ...this.formVals(V, S), ...this.pfVals(V, S), notLegacy: !this._legacy, isLegacy: !!this._legacy,
      linkOpen: !!ui.linkModal, linkName: (ui.linkModal || {}).name || '', linkEmail: (ui.linkModal || {}).email || '', linkUrl: (ui.linkModal || {}).link || '', linkCopied: !!(ui.linkModal || {}).copied,
      linkMail: ui.linkModal ? 'mailto:' + encodeURIComponent(ui.linkModal.email) + '?subject=' + encodeURIComponent('Your Marsons production planning account') + '&body=' + encodeURIComponent('Hello ' + ui.linkModal.name + ',\n\nYour account for the Marsons Production Planning app is ready.\n\n1. Open this link (valid for 7 days, works once): ' + ui.linkModal.link + '\n2. Choose your password.\n3. After that, sign in at https://meplprodplan.vercel.app with your email ' + ui.linkModal.email + ' and your password.\n\nRegards') : '',
      linkCopy: () => { const l = (this.state.ui.linkModal || {}).link; try { navigator.clipboard.writeText(l).then(() => this.setUI({ linkModal: { ...this.state.ui.linkModal, copied: true } })); } catch (e) { this.toast('Select the link and copy it'); } },
      linkClose: () => this.setUI({ linkModal: null }),
      qSales: ui.qSales || '', on_qSales: e => this.setUI({ qSales: e.target.value }), qMP: ui.qMP || '', on_qMP: e => this.setUI({ qMP: e.target.value }),
      qDept: ui.qDept || '', on_qDept: e => this.setUI({ qDept: e.target.value }), qCal: ui.qCal || '', on_qCal: e => this.setUI({ qCal: e.target.value }) };
    const fn = this['pg_' + st.page]; return fn ? { ...out, ...fn.call(this, V, S) } : out;
  }
  units(S) { const a = []; Object.values(S.P).forEach(P => P.units.forEach(u => a.push({ ...u, P }))); return a; }
  shedUse(S, V, mk) { const E = this.E, U = E.util(S, V, mk), tgt = +V.settings.target || 85; const units = this.units(S);
    return E.SHEDS.map(sh => { let u = 0, a = 0, worst = null; E.depts(V).forEach(k => { const c = U.cell(sh.id, k); u += c.used; a += c.avail; if (!worst || c.pct > worst.p) worst = { p: c.pct, k }; });
      const p = a ? u / a * 100 : 0; const mv = units.filter(x => (x.shed || x.P.plan.shed) === sh.id && x.endDate.slice(0, 7) === mk).reduce((s, x) => s + E.mva(x.P.order.rating) * x.unitsIn, 0); const cap = (V.shedCap[sh.id] || 0) * (+V.settings.shifts || 1);
      const word = (cap > 0 && mv > cap && p <= 100) ? 'Over MVA capacity' : this.utilWord(p, tgt), tone = p > 100 || (cap > 0 && mv > cap) ? this.TONE.late : p >= tgt ? this.TONE.warn : this.TONE.ok;
      return { id: sh.id, name: sh.name, pct: Math.round(p), w: Math.min(100, p), bar: this.utilColor(p, tgt), tgt, tgtL: Math.min(100, tgt), mv, cap, word, wFg: tone.fg, wBg: tone.bg,
        busy: worst && worst.p > 0 ? 'Busiest: ' + E.deptName(worst.k, V) + ' at ' + Math.round(worst.p) + '%' : 'No work booked yet', room: cap > 0 ? (mv <= cap ? 'About ' + (cap - mv).toFixed(1) + ' MVA more fits this month (' + mv.toFixed(1) + ' of ' + cap + ' MVA booked)' : (mv - cap).toFixed(1) + ' MVA more than the shed can make (' + mv.toFixed(1) + ' of ' + cap + ' MVA)') : mv.toFixed(1) + ' MVA booked',
        msg: (p > 100 ? 'Overloaded. ' : (cap > 0 && mv > cap) ? 'Over MVA capacity. ' : p >= tgt ? 'On target. ' : 'Room for more work. ') + 'Busiest: ' + (worst ? E.deptName(worst.k, V) + ' ' + Math.round(worst.p) + '%' : '—') + ' · ' + mv.toFixed(1) + ' of ' + cap + ' MVA' }; }); }
  pg_team(V, S) { const E = this.E, st = this.state, T = st.team || { loading: true }, me = st.me || {}, RN = { pm: 'Production Head', dept: 'Supervisor', sales: 'Sales', mgmt: 'Management', view: 'Others · view only' };
    const fmtT = x => { if (!x) return ''; const t = new Date(x), loc = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); return E.fmt(loc) + ' ' + t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
    const users = (T.users || []).map(u => ({ name: u.name + (u.id === me.id ? ' (you)' : '') + (u.admin ? ' · owner' : ''), email: u.email, roleTxt: (RN[u.role] || u.role) + (u.role === 'dept' && u.dept ? ' · ' + E.deptName(u.dept, V) : ''),
      statusTxt: !u.active ? 'Disabled' : u.invitePending ? 'Has not set a password yet' : u.lastLogin ? 'Last signed in ' + fmtT(u.lastLogin) : 'Active', statusFg: !u.active ? '#B42318' : u.invitePending ? '#8A5800' : '#12693A',
      canEdit: !u.admin || me.admin, onEdit: () => this.openForm('user', u.id, { name: u.name, email: u.email, role: u.role, dept: u.dept || 'lv', active: u.active ? 'yes' : 'no' }),
      linkLabel: u.invitePending ? 'New set-password link' : 'Reset password link', onLink: async () => { const j = await this.teamPost('link', { id: u.id }); if (j && j.link) this.showLink(u, j.link); } }));
    const backups = (T.backups || []).slice(0, 30).map(b => ({ when: fmtT(b.created_at), kind: { nightly: 'Automatic (nightly)', manual: 'Manual', 'before-restore': 'Saved before a restore' }[b.kind] || b.kind, ver: 'version ' + b.version + ' · ' + this.fmtSize(b.bytes) + (b.created_by && b.created_by !== 'scheduler' ? ' · ' + b.created_by : ''),
      onOpen: async () => { const w = window.open('', '_blank'); try { const r = await fetch('api/backup?op=open&id=' + b.id); const j = await r.json(); if (!j.url) throw new Error(j.error || 'Could not open'); if (w) w.location = j.url; } catch (e) { if (w) w.close(); this.toast(e.message); } },
      canRestore: this.isAdmin(), onRestore: async () => { this.ask({ title: 'Please confirm', body: 'Restore the plan from the backup of ' + fmtT(b.created_at) + '? Everyone will see the plan as it was then. The current plan is saved as a backup first, so this can be undone.', okLabel: 'Restore', danger: true, need: 'RESTORE', ok: async () => { const j = await this.teamPost('b:restore', { id: b.id }, 'Plan restored from ' + fmtT(b.created_at)); if (j) { this._base = null; this._ver = null; this.pull(); } } });} }));
    const last = (st.bk || {}).last;
    return { tLoading: !!T.loading, tErr: T.err || '', tUsers: users, tNoUsers: !T.loading && !users.length, tBackups: backups, tNoBackups: !T.loading && !backups.length,
      tLastBackup: last ? 'Last backup: ' + fmtT(last.created_at) + ' (version ' + last.version + ')' : 'No backup yet. The first automatic backup runs tonight at 2:00 AM.',
      tAdd: () => this.openForm('user', null, { name: '', email: '', role: 'mgmt', dept: 'lv', active: 'yes' }), tBackupNow: () => this.teamPost('b:run', {}, 'Backup saved'), tReload: () => this.loadTeam() }; }
  pg_dashboard(V, S) {
    const E = this.E, mk = this.curMonth(), ti = S.todayI, units = this.units(S), sumU = a => a.reduce((x, u) => x + u.unitsIn, 0);
    const delayed = S.tasks.filter(t => t.status === 'Delayed').length;
    const PR = this.prog(V, S), bal = Object.values(PR).reduce((a, r) => a + r.balance, 0);
    const TN = this.TONE, inProd = sumU(units.filter(u => u.started && !u.done)), um = units.filter(u => u.endDate.slice(0, 7) === mk), planM = Object.values(S.P).reduce((a, P) => a + this.cq(P, mk), 0), mvM = Object.values(S.P).reduce((a, P) => a + this.cq(P, mk) * E.mva(P.order.rating), 0), doneN = sumU(units.filter(u => u.done)), nOrd = Object.keys(PR).filter(k => PR[k].balance > 0).length;
    const kpis = [
      ['In production', inProd, inProd ? TN.info : TN.none, 'calendar', inProd ? 'transformers on the shop floor now' : 'nothing started yet', true],
      ['Delayed activities', delayed, delayed ? TN.late : TN.ok, 'dept', delayed ? 'stage' + (delayed === 1 ? '' : 's') + ' behind schedule · tap to see' : 'everything on schedule', true],
      ['Completed', doneN, TN.none, 'reports', 'transformers tested, all time', true]]
      .map(([label, value, t, pg, sub, big]) => ({ label, value: String(value), sub, color: t === TN.none ? '#17162B' : t.fg, bg: big ? t.bg : '#fff', bd: big ? t.bd : '#E4E4EC', bar: big && t !== TN.none ? t.fg : 'transparent', vSize: '34px', cls: 'mx-ksm',
        onClick: () => { if (pg === 'dept') this.setUI({ dView: 'delayed', ...(this.state.role === 'dept' ? {} : { dept: 'all' }) }); if (pg === 'calendar') this.setUI({ calView: 'day', calAnchor: S.today }); this.go(pg); } }));
    const late = Object.values(S.P).filter(P => P.status === 'Delayed' || P.late).sort((a, b) => (+a.plan.seq || 0) - (+b.plan.seq || 0)).slice(0, 8);
    const floor = (this.state.data.history || []).filter(h => /supervisor/.test(h.who || '') || /^(Started|Done|Completed|Delay|Delayed|Restarted|Undo)\b/i.test(h.what || '')).slice(0, 8).map(h => ({ what: h.what, who: h.who, when: new Date(h.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), fg: /^Delay/.test(h.what) ? '#B42318' : '#17162B' }));
    const noOrders = !V.orders.length, noPlan = !V.plans.length, role = this.state.role;
    const cu = this.capUse(V, S, mk), cuT = cu.used > cu.cap ? this.TONE.late : cu.pct >= (+V.settings.target || 85) ? this.TONE.warn : this.TONE.ok;
    const DB = this.dashboard(V, S);
    return { ...DB, kpis, capU: { title: 'Formal vs actual capacity · ' + E.mLabel(mk), used: cu.used.toFixed(1), cap: cu.cap, vac: cu.vac.toFixed(1), pct: cu.pct + '%', w: Math.min(100, cu.pct), bar: cuT.fg, word: cu.used > cu.cap ? 'Over capacity' : cu.pct >= (+V.settings.target || 85) ? 'Near full' : 'Capacity vacant', wFg: cuT.fg, wBg: cuT.bg, note: 'Utilised = MVA planned for the month (quantity × rating). Capacity ' + cu.cap + ' MVA per month per shift is set by the production head in Production Inputs → Holidays & settings.', go: () => { this.setUI({ mpView: 'plan', mpMonth: mk }); this.go('monthly'); } }, homeEmpty: noOrders || noPlan, homeHasData: !(noOrders || noPlan), homeEmptyTitle: noOrders ? 'No orders yet' : 'Orders waiting to be planned', homeEmptyTxt: noOrders ? 'Sales adds orders in Sales Plan. Production then plans them.' : V.orders.length + ' order' + (V.orders.length === 1 ? ' is' : 's are') + ' in Sales Plan but not in production yet.', homeEmptyBtn: noOrders ? (this.can('sales') ? '+ Add order' : 'Open Sales Plan') : 'Plan orders', homeEmptyGo: () => { if (noOrders) { this.go('sales'); if (this.can('sales')) setTimeout(() => this.newOrder(V), 0); } else { this.setUI({ piTab: 'jobs' }); this.go('inputs'); } }, homeEmptyCan: noOrders ? true : this.can('prod'),
      sumLines: this.summary(V, S, mk).filter(l => l && (l.tone === '#B4232A' || l.tone === '#B42318' || l.tone === '#C98A16' || l.tone === '#8A5300')), sumShow: this.summary(V, S, mk).some(l => l && (l.tone === '#B4232A' || l.tone === '#B42318' || l.tone === '#C98A16' || l.tone === '#8A5300')),
      homeQ: [0, 1, 2].map(k => { const m = E.monthAdd(mk, k), c = this.capUse(V, S, m), over = c.used > c.cap, pct = c.cap ? Math.round(c.used / c.cap * 1000) / 10 : 0; return { m: E.mLabel(m) + ' · ' + ['this month', 'next month', 'month after'][k], nos: Object.values(S.P).reduce((a, P) => a + this.cq(P, m), 0) + ' nos', mv: c.used.toFixed(1) + ' / ' + c.cap + ' MVA', pct: pct + '%' + (over ? ' · over capacity' : ''), w: Math.min(100, pct), bar: over ? '#B42318' : pct >= (+V.settings.target || 85) ? '#C98A16' : '#1E7A46', fg: over ? '#B42318' : '#17162B' }; }),
      homeQPhase: () => { this.setUI({ mpView: 'plan', mpMonth: mk }); this.go('monthly'); this.openPhase(mk); }, homeQCan: this.can('setup') && Object.keys(S.P).length > 0, homeQOpen: () => { this.setUI({ mpView: 'plan', mpMonth: mk }); this.go('monthly'); }, shedUtil: this.shedUse(S, V, mk), dashMonth: E.mLabel(mk), hasLate: late.length > 0, floor, hasFloor: floor.length > 0,
      lateRows: late.map(P => { const n = P.tasks.filter(t => t.status === 'Delayed').length; return { name: 'Priority ' + P.plan.seq + ' · ' + P.order.cust + ' · ' + P.order.rating, why: [n ? n + ' stage' + (n === 1 ? '' : 's') + ' overdue' : '', P.late ? 'ready ' + E.fmt(P.endDate) + ', after target ' + E.fmt(P.plan.target) : ''].filter(Boolean).join(' · '), onClick: () => { this.setUI({ piTab: 'jobs', selJob: P.plan.id, piMonth: 'all' }); this.go('inputs'); } }; }) };
  }
  pg_sales(V, S) {
    const E = this.E, st = this.state, ui = st.ui, can = this.can('sales'), D = st.data, isSales = st.role === 'sales', prodCan = this.can('prod');
    const planned = new Set(V.plans.map(p => p.orderId)); const prodSeq = o => { const ps = V.plans.filter(p => p.orderId === o.id); return ps.length ? Math.min(...ps.map(p => +p.seq || 0)) : 9999; };
    const qs = (ui.qSales || '').toLowerCase(); const list = D.orders.slice().sort((a, b) => ui.salesSort === 'prod' ? (prodSeq(a) - prodSeq(b) || a.pri - b.pri) : a.pri - b.pri).filter(o => (ui.salesMonth === 'all' || o.month === ui.salesMonth) && (!qs || [o.cust, o.epc, o.utility, o.rating, o.kv, o.type, o.remarks].join(' ').toLowerCase().includes(qs)));
    const move = (o, n) => this.commit(d => this.reorder(d, o.id, n), 'Sales: ' + o.cust + ' ' + o.rating + ' → priority ' + n);
    const PR = this.prog(V, S);
    // The sales plan is the sales department's document: production sees it frozen. Orders the Production Head added are listed apart at the bottom.
    const mkRow = o => { const inP = planned.has(o.id), ps0 = V.plans.filter(p => p.orderId === o.id), editO = o.src !== 'prod' && (isSales || (can && !prodCan)), started = (PR[o.id] || {}).started > 0; const ov = ui.dragOver === o.id; const pr = PR[o.id] || { done: 0, balance: +o.qty || 0, started: 0 }, done = pr.done;
      return { ...o, can: editO, ro: !editO, drag: editO ? 'true' : 'false', menuOpen: ui.salesMenu === o.id, onMenu: () => this.setUI({ salesMenu: ui.salesMenu === o.id ? null : o.id }),
        stTxt: o.status || 'Approved', canApprove: editO && !!o.status && o.status !== 'Approved' && o.status !== 'Cancelled' && o.status !== 'Cancel requested' && o.status !== 'Hold', onApprove: () => this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x.status = 'Approved'; }, 'Sales: ' + o.cust + ' ' + o.rating + ' approved'),
        sp: o.src === 'prod' ? '—' : 'S' + o.pri, ppRO: true, pp: ps0.length ? ps0.map(p => 'P' + (+p.seq || 0)).join(' + ') : '—', ppCan: false, ...(() => { if (true) return { ppC: {} }; const p0 = ps0[0]; return { ppC: this.cellIn('pseq:' + p0.id, p0.seq, v => { const n = Math.max(1, Math.round(+v || 0)); this.propose(d => { this.reseq(d, p0.id, n); }, 'pseq:' + p0.id, o.cust + ' ' + o.rating + ': production priority → P' + n); }) }; })(),
        shedSel: false ? { value: ps0[0].shed, options: this.shedChoices().map(([k, l]) => ({ k, l })), onChange: e => { const v = e.target.value; this.propose(d => { const x = d.plans.find(y => y.id === ps0[0].id); if (x) x.shed = v; }, 'pshed:' + ps0[0].id, o.cust + ' ' + o.rating + ': shed → ' + E.shedName(v)); } } : null, shedRO: true,
        canDel: editO && !inP, canReq: editO && inP && o.status !== 'Cancel requested' && o.status !== 'Cancelled', canHold: editO && inP && o.status !== 'Hold' && o.status !== 'Cancelled',
        onReqCancel: () => this.ask({ title: 'Request cancellation · ' + o.cust + ' ' + o.rating, body: 'Production accepts the request. ' + (started ? 'Work already started is kept; the rest is removed from the plan.' : 'Nothing has started yet, so the order leaves the plan when production accepts.'), okLabel: 'Send request', ok: () => this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x.status = 'Cancel requested'; }, 'Sales: cancellation requested for ' + o.cust + ' ' + o.rating) }),
        onReqHold: () => this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x.status = 'Hold'; }, 'Sales: hold requested for ' + o.cust + ' ' + o.rating), doneN: String(done), balN: String(pr.balance), balFg: pr.balance ? '#2E2878' : '#12693A', balTxt: pr.balance ? 'balance qty ' + pr.balance : 'All made', sub: [o.epc && o.epc !== o.cust ? 'EPC: ' + o.epc : '', o.utility ? 'Utility: ' + o.utility : '', o.type, o.remarks].filter(Boolean).join(' · '),
        kvTxt: o.kv || '—', matTxt: o.material === 'CU' ? 'Copper' : o.material === 'AL' ? 'Alum.' : '—', phaseTxt: (o.phase || '3') + ' ph', shedName: (() => { const ps = (V.plans || []).filter(p => p.orderId === o.id); return ps.length ? [...new Set(ps.map(p => E.shedName(p.shed)))].join(', ') : 'Not chosen yet'; })(), monthTxt: E.mLabel(o.month, true),
        tag: inP ? 'In production plan' : 'Waiting for production', tagBg: inP ? '#EAF5EE' : '#FFF5DF', tagFg: inP ? '#1E7A46' : '#8A5A00', tagBd: inP ? '#C3E3CF' : '#F0D9A6', ppTxt: (() => { const ps = (V.plans || []).filter(p => p.orderId === o.id); return ps.length ? 'Prod. P' + Math.min(...ps.map(p => +p.seq || 0)) : 'Not planned'; })(), splTxt: this.spl(o), splBg: this.lvCol(this.spl(o))[0], splFg: this.lvCol(this.spl(o))[1], pplTxt: (() => { const ps = (V.plans || []).filter(p => p.orderId === o.id); return ps.length ? 'Prod: ' + this.ppl(ps[0], o) : ''; })(), priBg: o.pri === 1 ? '#2E2878' : '#EFEEF8', priFg: o.pri === 1 ? '#fff' : '#2E2878', priBd: o.pri === 1 ? '#2E2878' : '#E2E0F3', priTip: o.pri === 1 ? 'Priority 1 · most important' : 'Priority ' + o.pri,
        stFg: (o.status || 'Approved') === 'Approved' ? '#6E6D82' : o.status === 'Hold' ? '#B4232A' : '#8A5A00', stBg: (o.status || 'Approved') === 'Approved' ? 'transparent' : o.status === 'Hold' ? '#FCEEEC' : '#FFF5DF', stPad: (o.status || 'Approved') === 'Approved' ? '0' : '2px 9px', stW: (o.status || 'Approved') === 'Approved' ? '600' : '700', bg: ov ? '#EFEEF8' : '#fff', line: ov ? '2px solid #2E2878' : '1px solid #EEF0F3',
        ...(() => { const n = this.num('qty:' + o.id, o.qty, v => { v = Math.round(v); if (v < done) { this.toast(done + ' nos already completed. Quantity cannot be less than ' + done + '.'); return; } if (v === +o.qty) return; this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x.qty = v; }, 'Sales: ' + o.cust + ' ' + o.rating + ' quantity → ' + v, 'qty:' + o.id); }, 1); return { qtyVal: n.value, onQty: n.onChange, onQtyBlur: n.onBlur }; })(),
        onUp: () => o.pri > 1 && move(o, o.pri - 1), onDown: () => move(o, o.pri + 1),
        onEdit: () => { this.setUI({ upl: null }); this.openForm('order', o.id, { phase: '3', poNo: '', poDate: '', startPlan: '', spl: 'Medium', ...o, files: (o.files || []).slice(), shed: o.shed || E.defaultShed(o) }); },
        missTxt: this.missing(o).length ? '⚠ ' + this.missing(o).length + ' detail' + (this.missing(o).length === 1 ? '' : 's') + ' missing' : '', missFull: this.missTxt(o), docsLabel: 'Docs' + ((o.files || []).length ? ' (' + o.files.length + ')' : ''), onDocs: () => this.openDocs(o),
        onSplit: () => { if (o.qty < 2) { this.toast('Needs at least 2 nos to split'); return; } this.openForm('split', o.id, { a: Math.ceil(o.qty / 2), pri: o.pri + 1 }, { qty: +o.qty, label: o.cust + ' ' + o.rating }); },
        onDelete: () => { if (inP) { this.toast('This order is in the production plan. Request cancellation instead.'); return; } this.ask({ title: 'Delete ' + o.cust + ' ' + o.rating + '?', body: 'The order is not in the production plan yet. ' + ((o.files || []).length ? 'Its ' + o.files.length + ' document(s) will be deleted too.' : ''), okLabel: 'Delete', danger: true, ok: () => { (o.files || []).forEach(x => this.removeDocBlob(x.path)); this.commit(d => { d.orders = d.orders.filter(x => x.id !== o.id); d.orders.filter(x => x.src !== 'prod').sort((a, b) => a.pri - b.pri).forEach((x, i) => x.pri = i + 1); }, 'Sales: deleted ' + o.cust + ' ' + o.rating); } }); },
        onDragStart: e => { if (!can) return; this._dragO = o.id; try { e.dataTransfer.setData('text/plain', o.id); } catch (x) {} },
        onDragOver: e => { if (!this._dragO) return; e.preventDefault(); if (this.state.ui.dragOver !== o.id) this.setUI({ dragOver: o.id }); },
        onDrop: e => { e.preventDefault(); const id = this._dragO; this._dragO = null; this.setUI({ dragOver: null }); if (id && id !== o.id) this.commit(d => this.reorder(d, id, o.pri), 'Sales: priority changed by drag → ' + o.pri); },
        onDragEnd: () => { this._dragO = null; this.setUI({ dragOver: null }); } }; };
    const rows = list.filter(o => o.src !== 'prod').map(mkRow), phRows = list.filter(o => o.src === 'prod').map(mkRow);
    rows.concat(phRows).forEach(r => ['onDocs', 'onEdit', 'onSplit', 'onReqHold', 'onReqCancel', 'onDelete'].forEach(k => { const f = r[k]; r[k] = () => { this.setUI({ salesMenu: null }); if (f) f(); }; }));
    return { salesRows: rows, salesPh: phRows, salesHasPh: phRows.length > 0, salesPhTxt: phRows.length + ' order' + (phRows.length === 1 ? '' : 's') + ' added by the production head · not part of the sales department’s plan · already in the monthly plan', salesEmpty: !rows.length && !phRows.length, salesNone: !D.orders.length, salesNoMatch: !!D.orders.length && !rows.length, salesClear: () => this.setUI({ qSales: '', salesMonth: 'all' }), salesCan: isSales || (can && !prodCan), salesRO: !(isSales || (can && !prodCan)), salesSortS: () => this.setUI({ salesSort: 'sales' }), salesSortP: () => this.setUI({ salesSort: 'prod' }), salesSortSFg: ui.salesSort === 'prod' ? '#6E6D82' : '#2E2878', salesSortPFg: '#1B9447', salesTotals: list.length + (list.length === 1 ? ' line · ' : ' lines · ') + list.reduce((a, o) => a + (+o.qty || 0), 0) + ' nos',
      addOrder: () => this.newOrder(V),
      salesTabs: this.monthTabs('sales', ui.salesMonth, k => this.setUI({ salesMonth: k }), true) };
  }
  pg_inputs(V, S) {
    const E = this.E, ui = { ...this.state.ui, piTab: this.state.ui.piTab || 'sales' }, can = this.can('prod'), setupCan = this.can('setup'), tgt = +V.settings.target || 85;
    const out = { piTabs: this.tabs([['sales', 'Sales plan' + (this.salesDiffs(V).length ? ' (' + this.salesDiffs(V).length + ')' : '')], ['jobs', 'PROD.plan updates'], ['ppri', 'Production priority'], ['stdays', 'Stage days'], ['machines', 'Machines & capacity'], ['setup', 'Holidays & settings']], ui.piTab, k => this.setUI({ piTab: k })), piRO: !can, piCan: can,
      piJobs: ui.piTab === 'jobs', piPpri: ui.piTab === 'ppri', piSales: ui.piTab === 'sales', ...(ui.piTab === 'sales' ? { ...this.piSalesVals(V, S, can), ...this.newVals(V) } : {}), piMachines: ui.piTab === 'machines', piStd: ui.piTab === 'stdays', ...(ui.piTab === 'stdays' ? this.piStdDays(V, S, can) : {}), piSetup: ui.piTab === 'setup', target: tgt, setupCan, setupRO: !setupCan };
    if (ui.piTab === 'jobs') Object.assign(out, this.piJobs(V, S, can));
    if (ui.piTab === 'ppri') Object.assign(out, this.piPri(V, S, can));
    if (ui.piTab === 'machines') {
      const mk = ui.capMonth, U = E.util(S, V, mk), sh = this.shedUse(S, V, mk), BL = this.blLegacy(V, mk), A = this.state.draft ? this.sched(this.state.data) : null, UA = A ? E.util(A, this.state.data, mk) : null;
      Object.assign(out, { tgtTabs: this.tabs([[80, '80%'], [85, '85%'], [90, '90%']], tgt, k => this.can('setup') && this.commit(d => d.settings.target = k, 'Target utilisation → ' + k + '%')), capLabel: E.mLabel(mk), capPrev: () => this.setUI({ capMonth: this.boundMonth(E.prevMonth(mk)) }), capNext: () => this.setUI({ capMonth: this.boundMonth(E.nextMonth(mk)) }),
        capHasBL: !!BL, capBLTxt: BL ? 'Original plan for ' + E.mLabel(mk) + ' frozen ' + E.fmt(BL.at.slice(0, 10)) + '. “orig.” shows the use at that time.' : 'Freeze the original plan on the Monthly Plan page to compare capacity against it.',
        capHeads: sh.map(s => { const n = this.num('mva:' + s.id, V.shedCap[s.id] || 0, v => this.commit(d => d.shedCap[s.id] = v, s.name + ' MVA capacity → ' + v, 'mva:' + s.id), 0);
          const mk_ = E.depts(V).filter(k => E.deptKind(V, k) !== 'manpower' && !E.UNLIMITED[k]), pk_ = E.depts(V).filter(k => E.deptKind(V, k) === 'manpower' && !E.UNLIMITED[k]), inst = mk_.reduce((a, k) => a + E.installedOf(V, s.id, k), 0), work = mk_.reduce((a, k) => a + E.machinesOf(V, s.id, k), 0), pairs = pk_.reduce((a, k) => a + E.machinesOf(V, s.id, k), 0);
          return { name: s.name, sub: s.pct + '% used overall · ' + work + ' of ' + inst + ' machines working · ' + pairs + ' pairs (' + (pairs * 2) + ' people)', mva: n.value, onMva: n.onChange, onMvaBlur: n.onBlur, ro: !setupCan, mvaTxt: s.mv.toFixed(1) + ' of ' + s.cap + ' planned', mvaFg: s.mv > s.cap ? '#B42318' : '#6E6D82' }; }),
        capRows: E.depts(V).map(k => ({ name: E.deptName(k, V), color: E.deptColor(k, V), kind: E.deptKind(V, k) === 'manpower' ? 'Manpower · counted in pairs (1 pair = 2 people)' : 'Machines', kindTabs: this.tabs([['machine', 'Machines'], ['manpower', 'Manpower (pairs)']], E.deptKind(V, k), v => setupCan && this.commit(d => { d.settings.deptKind = { ...(d.settings.deptKind || {}), [k]: v }; }, E.deptName(k, V) + ' is done by ' + (v === 'manpower' ? 'manpower (pairs)' : 'machines'))), cells: E.SHEDS.map(s => { const c = U.cell(s.id, k), r = (V.resources[s.id] || {})[k] || { m: E.UNLIMITED[k] || 1, ops: 0 };
          const nM = this.num('m:' + s.id + k, r.m, v => this.propose(d => { d.resources[s.id] = d.resources[s.id] || {}; const cur = d.resources[s.id][k] || { ops: 0 }; d.resources[s.id][k] = { ...cur, base: cur.base != null ? cur.base : (+cur.m || 0), m: Math.round(v) }; }, 'res:' + s.id + k, s.name + ' ' + E.deptName(k, V) + ' working machines → ' + Math.round(v)), 0);
          const nB = this.num('b:' + s.id + k, c.base, v => this.commit(d => { d.resources[s.id] = d.resources[s.id] || {}; d.resources[s.id][k] = { ...(d.resources[s.id][k] || { m: Math.round(v), ops: 0 }), base: Math.round(v) }; }, s.name + ' ' + E.deptName(k, V) + ' installed machines → ' + Math.round(v), 'base:' + s.id + k), 0);
          const nO = this.num('o:' + s.id + k, r.ops, v => this.commit(d => { d.resources[s.id] = d.resources[s.id] || {}; d.resources[s.id][k] = { ...(d.resources[s.id][k] || { m: 1 }), ops: v }; }, s.name + ' ' + E.deptName(k, V) + ' people → ' + v, 'ops:' + s.id + k), 0);
          const down = Math.max(0, c.base - c.m), was = UA ? Math.round(UA.cell(s.id, k).pct) : null, orig = BL && BL.cap && BL.cap[s.id + '|' + k] ? BL.cap[s.id + '|' + k].pct : null;
          const subs = [down ? down + ' down' : '', c.base && c.m !== c.base ? Math.round(c.pctBase) + '% of installed' : '', was != null && was !== Math.round(c.pct) ? 'was ' + was + '%' : '', orig != null && orig !== Math.round(c.pct) ? 'orig. ' + orig + '%' : ''].filter(Boolean).join(' · ');
          const isMP = E.deptKind(V, k) === 'manpower';
          return { base: nB.value, onB: nB.onChange, onBBlur: nB.onBlur, m: nM.value, onM: nM.onChange, onMBlur: nM.onBlur, ops: isMP ? (+nM.value || 0) * 2 : nO.value, onOps: nO.onChange, onOpsBlur: nO.onBlur, roOps: !setupCan || isMP, ro: !setupCan, pct: Math.round(c.pct), bar: this.utilColor(c.pct, tgt), sub: subs, subFg: down ? '#B42318' : '#8E8DA3', mBd: down ? '#E8A39C' : '#DCDCE6',
            tip: Math.round(c.used) + ' of ' + c.avail + (isMP ? ' pair-days booked with ' + c.m + ' pairs (' + (c.m * 2) + ' people)' : ' machine-days booked with ' + c.m + ' working') + ' (' + c.availBase + ' with all ' + c.base + ' ' + (isMP ? 'pairs' : 'installed') + ')' }; }) })) });
    }
    if (ui.piTab === 'setup') {
      Object.assign(out, { weekTabs: this.tabs([[6, '6-day week'], [5, '5-day week'], [7, '7-day week']], V.settings.week, k => setupCan && this.propose(d => d.settings.week = k, 'week', 'Working week → ' + k + ' days')),
        shiftTabs: this.tabs([[1, '1 shift'], [2, '2 shifts'], [3, '3 shifts']], +V.settings.shifts || 1, k => setupCan && this.commit(d => d.settings.shifts = k, 'Shifts per day → ' + k)),
        capMvaV: this.totalCap(V), capMvaChange: () => {}, capMvaBlur: () => {}, capTotTxt: 'C-13 Shed 1 + C-13 Shed 2 + E-17 = ' + this.totalCap(V) + ' MVA per month per shift',
        ...(() => { const a = this.num('tgt', tgt, v => v >= 40 && v <= 100 && this.commit(d => d.settings.target = v, 'Target utilisation → ' + v + '%', 'tgt'), 40), b = this.num('rulemva', (V.settings.rules || {}).mva || 10, v => v > 0 && this.commit(d => { d.settings.rules = { ...(d.settings.rules || {}), mva: v }; }, 'Shed rule threshold → ' + v + ' MVA', 'rulemva'), 0);
          return { target: a.value, onTarget: a.onChange, onTargetBlur: a.onBlur, ruleMva: b.value, onRuleMva: b.onChange, onRuleMvaBlur: b.onBlur }; })(),
        ...this.adminVals(V, setupCan),
        ruleBig: this.tabs([['s1', 'C-13 · Shed 1'], ['s2', 'C-13 · Shed 2']], (V.settings.rules || {}).big, k => setupCan && this.commit(d => { d.settings.rules = { ...(d.settings.rules || {}), big: k, small: k === 's1' ? 's2' : 's1' }; }, 'Shed rule: higher ratings → ' + E.shedName(k))),
        ruleSmall: this.tabs([['s1', 'C-13 · Shed 1'], ['s2', 'C-13 · Shed 2']], (V.settings.rules || {}).small, k => setupCan && this.commit(d => { d.settings.rules = { ...(d.settings.rules || {}), small: k, big: k === 's1' ? 's2' : 's1' }; }, 'Shed rule: smaller IDT & exports → ' + E.shedName(k))),
        applyRules: () => this.propose(d => { const S0 = this.sched(V); d.plans.forEach(p => { const o = d.orders.find(x => x.id === p.orderId); const P = S0.P[p.id]; if (!o || !P || P.units.some(u => u.started)) return; p.shed = E.defaultShed(o, d.settings.rules); }); }, 'rules' + Date.now(), 'Shed rules applied'),
        holidays: (V.settings.holidays || []).map((h, i) => ({ name: h.name, when: E.fmt(h.date), can: setupCan, onEdit: () => this.openForm('holiday', i, { ...h }) })),
        addHoliday: () => this.openForm('holiday', null, { date: E.todayISO(), name: '' }),
        permRows: [['sales', 'Edit sales plan'], ['prod', 'Edit production inputs & plan'], ['progress', 'Update progress'], ['setup', 'Settings & permissions']].map(([cap, label]) => ({ label,
          cells: ['sales', 'pm', 'dept', 'mgmt'].map(r => ({ on: !!(V.perms[r] || {})[cap], ro: !setupCan || (r === 'pm' && cap === 'setup'), onChange: e => this.commit(d => { d.perms[r][cap] = e.target.checked; }, 'Permission "' + label + '" for ' + r + ' → ' + (e.target.checked ? 'yes' : 'no')) })) })),
        });
    }
    return out;
  }
  adminVals(V, setupCan) { const E = this.E, st = this.state, dev = st.dev || {}, pins = (V.settings && V.settings.pins) || {};
    const setPin = (path, v, label) => this.commit(d => { d.settings.pins = d.settings.pins || {}; if (path[0] === 'depts') { d.settings.pins.depts = d.settings.pins.depts || {}; d.settings.pins.depts[path[1]] = v; } else d.settings.pins[path[0]] = v; }, 'PIN ' + (v ? 'changed' : 'removed') + ' for ' + label, 'pin:' + path.join('.'));
    const pinRow = (path, label, cur) => ({ label, value: setupCan ? cur || '' : cur ? '••••' : '', ro: !setupCan, ph: 'no PIN', onChange: e => setPin(path, e.target.value.replace(/\D/g, '').slice(0, 6), label) });
    const dl = (name, text, type) => { try { const b = new Blob([text], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); } catch (x) { this.toast('Download blocked by the browser'); } };
    return {
      pinRows: [pinRow(['pm'], 'Production head', pins.pm), pinRow(['sales'], 'Sales team', pins.sales), pinRow(['mgmt'], 'Management', pins.mgmt), pinRow(['dept'], 'All supervisors (default)', pins.dept),
        ...E.depts(V).map(k => pinRow(['depts', k], E.deptName(k, V) + ' supervisor', (pins.depts || {})[k]))],
      lockTabs: this.tabs([['', 'Not locked'], ...E.depts(V).map(k => [k, E.deptName(k, V)])], dev.lockDept || '', k => { this.setDev({ lockDept: k || null }); this.toast(k ? 'This tablet now opens on ' + E.deptName(k, V) + ' sign-in' : 'Tablet unlocked'); }),
      syncState: st.sync.msg, syncUrlVal: dev.syncUrl || '', syncAuto: this._auto ? 'Found the shared-data server automatically.' : '',
      onSyncUrl: e => this.setDev({ syncUrl: e.target.value }), syncKeyVal: dev.syncKey || '', onSyncKey: e => this.setDev({ syncKey: e.target.value }),
      syncConnect: () => { this._autoTried = false; this._base = null; this._ver = null; setTimeout(() => this.syncInit(), 50); this.toast('Connecting…'); },
      exportData: () => { dl('marsons-plan-backup-' + E.todayISO() + '.json', JSON.stringify(st.data, null, 1), 'application/json'); this.toast('Backup downloaded'); },
      importData: e => { const f = e.target.files && e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!d || d.v !== 7 || !Array.isArray(d.orders)) throw 0; this.ask({ title: 'Please confirm', body: 'Replace ALL data with the backup “' + f.name + '” (' + d.orders.length + ' orders)?', okLabel: 'Replace', danger: true, need: 'RESTORE', ok: () => { this._memo = new WeakMap(); d.history = [{ t: new Date().toISOString(), who: this.who(), what: 'Data restored from backup ' + f.name }, ...(d.history || [])]; this.setState({ data: d, draft: null }); this.toast('Backup restored'); } });} catch (x) { this.toast('That file is not a Marsons plan backup'); } }; r.readAsText(f); e.target.value = ''; },
      goLive: this.goLive(V),
}; }
  setPlan(pid, f, v, label) { const nm = this.planLabel(this.state.draft || this.state.data, pid); const show = v === '' ? 'not set' : f === 'month' ? this.E.mLabel(v) : /^\d{4}-\d\d-\d\d$/.test(String(v)) ? this.E.fmt(v) : v; this.propose(d => { const p = d.plans.find(x => x.id === pid); if (p) p[f] = v; }, 'plan:' + pid + ':' + f, nm + ': ' + label + ' → ' + show); }
  setStage(pid, key, f, v, label) { const nm = this.planLabel(this.state.draft || this.state.data, pid); this.propose(d => { const p = d.plans.find(x => x.id === pid); const s = p && p.stages.find(x => x.key === key); if (s) s[f] = v; }, 'stage:' + pid + ':' + key + ':' + f, nm + ': ' + label + ' → ' + v); }
  fld(label, kind, value, set, o) { o = o || {}; const isC = kind === 'choice', isS = kind === 'select'; const n = kind === 'number' ? this.num('f:' + (o.key || label), value, v => set(v), o.min == null ? 0 : o.min) : null;
    return { label, isInput: !isC && !isS && !o.out, isOut: !!o.out, isChoice: isC, isSelect: isS, type: isC || isS ? 'text' : kind, value: n ? n.value : value == null ? '' : String(value), ro: !!o.ro, ph: o.ph || '', onChange: n ? n.onChange : e => set(e.target.value), onBlur: n ? n.onBlur : () => {},
      options: isS ? (o.choices || []).map(([k, l]) => ({ k, l })) : [],
      choices: (o.choices || []).map(([k, l]) => ({ label: l, onClick: () => { if (!o.ro) set(k); }, bg: String(value) === String(k) ? '#2E2878' : '#fff', fg: String(value) === String(k) ? '#fff' : '#3B3A52', bd: String(value) === String(k) ? '#2E2878' : '#DCDCE6' })) }; }
  // What production accepted from Sales when the order was planned. A Sales update is only a change after that.
  // Put one plan at production priority n and move the others down, so no two orders share a number.
  reseq(d, id, n) { const x = d.plans.find(y => y.id === id); if (!x) return; const rest = d.plans.filter(y => y !== x).sort((a, b) => (+a.seq || 0) - (+b.seq || 0)); rest.splice(Math.min(Math.max(0, n - 1), rest.length), 0, x); rest.forEach((p, k) => { p.seq = k + 1; }); }
  accOf(o) { return { qty: +o.qty || 0, delivery: o.delivery || '', rating: o.rating || '', pri: +o.pri || 0, status: o.status || 'Approved' }; }
  approved(o) { return !o.status || o.status === 'Approved'; }
  salesDiffs(V) { const out = []; V.orders.slice().sort((a, b) => a.pri - b.pri).forEach(o => { const ps = V.plans.filter(p => p.orderId === o.id);
      if (!ps.length) { if (this.approved(o)) out.push({ o, kind: 'new' }); return; }
      const acc = ps[0].acc || this.accOf(o), pq = ps.reduce((a, p) => a + (+p.qty || 0), 0);
      if (+o.qty !== acc.qty && +o.qty !== pq) out.push({ o, ps, kind: 'qty', pq, was: acc.qty });
      if ((o.delivery || '') !== acc.delivery) out.push({ o, ps, kind: 'date', was: acc.delivery });
      if ((o.rating || '') !== acc.rating) out.push({ o, ps, kind: 'rating', was: acc.rating });
      if ((+o.pri || 0) !== acc.pri) out.push({ o, ps, kind: 'spri', was: acc.pri });
      const st = o.status || 'Approved'; if (st !== acc.status && (st === 'Hold' || st === 'Cancel requested' || (acc.status === 'Hold' && st === 'Approved'))) out.push({ o, ps, kind: st === 'Hold' ? 'hold' : st === 'Cancel requested' ? 'cancel' : 'resume', was: acc.status }); });
    return out; }
  priDiff(V) { const byO = {}; V.plans.forEach(p => { const s = +p.seq || 0; if (byO[p.orderId] == null || s < byO[p.orderId]) byO[p.orderId] = s; });
    const os = V.orders.filter(o => byO[o.id] != null), sales = os.slice().sort((a, b) => a.pri - b.pri), prod = os.slice().sort((a, b) => byO[a.id] - byO[b.id]);
    if (os.length < 2 || sales.every((o, i) => o.id === prod[i].id)) return null; const sig = sales.map(o => o.id).join(',');
    if ((V.settings || {}).priAck === sig) return null;
    const moved = sales.map((o, i) => ({ o, sr: i + 1, pr: prod.findIndex(x => x.id === o.id) + 1 })).filter(x => x.sr < x.pr);
    return { kind: 'pri', sig, moved, o: (moved[0] || {}).o || sales[0] }; }
  applySalesPri(d) { const byO = {}; d.plans.forEach(p => { (byO[p.orderId] = byO[p.orderId] || []).push(p); }); const os = d.orders.filter(o => byO[o.id]).sort((a, b) => a.pri - b.pri); let n = 1;
    os.forEach(o => byO[o.id].sort((a, b) => (+a.seq || 0) - (+b.seq || 0)).forEach(p => { p.seq = n++; })); d.plans.filter(p => !d.orders.some(o => o.id === p.orderId)).forEach(p => { p.seq = n++; });
    d.settings.priAck = os.map(o => o.id).join(','); }
  piSalesVals(V, S, can) { const E = this.E, D = this.salesDiffs(V), cur = this.curMonth();
    const fix = (x, d) => { const o = x.o && d.orders.find(y => y.id === x.o.id); if (!o) return; const ps = d.plans.filter(p => p.orderId === o.id); const acc = (ps[0] && ps[0].acc) || this.accOf(o); const setAcc = patch => ps.forEach(p => { p.acc = { ...acc, ...patch }; });
      if (x.kind === 'qty') { const others = ps.slice(0, -1).reduce((a, p) => a + (+p.qty || 0), 0); const last = ps[ps.length - 1]; last.qty = Math.max(1, o.qty - others);
        const made = this.madeOf(this.sched(d).P[last.id] || { units: [] }); let over = Object.values(last.mq || {}).reduce((a, n) => a + (+n || 0), 0) + (+last.rs || 0) - last.qty;
        if (over > 0 && last.mq) Object.keys(last.mq).sort().reverse().forEach(k => { if (over <= 0 || k < cur) return; const t = Math.min(over, +last.mq[k]); last.mq[k] -= t; over -= t; if (!last.mq[k]) delete last.mq[k]; });
        setAcc({ qty: +o.qty }); }
      if (x.kind === 'date') { ps.forEach(p => p.target = o.delivery || ''); setAcc({ delivery: o.delivery || '' }); }
      if (x.kind === 'rating') setAcc({ rating: o.rating });
      if (x.kind === 'spri') setAcc({ pri: +o.pri });
      if (x.kind === 'hold') { ps.forEach(p => p.paused = true); setAcc({ status: 'Hold' }); }
      if (x.kind === 'resume') { ps.forEach(p => p.paused = false); setAcc({ status: 'Approved' }); }
      if (x.kind === 'cancel') { const S2 = this.sched(d); ps.forEach(p => { const P = S2.P[p.id]; const started = P ? P.units.filter(u => u.started) : []; if (!started.length) { d.plans = d.plans.filter(z => z.id !== p.id); return; }
          // started work is never deleted: keep only what has started, stop the rest
          const keep = {}; started.forEach(u => { keep[u.cm] = (keep[u.cm] || 0) + u.unitsIn; }); p.mq = keep; p.cancelled = { at: new Date().toISOString(), reason: 'Cancelled by Sales; ' + started.reduce((a, u) => a + u.unitsIn, 0) + ' nos already started are kept' }; });
        o.status = 'Cancelled'; } };
    const txt = x => { const o = x.o; return x.kind === 'new' ? 'Approved order, not in the production plan yet.' : x.kind === 'qty' ? 'Sales changed the quantity: ' + x.was + ' → ' + o.qty + ' nos (plan ' + x.pq + ' nos).' : x.kind === 'date' ? 'Sales changed the delivery date: ' + (x.was ? E.fmtS(x.was) : 'none') + ' → ' + (o.delivery ? E.fmtS(o.delivery) : 'none') + '.' : x.kind === 'rating' ? 'Sales changed the rating: ' + x.was + ' → ' + o.rating + '.' : x.kind === 'spri' ? 'Sales priority changed: S' + x.was + ' → S' + o.pri + '. Production priority stays P' + x.ps[0].seq + ' unless you change it.' : x.kind === 'hold' ? 'Sales asks to put this order on hold.' : x.kind === 'resume' ? 'Sales released the hold.' : 'Sales asks to cancel this order. Work already started is kept; the rest is removed from the plan.'; };
    const btn = { new: 'Add to plan', qty: 'Accept quantity', date: 'Accept delivery date', rating: 'Accept rating', spri: 'Noted', hold: 'Put on hold', resume: 'Resume', cancel: 'Accept cancellation' };
    const rows = D.map(x => ({ pri: x.o.pri, name: x.o.cust + ' · ' + x.o.rating, txt: txt(x), btn: btn[x.kind], can, tone: x.kind === 'cancel' ? '#B42318' : x.kind === 'new' ? '#2549A6' : '#8A5800', btn2: '', hasBtn2: false, onFix2: () => {},
      onFix: () => x.kind === 'new' ? this.openPlanOrders(V, [x.o]) : this.propose(d => fix(x, d), 'sd:' + x.kind + x.o.id, x.o.cust + ' ' + x.o.rating + ': ' + btn[x.kind].toLowerCase()) }));
    const rest = D.filter(x => x.kind !== 'new'), nw = D.filter(x => x.kind === 'new');
    return { sdRows: rows, sdNone: !D.length, sdCount: D.length,
      sdAll: () => { if (!rest.length) { if (nw.length) this.openPlanOrders(V, nw.map(x => x.o)); return; }
        this.ask({ title: 'Accept ' + rest.length + ' Sales change' + (rest.length === 1 ? '' : 's') + '?', body: 'These changes go into your unsaved changes. Nothing is saved until you press Save, and no order is moved to a past month.', list: rest.map(x => x.o.cust + ' ' + x.o.rating + ' · ' + btn[x.kind]), okLabel: 'Accept ' + rest.length,
          ok: () => { this.propose(d => rest.forEach(x => fix(x, d)), 'sdall' + Date.now(), rest.length + ' Sales changes accepted'); if (nw.length) this.openPlanOrders(V, nw.map(x => x.o)); } }); },
      ...(() => { const row = o => { const ps = V.plans.filter(p => p.orderId === o.id), P0 = ps.length ? S.P[ps[0].id] : null;
          const open = () => { if (ps.length) this.setUI({ piTab: 'jobs', selJob: ps[0].id, piMonth: 'all', qPI: '' }); else if (can && this.approved(o)) this.openPlanOrders(V, [o]); };
          return { pri: o.src === 'prod' ? '—' : 'S' + o.pri, name: o.cust, rating: o.rating, kv: o.kv || '—', qty: o.qty + ' nos', del: o.delivery ? E.fmtS(o.delivery) : '—', month: o.month ? E.mLabel(o.month, true) : '—',
            ppri: ps.length ? ps.map(p => 'P' + p.seq).join(' + ') : '—', plan: ps.length ? (P0 && P0.tasks.length ? 'Ready ' + E.fmt(P0.endDate) : 'In plan, no month yet') : (this.approved(o) ? (can ? 'Add to plan →' : 'Not planned yet') : (o.status || 'Under approval')),
            fg: ps.length ? '#12693A' : this.approved(o) ? '#2E2878' : '#8A5800', by: o.by ? 'Added by ' + String(o.by).replace(/\s*\(.*\)/, '') : 'Added by production head', onOpen: open }; };
        const sales = V.orders.filter(o => o.src !== 'prod').sort((a, b) => a.pri - b.pri), mine = V.orders.filter(o => o.src === 'prod');
        return { sdList: sales.map(row), phList: mine.map(row), hasPh: mine.length > 0, phCount: mine.length + ' order' + (mine.length === 1 ? '' : 's') }; })() }; }
  // Production priority: the Production Head's own order of work, shown next to the sales department's priority.
  piPri(V, S, can) { const E = this.E, Ps = V.plans.slice().sort((a, b) => (+a.seq || 0) - (+b.seq || 0));
    const mv = (id, n, lbl) => this.propose(d => this.reseq(d, id, n), 'ppri:' + id, lbl + ': production priority → P' + n);
    const rows = Ps.map((p, i) => { const o = V.orders.find(x => x.id === p.orderId) || {}, P = S.P[p.id], byPH = o.src === 'prod', n = i + 1, lbl = o.cust + ' ' + o.rating;
      const sp = byPH ? null : +o.pri, salesRank = byPH ? null : V.orders.filter(x => x.src !== 'prod' && V.plans.some(y => y.orderId === x.id) && +x.pri < sp).length + 1;
      const diff = byPH ? 'Added by production head' : salesRank === n ? 'Same as sales' : salesRank > n ? 'Moved up ' + (salesRank - n) : 'Moved down ' + (n - salesRank);
      const nn = this.num('ppri:' + p.id, +p.seq || n, v => { v = Math.max(1, Math.round(v)); if (v !== (+p.seq || n)) mv(p.id, v, lbl); }, 1);
      return { seq: nn.value, onSeq: nn.onChange, onSeqBlur: nn.onBlur, ro: !can, up: () => n > 1 && mv(p.id, n - 1, lbl), down: () => n < Ps.length && mv(p.id, n + 1, lbl), noUp: !can || n === 1, noDown: !can || n === Ps.length,
        spri: byPH ? '—' : 'S' + o.pri, cust: o.cust || '—', rating: o.rating || '', qty: p.qty + ' nos', shed: E.shedName(p.shed), ready: P && P.tasks.length ? E.fmt(P.endDate) : '—',
        diff, dfg: byPH ? '#12693A' : salesRank === n ? '#6E6D82' : salesRank > n ? '#1B9447' : '#8A5300', onOpen: () => this.setUI({ piTab: 'jobs', selJob: p.id, piMonth: 'all', qPI: '' }) }; });
    return { ppRows: rows, ppCan: can, ppReset: () => this.ask({ title: 'Follow the sales priority?', body: 'Production priorities are renumbered in the sales department’s order. Orders added by the production head go after them.', okLabel: 'Renumber', ok: () => this.propose(d => { const r = o => { const x = d.orders.find(y => y.id === o.orderId) || {}; return x.src === 'prod' ? 1e6 + (+o.seq || 0) : +x.pri || 0; }; d.plans.slice().sort((a, b) => r(a) - r(b) || (+a.seq || 0) - (+b.seq || 0)).forEach((p, k) => { p.seq = k + 1; }); }, 'ppri:reset', 'Production priority renumbered in sales order') }) }; }
  // Approved sales orders not yet in the production plan, shown on the Sales plan and PROD.plan updates tabs.
  newVals(V, fresh, waiting) { if (!fresh) { const planned = new Set(V.plans.map(p => p.orderId)), live = o => o.status !== 'Cancelled' && o.status !== 'Cancel requested' && o.status !== 'Hold'; fresh = V.orders.filter(o => !planned.has(o.id) && this.approved(o)).sort((a, b) => a.pri - b.pri); waiting = V.orders.filter(o => !planned.has(o.id) && !this.approved(o) && live(o)).sort((a, b) => a.pri - b.pri); }
    return { hasNew: fresh.length > 0, newCount: fresh.length + ' order' + (fresh.length === 1 ? '' : 's'), addAllNew: () => this.openPlanOrders(V, fresh), hasWait: waiting.length > 0, waitTxt: waiting.length + ' order' + (waiting.length === 1 ? '' : 's') + ' still under approval with Sales', waitPlan: () => this.ask({ title: 'Plan provisionally?', body: 'These orders are not approved by Sales yet. They are planned with a “Provisional” tag until Sales approves them.', list: waiting.map(o => o.cust + ' ' + o.rating + ' · ' + o.qty + ' nos · ' + (o.status || '')), okLabel: 'Plan provisionally', ok: () => this.openPlanOrders(V, waiting) }) }; }
  piJobs(V, S, can) {
    const E = this.E, ui = this.state.ui, q = (ui.qPI || '').toLowerCase(), mk = ui.piMonth;
    const planned = new Set(V.plans.map(p => p.orderId)); const live = o => o.status !== 'Cancelled' && o.status !== 'Cancel requested' && o.status !== 'Hold'; const fresh = V.orders.filter(o => !planned.has(o.id) && this.approved(o)).sort((a, b) => a.pri - b.pri), waiting = V.orders.filter(o => !planned.has(o.id) && !this.approved(o) && live(o)).sort((a, b) => a.pri - b.pri);
    const addPlan = (d, o) => { const p = E.newPlan(o, o.pri, (d.settings || {}).stageDays); p.id = 'p' + o.id.slice(1) + Date.now().toString(36).slice(-3) + Math.random().toString(36).slice(2, 4); const same = d.plans.find(x => { const oo = d.orders.find(y => y.id === x.orderId); return oo && oo.rating === o.rating && oo.type === o.type; }); if (same) p.stages = JSON.parse(JSON.stringify(same.stages)); this.applyStd(d, p, o); d.plans.push(p); };
    const Ps = S.plans.map(p => S.P[p.id]).filter(P => (mk === 'all' || P.plan.month === mk) && (!q || [P.order.cust, P.order.epc, P.order.utility, P.order.rating, P.order.type, P.order.kv, E.shedName(P.plan.shed)].join(' ').toLowerCase().includes(q))).sort((a, b) => (+a.plan.seq || 0) - (+b.plan.seq || 0));
    const sel = Ps.find(P => P.plan.id === ui.selJob) || Ps[0];
    return { piQ: ui.qPI || '', onPiQ: e => this.setUI({ qPI: e.target.value }), piMonths: this.monthTabs('pi', mk, k => this.setUI({ piMonth: k }), true),
      ...this.newVals(V, fresh, waiting),
      addJob: () => this.openForm('newjob', null, { cust: '', rating: '', runit: 'MVA', qty: 1, type: 'IDT', shed: '', month: this.curMonth(), delivery: '' }),
      jobList: Ps.map(P => { const on = sel && P.plan.id === sel.plan.id; const dn = P.units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0); return { ...this.pill(P.status), status: this.stTxt(P.status, P.tasks), seq: P.plan.seq, spri: P.order.src === 'prod' ? 'Added by production head' : 'Sales priority S' + P.order.pri, edge: on ? '#2E2878' : 'transparent', pplTxt: this.ppl(P.plan, P.order), pplBg: this.lvCol(this.ppl(P.plan, P.order))[0], pplFg: this.lvCol(this.ppl(P.plan, P.order))[1], spDiff: +P.order.pri !== +P.plan.seq, cust: P.order.cust, sub: P.order.rating + ' · ' + P.plan.qty + ' nos' + (dn ? ' (' + dn + ' done)' : '') + ' · ' + E.shedName(P.plan.shed) + (P.order.kv ? ' · ' + P.order.kv : ''),
        ready: P.tasks.length ? 'Ready ' + E.fmt(P.endDate) : '—', readyFg: P.late ? '#B42318' : '#17162B', bg: on ? '#EFEEF8' : '#fff', badgeBg: on ? '#2E2878' : '#EFEEF8', badgeFg: on ? '#fff' : '#2E2878', badgeBd: on || +P.plan.seq === 1 ? '#2E2878' : '#EFEEF8', onClick: () => this.setUI({ selJob: P.plan.id }) }; }),
      listEmpty: !Ps.length, hasSel: !!sel, noSel: !sel, sel: sel ? this.jobCard(V, S, sel, can) : {} };
  }
  // Forecast of readiness worked out from the plan: last transformer of each month's lots tested, and the whole order.
  forecastTxt(P) { const E = this.E; if (!P.units.length) return 'Enter quantities by month above. The app then works out when each month’s transformers are tested.';
    const by = {}; P.units.forEach(u => { const k = u.cm || u.endDate.slice(0, 7); const b = by[k] = by[k] || { n: 0, end: '' }; b.n += u.unitsIn; if (u.endDate > b.end) b.end = u.endDate; });
    const parts = Object.keys(by).sort().map(k => { const b = by[k], late = b.end.slice(0, 7) > k; return E.mLabel(k, true) + ': ' + b.n + ' nos ready ' + E.fmt(b.end) + (late ? ' (after month end)' : ''); });
    const t = P.plan.target, lt = t && P.endDate > t ? ' · late for delivery ' + E.fmt(t) : t ? ' · on time for delivery ' + E.fmt(t) : '';
    const n = P.units.reduce((a, u) => a + u.unitsIn, 0);
    return 'All ' + n + ' planned nos ready by ' + E.fmt(P.endDate) + lt + '\n' + parts.join('  ·  '); }
  jobCard(V, S, P, can) {
    const E = this.E, p = P.plan, o = P.order, lbl = o.cust + ' · ' + o.rating, inf = p.info || {}, ro = !can;
    const setP = (f, v, label) => this.setPlan(p.id, f, v, label);
    // Orders from the sales department are frozen for production; orders the Production Head added himself stay editable.
    const roO = o.src === 'prod' ? !can : this.state.role !== 'sales'; const setO = (k, v, label) => this.commit(d => { const x = d.orders.find(y => y.id === o.id); if (x) x[k] = v; }, lbl + ': ' + label + ' → ' + v, 'ord:' + o.id + k);
    const perMonth = {}; P.units.forEach(u => { const m = u.endDate.slice(0, 7); perMonth[m] = (perMonth[m] || 0) + u.unitsIn; });
    const lateBy = p.target && P.late ? S.T(P.endDate) - S.T(p.target) : 0;
    const byKey = {}; p.stages.forEach(s => byKey[s.key] = s); const live = s => s && s.on && +s.days > 0;
    const depsOf = (k, seen) => { seen = seen || {}; const s = byKey[k]; if (!s) return []; let r = []; (s.after || []).forEach(a => { if (seen[a]) return; seen[a] = 1; const sa = byKey[a]; if (!sa) return; if (live(sa)) r.push(a); else r = r.concat(depsOf(a, seen)); }); return r; };
    const lvl = {}; const L = k => { if (lvl[k] != null) return lvl[k]; lvl[k] = 0; const ds = depsOf(k); lvl[k] = ds.length ? 1 + Math.max(...ds.map(L)) : 0; return lvl[k]; };
    const liveSt = p.stages.filter(live); liveSt.forEach(s => L(s.key)); const levels = []; liveSt.forEach(s => { (levels[lvl[s.key]] = levels[lvl[s.key]] || []).push(s.name); });
    const res = (V.resources[p.shed] || {});
    const stdT = E.stdDays(E.mva(P.order.rating), P.order.type, (V.settings || {}).stageDays), stdI = k => E.STAGES.findIndex(x => x.key === k);
    const stages = p.stages.map(s => { const d = +s.days || 0, on = live(s), n = s.need || 1, m = res[s.dept] ? res[s.dept].m : 1; const ds = depsOf(s.key).map(k => byKey[k].name); const si = stdI(s.key), sd = si >= 0 ? stdT[si] : null;
      return { name: s.name, color: E.deptColor(s.dept, V), days: on ? d : 0, need: n, ro, can, stdHint: sd != null && (on ? d : 0) !== sd ? 'Standard: ' + sd + ' day' + (sd === 1 ? '' : 's') : '', bg: on ? '#fff' : '#FAFAFB',
        after: !on ? 'Not needed for this order' : ds.length ? 'After ' + ds.join(', ') : 'Starts with the first stage',
        work: on ? (() => { const mp = E.deptKind(V, s.dept) === 'manpower', L = P.jobs, tot = L * n; return mp ? L + ' × ' + n + ' pair' + (n === 1 ? '' : 's') + ' = ' + tot + ' pair' + (tot === 1 ? '' : 's') + ' · ' + (tot * 2) + ' people' : L + ' × ' + n + ' machine' + (n === 1 ? '' : 's') + ' = ' + tot + ' machine allocation' + (tot === 1 ? '' : 's'); })() : '—', workTip: on ? (() => { const mp = E.deptKind(V, s.dept) === 'manpower', L = P.jobs, lotW = (+p.batch || 1) > 1 ? ' lots' : ' nos', tot = L * n, dd = Math.round(d * L * n * 10) / 10;
          return mp ? L + lotW + ' × ' + n + ' pair' + (n === 1 ? '' : 's') + ' = ' + tot + ' pairs · ' + (tot * 2) + ' people in total · ' + dd + ' pair-days · ' + m + ' pair' + (m === 1 ? '' : 's') + ' (' + (m * 2) + ' people) available in ' + E.shedName(p.shed) + (n > m ? ' · needs more pairs than the shed has' : '')
            : L + lotW + ' × ' + n + ' machine' + (n === 1 ? '' : 's') + ' = ' + tot + ' machine allocations · ' + dd + ' machine-days · ' + m + ' machine' + (m === 1 ? '' : 's') + ' in ' + E.shedName(p.shed) + (n > m ? ' · needs more machines than the shed has' : ''); })() : '—', needLbl: E.deptKind(V, s.dept) === 'manpower' ? 'pair' + (n === 1 ? '' : 's') + ' · ' + (n * 2) + ' people' : 'machine' + (n === 1 ? '' : 's'),
        dMinus: () => this.setStage(p.id, s.key, 'days', Math.max(0, d - 0.5), s.name + ' days per transformer'), dPlus: () => { this.setStage(p.id, s.key, 'days', d + 0.5, s.name + ' days per transformer'); if (!s.on) this.setStage(p.id, s.key, 'on', true, s.name + ' needed'); },
        ...(() => { const n = this.num('days:' + p.id + s.key, on ? d : 0, v => { this.setStage(p.id, s.key, 'days', v, s.name + ' days per transformer'); if (v > 0 && !s.on) this.setStage(p.id, s.key, 'on', true, s.name + ' needed'); }, 0); return { daysVal: n.value, onDays: n.onChange, onDaysBlur: n.onBlur }; })(),
        nMinus: () => this.setStage(p.id, s.key, 'need', Math.max(1, n - 1), s.name + (E.deptKind(V, s.dept) === 'manpower' ? ' manpower (pairs) per transformer' : ' machines per transformer')), nPlus: () => this.setStage(p.id, s.key, 'need', n + 1, s.name + (E.deptKind(V, s.dept) === 'manpower' ? ' manpower (pairs) per transformer' : ' machines per transformer')),
        onEdit: () => this.openForm('stage', s.key, { name: s.name, after: (s.after || []).slice() }, { pid: p.id, label: lbl }),
        onRemove: () => this.setStage(p.id, s.key, 'days', 0, s.name + ' not needed') }; });
    const schedCols = liveSt.map(s => ({ key: s.key, name: s.name }));
    const C = { Completed: ['#E5F4EB', '#12693A'], 'In progress': ['#E7EEFC', '#2549A6'], Delayed: ['#FCE9E7', '#B42318'], Paused: ['#FFF3DA', '#8A5800'], Scheduled: ['#FBFBFD', '#17162B'] };
    const byPH = o.src === 'prod';
    return { seq: p.seq, seqTxt: 'P' + (p.seq || '—'), onPri: () => this.setUI({ piTab: 'ppri' }), srcTxt: byPH ? 'Added by production head' : 'Sales plan · S' + o.pri, srcBg: byPH ? '#E5F4EB' : '#EFEEF8', srcFg: byPH ? '#12693A' : '#2E2878', cust: o.cust, rating: o.rating, type: o.type, ro, can, onDates: () => this.openDates(p.id), onDocs: () => this.openDocs(o), docsLabel: 'Documents' + ((o.files || []).length ? ' (' + o.files.length + ')' : ''), missTxt: this.missTxt(o),
      sub: [o.kv, o.material === 'CU' ? 'Copper' : o.material === 'AL' ? 'Aluminium' : '', (o.phase || '3') + ' phase', E.ratingBoth(o.rating)].filter(Boolean).join(' · ') + (o.src === 'prod' ? '' : ' · Sales priority S' + o.pri) + ' · ' + this.stTxt(P.status, P.tasks) + (+o.qty !== +p.qty ? ' · Sales order says ' + o.qty + ' nos' : ''),
      ...(() => { const n = this.num('seq:' + p.id, p.seq, v => setP('seq', v, 'priority'), 0); return { seqVal: n.value, onSeq: n.onChange, onSeqBlur: n.onBlur }; })(),
      facts: [{ label: 'Total order qty', value: p.qty + ' nos', sub: p.batch > 1 ? 'made in lots of ' + p.batch : '', bg: '#FBFBFD', fg: '#17162B' },
        (() => { const dn = P.units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0), rs0 = this.rsOf(P) || 0, bal = Math.max(0, (+p.qty || 0) - dn - rs0); return { label: 'Balance qty', value: String(bal), sub: dn + ' of ' + p.qty + ' done' + (rs0 ? ' · ' + rs0 + ' ready stock' : '') + (+o.qty !== +p.qty ? ' · order ' + o.qty : ''), bg: bal ? '#EFEEF8' : '#E5F4EB', fg: bal ? '#2E2878' : '#12693A' }; })(),
        { label: 'Starts', value: P.tasks.length ? E.fmt(P.startDate) : '—', sub: 'first stage begins', bg: '#FBFBFD', fg: '#17162B' },
        { label: 'Ready', value: P.tasks.length ? E.fmt(P.endDate) : '—', sub: 'last transformer tested', bg: '#EFEEF8', fg: '#2E2878' },
        { label: 'Target delivery', value: p.target ? E.fmt(p.target) : '—', sub: !p.target ? 'not set' : P.late ? 'Late by ' + lateBy + ' working day' + (lateBy === 1 ? '' : 's') : 'On time', bg: !p.target ? '#FBFBFD' : P.late ? '#FCE9E7' : '#E5F4EB', fg: !p.target ? '#17162B' : P.late ? '#B42318' : '#12693A' },
],
      datesOpen: !!this.state.ui.piDates, datesArrow: this.state.ui.piDates ? '▾' : '▸', datesHint: this.state.ui.piDates ? '' : 'tap to show', datesToggle: () => this.setUI({ piDates: !this.state.ui.piDates }),
      stages, flowTxt: 'Order of work: ' + (levels.filter(Boolean).map(g => g.join(' + ')).join('  →  ') || 'no stages yet') + '. Stages joined with + run at the same time.',
      stOpen: !!(this.state.ui.piStOpen || {})[p.id], stArrow: (this.state.ui.piStOpen || {})[p.id] ? '▾' : '▸', stCanOpen: !ro && !!(this.state.ui.piStOpen || {})[p.id], stToggle: () => this.setUI({ piStOpen: { ...(this.state.ui.piStOpen || {}), [p.id]: !(this.state.ui.piStOpen || {})[p.id] } }),
      stSum: liveSt.length + ' stages · days, machines and manpower · tap to ' + ((this.state.ui.piStOpen || {})[p.id] ? 'hide' : 'see or change'),
      onAddStage: () => this.openForm('input', null, { name: '', days: 1, after: liveSt.length ? liveSt[liveSt.length - 1].key : '', scope: 'one' }, { pid: p.id }),
      onCopy: () => { const n = V.plans.filter(x => { const oo = V.orders.find(y => y.id === x.orderId); return x.id !== p.id && oo && oo.rating === o.rating && oo.type === o.type; }).length;
        this.propose(d => { d.plans.forEach(x => { const oo = d.orders.find(y => y.id === x.orderId); if (x.id !== p.id && oo && oo.rating === o.rating && oo.type === o.type) x.stages = JSON.parse(JSON.stringify(p.stages)); }); }, 'copy:' + p.id, 'Stages of ' + lbl + ' copied to ' + n + ' other ' + o.rating + ' order(s)'); this.toast(n ? 'Copied to ' + n + ' other order(s)' : 'No other ' + o.rating + ' orders'); },
      onSplit: () => { if (p.qty < 2) { this.toast('Needs at least 2 nos to split'); return; } this.openForm('jsplit', p.id, { a: Math.ceil(p.qty / 2), pri: (+p.seq || 0) + 1, shed: p.shed }, { qty: +p.qty, label: lbl }); },
      pauseLabel: p.paused ? 'Resume' : 'Pause', onPause: () => setP('paused', !p.paused, p.paused ? 'resumed' : 'paused'),
      onDelete: () => { this.ask({ title: 'Please confirm', body: 'Delete ' + lbl + ' from the production plan? The sales order stays.', okLabel: 'Delete', danger: true, ok: () => { this.propose(d => { d.plans = d.plans.filter(x => x.id !== p.id); }, 'rm:' + p.id, 'Removed from plan: ' + lbl); } }); },
      sections: this.secWrap([
        ...(o.src === 'prod' ? [{ title: 'Order details · added by production head', pin: true, addLabel: '', onAdd: () => {}, fields: (() => { const isK = /kva/i.test(o.rating || ''), num = String(o.rating || '').replace(/[^0-9.]/g, ''), unit = isK ? 'kVA' : 'MVA';
          const setR = (n, u) => { n = String(n).trim(); if (!n || !(+n > 0)) { this.toast('Enter the rating as a number, e.g. 250 or 3.6'); return; } setO('rating', n + ' ' + u, 'rating'); };
          return [this.fld('Customer name', 'text', o.cust, v => setO('cust', v, 'customer'), { ro: roO }), this.fld('EPC contractor', 'text', o.epc, v => setO('epc', v, 'EPC contractor'), { ro: roO }),
            this.fld('Rating', 'text', num, v => setR(v, unit), { ro: roO, ph: unit === 'kVA' ? 'e.g. 250' : 'e.g. 3.6' }), this.fld('Rating unit', 'select', unit, v => num && setR(num, v), { ro: roO, choices: [['MVA', 'MVA'], ['kVA', 'kVA']] }),
            this.fld('Voltage class', 'text', o.kv, v => setO('kv', v, 'voltage class'), { ro: roO, ph: 'e.g. 33/0.433 kV' }), this.fld('Type', 'select', o.type, v => setO('type', v, 'type'), { ro: roO, choices: [['IDT', 'IDT'], ['Power', 'Power'], ['Distribution', 'Distribution']] }),
            this.fld('Winding material', 'select', o.material || 'AL', v => setO('material', v, 'winding material'), { ro: roO, choices: [['AL', 'Aluminium'], ['CU', 'Copper']] }), this.fld('Delivery date', 'date', o.delivery, v => { setO('delivery', v, 'delivery date'); setP('target', v, 'target delivery'); }, { ro: roO })]; })() }] : []),
        { title: 'Production plan for this order', addLabel: ro ? '' : '+ Add month', onAdd: () => this.setUI({ piMx: { ...(this.state.ui.piMx || {}), [p.id]: +((this.state.ui.piMx || {})[p.id] || 0) + 1 } }), fields: [
          this.fld('Shed', 'choice', p.shed, v => setP('shed', v, 'shed'), { ro, choices: this.shedChoices() }),
          ...(() => { const mq = p.mq || {}, ks = Object.keys(mq).filter(k => +mq[k] > 0).sort(), cur = this.curMonth(), m0 = ks[0] && ks[0] < cur ? ks[0] : cur;
            const last = ks.length ? ks[ks.length - 1] : m0, span = Math.max(0, (+last.slice(0, 4) - +m0.slice(0, 4)) * 12 + (+last.slice(5) - +m0.slice(5)) + 1), extra = +((this.state.ui.piMx || {})[p.id] || 0);
            const nM = Math.max(4, span) + extra, months = Array.from({ length: nM }, (_, i) => E.monthAdd(m0, i)), tot = Object.values(mq).reduce((a, n) => a + (+n || 0), 0);
            const setMq = (mk, n) => this.propose(d => { const x = d.plans.find(y => y.id === p.id); x.mq = { ...(x.mq || {}) }; if (n > 0) x.mq[mk] = n; else delete x.mq[mk]; const k2 = Object.keys(x.mq).filter(k => +x.mq[k] > 0).sort(); if (k2[0]) x.month = k2[0]; }, 'mq:' + p.id + mk, lbl + ': ' + E.mLabel(mk) + ' qty → ' + n);
            const tag = mk => mk === cur ? ' · this month' : mk === E.monthAdd(cur, 1) ? ' · next month' : '';
            return months.map(mk => this.fld(E.mLabel(mk) + tag(mk), 'number', mq[mk] || '', v => { const n = Math.max(0, Math.round(+v || 0)); const other = tot - (+mq[mk] || 0); if (other + n > (+p.qty || 0)) { this.toast('That makes ' + (other + n) + ' nos planned, more than the order quantity of ' + p.qty + '.'); return; } setMq(mk, n); }, { ro, min: 0, key: 'mq' + p.id + mk })); })(),
          { ...this.fld('Forecasted date of readiness · worked out by the app', 'text', this.forecastTxt(P), () => {}, { ro: true, out: true }), wide: true },
          { ...this.fld('Remarks', 'text', p.remarks, v => this.commit(d => { d.plans.find(x => x.id === p.id).remarks = v; }, lbl + ': remarks', 'rem:' + p.id), { ro, ph: 'Material, drawings, inspection…' }), wide: true },
          ...(o.src === 'prod' ? [] : [{ ...this.fld('Sales plan from the sales department', 'text', 'Order qty ' + o.qty + ' nos · sales priority S' + o.pri + ' · ' + this.spl(o) + (o.delivery ? ' · delivery ' + E.fmt(o.delivery) : ' · no delivery date given'), () => {}, { ro: true }), wide: true }])] },
        { title: 'More for this order', addLabel: '', onAdd: () => {}, fields: [
          this.fld('Total order qty (nos)', 'number', p.qty, v => { v = Math.round(+v); const dn = P.units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0); if (v < Math.max(1, dn)) { this.toast(dn + ' nos of this order are already done. Quantity cannot be less.'); return; } setP('qty', v, 'quantity'); }, { ro, min: 1, key: 'qty' + p.id }), this.fld('Lot size (nos made together)', 'number', p.batch, v => setP('batch', Math.max(1, Math.round(+v) || 1), 'lot size'), { ro, min: 1, key: 'batch' + p.id }),
          this.fld('Start production on', 'date', p.start, v => setP('start', v, 'production start'), { ro }), this.fld('Finish production by', 'date', p.target, v => setP('target', v, 'target delivery'), { ro })] },
        { title: 'Order & technical details', addLabel: can || this.can('sales') ? '+ Add field' : '', onAdd: () => this.openForm('field', null, { label: '', type: 'text', group: 'tech' }), fields: [
          this.fld('S. No. (sales priority)', 'text', o.pri, () => {}, { ro: true }), this.fld('Unit', 'text', (E.SHEDS.find(x => x.id === p.shed) || { unit: '—' }).unit + ' (' + E.shedName(p.shed) + ')', () => {}, { ro: true }),
          this.fld('EPC contractor', 'text', o.epc, v => setO('epc', v, 'EPC contractor'), { ro: roO }), this.fld('Customer name', 'text', o.cust, v => setO('cust', v, 'customer'), { ro: roO }),
          this.fld('Utility name', 'text', o.utility, v => setO('utility', v, 'utility'), { ro: roO }),
          this.fld('Rating', 'text', o.rating, v => setO('rating', v, 'rating'), { ro: roO, ph: 'e.g. 3.8 MVA or 250 kVA' }), this.fld('Rating in MVA and kVA', 'text', E.ratingBoth(o.rating), () => {}, { ro: true }),
          this.fld('Voltage class', 'text', o.kv, v => setO('kv', v, 'voltage class'), { ro: roO, ph: 'e.g. 33/4×0.690 kV' }),
          this.fld('Winding material', 'choice', o.material, v => setO('material', v, 'winding material'), { ro: roO, choices: [['AL', 'Aluminium'], ['CU', 'Copper']] }),
          this.fld('Phase', 'choice', o.phase || '3', v => setO('phase', v, 'phase'), { ro: roO, choices: [['1', '1 phase'], ['3', '3 phase']] }),
          this.fld('BIS level', 'text', o.bis, v => setO('bis', v, 'BIS level'), { ro: roO }), this.fld('Order quantity (sales)', 'text', o.qty + ' nos', () => {}, { ro: true }),
          ...(V.settings.infoFields || []).filter(x => (x.group || 'tech') === 'tech').map(x => this.fld(x.label, x.type || 'text', (o.extra || {})[x.key], v => this.commit(d => { const oo = d.orders.find(y => y.id === o.id); oo.extra = { ...(oo.extra || {}), [x.key]: v }; }, lbl + ': ' + x.label + ' → ' + v, 'ox:' + o.id + x.key), { ro: roO }))] },
        { title: 'Production variables', addLabel: can ? '+ Add variable' : '', onAdd: () => this.openForm('field', null, { label: '', type: 'number', group: 'prod' }), fields: (() => { const vs = (V.settings.infoFields || []).filter(x => x.group === 'prod');
          return vs.length ? vs.map(x => this.fld(x.label, x.type || 'number', (p.vars || {})[x.key], v => this.commit(d => { const pp = d.plans.find(y => y.id === p.id); pp.vars = { ...(pp.vars || {}), [x.key]: v }; }, lbl + ': ' + x.label + ' → ' + v, 'pv:' + p.id + x.key), { ro })) : [this.fld('No variables yet', 'text', 'Use “+ Add variable”, e.g. Winders on this order', () => {}, { ro: true })]; })() }]),
      schedCols, schedGrid: '76px repeat(' + schedCols.length + ',minmax(84px,1fr)) 76px', schedMinW: 160 + schedCols.length * 90,
      schedRows: P.units.map(u => ({ job: this.lotL(P, u) + (u.cm ? ' · for ' + E.mLabel(u.cm).slice(0, 3) : ''), ready: E.fmt(u.endDate), fg: u.done ? '#12693A' : '#17162B',
        cells: schedCols.map(c => { const t = u.tasks.find(x => x.key === c.key); if (!t) return { txt: '—', bg: '#fff', fg: '#A0A5B3' }; const k = C[t.status] || C.Scheduled; return { txt: E.fmt(t.startDate) + (t.eI > t.sI ? '–' + new Date(t.endDate + 'T00:00:00Z').getUTCDate() : ''), bg: k[0], fg: k[1] }; }) })) };
  }
  monthGrid(V, S, mk, keep) { const E = this.E; const short = t => { const s = E.STAGES.find(x => x.key === t.key); return s ? s.short : t.name; };
    const tasks = S.tasks.filter(t => !t.paused && keep(t)); const first = mk + '-01', fd = new Date(first + 'T00:00:00Z').getUTCDay(); let d = E.addDays(first, -((fd + 6) % 7)); const weeks = [];
    for (let w = 0; w < 6; w++) { const days = []; for (let k = 0; k < 7; k++) { const dd = d, j = S.T(dd), work = S.cal[j] === dd, inM = dd.slice(0, 7) === mk; const hol = (V.settings.holidays || []).find(h => h.date === dd);
        const agg = {}; if (work) tasks.forEach(t => { if (t.sI <= j && t.eI >= j) { const key = t.planId + '|' + t.key; (agg[key] = agg[key] || { t, n: 0 }).n++; } }); const list = Object.values(agg).sort((x, y) => x.t.shed.localeCompare(y.t.shed) || x.t.pri - y.t.pri);
        days.push({ num: String(new Date(dd + 'T00:00:00Z').getUTCDate()), fg: dd === S.today ? '#1B9447' : '#17162B', bg: dd === S.today ? '#EFEEF8' : work ? '#fff' : '#FBFBFD', op: inM ? 1 : .4, note: hol ? hol.name : !work ? 'Off' : list.length ? list.length + '' : '',
          chips: list.slice(0, 4).map(x => ({ txt: E.shortCust(x.t.cust) + ' ' + x.t.rating + ' · ' + short(x.t) + (x.n > 1 ? ' ×' + x.n : ''), color: x.t.color })), more: list.length > 4 ? '+ ' + (list.length - 4) + ' more' : '', onClick: () => { this.setUI({ calView: 'day', calAnchor: dd }); this.go('calendar'); } }); d = E.addDays(d, 1); }
      weeks.push({ days }); if (d.slice(0, 7) !== mk) break; }
    return weeks; }
  summary(V, S, mk) { const E = this.E, units = this.units(S); const um = units.filter(u => u.endDate.slice(0, 7) === mk);
    const Pall = Object.values(S.P), n = Pall.reduce((a, P) => a + this.cq(P, mk), 0), done = units.filter(u => this.rdy(u).slice(0, 7) === mk && (u.tasks || []).some(t => t.key === 'test' && t.done)).reduce((a, u) => a + u.unitsIn, 0), mv = Pall.reduce((a, P) => a + this.cq(P, mk) * E.mva(P.order.rating), 0);
    const lateC = Pall.map(P => ({ P, n: this.lateCommit(P, mk).reduce((a, u) => a + u.unitsIn, 0) })).filter(x => x.n > 0);
    const dl = S.tasks.filter(t => t.status === 'Delayed'); const dlO = [...new Set(dl.map(t => t.planId))].map(id => S.P[id]); const late = Object.values(S.P).filter(P => P.late);
    const U = E.util(S, V, mk); let worst = null, best = null; E.SHEDS.forEach(sh => { let u = 0, a = 0; E.depts(V).forEach(k => { const c = U.cell(sh.id, k); u += c.used; a += c.avail; if (c.avail && (!worst || c.pct > worst.p)) worst = { p: c.pct, txt: E.deptName(k, V) + ' in ' + sh.name }; }); const p = a ? u / a * 100 : 0; if (!best || p < best.p) best = { p, name: sh.name }; });
    const tgt = +V.settings.target || 85; const planned = new Set(V.plans.map(p => p.orderId)); const waiting = V.orders.filter(o => !planned.has(o.id)).length;
    return [
      lateC.length ? { k: 'Commitments', tone: '#B4232A', txt: lateC.reduce((a, x) => a + x.n, 0) + ' nos committed for ' + E.mLabel(mk) + ' may not be ready in time: ' + lateC.slice(0, 3).map(x => x.P.order.cust + ' ' + x.P.order.rating + ' (' + x.n + ')').join(', ') + '. Open Monthly Plan to change the split or add capacity.' } : null,
      dl.length ? { k: 'Schedule', tone: '#B4232A', txt: dl.length + (dl.length === 1 ? ' stage is' : ' stages are') + ' behind schedule' + (dlO.length > 1 ? ' across ' + dlO.length + ' orders, starting with ' : ' · ') + (dlO[0] ? dlO[0].order.cust + ' ' + dlO[0].order.rating : '') + '. Tap Delayed activities to see ' + (dl.length === 1 ? 'it' : 'them') + '.' } : { k: 'Schedule', tone: '#1E7A46', txt: 'No stages are behind schedule.' },
      late.length ? { k: 'Delivery', tone: '#B4232A', txt: late.length + ' order' + (late.length === 1 ? '' : 's') + ' will finish after the target date: ' + late.slice(0, 3).map(P => P.order.cust + ' ' + P.order.rating).join(', ') + (late.length > 3 ? '…' : '') + '.' } : (() => { const all = Object.values(S.P), noT = all.filter(P => !P.plan.target).length; if (!all.length) return { k: 'Delivery', tone: '#3B3A52', txt: 'No orders in the production plan yet.' }; if (noT === all.length) return { k: 'Delivery', tone: '#C27C0E', txt: 'No target delivery dates set yet, so lateness against delivery cannot be checked. Add them in Production Inputs.' }; return { k: 'Delivery', tone: '#1E7A46', txt: 'All orders with a target date are on track' + (noT ? ' (' + noT + ' order' + (noT === 1 ? '' : 's') + ' have no target date yet).' : '.') }; })(),
      worst && worst.p > 0 ? { k: 'Busiest', tone: worst.p > 100 ? '#B4232A' : worst.p >= tgt ? '#C27C0E' : '#3B3A52', txt: 'Busiest: ' + worst.txt + ' at ' + Math.round(worst.p) + '% of its capacity (machines or manpower)' + (worst.p > 100 ? ', more than it can do.' : worst.p >= tgt ? ', at target.' : '.') } : null,
      (V.baselines || {})[mk] ? { k: 'Vs original', tone: n < V.baselines[mk].total ? '#B42318' : '#12693A', txt: 'Against the original plan for ' + E.mLabel(mk) + ': ' + V.baselines[mk].total + ' nos planned then, ' + n + ' now (' + (n - V.baselines[mk].total >= 0 ? '+' : '') + (n - V.baselines[mk].total) + ').' } : null].filter(Boolean); }
  // A grid cell that applies its value on Enter, Tab or leaving the cell (not on every keystroke).
  cellIn(key, model, apply, opt) { const nb = this.state.ui.nb, editing = nb && nb.k === key, o = opt || {};
    const done = (v, el) => { this.setUI({ nb: null }); if (String(v) !== String(model == null ? '' : model)) apply(v); };
    return { value: editing ? nb.v : (model == null || model === 0 && o.blank0 ? '' : String(model)), id: key,
      onChange: e => this.setUI({ nb: { k: key, v: e.target.value } }),
      onBlur: e => { if (this.state.ui.nb && this.state.ui.nb.k === key) done(this.state.ui.nb.v, e.target); },
      onKeyDown: e => { const k = e.key; if (k === 'Enter') { e.preventDefault(); e.target.blur(); this.gridMove(e.target, 'down'); } else if (k === 'Escape') { this.setUI({ nb: null }); e.target.blur(); }
        else if ((k === 'ArrowDown' || k === 'ArrowUp') && !e.shiftKey) { e.preventDefault(); e.target.blur(); this.gridMove(e.target, k === 'ArrowDown' ? 'down' : 'up'); }
        else if ((k === 'ArrowRight' || k === 'ArrowLeft') && (e.target.type === 'number' || e.target.selectionStart === (k === 'ArrowRight' ? e.target.value.length : 0))) { e.preventDefault(); e.target.blur(); this.gridMove(e.target, k === 'ArrowRight' ? 'right' : 'left'); } } }; }
  gridMove(el, dir) { try { const m = /^g:(\d+):(\d+)$/.exec(el.getAttribute('aria-label') || ''); if (!m) return; let r = +m[1], c = +m[2]; if (dir === 'down') r++; if (dir === 'up') r--; if (dir === 'right') c++; if (dir === 'left') c--;
    setTimeout(() => { const n = document.querySelector('[aria-label="g:' + r + ':' + c + '"]'); if (n) { n.focus(); if (n.select) n.select(); } }, 30); } catch (e) {} }
  blOf(V, mk) { const b = (V.baselines || {})[mk]; if (!b) return null; if (b.v === 2) return b; return { v: 1, original: { at: b.at, who: b.who, tot: [b.total || 0], mva: [+b.mva || 0], rows: [] }, revs: [] }; }
  blLatest(bl) { return bl ? (bl.revs && bl.revs.length ? bl.revs[bl.revs.length - 1] : bl.original) : null; }
  snapOf(G, who) { return { at: new Date().toISOString(), who, months: G.months, tot: G.tot.slice(), mva: G.mva.slice(), cap: G.cap.slice(),
    rows: G.rows.map(r => ({ id: r.id, orderId: r.o.id, cust: r.o.cust, rating: r.o.rating, unit: r.unit, qty: r.qty, q: r.q.slice(), ready: r.ready || '', rs: r.rs, bal: r.balAfter, remarks: r.P.plan.remarks || r.o.remarks || '' })) }; }
  // Older screens read a flat baseline {at, who, total, mva, cap, units}; give them the latest frozen version of the v2 store.
  // Section 11 defaults: shown once in Team & backups until the owner confirms them.
  goLive(V) { const Ps = V.plans || [], made = Object.values(V.overrides || {}).some(o => o && o.done), rs = Ps.some(p => +p.rs > 0);
    const it = (ok, t) => ({ mark: ok ? '✓' : '○', fg: ok ? '#1E7A46' : '#8A5300', t });
    return [it(made || rs, 'Enter what was already made in November and December, and ready stock (both are 0 now).'), it(false, 'Confirm 175 MVA is for C-13 and E-17 together on one shift (Machines & capacity).'),
      it(false, 'Confirm Tank Up comes before Ovening, or change the order in Stage days.'), it(false, 'Confirm a lot of 25 for UPPCL. One shared tablet login per unit for Start and Done.')]; }
  blLegacy(V, mk) { const b = this.blOf(V, mk); if (!b) return null; const L = this.blLatest(b) || b.original || {}; if (L.total != null) return L;
    return { at: L.at || '', who: L.who || '', total: (L.tot || [])[0] || 0, mva: +((L.mva || [])[0] || 0), cap: { all: (L.cap || [])[0] || 0 }, units: L.units || {} }; }
  freezeMonth(mk) { const E = this.E, st = this.state; if (st.draft) { this.ask({ title: 'Save first', body: 'There are unsaved changes. Save or discard them before freezing, so the frozen plan is exactly what everyone sees.', ok: null }); return; }
    const V = st.data, S = this.sched(V), G = this.grid(V, S, mk), bl = this.blOf(V, mk);
    if (G.hasSug[0]) { this.ask({ title: 'Suggestions not accepted', body: E.mLabel(mk) + ' still has grey suggested quantities. Accept them or type your own numbers before freezing.', ok: null }); return; }
    const snap = this.snapOf(G, this.who()), n = bl ? (bl.revs || []).length + 1 : 0, label = n ? 'Revision ' + n : 'Original plan';
    this.ask({ title: (n ? 'Issue revision ' + n : 'Freeze original plan') + ' · ' + E.mLabel(mk), body: 'This stores the grid as shown: ' + G.tot[0] + ' nos · ' + G.mva[0].toFixed(2) + ' MVA in ' + E.mLabel(mk) + ' (' + G.pct[0] + '% of ' + G.cap[0] + ' MVA), with every order’s three monthly quantities, readiness, ready stock and balance. ' + (n ? 'The original and earlier revisions stay unchanged.' : 'The original is kept permanently; later changes are issued as revisions.'), okLabel: n ? 'Issue revision ' + n : 'Freeze',
      ok: () => this.commit(d => { d.baselines = d.baselines || {}; const cur = this.blOf(d, mk); if (!cur || cur.v !== 2) d.baselines[mk] = { v: 2, original: cur && cur.v === 1 && !n ? snap : (cur ? cur.original : snap), revs: cur && cur.v === 1 && n ? [snap] : [] }; else d.baselines[mk] = { ...cur, revs: [...(cur.revs || []), snap] }; if (!cur) d.baselines[mk] = { v: 2, original: snap, revs: [] }; }, label + ' issued for ' + E.mLabel(mk) + ': ' + G.tot[0] + ' nos · ' + G.mva[0].toFixed(2) + ' MVA') }); }
  mpQuarter(V, S, mk) { const E = this.E, can = this.can('prod'), G = this.grid(V, S, mk), months = G.months, qm = (this.state.ui.qMP || '').toLowerCase();
    const bl = this.blOf(V, mk), last = this.blLatest(bl), lastRow = id => last && (last.rows || []).find(x => x.id === id);
    const mon = m => E.mLabel(m).slice(0, 3) + '-' + m.slice(2, 4);
    let ri = 0, lastUnit = ''; const rows = []; const grpRows = G.rows.filter(r => !qm || (r.o.cust + ' ' + r.o.rating).toLowerCase().includes(qm));
    const subRow = u => { const sb = G.sub.find(x => x.unit === u); return { sub: true, label: u + ' subtotal', t: sb.nos.map((n, k) => n + ' · ' + sb.mva[k].toFixed(1)) }; };
    grpRows.forEach((r, i) => { const P = r.P, o = r.o, lr = lastRow(r.id);
      if (r.unit !== lastUnit) { if (lastUnit) rows.push(subRow(lastUnit)); rows.push({ grp: r.unit }); lastUnit = r.unit; }
      const myRow = ri++;
      const cells = months.map((m, k) => { const qv = r.q[k], sg = r.sug ? r.sug[k] : 0, lateN = r.lateN[k], chg = lr && lr.q && lr.q[k] !== qv;
        const c = this.cellIn('mq:' + P.plan.id + ':' + m, qv || '', v => { v = Math.max(0, Math.round(+v || 0)); const other = months.filter((mm, kk) => kk !== k).reduce((a, mm, kk) => a + this.cq(P, mm), 0) + Object.entries(P.plan.mq || {}).filter(([kk]) => !months.includes(kk) && kk > months[2]).reduce((a, [, n2]) => a + (+n2 || 0), 0) + r.rs + this.madeOf(P);
            if (other + v > (+P.plan.qty || 0)) { this.toast(o.cust + ': ' + (other + v) + ' nos would be more than the order qty of ' + P.plan.qty + '.'); return; }
            this.propose(d => { const x = d.plans.find(y => y.id === P.plan.id); x.mq = { ...(x.mq || {}) }; if (v > 0) x.mq[m] = v; else delete x.mq[m]; const k2 = Object.keys(x.mq).filter(kk => +x.mq[kk] > 0).sort(); if (k2[0]) x.month = k2[0]; }, 'mq:' + P.plan.id + m, o.cust + ' ' + o.rating + ': ' + mon(m) + ' qty → ' + v); });
        const ru = lateN && P.units.filter(u => u.cm === m).map(u => this.rdy(u)).sort().pop();
        return { ...c, al: 'g:' + myRow + ':' + k, ro: !can, ph: sg ? String(sg) : '', cls: lateN ? 'late' : qv ? 'set' : sg ? 'sug' : 'empty',
          bd: lateN ? '#E0645C' : qv ? '#C9C6EC' : '#DDE0E6', bg: lateN ? '#FFF4F3' : '#fff', fg: lateN ? '#B42318' : '#2E2878', dot: !!chg,
          tip: lateN ? lateN + ' nos cannot be ready in ' + E.mLabel(m) + ' at the current stage days and machines. Likely ready ' + (ru ? E.fmt(ru) : 'later') + '.' : chg ? 'Frozen ' + (bl.revs && bl.revs.length ? 'revision ' + bl.revs.length : 'original') + ': ' + (lr.q[k] || 0) : qv ? 'Committed for ' + E.mLabel(m) : sg ? 'Suggested ' + sg + ' (not counted until accepted)' : '' }; });
      const rsC = this.cellIn('rs:' + P.plan.id, r.rs || '', v => { const n = Math.max(0, Math.round(+v || 0)); if (n + r.q.reduce((a, b) => a + b, 0) > (+P.plan.qty || 0)) { this.toast('Ready stock + scheduled would be more than the order qty of ' + P.plan.qty + '.'); return; } this.propose(d => { const x = d.plans.find(y => y.id === P.plan.id); if (n) x.rs = n; else delete x.rs; }, 'rs:' + P.plan.id, o.cust + ' ' + o.rating + ': ready stock → ' + n); });
      const remC = this.cellIn('rem:' + P.plan.id, P.plan.remarks || '', v => this.propose(d => { const x = d.plans.find(y => y.id === P.plan.id); x.remarks = String(v).slice(0, 200); }, 'rem:' + P.plan.id, o.cust + ' ' + o.rating + ': remarks'));
      rows.push({ row: true, sn: i + 1, unit: r.unit === 'E-17' ? 'E-17' : 'C-13', cust: o.cust, provisional: o.status && o.status !== 'Approved' ? 'Provisional' : '', utility: o.utility || '—', kva: r.kva.toLocaleString('en-IN'), kv: (o.kv || '—').replace(/\s*kv$/i, ''), mat: o.material === 'CU' ? 'CU' : 'AL', ph: o.phase || '3', bis: o.bis || '—', qty: r.qty, cells,
        ready: r.ready ? E.fmtS(r.ready) : '—', readyFg: r.lateN.some(Boolean) ? '#B42318' : '#17162B', rsC: { ...rsC, al: 'g:' + myRow + ':3', ro: !can }, bal: r.balAfter, remC: { ...remC, al: 'g:' + myRow + ':4', ro: !can }, tkva: r.tkva ? r.tkva.toLocaleString('en-IN') : '',
        pri: 'P' + P.plan.seq, priTip: 'Production priority P' + P.plan.seq + ' · ' + this.ppl(P.plan, o) + ' · Sales S' + o.pri + ' · ' + this.spl(o), priFg: this.lvCol(this.ppl(P.plan, o))[1],
        onEdit: () => { this.setUI({ selJob: P.plan.id, piTab: 'jobs', piMonth: 'all' }); this.go('inputs'); } }); });
    if (lastUnit) rows.push(subRow(lastUnit));
    const cu = { cap: G.cap[0], used: G.mva[0], vac: G.vac[0], pct: G.pct[0] }, over = cu.used > cu.cap, shifts = +V.settings.shifts || 1;
    const capIn = (() => { const cur = ((V.settings.capMonth || {})[mk]); const n = this.cellIn('capm:' + mk, cur != null ? cur : '', v => this.commit(d => { d.settings.capMonth = { ...(d.settings.capMonth || {}) }; if (!(+v > 0)) delete d.settings.capMonth[mk]; else d.settings.capMonth[mk] = +v; }, 'Formal capacity for ' + E.mLabel(mk) + ' → ' + (+v > 0 ? v + ' MVA' : 'standard ' + (+(V.settings.capMva || 175)) + ' MVA'))); return n; })();
    const blTxt = bl ? (() => { const o0 = bl.original, L = last, nowN = G.tot[0], nowM = G.mva[0]; const d = nowN - (L.tot[0] || 0);
      return (bl.revs && bl.revs.length ? 'Original ' + o0.tot[0] + ' nos · ' + (+o0.mva[0]).toFixed(2) + ' MVA · Revision ' + bl.revs.length + ' ' + L.tot[0] + ' nos · ' + (+L.mva[0]).toFixed(2) + ' MVA' : 'Original ' + o0.tot[0] + ' nos · ' + (+o0.mva[0]).toFixed(2) + ' MVA') + ' · Now ' + nowN + ' nos · ' + nowM.toFixed(2) + ' MVA (' + (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d) + ')'; })() : '';
    return { mqRows: rows, mqNone: !grpRows.length, mqM1: mon(months[0]), mqM2: mon(months[1]), mqM3: mon(months[2]),
      mqT: G.tot.map(String), mqTM: G.mva.map(x => x.toFixed(2)), mqU: months.map((m, k) => { const o2 = G.mva[k] > G.cap[k]; return { txt: G.pct[k] + '%', fg: o2 ? '#8A5300' : '#6E6D82', bg: o2 ? '#FFF3DD' : 'transparent', tip: E.mLabel(m) + ': ' + G.mva[k].toFixed(2) + ' of ' + G.cap[k] + ' MVA · vacant ' + G.vac[k].toFixed(2) + ' MVA' + (o2 ? ' · over capacity (warning only)' : '') }; }),
      mqRS: G.rsTot || '', mqTK: G.tkva.toLocaleString('en-IN'),
      mqStatus: mon(mk) + ' · ' + G.tot[0] + ' nos · ' + G.mva[0].toFixed(2) + ' / ' + cu.cap + ' MVA · ' + cu.pct + '%' + (over ? ' · over capacity by ' + (G.mva[0] - cu.cap).toFixed(2) + ' MVA' : ' · vacant ' + (cu.cap - G.mva[0]).toFixed(2) + ' MVA') + ' · ' + (bl ? (bl.revs && bl.revs.length ? 'Revision ' + bl.revs.length + ' issued' : 'Original frozen') : 'Not frozen'), mqStatusFg: over ? '#8A5300' : '#17162B',
      mqSheds: E.SHEDS.map(sh => { const used = Math.round(G.rows.filter(r => r.P.plan.shed === sh.id).reduce((a, r) => a + (+r.q[0] || 0) * E.mva(r.o.rating), 0) * 100) / 100, lim = +(V.shedCap || {})[sh.id] || 0;
        const c = this.cellIn('shedcap:' + sh.id, lim || '', v => { v = Math.max(0, Math.round((+v || 0) * 100) / 100); this.commit(d => { d.shedCap = { ...(d.shedCap || {}), [sh.id]: v }; }, E.shedName(sh.id) + ' shed limit → ' + v + ' MVA per month'); });
        return { name: E.shedName(sh.id), c, ro: !(can && this.can('setup')), used: used.toFixed(2), fg: lim && used > lim ? '#B42318' : '#3B3A52', tip: lim ? (used > lim ? 'Over the shed limit by ' + (used - lim).toFixed(2) + ' MVA' : (lim - used).toFixed(2) + ' MVA free in this shed') : 'No limit set for this shed' }; }),
      mqTotal: this.capOf(V, mk).toFixed(2).replace(/\.00$/, '') + ' MVA', mqTotalTxt: E.SHEDS.map(sh => (+(V.shedCap || {})[sh.id] || 0)).join(' + ') + (shifts > 1 ? ' × ' + shifts + ' shifts' : ''), mqShift: '', mqCapPh: '', mqCapIn: capIn.value, mqCapChange: capIn.onChange, mqCapBlur: capIn.onBlur, mqCapKey: capIn.onKeyDown, mqCapRO: !this.can('setup'),
      mqBL: blTxt, mqHasBL: !!bl, mqSug: G.hasSug.some(Boolean) && can, mqAccept: () => this.acceptSug(mk),
      mqPhase: () => this.openPhase(mk), mqPhaseShow: this.can('setup') && Object.keys(S.P).length > 0, mqFreeze: () => this.freezeMonth(mk), mqFreezeLbl: bl ? 'Issue revision' : 'Freeze', mqFreezeShow: can,
      mqNote: 'Purple = committed · grey = suggested (not counted) · red = cannot be ready that month · dot = changed since frozen' }; }
  acceptSug(mk) { const V = this.state.draft || this.state.data, S = this.sched(V), G = this.grid(V, S, mk); const rows = G.rows.filter(r => r.sug && r.sug.some(n => n > 0)); if (!rows.length) return;
    this.propose(d => rows.forEach(r => { const x = d.plans.find(y => y.id === r.id); if (!x) return; x.mq = { ...(x.mq || {}) }; r.sug.forEach((n, k) => { if (n > 0) x.mq[G.months[k]] = n; }); const k2 = Object.keys(x.mq).sort(); if (k2[0]) x.month = k2[0]; }), 'sug:' + mk + Date.now(), 'Suggested quantities accepted for ' + rows.length + ' order' + (rows.length === 1 ? '' : 's'));
    this.toast('Suggestions filled in. Check and Save.'); }
  pg_monthly(V, S) {
    const E = this.E, ui = this.state.ui, mk = ui.mpMonth, can = this.can('prod');
    const w0 = S.T(mk + '-01'), w1 = S.T(E.nextMonth(mk) + '-01');
    const isCur = mk === this.curMonth(); const carryOf = P => isCur ? P.units.filter(u => !u.done && u.endDate.slice(0, 7) < mk).reduce((a, u) => a + u.unitsIn, 0) : 0;
    const qm = (ui.qMP || '').toLowerCase(); const Ps = S.plans.map(p => S.P[p.id]).filter(P => (P.tasks.some(t => t.s < w1 && t.e > w0) || P.units.some(u => u.endDate.slice(0, 7) === mk) || carryOf(P) > 0) && (!qm || (P.order.cust + ' ' + P.order.rating).toLowerCase().includes(qm))).sort((a, b) => (+a.plan.seq || 0) - (+b.plan.seq || 0));
    const units = this.units(S).filter(u => u.endDate.slice(0, 7) === mk); const BL = this.blLegacy(V, mk);
    const carryTot = Ps.reduce((a, P) => a + carryOf(P), 0), doneM = units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0), planM = units.reduce((a, u) => a + u.unitsIn, 0);
    const freeze = () => { const snap = E.snapshot(S, V, mk); if (BL) return; /* superseded by freezeMonth */
      this.commit(d => { d.baselines = d.baselines || {}; d.baselines[mk] = { ...snap, at: new Date().toISOString(), who: this.who() }; }, 'Original plan frozen for ' + E.mLabel(mk) + ': ' + snap.total + ' nos'); this.toast('Original plan saved for ' + E.mLabel(mk)); };
    const out = { mpMonths: this.monthTabs('mp', mk, k => this.setUI({ mpMonth: k }), false),
      mpViewSel: { value: ['orders', 'jobs', 'calendar'].includes(ui.mpView) ? ui.mpView : 'plan', onChange: e => this.setUI({ mpView: e.target.value }), options: [['plan', 'Production plan'], ['orders', 'More views: By order'], ['jobs', 'More views: By transformer'], ['calendar', 'More views: Calendar']].map(([k, l]) => ({ k, l })) },
      mpMonthSel: { value: mk, onChange: e => this.setUI({ mpMonth: e.target.value }), options: this.monthChoices(V).map(([k, l]) => ({ k, l })) }, mpPrintDate: E.fmtS(E.todayISO()),
      mpOrders: ui.mpView === 'orders', mpPlan: !['orders', 'jobs', 'calendar'].includes(ui.mpView), ...(!['orders', 'jobs', 'calendar'].includes(ui.mpView) ? this.mpQuarter(V, S, mk) : {}), mpJobs: ui.mpView === 'jobs', mpCal: ui.mpView === 'calendar',
      monWeeks: ui.mpView === 'calendar' ? this.monthGrid(V, S, mk, t => !qm || (t.cust + ' ' + t.rating).toLowerCase().includes(qm)) : [],
      mpLabel: E.mLabel(mk), printPage: () => window.print(), mpExcel: () => this.openForm('xl', null, { mk }), mpCsvArgs: null, mpCan: can, addJob: () => this.openForm('newjob', null, { cust: '', rating: '', qty: 1, type: 'IDT', shed: 's2', month: mk }),
      mpSummary: (() => { const PP = Object.values(S.P), q = PP.reduce((a, P) => a + this.cq(P, mk), 0), mv = PP.reduce((a, P) => a + this.cq(P, mk) * E.mva(P.order.rating), 0); return PP.length + ' orders · ' + q + ' nos planned for ' + E.mLabel(mk) + ' · ' + doneM + ' tested · ' + mv.toFixed(1) + ' MVA'; })() + (carryTot ? ' · ' + carryTot + ' carried over from earlier months' : ''),
      mpFreeze: () => this.freezeMonth(mk), mpFreezeLabel: BL ? 'Issue revision' : 'Freeze', mpHasBL: !!BL,
      mpBLShow: !!BL, mpFinShow: can && !BL, mpBLTxt: BL ? 'Original plan, frozen ' + E.fmt(BL.at.slice(0, 10)) + ' by ' + BL.who + ': ' + BL.total + ' nos · ' + (+BL.mva || 0).toFixed(1) + ' MVA.  Now: ' + planM + ' nos (' + (planM - BL.total >= 0 ? '+' : '') + (planM - BL.total) + ').' : 'No original plan frozen for this month yet. Freeze it once the month’s plan is agreed, to compare later changes against it.',
      mpBLFg: BL ? (planM < BL.total ? '#B42318' : '#12693A') : '#6E6D82' };
    if (ui.mpView === 'calendar') return out;
    const PR = this.prog(V, S);
    if (ui.mpView === 'orders') out.mpRows = Ps.map((P, i) => { const pr = PR[P.order.id] || {}, pd = P.units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0), co = carryOf(P), ob = BL ? (BL.units || {})[P.plan.id] || 0 : null, qmN = P.units.filter(u => u.endDate.slice(0, 7) === mk).reduce((a, u) => a + u.unitsIn, 0);
      return { ...this.pill(P.status), status: this.stTxt(P.status, P.tasks), sn: i + 1, cust: P.order.cust, rating: P.order.rating, qty: P.plan.qty, pri: P.plan.seq,
      qm: qmN, carry: co ? '+' + co + ' carried over' : '', orig: ob != null && ob !== qmN ? 'original ' + ob : '', doneN: pd, bal: Math.max(0, (+P.plan.qty || 0) - pd), balFg: (+P.plan.qty || 0) - pd > 0 ? '#2E2878' : '#12693A',
      ordBal: pr.qty != null && pr.qty !== +P.plan.qty ? 'order ' + pr.qty + ' · bal ' + pr.balance : '', shedName: E.shedName(P.plan.shed), start: E.fmt(P.startDate), end: E.fmt(P.endDate) + (P.late ? ' ⚠' : ''), endFg: P.late ? '#B42318' : '#17162B', stage: P.stage, can,
      onEdit: () => this.editJob(P), onDelete: () => { this.ask({ title: 'Please confirm', body: 'Remove ' + P.order.cust + ' ' + P.order.rating + ' from plan?', okLabel: 'Remove', danger: true, ok: () => { this.propose(d => { d.plans = d.plans.filter(x => x.id !== P.plan.id); }, 'rm:' + P.plan.id, 'Removed from plan: ' + P.order.cust + ' ' + P.order.rating); } }); } }; });
    else {
      const cols = this.cols(V); const C = { Completed: ['#E5F4EB', '#12693A', '#9FD3B3'], 'In progress': ['#E7EEFC', '#2549A6', '#A9BEEB'], Delayed: ['#FCE9E7', '#B42318', '#EBB0A9'], Paused: ['#FFF3DA', '#8A5800', '#E8C979'], Scheduled: ['#fff', '#17162B', '#DCDCE6'] };
      const rows = []; Ps.forEach(P => P.units.forEach(u => { if (!(u.tasks.some(t => t.s < w1 && t.e > w0) || u.endDate.slice(0, 7) === mk)) return;
        rows.push({ title: P.order.cust + ' · ' + P.order.rating, sub: this.lotL(P, u) + ' · ' + E.shedName(P.plan.shed), end: E.fmt(u.endDate), endFg: u.done ? '#12693A' : '#17162B',
          cells: cols.map(c => { const t = u.tasks.find(x => x.key === c.key); if (!t) return { txt: '—', bg: '#FBFBFD', fg: '#A0A5B3', bd: '#EEF0F3', title: 'Not needed' }; const k = C[t.status] || C.Scheduled;
            return { txt: E.fmt(t.startDate) + (t.eI > t.sI ? '–' + new Date(t.endDate + 'T00:00:00Z').getUTCDate() : ''), bg: k[0], fg: k[1], bd: k[2], title: t.name + ' ' + E.fmt(t.startDate) + ' – ' + E.fmt(t.endDate) + ' · ' + t.status }; }) }); }));
      Object.assign(out, { jobRows: rows, jobCols: cols, jobGrid: 'minmax(200px,1.4fr) repeat(' + cols.length + ',92px) 80px', jobMinW: 220 + cols.length * 98 + 100 });
    }
    return out;
  }
  secWrap(list) { const op = this.state.ui.piSec || {}; const first = list.findIndex(x => !x.pin); return list.map((sec, i) => { const top = sec.pin || i === first; const open = top || !!op[sec.title], filled = (sec.fields || []).filter(f => f.value != null && String(f.value).trim() !== '' && !f.ro).length;
    return { ...sec, gc: top ? '1 / -1' : 'auto', fcols: top ? 'repeat(auto-fill,minmax(210px,1fr))' : '1fr', open, fields: open ? sec.fields.map(f => ({ ...f, gc: top && (f.isChoice || f.wide) ? '1 / -1' : 'auto' })) : [], arrow: top ? '' : open ? '▾' : '▸', hint: top || open ? '' : (sec.fields || []).length + ' field' + ((sec.fields || []).length === 1 ? '' : 's') + (filled ? ' · ' + filled + ' filled' : '') + ' · tap to show', onToggle: () => { if (!top) this.setUI({ piSec: { ...op, [sec.title]: !op[sec.title] } }); }, cur: top ? 'default' : 'pointer' }; }); }
  // Planned date per stage, kept from the last time the Production Head planned that order. Used for "Delayed by n working days".
  planSig(p) { return JSON.stringify([p.mq || null, p.shed, +p.batch || 1, +p.rs || 0, +p.seq || 0, (p.stages || []).map(s => [s.key, +s.days || 0, +s.need || 1, !!s.on])]); }
  stampPlanned(d) { try { const S = this.E.schedule(d); d.plans.forEach(p => { const P = S.P[p.id]; if (!P) return; const sig = this.planSig(p), fresh = p.tpSig !== sig; const tp = fresh ? {} : { ...(p.tp || {}) };
      P.tasks.forEach(t => { const k = t.u + '|' + t.key; if (fresh || !tp[k]) tp[k] = t.endDate; }); p.tp = tp; p.tpSig = sig; }); } catch (e) {} }
  // Launch migration: what production accepted from Sales (so untouched orders never show as Sales updates), and planned stage dates.
  // Orders the Production Head added before src existed carried the remark "Added by production".
  migrateCap() { try { const D = this.state.data; if (!D || !this.can('setup')) return false; const c = D.shedCap || {}; if (!(+c.s1 === 180 && +c.s2 === 120 && +c.e17 === 60)) return false;
    const base = +((D.settings || {}).capMva || 175), a = Math.round(base * 0.5 * 2) / 2, b2 = Math.round(base / 3 * 2) / 2, e = Math.round((base - a - b2) * 100) / 100;
    this.commit(d => { d.shedCap = { ...(d.shedCap || {}), s1: a, s2: b2, e17: e }; d.settings = { ...(d.settings || {}), capMonth: {} }; }, 'Total capacity is now Shed 1 + Shed 2 + E-17: starting values ' + a + ' + ' + b2 + ' + ' + e + ' = ' + base + ' MVA (replace with real shed capacities)'); return true; } catch (e) { return false; } }
  migrateSrc() { try { const D = this.state.data; if (!D || !D.orders || !this.can('prod')) return false; const old = D.orders.filter(o => o.src !== 'prod' && /^added by production$/i.test(String(o.remarks || '').trim())); if (!old.length) return false;
    this.commit(d => { d.orders.forEach(o => { if (o.src !== 'prod' && /^added by production$/i.test(String(o.remarks || '').trim())) { o.src = 'prod'; o.remarks = ''; if (+o.pri < 1000) o.pri = 1000 + d.orders.filter(x => x.src === 'prod').length + 1; } }); }, 'Orders added by the production head marked as such'); return true; } catch (e) { return false; } }
  migrateLaunch() { try { const D = this.state.data; if (!D || !D.plans || !this.can('prod')) return false; const need = D.plans.some(p => !p.acc || !p.tpSig) || (D.settings || {}).priAck != null; if (!need) return false;
    this.commit(d => { d.plans.forEach(p => { const o = d.orders.find(x => x.id === p.orderId); if (o && !p.acc) p.acc = this.accOf(o); }); if (d.settings) delete d.settings.priAck; this.stampPlanned(d); }, 'Plan data updated for the new version (accepted Sales details and planned stage dates recorded)'); return true; } catch (e) { return false; } }
  migrateStages() { try { const E = this.E, D = this.state.data; if (!D || !D.plans || !this.can('prod')) return; if (this.migrateLaunch() || this.migrateSrc() || this.migrateCap()) return setTimeout(() => this.migrateStages(), 300); const NEW = ['tankf', 'disp'];
    const need = D.plans.filter(p => p.stages && NEW.some(k => !p.stages.some(s => s.key === k))); if (!need.length) return;
    const S = this.sched(D), std = (D.settings || {}).stageDays;
    this.commit(d => { d.plans.forEach(p => { if (!p.stages || !NEW.some(k => !p.stages.some(s => s.key === k))) return; const o = d.orders.find(x => x.id === p.orderId); if (!o) return;
      const t = E.stdDays(E.mva(o.rating), o.type, std), dayOf = k => t[E.STAGES.findIndex(x => x.key === k)];
      if (!p.stages.some(s => s.key === 'tankf')) { const i = p.stages.findIndex(s => s.key === 'tank'); const st = { key: 'tankf', name: 'Tank Fabrication', dept: 'tankf', days: dayOf('tankf'), need: 1, on: true, after: [] }; if (i >= 0) p.stages.splice(i, 0, st); else p.stages.push(st);
        const tu = p.stages.find(s => s.key === 'tank'); if (tu && !(tu.after || []).includes('tankf')) tu.after = [...(tu.after || []), 'tankf'];
        const P = S.P[p.id]; if (P) P.units.forEach(u => { const tk = d.overrides[p.id + '|' + u.u + '|tank']; if (tk && (tk.aStart || tk.done)) d.overrides[p.id + '|' + u.u + '|tankf'] = { done: true, aStart: tk.aStart || tk.aEnd, aEnd: tk.aStart || tk.aEnd, shed: tk.shed }; }); }
      if (!p.stages.some(s => s.key === 'disp')) { const last = p.stages.some(s => s.key === 'test') ? 'test' : (p.stages[p.stages.length - 1] || {}).key; p.stages.push({ key: 'disp', name: 'Dispatch', dept: 'disp', days: dayOf('disp'), need: 1, on: true, after: last ? [last] : [] }); } }); },
      'Added Tank Fabrication and Dispatch steps to ' + need.length + ' existing order' + (need.length === 1 ? '' : 's')); } catch (e) { console.warn('migrate', e); } }
  newOrder(V) { const D = this.state.data; this.setUI({ upl: null }); this.openForm('order', null, { cust: '', epc: '', utility: '', rating: '', kv: '', material: 'AL', phase: '3', bis: '', type: 'IDT', qty: 1, shed: '', month: this.curMonth(), delivery: '', status: this.state.role === 'sales' ? 'Under approval' : 'Approved', remarks: '', spl: 'Medium', pri: D.orders.length + 1, poNo: '', poDate: '', startPlan: '', files: [] }, { newId: 'o' + Date.now().toString(36) }); }
  applyStd(d, p, o, force) { const E = this.E, std = (d.settings || {}).stageDays || {}, m = E.mva(o.rating), b = E.bandOf(m, o.type); if (!force && !std[b]) return 0; const t = E.stdDays(m, o.type, std); let n = 0;
    E.STAGES.forEach((st, i) => { if (!force && (std[b][st.key] == null || std[b][st.key] === '')) return; const s = p.stages.find(x => x.key === st.key); if (!s) return; if (+s.days !== t[i]) n++; s.days = t[i]; if (t[i] > 0) s.on = true; }); return n; }
  piStdDays(V, S, can) {
    const E = this.E, std = (V.settings || {}).stageDays || {}, ords = {}; V.orders.forEach(o => ords[o.id] = o);
    const jobsIn = b => V.plans.filter(p => { const o = ords[p.orderId]; return o && E.bandOf(E.mva(o.rating), o.type) === b; });
    const differ = b => jobsIn(b).filter(p => { const o = ords[p.orderId], t = E.stdDays(E.mva(o.rating), o.type, std); return E.STAGES.some((st, i) => { const s = p.stages.find(x => x.key === st.key); return s && (s.on && +s.days > 0 ? +s.days : 0) !== t[i] && !(t[i] === 0 && !s.on); }); });
    const apply = bs => { const list = []; bs.forEach(b => differ(b).forEach(p => list.push(p))); if (!list.length) { this.toast('All orders already use the standard days.'); return; }
      this.ask({ title: 'Please confirm', body: 'Use the standard stage days for ' + list.length + ' order' + (list.length === 1 ? '' : 's') + '? Days you set by hand for those orders are replaced. Work already started keeps its real start date.', okLabel: 'Yes, continue', ok: () => {
      const ids = new Set(list.map(p => p.id)); this.propose(d => { d.plans.forEach(p => { if (!ids.has(p.id)) return; const o = d.orders.find(x => x.id === p.orderId); if (o) this.applyStd(d, p, o, true); }); }, 'stdapply' + Date.now(), 'Standard stage days applied to ' + list.length + ' order' + (list.length === 1 ? '' : 's')); this.toast('Press Save to keep the new dates.'); } });};
    const rows = E.BANDS.map(([b, label]) => { const t = E.stdDays(b[0] === 'd' ? (b === 'd1' ? 0.1 : 1) : ({ p1: 1, p2: 5, p3: 10, p4: 20 })[b], b[0] === 'd' ? 'Distribution' : 'IDT', std), J = jobsIn(b), D = differ(b);
      const cells = E.STAGES.map((st, i) => { const n = this.num('sd:' + b + st.key, t[i], v => this.propose(d => { d.settings.stageDays = d.settings.stageDays || {}; d.settings.stageDays[b] = { ...(d.settings.stageDays[b] || {}), [st.key]: Math.round(v * 2) / 2 }; }, 'sd:' + b + st.key, 'Standard days · ' + label + ' · ' + st.name + ' → ' + (Math.round(v * 2) / 2)), 0);
        const def = E.BAND_DEF[b][i]; return { val: n.value, onChange: n.onChange, onBlur: n.onBlur, ro: !can, bd: t[i] !== def ? '#2E2878' : '#DCDCE6', fw: t[i] !== def ? '600' : '600', tip: 'Built-in value: ' + def + (t[i] === 0 ? ' · 0 = stage not needed' : '') }; });
      const tot = (() => { const g = {}; E.STAGES.forEach((st, i) => g[st.key] = t[i]); return Math.max(Math.max(g.lv, g.hv, g.core) + g.cca, g.tankf) + g.tank + g.oven + g.test + g.disp; })();
      return { label, sub: (J.length ? J.length + ' order' + (J.length === 1 ? '' : 's') + ' in plan' : 'No orders in plan') + ' · about ' + tot + ' working days per transformer', cells, nDiff: D.length, hasDiff: can && D.length > 0, applyTxt: 'Apply to ' + D.length + ' order' + (D.length === 1 ? '' : 's'), onApply: () => apply([b]) }; });
    const allDiff = E.BANDS.reduce((a, [b]) => a + differ(b).length, 0);
    return { sdHeads: E.STAGES.map(st => ({ name: st.name, color: st.color })), sdRows: rows, sdCan: can, sdAllDiff: can && allDiff > 0, sdAllTxt: 'Apply to all ' + allDiff + ' order' + (allDiff === 1 ? '' : 's') + ' that differ', sdApplyAll: () => apply(E.BANDS.map(x => x[0])),
      sdReset: () => { this.ask({ title: 'Please confirm', body: 'Go back to the built-in standard days? Orders already in the plan are not changed.', okLabel: 'Yes, continue', danger: true, ok: () => { this.propose(d => { delete d.settings.stageDays; }, 'sdreset', 'Standard stage days reset to built-in values'); } });} };
  }
  xlSave(blob, name) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); this.toast('Downloaded ' + name); } catch (e) { this.toast('Could not download: ' + e.message); } }
  xlCtx() { const V = this.state.data, S = this.sched(V); return { V, S }; }
  // Excel rows come from the same grid as the screen (or from a frozen original / revision).
  xlRows(V, S, mk, snap) { const E = this.E, months = [0, 1, 2].map(i => E.monthAdd(mk, i)), rows = [];
    const mEnd = m => { const x = new Date(m + '-01T00:00:00'); x.setMonth(x.getMonth() + 1); x.setDate(0); return m + '-' + String(x.getDate()).padStart(2, '0'); };
    const src = snap ? snap.rows.map(r => ({ o: V.orders.find(o => o.id === r.orderId) || { cust: r.cust, rating: r.rating }, unit: r.unit, qty: r.qty, q: r.q, ready: r.ready, readyByMonth: [], rs: r.rs, balAfter: r.bal, remarks: r.remarks, seq: 0, made: 0 }))
      : this.grid(V, S, mk).rows.map(r => ({ o: r.o, unit: r.unit, qty: r.qty, q: r.q, ready: r.ready, readyByMonth: r.readyByMonth, rs: r.rs, balAfter: r.balAfter, remarks: r.P.plan.remarks || r.o.remarks || '', seq: r.seq, made: r.made }));
    src.forEach((r, idx) => { const o = r.o, unit = r.unit;
      const base = { set: unit === 'E-17' ? 'B' : 'A', unit: unit === 'E-17' ? 'E -17' : unit, cust: /^m\/s\b/i.test(o.cust || '') ? o.cust : 'M/s ' + (o.cust || ''), utility: o.utility, kva: Math.round(E.mva(o.rating) * 1000), kv: o.kv, mat: o.material === 'CU' ? 'CU.' : 'AL.', phase: +o.phase || 3, bis: /^\d+(\.\d+)?$/.test(String(o.bis || '').trim()) ? +o.bis : o.bis, qty: r.qty, remarks: r.remarks, _u: unit === 'E-17' ? 1 : 0, _p: idx };
      const q = r.q, multi = unit === 'E-17' && q.filter(v => v > 0).length > 1;
      if (multi) { let bal = r.qty - r.rs - r.made; q.forEach((v, k) => { if (!v) return; bal -= v; const qq = [0, 0, 0]; qq[k] = v; const f = (r.readyByMonth || [])[k], e = mEnd(months[k]); rows.push({ ...base, q: qq, ready: f && f > e ? f : e, readyStock: k === q.findIndex(x => x > 0) ? r.rs : 0, bal: Math.max(0, bal), _k: k }); }); }
      else rows.push({ ...base, q, ready: r.ready || null, readyStock: r.rs, bal: r.balAfter, _k: 0 }); });
    rows.sort((a, b) => a._u - b._u || a._p - b._p || a._k - b._k); return rows; }
  xlMonthly(mk, which) { const E = this.E, XL = window.MarsonsXL; if (!XL || !window.MarsonsXLT) { this.toast('Excel export is still loading. Try again in a moment.'); return; }
    const V = this.state.data, S = this.sched(V), months = [mk, E.monthAdd(mk, 1), E.monthAdd(mk, 2)], bl = this.blOf(V, mk);
    let snap = null, tag = ''; if (which === 'orig' && bl) { snap = bl.original; tag = ' (Original)'; } else if (which && /^rev:\d+$/.test(which) && bl) { const n = +which.slice(4); snap = (bl.revs || [])[n - 1]; tag = ' (Revision ' + n + ')'; }
    if (snap && !(snap.rows || []).length) { this.toast('That frozen plan was stored by an older version and has totals only.'); return; }
    const rows = this.xlRows(V, S, mk, snap); if (tag && rows[0]) rows[0].remarks = ((rows[0].remarks ? rows[0].remarks + ' · ' : '') + tag.replace(/[()]/g, '').trim() + ' ' + E.fmtS((snap.at || '').slice(0, 10)));
    const G = snap ? null : this.grid(V, S, mk), tot = snap ? snap.tot : G.tot, mva = snap ? snap.mva : G.mva, caps = snap ? (snap.cap || months.map(m => this.capOf(V, m))) : G.cap;
    const summary = months.map((m, k) => ({ label: E.mLabel(m).slice(0, 3) + '-' + m.slice(2, 4), nos: tot[k] || 0, mva: +mva[k] || 0, cap: caps[k], pct: caps[k] ? Math.round((+mva[k] || 0) / caps[k] * 10000) / 100 : 0, vac: Math.round((caps[k] - (+mva[k] || 0)) * 100) / 100 }));
    const nm = 'Monthly Production Plan ' + E.mLabel(mk).slice(0, 3) + '-' + mk.slice(2, 4) + tag.replace(/[()]/g, '').replace(/^ /, ' ') + '.xlsx';
    this.xlSave(XL.monthly(rows, { months, capMva: caps[0], dateISO: E.todayISO(), summary }), nm.replace(/\s+/g, ' ')); }
  xlDaily(unit, mk) { const E = this.E, XL = window.MarsonsXL; if (!XL || !window.MarsonsXLT) { this.toast('Excel export is still loading. Try again in a moment.'); return; }
    const { V, S } = this.xlCtx(), today = E.todayISO(), m0 = mk + '-01', m1 = E.monthAdd(mk, 1) + '-01';
    let days = S.cal.filter(d => d >= m0 && d < m1 && d <= today); if (!days.length) days = S.cal.filter(d => d >= m0 && d < m1).slice(0, 1);
    const byPlan = {}; S.tasks.forEach(t => { (byPlan[t.planId] = byPlan[t.planId] || []).push(t); });
    const plans = Object.values(S.P).filter(P => { if ((E.SHEDS.find(x => x.id === P.plan.shed) || {}).unit !== unit) return false; const ts = byPlan[P.plan.id] || [];
      const tests = ts.filter(t => t.key === 'test'); if (tests.length && tests.every(t => t.ov.done && t.ov.aEnd < m0)) return false;
      return ts.some(t => (t.ov.done && t.ov.aEnd >= m0 && t.ov.aEnd < m1) || (t.ov.aStart && t.ov.aStart < m1 && !t.ov.done) || (t.startDate < m1 && t.endDate >= m0)); })
      .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
    const MAP = { lv: ['E', 'F', 'G', 'cca'], hv: ['H', 'I', 'J', 'cca'], core: ['K', 'L', 'M', 'cca'], cca: ['N', 'O', 'P', 'tank'], tankf: ['Q', 'R', 'S', 'tank'], tank: ['T', 'U', 'V', 'test'] };
    const out = days.map(day => ({ iso: day, rows: plans.map(P => { const ts = byPlan[P.plan.id] || [], o = P.order;
      const on = k => ts.filter(t => t.key === k && t.ov.done && t.ov.aEnd === day).reduce((a, t) => a + t.unitsIn, 0), pt = k => ts.filter(t => t.key === k && t.ov.done && t.ov.aEnd <= day).reduce((a, t) => a + t.unitsIn, 0), has = k => ts.some(t => t.key === k);
      const v = {}; Object.entries(MAP).forEach(([k, [a, b, c, nx]]) => { if (!has(k)) return; v[a] = on(k); v[b] = pt(k); v[c] = Math.max(0, pt(k) - (has(nx) ? pt(nx) : 0)); });
      if (has('test')) { v.W = on('test'); v.X = 0; v.Y = pt('test'); }
      if (has('disp')) { v.Z = on('disp'); v.AA = pt('disp'); }
      return { rating: o.rating, cust: o.cust, lot: +P.plan.qty || 0, v }; }) }));
    const [y, m] = mk.split('-'); this.xlSave(XL.daily(unit, out), E.mLabel(mk).split(' ')[0].toUpperCase() + ' ' + y + ' ' + unit + ' Production Report ' + y + '.xlsx'); }
  planCsvFor(mk) { const E = this.E, { V, S } = this.xlCtx(); const Ps = Object.values(S.P).filter(P => P.units.some(u => u.endDate.slice(0, 7) === mk) || P.units.some(u => u.tasks.some(t => t.startDate.slice(0, 7) <= mk && t.endDate.slice(0, 7) >= mk)));
    this.planCsv(V, S, mk, Ps, () => 0); }
  planCsv(V, S, mk, Ps, carryOf) {
    const E = this.E, cols = this.cols(V), PR = this.prog(V, S), q = v => { const x = v == null ? '' : String(v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const L = [['Marsons Energy · Production Plan · ' + E.mLabel(mk)], ['Downloaded ' + new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' by ' + this.who()], [],
      ['S.No', 'Customer', 'Rating', 'Order qty', 'Ready this month', 'Carried over', 'Done', 'Balance', 'Priority', 'Shed', 'Start', 'Finish', 'Current stage', 'Status']];
    let tq = 0, td = 0, tmva = 0;
    Ps.forEach((P, i) => { const qmN = P.units.filter(u => u.endDate.slice(0, 7) === mk).reduce((a, u) => a + u.unitsIn, 0), pd = P.units.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0);
      tq += qmN; td += P.units.filter(u => u.done && u.endDate.slice(0, 7) === mk).reduce((a, u) => a + u.unitsIn, 0); tmva += E.mva(P.order.rating) * qmN;
      L.push([i + 1, P.order.cust, P.order.rating, P.plan.qty, qmN, carryOf(P) || '', pd, Math.max(0, (+P.plan.qty || 0) - pd), P.plan.seq, E.shedName(P.plan.shed), E.fmt(P.startDate), E.fmt(P.endDate) + (P.late ? ' (late)' : ''), P.stage, P.status]); });
    L.push([], ['Total', '', '', '', tq, '', td, '', '', '', '', '', tmva.toFixed(1) + ' MVA', '']);
    L.push([], [], ['Stage dates by transformer'], ['Customer', 'Rating', 'No. / Lot', 'Shed'].concat(cols.map(c => c.label || c.name || c.key), ['Ready']));
    const w0 = S.T(mk + '-01'), w1 = S.T(E.nextMonth(mk) + '-01');
    Ps.forEach(P => P.units.forEach(u => { if (!(u.tasks.some(t => t.s < w1 && t.e > w0) || u.endDate.slice(0, 7) === mk)) return;
      L.push([P.order.cust, P.order.rating, this.lotL(P, u), E.shedName(P.plan.shed)].concat(cols.map(c => { const t = u.tasks.find(x => x.key === c.key); return !t ? '—' : E.fmt(t.startDate) + (t.eI > t.sI ? ' – ' + E.fmt(t.endDate) : '') + (t.status === 'Completed' ? ' ✓' : t.status === 'Delayed' ? ' (delayed)' : ''); }), [E.fmt(u.endDate)])); }));
    const csv = '\ufeff' + L.map(r => r.map(q).join(',')).join('\r\n');
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'Production Plan ' + E.mLabel(mk) + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); this.toast('Downloaded. Opens in Excel.'); } catch (e) { this.toast('Could not download: ' + e.message); }
  }
  pg_calendar(V, S) {
    const E = this.E, ui = this.state.ui, view = ui.calView, a = ui.calAnchor, canP = this.can('prod'); const shedOk = id => ui.calShed === 'all' || ui.calShed === id;
    const qc = (ui.qCal || '').toLowerCase(); const tasks = S.tasks.filter(t => shedOk(t.shed) && !t.paused && (!qc || (t.cust + ' ' + t.rating).toLowerCase().includes(qc))); const sheds = E.SHEDS.filter(s => shedOk(s.id));
    const short = t => { const s = E.STAGES.find(x => x.key === t.key); return s ? s.short : t.name; };
    const dow = new Date(a + 'T00:00:00Z').getUTCDay(), mon = E.addDays(a, -((dow + 6) % 7));
    const stepDay = n => { let d = a; for (let k = 0; k < 10; k++) { d = E.addDays(d, n); if (S.cal[S.T(d)] === d) break; } return d; };
    const out = { calViews: this.tabs([['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']], view, k => this.setUI({ calView: k })), calDay: view === 'day', calWeek: view === 'week', calMonth: view === 'month',
      calSheds: this.tabs([['all', 'All sheds'], ...E.SHEDS.map(s => [s.id, s.name])], ui.calShed, k => this.setUI({ calShed: k })), calToday: () => this.setUI({ calAnchor: S.today }),
      calLegend: this.cols(V), calHint: view === 'week' && canP ? 'Drag a card to another day to move it' : view === 'day' ? 'Press Start / Done as work happens' : 'Click a day to open it' };
    if (view === 'day') { const j = S.T(a), work = S.cal[j] === a; const act = work ? tasks.filter(t => t.sI <= j && t.eI >= j) : [];
      if (a === S.today) S.tasks.forEach(t => { if (t.status === 'Delayed' && !act.includes(t) && tasks.includes(t)) act.push(t); });
      Object.assign(out, { calLabel: E.fmtL(a), calPrev: () => this.setUI({ calAnchor: stepDay(-1) }), calNext: () => this.setUI({ calAnchor: stepDay(1) }), calEmpty: !act.length, calEmptyTxt: work ? 'Nothing planned.' : 'Sunday / holiday. No production.',
        dayGroups: sheds.map(sh => { const it = act.filter(t => t.shed === sh.id).sort((x, y) => (x.status === 'Delayed' ? 0 : 1) - (y.status === 'Delayed' ? 0 : 1) || E.depts(V).indexOf(x.dept) - E.depts(V).indexOf(y.dept)); return { name: sh.name, count: it.length + ' activities', items: it.map(t => this.taskRow(t, S)) }; }).filter(g => g.items.length) });
      return out; }
    if (view === 'week') { const n = V.settings.week === 7 ? 7 : V.settings.week === 5 ? 5 : 6; const days = Array.from({ length: n }, (_, i) => E.addDays(mon, i));
      Object.assign(out, { calLabel: E.fmt(days[0]) + ' – ' + E.fmt(days[n - 1]), calPrev: () => this.setUI({ calAnchor: E.addDays(mon, -7) }), calNext: () => this.setUI({ calAnchor: E.addDays(mon, 7) }), wkN: n,
        wkDays: days.map(d => { const td = d === S.today; return { wd: E.wdShort(d) + (td ? ' · Today' : ''), num: E.fmt(d), bg: td ? '#E5F4EB' : 'transparent', fg: td ? '#12693A' : '#17162B', sub: td ? '#12693A' : '#8E8DA3', onClick: () => this.setUI({ calView: 'day', calAnchor: d }) }; }),
        wkRows: sheds.map(sh => ({ name: sh.name, cells: days.map(d => { const j = S.T(d), work = S.cal[j] === d;
          if (!work) return { bg: '#FBFBFD', chips: [{ txt: 'Holiday / off', color: '#C9CCD6', bg: '#F0F1F4', drag: 'false', cursor: 'default', title: '', onClick: () => {}, onDragStart: e => e.preventDefault() }], warn: '', more: '', onMore: () => {}, onDragOver: () => {}, onDrop: () => {} };
          const act = tasks.filter(t => t.shed === sh.id && t.sI <= j && t.eI >= j); const agg = {};
          act.forEach(t => { const k = t.planId + '|' + t.key; (agg[k] = agg[k] || { t, list: [] }).list.push(t); });
          const load = {}; act.forEach(t => { load[t.dept] = (load[t.dept] || 0) + Math.max(0, Math.min(t.e, j + 1) - Math.max(t.s, j)); }); const over = Object.keys(load).filter(k => load[k] > E.machinesOf(V, sh.id, k) + 1e-6);
          const groups = Object.values(agg).sort((x, y) => E.depts(V).indexOf(x.t.dept) - E.depts(V).indexOf(y.t.dept) || x.t.pri - y.t.pri);
          return { bg: '#fff', warn: over.length ? 'More work than machines: ' + over.map(k => E.deptName(k, V)).join(', ') : '', more: groups.length > 7 ? '+ ' + (groups.length - 7) + ' more' : '', onMore: () => this.setUI({ calView: 'day', calAnchor: d }),
            onDragOver: e => { if (this._dragG) e.preventDefault(); }, onDrop: e => { e.preventDefault(); const g = this._dragG; this._dragG = null; if (!g) return; const delta = j - g.j; if (!delta) return;
              const movable = g.ids.map(id => S.byId[id]).filter(t => t && !t.ov.aStart);
              this.propose(dd => movable.forEach(t => { dd.overrides[t.id] = { ...(dd.overrides[t.id] || {}), pin: S.cal[Math.max(0, Math.min(S.cal.length - 1, t.sI + delta))], shed: t.shed }; }), 'wk:' + g.ids[0], (movable[0] ? movable[0].cust + ' ' + movable[0].rating + ' ' + movable[0].name : 'Activity') + ' moved ' + (delta > 0 ? delta + ' day(s) later' : (-delta) + ' day(s) earlier'));
              this.toast('Moved. Press Save to keep it.'); },
            chips: groups.slice(0, 7).map(g => { const t = g.t, dl = g.list.some(x => x.status === 'Delayed'), dr = canP && g.list.some(x => !x.ov.aStart);
              return { txt: E.shortCust(t.cust) + ' ' + t.rating + ' · ' + short(t) + (g.list.length > 1 ? ' ×' + g.list.length : ''), color: t.color, bg: dl ? '#FCE9E7' : g.list.every(x => x.done) ? '#EEF7F1' : '#FBFBFD',
                title: t.cust + ' ' + t.rating + ' · ' + t.name + ' · ' + g.list.map(x => x.job).join(', '), drag: dr ? 'true' : 'false', cursor: dr ? 'grab' : 'pointer',
                onDragStart: e => { if (!dr) { e.preventDefault(); return; } this._dragG = { ids: g.list.map(x => x.id), j }; try { e.dataTransfer.setData('text/plain', t.id); } catch (x) {} },
                onClick: () => this.setUI({ calView: 'day', calAnchor: d }) }; }) }; }) })) });
      return out; }
    const mk = a.slice(0, 7), first = mk + '-01', fd = new Date(first + 'T00:00:00Z').getUTCDay(); let d = E.addDays(first, -((fd + 6) % 7)); const weeks = [];
    for (let w = 0; w < 6; w++) { const days = []; for (let k = 0; k < 7; k++) { const dd = d, j = S.T(dd), work = S.cal[j] === dd, inM = dd.slice(0, 7) === mk; const hol = (V.settings.holidays || []).find(h => h.date === dd);
        const agg = {}; if (work) tasks.forEach(t => { if (t.sI <= j && t.eI >= j) { const key = t.planId + '|' + t.key; (agg[key] = agg[key] || { t, n: 0 }).n++; } }); const list = Object.values(agg).sort((x, y) => x.t.shed.localeCompare(y.t.shed) || x.t.pri - y.t.pri);
        days.push({ num: String(new Date(dd + 'T00:00:00Z').getUTCDate()), fg: dd === S.today ? '#1B9447' : '#17162B', bg: dd === S.today ? '#EFEEF8' : work ? '#fff' : '#FBFBFD', op: inM ? 1 : .4, note: hol ? hol.name : !work ? 'Off' : list.length ? list.length + '' : '',
          chips: list.slice(0, 3).map(x => ({ txt: E.shortCust(x.t.cust) + ' ' + x.t.rating + ' · ' + short(x.t) + (x.n > 1 ? ' ×' + x.n : ''), color: x.t.color })), more: list.length > 3 ? '+ ' + (list.length - 3) + ' more' : '', onClick: () => this.setUI({ calView: 'day', calAnchor: dd }) }); d = E.addDays(d, 1); }
      weeks.push({ days }); if (d.slice(0, 7) !== mk) break; }
    Object.assign(out, { calLabel: E.mLabel(mk), calPrev: () => this.setUI({ calAnchor: E.prevMonth(mk) + '-01' }), calNext: () => this.setUI({ calAnchor: E.nextMonth(mk) + '-01' }), monWeeks: weeks });
    return out;
  }
  pg_dept(V, S) {
    const E = this.E, ui = this.state.ui, ti = S.todayI, ds = E.depts(V), isDeptRole = this.state.role === 'dept', ALL = !isDeptRole && ui.dept === 'all', dept = ALL ? 'all' : ds.includes(ui.dept) ? ui.dept : ds[0], qd = (ui.qDept || '').toLowerCase(), mine = S.tasks.filter(t => (ALL || t.dept === dept) && !t.paused && (!qd || (t.cust + ' ' + t.rating).toLowerCase().includes(qd)));
    const dow = new Date(S.today + 'T00:00:00Z').getUTCDay(); const w0 = S.T(E.addDays(S.today, -((dow + 6) % 7))), w1 = S.T(E.addDays(S.today, 7 - ((dow + 6) % 7)));
    const F = { today: t => (t.sI <= ti && t.eI >= ti) || t.status === 'Delayed', week: t => t.sI < w1 && t.eI >= w0, upcoming: t => !t.done && t.sI > ti, pending: t => !t.done, delayed: t => t.status === 'Delayed', done: t => t.done };
    const rank = t => ({ Delayed: 0, 'In progress': 1, Scheduled: 2, Paused: 3, Completed: 4 }[t.status] ?? 2);
    const rows = mine.filter(F[ui.dView] || F.today).sort((a, b) => ui.dView === 'done' ? b.s - a.s : ui.dView === 'upcoming' ? a.s - b.s : rank(a) - rank(b) || a.s - b.s).slice(0, 150);
    const nextT = mine.filter(t => !t.done && t.sI > ti).sort((a, b) => a.s - b.s)[0];
    const dNm = ALL ? 'any department' : E.deptName(dept, V); const emptyTxt = { today: 'Nothing planned for ' + dNm + ' today.', week: 'Nothing planned this week.', upcoming: 'Nothing planned after today yet.', pending: 'All work is done.', delayed: 'Nothing is delayed. Well done.', done: 'Nothing finished yet.' }[ui.dView] || 'Nothing here.';
    const U = E.util(S, V, this.curMonth()); let u = 0, av = 0; E.SHEDS.forEach(sh => (ALL ? ds : [dept]).forEach(dk => { const c = U.cell(sh.id, dk); u += c.used; av += c.avail; }));
    const nToday = k => S.tasks.filter(t => (k === 'all' || t.dept === k) && !t.paused && F.today(t) && (!qd || (t.cust + ' ' + t.rating).toLowerCase().includes(qd))).length;
    return { deptTabs: (isDeptRole ? [] : ['all']).concat(ds.filter(k => !isDeptRole || k === dept)).map(k => { const on = k === dept, n = isDeptRole ? 0 : nToday(k); return { label: (k === 'all' ? 'All departments' : E.deptName(k, V)) + (n ? ' · ' + n : ''), dot: on ? '#fff' : k === 'all' ? '#2E2878' : E.deptColor(k, V), onClick: () => this.setUI({ dept: k }), bg: on ? '#2E2878' : '#fff', fg: on ? '#fff' : '#3B3A52', bd: on ? '#2E2878' : '#DCDCE6' }; }),
      dViews: this.tabs([['today', 'Today', mine.filter(F.today).length], ['week', 'This week', mine.filter(F.week).length], ['upcoming', 'Coming up', mine.filter(F.upcoming).length], ['pending', 'To do', mine.filter(F.pending).length], ['delayed', 'Delayed', mine.filter(F.delayed).length], ['done', 'Done', mine.filter(F.done).length]], ui.dView, k => this.setUI({ dView: k })),
      dModes: this.tabs([['list', 'List'], ['calendar', 'Calendar']], ui.dMode || 'list', k => this.setUI({ dMode: k })), dList: (ui.dMode || 'list') === 'list', dCal: ui.dMode === 'calendar',
      dMonthLabel: E.mLabel(ui.dMonth || this.curMonth()), dPrev: () => this.setUI({ dMonth: this.boundMonth(E.prevMonth(ui.dMonth || this.curMonth())) }), dNextMonth: () => { const M = this.months(), cur = ui.dMonth || this.curMonth(); if (cur >= M[M.length - 1]) { this.toast('Last planned month. The Production Head can open more months.'); return; } this.setUI({ dMonth: this.boundMonth(E.nextMonth(cur)) }); },
      monWeeks: ui.dMode === 'calendar' ? this.monthGrid(V, S, ui.dMonth || this.curMonth(), t => (ALL || t.dept === dept) && (!qd || (t.cust + ' ' + t.rating).toLowerCase().includes(qd))) : [],
      deptUse: (ALL ? 'All departments' : E.deptName(dept, V)) + ' capacity used this month: ' + (av ? Math.round(u / av * 100) : 0) + '%', dRows: (() => { const rr = ALL ? rows.map((t, i) => [t, i]).sort((a, b) => (ds.indexOf(a[0].dept) - ds.indexOf(b[0].dept)) || a[1] - b[1]).map(x => x[0]) : rows; const cnt = {}; rr.forEach(t => { cnt[t.dept] = (cnt[t.dept] || 0) + 1; });
        return rr.map((t, i) => { const r = this.taskRow(t, S); r.hdr = ALL && (i === 0 || rr[i - 1].dept !== t.dept) ? E.deptName(t.dept, V) : ''; r.hdrN = r.hdr ? cnt[t.dept] + (cnt[t.dept] === 1 ? ' to do' : ' to do') : ''; r.hdrC = E.deptColor(t.dept, V); r.hdrTop = i === 0 ? '0' : '1px'; return r; }); })(), dEmpty: !rows.length, dEmptyTxt: emptyTxt,
      dNext: nextT && ui.dView !== 'done' && ui.dView !== 'delayed' ? 'Next: ' + nextT.cust + ' ' + nextT.rating + ' · ' + nextT.job + ' · planned ' + E.fmt(nextT.startDate) : '',
      dShowWeek: () => this.setUI({ dView: 'week' }), dShowWeekBtn: ui.dView === 'today', showDeptTabs: !isDeptRole };
  }
  pg_reports(V, S) {
    const E = this.E, mk = this.state.ui.repMonth || this.curMonth(), units = this.units(S);
    // Planned figures come from the committed monthly quantities (the Monthly Plan grid); made = finished transformers of that month's lots.
    const Ps = Object.values(S.P), mvaOf = m => Math.round(Ps.reduce((a, P) => a + this.cq(P, m) * E.mva(P.order.rating), 0) * 100) / 100;
    const MS = this.months(), mi = Math.max(0, MS.indexOf(mk)); const st = MS.slice(Math.max(0, mi - 3), mi + 3).map(m => { const us = units.filter(u => u.cm === m); return { m, planned: Ps.reduce((a, P) => a + this.cq(P, m), 0), mva: mvaOf(m), cap: this.capOf(V, m), done: us.filter(u => u.done).reduce((a, u) => a + u.unitsIn, 0) }; }); const mx = Math.max(1, ...st.map(s => s.planned));
    const cur = st.find(x => x.m === mk) || { planned: 0, done: 0, mva: 0, cap: this.capOf(V, mk) }, pl = cur.planned, dn = cur.done;
    const doneT = S.tasks.filter(t => t.done), ot = doneT.filter(t => !t.ov.pEnd || t.ov.aEnd <= t.ov.pEnd).length;
    return { sumLines: this.summary(V, S, mk), repPrev: () => this.setUI({ repMonth: this.boundMonth(E.prevMonth(mk)) }), repNext: () => this.setUI({ repMonth: this.boundMonth(E.nextMonth(mk)) }), printPage: () => window.print(),
      repKpis: [{ label: 'Planned in month', value: pl + ' nos · ' + cur.mva.toFixed(2) + ' MVA', fg: '#2E2878' }, { label: 'Capacity used', value: (cur.cap ? (Math.round(cur.mva / cur.cap * 10000) / 100) : 0) + '% of ' + cur.cap + ' MVA', fg: cur.mva > cur.cap ? '#8A5300' : '#17162B' }, { label: 'Completed', value: dn + (pl ? ' (' + Math.round(dn / pl * 100) + '%)' : ''), fg: '#1B9447' },
        { label: 'Not made yet (this month)', value: String(Math.max(0, pl - dn)), fg: '#2E2878' }, { label: 'Stages on time', value: doneT.length ? Math.round(ot / doneT.length * 100) + '%' : '—', fg: '#17162B' }, { label: 'Stages delayed now', value: String(S.tasks.filter(t => t.status === 'Delayed').length), fg: '#B42318' }],
      repLabel: E.mLabel(mk), repMonths: st.map(s => ({ label: E.mLabel(s.m, true), planned: s.planned + ' nos · ' + s.mva.toFixed(1) + ' MVA', done: s.done, pw: s.planned / mx * 100, cw: s.done / mx * 100 })), repSheds: this.shedUse(S, V, mk),
      repDepts: E.depts(V).map(k => { const ts = S.tasks.filter(t => t.dept === k), dn = ts.filter(t => t.done), ot = dn.filter(t => !t.ov.pEnd || t.ov.aEnd <= t.ov.pEnd).length, dl = ts.filter(t => t.status === 'Delayed').length, p = dn.length ? Math.round(ot / dn.length * 100) : null;
        return { name: E.deptName(k, V), color: E.deptColor(k, V), done: dn.length, ontime: p == null ? '—' : p + '%', otFg: p == null ? '#8E8DA3' : p >= 90 ? '#12693A' : '#B42318', delayed: dl, dlFg: dl ? '#B42318' : '#12693A', pending: ts.filter(t => !t.done).length }; }),
      repLate: Object.values(S.P).filter(P => P.status === 'Delayed' || P.late).map(P => ({ name: P.order.cust + ' · ' + P.order.rating, end: E.fmt(P.endDate), why: [P.tasks.filter(t => t.status === 'Delayed').length ? P.tasks.filter(t => t.status === 'Delayed').length + ' activities overdue' : '', P.late ? 'finishes after target ' + E.fmt(P.plan.target) : ''].filter(Boolean).join(' · ') })),
      repLateNone: !Object.values(S.P).some(P => P.status === 'Delayed' || P.late),
      histRows: this.state.data.history.slice(0, 80).map(h => ({ what: h.what, who: h.who, when: new Date(h.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })) };
  }
}
