'use strict';
/**
 * migrate.js — jalankan migrasi database Langs Clip (Neon Postgres).
 *
 *   DATABASE_URL=postgresql://... node scripts/migrate.js
 *   DATABASE_URL=postgresql://... node scripts/migrate.js --dry-run
 *
 * Membuat tabel users, sessions, clips, schedules (idempotent —
 * aman dijalankan berulang kali). TIDAK membuat akun admin:
 * admin pertama dibuat lewat penyiapan sekali-saja di halaman
 * web (POST /api/auth/setup) setelah deploy.
 */
const { dbQuery, dbAvailable, DbUnavailable } = require('../lib/db');
const { MIGRATION_SQL, splitStatements } = require('../lib/queries');

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  if (!dbAvailable()) {
    throw new DbUnavailable('DATABASE_URL kosong — isi dulu connection string Neon Postgres.');
  }
  const statements = splitStatements(MIGRATION_SQL);
  console.log(`Migrasi Langs Clip: ${statements.length} statement${dryRun ? ' (DRY RUN — tidak dieksekusi)' : ''}`);
  for (const sql of statements) {
    console.log(' -', sql.replace(/\s+/g, ' ').slice(0, 100) + (sql.length > 100 ? '…' : ''));
    if (!dryRun) await dbQuery(sql);
  }
  if (dryRun) {
    console.log('Dry run selesai — tidak ada perubahan di database.');
    return;
  }
  const tables = await dbQuery(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users','sessions','clips','schedules') ORDER BY table_name"
  );
  console.log('Tabel sekarang:', tables.map((t) => t.table_name).join(', '));
  const admins = await dbQuery("SELECT COUNT(*)::int AS n FROM users WHERE role = 'admin'");
  console.log('Jumlah admin:', admins[0].n, admins[0].n === 0 ? '(buat admin pertama lewat penyiapan sekali-saja di halaman web)' : '');
  console.log('Migrasi selesai.');
}

main().catch((e) => {
  console.error('Migrasi GAGAL:', e.message);
  process.exit(1);
});
