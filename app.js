'use strict';
/* ==========================================================================
   KadiPrep v1.0.0 — PWA เตรียมสอบนักวิชาการเงินและบัญชี กรมบังคับคดี
   Vanilla JS · IndexedDB · Gemini REST API · Offline-First
   ========================================================================== */

/* ---------- 1) ค่าคงที่ & การตั้งค่า ---------- */
const APP_VERSION = '1.0.0';
const DB_NAME = 'kadiprep-db';
const DB_VERSION = 1;
const STORES = ['docs', 'items', 'cards', 'exams', 'attempts', 'meta'];
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const THAI_KEYS = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ'];
const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'];
const MAX_SUMMARY_CHARS = 300000;
const EXAM_CONTEXT_CHARS = 60000;
const LEGACY_KEY = 'kadi_advanced_data';

const LS = {
  apiKey: 'kp_api_key', model: 'kp_model', syncUrl: 'kp_sync_url', autoSync: 'kp_auto_sync',
  popupOnOpen: 'kp_popup_open', remindEvery: 'kp_remind_every', notify: 'kp_notify',
  maxInterval: 'kp_max_interval', coverageDays: 'kp_coverage_days', sessionSize: 'kp_session_size',
  lastPopup: 'kp_last_popup', examRun: 'kp_exam_run'
};
const DEFAULTS = {
  apiKey: '', model: 'gemini-2.5-flash', syncUrl: 'content.json', autoSync: '1', popupOnOpen: '1',
  remindEvery: '60', notify: '0', maxInterval: '21', coverageDays: '2', sessionSize: '30'
};
function setting(k) { const v = localStorage.getItem(LS[k]); return v === null ? (DEFAULTS[k] ?? '') : v; }
function setSetting(k, v) { localStorage.setItem(LS[k], String(v)); }

const STANDARD_TOPICS = [
  { id: 'kadi', name: 'ความรู้เกี่ยวกับกรมบังคับคดี', hint: 'ภารกิจ อำนาจหน้าที่ และโครงสร้างของกรมบังคับคดี (สังกัดกระทรวงยุติธรรม) เช่น การบังคับคดีแพ่ง คดีล้มละลาย การฟื้นฟูกิจการของลูกหนี้ การวางทรัพย์ การไกล่เกลี่ยข้อพิพาท และงานการเงินที่เกี่ยวข้อง' },
  { id: 'acct', name: 'หลักการบัญชีและการเงินภาครัฐ', hint: 'หลักการบัญชีเบื้องต้น (สมการบัญชี เดบิต/เครดิต เกณฑ์คงค้าง) การบัญชีภาครัฐ งบประมาณ การเบิกจ่ายเงิน การรับ-จ่ายเงิน การเก็บรักษาเงิน การนำเงินส่งคลัง เงินยืมราชการ' },
  { id: 'gfmis', name: 'ระบบ GFMIS / New GFMIS Thai', hint: 'หลักการทำงาน การเบิกจ่ายตรงเข้าบัญชีเจ้าหนี้และผ่านส่วนราชการ การบันทึกรายการ การรับและนำส่งเงิน' },
  { id: 'ocsc', name: 'พ.ร.บ.ระเบียบข้าราชการพลเรือน พ.ศ. 2551 และที่แก้ไขเพิ่มเติม', hint: 'องค์กรบริหารงานบุคคล วินัยและการดำเนินการทางวินัย การอุทธรณ์ การร้องทุกข์' },
  { id: 'budget', name: 'พ.ร.บ.วิธีการงบประมาณ พ.ศ. 2561', hint: 'นิยาม ปีงบประมาณ การจัดทำงบประมาณ การบริหารงบประมาณ การโอนเปลี่ยนแปลง การกันเงินไว้เบิกเหลื่อมปี' },
  { id: 'fiscal', name: 'พ.ร.บ.วินัยการเงินการคลังของรัฐ พ.ศ. 2561', hint: 'คณะกรรมการนโยบายการเงินการคลังของรัฐ กรอบวินัย การก่อหนี้ เงินนอกงบประมาณ ทุนหมุนเวียน' },
  { id: 'proc', name: 'พ.ร.บ.การจัดซื้อจัดจ้างและการบริหารพัสดุภาครัฐ พ.ศ. 2560 และระเบียบกระทรวงการคลังที่เกี่ยวข้อง', hint: 'วิธีจัดซื้อจัดจ้าง คณะกรรมการ การตรวจรับพัสดุ การบริหารสัญญา การบริหารพัสดุ' },
  { id: 'general', name: 'ยุทธศาสตร์ชาติ 20 ปี และความรู้ทั่วไป', hint: 'ยุทธศาสตร์ชาติ (พ.ศ. 2561–2580) 6 ด้าน สถานการณ์เศรษฐกิจ สังคม และการบริหารราชการ' }
];

const SYSTEM_PROMPT = `คุณคือติวเตอร์ผู้เชี่ยวชาญด้านกฎหมายการคลังภาครัฐ การบัญชีภาครัฐ ระบบ New GFMIS Thai และแนวข้อสอบตำแหน่ง "นักวิชาการเงินและบัญชี" ของกรมบังคับคดี กระทรวงยุติธรรม
หลักการตอบ:
- ใช้ภาษาไทยที่เข้าใจง่ายและถูกต้องตามระเบียบราชการไทย
- เมื่อมีต้นฉบับแนบมา ให้ยึดต้นฉบับเป็นหลักฐานหลักเสมอ ห้ามขัดแย้งกับต้นฉบับ
- ห้ามแต่งตัวเลข วงเงิน ระยะเวลา หรือเลขข้อ/มาตราขึ้นเอง หากไม่มั่นใจให้เขียนว่า "(ควรตรวจสอบกับต้นฉบับ)"
- ระวังการสับสนระหว่างระเบียบฉบับเก่ากับฉบับปัจจุบัน`;

const State = {
  deferredInstall: null, swReg: null, confirmResolve: null, busy: new Set(),
  review: null, cardUI: {}, examTimer: null, remindTimer: null, examCache: null,
  resultFilter: 'all', currentResultId: null, libCache: null
};

/* ---------- 2) Utilities ---------- */
class AppError extends Error { constructor(code, message) { super(message); this.code = code; } }
const $ = (sel, root = document) => root.querySelector(sel);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function uid(prefix) { return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`; }
const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
function toArabic(s) { return String(s ?? '').replace(/[๐-๙]/g, d => String(THAI_DIGITS.indexOf(d))); }
function groupBy(arr, key) { const o = {}; for (const x of arr) (o[x[key]] = o[x[key]] || []).push(x); return o; }
function fmtDate(ts) { return ts ? new Date(ts).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-'; }
function fmtBytes(n) { if (!n && n !== 0) return '-'; const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n.toFixed(1)} ${u[i]}`; }
function dateStamp() { const d = new Date(); const p = (x) => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; }
function relTime(ts) {
  if (!ts) return 'ยังไม่เคย';
  const d = ts - Date.now(), a = Math.abs(d);
  const unit = a < HOUR ? `${Math.max(1, Math.round(a / MIN))} นาที` : a < DAY ? `${Math.round(a / HOUR)} ชม.` : `${Math.round(a / DAY)} วัน`;
  return d >= 0 ? `อีก ${unit}` : `${unit}ที่แล้ว`;
}
function emptyState(title, body = '') { return `<div class="empty"><div class="big">🗂️</div><h3>${esc(title)}</h3><div>${body}</div></div>`; }
function navigate(hash) { if (location.hash === hash) router(); else location.hash = hash; }
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function highlight(text, q) {
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
}
function clampNum(v, min, max, def) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; }

