/**
 * Backend Petty Cash — Google Apps Script
 * Menyimpan data aplikasi di spreadsheet ini (sheet APP_BON, APP_PERIODE, APP_CONFIG)
 * dan foto struk di folder Google Drive "Petty Cash - Foto Struk".
 *
 * Pasang: Extensions > Apps Script, tempel file ini, isi PIN di bawah,
 * lalu Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 */
const PIN = 'GANTI-PIN-INI';            // samakan dengan PIN yang diisi di aplikasi
const FOLDER_NAME = 'Petty Cash - Foto Struk';
const BON_COLS = ['id', 'tanggal', 'kategori', 'keperluan', 'nilai', 'keterangan', 'tanpa_struk', 'foto'];

function doGet(e) {
  return handle_(e.parameter || {});
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return out_({ ok: false, error: 'bad_json' }); }
  return handle_(body);
}

function handle_(req) {
  if (String(req.pin || '') !== PIN) return out_({ ok: false, error: 'pin' });
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    switch (req.action) {
      case 'all': return out_({ ok: true, data: readAll_() });
      case 'putBons': putBons_(req.items || []); return out_({ ok: true });
      case 'delBons': delBons_(req.ids || []); return out_({ ok: true });
      case 'putPeriodes': setJson_('APP_PERIODE', req.list || []); return out_({ ok: true });
      case 'putConfig': setJson_('APP_CONFIG', req.config || {}); return out_({ ok: true });
      case 'uploadFoto': return out_({ ok: true, id: uploadFoto_(req) });
      case 'getFoto': return out_({ ok: true, data: getFoto_(req.id) });
      case 'delFoto': delFoto_(req.id); return out_({ ok: true });
      case 'import': importAll_(req); return out_({ ok: true });
      default: return out_({ ok: false, error: 'unknown_action' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e) {}
  }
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

/* ---------- bon: one readable row per bon ---------- */
function bonSheet_() { return sheet_('APP_BON', BON_COLS); }
function rowToBon_(r) {
  const d = r[1] instanceof Date ? Utilities.formatDate(r[1], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[1]);
  const b = { id: String(r[0]), d: d, k: String(r[2]), n: String(r[3]), v: Number(r[4]) || 0 };
  if (r[5]) b.ket = String(r[5]);
  if (r[6] === true || String(r[6]).toUpperCase() === 'TRUE' || r[6] === 'Ya') b.ns = true;
  if (r[7]) b.f = String(r[7]).split(',').filter(String);
  return b;
}
function bonToRow_(b) {
  return [b.id, b.d, b.k, b.n, Number(b.v) || 0, b.ket || '', b.ns ? 'Ya' : '', (b.f || []).join(',')];
}
function readBons_() {
  const sh = bonSheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, BON_COLS.length).getValues().filter(r => r[0]).map(rowToBon_);
}
function putBons_(items) {
  const sh = bonSheet_();
  sh.getRange('B:B').setNumberFormat('@'); // keep dates as yyyy-mm-dd text
  const n = sh.getLastRow() - 1;
  const ids = n > 0 ? sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0])) : [];
  const add = [];
  items.forEach(b => {
    const i = ids.indexOf(String(b.id));
    if (i >= 0) sh.getRange(i + 2, 1, 1, BON_COLS.length).setValues([bonToRow_(b)]);
    else add.push(bonToRow_(b));
  });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, BON_COLS.length).setValues(add);
}
function delBons_(delIds) {
  const sh = bonSheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  const ids = sh.getRange(2, 1, n, 1).getValues().map(r => String(r[0]));
  for (let i = ids.length - 1; i >= 0; i--) if (delIds.indexOf(ids[i]) >= 0) sh.deleteRow(i + 2);
}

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
  return { bon: readBons_(), periode: getJson_('APP_PERIODE', []), config: getJson_('APP_CONFIG', {}) };
}

function importAll_(req) {
  if (req.bon) {
    const sh = bonSheet_();
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, BON_COLS.length).clearContent();
    sh.getRange('B:B').setNumberFormat('@');
    const rows = req.bon.map(bonToRow_);
    if (rows.length) sh.getRange(2, 1, rows.length, BON_COLS.length).setValues(rows);
  }
  if (req.periode) setJson_('APP_PERIODE', req.periode);
  if (req.config) setJson_('APP_CONFIG', req.config);
}

/* ---------- photos in Drive ---------- */
function folder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}
function uploadFoto_(req) {
  const bytes = Utilities.base64Decode(req.data);
  const blob = Utilities.newBlob(bytes, req.type || 'image/jpeg', req.name || ('struk-' + Date.now() + '.jpg'));
  const file = folder_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); // so the app can show the thumbnail
  return file.getId();
}
function getFoto_(id) {
  const blob = DriveApp.getFileById(id).getBlob();
  return { type: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}
function delFoto_(id) {
  try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {}
}
