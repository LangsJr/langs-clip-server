# Langs Clip — Server-Backed (Vercel + Neon Postgres)

Potong video panjang jadi klip viral — landing page + clipper + akun
pengguna & admin, semuanya dicek di **server**. Tanpa kredit, tanpa
berlangganan, tanpa mode demo.

> **Penting:** versi ini TIDAK BISA jalan sebagai situs statis. Kalau
> di-deploy tanpa database, halaman tetap tampil tapi semua fitur akun
> & klip menjawab 503. Ikuti `DEPLOY.md` untuk memasang database dulu.

## Yang sudah diterapkan (di server, bukan cuma di tampilan)

- **Akun tersimpan di Neon Postgres**, kata sandi di-hash PBKDF2
  (100.000 iterasi, sha256). Hash TIDAK PERNAH dikirim ke klien.
- **Sesi token** (cookie HttpOnly `lc_session`, 30 hari), dicek di
  server pada setiap aksi.
- **Buat klip wajib masuk akun terdaftar** — pengunjung yang belum
  masuk diarahkan ke form Masuk/Daftar.
- **Pendaftaran publik SELALU membuat role `user`** — tidak ada cara
  mendaftar sebagai admin dari klien.
- **Hanya admin yang bisa menambahkan admin** — lewat form Tambah
  Admin di dashboard admin atau tombol "Jadikan Admin", keduanya
  dicek ulang di server (`requireAdmin`).
- **Admin pertama** dibuat lewat penyiapan sekali-saja di halaman
  web (`POST /api/auth/setup`) — setelah ada satu admin, endpoint
  itu menolak selamanya.
- Admin bisa mengaktifkan / menonaktifkan / menghapus pengguna.
  Akun yang dinonaktifkan langsung tidak bisa masuk dan semua
  sesinya dicabut. Akun admin tidak bisa diubah/dihapus dari
  dashboard (kecuali demote admin lain, dengan penjaga "minimal
  satu admin").
- Tidak ada kredensial demo di mana pun di halaman publik.

## Struktur

```
api/index.js        Express app (statis + API /api/*)
lib/db.js           Neon Postgres (DATABASE_URL)
lib/auth.js         PBKDF2 + sesi (cookie HttpOnly)
lib/clips.js        Bank judul + pembuatan klip draft di server
lib/queries.js      SQL migrasi + daftar enum
scripts/migrate.js  Jalankan migrasi tabel
public/index.html   Landing page + clipper + dashboard
test/api.test.js    Tes API end-to-end (pg-mem, tanpa database)
vercel.json         Semua request diarahkan ke api/index.js
```

## Endpoint API

| Endpoint | Aksi |
|---|---|
| `GET /healthz` | Cek hidup + status database |
| `GET /api/auth/state` | Apakah butuh setup admin + user yang masuk |
| `POST /api/auth/setup` | Buat admin pertama (sekali saja) |
| `POST /api/auth/register` | Daftar pengguna (selalu role user) |
| `POST /api/auth/login` | Masuk (cookie sesi) |
| `POST /api/auth/logout` | Keluar |
| `PATCH /api/auth/profile` | Ubah nama & kategori favorit |
| `POST /api/clips/generate` | Buat klip draft (wajib login) |
| `GET /api/clips` | Riwayat klip saya |
| `DELETE /api/clips/:id` | Hapus klip saya |
| `POST /api/schedules` | Jadwalkan posting klip |
| `GET /api/schedules` | Daftar jadwal saya |
| `DELETE /api/schedules/:id` | Batalkan jadwal |
| `GET /api/admin/stats` | Statistik platform (admin) |
| `GET /api/admin/users` | Daftar pengguna (admin) |
| `POST /api/admin/admins` | Tambah admin (admin) |
| `POST /api/admin/users/:id/promote` | Jadikan admin (admin) |
| `POST /api/admin/users/:id/demote` | Cabut admin (admin) |
| `PATCH /api/admin/users/:id/status` | Aktif/nonaktif (admin) |
| `DELETE /api/admin/users/:id` | Hapus pengguna (admin) |

## Tes lokal (tanpa database)

```bash
npm install
npm test        # 37 tes, pakai pg-mem (Postgres di memori)
```

## Jalan lokal dengan database sungguhan

```bash
npm install
DATABASE_URL=postgresql://... node scripts/migrate.js
DATABASE_URL=postgresql://... node api/index.js   # http://localhost:3000
```

## Batasan yang diketahui

- Klip yang dihasilkan adalah **draft metadata** (judul, deskripsi,
  hashtag, caption karaoke, skor viral, durasi, titik awal) — sama
  seperti versi demo sebelumnya, tapi kini dibuat & disimpan di
  server per akun. Pemotongan video sungguhan (ffmpeg / transkripsi
  AI) belum ada; itu butuh worker video terpisah.
- Tombol "Unduh Klip (MP4)" masih simulasi (belum ada file video
  sungguhan untuk diunduh).
- Penjadwalan menyimpan jadwal di database; posting otomatis ke
  TikTok/Reels/Shorts (API platform) belum dihubungkan.
