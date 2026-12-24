// Fills the Marsons Excel templates (window.MarsonsXLT) and returns .xlsx Blobs. No outside libraries.
(function () {
  const T = () => window.MarsonsXLT;
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const b64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const toBytes = v => typeof v === 'string' ? (v.startsWith('b64:') ? b64(v.slice(4)) : enc.encode(v)) : v;
  function zip(files) { // files: [[path, string|Uint8Array]] → Blob (stored, no compression)
    const parts = [], cen = []; let off = 0; const now = new Date(), dt = ((now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate()), tm = (now.getHours() << 11 | now.getMinutes() << 5 | (now.getSeconds() >> 1));
    files.forEach(([name, data]) => { const nb = enc.encode(name), db = toBytes(data), crc = crc32(db);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true); h.setUint32(14, crc, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, db);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true); c.setUint32(16, crc, true); c.setUint32(20, db.length, true); c.setUint32(24, db.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + db.length; });
    const csz = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const serial = iso => { if (!iso) return null; const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5); };
  // set a cell inside a row template: v = number | string | {f, v} | {date}
  function fill(rowXml, col, v) {
    const re = new RegExp('<c r="' + col + '(\\d+)" s="(\\d+)"/>');
    return rowXml.replace(re, (m, r, s) => {
      if (v == null || v === '') return m;
      const at = '<c r="' + col + r + '" s="' + s + '"';
      if (typeof v === 'number') return isFinite(v) ? at + '><v>' + (Math.round(v * 1e6) / 1e6) + '</v></c>' : m;
      if (v.date) { const n = serial(v.date); return n == null ? m : at + '><v>' + n + '</v></c>'; }
      if (v.f) return typeof v.v === 'number' ? at + '><f>' + esc(v.f) + '</f><v>' + v.v + '</v></c>' : at + ' t="str"><f>' + esc(v.f) + '</f><v>' + esc(v.v == null ? '' : v.v) + '</v></c>';
      return at + ' t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
    });
  }
  const shiftRef = (ref, from, d) => ref.replace(/(\$?[A-Z]{1,3}\$?)(\d+)/g, (m, c, n) => +n >= from ? c + (+n + d) : m);
  const shiftRows = (xml, from, d) => !d ? xml : xml.replace(/<row r="(\d+)"/g, (m, n) => +n >= from ? '<row r="' + (+n + d) + '"' : m).replace(/ r="([A-Z]{1,3})(\d+)"/g, (m, c, n) => +n >= from ? ' r="' + c + (+n + d) + '"' : m);

  // ---------- Monthly production plan (quarter)
  // rows: [{set:'A'|'B', unit, cust, utility, kva, kv, mat, phase, bis, qty, q:[m1,m2,m3], ready, readyStock, bal, remarks}]
  // opt: { months:['2026-12','2027-01','2027-02'], capMva, dateISO }
  function monthly(rows, opt) {
    const X = T().mon, MT = X.M_meta || { FIRST: 8, BASE: 35, TOT: 43, SIG: 49, DIM: 96 }, FIRST = MT.FIRST, BASE = MT.BASE;
    // Rajesh's layout: a C-13 block of 20 rows (unit pre-filled), then the E-17 block (17 rows), each grows if needed
    const rA = rows.filter(r => r.set !== 'B'), rB = rows.filter(r => r.set === 'B'), nA = Math.max(MT.ABLOCK || 0, rA.length), nB = Math.max(BASE - (MT.ABLOCK || 0), rB.length);
    const slots = MT.ABLOCK ? [...Array(nA)].map((_, i) => rA[i] || { empty: 'A' }).concat([...Array(nB)].map((_, i) => rB[i] || { empty: 'E' })) : rows.slice();
    rows = slots; const n = Math.max(BASE, rows.length), d = n - BASE, last = FIRST + n - 1, T0 = MT.TOT, TOT = T0 + d, SIG = MT.SIG + d;
    let body = '', totals = { L: 0, M: 0, N: 0, P: 0, T: 0 };
    for (let i = 0; i < n; i++) {
      const r = rows[i], R = FIRST + i, emp = !r || r.empty; let x = (emp ? (r && r.empty === 'A' ? X.M_rowA : X.M_rowE) : (r.set === 'B' ? X.M_rowB : X.M_rowA)).replace(/\{R\}/g, R);
      x = fill(x, 'B', i + 1);
      if (emp && MT.ABLOCK) { if (r && r.empty === 'A') x = fill(x, 'C', 'C-13'); x = fill(x, 'T', { f: 'IF(L' + R + '>0,(L' + R + '*F' + R + '),"")', v: '' }); }
      if (!emp) {
        const q = r.q.map(v => +v || 0), tk = q[0] > 0 ? q[0] * r.kva : '';
        [['C', r.unit], ['D', r.cust], ['E', r.utility || ' --'], ['F', r.kva], ['G', r.kv || ' --'], ['H', r.mat], ['I', r.phase], ['J', r.bis || ' -'], ['K', r.qty],
         ['L', q[0] || null], ['M', q[1] || null], ['N', q[2] || null], ['O', r.ready ? { date: r.ready } : null], ['P', r.readyStock || null], ['Q', r.bal], ['R', r.remarks || null],
         ['T', { f: 'IF(L' + R + '>0,(L' + R + '*F' + R + '),"")', v: tk === '' ? '' : tk }]].forEach(([c, v]) => { x = fill(x, c, v); });
        totals.L += q[0]; totals.M += q[1]; totals.N += q[2]; totals.P += +r.readyStock || 0; if (tk !== '') totals.T += tk;
      }
      body += x;
    }
    // header months + total row + date
    let head = X.M_head;
    const r7 = head.match(/<row r="7"[^>]*>.*?<\/row>/s)[0];
    let r7n = r7.replace(/<c r="L7" s="(\d+)"><v>\d+<\/v><\/c>/, (m, s) => '<c r="L7" s="' + s + '"><v>' + serial(opt.months[0] + '-01') + '</v></c>')
      .replace(/<c r="M7" s="(\d+)"><v>\d+<\/v><\/c>/, (m, s) => '<c r="M7" s="' + s + '"><v>' + serial(opt.months[1] + '-01') + '</v></c>')
      .replace(/<c r="N7" s="(\d+)"><v>\d+<\/v><\/c>/, (m, s) => '<c r="N7" s="' + s + '"><v>' + serial(opt.months[2] + '-01') + '</v></c>');
    head = head.replace(r7, r7n).replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="B1:T' + (MT.DIM + d) + '"/>');
    let tail = shiftRows(X.M_tail, T0, d);
    tail = tail.replace(/<c r="([LMNPT])(\d+)" s="(\d+)"><f>SUM\([A-Z]+8:[A-Z]+\d+\)<\/f><v>[^<]*<\/v><\/c>/g, (m, c, r, s) => '<c r="' + c + r + '" s="' + s + '"><f>SUM(' + c + '8:' + c + last + ')</f><v>' + (Math.round(totals[c] * 1e6) / 1e6) + '</v></c>');
    tail = tail.replace(new RegExp('<c r="O' + SIG + '" s="(\\d+)"><v>\\d+</v></c>'), (m, s) => '<c r="O' + SIG + '" s="' + s + '"><v>' + serial(opt.dateISO) + '</v></c>');
    let foot = X.M_foot.replace(/<mergeCell ref="([^"]+)"\/>/g, (m, ref) => '<mergeCell ref="' + shiftRef(ref, T0, d) + '"/>').replace(/<autoFilter ref="([^"]+)"/, (m, ref) => '<autoFilter ref="' + shiftRef(ref, T0, d) + '"');
    const sheet1 = head + body + tail + foot;
    const wb = X['xl/workbook.xml'].replace(/(<definedName [^>]*>)([^<]*)(<\/definedName>)/g, (m, a, ref, b) => a + shiftRef(ref, T0, d) + b);
    const cap = +opt.capMva || 0, used = Math.round(totals.T) / 1000, vac = Math.round((cap - used) * 1000) / 1000;
    const title = 'FORMAL VS ACTUAL CAPACITY ANALYSIS (' + new Date(opt.months[0] + '-01T00:00:00').toLocaleString('en-US', { month: 'long' }) + ',' + opt.months[0].slice(0, 4) + ')';
    const sumRow = (r, a, b) => { if (a && typeof a === 'object') { b = a.nos + ' nos · ' + a.mva.toFixed(2) + ' MVA · ' + a.cap + ' MVA · ' + a.pct + '%' + (a.vac < 0 ? ' · over capacity by ' + (-a.vac).toFixed(2) + ' MVA' : ' · vacant ' + a.vac.toFixed(2) + ' MVA'); a = a.label; } if (a == null) return '<row r="' + r + '" spans="1:4"/>';
      return '<row r="' + r + '" spans="1:4" ht="22" customHeight="1"><c r="B' + r + '" s="39" t="inlineStr"><is><t xml:space="preserve">' + esc(String(a)) + '</t></is></c><c r="C' + r + '" s="39" t="inlineStr"><is><t xml:space="preserve">' + esc(String(b || '')) + '</t></is></c></row>'; };
    const s2 = X['xl/worksheets/sheet2.xml'].replace(/<f>[\d.]+-C4<\/f><v>[^<]*<\/v>/, '<f>' + cap + '-C4</f><v>' + vac + '</v>')
      .replace(/<f>'PRODUCTION PLAN'!T\d+\/1000<\/f><v>[^<]*<\/v>/, "<f>'PRODUCTION PLAN'!T" + TOT + '/1000</f><v>' + used + '</v>')
      .replace(/(<c r="B2" s="\d+" t="str"><f>[^<]*<\/f><v>)[^<]*(<\/v>)/, (m, a, b) => a + esc(title) + b)
      .replace(/<row r="5" [^>]*>.*?<\/row>/s, '<row r="5" spans="1:4" s="26" customFormat="1" ht="34" customHeight="1"><c r="A5" s="33"/><c r="B5" s="39" t="inlineStr"><is><t xml:space="preserve">UTILISATION % (FORMAL CAPACITY ' + cap + ' MVA)</t></is></c><c r="C5" s="40"><f>ROUND(C4/(B4+C4)*100,2)</f><v>' + (cap ? Math.round(used / cap * 10000) / 100 : 0) + '</v></c><c r="D5" s="34"/></row>')
      .replace(/<row r="9" [^>]*>.*?<\/row>/s, () => sumRow(9, 'THREE-MONTH SUMMARY', 'NOS · MVA · FORMAL CAPACITY · % · VACANT'))
      .replace(/<row r="10" [^>]*>.*?<\/row>/s, () => sumRow(10, (opt.summary || [])[0]))
      .replace(/<row r="11" [^>]*>.*?<\/row>/s, () => sumRow(11, (opt.summary || [])[1]))
      .replace(/<row r="12" [^>]*>.*?<\/row>/s, () => sumRow(12, (opt.summary || [])[2]));
    let ch = X['xl/charts/chart1.xml'];
    ch = ch.replace(/(<c:f>'CAPACITY UTILIZATION'!\$B\$4:\$C\$4<\/c:f>.*?<c:pt idx="0"><c:v>)[^<]*(<\/c:v><\/c:pt><c:pt idx="1"><c:v>)[^<]*(<\/c:v>)/s, (m, a, b, c) => a + vac + b + used + c)
      .replace(/FORMAL VS ACTUAL CAPACITY ANALYSIS \([^)]*\)/g, esc(title));
    const files = [['[Content_Types].xml', X['[Content_Types].xml']], ['_rels/.rels', X['_rels/.rels']], ['docProps/core.xml', X['docProps/core.xml']], ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', X['xl/_rels/workbook.xml.rels']],
      ['xl/styles.xml', X['xl/styles.xml']], ['xl/sharedStrings.xml', X['xl/sharedStrings.xml']], ['xl/theme/theme1.xml', X['xl/theme/theme1.xml']],
      ['xl/worksheets/sheet1.xml', sheet1], ['xl/worksheets/sheet2.xml', s2], ['xl/worksheets/_rels/sheet1.xml.rels', X['xl/worksheets/_rels/sheet1.xml.rels']], ['xl/worksheets/_rels/sheet2.xml.rels', X['xl/worksheets/_rels/sheet2.xml.rels']],
      ['xl/drawings/drawing1.xml', X['xl/drawings/drawing1.xml']], ['xl/drawings/drawing2.xml', X['xl/drawings/drawing2.xml']], ['xl/drawings/_rels/drawing1.xml.rels', X['xl/drawings/_rels/drawing1.xml.rels']], ['xl/drawings/_rels/drawing2.xml.rels', X['xl/drawings/_rels/drawing2.xml.rels']],
      ['xl/charts/chart1.xml', ch], ['xl/media/image1.png', X['xl/media/image1.png']], ['xl/printerSettings/printerSettings1.bin', X['xl/printerSettings/printerSettings1.bin']], ['xl/printerSettings/printerSettings2.bin', X['xl/printerSettings/printerSettings2.bin']]];
    return zip(files);
  }

  // ---------- Daily production record (one sheet per day)
  // days: [{iso, rows:[{rating, cust, lot, v:{E..AA: number|null}}]}], unit: 'C-13'
  const DCOLS = ['E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA'];
  function daily(unit, days) {
    const Y = T().day, files = [], sheets = [], wbRels = [], ct = [];
    days.forEach((day, k) => {
      const n = k + 1; let body = '';
      day.rows.forEach((r, i) => { const R = 9 + i; let x = Y.D_row.replace(/\{R\}/g, R); x = fill(x, 'A', i + 1); x = fill(x, 'B', r.rating); x = fill(x, 'C', r.cust); x = fill(x, 'D', r.lot);
        DCOLS.forEach(c => { if (r.v[c] != null) x = fill(x, c, r.v[c]); }); body += x; });
      let head = Y.D_head.replace(/<c r="A7" s="(\d+)"><v>\d+<\/v><\/c>/, (m, s) => '<c r="A7" s="' + s + '"><v>' + serial(day.iso) + '</v></c>')
        .replace(/<c r="D4" s="(\d+)" t="s"><v>\d+<\/v><\/c>/, (m, s) => '<c r="D4" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + esc(unit + ' (DAILY PRODUCTION RECORD)') + '</t></is></c>')
        .replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:AA' + Math.max(9, 8 + day.rows.length) + '"/>');
      if (k !== days.length - 1) head = head.replace('<sheetView ', '<sheetView ').replace(/tabSelected="1" /, ''); else head = head.replace('<sheetView ', '<sheetView tabSelected="1" ');
      files.push(['xl/worksheets/sheet' + n + '.xml', head + body + Y.D_foot]);
      files.push(['xl/worksheets/_rels/sheet' + n + '.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing' + n + '.xml"/></Relationships>']);
      files.push(['xl/drawings/drawing' + n + '.xml', Y.D_drawing]); files.push(['xl/drawings/_rels/drawing' + n + '.xml.rels', Y.D_drawrels]);
      const [y, m, dd] = day.iso.split('-'); sheets.push('<sheet name="' + dd + '-' + m + '-' + y + '" sheetId="' + n + '" r:id="rWs' + n + '"/>');
      wbRels.push('<Relationship Id="rWs' + n + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + n + '.xml"/>');
      ct.push('<Override PartName="/xl/worksheets/sheet' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/drawings/drawing' + n + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>');
    });
    const wb = Y.D_workbook.replace('{SHEETS}', sheets.join('')).replace('{ACTIVE}', String(days.length - 1));
    const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + Y.D_wbrels_keep + wbRels.join('') + '</Relationships>';
    const ctx = Y.D_ct.replace('</Types>', ct.join('') + '</Types>');
    return zip([['[Content_Types].xml', ctx], ['_rels/.rels', Y['_rels/.rels']], ['docProps/core.xml', Y['docProps/core.xml']], ['xl/workbook.xml', wb], ['xl/_rels/workbook.xml.rels', rels],
      ['xl/styles.xml', Y['xl/styles.xml']], ['xl/sharedStrings.xml', Y['xl/sharedStrings.xml']], ['xl/theme/theme1.xml', Y['xl/theme/theme1.xml']], ['xl/media/image1.jpeg', Y['xl/media/image1.jpeg']], ...files]);
  }
  window.MarsonsXL = { monthly, daily, serial };
})();