/* Markdown → HTML แบบปลอดภัย (escape ก่อนเสมอ) */
function md(src) {
  const lines = String(src || '').replace(/\r\n?/g, '\n').split('\n');
  const out = []; let list = null; let table = [];
  const inline = (t) => esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  const isSep = (r) => /^\|?[\s:\-|]+\|?$/.test(r) && r.includes('-');
  const cells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter(r => !isSep(r)).map(cells);
    out.push('<div class="tbl-wrap"><table class="tbl">' + rows.map((r, i) => '<tr>' + r.map(c => i === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</table></div>');
    table = [];
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');
    let m;
    if (/^\s*\|.*\|\s*$/.test(line)) { closeList(); table.push(line.trim()); continue; }
    flushTable();
    if (!line.trim()) { closeList(); continue; }
    if ((m = line.match(/^\s*(#{1,6})\s+(.*)$/))) { closeList(); const lv = Math.min(m[1].length + 2, 6); out.push(`<h${lv}>${inline(m[2])}</h${lv}>`); continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) { if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { closeList(); out.push('<hr>'); continue; }
    if ((m = line.match(/^\s*>\s?(.*)$/))) { closeList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    closeList(); out.push(`<p>${inline(line)}</p>`);
  }
  closeList(); flushTable();
  return out.join('');
}

/* ---------- 3) IndexedDB ---------- */
const DB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' }).createIndex('docId', 'docId');
        if (!db.objectStoreNames.contains('cards')) { const s = db.createObjectStore('cards', { keyPath: 'id' }); s.createIndex('docId', 'docId'); s.createIndex('due', 'due'); }
        if (!db.objectStoreNames.contains('exams')) db.createObjectStore('exams', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('attempts')) db.createObjectStore('attempts', { keyPath: 'id' }).createIndex('examId', 'examId');
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => { this._db = req.result; this._db.onversionchange = () => { this._db.close(); this._db = null; }; resolve(this._db); };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('ฐานข้อมูลถูกใช้งานโดยแท็บอื่น กรุณาปิดแท็บอื่นของแอปนี้'));
    });
  }
};
function reqP(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
async function dbGet(store, key) { const db = await DB.open(); return reqP(db.transaction(store).objectStore(store).get(key)); }
async function dbAll(store) { const db = await DB.open(); return reqP(db.transaction(store).objectStore(store).getAll()); }
async function dbByIndex(store, index, value) { const db = await DB.open(); return reqP(db.transaction(store).objectStore(store).index(index).getAll(value)); }
async function dbPutMany(store, values) {
  const db = await DB.open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, 'readwrite'); const s = t.objectStore(store);
    for (const v of values) s.put(v);
    t.oncomplete = () => res(values.length); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
async function dbPut(store, value) { await dbPutMany(store, [value]); return value; }
async function dbDelete(store, key) {
  const db = await DB.open();
  return new Promise((res, rej) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).delete(key); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function dbClear(store) {
  const db = await DB.open();
  return new Promise((res, rej) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).clear(); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function metaGet(key, fallback) { const r = await dbGet('meta', key); return r ? r.value : fallback; }
async function metaSet(key, value) { return dbPut('meta', { key, value }); }

/* ---------- 4) UI helpers: toast / modal / confirm ---------- */
function toast(msg, type = 'info', ms = 3200) {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`; el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => { el.classList.add('hide'); setTimeout(() => el.remove(), 350); }, ms);
}
function openModal(html, { onClose = null, wide = false } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop" data-action="modal-backdrop"><div class="modal ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  root._onClose = onClose;
  document.body.classList.add('no-scroll');
}
function closeModal() {
  const root = $('#modal-root');
  const fn = root._onClose; root._onClose = null;
  root.innerHTML = ''; document.body.classList.remove('no-scroll');
  if (fn) fn();
}
function isModalOpen() { return $('#modal-root').innerHTML.trim() !== ''; }
function confirmDialog(message, { okText = 'ยืนยัน', danger = false } = {}) {
  return new Promise(resolve => {
    State.confirmResolve = resolve;
    openModal(`<h3>ยืนยันการทำรายการ</h3><p>${esc(message)}</p>
      <div class="row end mt"><button class="btn" data-action="confirm-no">ยกเลิก</button>
      <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="confirm-yes">${esc(okText)}</button></div>`,
      { onClose: () => { const r = State.confirmResolve; State.confirmResolve = null; if (r) r(false); } });
  });
}
async function withBusy(key, btn, busyLabel, fn) {
  if (State.busy.has(key)) return;
  State.busy.add(key);
  const old = btn ? btn.innerHTML : null;
  if (btn) { btn.disabled = true; btn.innerHTML = `<span class="spinner"></span> ${esc(busyLabel)}`; }
  try { return await fn(); }
  finally { State.busy.delete(key); if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = old; } }
}
function handleError(err) {
  console.error(err);
  toast(err && err.message ? err.message : String(err), 'error', 5500);
  if (err && err.code === 'NO_KEY') navigate('#/settings');
}

/* ---------- 5) Gemini API ---------- */
const Gemini = {
  async generate(prompt, { json = false, temperature = 0.4 } = {}) {
    const key = setting('apiKey').trim();
    if (!key) throw new AppError('NO_KEY', 'ยังไม่ได้ใส่ Gemini API Key — ไปที่แท็บ "ตั้งค่า" เพื่อใส่ก่อน');
    if (!navigator.onLine) throw new AppError('OFFLINE', 'ตอนนี้ออฟไลน์อยู่ ฟีเจอร์ AI ต้องใช้อินเทอร์เน็ต (เนื้อหาที่บันทึกไว้แล้วยังอ่านได้ตามปกติ)');
    const primary = setting('model').trim() || DEFAULTS.model;
    const models = [primary, ...MODELS.filter(m => m !== primary)];
    let lastErr = null;
    for (const model of models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try { return await this._call(model, key, prompt, json, temperature); }
        catch (err) {
          lastErr = err;
          if (['BAD_KEY', 'SAFETY', 'NETWORK'].includes(err.code)) throw err;
          if ((err.code === 'RATE' || err.code === 'OVERLOAD') && attempt === 0) { await sleep(2500); continue; }
          break;
        }
      }
    }
    throw lastErr || new AppError('API', 'เรียกใช้ AI ไม่สำเร็จ');
  },
  async _call(model, key, prompt, json, temperature) {
    const body = {
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature }
    };
    if (json) body.generationConfig.responseMimeType = 'application/json';
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 180000);
    let res;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body), signal: ctrl.signal
      });
    } catch (e) {
      throw new AppError('NETWORK', e.name === 'AbortError' ? 'AI ตอบช้าเกินไป (หมดเวลา) กรุณาลองใหม่' : 'เชื่อมต่อ AI ไม่ได้ ตรวจสอบอินเทอร์เน็ต');
    } finally { clearTimeout(timer); }
    let data = {};
    try { data = await res.json(); } catch (e) { data = {}; }
    if (!res.ok) {
      const msg = (data.error && data.error.message) || res.statusText;
      if (res.status === 400 && /api key|api_key/i.test(msg)) throw new AppError('BAD_KEY', 'API Key ไม่ถูกต้อง กรุณาคัดลอกใหม่จาก Google AI Studio');
      if (res.status === 403) throw new AppError('BAD_KEY', 'API Key นี้ไม่มีสิทธิ์ใช้งาน (403) ตรวจสอบการตั้งค่าคีย์ใน Google AI Studio');
      if (res.status === 404) throw new AppError('NOT_FOUND', `ไม่พบโมเดล ${model}`);
      if (res.status === 429) throw new AppError('RATE', 'ใช้ AI ถี่เกินโควตาฟรี (429) รอ 1–2 นาทีแล้วลองใหม่');
      if (res.status >= 500) throw new AppError('OVERLOAD', 'เซิร์ฟเวอร์ AI ไม่ว่างชั่วคราว กรุณาลองใหม่');
      throw new AppError('API', `AI แจ้งข้อผิดพลาด: ${msg}`);
    }
    const cand = data.candidates && data.candidates[0];
    if (!cand) {
      if (data.promptFeedback && data.promptFeedback.blockReason) throw new AppError('SAFETY', 'AI ปฏิเสธคำขอนี้ (ระบบความปลอดภัย) ลองปรับข้อความ');
      throw new AppError('API', 'AI ไม่ได้ส่งคำตอบกลับมา');
    }
    const text = ((cand.content && cand.content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join('');
    if (!text) throw new AppError('API', cand.finishReason === 'MAX_TOKENS' ? 'คำตอบยาวเกินขีดจำกัด ลองลดจำนวนข้อ' : `AI ไม่ได้ส่งข้อความกลับมา (${cand.finishReason || 'unknown'})`);
    return { text, model };
  }
};
function parseJSONLoose(text) {
  const t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try { return JSON.parse(t); } catch (e) { /* ลองตัดเฉพาะส่วน JSON */ }
  const starts = ['{', '['].map(c => t.indexOf(c)).filter(i => i >= 0);
  const first = starts.length ? Math.min(...starts) : -1;
  const last = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (first >= 0 && last > first) { try { return JSON.parse(t.slice(first, last + 1)); } catch (e) { /* fallthrough */ } }
  throw new AppError('PARSE', 'อ่านผลลัพธ์จาก AI ไม่ได้ (JSON ไม่สมบูรณ์) กรุณากดลองใหม่');
}

/* ---------- 6) Prompts ---------- */
const CARD_SCHEMA = `{"type":"mcq","question":"...","options":["...","...","...","..."],"answer":0,"explanation":"เหตุผลสั้น ๆ","reference":"ชื่อเอกสาร + ข้อ/มาตรา"},{"type":"recall","question":"...","answer":"คำตอบสั้น","reference":"..."}`;
function promptExplain(doc, it) {
  return `เอกสาร: ${doc.title}
ส่วนที่ต้องอธิบาย: ${it.label}
ต้นฉบับ (ห้ามดัดแปลง ใช้เป็นหลักฐานหลัก):
"""
${it.text}
"""

งานของคุณ:
1) เขียน "explanation" เป็น Markdown ภาษาไทยแบบภาษาพูดที่คนทั่วไปเข้าใจ โดยมีหัวข้อตามลำดับนี้
### สรุปใน 1 ประโยค
### แปลเป็นภาษาคน (อธิบายทีละประเด็นด้วย bullet)
### ศัพท์ยากที่ต้องรู้ (ถ้ามี)
### สถานการณ์จำลองในกรมบังคับคดี (ยกตัวอย่างงานการเงินและบัญชีของกรมบังคับคดีหรือสำนักงานบังคับคดีจังหวัด 1–2 เหตุการณ์ ให้สมจริงและสอดคล้องกับต้นฉบับ)
### จุดที่ข้อสอบชอบหลอก
2) สร้าง "cards" คำถามทบทวน 2–3 ข้อ อิงต้นฉบับเท่านั้น อย่างน้อย 1 ข้อเป็น "mcq" (4 ตัวเลือก, answer = index 0–3) และ 1 ข้อเป็น "recall" (ถามปลายเปิดสั้น ๆ พร้อมคำตอบ)

ตอบเป็น JSON object เท่านั้น:
{"explanation":"...markdown...","cards":[${CARD_SCHEMA}]}`;
}
function promptSummary(doc, full, truncated) {
  return `เอกสาร: ${doc.title}
เนื้อหาต้นฉบับทั้งบท${truncated ? ' (ตัดมาบางส่วนเพราะยาวมาก)' : ''}:
"""
${full}
"""

งาน: วิเคราะห์ในมุม "ผู้ออกข้อสอบ" ตำแหน่งนักวิชาการเงินและบัญชี กรมบังคับคดี แล้วเขียน "summary" เป็น Markdown ภาษาไทย ประกอบด้วยหัวข้อ
### 🔢 ตัวเลขที่ต้องจำ (ระยะเวลา วัน วงเงิน จำนวนคน) ทำเป็นตาราง | ประเด็น | ตัวเลข | ข้อ/มาตรา |
### 👤 ใครมีอำนาจ / ใครรับผิดชอบ
### ⚠️ ข้อยกเว้นและเงื่อนไขพิเศษ
### 📄 เอกสาร/หลักฐานสำคัญ
### 📖 คำนิยามที่ออกสอบบ่อย
### 🪤 กับดักข้อสอบที่พบบ่อย
### 🧠 เทคนิคช่วยจำ (คำย่อ กลอน/คำคล้องจอง การจับคู่ตัวเลข เรื่องเล่าสั้น ๆ) อย่างน้อย 3 เทคนิค
### ✅ Checklist ก่อนเข้าห้องสอบ (10 ข้อ)
หัวข้อใดไม่มีในต้นฉบับให้เขียนว่า "ไม่มีในส่วนนี้" ห้ามแต่งข้อมูลที่ไม่มีในต้นฉบับ
และสร้าง "cards" คำถามทบทวน 6–10 ข้อ เน้นจุดออกสอบ (ผสม mcq และ recall)

ตอบเป็น JSON object เท่านั้น:
{"summary":"...markdown...","cards":[${CARD_SCHEMA}]}`;
}
function promptExam({ n, context, topics, difficulty, avoid, hasDocs }) {
  const diffText = { mixed: 'ผสม: ง่าย 30% กลาง 50% ยาก 20%', easy: 'ง่าย', medium: 'ปานกลาง', hard: 'ยาก (เน้นวิเคราะห์สถานการณ์ ตัวเลข ข้อยกเว้น)' }[difficulty] || 'ผสม';
  return `สร้างข้อสอบปรนัย 4 ตัวเลือก จำนวน ${n} ข้อ สำหรับสอบตำแหน่ง "นักวิชาการเงินและบัญชี (ลูกจ้างชั่วคราว) กรมบังคับคดี" แนวโน้มปี 2569
ระดับความยาก: ${diffText}
${hasDocs ? `ส่วนที่ 1 — ออกจาก "เนื้อหาที่ผู้เรียนอัปโหลด" ประมาณ ${topics.length ? '60%' : '100%'} ของจำนวนข้อ ยึดต้นฉบับด้านล่างเป็นหลักฐานหลัก และอ้างอิงเลขข้อ/มาตราตามที่ปรากฏในต้นฉบับ:
"""
${context}
"""` : ''}
${topics.length ? `ส่วนที่ 2 — ออกจากแนวข้อสอบมาตรฐาน${hasDocs ? ' ประมาณ 40%' : ''} กระจายหัวข้อ:
${topics.map(t => `- ${t.name}: ${t.hint}`).join('\n')}` : ''}

กติกาการออกข้อสอบ:
- รูปแบบเหมือนข้อสอบราชการจริง: ถามตัวเลข/ระยะเวลา/วงเงิน ผู้มีอำนาจ คำนิยาม ข้อยกเว้น และโจทย์สถานการณ์ในงานการเงินของกรมบังคับคดี
- ตัวเลือก 4 ข้อ ถูกเพียงข้อเดียว ตัวลวงต้องสมเหตุสมผล (เช่น ตัวเลขใกล้เคียง หรือหลักเกณฑ์ของระเบียบฉบับเก่า)
- ห้ามใส่ ก. ข. ค. ง. นำหน้าตัวเลือก
- "answer" = เลข index 0–3 ของตัวเลือกที่ถูก
- "why_correct" = อธิบายละเอียดว่าทำไมข้อนี้ถูก
- "why_wrong" = อาร์เรย์ 4 ช่องตรงกับตัวเลือกแต่ละข้อ อธิบายว่าทำไมตัวเลือกนั้นผิด (ช่องของคำตอบที่ถูกให้ใส่ "")
- "reference" = ชื่อกฎหมาย/ระเบียบ + มาตรา/ข้อ ให้ชัดเจน ถ้าไม่มั่นใจเลขข้อให้ต่อท้ายว่า "(ควรตรวจสอบเลขข้อกับต้นฉบับ)" ห้ามแต่งเลขมาตรา
- "topic" = ชื่อหมวดสั้น ๆ, "difficulty" = ง่าย/กลาง/ยาก, "tip" = เทคนิคช่วยจำ 1 บรรทัด
- ห้ามซ้ำกับคำถามเหล่านี้: ${avoid.length ? avoid.map(s => `"${s}"`).join(', ') : '-'}

ตอบเป็น JSON object เท่านั้น:
{"questions":[{"question":"...","options":["...","...","...","..."],"answer":0,"why_correct":"...","why_wrong":["","...","...","..."],"reference":"...","topic":"...","difficulty":"กลาง","tip":"..."}]}`;
}
function promptDeepen(q) {
  return `ข้อสอบ: ${q.question}
ตัวเลือก:
${q.options.map((o, i) => `${i}) ${o}`).join('\n')}
คำตอบที่ถูก: index ${q.answer} (${q.options[q.answer]})
${q.whyCorrect ? `คำอธิบายเดิม: ${q.whyCorrect}` : ''}
จงเขียนเฉลยละเอียดสำหรับผู้สอบตำแหน่งนักวิชาการเงินและบัญชี กรมบังคับคดี
หากเห็นว่าเฉลยเดิมไม่ถูกต้อง ให้ขึ้นต้น why_correct ด้วย "⚠️ ข้อสังเกต:" พร้อมเหตุผล
ตอบเป็น JSON object เท่านั้น:
{"why_correct":"...","why_wrong":["เหตุผลที่ตัวเลือก 0 ผิด (ถ้าเป็นข้อถูกให้ใส่ \\"\\")","...","...","..."],"reference":"ชื่อกฎหมาย/ระเบียบ + มาตรา/ข้อ","tip":"เทคนิคช่วยจำ 1 บรรทัด"}`;
}

/* ---------- 7) Content: split / normalize / import ---------- */
function splitLegalText(text, mode = 'auto') {
  const src = String(text).replace(/\r\n?/g, '\n');
  if (mode === 'none') return src.trim() ? [{ label: 'ทั้งฉบับ', text: src.trim() }] : [];
  if (mode === 'auto' || mode === 'clause') {
    const headRe = /^[ \t]*((?:ข้อ|มาตรา)[ \t]*[0-9๐-๙]+(?:[ \t]*(?:\/[ \t]*[0-9๐-๙]+|ทวิ|ตรี|จัตวา|เบญจ))?)(?=[ \t\n]|$)/gm;
    const marks = []; let m;
    while ((m = headRe.exec(src))) marks.push({ index: m.index, label: m[1].replace(/\s+/g, ' ').trim() });
    if (marks.length >= 2 || (mode === 'clause' && marks.length >= 1)) {
      const out = [];
      const pre = src.slice(0, marks[0].index).trim();
      if (pre) out.push({ label: 'ส่วนนำ/หัวเรื่อง', text: pre });
      marks.forEach((mk, i) => {
        const end = i + 1 < marks.length ? marks[i + 1].index : src.length;
        const chunk = src.slice(mk.index, end).trim();
        if (chunk) out.push({ label: mk.label, text: chunk });
      });
      return out;
    }
  }
  return src.split(/\n[ \t]*\n+/).map(p => p.trim()).filter(Boolean).map((p, i) => ({ label: `ย่อหน้า ${i + 1}`, text: p }));
}
function answerIndex(ans, n) {
  if (typeof ans === 'number' && Number.isInteger(ans) && ans >= 0 && ans < n) return ans;
  const s = String(ans ?? '').trim();
  if (/^\d+$/.test(s)) { const v = Number(s); return v >= 0 && v < n ? v : -1; }
  const map = { 'ก': 0, 'ข': 1, 'ค': 2, 'ง': 3, 'A': 0, 'B': 1, 'C': 2, 'D': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3 };
  const k = s.replace(/[.)\s]/g, '').charAt(0);
  return (k in map && map[k] < n) ? map[k] : -1;
}
function normalizeCard(c) {
  if (!c || typeof c !== 'object') return null;
  const question = String(c.question || '').trim();
  if (!question) return null;
  const isMcq = c.type === 'mcq' && Array.isArray(c.options) && c.options.length >= 2;
  let answer;
  if (isMcq) { answer = answerIndex(c.answer, c.options.length); if (answer < 0) return null; }
  else { answer = String(c.answer ?? '').trim(); if (!answer) return null; }
  const now = Date.now();
  return {
    id: c.id || uid('c'), docId: c.docId || 'misc', itemId: c.itemId || null, type: isMcq ? 'mcq' : 'recall',
    question, options: isMcq ? c.options.slice(0, 6).map(String) : [], answer,
    explanation: String(c.explanation || ''), reference: String(c.reference || ''), source: c.source || 'content',
    createdAt: c.createdAt || now, due: Number.isFinite(c.due) ? c.due : now, interval: c.interval || 0, ease: c.ease || 2.5,
    reps: c.reps || 0, lapses: c.lapses || 0, streak: c.streak || 0, flagged: !!c.flagged,
    lastReviewed: c.lastReviewed || null, history: Array.isArray(c.history) ? c.history.slice(-30) : []
  };
}
function maybeShuffle(q) {
  if (q.options.some(o => /ข้อ|ทุก|ทั้ง|ถูกต้องทั้ง|ไม่มีข้อใด/.test(o))) return q;
  const idx = [0, 1, 2, 3];
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return { ...q, options: idx.map(i => q.options[i]), whyWrong: idx.map(i => q.whyWrong[i] || ''), answer: idx.indexOf(q.answer) };
}
function normalizeExamQuestion(raw, { shuffle = false } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const question = String(raw.question || raw.q || '').trim();
  const options = Array.isArray(raw.options) ? raw.options.map(o => String(o).replace(/^\s*[กขคงA-Da-d1-4][.)]\s+/, '').trim()) : [];
  if (!question || options.length !== 4 || options.some(o => !o)) return null;
  const answer = answerIndex(raw.answer, 4);
  if (answer < 0) return null;
  const ww = raw.why_wrong || raw.whyWrong;
  const whyWrong = (Array.isArray(ww) ? ww.map(x => String(x ?? '')) : []).concat(['', '', '', '']).slice(0, 4);
  const ex = raw.explanation;
  const q = {
    id: raw.id || null, question, options, answer, whyWrong,
    whyCorrect: String(raw.why_correct || raw.whyCorrect || (typeof ex === 'string' ? ex : (ex && ex.why_correct)) || ''),
    reference: String(raw.reference || (ex && typeof ex === 'object' && ex.reference) || ''),
    topic: String(raw.topic || ''), difficulty: String(raw.difficulty || ''), tip: String(raw.tip || '')
  };
  return shuffle ? maybeShuffle(q) : q;
}
function normalizeExam(ex, origin) {
  if (!ex || !ex.id || !Array.isArray(ex.questions)) return null;
  const questions = ex.questions.map(q => normalizeExamQuestion(q)).filter(Boolean).map((q, i) => ({ ...q, id: q.id || `q${i + 1}` }));
  if (!questions.length) return null;
  return {
    id: String(ex.id), title: String(ex.title || 'ชุดข้อสอบ'), createdAt: ex.createdAt || Date.now(), origin,
    durationMin: clampNum(ex.durationMin, 1, 600, Math.ceil(questions.length * 1.5)), questions
  };
}
async function importContentPackage(pkg, { source = 'file' } = {}) {
  const r = { addedDocs: 0, updatedDocs: 0, addedItems: 0, addedCards: 0, addedExams: 0 };
  const now = Date.now();
  for (const d of (Array.isArray(pkg.documents) ? pkg.documents : [])) {
    if (!d || !d.id || !d.title) continue;
    const existing = await dbGet('docs', d.id);
    await dbPut('docs', {
      id: String(d.id), title: String(d.title), category: d.category || (existing && existing.category) || '',
      source: d.source || '', note: d.note || '', rawText: (existing && existing.rawText) || d.rawText || '',
      origin: source, createdAt: (existing && existing.createdAt) || now, updatedAt: now,
      examSummary: (existing && existing.examSummary) || d.examSummary || '',
      summaryAt: (existing && existing.summaryAt) || (d.examSummary ? now : null),
      order: Number.isFinite(d.order) ? d.order : ((existing && existing.order) ?? 999)
    });
    existing ? r.updatedDocs++ : r.addedDocs++;
    const items = Array.isArray(d.items) ? d.items : [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || typeof it.text !== 'string') continue;
      const id = it.id || `${d.id}-i${i + 1}`;
      const old = await dbGet('items', id);
      const changed = old && old.text !== it.text;
      await dbPut('items', {
        id, docId: String(d.id), order: Number.isFinite(it.order) ? it.order : i, label: it.label || `ย่อหน้า ${i + 1}`, text: it.text,
        plain: changed ? (it.plain || '') : ((old && old.plain) || it.plain || ''),
        plainAt: changed ? null : ((old && old.plainAt) || (it.plain ? now : null)),
        read: !!(old && old.read), readAt: (old && old.readAt) || null
      });
      if (!old) r.addedItems++;
    }
    for (const c of (Array.isArray(d.cards) ? d.cards : [])) {
      const id = c.id || uid('c');
      if (await dbGet('cards', id)) continue;
      const card = normalizeCard({ ...c, id, docId: String(d.id), source: c.source || source });
      if (card) { await dbPut('cards', card); r.addedCards++; }
    }
  }
  for (const ex of (Array.isArray(pkg.exams) ? pkg.exams : [])) {
    if (!ex || !ex.id || await dbGet('exams', ex.id)) continue;
    const e = normalizeExam(ex, 'preset');
    if (e) { await dbPut('exams', e); r.addedExams++; }
  }
  if (pkg.version) await metaSet('contentVersion', String(pkg.version));
  return r;
}
function importSummaryText(r) {
  return `เอกสารใหม่ ${r.addedDocs} · อัปเดต ${r.updatedDocs} · ข้อ/มาตราใหม่ ${r.addedItems} · คำถามทบทวน ${r.addedCards} · ชุดข้อสอบ ${r.addedExams}`;
}
async function loadBundledContent() {
  try {
    const res = await fetch('content.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const r = await importContentPackage(await res.json(), { source: 'bundled' });
    await metaSet('lastSync', Date.now());
    if (r.addedDocs) toast('โหลดเนื้อหาเริ่มต้นเรียบร้อย', 'success');
  } catch (e) { console.warn('bundled content', e); }
}
async function syncContent({ silent = false } = {}) {
  const url = setting('syncUrl').trim() || 'content.json';
  if (!navigator.onLine) { if (!silent) toast('ตอนนี้ออฟไลน์ จะซิงก์ให้อัตโนมัติเมื่อกลับมาออนไลน์', 'warn'); return; }
  setNet('syncing');
  try {
    const res = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const pkg = await res.json();
    const current = await metaGet('contentVersion', null);
    if (silent && pkg.version && current === String(pkg.version)) { await metaSet('lastSync', Date.now()); return; }
    const r = await importContentPackage(pkg, { source: 'sync' });
    await metaSet('lastSync', Date.now());
    const changed = r.addedDocs || r.addedItems || r.addedCards || r.addedExams;
    if (!silent || changed) toast('ซิงก์สำเร็จ: ' + importSummaryText(r), 'success', 4500);
    if (changed) { refreshBadge(); router(); }
  } catch (e) {
    if (!silent) toast('ซิงก์ไม่สำเร็จ: ' + e.message + ' (ตรวจสอบลิงก์ content.json)', 'error', 5500);
  } finally { setNet(); }
}
async function migrateLegacy() {
  const raw = localStorage.getItem(LEGACY_KEY);
  if (!raw || await metaGet('legacyMigrated', false)) return;
  try {
    const old = JSON.parse(raw);
    const pkg = { documents: [], exams: [] };
    if (Array.isArray(old.sections) && old.sections.length) {
      pkg.documents.push({
        id: 'legacy-v1', title: 'เนื้อหาจากแอปเวอร์ชันก่อน', category: 'นำเข้าจากเวอร์ชันเดิม',
        items: old.sections.map((s, i) => ({
          id: `legacy-${s.id || i}`, label: s.title || `หัวข้อ ${i + 1}`, text: s.fullText || '',
          plain: [s.plainExplanation, s.examSummary ? `### จุดออกสอบ\n${s.examSummary}` : ''].filter(Boolean).join('\n\n')
        })).filter(x => x.text)
      });
    }
    if (Array.isArray(old.mockQuiz) && old.mockQuiz.length) {
      pkg.exams.push({ id: 'legacy-quiz', title: 'ชุดข้อสอบจากเวอร์ชันก่อน', questions: old.mockQuiz.map(q => ({ question: q.q, options: q.options, answer: q.answer, why_correct: q.explanation })) });
    }
    await importContentPackage(pkg, { source: 'legacy' });
    await metaSet('legacyMigrated', true);
    toast('ย้ายข้อมูลจากแอปเวอร์ชันก่อนเรียบร้อย', 'success');
  } catch (e) { console.warn('legacy migrate', e); await metaSet('legacyMigrated', true); }
}

