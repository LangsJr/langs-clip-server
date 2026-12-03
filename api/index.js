'use strict';
/**
 * api/index.js — Langs Clip server-backed (Express, Vercel serverless).
 *
 * Satu file ini melayani:
 *  - file statis dari public/ (landing page + clipper + dashboard)
 *  - API JSON di /api/* — semua aksi akun & klip dicek di server
 *
 * Aturan keamanan yang ditegakkan DI SERVER (bukan cuma di tampilan):
 *  - pendaftaran publik SELALU membuat role "user" — tidak ada cara
 *    mendaftar sebagai admin dari klien;
 *  - admin baru hanya bisa dibuat oleh admin yang sudah masuk
 *    (POST /api/admin/admins atau promote), dicek dari sesi server;
 *  - membuat klip & jadwal wajib masuk akun terdaftar;
 *  - kata sandi diperiksa di server (PBKDF2) — hash TIDAK PERNAH
 *    dikirim ke klien; tidak ada kredensial demo di mana pun.
 *
 * Database: Neon Postgres lewat env DATABASE_URL (lib/db.js).
 * Tanpa DATABASE_URL, halaman tetap tampil tapi semua endpoint API
 * menjawab 503 dengan pesan yang jelas.
 *
 * Dijalankan lokal dengan `node api/index.js` (port 3000) atau
 * sebagai serverless function di Vercel (module.exports = app).
 */
const path = require('path');
const express = require('express');
const { dbQuery, dbOne, dbAvailable, DbUnavailable } = require('../lib/db');
const auth = require('../lib/auth');
const { buildClips, fetchVideoMeta } = require('../lib/clips');
const { CATEGORIES, LAYOUTS, SUBTITLES, DURATIONS, PLATFORMS } = require('../lib/queries');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be|twitch\.tv|drive\.google\.com)\/.+/i;

function fail(res, status, message) {
  return res.status(status).json({ ok: false, error: message });
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    favCategory: u.fav_category || u.favCategory || 'podcast',
    createdAt: u.created_at || u.createdAt || null,
  };
}

function clipRow(c) {
  let words = [];
  try { words = JSON.parse(c.words || '[]'); } catch (e) { words = []; }
  return {
    id: c.id,
    t: c.title,
    d: c.description,
    tags: c.tags || '',
    cap: c.caption || '',
    words,
    start: c.start_at || '',
    score: c.score,
    dur: c.duration_sec,
    category: c.category,
    layout: c.layout,
    subtitle: c.subtitle,
    sourceUrl: c.source_url,
    createdAt: c.created_at,
  };
}

function scheduleRow(s, clipTitle) {
  return {
    id: s.id,
    clipId: s.clip_id,
    title: clipTitle || '',
    platform: s.platform,
    when: s.scheduled_at,
    createdAt: s.created_at,
  };
}

async function createSession(userId) {
  const token = auth.newSessionToken();
  const expires = auth.sessionExpiry();
  await dbQuery(
    'INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)',
    [token, userId, expires.toISOString()]
  );
  return token;
}

