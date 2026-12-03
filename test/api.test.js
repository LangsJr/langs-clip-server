'use strict';
/**
 * test/api.test.js — uji end-to-end API Langs Clip dengan pg-mem
 * (emulator Postgres di memori; tanpa butuh Neon/database sungguhan).
 *
 *   npm test
 *
 * Menguji: setup admin sekali-saja, register selalu role user,
 * login salah/benar, akun nonaktif, generate klip wajib login,
 * jadwal, statistik admin, tambah/promote/demote admin, hapus akun,
 * dan penegakan "hanya admin bisa tambah admin" di server.
 */
const assert = require('node:assert/strict');
const { newDb } = require('pg-mem');
const db = require('../lib/db');
const { MIGRATION_SQL, splitStatements } = require('../lib/queries');

let failures = 0;
function check(name, cond) {
  if (cond) { console.log('  ok -', name); }
  else { failures++; console.log('  GAGAL -', name); }
}

async function main() {
  // --- database di memori ---
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  // Adaptor: samakan antarmuka neon ({ query }) dengan pg Pool.
  db.__setClient({ query: async (text, values) => (await pool.query(text, values)).rows });
  for (const sql of splitStatements(MIGRATION_SQL)) await db.dbQuery(sql);
  console.log('migrasi pg-mem ok');

  const app = require('../api/index.js');
  const server = app.listen(0);
  await new Promise((r) => server.on('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  const jar = {};
  async function req(method, path, body, who) {
    const headers = { 'Content-Type': 'application/json' };
    if (who && jar[who]) headers.Cookie = jar[who];
    const res = await fetch(base + path, {
      method, headers, body: body ? JSON.stringify(body) : undefined,
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie && who) jar[who] = setCookie.split(';')[0];
    let data = {};
    try { data = await res.json(); } catch (e) { /* abaikan */ }
    return { status: res.status, data };
  }

  // --- state awal ---
  let r = await req('GET', '/api/auth/state');
  check('state awal: needsSetup true', r.status === 200 && r.data.needsSetup === true);
  r = await req('GET', '/healthz');
  check('healthz ok + db true', r.status === 200 && r.data.db === true);

  // --- setup admin pertama ---
  r = await req('POST', '/api/auth/setup', { name: 'Admin Langs', email: 'admin@langsclip.id', password: 'rahasia-kuat-123' }, 'admin');
  check('setup admin pertama 201 + role admin', r.status === 201 && r.data.user && r.data.user.role === 'admin');
  const adminId = r.data.user && r.data.user.id;
  r = await req('POST', '/api/auth/setup', { name: 'Admin Kedua', email: 'admin2@langsclip.id', password: 'rahasia-kuat-123' }, 'admin2');
  check('setup admin kedua ditolak 409', r.status === 409);
  r = await req('GET', '/api/auth/state', null, 'admin');
  check('state sesudah setup: needsSetup false + user admin', r.status === 200 && r.data.needsSetup === false && r.data.user && r.data.user.role === 'admin');

  // --- register: selalu user, bahkan kalau kirim role admin ---
  r = await req('POST', '/api/auth/register', { name: 'Rina Putri', email: 'rina@demo.id', password: 'user1234', role: 'admin' }, 'rina');
  check('register 201 + role tetap user walau kirim role admin', r.status === 201 && r.data.user && r.data.user.role === 'user');
  const rinaId = r.data.user && r.data.user.id;
  r = await req('POST', '/api/auth/register', { name: 'Rina Lagi', email: 'rina@demo.id', password: 'user1234' }, 'rina2');
  check('register email duplikat 409', r.status === 409);

  // --- login ---
  r = await req('POST', '/api/auth/login', { email: 'rina@demo.id', password: 'salah' });
  check('login kata sandi salah 401', r.status === 401);
  r = await req('POST', '/api/auth/login', { email: 'rina@demo.id', password: 'user1234' }, 'rina');
  check('login benar 200', r.status === 200 && r.data.user.email === 'rina@demo.id');

  // --- generate klip: wajib login ---
  r = await req('POST', '/api/clips/generate', { url: 'https://www.youtube.com/watch?v=podcast-2jam', category: 'podcast', count: 5, duration: '60', layout: 'full', subtitle: 'karaoke' });
  check('generate tanpa login 401', r.status === 401);
  r = await req('POST', '/api/clips/generate', { url: 'https://www.youtube.com/watch?v=podcast-2jam', category: 'podcast', count: 5, duration: '60', layout: 'full', subtitle: 'karaoke' }, 'rina');
  check('generate dengan login 201 + 5 klip', r.status === 201 && r.data.clips && r.data.clips.length === 5);
  check('klip ada skor + kata karaoke', r.data.clips && r.data.clips[0].score >= 74 && Array.isArray(r.data.clips[0].words) && r.data.clips[0].words.length > 0);
  const clipId = r.data.clips && r.data.clips[0].id;
  r = await req('GET', '/api/clips', null, 'rina');
  check('list klip saya 5', r.status === 200 && r.data.clips.length === 5);
  r = await req('POST', '/api/clips/generate', { url: 'bukan-link', category: 'podcast', count: 5 }, 'rina');
  check('generate link tidak valid 400', r.status === 400);

  // --- generate klip: judul klip mengikuti judul video aslinya ---
  // Stub fetch: oEmbed YouTube dibalas metadata palsu, sisanya ke fetch asli.
  const realFetch = global.fetch;
  global.fetch = async (input, init) => {
    const u = String(input);
    if (u.includes('youtube.com/oembed')) {
      return { ok: true, json: async () => ({ title: 'NICO BELLIC KEMBALI.... GTA 6 GAMEPLAY #17', author_name: 'Windah Basudara', thumbnail_url: 'https://i.ytimg.com/vi/mQ7Hd8780zU/hqdefault.jpg' }) };
    }
    return realFetch(input, init);
  };
  r = await req('POST', '/api/clips/generate', { url: 'https://www.youtube.com/live/mQ7Hd8780zU?si=YlFWI5qtkSdEeq76', category: 'gaming', count: 3, duration: '60', layout: 'full', subtitle: 'karaoke' }, 'rina');
  check('generate live YouTube 201 + video meta', r.status === 201 && r.data.video && r.data.video.title === 'NICO BELLIC KEMBALI.... GTA 6 GAMEPLAY #17' && r.data.video.channel === 'Windah Basudara');
  check('judul klip menyebut judul video asli', r.status === 201 && r.data.clips && r.data.clips.length === 3 && r.data.clips.every((c) => /nico bellic|gta 6/i.test(c.t)));
  check('thumbnail klip = thumbnail video asli', r.status === 201 && r.data.clips && r.data.clips.every((c) => typeof c.thumb === 'string' && c.thumb === 'https://i.ytimg.com/vi/mQ7Hd8780zU/hqdefault.jpg'));
  check('klip menyertakan sourceUrl (untuk embed video asli)', r.status === 201 && r.data.clips && r.data.clips.every((c) => typeof c.sourceUrl === 'string' && c.sourceUrl.includes('mQ7Hd8780zU')));
  // oEmbed gagal (404) -> fallback ke bank kategori, tetap 201.
  global.fetch = async (input, init) => {
    if (String(input).includes('youtube.com/oembed')) return { ok: false, status: 404, json: async () => ({}) };
    return realFetch(input, init);
  };
  r = await req('POST', '/api/clips/generate', { url: 'https://www.youtube.com/watch?v=tidakada12345', category: 'gaming', count: 2, duration: '60', layout: 'full', subtitle: 'karaoke' }, 'rina');
  check('oEmbed gagal -> fallback bank, tetap 201', r.status === 201 && r.data.video === null && r.data.clips && r.data.clips.length === 2);
  check('fallback: thumbnail klip null', r.status === 201 && r.data.clips && r.data.clips.every((c) => c.thumb === null));
  global.fetch = realFetch;

  // --- jadwal ---
  r = await req('POST', '/api/schedules', { clipId, platform: 'TikTok', when: new Date(Date.now() + 86400000).toISOString() }, 'rina');
  check('buat jadwal 201', r.status === 201 && r.data.schedule && r.data.schedule.platform === 'TikTok');
  const schedId = r.data.schedule && r.data.schedule.id;
  r = await req('GET', '/api/schedules', null, 'rina');
  check('list jadwal 1', r.status === 200 && r.data.schedules.length === 1);
  r = await req('DELETE', '/api/schedules/' + schedId, null, 'rina');
  check('hapus jadwal 200', r.status === 200);
  r = await req('GET', '/api/schedules', null, 'rina');
  check('list jadwal kosong lagi', r.status === 200 && r.data.schedules.length === 0);

  // --- admin: hanya admin ---
  r = await req('GET', '/api/admin/stats', null, 'rina');
  check('stats sebagai user 403', r.status === 403);
  r = await req('GET', '/api/admin/stats', null, 'admin');
  check('stats sebagai admin 200 + total_users 2', r.status === 200 && r.data.stats && r.data.stats.total_users === 2);
  r = await req('POST', '/api/admin/admins', { name: 'Admin Baru', email: 'adminbaru@langsclip.id', password: 'rahasia-kuat-456' }, 'rina');
  check('tambah admin sebagai user 403', r.status === 403);
  r = await req('POST', '/api/admin/admins', { name: 'Admin Baru', email: 'adminbaru@langsclip.id', password: 'rahasia-kuat-456' }, 'admin');
  check('tambah admin sebagai admin 201', r.status === 201 && r.data.user.role === 'admin');
  const adminBaruId = r.data.user && r.data.user.id;

  // --- promote / demote ---
  r = await req('POST', '/api/admin/users/' + rinaId + '/promote', null, 'admin');
  check('promote user jadi admin 200', r.status === 200);
  r = await req('GET', '/api/admin/users', null, 'admin');
  check('list users 3 akun', r.status === 200 && r.data.users.length === 3);
  r = await req('POST', '/api/admin/users/' + rinaId + '/demote', null, 'admin');
  check('demote kembali jadi user 200', r.status === 200);

  // --- nonaktifkan user: login gagal + sesi lama mati ---
  r = await req('PATCH', '/api/admin/users/' + rinaId + '/status', { status: 'nonaktif' }, 'admin');
  check('nonaktifkan user 200', r.status === 200);
  r = await req('POST', '/api/auth/login', { email: 'rina@demo.id', password: 'user1234' });
  check('login akun nonaktif ditolak', r.status === 403);
  r = await req('GET', '/api/clips', null, 'rina');
  check('sesi lama akun nonaktif 401', r.status === 401);
  r = await req('PATCH', '/api/admin/users/' + rinaId + '/status', { status: 'aktif' }, 'admin');
  check('aktifkan lagi 200', r.status === 200);
  r = await req('POST', '/api/auth/login', { email: 'rina@demo.id', password: 'user1234' }, 'rina');
  check('login lagi setelah diaktifkan 200', r.status === 200);

  // --- proteksi admin ---
  r = await req('PATCH', '/api/admin/users/' + adminBaruId + '/status', { status: 'nonaktif' }, 'admin');
  check('nonaktifkan sesama admin ditolak 403', r.status === 403);
  r = await req('DELETE', '/api/admin/users/' + adminBaruId, null, 'admin');
  check('hapus sesama admin ditolak 403', r.status === 403);
  r = await req('DELETE', '/api/admin/users/' + adminId, null, 'admin');
  check('hapus akun sendiri ditolak 400', r.status === 400);
  r = await req('POST', '/api/admin/users/' + adminBaruId + '/demote', null, 'admin');
  check('demote admin baru 200', r.status === 200);
  r = await req('DELETE', '/api/admin/users/' + adminBaruId, null, 'admin');
  check('hapus mantan admin (kini user) 200', r.status === 200);

  // --- hapus klip + profil ---
  r = await req('DELETE', '/api/clips/' + clipId, null, 'rina');
  check('hapus klip 200', r.status === 200);
  r = await req('GET', '/api/clips', null, 'rina');
  // (5 klip pertama + 3 klip live YouTube + 2 klip fallback = 10, hapus 1 -> 9)
  check('list klip tinggal 9', r.status === 200 && r.data.clips.length === 9);
  r = await req('PATCH', '/api/auth/profile', { name: 'Rina P.', favCategory: 'gaming' }, 'rina');
  check('update profil 200', r.status === 200 && r.data.user.name === 'Rina P.' && r.data.user.favCategory === 'gaming');

  // --- render MP4: wajib login, validasi, 503 kalau worker belum diset ---
  r = await req('POST', '/api/clips/render', { sourceUrl: 'https://www.youtube.com/watch?v=mQ7Hd8780zU', start: 301, duration: 30, layout: 'split' });
  check('render tanpa login 401', r.status === 401);
  r = await req('POST', '/api/clips/render', { sourceUrl: 'https://www.youtube.com/watch?v=mQ7Hd8780zU', start: 301, duration: 30, layout: 'split' }, 'rina');
  check('render tanpa env worker 503', r.status === 503);
  r = await req('POST', '/api/clips/render', { sourceUrl: 'https://example.com/video', start: 10, duration: 30 }, 'rina');
  check('render link bukan YouTube 400', r.status === 400);
  r = await req('POST', '/api/clips/render', { sourceUrl: 'https://www.youtube.com/watch?v=mQ7Hd8780zU', start: 10, duration: 3 }, 'rina');
  check('render durasi < 5 detik 400', r.status === 400);
  // Stub fetch worker: render diterima + status done.
  const savedEnvUrl = process.env.RENDER_WORKER_URL;
  const savedEnvSecret = process.env.RENDER_WORKER_SECRET;
  process.env.RENDER_WORKER_URL = 'https://render.test';
  process.env.RENDER_WORKER_SECRET = 'rahasia-render';
  const realFetch2 = global.fetch;
  global.fetch = async (input, init) => {
    const u = String(input);
    if (u.startsWith('https://render.test/render')) {
      const body = JSON.parse(init.body || '{}');
      if (init.headers && init.headers['x-render-secret'] !== 'rahasia-render') {
        return { ok: false, status: 401, json: async () => ({ ok: false, error: 'Secret render tidak valid.' }) };
      }
      return { ok: true, status: 202, json: async () => ({ ok: true, jobId: 'job-uji-1', status: 'queued' }) };
    }
    if (u.startsWith('https://render.test/jobs/')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, job: { id: 'job-uji-1', status: 'done', progress: 100, downloadUrl: 'https://render.test/files/job-uji-1.mp4', error: null } }) };
    }
    return realFetch2(input, init);
  };
  r = await req('POST', '/api/clips/render', { sourceUrl: 'https://www.youtube.com/watch?v=mQ7Hd8780zU', start: 301, duration: 30, layout: 'split', hook: 'TAKSI KOCAK!' }, 'rina');
  check('render dengan env worker 202 + jobId', r.status === 202 && r.data.jobId === 'job-uji-1');
  r = await req('GET', '/api/clips/render/job-uji-1', null, 'rina');
  check('renderStatus done + downloadUrl', r.status === 200 && r.data.job && r.data.job.status === 'done' && r.data.job.downloadUrl === 'https://render.test/files/job-uji-1.mp4');
  r = await req('GET', '/api/clips/render/id-tidak-valid!', null, 'rina');
  check('renderStatus id tidak valid 400', r.status === 400);
  global.fetch = realFetch2;
  if (savedEnvUrl === undefined) delete process.env.RENDER_WORKER_URL; else process.env.RENDER_WORKER_URL = savedEnvUrl;
  if (savedEnvSecret === undefined) delete process.env.RENDER_WORKER_SECRET; else process.env.RENDER_WORKER_SECRET = savedEnvSecret;

  r = await req('POST', '/api/auth/logout', null, 'rina');
  check('logout 200', r.status === 200);
  r = await req('GET', '/api/clips', null, 'rina');
  check('sesudah logout 401', r.status === 401);

  server.close();
  await pool.end();
  console.log(failures === 0 ? 'SEMUA TES LULUS' : `ADA ${failures} TES GAGAL`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => { console.error('TES ERROR:', e); process.exit(1); });
