# Deploy Langs Clip (Server-Backed) ke Vercel + Domain langsclip.web.id

> **Status:** kode di repo ini sudah siap dan sudah diuji lokal
> (`npm test` — 37 tes lulus). Yang masih kurang HANYA database.
> Jangan ganti repo proyek Vercel `langs-clip` ke repo ini sebelum
> langkah 1–2 selesai — kalau tidak, situs live akan menjawab 503
> di semua fitur akun & klip.

## 0. Yang perlu disiapkan

1. Akun GitHub (sudah ada: `LangsJr`).
2. Akun Vercel (sudah ada, tim "Langs project").
3. **Database Neon Postgres gratis** (langkah 1) — ini satu-satunya
   yang belum ada.

## 1. Buat database gratis di Neon

1. Buka https://neon.tech — daftar (bisa pakai GitHub), buat project
   baru (mis. `langs-clip`), pilih region terdekat (Singapore).
2. Di dashboard Neon → **Connection Details** → salin connection
   string-nya. Bentuknya seperti ini:
   `postgresql://neondb_owner:xxxx@ep-xxxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`
3. Simpan string itu baik-baik — itu `DATABASE_URL`-mu. **Jangan
   pernah menaruhnya di repo / chat publik.** Kalau mau Kavi yang
   memasangnya, kirim lewat Secure Vault (bukan chat biasa).

## 2. Jalankan migrasi (sekali saja)

Di laptop/PC kamu (butuh Node 20+), dari folder repo ini:

```bash
npm install
DATABASE_URL='postgresql://...' node scripts/migrate.js
```

Perintah ini membuat tabel `users`, `sessions`, `clips`,
`schedules`. Aman dijalankan berulang kali. Cek dulu tanpa
menyentuh database: `node scripts/migrate.js --dry-run`.

## 3. Sambungkan repo ke Vercel

Repo ini: **`LangsJr/langs-clip-server`** (pisah dari repo lama
`LangsJr/langs-clip` yang isinya situs statis v3 — jangan dihapus
dulu sampai cutover selesai).

1. Buka https://vercel.com/new — pilih repo
   `LangsJr/langs-clip-server` → **Import**.
2. Framework Preset: pilih **Other**.
3. Environment Variables — tambahkan:
   - `DATABASE_URL` = connection string Neon dari langkah 1
   - (Opsional) `NODE_ENV` = `production`
4. Klik **Deploy**. Tunggu 1–2 menit.

Vercel memberi URL sementara, mis. `https://langs-clip-server.vercel.app`.

## 4. Cek sebelum pindah domain

Buka URL sementara itu dan cek:

1. Halaman menampilkan **"Buat Akun Admin Pertama"** (penyiapan
   sekali-saja) — BUKAN tombol demo admin.
2. Buat akun admin pertama di situ (nama + email + kata sandi
   pilihanmu). Setelah itu form penyiapan hilang permanen.
3. Daftar sebagai pengguna biasa, masuk, buat klip, jadwalkan
   posting — semuanya tersimpan di dashboard.
4. Masuk sebagai admin → dashboard admin menampilkan daftar
   pengguna, form Tambah Admin, dan statistik.

> **Catatan:** akun admin yang dibuat di artifact Muse (database
> Muse) TIDAK ikut pindah ke sini — database-nya terpisah. Di
> deployment live ini kamu harus membuat akun admin pertama lagi
> lewat penyiapan sekali-saja di atas.

## 5. Pindahkan domain langsclip.web.id

Kalau langkah 4 sudah beres:

1. Di Vercel → proyek `langs-clip` (yang lama, situs statis) →
   **Settings → Domains** → hapus `langsclip.web.id` dan
   `www.langsclip.web.id` dari proyek lama.
2. Di proyek baru (`langs-clip-server`) → **Settings → Domains** →
   tambahkan `langsclip.web.id` dan `www.langsclip.web.id`.
3. DNS TIDAK perlu diubah — record yang sudah ada tetap berlaku:
   - A `@` → `76.76.21.21`
   - CNAME `www` → `cname.vercel-dns.com`
4. Tunggu propagasi (biasanya 5–30 menit), lalu cek:
   - https://langsclip.web.id (200, tanpa tombol demo admin)
   - https://www.langsclip.web.id
   - https://langs-clip-server.vercel.app

## 6. Bersih-bersih (opsional, setelah cutover stabil)

- Proyek Vercel lama `langs-clip` + repo `LangsJr/langs-clip`
  (situs statis v3) boleh dihapus / diarsipkan.
- (Opsional) Ganti nama proyek baru jadi `langs-clip` di Vercel
  supaya rapi — nama proyek tidak memengaruhi domain.

## Kalau ada yang gagal

- **Semua API 503 "Database belum diatur"** → `DATABASE_URL`
  belum terpasang di Vercel (cek Settings → Environment Variables
  → Production), atau belum redeploy setelah menambahkannya.
- **Halaman tampil tapi login gagal** → cek Runtime Logs di Vercel
  (apakah migrasi sudah jalan? tabel `users` harus ada).
- **Domain masih menampilkan situs lama** → DNS/propagasi belum
  selesai, atau domain masih menempel di proyek lama — cek
  Settings → Domains di kedua proyek.
