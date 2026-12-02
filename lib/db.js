'use strict';
/**
 * db.js — akses database Langs Clip (Neon Postgres, serverless).
 *
 * Driver @neondatabase/serverless memakai HTTP, bukan koneksi TCP
 * persisten — cocok untuk Vercel serverless yang tidak mempertahankan
 * koneksi antar-invokasi. SQLite file DITOLAK: filesystem Vercel
 * bersifat ephemeral, data akan hilang tiap deploy/instansi baru.
 * Penyimpanan di memori juga ditolak karena alasan yang sama.
 *
 * Semua akses lewat env var DATABASE_URL — tidak ada URL/kredensial
 * yang di-hardcode di repo. Kalau DATABASE_URL tidak ada, semua
 * fungsi DB melempar DbUnavailable dan endpoint API menjawab 503.
 *
 * __setClient() hanya dipakai test lokal (pg-mem); tidak dipakai
 * di production.
 */
const { neon } = require('@neondatabase/serverless');

let cachedSql = null;
let injected = null;

class DbUnavailable extends Error {
  constructor(message) {
    super(message || 'Database belum diatur (DATABASE_URL kosong).');
    this.name = 'DbUnavailable';
    this.status = 503;
  }
}

function dbAvailable() {
  return Boolean(injected || process.env.DATABASE_URL);
}

function getSql() {
  if (injected) return injected;
  if (!process.env.DATABASE_URL) return null;
  if (!cachedSql) cachedSql = neon(process.env.DATABASE_URL);
  return cachedSql;
}

/**
 * Jalankan satu query berparameter. Mengembalikan array baris.
 * Semua nilai lewat placeholder $1, $2, ... — JANGAN pernah
 * menempelkan input user ke string SQL.
 */
async function dbQuery(text, values) {
  const sql = getSql();
  if (!sql) throw new DbUnavailable();
  return sql.query(text, values || []);
}

async function dbOne(text, values) {
  const rows = await dbQuery(text, values);
  return rows[0] || null;
}

function __setClient(client) { injected = client; }

module.exports = { dbQuery, dbOne, dbAvailable, DbUnavailable, __setClient };