async function loadSessionUser(req) {
  const token = auth.sessionTokenFromRequest(req);
  if (!token) return null;
  const row = await dbOne(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = $1 AND s.expires_at > now() AND u.status = 'aktif'`,
    [token]
  );
  return row || null;
}

function requireAuth(handler) {
  return async (req, res, next) => {
    try {
      const user = await loadSessionUser(req);
      if (!user) return fail(res, 401, 'Masuk dulu untuk memakai fitur ini.');
      req.user = user;
      return handler(req, res, next);
    } catch (e) { return next(e); }
  };
}

function requireAdmin(handler) {
  return requireAuth(async (req, res, next) => {
    if (req.user.role !== 'admin') {
      return fail(res, 403, 'Aksi ini hanya boleh dilakukan oleh admin.');
    }
    return handler(req, res, next);
  });
}

function validName(name) {
  return typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 80;
}

function validPassword(pw) {
  return typeof pw === 'string' && pw.length >= 6 && pw.length <= 128;
}

// ------------------------------------------------------------------ health
app.get('/healthz', (req, res) => {
  res.json({ ok: true, db: dbAvailable() });
});

// ------------------------------------------------------- auth state / setup
app.get('/api/auth/state', async (req, res, next) => {
  try {
    const adminRow = await dbOne("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'");
    const user = await loadSessionUser(req);
    res.json({ ok: true, needsSetup: adminRow.n === 0, user: publicUser(user) });
  } catch (e) { next(e); }
});

app.post('/api/auth/setup', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!validName(name)) return fail(res, 400, 'Isi nama kamu dulu ya (minimal 2 huruf).');
    if (!EMAIL_RE.test(String(email || ''))) return fail(res, 400, 'Format email-nya belum benar. Contoh: nama@email.id');
    if (!validPassword(password)) return fail(res, 400, 'Kata sandi minimal 6 karakter ya.');
    const adminRow = await dbOne("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'");
    if (adminRow.n > 0) return fail(res, 409, 'Akun admin pertama sudah dibuat. Minta admin yang sudah ada untuk menambahkan admin baru.');
    const existing = await dbOne('SELECT id FROM users WHERE email = $1', [String(email).toLowerCase()]);
    if (existing) return fail(res, 409, 'Email ini sudah terdaftar. Langsung masuk aja.');
    const id = auth.newId();
    await dbQuery(
      "INSERT INTO users (id, name, email, password_hash, role, status, fav_category) VALUES ($1, $2, $3, $4, 'admin', 'aktif', 'podcast')",
      [id, name.trim(), String(email).toLowerCase(), auth.hashPassword(password)]
    );
    const user = await dbOne('SELECT * FROM users WHERE id = $1', [id]);
    const token = await createSession(id);
    auth.setSessionCookie(res, token);
    res.status(201).json({ ok: true, user: publicUser(user) });
  } catch (e) { next(e); }
});

// ------------------------------------------------------------- register/login
app.post('/api/auth/register', async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!validName(name)) return fail(res, 400, 'Isi nama kamu dulu ya (minimal 2 huruf).');
    if (!EMAIL_RE.test(String(email || ''))) return fail(res, 400, 'Format email-nya belum benar. Contoh: nama@email.id');
    if (!validPassword(password)) return fail(res, 400, 'Kata sandi minimal 6 karakter ya.');
    const existing = await dbOne('SELECT id FROM users WHERE email = $1', [String(email).toLowerCase()]);
    if (existing) return fail(res, 409, 'Email ini sudah terdaftar. Langsung masuk aja.');
    const id = auth.newId();
    // Pendaftaran publik SELALU role "user". Tidak ada parameter role dari klien.
    await dbQuery(
      "INSERT INTO users (id, name, email, password_hash, role, status, fav_category) VALUES ($1, $2, $3, $4, 'user', 'aktif', 'podcast')",
      [id, name.trim(), String(email).toLowerCase(), auth.hashPassword(password)]
    );
    const user = await dbOne('SELECT * FROM users WHERE id = $1', [id]);
    const token = await createSession(id);
    auth.setSessionCookie(res, token);
    res.status(201).json({ ok: true, user: publicUser(user) });
  } catch (e) { next(e); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const user = await dbOne('SELECT * FROM users WHERE email = $1', [String(email || '').toLowerCase()]);
    if (!user) return fail(res, 401, 'Email ini belum terdaftar. Daftar dulu yuk, gratis.');
    if (!auth.verifyPassword(String(password || ''), user.password_hash)) {
      return fail(res, 401, 'Kata sandinya salah. Coba lagi ya.');
    }
    if (user.status !== 'aktif') {
      return fail(res, 403, 'Akun ini sedang nonaktif. Hubungi admin Langs Clip untuk mengaktifkannya lagi.');
    }
    const token = await createSession(user.id);
    auth.setSessionCookie(res, token);
    res.json({ ok: true, user: publicUser(user) });
  } catch (e) { next(e); }
});

app.post('/api/auth/logout', async (req, res, next) => {
  try {
    const token = auth.sessionTokenFromRequest(req);
    if (token) await dbQuery('DELETE FROM sessions WHERE token = $1', [token]);
    auth.clearSessionCookie(res);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

app.patch('/api/auth/profile', requireAuth(async (req, res, next) => {
  try {
    const { name, favCategory } = req.body || {};
    if (!validName(name)) return fail(res, 400, 'Isi nama kamu dulu ya (minimal 2 huruf).');
    if (favCategory && !CATEGORIES.includes(favCategory)) return fail(res, 400, 'Kategori favorit tidak dikenal.');
    await dbQuery(
      'UPDATE users SET name = $1, fav_category = $2 WHERE id = $3',
      [name.trim(), favCategory || req.user.fav_category, req.user.id]
    );
    const user = await dbOne('SELECT * FROM users WHERE id = $1', [req.user.id]);
    res.json({ ok: true, user: publicUser(user) });
  } catch (e) { next(e); }
}));

// -------------------------------------------------------------------- clips
app.post('/api/clips/generate', requireAuth(async (req, res, next) => {
  try {
    const { url, category, count, duration, layout, subtitle } = req.body || {};
    if (!URL_RE.test(String(url || ''))) return fail(res, 400, 'Link-nya belum valid — tempel link YouTube, Twitch, atau Google Drive dulu ya.');
    if (!CATEGORIES.includes(category)) return fail(res, 400, 'Kategori tidak dikenal.');
    const n = Math.min(10, Math.max(1, parseInt(count, 10) || 5));
    const dur = DURATIONS.includes(String(duration)) ? String(duration) : '60';
    const lay = LAYOUTS.includes(layout) ? layout : 'full';
    const sub = SUBTITLES.includes(subtitle) ? subtitle : 'karaoke';
    // Ambil judul + channel video aslinya (YouTube oEmbed, tanpa API key).
    // Gagal = null, lalu klip dibuat dari bank kategori seperti sebelumnya.
    const meta = await fetchVideoMeta(String(url).trim());
    const drafts = buildClips({ url: String(url).trim(), category, count: n, duration: dur, videoTitle: meta && meta.title, videoChannel: meta && meta.channel });
    const saved = [];
    for (const d of drafts) {
      const id = auth.newId();
      await dbQuery(
        `INSERT INTO clips (id, user_id, source_url, category, layout, subtitle, title, description, tags, caption, words, start_at, score, duration_sec)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [id, req.user.id, String(url).trim(), category, lay, sub, d.title, d.description, d.tags, d.caption, JSON.stringify(d.words), d.startAt, d.score, d.durationSec]
      );
      saved.push({ id, t: d.title, d: d.description, tags: d.tags, cap: d.caption, words: d.words, start: d.startAt, score: d.score, dur: d.durationSec, category, layout: lay, subtitle: sub, thumb: meta && meta.thumbnail ? meta.thumbnail : null, sourceUrl: String(url).trim() });
    }
    res.status(201).json({ ok: true, video: meta || null, clips: saved });
  } catch (e) { next(e); }
}));