/* ---------- 8) Spaced Repetition + Round-Robin ---------- */
function schedule(card, grade, now = Date.now()) {
  const maxI = Math.max(1, Number(setting('maxInterval')) || 21);
  const fuzz = (d) => d * (0.95 + Math.random() * 0.1);
  card.ease = card.ease || 2.5; card.interval = card.interval || 0; card.reps = card.reps || 0;
  card.lapses = card.lapses || 0; card.streak = card.streak || 0;
  if (grade === 'again') {
    card.lapses++; card.reps = 0; card.streak = 0; card.flagged = true;
    card.ease = Math.max(1.3, card.ease - 0.2); card.interval = 0; card.due = now + 10 * MIN;
  } else if (grade === 'hard') {
    card.streak = 0; card.ease = Math.max(1.3, card.ease - 0.15);
    card.interval = card.interval < 1 ? 0.5 : Math.min(maxI, card.interval * 1.2);
    card.due = now + fuzz(card.interval * DAY);
  } else if (grade === 'good') {
    card.reps++; card.streak++;
    card.interval = card.reps === 1 ? 1 : card.reps === 2 ? 3 : Math.min(maxI, Math.max(card.interval + 1, card.interval * card.ease));
    card.due = now + fuzz(card.interval * DAY);
    if (card.streak >= 2) card.flagged = false;
  } else if (grade === 'easy') {
    card.reps++; card.streak++; card.ease = Math.min(3.0, card.ease + 0.15);
    card.interval = card.reps === 1 ? 3 : Math.min(maxI, Math.max(card.interval + 2, card.interval * card.ease * 1.3));
    card.due = now + fuzz(card.interval * DAY); card.flagged = false;
  }
  card.lastReviewed = now;
  card.history = [...(card.history || []), { t: now, g: grade }].slice(-30);
  return card;
}
function previewNext(card, grade) {
  const clone = JSON.parse(JSON.stringify(card));
  const now = Date.now();
  schedule(clone, grade, now);
  return relTime(clone.due).replace('อีก ', '');
}
/* สร้างคิว: ถึงกำหนด (ธงแดงก่อน) + บังคับวนเรื่องที่ไม่ได้ทบทวนนาน แล้วสลับเรื่องแบบ Round-Robin */
async function buildReviewQueue({ practiceAll = false } = {}) {
  const cards = await dbAll('cards');
  const now = Date.now();
  const covMs = (Number(setting('coverageDays')) || 2) * DAY;
  const limit = Number(setting('sessionSize')) || 30;
  const groups = groupBy(cards, 'docId');
  const lanes = [];
  for (const docId of Object.keys(groups)) {
    const list = groups[docId];
    const lastSeen = list.reduce((m, c) => Math.max(m, c.lastReviewed || 0), 0);
    let picks = list.filter(c => c.due <= now).sort((a, b) => (Number(b.flagged) - Number(a.flagged)) || (a.due - b.due));
    if (!picks.length && (practiceAll || now - lastSeen > covMs)) {
      picks = [...list].sort((a, b) => (a.lastReviewed || 0) - (b.lastReviewed || 0)).slice(0, practiceAll ? list.length : 1);
    }
    if (picks.length) lanes.push({ lastSeen, picks: picks.map(c => c.id) });
  }
  lanes.sort((a, b) => a.lastSeen - b.lastSeen);
  const queue = [];
  let added = true;
  while (added && queue.length < limit) {
    added = false;
    for (const lane of lanes) {
      if (queue.length >= limit) break;
      const next = lane.picks.shift();
      if (next) { queue.push(next); added = true; }
    }
  }
  return queue;
}
async function ensureBaseCard(it, doc) {
  const id = `base-${it.id}`;
  const existing = await dbGet('cards', id);
  if (existing) {
    if (existing.answer !== it.text) { existing.answer = it.text; await dbPut('cards', existing); }
    return;
  }
  const card = normalizeCard({
    id, docId: doc.id, itemId: it.id, type: 'recall', source: 'base',
    question: `【${it.label}】 ใน "${doc.title}" มีสาระสำคัญว่าอย่างไร?\n(ลองนึกหรือพูดออกมาให้ได้ก่อน แล้วค่อยเปิดดูต้นฉบับ)`,
    answer: it.text, reference: `${doc.title} ${it.label}`
  });
  if (card) await dbPut('cards', card);
}
async function saveAICards(arr, docId, itemId, source) {
  if (!Array.isArray(arr)) return 0;
  const cards = arr.map(c => normalizeCard({ ...c, id: uid('ai'), docId, itemId, source })).filter(Boolean);
  if (cards.length) await dbPutMany('cards', cards);
  return cards.length;
}
async function removeUnreviewedCards(filterFn) {
  const cards = (await dbAll('cards')).filter(c => filterFn(c) && !c.lastReviewed);
  for (const c of cards) await dbDelete('cards', c.id);
}
function docTitleFor(id, docsMap) {
  if (id === 'exam-mistakes') return '📝 ข้อที่เคยทำผิดในข้อสอบจำลอง';
  return (docsMap[id] && docsMap[id].title) || 'อื่น ๆ';
}
async function refreshBadge() {
  try {
    const now = Date.now();
    const due = (await dbAll('cards')).filter(c => c.due <= now).length;
    const b = $('#due-badge');
    b.hidden = !due; b.textContent = due > 99 ? '99+' : String(due);
  } catch (e) { /* ignore */ }
}

/* ---------- 9) Router ---------- */
const routes = [
  [/^\/library$/, (m, p) => viewLibrary(p)],
  [/^\/doc\/([^/]+)$/, (m, p) => viewDoc(decodeURIComponent(m[1]), p)],
  [/^\/review$/, () => viewReview()],
  [/^\/exams$/, () => viewExams()],
  [/^\/exam\/([^/]+)\/run$/, (m) => viewExamRun(decodeURIComponent(m[1]))],
  [/^\/result\/([^/]+)$/, (m) => viewResult(decodeURIComponent(m[1]))],
  [/^\/settings$/, () => viewSettings()]
];
async function router() {
  const raw = location.hash.slice(1) || '/library';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  const isRun = /^\/exam\/[^/]+\/run$/.test(path);
  if (!isRun) stopExamTimer();
  document.body.classList.toggle('exam-mode', isRun);
  const seg = path.split('/')[1];
  const tab = { library: 'library', doc: 'library', review: 'review', exams: 'exams', exam: 'exams', result: 'exams', settings: 'settings' }[seg] || 'library';
  document.querySelectorAll('.bottom-nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  for (const [re, handler] of routes) {
    const m = path.match(re);
    if (m) {
      try { await handler(m, params); } catch (e) { handleError(e); }
      if (!params.get('item')) window.scrollTo(0, 0);
      if (params.get('popup') === '1') showRecallPopup();
      return;
    }
  }
  navigate('#/library');
}

/* ---------- 10) View: คลังเนื้อหา ---------- */
async function viewLibrary() {
  const [docs, items, cards] = await Promise.all([dbAll('docs'), dbAll('items'), dbAll('cards')]);
  State.libCache = { docs, items };
  docs.sort((a, b) => ((a.order ?? 999) - (b.order ?? 999)) || (a.createdAt - b.createdAt));
  const byDoc = groupBy(items, 'docId'), cardsByDoc = groupBy(cards, 'docId'), now = Date.now();
  const list = docs.map(d => {
    const its = byDoc[d.id] || [], cs = cardsByDoc[d.id] || [];
    const read = its.filter(i => i.read).length, expl = its.filter(i => i.plain).length, due = cs.filter(c => c.due <= now).length;
    const pct = its.length ? Math.round(read / its.length * 100) : 0;
    return `<a class="card doc-card" href="#/doc/${encodeURIComponent(d.id)}">
      <div class="doc-card-head"><span class="chip">${esc(d.category || 'ทั่วไป')}</span>${d.examSummary ? '<span class="chip chip-indigo">มีสรุปจุดออกสอบ</span>' : ''}</div>
      <h3>${esc(d.title)}</h3>
      <div class="progress"><div style="width:${pct}%"></div></div>
      <div class="meta-row"><span>อ่านแล้ว ${read}/${its.length}</span><span>อธิบายแล้ว ${expl}</span><span>คำถาม ${cs.length}${due ? ` · ถึงกำหนด ${due}` : ''}</span></div>
    </a>`;
  }).join('');
  $('#view').innerHTML = `
    <section class="page-head"><h2>📚 คลังเนื้อหา</h2><button class="btn btn-primary" data-action="open-add">＋ เพิ่มเนื้อหา</button></section>
    <input id="lib-search" class="input" type="search" placeholder="🔎 ค้นหาคำ / เลขข้อ / มาตรา เช่น เงินยืม, ข้อ 2" data-input="lib-search" autocomplete="off">
    <div id="lib-results" class="stack mt"></div>
    <div id="lib-list" class="stack mt">${list || emptyState('ยังไม่มีเนื้อหา', 'กดปุ่ม "＋ เพิ่มเนื้อหา" เพื่อวางข้อความระเบียบ/สไลด์ หรือไปที่ตั้งค่า → ซิงก์ตอนนี้')}</div>`;
}

/* ---------- 11) View: รายละเอียดเอกสาร (โหมด 1.1 + 1.2) ---------- */
function docStatsHTML(items, cards) {
  const now = Date.now();
  return `<div class="stat"><b>${items.filter(i => i.read).length}/${items.length}</b><span>อ่านแล้ว</span></div>
    <div class="stat"><b>${items.filter(i => i.plain).length}</b><span>อธิบายภาษาคนแล้ว</span></div>
    <div class="stat"><b>${cards.length}</b><span>คำถามทบทวน</span></div>
    <div class="stat"><b>${cards.filter(c => c.due <= now).length}</b><span>ถึงกำหนดทบทวน</span></div>`;
}
function summaryBoxHTML(doc) {
  if (!doc.examSummary) return '';
  return `<details class="ai-box indigo" open><summary>🎯 สรุปจุดออกสอบ & เทคนิคช่วยจำ (บันทึกในเครื่อง · ${esc(fmtDate(doc.summaryAt))})</summary><div class="md">${md(doc.examSummary)}</div></details>`;
}
function itemHTML(it) {
  return `<article class="card item ${it.read ? 'is-read' : ''}" data-item="${esc(it.id)}">
    <header class="item-head"><span class="item-label">${esc(it.label)}</span>${it.read ? '<span class="chip chip-green">✓ อ่านแล้ว</span>' : ''}</header>
    <div class="legal-text">${esc(it.text)}</div>
    <div class="row wrap">
      <button class="btn btn-sm btn-primary" data-action="item-explain" data-id="${esc(it.id)}">💬 ${it.plain ? 'สร้างคำอธิบายใหม่' : 'อธิบายเป็นภาษาคน'}</button>
      <button class="btn btn-sm" data-action="item-read" data-id="${esc(it.id)}">${it.read ? '↩︎ ยกเลิกอ่านแล้ว' : '✅ อ่านแล้ว'}</button>
      <button class="btn btn-sm btn-ghost" data-action="item-edit" data-id="${esc(it.id)}" aria-label="แก้ไข">✏️ แก้ไข</button>
    </div>
    ${it.plain ? `<details class="ai-box" open><summary>💡 คำอธิบายภาษาคน (บันทึกในเครื่อง · ${esc(fmtDate(it.plainAt))})</summary><div class="md">${md(it.plain)}</div></details>` : ''}
  </article>`;
}
function replaceItem(it) {
  const el = document.querySelector(`[data-item="${CSS.escape(it.id)}"]`);
  if (el) el.outerHTML = itemHTML(it);
}
async function refreshDocStats(docId) {
  const el = $('#doc-stats'); if (!el) return;
  const [items, cards] = await Promise.all([dbByIndex('items', 'docId', docId), dbByIndex('cards', 'docId', docId)]);
  el.innerHTML = docStatsHTML(items, cards);
}
async function viewDoc(id, params) {
  const doc = await dbGet('docs', id);
  if (!doc) { $('#view').innerHTML = emptyState('ไม่พบเอกสารนี้', '<a class="btn mt" href="#/library">กลับคลังเนื้อหา</a>'); return; }
  const items = (await dbByIndex('items', 'docId', id)).sort((a, b) => a.order - b.order);
  const cards = await dbByIndex('cards', 'docId', id);
  $('#view').innerHTML = `
    <a class="back" href="#/library">‹ คลังเนื้อหา</a>
    <section class="card">
      <span class="chip">${esc(doc.category || 'ทั่วไป')}</span>
      <h2 class="doc-title">${esc(doc.title)}</h2>
      ${doc.source ? `<p class="muted small">ที่มา: ${esc(doc.source)}</p>` : ''}
      ${doc.note ? `<div class="callout warn small">⚠️ ${esc(doc.note)}</div>` : ''}
      <div id="doc-stats" class="stats-grid">${docStatsHTML(items, cards)}</div>
      <div class="row wrap">
        <button class="btn btn-indigo" data-action="doc-summary" data-doc="${esc(id)}">🎯 ${doc.examSummary ? 'สร้างสรุปจุดออกสอบใหม่' : 'สรุปจุดออกสอบ + เทคนิคช่วยจำ'}</button>
        <button class="btn btn-sm" data-action="doc-mark-all" data-doc="${esc(id)}">✅ อ่านแล้วทั้งบท</button>
        <button class="btn btn-sm" data-action="doc-raw" data-doc="${esc(id)}">📜 ต้นฉบับเต็ม</button>
        <button class="btn btn-sm" data-action="open-add" data-doc="${esc(id)}">＋ เพิ่มต่อท้าย</button>
        <button class="btn btn-sm btn-ghost" data-action="doc-edit" data-doc="${esc(id)}">✏️ แก้ไข/ลบ</button>
      </div>
      <div id="doc-summary-box">${summaryBoxHTML(doc)}</div>
    </section>
    <div class="stack mt" id="items">${items.map(itemHTML).join('') || emptyState('เอกสารนี้ยังไม่มีเนื้อหา')}</div>`;
  const target = params && params.get('item');
  if (target) {
    const el = document.querySelector(`[data-item="${CSS.escape(target)}"]`);
    if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash'); }
  }
}

