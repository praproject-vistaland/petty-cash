/**
 * Backend Petty Cash — Google Apps Script
 * Bon disimpan langsung di sheet FORM UTAMA (dua arah: input di sheet muncul di aplikasi, dan sebaliknya).
 * Data periode & pengaturan di sheet APP_PERIODE dan APP_CONFIG,
 * dan foto struk di folder Google Drive "Petty Cash - Foto Struk".
 *
 * Akun: satu admin (nama & PIN di bawah) dan akun PIC yang dikelola admin dari aplikasi (sheet APP_AKUN).
 *
 * Pasang: Extensions > Apps Script, tempel file ini, isi ADMIN_NAME & ADMIN_PIN di bawah,
 * lalu Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 */
const ADMIN_NAME = 'Sovie';             // nama login admin
const ADMIN_PIN = 'GANTI-PIN-INI';      // PIN admin, jangan dibagikan
const FOLDER_NAME = 'Petty Cash - Foto Struk';
const FORM_SHEET = 'FORM UTAMA';     // sheet bon (dibaca & ditulis aplikasi)

/**
 * Jalankan SEKALI dari editor (pilih "izinkanAkses" lalu klik Run) untuk memberi izin
 * Spreadsheet, Drive, dan koneksi ke Telegram. Setelah itu buat New version di Manage deployments.
 */
function izinkanAkses() {
  SpreadsheetApp.getActiveSpreadsheet().getName();
  DriveApp.getRootFolder().getName();
  UrlFetchApp.fetch('https://api.telegram.org', { muteHttpExceptions: true });
  Logger.log('Izin lengkap. Lanjutkan: Deploy > Manage deployments > Edit > New version > Deploy.');
}

function doGet(e) {
  return handle_(e.parameter || {});
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { logErr_({ action: 'doPost' }, err); return out_({ ok: false, error: 'bad_json' }); }
  return handle_(body);
}

/* ---------- accounts ---------- */
const AKUN_COLS = ['Nama', 'PIN', 'Peran', 'Aktif', 'Telegram Chat ID'];
function readUsers_() {
  const sh = sheet_('APP_AKUN', AKUN_COLS), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 5).getDisplayValues().filter(r => r[0]).map(r => ({
    name: String(r[0]).trim(), pin: String(r[1]).trim(), role: String(r[2]).trim().toLowerCase() === 'admin' ? 'admin' : 'pic',
    active: String(r[3]).trim().toLowerCase() !== 'tidak' && String(r[3]).toUpperCase() !== 'FALSE', tg: String(r[4] || '').trim() }));
}
function writeUsers_(list) {
  const sh = sheet_('APP_AKUN', AKUN_COLS);
  sh.getRange(1, 1, 1, 5).setValues([AKUN_COLS]).setFontWeight('bold');
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 5).clearContent();
  sh.getRange('B:B').setNumberFormat('@'); sh.getRange('E:E').setNumberFormat('@');
  const rows = list.filter(u => u.name && u.pin).map(u => [u.name.trim(), String(u.pin).trim(), u.role === 'admin' ? 'admin' : 'pic', u.active === false ? 'Tidak' : 'Ya', String(u.tg || '').trim()]);
  if (rows.length) sh.getRange(2, 1, rows.length, 5).setValues(rows);
}
/** Who is calling: {name, role} or null. */
function auth_(req) {
  const name = String(req.user || '').trim(), pin = String(req.pin || '').trim();
  if (!name || !pin) return null;
  if (name.toLowerCase() === ADMIN_NAME.toLowerCase() && pin === ADMIN_PIN) return { name: ADMIN_NAME, role: 'admin' };
  const u = readUsers_().find(x => x.active && x.name.toLowerCase() === name.toLowerCase() && x.pin === pin);
  return u ? { name: u.name, role: u.role } : null;
}
/** First date a PIC may write: the start of the running period (or the day after the last closed one). */
function openFrom_() {
  const per = (getJson_('APP_PERIODE', []) || []).slice().sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  const L = per[per.length - 1];
  if (!L) return '';
  if (!L.rows) return L.start;
  const d = new Date(L.end + 'T00:00:00'); d.setDate(d.getDate() + 1);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}