app.get('/api/clips', requireAuth(async (req, res, next) => {
  try {
    const rows = await dbQuery(
      'SELECT * FROM clips WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100',
      [req.user.id]
    );
    res.json({ ok: true, clips: rows.map(clipRow) });
  } catch (e) { next(e); }
}));

app.delete('/api/clips/:id', requireAuth(async (req, res, next) => {
  try {
    await dbQuery('DELETE FROM clips WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

// ------------------------------------------------------------- render MP4
// Render MP4 sungguhan lewat worker di VPS (ffmpeg + yt-dlp).
// Env dibaca per request (bukan saat load) supaya bisa dites.
function renderWorkerConfig() {
  return {
    url: (process.env.RENDER_WORKER_URL || '').replace(/\/+$/, ''),
    secret: process.env.RENDER_WORKER_SECRET || '',
  };
}
const YT_RENDER_ID_RE = /(?:youtube\.com\/(?:watch\?[^#]*v=|live\/|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
function parseRenderStart(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const t = value.trim();
    if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
    const parts = t.split(':').map(Number);
    if (parts.length >= 2 && parts.length <= 3 && parts.every((p) => Number.isFinite(p) && p >= 0)) {
      return parts.reduce((acc, p) => acc * 60 + p, 0);
    }
  }
  return null;
}
function renderWorkerFetch(path, opts) {
  const cfg = renderWorkerConfig();
  return fetch(cfg.url + path, {
    ...(opts || {}),
    headers: { 'Content-Type': 'application/json', 'x-render-secret': cfg.secret, ...((opts && opts.headers) || {}) },
    signal: AbortSignal.timeout(15000),
  });
}

app.post('/api/clips/render', requireAuth(async (req, res, next) => {
  try {
    const { sourceUrl, start, duration, layout, hook } = req.body || {};
    if (!YT_RENDER_ID_RE.test(String(sourceUrl || ''))) return fail(res, 400, 'Link YouTube tidak valid — render MP4 hanya dari link YouTube.');
    const startSecs = parseRenderStart(start);
    if (startSecs === null || startSecs < 0 || startSecs > 86400) return fail(res, 400, 'Menit awal klip belum benar.');
    const dur = duration === undefined ? 30 : Math.round(Number(duration));
    if (!Number.isFinite(dur) || dur < 5 || dur > 120) return fail(res, 400, 'Durasi klip harus 5 sampai 120 detik.');
    const lay = layout === undefined ? 'split' : layout;
    if (!['split', 'full'].includes(lay)) return fail(res, 400, 'Layout tidak dikenal.');
    const hookText = (typeof hook === 'string' && hook.trim()) ? hook.trim().slice(0, 60) : null;
    const cfg = renderWorkerConfig();
    if (!cfg.url || !cfg.secret) return fail(res, 503, 'Render MP4 belum dikonfigurasi di server — hubungi admin.');
    let wres;
    try {
      wres = await renderWorkerFetch('/render', { method: 'POST', body: JSON.stringify({ sourceUrl: String(sourceUrl).trim(), start: startSecs, duration: dur, layout: lay, hook: hookText }) });
    } catch (e) {
      return fail(res, 502, 'Worker render tidak bisa dihubungi. Coba lagi sebentar lagi.');
    }
    const wdata = await wres.json().catch(() => ({}));
    if (!wres.ok) return fail(res, wres.status === 401 ? 502 : (wres.status || 502), (wdata && wdata.error) || 'Worker render menolak permintaan.');
    res.status(202).json({ ok: true, jobId: wdata.jobId, status: wdata.status || 'queued' });
  } catch (e) { next(e); }
}));

app.get('/api/clips/render/:id', requireAuth(async (req, res, next) => {
  try {
    const id = req.params.id;
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/.test(id)) return fail(res, 400, 'ID render tidak valid.');
    const cfg = renderWorkerConfig();
    if (!cfg.url || !cfg.secret) return fail(res, 503, 'Render MP4 belum dikonfigurasi di server — hubungi admin.');
    let wres;
    try {
      wres = await renderWorkerFetch('/jobs/' + encodeURIComponent(id));
    } catch (e) {
      return fail(res, 502, 'Worker render tidak bisa dihubungi. Coba lagi sebentar lagi.');
    }
    const wdata = await wres.json().catch(() => ({}));
    if (!wres.ok) return fail(res, wres.status === 404 ? 404 : (wres.status || 502), (wdata && wdata.error) || 'Status render tidak bisa dibaca.');
    const job = wdata.job || {};
    res.json({ ok: true, job: { id: job.id, status: job.status, progress: job.progress, downloadUrl: job.downloadUrl || null, error: job.error || null } });
  } catch (e) { next(e); }
}));

// ---------------------------------------------------------------- schedules
app.post('/api/schedules', requireAuth(async (req, res, next) => {
  try {
    const { clipId, platform, when } = req.body || {};
    if (!PLATFORMS.includes(platform)) return fail(res, 400, 'Platform tidak dikenal.');
    const whenDate = new Date(when);
    if (isNaN(whenDate.getTime())) return fail(res, 400, 'Waktu posting belum benar.');
    const clip = await dbOne('SELECT id, title FROM clips WHERE id = $1 AND user_id = $2', [clipId, req.user.id]);
    if (!clip) return fail(res, 404, 'Klip tidak ditemukan.');
    const id = auth.newId();
    await dbQuery(
      'INSERT INTO schedules (id, user_id, clip_id, platform, scheduled_at) VALUES ($1, $2, $3, $4, $5)',
      [id, req.user.id, clipId, platform, whenDate.toISOString()]
    );
    res.status(201).json({ ok: true, schedule: { id, clipId, title: clip.title, platform, when: whenDate.toISOString() } });
  } catch (e) { next(e); }
}));

app.get('/api/schedules', requireAuth(async (req, res, next) => {
  try {
    const rows = await dbQuery(
      `SELECT s.*, c.title AS clip_title FROM schedules s
       LEFT JOIN clips c ON c.id = s.clip_id
       WHERE s.user_id = $1 ORDER BY s.scheduled_at ASC`,
      [req.user.id]
    );
    res.json({ ok: true, schedules: rows.map((s) => scheduleRow(s, s.clip_title)) });
  } catch (e) { next(e); }
}));

app.delete('/api/schedules/:id', requireAuth(async (req, res, next) => {
  try {
    await dbQuery('DELETE FROM schedules WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

// -------------------------------------------------------------------- admin
app.get('/api/admin/stats', requireAdmin(async (req, res, next) => {
  try {
    const totals = await dbOne(
      `SELECT
         (SELECT COUNT(*)::int FROM users) AS total_users,
         (SELECT COUNT(*)::int FROM users WHERE status = 'aktif') AS active_users,
         (SELECT COUNT(*)::int FROM users WHERE role = 'admin') AS total_admins,
         (SELECT COUNT(*)::int FROM clips) AS total_clips,
         (SELECT COUNT(*)::int FROM schedules) AS total_schedules`
    );
    // Normalisasi ke angka (beberapa driver mengembalikan count sebagai string).
    const stats = {};
    for (const k of ['total_users', 'active_users', 'total_admins', 'total_clips', 'total_schedules']) {
      stats[k] = Number(totals[k]) || 0;
    }
    const recent = await dbQuery(
      `SELECT c.id, c.title, c.score, c.created_at, u.name AS user_name
       FROM clips c JOIN users u ON u.id = c.user_id
       ORDER BY c.created_at DESC LIMIT 10`
    );
    res.json({ ok: true, stats, recentClips: recent });
  } catch (e) { next(e); }
}));

app.get('/api/admin/users', requireAdmin(async (req, res, next) => {
  try {
    const users = await dbQuery(
      'SELECT id, name, email, role, status, fav_category, created_at FROM users ORDER BY created_at ASC'
    );
    const clipCounts = await dbQuery('SELECT user_id, COUNT(*)::int AS n FROM clips GROUP BY user_id');
    const schedCounts = await dbQuery('SELECT user_id, COUNT(*)::int AS n FROM schedules GROUP BY user_id');
    const clipMap = {};
    const schedMap = {};
    for (const r of clipCounts) clipMap[r.user_id] = Number(r.n) || 0;
    for (const r of schedCounts) schedMap[r.user_id] = Number(r.n) || 0;
    res.json({
      ok: true,
      users: users.map((u) => ({
        ...publicUser(u),
        clipCount: clipMap[u.id] || 0,
        scheduleCount: schedMap[u.id] || 0,
      })),
    });
  } catch (e) { next(e); }
}));

app.post('/api/admin/admins', requireAdmin(async (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (!validName(name)) return fail(res, 400, 'Isi nama admin dulu ya (minimal 2 huruf).');
    if (!EMAIL_RE.test(String(email || ''))) return fail(res, 400, 'Format email-nya belum benar.');
    if (!validPassword(password)) return fail(res, 400, 'Kata sandi minimal 6 karakter ya.');
    const existing = await dbOne('SELECT id FROM users WHERE email = $1', [String(email).toLowerCase()]);
    if (existing) return fail(res, 409, 'Email ini sudah terdaftar.');
    const id = auth.newId();
    await dbQuery(
      "INSERT INTO users (id, name, email, password_hash, role, status, fav_category) VALUES ($1, $2, $3, $4, 'admin', 'aktif', 'podcast')",
      [id, name.trim(), String(email).toLowerCase(), auth.hashPassword(password)]
    );
    const user = await dbOne('SELECT * FROM users WHERE id = $1', [id]);
    res.status(201).json({ ok: true, user: publicUser(user) });
  } catch (e) { next(e); }
}));

app.post('/api/admin/users/:id/promote', requireAdmin(async (req, res, next) => {
  try {
    const target = await dbOne('SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (!target) return fail(res, 404, 'Akun tidak ditemukan.');
    if (target.role === 'admin') return fail(res, 400, 'Akun ini sudah admin.');
    await dbQuery("UPDATE users SET role = 'admin' WHERE id = $1", [target.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

app.post('/api/admin/users/:id/demote', requireAdmin(async (req, res, next) => {
  try {
    const target = await dbOne('SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (!target) return fail(res, 404, 'Akun tidak ditemukan.');
    if (target.role !== 'admin') return fail(res, 400, 'Akun ini bukan admin.');
    if (target.id === req.user.id) return fail(res, 400, 'Kamu tidak bisa mencabut peran admin dari akunmu sendiri.');
    const admins = await dbOne("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'");
    if (admins.n <= 1) return fail(res, 400, 'Tidak bisa — harus ada minimal satu admin.');
    await dbQuery("UPDATE users SET role = 'user' WHERE id = $1", [target.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

app.patch('/api/admin/users/:id/status', requireAdmin(async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!['aktif', 'nonaktif'].includes(status)) return fail(res, 400, 'Status tidak dikenal.');
    const target = await dbOne('SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (!target) return fail(res, 404, 'Akun tidak ditemukan.');
    if (target.role === 'admin') return fail(res, 403, 'Akun admin tidak bisa diubah dari sini.');
    await dbQuery('UPDATE users SET status = $1 WHERE id = $2', [status, target.id]);
    if (status === 'nonaktif') {
      // Cabut semua sesi akun yang dinonaktifkan — langsung tidak bisa masuk lagi.
      await dbQuery('DELETE FROM sessions WHERE user_id = $1', [target.id]);
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

app.delete('/api/admin/users/:id', requireAdmin(async (req, res, next) => {
  try {
    const target = await dbOne('SELECT * FROM users WHERE id = $1', [req.params.id]);
    if (!target) return fail(res, 404, 'Akun tidak ditemukan.');
    if (target.id === req.user.id) return fail(res, 400, 'Kamu tidak bisa menghapus akunmu sendiri.');
    if (target.role === 'admin') return fail(res, 403, 'Akun admin tidak bisa dihapus dari sini.');
    await dbQuery('DELETE FROM users WHERE id = $1', [target.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}));

// ------------------------------------------------------- static + fallback
// index.html TIDAK boleh di-cache lama: isinya kode aplikasi yang
// sering berubah — HP yang menyimpan versi lama akan tetap melihat
// bug yang sudah diperbaiki (pernah terjadi: modal lama dengan
// timer 0:00/0:45 dan pratinjau palsu).
app.use(express.static(PUBLIC_DIR, { maxAge: '1h', setHeaders: (res, p) => { if (p.endsWith('index.html')) res.set('Cache-Control', 'no-store'); } }));
app.use('/api', (req, res) => fail(res, 404, 'Endpoint API tidak ditemukan.'));
app.use((req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// ------------------------------------------------------------------- errors
app.use((err, req, res, next) => {
  if (err && err.name === 'DbUnavailable') {
    return fail(res, 503, 'Database belum diatur. Admin: isi DATABASE_URL di environment Vercel, lalu jalankan migrasi.');
  }
  // Duplikat email (unique violation) — jawab 409, bukan 500.
  if (err && (err.code === '23505' || /duplicate key/i.test(String(err.message || '')))) {
    return fail(res, 409, 'Email ini sudah terdaftar. Langsung masuk aja.');
  }
  console.error(err);
  return fail(res, 500, 'Terjadi kesalahan di server. Coba lagi sebentar lagi.');
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Langs Clip server jalan di http://localhost:${port} (db: ${dbAvailable() ? 'terhubung' : 'BELUM DIATUR — isi DATABASE_URL'})`);
  });
}

module.exports = app;