/* ---------- 12) View: ทบทวนอัจฉริยะ (โหมด 1.3) ---------- */
function gradeButtons(ctx, grades, card) {
  const labels = { again: '🚩 ยังไม่แม่น', hard: '😐 พอจำได้', good: '👍 แม่นแล้ว', easy: '⚡ ง่ายมาก' };
  return `<div class="grade-row">${grades.map(g => `<button class="btn grade-btn g-${g}" data-action="card-grade" data-ctx="${ctx}" data-grade="${g}">${labels[g]}<small>${g === 'again' ? 'ถามซ้ำเร็ว ๆ' : 'อีก ' + previewNext(card, g)}</small></button>`).join('')}</div>`;
}
function cardHTML(card, ctx) {
  const ui = State.cardUI[ctx];
  let body = '';
  const head = `<div class="row between small"><span class="chip">${esc(ui.topic || '')}</span>${card.flagged ? '<span class="chip chip-red">🚩 ธงแดง</span>' : ''}</div>
    <p class="q-text">${esc(card.question)}</p>`;
  if (card.type === 'mcq') {
    const answered = ui.chosen !== null;
    body += `<div class="options">${card.options.map((o, i) => {
      let cls = 'option';
      if (answered) { if (i === card.answer) cls += ' correct'; else if (i === ui.chosen) cls += ' wrong'; }
      return `<button class="${cls}" data-action="card-choose" data-ctx="${ctx}" data-idx="${i}" ${answered ? 'disabled' : ''}><span class="opt-key">${THAI_KEYS[i]}</span><span>${esc(o)}</span></button>`;
    }).join('')}</div>`;
    if (answered) {
      const ok = ui.chosen === card.answer;
      body += `<div class="callout ${ok ? 'success' : 'danger'}"><strong>${ok ? '✓ ถูกต้อง' : '✗ ยังไม่ถูก'}</strong> — คำตอบคือ ${THAI_KEYS[card.answer]}. ${esc(card.options[card.answer])}
        ${card.explanation ? `<div class="md small mt">${md(card.explanation)}</div>` : ''}${card.reference ? `<p class="ref">📌 อ้างอิง: ${esc(card.reference)}</p>` : ''}</div>`;
      body += ok ? `<p class="small muted">ตอบถูกเพราะแม่นจริง หรือแค่เดา? ประเมินตามจริง:</p>${gradeButtons(ctx, ['again', 'good', 'easy'], card)}`
        : `<p class="small muted">ระบบจะปักธงแดงข้อนี้และถามซ้ำถี่ขึ้น</p><button class="btn btn-primary block" data-action="card-grade" data-ctx="${ctx}" data-grade="again">รับทราบ · ถัดไป ›</button>`;
    }
  } else if (!ui.revealed) {
    body += `<button class="btn btn-primary block" data-action="card-reveal" data-ctx="${ctx}">👀 นึกคำตอบได้แล้ว — เปิดดูเฉลย</button>`;
  } else {
    body += `<div class="answer-box"><div class="small muted">คำตอบ / ต้นฉบับ:</div><div class="legal-text">${esc(card.answer)}</div>
      ${card.explanation ? `<div class="md small">${md(card.explanation)}</div>` : ''}${card.reference ? `<p class="ref">📌 ${esc(card.reference)}</p>` : ''}</div>
      <p class="small muted">ประเมินตัวเองตามจริง:</p>${gradeButtons(ctx, ['again', 'hard', 'good', 'easy'], card)}`;
  }
  return `<div class="card" data-card-box="${ctx}">${head}${body}</div>`;
}
async function rerenderCard(ctx) {
  const ui = State.cardUI[ctx]; if (!ui) return;
  const card = await dbGet('cards', ui.cardId);
  const box = document.querySelector(`[data-card-box="${ctx}"]`);
  if (card && box) box.outerHTML = cardHTML(card, ctx);
}
async function viewReview() {
  if (State.review && State.review.active) return renderReviewSession();
  const [cards, docs] = await Promise.all([dbAll('cards'), dbAll('docs')]);
  const docsMap = Object.fromEntries(docs.map(d => [d.id, d]));
  const now = Date.now();
  const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
  const covMs = (Number(setting('coverageDays')) || 2) * DAY;
  const due = cards.filter(c => c.due <= now).length;
  const flagged = cards.filter(c => c.flagged).length;
  const reviewedToday = cards.reduce((n, c) => n + (c.history || []).filter(h => h.t >= startToday.getTime()).length, 0);
  const queue = await buildReviewQueue();
  const groups = groupBy(cards, 'docId');
  const rows = Object.keys(groups).map(id => {
    const list = groups[id];
    const last = list.reduce((m, c) => Math.max(m, c.lastReviewed || 0), 0);
    return { title: docTitleFor(id, docsMap), total: list.length, due: list.filter(c => c.due <= now).length, flagged: list.filter(c => c.flagged).length, last, stale: now - last > covMs };
  }).sort((a, b) => a.last - b.last);
  $('#view').innerHTML = `
    <section class="page-head"><h2>🧠 ทบทวนอัจฉริยะ</h2><button class="btn btn-sm" data-action="review-popup">⚡ เด้งถาม 1 ข้อ</button></section>
    ${cards.length ? `
    <div class="stats-grid">
      <div class="stat"><b>${due}</b><span>ถึงกำหนดตอนนี้</span></div>
      <div class="stat"><b>${flagged}</b><span>🚩 ธงแดง</span></div>
      <div class="stat"><b>${reviewedToday}</b><span>ทบทวนวันนี้</span></div>
      <div class="stat"><b>${cards.length}</b><span>คำถามทั้งหมด</span></div>
    </div>
    <div class="card">
      <p class="small muted">ระบบสลับเรื่องแบบ Round-Robin (เริ่มจากเรื่องที่ไม่ได้ทบทวนนานที่สุด) ข้อที่ตอบผิดจะถูกปักธงแดงและวนกลับมาถามถี่ขึ้น ส่วนเรื่องที่ไม่ได้ทบทวนเกิน ${setting('coverageDays')} วันจะถูกดึงเข้าคิวอัตโนมัติ จึงไม่มีเรื่องไหนถูกข้าม</p>
      <div class="row wrap mt">
        <button class="btn btn-primary" data-action="review-start" ${queue.length ? '' : 'disabled'}>▶ เริ่มทบทวน (${queue.length} ข้อ)</button>
        <button class="btn" data-action="review-start" data-mode="all">🔁 ฝึกล่วงหน้า วนครบทุกเรื่อง</button>
      </div>
    </div>
    <h3 class="mt">📊 ความครอบคลุมรายเรื่อง</h3>
    <div class="tbl-wrap"><table class="tbl">
      <tr><th>เรื่อง</th><th>คำถาม</th><th>ถึงกำหนด</th><th>🚩</th><th>ทบทวนล่าสุด</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.title)}</td><td>${r.total}</td><td>${r.due}</td><td>${r.flagged}</td><td>${r.stale ? '<span class="chip chip-amber">' + esc(relTime(r.last || 0)) + '</span>' : esc(relTime(r.last))}</td></tr>`).join('')}
    </table></div>` : emptyState('ยังไม่มีคำถามทบทวน', 'ไปที่แท็บ "เนื้อหา" แล้วกด ✅ อ่านแล้ว หรือ 💬 อธิบายเป็นภาษาคน ระบบจะสร้างคำถามเข้าคิวให้อัตโนมัติ')}`;
}
async function renderReviewSession() {
  const R = State.review;
  if (!R) return viewReview();
  if (R.index >= R.queue.length) {
    const s = R.stats;
    State.review = null;
    refreshBadge();
    $('#view').innerHTML = `<section class="card center">
      <div class="big" style="font-size:2.6rem">🎉</div><h2>จบรอบทบทวน</h2>
      <div class="stats-grid"><div class="stat"><b>${s.good + s.easy}</b><span>แม่นแล้ว</span></div><div class="stat"><b>${s.hard}</b><span>พอจำได้</span></div><div class="stat"><b>${s.again}</b><span>🚩 ยังไม่แม่น</span></div><div class="stat"><b>${R.queue.length}</b><span>ครั้งที่ตอบ</span></div></div>
      <div class="row wrap" style="justify-content:center"><button class="btn btn-primary" data-action="review-start" data-mode="all">🔁 ฝึกต่อล่วงหน้า</button><a class="btn" href="#/review" data-action="review-home">กลับหน้าทบทวน</a></div>
    </section>`;
    return;
  }
  const card = await dbGet('cards', R.queue[R.index]);
  if (!card) { R.index++; return renderReviewSession(); }
  const docs = await dbAll('docs');
  State.cardUI.session = { cardId: card.id, chosen: null, revealed: false, graded: false, topic: docTitleFor(card.docId, Object.fromEntries(docs.map(d => [d.id, d]))) };
  $('#view').innerHTML = `
    <div class="session-top"><button class="btn btn-sm btn-ghost" data-action="review-quit">✕ จบรอบ</button><span class="small muted">ข้อ ${R.index + 1} / ${R.queue.length}</span></div>
    <div class="progress"><div style="width:${Math.round(R.index / R.queue.length * 100)}%"></div></div>
    <div class="mt">${cardHTML(card, 'session')}</div>`;
}
async function showRecallPopup() {
  if (isModalOpen() || /^#\/exam\/.+\/run/.test(location.hash)) return;
  const id = (await buildReviewQueue())[0] || (await buildReviewQueue({ practiceAll: true }))[0];
  if (!id) return;
  const card = await dbGet('cards', id);
  if (!card) return;
  const docs = await dbAll('docs');
  State.cardUI.popup = { cardId: card.id, chosen: null, revealed: false, graded: false, topic: docTitleFor(card.docId, Object.fromEntries(docs.map(d => [d.id, d]))) };
  localStorage.setItem(LS.lastPopup, String(Date.now()));
  openModal(`<div class="row between"><h3>⚡ เช็กความจำ 1 ข้อ</h3><button class="icon-btn" data-action="modal-close" aria-label="ปิด">✕</button></div>
    ${cardHTML(card, 'popup')}<p class="small muted center">ตอบแล้วระบบจะจัดตารางทบทวนข้อนี้ให้อัตโนมัติ</p>`);
}

/* ---------- 13) Reminders & Notifications ---------- */
function startReminderLoop() {
  clearInterval(State.remindTimer);
  State.remindTimer = setInterval(checkReminder, MIN);
}
async function checkReminder() {
  const every = Number(setting('remindEvery'));
  if (!every) return;
  const last = Number(localStorage.getItem(LS.lastPopup) || 0);
  if (Date.now() - last < every * MIN) return;
  if (/^#\/exam\/.+\/run/.test(location.hash)) return;
  if (document.visibilityState === 'visible') { await showRecallPopup(); return; }
  if (setting('notify') === '1' && 'Notification' in window && Notification.permission === 'granted' && 'serviceWorker' in navigator) {
    const id = (await buildReviewQueue())[0];
    if (!id) return;
    const card = await dbGet('cards', id);
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg && card) {
      await reg.showNotification('⚡ ถึงเวลาเช็กความจำ 1 ข้อ', { body: card.question.slice(0, 140), icon: 'icon.svg', badge: 'icon.svg', tag: 'kadi-review', renotify: true, data: { url: './index.html#/review?popup=1' } });
      localStorage.setItem(LS.lastPopup, String(Date.now()));
    }
  }
}
async function registerPeriodicSync() {
  try {
    if (!('serviceWorker' in navigator)) return false;
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !('periodicSync' in reg)) return false;
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (st.state !== 'granted') return false;
    const every = Math.max(60, Number(setting('remindEvery')) || 60);
    await reg.periodicSync.register('kadi-review', { minInterval: every * MIN });
    return true;
  } catch (e) { return false; }
}
async function unregisterPeriodicSync() {
  try { const reg = await navigator.serviceWorker.getRegistration(); if (reg && 'periodicSync' in reg) await reg.periodicSync.unregister('kadi-review'); } catch (e) { /* ignore */ }
}

/* ---------- 14) View: ข้อสอบ (โหมด 2.1) ---------- */
function getRun() { try { return JSON.parse(localStorage.getItem(LS.examRun) || 'null'); } catch (e) { return null; } }
function saveRun(r) { localStorage.setItem(LS.examRun, JSON.stringify(r)); }
async function viewExams() {
  const [exams, attempts, docs] = await Promise.all([dbAll('exams'), dbAll('attempts'), dbAll('docs')]);
  exams.sort((a, b) => b.createdAt - a.createdAt);
  attempts.sort((a, b) => b.finishedAt - a.finishedAt);
  docs.sort((a, b) => ((a.order ?? 999) - (b.order ?? 999)) || (a.createdAt - b.createdAt));
  const best = {};
  for (const a of attempts) { const p = a.total ? a.score / a.total : 0; if (!(a.examId in best) || p > best[a.examId]) best[a.examId] = p; }
  let banner = '';
  const run = getRun();
  if (run) {
    const ex = exams.find(e => e.id === run.examId);
    if (ex) banner = `<div class="callout warn"><b>มีข้อสอบที่ทำค้างอยู่:</b> ${esc(ex.title)} — เหลือเวลาประมาณ ${Math.max(0, Math.ceil((run.endsAt - Date.now()) / MIN))} นาที
      <div class="row mt"><button class="btn btn-primary btn-sm" data-action="exam-start" data-id="${esc(ex.id)}">▶ ทำต่อ</button><button class="btn btn-sm" data-action="exam-discard">ทิ้งชุดนี้</button></div></div>`;
    else localStorage.removeItem(LS.examRun);
  }
  $('#view').innerHTML = `
    <section class="page-head"><h2>📝 จำลองสอบปรนัย</h2></section>
    ${banner}
    <details class="card" ${exams.length ? '' : 'open'}>
      <summary><b>🤖 สร้างชุดข้อสอบใหม่ด้วย AI (แนวปี 2569)</b></summary>
      <p class="small muted">สร้างตอนมีอินเทอร์เน็ต ระบบจะบันทึกลงเครื่อง แล้วนำไปทำแบบออฟไลน์ได้ทุกเมื่อ</p>
      <div class="stats-grid">
        <label class="field"><span>จำนวนข้อ</span><select id="gen-count" class="input">${[10, 20, 30, 50, 100].map(n => `<option ${n === 20 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>เวลา (นาที/ข้อ)</span><select id="gen-perq" class="input">${[1, 1.2, 1.5, 2].map(n => `<option ${n === 1.2 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>ความยาก</span><select id="gen-diff" class="input"><option value="mixed">ผสม (เหมือนสอบจริง)</option><option value="easy">ง่าย</option><option value="medium">ปานกลาง</option><option value="hard">ยาก</option></select></label>
        <label class="field"><span>ชื่อชุด (ไม่บังคับ)</span><input id="gen-title" class="input" placeholder="เช่น ชุดที่ 1"></label>
      </div>
      <h4>ออกจากเนื้อหาที่อัปโหลด</h4>
      ${docs.length ? docs.map(d => `<label class="check"><input type="checkbox" name="gen-doc" value="${esc(d.id)}" checked><span>${esc(d.title)}</span></label>`).join('') : '<p class="small muted">ยังไม่มีเนื้อหา</p>'}
      <h4 class="mt">ผสมแนวข้อสอบมาตรฐาน (กรมบังคับคดี)</h4>
      ${STANDARD_TOPICS.map(t => `<label class="check"><input type="checkbox" name="gen-topic" value="${t.id}" checked><span>${esc(t.name)}</span></label>`).join('')}
      <button class="btn btn-primary block mt" data-action="exam-generate">✨ สร้างและบันทึกลงเครื่อง</button>
      <div id="gen-progress"></div>
    </details>
    <h3 class="mt">📦 ชุดข้อสอบในเครื่อง (ทำออฟไลน์ได้)</h3>
    <div class="stack">${exams.map(e => `<div class="card">
      <div class="row between"><span class="chip ${e.origin === 'ai' ? 'chip-indigo' : ''}">${e.origin === 'ai' ? 'สร้างโดย AI' : 'ชุดสำเร็จรูป'}</span><span class="small muted">${esc(fmtDate(e.createdAt))}</span></div>
      <h3 class="mt">${esc(e.title)}</h3>
      <p class="small muted">${e.questions.length} ข้อ · ${e.durationMin} นาที${e.id in best ? ` · คะแนนดีที่สุด ${Math.round(best[e.id] * 100)}%` : ''}</p>
      <div class="row wrap"><button class="btn btn-primary" data-action="exam-start" data-id="${esc(e.id)}">▶ เริ่มทำ (จับเวลา)</button><button class="btn btn-sm btn-ghost" data-action="exam-delete" data-id="${esc(e.id)}">🗑 ลบ</button></div>
    </div>`).join('') || emptyState('ยังไม่มีชุดข้อสอบ', 'สร้างด้วย AI ด้านบน หรือซิงก์ content.json')}</div>
    <h3 class="mt">🕘 ประวัติการสอบ</h3>
    <div class="stack">${attempts.slice(0, 15).map(a => `<a class="card search-hit" href="#/result/${encodeURIComponent(a.id)}">
      <div class="row between"><strong>${esc(a.examTitle)}</strong><span class="chip ${a.score / a.total >= 0.6 ? 'chip-green' : 'chip-red'}">${a.score}/${a.total}</span></div>
      <div class="small muted">${esc(fmtDate(a.finishedAt))} · ดูเฉลยละเอียด ›</div></a>`).join('') || '<p class="small muted">ยังไม่มีประวัติ</p>'}</div>`;
}
function sliceDocForBatch(items, b, batches, budget) {
  const parts = items.map(i => `[${i.label}] ${i.text}`);
  const total = parts.reduce((n, p) => n + p.length + 1, 0);
  if (total <= budget) return parts.join('\n');
  const segSize = Math.max(1, Math.ceil(parts.length / batches));
  const start = ((b % batches) * segSize) % parts.length;
  let out = '';
  for (let k = start; k < parts.length && out.length < budget; k++) out += parts[k] + '\n';
  for (let k = 0; k < start && out.length < budget; k++) out += parts[k] + '\n';
  return out.slice(0, budget);
}
async function generateExam(cfg, onProgress) {
  const { count, perQ, docIds, topicIds, difficulty, title } = cfg;
  const BATCH = 10;
  const batches = Math.ceil(count / BATCH);
  const docs = (await Promise.all(docIds.map(id => dbGet('docs', id)))).filter(Boolean);
  const docItems = {};
  for (const d of docs) docItems[d.id] = (await dbByIndex('items', 'docId', d.id)).sort((a, b) => a.order - b.order);
  const usableDocs = docs.filter(d => docItems[d.id].length);
  const topics = STANDARD_TOPICS.filter(t => topicIds.includes(t.id));
  const perDocBudget = usableDocs.length ? Math.floor(EXAM_CONTEXT_CHARS / usableDocs.length) : 0;
  const collected = [], stems = [];
  let round = 0;
  while (collected.length < count && round < batches + 2) {
    const n = Math.min(BATCH, count - collected.length);
    onProgress(collected.length, count);
    const context = usableDocs.map(d => `## ${d.title}\n${sliceDocForBatch(docItems[d.id], round, batches, perDocBudget)}`).join('\n\n');
    const prompt = promptExam({ n, context, topics, difficulty, avoid: stems.slice(-40), hasDocs: usableDocs.length > 0 });
    let qs = null, lastErr = null;
    for (let t = 0; t < 2 && !qs; t++) {
      try {
        const { text } = await Gemini.generate(prompt, { json: true, temperature: 0.7 });
        const out = parseJSONLoose(text);
        const arr = Array.isArray(out) ? out : out.questions;
        const list = (Array.isArray(arr) ? arr : []).map(q => normalizeExamQuestion(q, { shuffle: true })).filter(Boolean);
        if (list.length) qs = list; else throw new AppError('PARSE', 'AI ส่งข้อสอบที่รูปแบบไม่ถูกต้อง');
      } catch (e) {
        lastErr = e;
        if (['NO_KEY', 'BAD_KEY', 'OFFLINE'].includes(e.code)) throw e;
        await sleep(3000);
      }
    }
    if (!qs) {
      if (collected.length) { toast(`สร้างได้บางส่วน (${collected.length} ข้อ): ${lastErr.message}`, 'warn', 6000); break; }
      throw lastErr;
    }
    for (const q of qs.slice(0, n)) { collected.push(q); stems.push(q.question.slice(0, 80)); }
    round++;
    if (collected.length < count) await sleep(4000);
  }
  const exam = {
    id: uid('exam'), createdAt: Date.now(), origin: 'ai',
    title: title || `ชุดจำลองสอบ ${collected.length} ข้อ (${new Date().toLocaleDateString('th-TH')})`,
    durationMin: Math.max(1, Math.ceil(collected.length * perQ)),
    questions: collected.map((q, i) => ({ ...q, id: `q${i + 1}` })), config: cfg
  };
  await dbPut('exams', exam);
  return exam;
}

/* ---------- 15) Exam runner ---------- */
function stopExamTimer() { if (State.examTimer) clearInterval(State.examTimer); State.examTimer = null; }
function startExamTimer() { stopExamTimer(); State.examTimer = setInterval(updateTimer, 1000); }
function updateTimer() {
  const run = getRun(), el = $('#exam-timer');
  if (!run || !el) { stopExamTimer(); return; }
  const left = run.endsAt - Date.now();
  if (left <= 0) { stopExamTimer(); toast('⏰ หมดเวลา! ระบบส่งข้อสอบให้อัตโนมัติ', 'warn', 5000); submitExam(true); return; }
  const m = Math.floor(left / MIN), s = Math.floor((left % MIN) / 1000);
  el.textContent = `⏱ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  el.classList.toggle('danger', left < 5 * MIN);
}
async function viewExamRun(id) {
  const run = getRun(), ex = await dbGet('exams', id);
  if (!ex || !run || run.examId !== id) { navigate('#/exams'); return; }
  State.examCache = ex;
  if (Date.now() >= run.endsAt) { toast('หมดเวลาแล้ว ระบบส่งข้อสอบให้อัตโนมัติ', 'warn'); await submitExam(true); return; }
  renderExamQuestion();
  startExamTimer();
}
function renderExamQuestion() {
  const ex = State.examCache, run = getRun();
  if (!ex || !run) return;
  const n = ex.questions.length;
  const i = Math.min(Math.max(0, run.current || 0), n - 1);
  const q = ex.questions[i];
  const answered = Object.keys(run.answers).length;
  $('#view').innerHTML = `
    <div class="exam-bar"><span id="exam-timer" class="timer">⏱ --:--</span><span class="small">ตอบแล้ว ${answered}/${n}</span><button class="btn btn-sm btn-primary" data-action="exam-submit">ส่งข้อสอบ</button></div>
    <section class="card">
      <div class="row between small muted"><span>ข้อ ${i + 1} / ${n}</span>${q.topic ? `<span class="chip">${esc(q.topic)}</span>` : ''}</div>
      <p class="q-text">${esc(q.question)}</p>
      <div class="options">${q.options.map((o, k) => `<button class="option ${Number(run.answers[i]) === k && run.answers[i] !== undefined ? 'selected' : ''}" data-action="exam-choose" data-idx="${k}"><span class="opt-key">${THAI_KEYS[k]}</span><span>${esc(o)}</span></button>`).join('')}</div>
      <div class="row between wrap mt">
        <button class="btn" data-action="exam-go" data-to="${i - 1}" ${i === 0 ? 'disabled' : ''}>‹ ก่อนหน้า</button>
        <button class="btn btn-sm ${run.marked[i] ? 'btn-warn' : ''}" data-action="exam-mark">${run.marked[i] ? '🚩 ทำเครื่องหมายแล้ว' : '🏳️ ทำเครื่องหมายไว้'}</button>
        ${i < n - 1 ? `<button class="btn btn-primary" data-action="exam-go" data-to="${i + 1}">ถัดไป ›</button>` : '<button class="btn btn-primary" data-action="exam-submit">ส่งข้อสอบ ✓</button>'}
      </div>
    </section>
    <details class="card"><summary>🔢 ไปยังข้อ (เขียว = ตอบแล้ว · ส้ม = ทำเครื่องหมาย)</summary>
      <div class="q-grid">${ex.questions.map((_, k) => `<button class="q-dot ${run.answers[k] !== undefined ? 'done' : ''} ${run.marked[k] ? 'marked' : ''} ${k === i ? 'current' : ''}" data-action="exam-go" data-to="${k}">${k + 1}</button>`).join('')}</div>
    </details>
    <button class="btn btn-ghost block mt" data-action="exam-leave">ออกจากหน้าสอบชั่วคราว (เวลายังเดินต่อ)</button>`;
  updateTimer();
}
async function addMistakesToReview(ex, answers) {
  let added = 0;
  for (let i = 0; i < ex.questions.length; i++) {
    const q = ex.questions[i];
    if (answers[i] === q.answer) continue;
    const id = `exm-${ex.id}-${q.id}`;
    const existing = await dbGet('cards', id);
    if (existing) { schedule(existing, 'again'); await dbPut('cards', existing); added++; continue; }
    const card = normalizeCard({
      id, docId: 'exam-mistakes', type: 'mcq', question: q.question, options: q.options, answer: q.answer,
      explanation: q.whyCorrect, reference: q.reference, source: 'exam', flagged: true
    });
    if (card) { await dbPut('cards', card); added++; }
  }
  return added;
}
async function submitExam(auto) {
  stopExamTimer();
  const run = getRun();
  if (!run) { navigate('#/exams'); return; }
  const ex = await dbGet('exams', run.examId);
  if (!ex) { localStorage.removeItem(LS.examRun); navigate('#/exams'); return; }
  const answers = ex.questions.map((_, i) => run.answers[i] === undefined ? null : Number(run.answers[i]));
  let score = 0; const byTopic = {};
  ex.questions.forEach((q, i) => {
    const t = q.topic || 'ทั่วไป';
    byTopic[t] = byTopic[t] || { correct: 0, total: 0 };
    byTopic[t].total++;
    if (answers[i] === q.answer) { score++; byTopic[t].correct++; }
  });
  const attempt = {
    id: uid('att'), examId: ex.id, examTitle: ex.title, startedAt: run.startedAt, finishedAt: Math.min(Date.now(), run.endsAt),
    durationMin: ex.durationMin, answers, score, total: ex.questions.length, byTopic, auto: !!auto
  };
  await dbPut('attempts', attempt);
  localStorage.removeItem(LS.examRun);
  const added = await addMistakesToReview(ex, answers);
  if (added) toast(`เพิ่มข้อที่ผิด/ไม่ได้ตอบ ${added} ข้อเข้าคิวทบทวนแล้ว (🚩 ธงแดง)`, 'info', 4500);
  refreshBadge();
  State.resultFilter = 'all';
  navigate('#/result/' + encodeURIComponent(attempt.id));
}

/* ---------- 16) View: ผลสอบ + เฉลยละเอียด (โหมด 2.2) ---------- */
function needsDeepen(q) {
  const wrongReasons = q.whyWrong.filter((w, k) => k !== q.answer && w && w.trim()).length;
  return !q.whyCorrect || wrongReasons < q.options.length - 1 || !q.reference;
}
function reviewQuestionHTML(q, i, userAns, examId) {
  const status = userAns === null ? 'skip' : userAns === q.answer ? 'right' : 'wrong';
  const statusText = { right: '✓ ตอบถูก', wrong: '✗ ตอบผิด', skip: '— ไม่ได้ตอบ' }[status];
  const chip = { right: 'chip-green', wrong: 'chip-red', skip: 'chip-amber' }[status];
  return `<article class="card rq-${status}">
    <div class="row between small"><strong>ข้อ ${i + 1}</strong><span class="chip ${chip}">${statusText}</span></div>
    ${q.topic ? `<span class="chip mt">${esc(q.topic)}${q.difficulty ? ' · ' + esc(q.difficulty) : ''}</span>` : ''}
    <p class="q-text">${esc(q.question)}</p>
    <ul class="rq-options">${q.options.map((o, k) => `<li class="${k === q.answer ? 'is-answer' : ''} ${k === userAns && k !== q.answer ? 'is-wrong' : ''}">
      <span class="opt-key">${THAI_KEYS[k]}</span>
      <div><div>${esc(o)}${k === q.answer ? '<b class="tag-ok">เฉลย</b>' : ''}${k === userAns ? '<b class="tag-you">คุณเลือก</b>' : ''}</div>
      ${k !== q.answer && q.whyWrong[k] ? `<div class="why-wrong">✗ ผิดเพราะ: ${esc(q.whyWrong[k])}</div>` : ''}</div></li>`).join('')}</ul>
    <div class="callout success"><strong>✓ ทำไมข้อ ${THAI_KEYS[q.answer]} ถูก:</strong><div class="md">${md(q.whyCorrect || 'ยังไม่มีคำอธิบาย')}</div></div>
    ${q.reference ? `<p class="ref">📌 อ้างอิง: ${esc(q.reference)}</p>` : ''}
    ${q.tip ? `<p class="tip">🧠 เทคนิคจำ: ${esc(q.tip)}</p>` : ''}
    ${needsDeepen(q) ? `<button class="btn btn-sm mt" data-action="q-deepen" data-exam="${esc(examId)}" data-idx="${i}">🤖 ขอเฉลยละเอียดเพิ่มจาก AI (บันทึกถาวร)</button>` : ''}
  </article>`;
}
async function viewResult(id) {
  State.currentResultId = id;
  const att = await dbGet('attempts', id);
  if (!att) { $('#view').innerHTML = emptyState('ไม่พบผลสอบนี้', '<a class="btn mt" href="#/exams">กลับหน้าข้อสอบ</a>'); return; }
  const ex = await dbGet('exams', att.examId);
  const pct = att.total ? att.score / att.total * 100 : 0;
  const used = Math.max(1, Math.round((att.finishedAt - att.startedAt) / MIN));
  const f = State.resultFilter;
  let list = '';
  if (ex) {
    list = ex.questions.map((q, i) => {
      const u = att.answers[i];
      const st = u === null ? 'skip' : u === q.answer ? 'right' : 'wrong';
      return (f === 'all' || f === st) ? reviewQuestionHTML(q, i, u, ex.id) : '';
    }).join('') || '<p class="muted center">ไม่มีข้อในหมวดนี้</p>';
  } else list = '<div class="callout warn">ชุดข้อสอบนี้ถูกลบไปแล้ว จึงแสดงเฉลยไม่ได้</div>';
  const counts = { right: 0, wrong: 0, skip: 0 };
  if (ex) ex.questions.forEach((q, i) => { const u = att.answers[i]; counts[u === null ? 'skip' : u === q.answer ? 'right' : 'wrong']++; });
  $('#view').innerHTML = `
    <a class="back" href="#/exams">‹ หน้าข้อสอบ</a>
    <section class="card center">
      <h2>${esc(att.examTitle)}</h2>
      <div style="font-size:2.4rem;font-weight:700">${att.score} / ${att.total}</div>
      <p><span class="chip ${pct >= 60 ? 'chip-green' : 'chip-red'}">${pct.toFixed(1)}% · ${pct >= 60 ? 'ผ่านเกณฑ์ 60%' : 'ยังไม่ถึงเกณฑ์ 60%'}</span></p>
      <p class="small muted">ใช้เวลา ${used} / ${att.durationMin} นาที${att.auto ? ' · ส่งอัตโนมัติเมื่อหมดเวลา' : ''} · ${esc(fmtDate(att.finishedAt))}</p>
    </section>
    <h3 class="mt">📊 คะแนนรายหมวด</h3>
    <div class="tbl-wrap"><table class="tbl"><tr><th>หมวด</th><th>ถูก/ทั้งหมด</th><th>%</th></tr>
      ${Object.entries(att.byTopic || {}).sort((a, b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total)).map(([t, v]) => `<tr><td>${esc(t)}</td><td>${v.correct}/${v.total}</td><td>${Math.round(v.correct / v.total * 100)}%</td></tr>`).join('')}
    </table></div>
    <h3 class="mt">🔍 เฉลยละเอียดทุกข้อ</h3>
    <div class="row wrap">
      ${[['all', `ทั้งหมด (${att.total})`], ['wrong', `ผิด (${counts.wrong})`], ['skip', `ไม่ได้ตอบ (${counts.skip})`], ['right', `ถูก (${counts.right})`]].map(([k, l]) => `<button class="btn btn-sm ${f === k ? 'btn-primary' : ''}" data-action="result-filter" data-f="${k}">${l}</button>`).join('')}
    </div>
    <div class="stack mt">${list}</div>
    <div class="row wrap mt"><a class="btn btn-primary" href="#/review">🧠 ไปทบทวนข้อที่ผิด</a><a class="btn" href="#/exams">กลับหน้าข้อสอบ</a></div>`;
}

/* ---------- 17) View: ตั้งค่า ---------- */
async function viewSettings() {
  let storage = 'ไม่ทราบ', persisted = false;
  try {
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); storage = `${fmtBytes(e.usage)} จาก ${fmtBytes(e.quota)}`; }
    if (navigator.storage && navigator.storage.persisted) persisted = await navigator.storage.persisted();
  } catch (e) { /* ignore */ }
  const lastSync = await metaGet('lastSync', 0);
  const contentVersion = await metaGet('contentVersion', '-');
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const key = setting('apiKey');
  $('#view').innerHTML = `
    <section class="page-head"><h2>⚙️ ตั้งค่า</h2></section>

    <section class="card settings-section">
      <h3>🔑 Gemini API Key</h3>
      <p class="small muted">คีย์ถูกเก็บในเครื่องนี้เท่านั้น ไม่ถูกส่งไปที่ GitHub · ขอคีย์ฟรีได้ที่ <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a></p>
      <div class="row"><input id="set-key" class="input" type="password" value="${esc(key)}" placeholder="วาง API Key ที่นี่" autocomplete="off"><button class="btn btn-sm" data-action="toggle-key">👁</button></div>
      <label class="field"><span>โมเดล (ถ้าใช้ไม่ได้ ระบบจะสลับไปรุ่นสำรองให้อัตโนมัติ)</span>
        <input id="set-model" class="input" list="model-list" value="${esc(setting('model'))}"><datalist id="model-list">${MODELS.map(m => `<option value="${m}">`).join('')}</datalist></label>
      <div class="row wrap"><button class="btn btn-primary" data-action="save-key">💾 บันทึกคีย์</button><button class="btn" data-action="test-key">🧪 ทดสอบการเชื่อมต่อ</button></div>
      ${key ? '<p class="small" style="color:var(--green)">✓ มีคีย์บันทึกไว้แล้ว</p>' : '<p class="small" style="color:var(--red)">✗ ยังไม่มีคีย์</p>'}
    </section>

    <section class="card settings-section">
      <h3>🔄 ซิงก์เนื้อหาจาก GitHub</h3>
      <label class="field"><span>ลิงก์ไฟล์ content.json (ค่าเริ่มต้น "content.json" = ไฟล์ใน Repository เดียวกับแอป)</span>
        <input id="set-sync" class="input" value="${esc(setting('syncUrl'))}" placeholder="content.json หรือ https://raw.githubusercontent.com/.../content.json"></label>
      <label class="check"><input id="set-autosync" type="checkbox" ${setting('autoSync') === '1' ? 'checked' : ''}><span>ซิงก์อัตโนมัติเมื่อเปิดแอปและเมื่อกลับมาออนไลน์</span></label>
      <p class="small muted">ซิงก์ล่าสุด: ${esc(fmtDate(lastSync))} · เวอร์ชันเนื้อหา: ${esc(contentVersion)}<br>การซิงก์จะเพิ่มหรืออัปเดตเนื้อหา โดยไม่ลบคำอธิบาย AI และประวัติการทบทวนในเครื่อง</p>
      <button class="btn" data-action="sync-now">🔄 ซิงก์ตอนนี้</button>
    </section>

    <section class="card settings-section">
      <h3>⏰ เด้งถามระหว่างวัน</h3>
      <label class="check"><input id="set-popup" type="checkbox" ${setting('popupOnOpen') === '1' ? 'checked' : ''}><span>เด้งถาม 1 ข้อเมื่อเปิดแอป</span></label>
      <label class="field"><span>เด้งถามซ้ำทุก ๆ (ขณะเปิดแอป / แจ้งเตือนเมื่อแอปอยู่เบื้องหลัง)</span>
        <select id="set-remind" class="input">${[['0', 'ปิด'], ['30', '30 นาที'], ['60', '1 ชั่วโมง'], ['120', '2 ชั่วโมง'], ['180', '3 ชั่วโมง'], ['360', '6 ชั่วโมง']].map(([v, l]) => `<option value="${v}" ${setting('remindEvery') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <p class="small muted">สถานะแจ้งเตือนของระบบ: <b>${{ granted: 'อนุญาตแล้ว', denied: 'ถูกปฏิเสธ (เปิดได้ในการตั้งค่าเบราว์เซอร์)', default: 'ยังไม่ได้ขอ', unsupported: 'อุปกรณ์นี้ไม่รองรับ' }[perm]}</b>
      ${isIOS && !standalone ? '<br>iPhone/iPad ต้องติดตั้งแอปลงหน้าจอโฮมก่อน (iOS 16.4 ขึ้นไป) จึงจะเปิดการแจ้งเตือนได้' : ''}</p>
      <div class="row wrap">
        ${setting('notify') === '1' && perm === 'granted' ? '<button class="btn" data-action="notify-disable">🔕 ปิดแจ้งเตือน</button><button class="btn" data-action="notify-test">🔔 ทดสอบ</button>' : '<button class="btn" data-action="notify-enable">🔔 เปิดการแจ้งเตือน</button>'}
      </div>
    </section>

    <section class="card settings-section">
      <h3>🧠 ระบบทบทวน</h3>
      <div class="stats-grid">
        <label class="field"><span>จำนวนข้อต่อรอบ</span><input id="set-session" class="input" type="number" min="5" max="200" value="${esc(setting('sessionSize'))}"></label>
        <label class="field"><span>ระยะห่างสูงสุด (วัน)</span><input id="set-maxint" class="input" type="number" min="1" max="90" value="${esc(setting('maxInterval'))}"></label>
        <label class="field"><span>บังคับวนทุกเรื่องภายใน (วัน)</span><input id="set-cov" class="input" type="number" min="1" max="14" value="${esc(setting('coverageDays'))}"></label>
      </div>
      <button class="btn btn-primary" data-action="save-settings">💾 บันทึกการตั้งค่าทั้งหมด</button>
    </section>

    <section class="card settings-section">
      <h3>💾 ข้อมูลในเครื่อง</h3>
      <p class="small muted">พื้นที่ที่ใช้: ${esc(storage)} · ${persisted ? '✓ ล็อกข้อมูลถาวรแล้ว (ระบบจะไม่ลบอัตโนมัติ)' : '⚠️ ยังไม่ได้ล็อกข้อมูลถาวร'}</p>
      <div class="row wrap">
        <button class="btn" data-action="open-add">＋ เพิ่มเนื้อหา (วางข้อความ)</button>
        <label class="btn file-btn">📂 นำเข้าไฟล์ (.json / .txt)<input type="file" accept=".json,.txt,.md,application/json,text/plain" data-change="import-file" hidden></label>
        <button class="btn" data-action="backup-export">⬇️ สำรองข้อมูลทั้งหมด</button>
        <button class="btn" data-action="content-export">📤 ส่งออกเป็น content.json</button>
        ${persisted ? '' : '<button class="btn" data-action="persist-storage">🔒 ล็อกข้อมูลถาวร</button>'}
      </div>
      <p class="small muted mt">“สำรองข้อมูลทั้งหมด” = เก็บทุกอย่างรวมประวัติการทบทวน (ไม่รวม API Key) · “ส่งออกเป็น content.json” = ไฟล์สำหรับอัปโหลดขึ้น GitHub เพื่อให้มือถือ/คอมเครื่องอื่นซิงก์เนื้อหาและคำอธิบาย AI ไปใช้</p>
      <hr>
      <div class="row wrap"><button class="btn btn-sm" data-action="reset-progress">↺ ล้างประวัติการทบทวน</button><button class="btn btn-sm btn-danger" data-action="reset-all">🗑 ล้างข้อมูลทั้งหมด</button></div>
    </section>

    <section class="card settings-section">
      <h3>📲 แอป</h3>
      <p class="small muted">เวอร์ชัน ${APP_VERSION} · ${standalone ? '✓ ติดตั้งเป็นแอปแล้ว' : 'กำลังเปิดผ่านเบราว์เซอร์'}</p>
      ${!standalone && State.deferredInstall ? '<button class="btn btn-primary" data-action="install-app">📲 ติดตั้งลงเครื่อง</button>' : ''}
      ${!standalone && isIOS ? '<p class="small">iPhone: เปิดใน Safari → แตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น) → “เพิ่มไปยังหน้าจอโฮม”</p>' : ''}
      <button class="btn" data-action="check-update">🔍 ตรวจหาอัปเดตแอป</button>
    </section>`;
}

/* ---------- 18) Add / Edit content modals ---------- */
async function openAddModal(appendDocId = null, prefill = {}) {
  const docs = (await dbAll('docs')).sort((a, b) => a.createdAt - b.createdAt);
  const cats = [...new Set(['ระเบียบการเงินการคลัง', 'พระราชบัญญัติ', 'กรมบังคับคดี', 'การบัญชีภาครัฐ', 'New GFMIS Thai', 'ความรู้ทั่วไป', ...docs.map(d => d.category).filter(Boolean)])];
  openModal(`
    <div class="row between"><h3>＋ เพิ่มเนื้อหา</h3><button class="icon-btn" data-action="modal-close" aria-label="ปิด">✕</button></div>
    <label class="field"><span>บันทึกไปที่</span>
      <select id="add-target" class="input" data-change="add-target">
        <option value="__new">📄 สร้างเป็นเอกสาร/บทใหม่</option>
        ${docs.map(d => `<option value="${esc(d.id)}" ${d.id === appendDocId ? 'selected' : ''}>➕ ต่อท้าย: ${esc(d.title)}</option>`).join('')}
      </select></label>
    <div id="add-new-fields" ${appendDocId ? 'hidden' : ''}>
      <label class="field"><span>ชื่อเรื่อง / ชื่อระเบียบ *</span><input id="add-title" class="input" value="${esc(prefill.title || '')}" placeholder="เช่น ระเบียบกระทรวงการคลังว่าด้วยการเบิกเงินจากคลังฯ พ.ศ. 2562"></label>
      <label class="field"><span>หมวดหมู่</span><input id="add-category" class="input" list="cat-list" placeholder="เลือกหรือพิมพ์เอง"><datalist id="cat-list">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
      <label class="field"><span>ที่มา (ไม่บังคับ)</span><input id="add-source" class="input" placeholder="เช่น ราชกิจจานุเบกษา / สไลด์ติว"></label>
    </div>
    <label class="field"><span>วิธีแบ่งการแสดงผล</span>
      <select id="add-mode" class="input">
        <option value="auto">อัตโนมัติ (แบ่งตาม “ข้อ/มาตรา” ถ้าไม่พบจะแบ่งตามย่อหน้า)</option>
        <option value="clause">แบ่งตาม “ข้อ” / “มาตรา”</option>
        <option value="paragraph">แบ่งตามย่อหน้า (บรรทัดว่าง)</option>
        <option value="none">ไม่แบ่ง (เก็บเป็นก้อนเดียว)</option>
      </select></label>
    <label class="field"><span>เนื้อหาต้นฉบับ (ระบบเก็บครบทุกตัวอักษร ไม่ตัดทอน)</span>
      <textarea id="add-text" class="input" rows="10" placeholder="วางข้อความจาก PDF / สไลด์ที่นี่...">${esc(prefill.text || '')}</textarea></label>
    <label class="btn btn-sm file-btn">📂 นำเข้าไฟล์ .txt / .json<input type="file" accept=".txt,.md,.json,text/plain,application/json" data-change="add-file" hidden></label>
    <div id="add-preview-box"></div>
    <div class="row end mt"><button class="btn" data-action="add-preview">🔍 ดูตัวอย่างการแบ่ง</button><button class="btn btn-primary" data-action="add-save">💾 บันทึก</button></div>`, { wide: true });
}
async function handleImportFile(file) {
  const text = await file.text();
  if (/\.json$/i.test(file.name) || text.trim().startsWith('{')) {
    let pkg;
    try { pkg = JSON.parse(text); } catch (e) { throw new AppError('PARSE', 'ไฟล์ JSON ไม่ถูกต้อง'); }
    if (pkg.format === 'kadiprep-backup') return restoreBackup(pkg);
    if (Array.isArray(pkg.documents) || Array.isArray(pkg.exams)) {
      const r = await importContentPackage(pkg, { source: 'file' });
      toast('นำเข้าสำเร็จ: ' + importSummaryText(r), 'success', 4500);
      refreshBadge(); return router();
    }
    if (Array.isArray(pkg.sections)) {
      localStorage.setItem(LEGACY_KEY, text);
      await metaSet('legacyMigrated', false);
      await migrateLegacy(); refreshBadge(); return router();
    }
    throw new AppError('PARSE', 'ไม่รู้จักรูปแบบไฟล์ JSON นี้');
  }
  return openAddModal(null, { text, title: file.name.replace(/\.[^.]+$/, '') });
}
async function restoreBackup(pkg) {
  if (!(await confirmDialog('การกู้คืนจะ "แทนที่" ข้อมูลทั้งหมดในเครื่องนี้ด้วยข้อมูลจากไฟล์สำรอง ต้องการดำเนินการต่อหรือไม่?', { okText: 'กู้คืน', danger: true }))) return;
  for (const s of STORES) {
    await dbClear(s);
    const rows = pkg.data && Array.isArray(pkg.data[s]) ? pkg.data[s] : [];
    if (rows.length) await dbPutMany(s, rows);
  }
  if (pkg.settings) for (const [k, v] of Object.entries(pkg.settings)) if (k in LS && k !== 'apiKey') setSetting(k, v);
  toast('กู้คืนข้อมูลสำเร็จ', 'success');
  refreshBadge(); router();
}

/* ---------- 19) Actions (event delegation) ---------- */
const Actions = {
  'modal-backdrop': (el, e) => { if (e.target === el) closeModal(); },
  'modal-close': () => closeModal(),
  'confirm-yes': () => { const r = State.confirmResolve; State.confirmResolve = null; closeModal(); if (r) r(true); },
  'confirm-no': () => closeModal(),

  /* ----- เพิ่ม/แก้ไขเนื้อหา ----- */
  'open-add': (el) => openAddModal(el.dataset.doc || null),
  'add-preview': () => {
    const text = $('#add-text').value;
    if (!text.trim()) { toast('ยังไม่มีเนื้อหา', 'warn'); return; }
    const chunks = splitLegalText(text, $('#add-mode').value);
    const strip = (s) => s.replace(/\s+/g, '');
    const a = strip(text).length, b = chunks.reduce((n, c) => n + strip(c.text).length, 0);
    $('#add-preview-box').innerHTML = `<div class="callout ${a === b ? 'success' : 'danger'}">${a === b ? '✓ ตรวจแล้ว: เก็บครบทุกตัวอักษร' : '⚠️ จำนวนตัวอักษรไม่ตรง'} (${b.toLocaleString()} / ${a.toLocaleString()} ตัวอักษร ไม่นับช่องว่าง) — แบ่งได้ ${chunks.length} ส่วน</div>
      <ol class="preview-list">${chunks.slice(0, 200).map(c => `<li><b>${esc(c.label)}</b> <span class="muted small">${esc(c.text.slice(0, 70))}${c.text.length > 70 ? '…' : ''}</span></li>`).join('')}</ol>
      ${chunks.length > 200 ? `<p class="small muted">…และอีก ${chunks.length - 200} ส่วน</p>` : ''}`;
  },
  'add-save': async (el) => {
    const text = $('#add-text').value;
    if (!text.trim()) { toast('กรุณาวางเนื้อหาก่อน', 'warn'); return; }
    const target = $('#add-target').value;
    const chunks = splitLegalText(text, $('#add-mode').value);
    const now = Date.now();
    let doc;
    if (target === '__new') {
      const title = $('#add-title').value.trim();
      if (!title) { toast('กรุณาใส่ชื่อเรื่อง', 'warn'); return; }
      doc = { id: uid('doc'), title, category: $('#add-category').value.trim(), source: $('#add-source').value.trim(), note: '', rawText: text, origin: 'manual', createdAt: now, updatedAt: now, examSummary: '', summaryAt: null, order: 999 };
    } else {
      doc = await dbGet('docs', target);
      if (!doc) { toast('ไม่พบเอกสารปลายทาง', 'error'); return; }
      doc.rawText = (doc.rawText ? doc.rawText + '\n\n' : '') + text; doc.updatedAt = now;
    }
    await withBusy('add-save', el, 'กำลังบันทึก...', async () => {
      const existing = await dbByIndex('items', 'docId', doc.id);
      let order = existing.length ? Math.max(...existing.map(i => i.order)) + 1 : 0;
      const items = chunks.map(c => ({ id: uid('it'), docId: doc.id, order: order++, label: c.label, text: c.text, plain: '', plainAt: null, read: false, readAt: null }));
      await dbPut('docs', doc);
      await dbPutMany('items', items);
      closeModal();
      toast(`บันทึกแล้ว ${items.length} ส่วน (เก็บในเครื่อง อ่านออฟไลน์ได้)`, 'success');
      navigate('#/doc/' + encodeURIComponent(doc.id));
    });
  },
  'item-edit': async (el) => {
    const it = await dbGet('items', el.dataset.id); if (!it) return;
    openModal(`<div class="row between"><h3>✏️ แก้ไขส่วนนี้</h3><button class="icon-btn" data-action="modal-close">✕</button></div>
      <label class="field"><span>หัวข้อ (เช่น ข้อ ๑๕ / มาตรา ๕๕)</span><input id="edit-label" class="input" value="${esc(it.label)}"></label>
      <label class="field"><span>ข้อความต้นฉบับ</span><textarea id="edit-text" class="input" rows="10">${esc(it.text)}</textarea></label>
      <p class="small muted">ถ้าแก้ข้อความ คำอธิบาย AI เดิมของส่วนนี้จะถูกล้าง เพื่อป้องกันคำอธิบายไม่ตรงกับต้นฉบับ</p>
      <div class="row between mt"><button class="btn btn-danger btn-sm" data-action="item-delete" data-id="${esc(it.id)}">🗑 ลบส่วนนี้</button><button class="btn btn-primary" data-action="item-save" data-id="${esc(it.id)}">💾 บันทึก</button></div>`, { wide: true });
  },
  'item-save': async (el) => {
    const it = await dbGet('items', el.dataset.id); if (!it) return;
    const label = $('#edit-label').value.trim() || it.label, text = $('#edit-text').value;
    if (!text.trim()) { toast('ข้อความว่างไม่ได้', 'warn'); return; }
    if (text !== it.text) { it.plain = ''; it.plainAt = null; }
    it.label = label; it.text = text;
    await dbPut('items', it);
    const doc = await dbGet('docs', it.docId);
    if (doc && it.read) await ensureBaseCard(it, doc);
    closeModal(); replaceItem(it); toast('บันทึกแล้ว', 'success');
  },
  'item-delete': async (el) => {
    const id = el.dataset.id;
    closeModal();
    if (!(await confirmDialog('ลบส่วนนี้และคำถามทบทวนที่เกี่ยวข้อง?', { okText: 'ลบ', danger: true }))) return;
    const it = await dbGet('items', id);
    await dbDelete('items', id);
    for (const c of (await dbAll('cards')).filter(c => c.itemId === id)) await dbDelete('cards', c.id);
    const el2 = document.querySelector(`[data-item="${CSS.escape(id)}"]`); if (el2) el2.remove();
    if (it) refreshDocStats(it.docId);
    refreshBadge(); toast('ลบแล้ว');
  },
  'doc-edit': async (el) => {
    const doc = await dbGet('docs', el.dataset.doc); if (!doc) return;
    openModal(`<div class="row between"><h3>✏️ แก้ไขเอกสาร</h3><button class="icon-btn" data-action="modal-close">✕</button></div>
      <label class="field"><span>ชื่อเรื่อง</span><input id="doc-title" class="input" value="${esc(doc.title)}"></label>
      <label class="field"><span>หมวดหมู่</span><input id="doc-category" class="input" value="${esc(doc.category || '')}"></label>
      <label class="field"><span>ที่มา</span><input id="doc-source" class="input" value="${esc(doc.source || '')}"></label>
      <label class="field"><span>ลำดับการแสดง (เลขน้อยขึ้นก่อน)</span><input id="doc-order" class="input" type="number" value="${esc(doc.order ?? 999)}"></label>
      <div class="row between mt"><button class="btn btn-danger btn-sm" data-action="doc-delete" data-doc="${esc(doc.id)}">🗑 ลบเอกสารนี้ทั้งหมด</button><button class="btn btn-primary" data-action="doc-save" data-doc="${esc(doc.id)}">💾 บันทึก</button></div>`);
  },
  'doc-save': async (el) => {
    const doc = await dbGet('docs', el.dataset.doc); if (!doc) return;
    doc.title = $('#doc-title').value.trim() || doc.title;
    doc.category = $('#doc-category').value.trim();
    doc.source = $('#doc-source').value.trim();
    doc.order = clampNum($('#doc-order').value, -9999, 9999, 999);
    doc.updatedAt = Date.now();
    await dbPut('docs', doc); closeModal(); toast('บันทึกแล้ว', 'success'); router();
  },
  'doc-delete': async (el) => {
    const id = el.dataset.doc;
    closeModal();
    if (!(await confirmDialog('ลบเอกสารนี้ รวมทุกข้อ คำอธิบาย AI และคำถามทบทวนที่เกี่ยวข้อง? (กู้คืนไม่ได้ ถ้าไม่ได้สำรองไว้)', { okText: 'ลบทั้งหมด', danger: true }))) return;
    for (const it of await dbByIndex('items', 'docId', id)) await dbDelete('items', it.id);
    for (const c of await dbByIndex('cards', 'docId', id)) await dbDelete('cards', c.id);
    await dbDelete('docs', id);
    toast('ลบเอกสารแล้ว'); refreshBadge(); navigate('#/library');
  },
  'doc-raw': async (el) => {
    const doc = await dbGet('docs', el.dataset.doc); if (!doc) return;
    const items = (await dbByIndex('items', 'docId', doc.id)).sort((a, b) => a.order - b.order);
    const raw = doc.rawText || items.map(i => i.text).join('\n\n');
    openModal(`<div class="row between"><h3>📜 ต้นฉบับเต็ม</h3><button class="icon-btn" data-action="modal-close">✕</button></div>
      <p class="small muted">${raw.length.toLocaleString()} ตัวอักษร</p><div class="legal-text">${esc(raw)}</div>`, { wide: true });
  },

  /* ----- โหมด 1.1: อธิบายเป็นภาษาคน ----- */
  'item-explain': async (el) => {
    const it = await dbGet('items', el.dataset.id); if (!it) return;
    const doc = await dbGet('docs', it.docId);
    if (it.plain && !(await confirmDialog('มีคำอธิบายบันทึกไว้แล้ว ต้องการให้ AI สร้างใหม่แทนที่หรือไม่? (ใช้โควตา API 1 ครั้ง)', { okText: 'สร้างใหม่' }))) return;
    const btn = document.querySelector(`[data-item="${CSS.escape(it.id)}"] [data-action="item-explain"]`) || el;
    await withBusy('explain-' + it.id, btn, 'AI กำลังอธิบาย...', async () => {
      const { text } = await Gemini.generate(promptExplain(doc, it), { json: true, temperature: 0.4 });
      const out = parseJSONLoose(text);
      const explanation = String(out.explanation || '').trim();
      if (!explanation) throw new AppError('PARSE', 'AI ไม่ได้ส่งคำอธิบายกลับมา กรุณาลองใหม่');
      it.plain = explanation; it.plainAt = Date.now(); it.read = true; it.readAt = it.readAt || Date.now();
      await dbPut('items', it);
      await ensureBaseCard(it, doc);
      await removeUnreviewedCards(c => c.itemId === it.id && c.source === 'ai-explain');
      const n = await saveAICards(out.cards, doc.id, it.id, 'ai-explain');
      replaceItem(it); refreshDocStats(doc.id); refreshBadge();
      toast(`บันทึกคำอธิบายแล้ว${n ? ` + คำถามทบทวน ${n} ข้อ` : ''} (อ่านออฟไลน์ได้)`, 'success');
    });
  },
  'item-read': async (el) => {
    const it = await dbGet('items', el.dataset.id); if (!it) return;
    it.read = !it.read; it.readAt = it.read ? Date.now() : null;
    await dbPut('items', it);
    if (it.read) { const doc = await dbGet('docs', it.docId); if (doc) await ensureBaseCard(it, doc); }
    replaceItem(it); refreshDocStats(it.docId); refreshBadge();
    if (it.read) toast('เพิ่มเข้าคิวทบทวนแล้ว', 'success', 1800);
  },
  'doc-mark-all': async (el) => {
    const doc = await dbGet('docs', el.dataset.doc); if (!doc) return;
    const items = await dbByIndex('items', 'docId', doc.id);
    for (const it of items) { if (!it.read) { it.read = true; it.readAt = Date.now(); await dbPut('items', it); } await ensureBaseCard(it, doc); }
    toast(`ทำเครื่องหมายอ่านแล้ว ${items.length} ส่วน และเพิ่มเข้าคิวทบทวน`, 'success');
    refreshBadge(); router();
  },

    /* ----- โหมด 1.2: สรุปจุดออกสอบ ----- */
  'doc-summary': async (el) => {
    const doc = await dbGet('docs', el.dataset.doc); if (!doc) return;
    const items = (await dbByIndex('items', 'docId', doc.id)).sort((a, b) => a.order - b.order);
    if (!items.length) { toast('เอกสารนี้ยังไม่มีเนื้อหา', 'warn'); return; }
    if (doc.examSummary && !(await confirmDialog('มีสรุปจุดออกสอบบันทึกไว้แล้ว ต้องการสร้างใหม่แทนที่หรือไม่?', { okText: 'สร้างใหม่' }))) return;
    const btn = document.querySelector('[data-action="doc-summary"]') || el;
    await withBusy('sum-' + doc.id, btn, 'AI กำลังสแกนจุดออกสอบ...', async () => {
      let full = items.map(i => `[${i.label}]\n${i.text}`).join('\n\n');
      const truncated = full.length > MAX_SUMMARY_CHARS;
      if (truncated) full = full.slice(0, MAX_SUMMARY_CHARS);
      const { text } = await Gemini.generate(promptSummary(doc, full, truncated), { json: true, temperature: 0.3 });
      const out = parseJSONLoose(text);
      const summary = String(out.summary || '').trim();
      if (!summary) throw new AppError('PARSE', 'AI ไม่ได้ส่งสรุปกลับมา กรุณาลองใหม่');
      doc.examSummary = summary; doc.summaryAt = Date.now();
      await dbPut('docs', doc);
      await removeUnreviewedCards(c => c.docId === doc.id && c.source === 'ai-summary');
      const n = await saveAICards(out.cards, doc.id, null, 'ai-summary');
      const box = $('#doc-summary-box'); if (box) box.innerHTML = summaryBoxHTML(doc);
      refreshDocStats(doc.id); refreshBadge();
      toast(`บันทึกสรุปจุดออกสอบแล้ว${n ? ` + คำถามทบทวน ${n} ข้อ` : ''} (อ่านออฟไลน์ได้)`, 'success');
    });
  },

  /* ----- โหมด 1.3: ทบทวนอัจฉริยะ ----- */
  'review-start': async (el) => {
    const all = el.dataset.mode === 'all';
    const queue = await buildReviewQueue({ practiceAll: all });
    if (!queue.length) { toast(all ? 'ยังไม่มีคำถามทบทวน' : 'ตอนนี้ไม่มีข้อที่ถึงกำหนด ลองกด "ฝึกล่วงหน้า"', 'info'); return; }
    State.review = { active: true, queue, index: 0, stats: { again: 0, hard: 0, good: 0, easy: 0 }, requeued: {} };
    navigate('#/review');
  },
  'review-quit': () => { State.review = null; refreshBadge(); router(); },
  'review-home': () => { State.review = null; router(); },
  'review-popup': async () => {
    const n = (await dbAll('cards')).length;
    if (!n) { toast('ยังไม่มีคำถามทบทวน ให้อ่านเนื้อหาแล้วกด ✅ อ่านแล้ว ก่อน', 'info'); return; }
    await showRecallPopup();
  },
  'card-choose': (el) => {
    const ui = State.cardUI[el.dataset.ctx];
    if (!ui || ui.chosen !== null) return;
    ui.chosen = Number(el.dataset.idx);
    return rerenderCard(el.dataset.ctx);
  },
  'card-reveal': (el) => {
    const ui = State.cardUI[el.dataset.ctx]; if (!ui) return;
    ui.revealed = true;
    return rerenderCard(el.dataset.ctx);
  },
  'card-grade': async (el) => {
    const ctx = el.dataset.ctx, grade = el.dataset.grade;
    const ui = State.cardUI[ctx];
    if (!ui || ui.graded) return;
    ui.graded = true;
    const card = await dbGet('cards', ui.cardId);
    if (card) { schedule(card, grade); await dbPut('cards', card); }
    refreshBadge();
    if (ctx === 'popup') {
      closeModal();
      toast(grade === 'again' ? '🚩 ปักธงแดงแล้ว จะถามซ้ำเร็ว ๆ นี้' : `บันทึกแล้ว · ทบทวนอีกครั้ง${card ? ' ' + relTime(card.due) : ''}`, grade === 'again' ? 'warn' : 'success');
      if (location.hash.startsWith('#/review') && !(State.review && State.review.active)) router();
      return;
    }
    const R = State.review;
    if (!R) return;
    R.stats[grade]++;
    if (grade === 'again' && card) {
      const times = R.requeued[card.id] || 0;
      if (times < 2) { R.requeued[card.id] = times + 1; R.queue.splice(Math.min(R.queue.length, R.index + 4), 0, card.id); }
    }
    R.index++;
    await renderReviewSession();
    window.scrollTo(0, 0);
  },

  /* ----- โหมด 2.1: จำลองสอบ ----- */
  'exam-generate': async (el) => {
    const count = clampNum($('#gen-count').value, 1, 100, 20);
    const perQ = clampNum($('#gen-perq').value, 0.5, 5, 1.2);
    const difficulty = $('#gen-diff').value;
    const title = $('#gen-title').value.trim();
    const docIds = [...document.querySelectorAll('input[name="gen-doc"]:checked')].map(x => x.value);
    const topicIds = [...document.querySelectorAll('input[name="gen-topic"]:checked')].map(x => x.value);
    if (!docIds.length && !topicIds.length) { toast('กรุณาเลือกเนื้อหาหรือหัวข้ออย่างน้อย 1 อย่าง', 'warn'); return; }
    const prog = $('#gen-progress');
    await withBusy('exam-gen', el, 'AI กำลังออกข้อสอบ...', async () => {
      const exam = await generateExam({ count, perQ, docIds, topicIds, difficulty, title }, (done, total) => {
        if (prog && prog.isConnected) prog.innerHTML = `<p class="small muted mt">สร้างแล้ว ${done}/${total} ข้อ (ระบบแบ่งสร้างทีละ 10 ข้อ กรุณาอย่าปิดหน้านี้)</p><div class="progress"><div style="width:${Math.round(done / total * 100)}%"></div></div>`;
      });
      toast(`บันทึกชุดข้อสอบ ${exam.questions.length} ข้อลงเครื่องแล้ว ทำออฟไลน์ได้`, 'success', 4500);
      router();
    });
  },
  'exam-start': async (el) => {
    const id = el.dataset.id;
    const ex = await dbGet('exams', id);
    if (!ex) { toast('ไม่พบชุดข้อสอบ', 'error'); return; }
    const run = getRun();
    if (run && run.examId !== id) {
      if (!(await confirmDialog('มีข้อสอบชุดอื่นทำค้างอยู่ ต้องการทิ้งชุดนั้นแล้วเริ่มชุดนี้หรือไม่?', { okText: 'เริ่มชุดใหม่', danger: true }))) return;
      localStorage.removeItem(LS.examRun);
    }
    if (!getRun()) {
      const now = Date.now();
      saveRun({ examId: id, startedAt: now, endsAt: now + ex.durationMin * MIN, answers: {}, marked: {}, current: 0 });
    }
    navigate(`#/exam/${encodeURIComponent(id)}/run`);
  },
  'exam-discard': async () => {
    if (!(await confirmDialog('ทิ้งข้อสอบที่ทำค้างไว้? คำตอบที่ทำไว้จะหายไป', { okText: 'ทิ้ง', danger: true }))) return;
    localStorage.removeItem(LS.examRun); router();
  },
  'exam-delete': async (el) => {
    const id = el.dataset.id;
    if (!(await confirmDialog('ลบชุดข้อสอบนี้ออกจากเครื่อง? (ประวัติคะแนนยังอยู่ แต่จะดูเฉลยไม่ได้)', { okText: 'ลบ', danger: true }))) return;
    await dbDelete('exams', id);
    const run = getRun(); if (run && run.examId === id) localStorage.removeItem(LS.examRun);
    toast('ลบแล้ว'); router();
  },
  'exam-choose': (el) => {
    const run = getRun(); if (!run) return;
    run.answers[run.current || 0] = Number(el.dataset.idx);
    saveRun(run); renderExamQuestion();
  },
  'exam-go': (el) => {
    const run = getRun(), ex = State.examCache; if (!run || !ex) return;
    run.current = Math.min(ex.questions.length - 1, Math.max(0, Number(el.dataset.to)));
    saveRun(run); renderExamQuestion(); window.scrollTo(0, 0);
  },
  'exam-mark': () => {
    const run = getRun(); if (!run) return;
    const i = run.current || 0;
    if (run.marked[i]) delete run.marked[i]; else run.marked[i] = true;
    saveRun(run); renderExamQuestion();
  },
  'exam-submit': async () => {
    const run = getRun(), ex = State.examCache; if (!run || !ex) return;
    const left = ex.questions.length - Object.keys(run.answers).length;
    const marked = Object.keys(run.marked).length;
    const msg = (left ? `ยังไม่ได้ตอบ ${left} ข้อ` : 'ตอบครบทุกข้อแล้ว') + (marked ? ` · มีข้อที่ทำเครื่องหมายไว้ ${marked} ข้อ` : '') + ' — ยืนยันส่งข้อสอบ?';
    if (!(await confirmDialog(msg, { okText: 'ส่งข้อสอบ' }))) return;
    await submitExam(false);
  },
  'exam-leave': () => navigate('#/exams'),

  /* ----- โหมด 2.2: เฉลยละเอียด ----- */
  'result-filter': (el) => { State.resultFilter = el.dataset.f; return viewResult(State.currentResultId); },
  'q-deepen': async (el) => {
    const examId = el.dataset.exam, idx = Number(el.dataset.idx);
    const ex = await dbGet('exams', examId); if (!ex || !ex.questions[idx]) return;
    await withBusy('deepen-' + examId + '-' + idx, el, 'AI กำลังเขียนเฉลย...', async () => {
      const q = ex.questions[idx];
      const { text } = await Gemini.generate(promptDeepen(q), { json: true, temperature: 0.3 });
      const out = parseJSONLoose(text);
      if (out.why_correct) q.whyCorrect = String(out.why_correct);
      if (Array.isArray(out.why_wrong)) q.whyWrong = q.options.map((_, k) => k === q.answer ? '' : String(out.why_wrong[k] || q.whyWrong[k] || ''));
      if (out.reference) q.reference = String(out.reference);
      if (out.tip) q.tip = String(out.tip);
      await dbPut('exams', ex);
      const att = await dbGet('attempts', State.currentResultId);
      const userAns = att ? att.answers[idx] : null;
      const article = el.closest('article');
      if (article) article.outerHTML = reviewQuestionHTML(q, idx, userAns, examId);
      toast('บันทึกเฉลยละเอียดแล้ว (ดูออฟไลน์ได้)', 'success');
    });
  },

  /* ----- ตั้งค่า ----- */
  'toggle-key': () => { const i = $('#set-key'); if (i) i.type = i.type === 'password' ? 'text' : 'password'; },
  'save-key': () => {
    const k = ($('#set-key').value || '').trim().replace(/\s+/g, '');
    setSetting('apiKey', k);
    setSetting('model', ($('#set-model').value || '').trim() || DEFAULTS.model);
    toast(k ? 'บันทึก API Key ในเครื่องนี้แล้ว' : 'ลบ API Key แล้ว', 'success');
    router();
  },
  'test-key': async (el) => {
    const k = ($('#set-key').value || '').trim().replace(/\s+/g, '');
    if (k) setSetting('apiKey', k);
    setSetting('model', ($('#set-model').value || '').trim() || DEFAULTS.model);
    await withBusy('test-key', el, 'กำลังทดสอบ...', async () => {
      const { model } = await Gemini.generate('ตอบกลับเพียงคำว่า "เชื่อมต่อสำเร็จ"', { temperature: 0 });
      toast(`✓ เชื่อมต่อ AI สำเร็จ (โมเดล ${model})`, 'success', 4500);
    });
    router();
  },
  'sync-now': async (el) => {
    saveAllSettings(true);
    await withBusy('sync', el, 'กำลังซิงก์...', () => syncContent({ silent: false }));
    router();
  },
  'save-settings': () => { saveAllSettings(false); router(); },
  'notify-enable': async () => {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { toast('อุปกรณ์นี้ยังไม่รองรับการแจ้งเตือน (iPhone ต้องติดตั้งแอปลงหน้าจอโฮมก่อน)', 'warn', 6000); return; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('ไม่ได้รับอนุญาตให้แจ้งเตือน เปิดได้ที่การตั้งค่าของมือถือ/เบราว์เซอร์', 'warn', 6000); router(); return; }
    setSetting('notify', '1');
    if (setting('remindEvery') === '0') setSetting('remindEvery', '60');
    const bg = await registerPeriodicSync();
    toast(bg ? 'เปิดแจ้งเตือนแล้ว (รวมถึงตอนปิดแอป ตามที่ระบบอนุญาต)' : 'เปิดแจ้งเตือนแล้ว (ทำงานขณะแอปเปิดอยู่หรือพักอยู่เบื้องหลัง)', 'success', 5000);
    router();
  },
  'notify-disable': async () => { setSetting('notify', '0'); await unregisterPeriodicSync(); toast('ปิดการแจ้งเตือนแล้ว'); router(); },
  'notify-test': async () => {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (!reg) { toast('ยังไม่พร้อม ลองโหลดหน้าใหม่อีกครั้ง', 'warn'); return; }
    await reg.showNotification('🔔 ทดสอบแจ้งเตือน KadiPrep', { body: 'ถ้าเห็นข้อความนี้ แปลว่าการแจ้งเตือนใช้งานได้แล้ว', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'kadi-test', data: { url: './index.html#/review?popup=1' } });
  },
  'backup-export': async () => {
    const data = {};
    for (const s of STORES) data[s] = await dbAll(s);
    const settings = {};
    for (const k of Object.keys(LS)) if (!['apiKey', 'examRun', 'lastPopup'].includes(k)) settings[k] = setting(k);
    const pkg = { format: 'kadiprep-backup', appVersion: APP_VERSION, exportedAt: new Date().toISOString(), data, settings };
    downloadBlob(new Blob([JSON.stringify(pkg)], { type: 'application/json' }), `kadiprep-backup-${dateStamp()}.json`);
    toast('ดาวน์โหลดไฟล์สำรองแล้ว (ไม่มี API Key อยู่ในไฟล์)', 'success');
  },
  'content-export': async () => {
    const [docs, items, cards, exams] = await Promise.all([dbAll('docs'), dbAll('items'), dbAll('cards'), dbAll('exams')]);
    const byDoc = groupBy(items, 'docId');
    const cardsByDoc = groupBy(cards.filter(c => c.source !== 'base' && c.source !== 'exam'), 'docId');
    docs.sort((a, b) => ((a.order ?? 999) - (b.order ?? 999)) || (a.createdAt - b.createdAt));
    const pkg = {
      format: 'kadiprep-content', version: dateStamp(), updatedAt: new Date().toISOString(),
      documents: docs.map(d => ({
        id: d.id, title: d.title, category: d.category || '', source: d.source || '', note: d.note || '', order: d.order ?? 999, examSummary: d.examSummary || '',
        items: (byDoc[d.id] || []).sort((a, b) => a.order - b.order).map(i => ({ id: i.id, order: i.order, label: i.label, text: i.text, plain: i.plain || '' })),
        cards: (cardsByDoc[d.id] || []).map(c => ({ id: c.id, itemId: c.itemId, type: c.type, question: c.question, options: c.options, answer: c.answer, explanation: c.explanation, reference: c.reference, source: c.source }))
      })),
      exams: exams.map(e => ({
        id: e.id, title: e.title, createdAt: e.createdAt, durationMin: e.durationMin,
        questions: e.questions.map(q => ({ id: q.id, question: q.question, options: q.options, answer: q.answer, why_correct: q.whyCorrect, why_wrong: q.whyWrong, reference: q.reference, topic: q.topic, difficulty: q.difficulty, tip: q.tip }))
      }))
    };
    downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }), 'content.json');
    toast('ดาวน์โหลด content.json แล้ว นำไปอัปโหลดทับไฟล์เดิมใน GitHub ได้เลย', 'success', 5000);
  },
  'persist-storage': async () => {
    const ok = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : false;
    toast(ok ? 'ล็อกข้อมูลถาวรแล้ว' : 'เบราว์เซอร์ยังไม่อนุญาต (ติดตั้งแอปลงหน้าจอก่อนจะช่วยได้)', ok ? 'success' : 'warn', 5000);
    router();
  },
  'reset-progress': async () => {
    if (!(await confirmDialog('ล้างประวัติการทบทวนทั้งหมด (คำถามยังอยู่ แต่จะเริ่มนับรอบใหม่)?', { okText: 'ล้างประวัติ', danger: true }))) return;
    const now = Date.now();
    const cards = (await dbAll('cards')).map(c => ({ ...c, due: now, interval: 0, ease: 2.5, reps: 0, lapses: 0, streak: 0, flagged: false, lastReviewed: null, history: [] }));
    await dbPutMany('cards', cards);
    State.review = null; refreshBadge(); toast('ล้างประวัติการทบทวนแล้ว', 'success'); router();
  },
  'reset-all': async () => {
    if (!(await confirmDialog('ล้างข้อมูลทั้งหมดในเครื่องนี้ (เนื้อหา คำอธิบาย AI ประวัติ ข้อสอบ) — API Key จะยังอยู่ แนะนำให้กด "สำรองข้อมูลทั้งหมด" ก่อน', { okText: 'ล้างทั้งหมด', danger: true }))) return;
    for (const s of STORES) await dbClear(s);
    await metaSet('legacyMigrated', true);
    localStorage.removeItem(LS.examRun); localStorage.removeItem(LS.lastPopup);
    State.review = null;
    await loadBundledContent();
    refreshBadge(); toast('ล้างข้อมูลแล้ว และโหลดเนื้อหาเริ่มต้นใหม่', 'success'); navigate('#/library');
  },
  'install-app': async () => {
    const p = State.deferredInstall;
    if (!p) { toast('ใช้เมนูของเบราว์เซอร์ → "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"', 'info', 5000); return; }
    p.prompt(); await p.userChoice.catch(() => null); State.deferredInstall = null; router();
  },
  'check-update': async (el) => {
    if (!navigator.onLine) { toast('ต้องต่ออินเทอร์เน็ตเพื่อตรวจหาอัปเดต', 'warn'); return; }
    await withBusy('update', el, 'กำลังตรวจสอบ...', async () => {
      const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
      if (reg) await reg.update().catch(() => null);
      toast('กำลังโหลดแอปเวอร์ชันล่าสุด...', 'info');
      await sleep(800);
      location.reload();
    });
  }
};