function deny_() { throw new Error('Tidak diizinkan: hanya admin yang bisa mengubah ini'); }
/** A PIC may only touch their own bon in the running period. */
function checkPic_(me, items, ids) {
  const from = openFrom_(), cur = {};
  readBons_().forEach(b => cur[b.id] = b);
  (items || []).forEach(b => {
    const old = cur[b.id];
    if (old && old.by !== me.name) deny_();
    if (b.d < from || (old && old.d < from)) deny_();
    b.by = me.name;
  });
  (ids || []).forEach(id => { const old = cur[id]; if (old && (old.by !== me.name || old.d < from)) deny_(); });
}

function handle_(req) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const me = auth_(req);
    if (!me) return out_({ ok: false, error: 'pin' });
    const admin = me.role === 'admin';
    const adminOnly = ['putPeriodes', 'syncForm', 'putConfig', 'import', 'getUsers', 'putUsers', 'tgSetToken', 'tgInfo', 'tgChats', 'tgTest', 'notifyReimb'];
    if (!admin && adminOnly.indexOf(req.action) >= 0) deny_();
    switch (req.action) {
      case 'all': { const d = readAll_(); d.me = me; d.openFrom = openFrom_(); if (admin) d.users = readUsers_(); return out_({ ok: true, data: d }); }
      case 'putBons':
        if (!admin) checkPic_(me, req.items);
        else (req.items || []).forEach(b => { if (!b.by) b.by = me.name; });
        putBons_(req.items || []); return out_({ ok: true });
      case 'delBons': if (!admin) checkPic_(me, null, req.ids); delBons_(req.ids || []); return out_({ ok: true });
      case 'putPeriodes': setJson_('APP_PERIODE', req.list || []); syncFormUtama_(); return out_({ ok: true });
      case 'syncForm': return out_({ ok: true, rows: syncFormUtama_() });
      case 'putTrip': {
        const d = String(req.d || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Tanggal tidak valid');
        if (!admin && d < openFrom_()) deny_();
        const all = getJson_('APP_PERJALANAN', {}) || {};
        const t = req.trip || {}; const k = t.klaim || {}, kl = {};
        ['nama', 'rek', 'kep1', 'kep2', 'tujuan'].forEach(function (f) { if (k[f]) kl[f] = String(k[f]).slice(0, 200); });
        if (+k.total > 0) kl.total = Math.round(+k.total);
        all[d] = { ket: String(t.ket || '').slice(0, 1500), dok: (t.dok || []).slice(0, 12), klaim: kl, by: me.name, at: new Date().toISOString() };
        if (!all[d].ket && !all[d].dok.length && !Object.keys(kl).length) delete all[d];
        setJson_('APP_PERJALANAN', all); return out_({ ok: true });
      }
      case 'putConfig': setJson_('APP_CONFIG', req.config || {}); return out_({ ok: true });
      case 'getUsers': return out_({ ok: true, users: readUsers_() });
      case 'putUsers': writeUsers_((req.users || []).filter(u => String(u.name).toLowerCase() !== ADMIN_NAME.toLowerCase())); return out_({ ok: true });
      case 'uploadFoto': return out_({ ok: true, id: uploadFoto_(req) });
      case 'tgSetToken': return out_({ ok: true, bot: tgSetToken_(req.token) });
      case 'tgInfo': return out_({ ok: true, bot: tgBot_() });
      case 'tgChats': return out_({ ok: true, chats: tgChats_() });
      case 'tgTest': tgSend_(req.chat, 'Tes notifikasi Petty Cash berhasil. Anda akan menerima kabar di sini saat reimburse ditransfer.'); return out_({ ok: true });
      case 'notifyReimb': return out_({ ok: true, at: notifyReimb_(req.id, me) });
      case 'getFoto': return out_({ ok: true, data: getFoto_(req.id) });
      case 'delFoto': delFoto_(req.id); return out_({ ok: true });
      case 'import': importAll_(req); return out_({ ok: true });
      default: return out_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    logErr_(req, err);
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
}

/** Keep the last 200 errors in sheet APP_LOG (no PIN or file data is written). */
function logErr_(req, err) {
  try {
    const sh = sheet_('APP_LOG', ['Waktu', 'Pengguna', 'Aksi', 'Error', 'Detail']);
    const info = req && req.action === 'uploadFoto' ? 'kind=' + req.kind + ' type=' + req.type + ' size=' + String(req.data || '').length : '';
    sh.appendRow([new Date(), String(req && req.user || ''), String(req && req.action || ''), String(err && err.message || err), info + (err && err.stack ? ' | ' + String(err.stack).slice(0, 300) : '')]);
    if (sh.getLastRow() > 201) sh.deleteRows(2, sh.getLastRow() - 201);
  } catch (e) {}
}
function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (header) { sh.appendRow(header); sh.setFrozenRows(1); sh.getRange(1, 1, 1, header.length).setFontWeight('bold'); }
  }
  return sh;
}

/* ---------- bon: stored directly in FORM UTAMA ----------
 * The sheet is the single source of truth: rows typed by hand appear in the app, rows from the app appear here.
 * Columns found by header name: No. | Tanggal | Kategori | Keperluan | Nilai | Keterangan | Reimburse,
 * plus helper columns added once to the right: ID Aplikasi (hidden) | Tanpa Struk | Foto Struk | Diinput Oleh | Jam.
 * Other columns (e.g. Periode) and other sheets are never touched. */
function form_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FORM_SHEET);
  if (!sh) throw new Error('Sheet "' + FORM_SHEET + '" tidak ditemukan');
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const top = sh.getRange(1, 1, Math.min(15, sh.getMaxRows()), lastCol).getDisplayValues();
  let hr = -1; const col = {};
  for (let r = 0; r < top.length && hr < 0; r++) {
    const row = top[r].map(v => String(v).trim().toLowerCase());
    if (row.indexOf('keperluan') >= 0 && row.some(v => v.indexOf('tanggal') === 0)) {
      hr = r;
      row.forEach((v, c) => {
        if (v === 'id aplikasi') col.id = c; else if (v === 'tanpa struk') col.ns = c; else if (v === 'foto struk') col.foto = c; else if (v === 'diinput oleh') col.by = c; else if (v === 'jam') col.jam = c;
        else if (v.indexOf('no') === 0) col.no = c; else if (v.indexOf('tanggal') === 0) col.tgl = c;
        else if (v.indexOf('kategori') === 0) col.kat = c; else if (v.indexOf('keperluan') === 0) col.kep = c;
        else if (v.indexOf('nilai') === 0) col.nil = c; else if (v.indexOf('keterangan') === 0) col.ket = c;
        else if (v.indexOf('reimburse') === 0) col.rei = c;
      });
    }
  }
  if (hr < 0 || col.tgl == null || col.kep == null || col.nil == null) throw new Error('Header FORM UTAMA tidak dikenali');
  // add helper columns once, right of the last used header
  let next = Math.max.apply(null, top[hr].map((v, c) => String(v).trim() ? c : -1)) + 1;
  [['id', 'ID Aplikasi'], ['ns', 'Tanpa Struk'], ['foto', 'Foto Struk'], ['by', 'Diinput Oleh'], ['jam', 'Jam']].forEach(([k, label]) => {
    if (col[k] == null) {
      if (next >= sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
      sh.getRange(hr + 1, next + 1).setValue(label).setFontWeight('bold');
      if (k === 'id') sh.hideColumns(next + 1);
      col[k] = next++;
    }
  });
  const c0 = Math.min.apply(null, Object.keys(col).map(k => col[k]));
  const c1 = Math.max.apply(null, Object.keys(col).map(k => col[k]));
  return { sh, col, c0, width: c1 - c0 + 1, start: hr + 2 };
}
function toYmd_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const m = String(v).trim().match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
  const m2 = String(v).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m2 ? m2[0] : '';
}
function toNum_(v) {
  if (typeof v === 'number') return v;
  const s = String(v).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return Number(s) || 0;
}
/** Read every filled row; rows typed by hand get an ID written back so the app can edit them. */
function readBons_() {
  const F = form_(), n = F.sh.getLastRow() - F.start + 1;
  if (n < 1) return [];
  const rng = F.sh.getRange(F.start, F.c0 + 1, n, F.width), vals = rng.getValues();
  const g = (r, k) => r[F.col[k] - F.c0];
  const out = []; let wrote = false;
  vals.forEach(r => {
    const d = toYmd_(g(r, 'tgl')), name = String(g(r, 'kep') || '').trim();
    if (!d || !name) return;
    let id = String(g(r, 'id') || '').trim();
    if (!id) { id = 'g' + Utilities.getUuid().replace(/-/g, '').slice(0, 12); r[F.col.id - F.c0] = id; wrote = true; }
    const b = { id: id, d: d, k: String(g(r, 'kat') || 'Lain-lain').trim(), n: name, v: toNum_(g(r, 'nil')) };
    const ket = String(g(r, 'ket') || '').trim(); if (ket) b.ket = ket;
    const ns = String(g(r, 'ns') || '').trim().toLowerCase();
    if (ns === 'ya' || ns === 'true' || g(r, 'ns') === true || (!ns && /liar/i.test(name))) b.ns = true;
    const f = String(g(r, 'foto') || '').trim(); if (f) b.f = f.split(',').map(x => x.trim()).filter(String);
    const by = String(g(r, 'by') || '').trim(); if (by) b.by = by;
    const jv = g(r, 'jam'); const jam = jv instanceof Date ? Utilities.formatDate(jv, Session.getScriptTimeZone(), 'HH:mm') : String(jv || '').trim(); if (jam) b.jam = jam;
    out.push(b);
  });
  if (wrote) rng.setValues(vals);
  return out;
}
/** Rewrite the bon columns from a full list, sorted by date; the Reimburse tick follows the periods. */
function writeBons_(bons) {
  const F = form_(), sh = F.sh, col = F.col;
  const per = (getJson_('APP_PERIODE', []) || []).slice().sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : 0);
  // Reimburse tick: a period ticked "sudah direimburse" by admin; older periods without a tick count as reimbursed unless latest
  const reimb = per.map((p, i) => ({ s: p.start, e: p.end, r: p.picPaid ? !!p.picPaid.done : p.reimbursed != null ? !!p.reimbursed : i < per.length - 1 }));
  const isR = d => { for (let i = reimb.length - 1; i >= 0; i--) if (d >= reimb[i].s && d <= reimb[i].e) return reimb[i].r; return false; };
  bons = bons.slice().sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.jam || '99') < (b.jam || '99') ? -1 : (a.jam || '99') > (b.jam || '99') ? 1 : (a.id < b.id ? -1 : 1));
  const needed = bons.length, have = Math.max(0, sh.getMaxRows() - F.start + 1);
  if (needed > have) sh.insertRowsAfter(sh.getMaxRows(), needed - have + 20);
  const total = Math.max(needed, sh.getLastRow() - F.start + 1, 1);
  const rng = sh.getRange(F.start, F.c0 + 1, total, F.width), vals = rng.getValues();
  for (let i = 0; i < total; i++) {
    const b = bons[i], r = vals[i];
    const set = (k, v) => { if (col[k] != null) r[col[k] - F.c0] = v; };
    if (b) {
      const p = b.d.split('-');
      set('no', i + 1); set('tgl', new Date(+p[0], +p[1] - 1, +p[2])); set('kat', b.k); set('kep', b.n);
      set('nil', Number(b.v) || 0); set('ket', b.ket || ''); set('rei', isR(b.d));
      set('id', b.id); set('ns', b.ns ? 'Ya' : ''); set('foto', (b.f || []).join(',')); set('by', b.by || ''); set('jam', b.jam ? "'" + b.jam : '');
    } else {
      ['no', 'tgl', 'kat', 'kep', 'nil', 'ket', 'id', 'ns', 'foto', 'by', 'jam'].forEach(k => set(k, '')); set('rei', false);
    }
  }
  rng.setValues(vals);
  if (col.rei != null) { const cb = sh.getRange(F.start, col.rei + 1, total, 1); if (!cb.getDataValidation()) cb.insertCheckboxes(); }
  sh.getRange(F.start, col.tgl + 1, Math.max(needed, 1), 1).setNumberFormat('d/m/yyyy');
  return needed;
}
function putBons_(items) {
  const bons = readBons_(), byId = {};
  bons.forEach((b, i) => byId[b.id] = i);
  items.forEach(b => { const i = byId[b.id]; if (i != null) { if (!b.by && bons[i].by) b.by = bons[i].by; bons[i] = b; } else bons.push(b); });
  writeBons_(bons);
  items.forEach(nameFotos_);
}
function delBons_(ids) {
  writeBons_(readBons_().filter(b => ids.indexOf(b.id) < 0));
}
function syncFormUtama_() { return writeBons_(readBons_()); }