/* ---------- 20) Change / Input handlers ---------- */
const ChangeHandlers = {
  'add-target': (el) => { const box = $('#add-new-fields'); if (box) box.hidden = el.value !== '__new'; },
  'import-file': async (el) => { const f = el.files && el.files[0]; el.value = ''; if (f) await handleImportFile(f); },
  'add-file': async (el) => {
    const f = el.files && el.files[0]; el.value = ''; if (!f) return;
    const text = await f.text();
    if (/\.json$/i.test(f.name) || text.trim().startsWith('{')) { closeModal(); await handleImportFile(f); return; }
    $('#add-text').value = text;
    const t = $('#add-title'); if (t && !t.value.trim()) t.value = f.name.replace(/\.[^.]+$/, '');
    toast(`อ่านไฟล์แล้ว ${text.length.toLocaleString()} ตัวอักษร`, 'success');
  }
};
function saveAllSettings(silent) {
  const get = (id) => document.getElementById(id);
  const texts = [['set-sync', 'syncUrl'], ['set-model', 'model'], ['set-remind', 'remindEvery']];
  for (const [id, k] of texts) {
    const el = get(id); if (!el) continue;
    let v = String(el.value).trim();
    if (k === 'syncUrl' && !v) v = 'content.json';
    if (k === 'model' && !v) v = DEFAULTS.model;
    setSetting(k, v);
  }
  const nums = [['set-session', 'sessionSize', 5, 200, 30], ['set-maxint', 'maxInterval', 1, 90, 21], ['set-cov', 'coverageDays', 1, 14, 2]];
  for (const [id, k, mn, mx, df] of nums) { const el = get(id); if (el) setSetting(k, Math.round(clampNum(el.value, mn, mx, df))); }
  const checks = [['set-autosync', 'autoSync'], ['set-popup', 'popupOnOpen']];
  for (const [id, k] of checks) { const el = get(id); if (el) setSetting(k, el.checked ? '1' : '0'); }
  if (setting('notify') === '1') registerPeriodicSync();
  if (!silent) toast('บันทึกการตั้งค่าแล้ว', 'success');
}
function onLibSearch(el) {
  const q = toArabic(el.value.trim().toLowerCase());
  const res = $('#lib-results'), list = $('#lib-list');
  if (!res || !list) return;
  if (!q) { res.innerHTML = ''; list.hidden = false; return; }
  list.hidden = true;
  const { docs = [], items = [] } = State.libCache || {};
  const dm = Object.fromEntries(docs.map(d => [d.id, d]));
  const hits = [];
  for (const d of docs) {
    if (toArabic(d.title.toLowerCase()).includes(q)) hits.push(`<a class="card search-hit" href="#/doc/${encodeURIComponent(d.id)}"><span class="chip">เอกสาร</span><h3 class="mt">${esc(d.title)}</h3></a>`);
  }
  for (const it of items) {
    if (hits.length >= 40) break;
    const src = it.text, norm = toArabic(src.toLowerCase());
    const i = norm.indexOf(q);
    const labelHit = toArabic(String(it.label).toLowerCase()).includes(q);
    if (i < 0 && !labelHit) continue;
    let snippet;
    if (i >= 0) {
      const s = Math.max(0, i - 50), e = Math.min(src.length, i + q.length + 90);
      snippet = (s ? '…' : '') + esc(src.slice(s, i)) + '<mark>' + esc(src.slice(i, i + q.length)) + '</mark>' + esc(src.slice(i + q.length, e)) + (e < src.length ? '…' : '');
    } else snippet = esc(src.slice(0, 130)) + (src.length > 130 ? '…' : '');
    hits.push(`<a class="card search-hit" href="#/doc/${encodeURIComponent(it.docId)}?item=${encodeURIComponent(it.id)}">
      <div class="small muted">${esc(dm[it.docId] ? dm[it.docId].title : '')}</div><strong>${esc(it.label)}</strong><p class="small">${snippet}</p></a>`);
  }
  res.innerHTML = hits.length ? `<p class="small muted">พบ ${hits.length}${hits.length >= 40 ? '+' : ''} รายการ</p>` + hits.join('') : '<p class="muted center">ไม่พบคำที่ค้นหา</p>';
}