/* ---------- periods & config: JSON in cell A1 ---------- */
function getJson_(name, def) {
  const sh = sheet_(name);
  const parts = sh.getRange(1, 1, Math.max(1, sh.getLastRow()), 1).getValues().map(r => r[0]).join('');
  if (!parts) return def;
  try { return JSON.parse(parts); } catch (e) { return def; }
}
function setJson_(name, val) {
  const sh = sheet_(name);
  const s = JSON.stringify(val);
  const chunks = [];
  for (let i = 0; i < s.length; i += 45000) chunks.push([s.slice(i, i + 45000)]); // cell limit 50k chars
  sh.clear();
  sh.getRange(1, 1, chunks.length, 1).setValues(chunks);
}

function readAll_() {
  return { bon: readBons_(), periode: getJson_('APP_PERIODE', []), config: getJson_('APP_CONFIG', {}), trip: getJson_('APP_PERJALANAN', {}) };
}

function importAll_(req) {
  if (req.periode) setJson_('APP_PERIODE', req.periode);
  if (req.config) setJson_('APP_CONFIG', req.config);
  if (req.bon) {
    // keep rows already in FORM UTAMA; archive rows that match one (same date, name, value) take its place
    const cur = readBons_(), key = b => b.d + '|' + String(b.n).trim().toLowerCase() + '|' + Number(b.v);
    const pool = {}; req.bon.forEach(b => { (pool[key(b)] = pool[key(b)] || []).push(b); });
    const merged = cur.map(b => { const m = (pool[key(b)] || []).shift(); return m ? Object.assign({}, m, { k: b.k, ket: b.ket || m.ket }) : b; });
    Object.keys(pool).forEach(k => pool[k].forEach(b => merged.push(b)));
    writeBons_(merged);
  }
}