/* ---------- 21) Network status ---------- */
function setNet(mode) {
  const el = $('#net'); if (!el) return;
  if (mode === 'syncing') { el.className = 'pill pill-sync'; el.textContent = '🔄 กำลังซิงก์'; return; }
  if (navigator.onLine) { el.className = 'pill'; el.textContent = '● ออนไลน์'; }
  else { el.className = 'pill pill-off'; el.textContent = '○ ออฟไลน์ · ใช้งานได้'; }
}

/* ---------- 22) Global events ---------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = Actions[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A') e.preventDefault();
  try { await fn(el, e); } catch (err) { handleError(err); }
});
document.addEventListener('change', async (e) => {
  const el = e.target;
  const key = el.dataset ? el.dataset.change : null;
  try {
    if (key && ChangeHandlers[key]) await ChangeHandlers[key](el);
    else if (el.id && el.id.startsWith('set-') && el.id !== 'set-key') saveAllSettings(true);
  } catch (err) { handleError(err); }
});
document.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.input === 'lib-search') onLibSearch(e.target); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isModalOpen()) closeModal(); });
window.addEventListener('hashchange', router);
window.addEventListener('online', () => { setNet(); if (setting('autoSync') === '1') syncContent({ silent: true }); });
window.addEventListener('offline', () => setNet());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refreshBadge(); checkReminder(); } });
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); State.deferredInstall = e; });
window.addEventListener('appinstalled', () => { State.deferredInstall = null; toast('ติดตั้งแอปเรียบร้อย 🎉', 'success'); });

/* ---------- 23) Service Worker & Init ---------- */
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try { State.swReg = await navigator.serviceWorker.register('sw.js'); } catch (e) { console.warn('SW', e); }
  navigator.serviceWorker.addEventListener('message', (e) => {
    const d = e.data || {};
    if (d.type === 'navigate' && d.hash) { if (location.hash === d.hash) router(); else location.hash = d.hash; }
  });
}
async function init() {
  setNet();
  try { await DB.open(); }
  catch (e) {
    $('#view').innerHTML = emptyState('เปิดฐานข้อมูลในเครื่องไม่ได้', esc(e.message || String(e)) + '<br>ถ้าเปิดในโหมดไม่ระบุตัวตน (Private/Incognito) ให้เปิดแบบปกติ');
    return;
  }
  registerSW();
  const hasDocs = (await dbAll('docs')).length > 0;
  if (!hasDocs) await loadBundledContent();
  await migrateLegacy();
  if (!location.hash) history.replaceState(null, '', '#/library');
  await router();
  refreshBadge();
  startReminderLoop();
  if (hasDocs && setting('autoSync') === '1') syncContent({ silent: true });
  try {
    if (navigator.storage && navigator.storage.persisted && !(await navigator.storage.persisted())) navigator.storage.persist().catch(() => {});
  } catch (e) { /* ignore */ }
  if (setting('popupOnOpen') === '1' && !/^#\/exam\/.+\/run/.test(location.hash) && !/popup=1/.test(location.hash)) setTimeout(showRecallPopup, 1500);
}
init();
/* ===== จบไฟล์ app.js ===== */