/* ---------- photos in Drive ---------- */
function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function monthFolder_(ymd) {
  const ym = String(ymd || '').slice(0, 7) || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  const root = folder_(), it = root.getFoldersByName(ym);
  return it.hasNext() ? it.next() : root.createFolder(ym);
}
function rupiah_(v) { return 'Rp ' + String(Math.round(Number(v) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
/** Name each photo after its bon: "2026-12-03 Tol Limo Utama 1 - Rp 42.000 (2).jpg", in a month subfolder. */
function nameFotos_(b) {
  const ids = b.f || [];
  ids.forEach((id, i) => {
    try {
      const file = DriveApp.getFileById(id);
      const clean = String(b.n || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      const name = b.d + ' ' + clean + ' - ' + rupiah_(b.v) + (ids.length > 1 ? ' (' + (i + 1) + ')' : '') + '.jpg';
      if (file.getName() !== name) file.setName(name);
      const target = monthFolder_(b.d);
      const parents = file.getParents();
      let inTarget = false; const others = [];
      while (parents.hasNext()) { const p = parents.next(); if (p.getId() === target.getId()) inTarget = true; else others.push(p); }
      if (!inTarget) file.moveTo(target);
    } catch (e) {}
  });
}
function uploadFoto_(req) {
  const bytes = Utilities.base64Decode(req.data);
  const blob = Utilities.newBlob(bytes, req.type || 'image/jpeg', req.name || ('struk-' + Date.now() + '.jpg'));
  let target;
  if (req.kind === 'bukti') { const root = folder_(), it = root.getFoldersByName('Bukti Reimburse'); target = it.hasNext() ? it.next() : root.createFolder('Bukti Reimburse'); }
  else target = monthFolder_(req.d);
  const file = target.createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } // so the app can show the thumbnail
  catch (e) { logErr_({ action: 'setSharing', user: '' }, e); }
  return file.getId();
}
function getFoto_(id) {
  const blob = DriveApp.getFileById(id).getBlob();
  return { type: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
function delFoto_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
}

/* ---------- Telegram notifications ----------
 * Token is stored in Script Properties (never in the sheet or the app). Each PIC's chat id is in APP_AKUN column E. */
function tgToken_() { return PropertiesService.getScriptProperties().getProperty('TG_TOKEN') || ''; }
function tgApi_(method, payload, token) {
  const t = token || tgToken_();
  if (!t) throw new Error('Bot Telegram belum diatur');
  const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + t + '/' + method, { method: 'post', payload: payload || {}, muteHttpExceptions: true });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.ok) throw new Error('Telegram: ' + (j.description || r.getResponseCode()));
  return j.result;
}
function tgSetToken_(token) {
  token = String(token || '').trim();
  if (!token) { PropertiesService.getScriptProperties().deleteProperty('TG_TOKEN'); return null; }
  const me = tgApi_('getMe', {}, token);
  PropertiesService.getScriptProperties().setProperty('TG_TOKEN', token);
  return me.username;
}
function tgBot_() { if (!tgToken_()) return null; try { return tgApi_('getMe').username; } catch (e) { return null; } }
/** People who recently pressed Start / wrote to the bot, so the admin can link them to a PIC account. */
function tgChats_() {
  const ups = tgApi_('getUpdates', { limit: 100 }), seen = {}, out = [];
  ups.forEach(u => {
    const m = u.message || u.edited_message || u.my_chat_member; const c = m && m.chat;
    if (c && c.type === 'private' && !seen[c.id]) { seen[c.id] = 1; out.push({ id: String(c.id), name: [c.first_name, c.last_name].filter(String).join(' '), username: c.username || '' }); }
  });
  return out;
}
function tgSend_(chat, text, fileId) {
  if (!chat) throw new Error('Chat Telegram penerima belum dihubungkan');
  if (!fileId) return tgApi_('sendMessage', { chat_id: chat, text: text });
  const blob = DriveApp.getFileById(fileId).getBlob();
  const photo = /^image\//.test(blob.getContentType());
  const payload = { chat_id: chat, caption: text.slice(0, 1000) };
  payload[photo ? 'photo' : 'document'] = blob;
  return tgApi_(photo ? 'sendPhoto' : 'sendDocument', payload);
}
function fmtDate_(ymd) {
  const b = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], p = String(ymd).split('-');
  return +p[2] + ' ' + b[+p[1] - 1] + ' ' + p[0];
}
/** Send the PIC the transfer proof of a period, then record when it was sent. */
function notifyReimb_(id, me) {
  const per = getJson_('APP_PERIODE', []) || [], p = per.find(x => x.id === id);
  if (!p || !p.picPaid || !p.picPaid.done) throw new Error('Periode belum ditandai sudah direimburse');
  const pp = p.picPaid, u = readUsers_().find(x => x.name.toLowerCase() === String(pp.to || '').toLowerCase());
  if (!u) throw new Error('Akun PIC "' + pp.to + '" tidak ditemukan');
  if (!u.tg) throw new Error('Telegram ' + u.name + ' belum dihubungkan');
  const text = 'Reimburse Petty Cash sudah ditransfer\n\n' +
    'Periode: ' + fmtDate_(p.start) + ' - ' + fmtDate_(p.end) + '\n' +
    'Nominal: ' + rupiah_(pp.amount) + '\n' +
    'Tanggal transfer: ' + fmtDate_(pp.at) + '\n' +
    'Dari: ' + me.name + (pp.note ? '\nCatatan: ' + pp.note : '') + '\n\nBukti transfer terlampir.';
  tgSend_(u.tg, text, pp.file);
  pp.notifiedAt = new Date().toISOString();
  setJson_('APP_PERIODE', per);
  return pp.notifiedAt;
}
