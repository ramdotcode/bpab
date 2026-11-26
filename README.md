# Web BPAB RW 18 — versi Next.js

Aplikasi lokal untuk mengelola pelanggan air BPAB RW 18: input meteran, data &
riwayat pelanggan, laporan bulanan, dan broadcast WhatsApp. Data diambil langsung
dari database MySQL hosting.

Versi ini adalah **penerus** dari `Web BPAB Pribadi` (Express + HTML biasa).
Seluruh logika server dipakai ulang apa adanya di `lib/`; yang ditulis ulang hanya
tampilannya (React + Tailwind).

## Menjalankan

```bash
npm install          # sekali di awal
npm run dev          # mode pengembangan  -> http://localhost:3000
```

Untuk pemakaian sehari-hari (lebih stabil & cepat):

```bash
npm run build
npm start            # -> http://localhost:3000
```

Ganti port bila 3000 terpakai: `PORT=3010 npm start`

## Konfigurasi — `.env.local`

```
DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME   koneksi database
WA_PROVIDER                                   gateway WA: whacenter (bawaan) / waha
WHACENTER_DEVICE_ID, WHACENTER_BASE           kirim WhatsApp lewat Whacenter
WAHA_URL, WAHA_API_KEY, WAHA_SESSION          kirim WhatsApp lewat WAHA sendiri
PERIODE_TAHUN, PERIODE_BULAN                  override periode (kosong = bulan berjalan)
USER_INPUT_ID                                 nilai kolom user_input (default 10)
IZINKAN_TULIS_METERAN=false                   jadikan input meteran simulasi saja
IZINKAN_TAMBAH_PELANGGAN=false                jadikan tambah pelanggan simulasi saja
AUTH_USER, AUTH_PASS                          satu akun login untuk masuk aplikasi
AUTH_SECRET                                   kunci acak penandatangan cookie sesi
```

File ini tidak ikut ke git; salin dari `.env.example`. Kredensial tidak pernah
dikirim ke browser.

## Login

Seluruh halaman dan `/api/*` dijaga oleh `proxy.js`: tanpa cookie sesi yang sah,
halaman dialihkan ke `/login` dan API membalas 401. Hanya ada **satu akun**, diambil
dari `AUTH_USER` / `AUTH_PASS`. Sesi berlaku 7 hari; tombol **Keluar** ada di
bawah sidebar. Ganti password cukup dengan mengubah `.env.local` lalu restart.

## Halaman

| Rute | Isi |
|------|-----|
| `/login` | Halaman masuk (satu akun dari `.env.local`) |
| `/` | Ringkasan: pelanggan aktif, tunggakan, progres meteran, tunggakan terbesar |
| `/meteran` | **Input meteran** — hitung otomatis, Enter untuk simpan & lanjut baris berikut |
| `/pelanggan` | Daftar + cari (nama/kode/HP/alamat) + filter RT & penunggak |
| `/pelanggan/[kode]` | Kartu pelanggan: profil, ringkasan, riwayat tagihan/pembayaran/deposit |
| `/pelanggan/baru` | **Tambah pelanggan** — rumah → pelanggan → baris tagihan (satu transaksi) |
| `/laporan` | 5 laporan bulanan + Download Excel |
| `/broadcast` | Kirim WA: foto meteran, tagihan detail, tagihan singkat |

## Struktur

```
lib/             logika server — dipakai ulang dari versi Express, tidak diubah
  db.js          koneksi MySQL: query() SELECT-only, updateMeteran(), insertTransaksi()
  meter.js       aturan input meteran
  newcustomer.js aturan tambah pelanggan
  reports.js     5 laporan bulanan
  customers.js   daftar & detail pelanggan
  targets.js     target broadcast + helper periode
  messages.js    template pesan WhatsApp
  api.js         pembantu respons route
  auth.js        token sesi login (HMAC, Web Crypto)
proxy.js         penjaga rute: wajib login kecuali /login & /api/auth
  format.js      format angka & tanggal
app/api/         14 route handler (pembungkus tipis di atas lib/)
app/             halaman
components/      ui.jsx (tombol, tabel, badge, dll), Sidebar, Modal, Toast
hooks/useApi.js  pembantu fetch
```

Halaman `/` dan `/pelanggan/[kode]` adalah **Server Component** — memanggil `lib/`
langsung tanpa lewat HTTP. Halaman interaktif memakai route `/api/*`.

## Aturan penting (jangan diubah tanpa alasan)

- **Database sebagian besar read-only.** `query()` menolak apa pun selain SELECT.
  Hanya dua operasi tulis yang diizinkan: mengisi meteran (5 kolom) dan menambah
  pelanggan (3 tabel, satu transaksi). Kolom pembayaran, deposit, dan kwitansi
  tidak bisa disentuh dari aplikasi ini.
- **Rumus tagihan** (terverifikasi 950/950 baris terhadap data asli):
  `pemakaian = akhir − awal`, `total = MAX(pemakaian, 6) × tarif` — minimal 6 m³.
- **Offset periode:** pada Bulan Laporan X, petugas membaca meteran pemakaian
  bulan X dan menagih pemakaian bulan X−1.
- **Laporan Pemasukan** berpatokan pada *tanggal bayar*, bukan periode tagihan:
  semua tagihan lunas yang dibayar di Bulan Laporan X dihitung, lalu dipilah jadi
  "Bulan ini" (periode X−1), "Tunggakan" (periode lebih lama), dan "Di muka"
  (periode belum jatuh tempo). Sumbernya `tra_pelanggan_bpab_tagihan`, satu baris
  per tagihan, sehingga kwitansi yang mencakup beberapa tagihan tetap terpilah benar.
- **Laporan Sudah Bayar** menghitung "sudah bayar" = dibayar **tepat waktu**, yaitu
  tanggal bayar jatuh di Bulan Laporan. Tagihan yang dilunasi belakangan tetap tampil
  dengan status "Terlambat" + keterangan bulan bayarnya, tapi tidak ikut TOTAL (uangnya
  tercatat sebagai tunggakan di Pemasukan bulan pembayarannya). TOTAL Sudah Bayar =
  kategori "Bulan ini" di Pemasukan, meskipun laporan dibuka berbulan-bulan kemudian.
- **Laporan Bayar Tunggakan** menutup celah laporan "Sudah Bayar": Sudah Bayar hanya
  memuat periode X−1, jadi pelanggan yang melunasi 2 bulan atau lebih sekaligus tidak
  pernah tercatat untuk bulan-bulan lamanya. Laporan ini memuat tagihan yang dibayar
  di Bulan Laporan X untuk periode sebelum X−1, plus rincian per periode di Excel.
  Sudah Bayar + Bayar Tunggakan = semua yang dilunasi bulan itu (kecuali bayar di muka).
- **Ganti meteran** (tombol 🔄 di halaman input meteran) memutus rantai meteran dengan
  sengaja: `meteran_awal` dimulai dari 0 lagi (atau angka awal meteran baru), pemakaian &
  tagihan dihitung ulang, dan barisnya ditandai `ganti_meteran='Y'` supaya tidak terus
  dilaporkan sebagai rantai putus. Mengikuti pola baris ganti meteran yang sudah ada di
  database. Beda dengan **Koreksi awal**, yang justru menyambung rantai (awal = akhir bulan
  lalu). Keduanya hanya untuk tagihan belum lunas.
- **Input meteran tidak membuat baris periode berikutnya** — itu tugas proses
  "buka periode" di aplikasi lama. Dibuktikan lewat diff snapshot seluruh database.
- **`id_rw` diambil dari `ref_setting_bpab`**, bukan `profile_rw` (di sana ada 3 RW
  aktif; yang benar 40534018).
- **Kolom wajib** saat menambah pelanggan: `kode_pelanggan_manual` dan `nik`
  (NOT NULL tanpa default — penyebab error "cannot be null" bila dilewat).
- **Pelanggan 0100014 (Polsek)** bertarif flat Rp500.000 (`jenis_langganan='2'`);
  meterannya tidak dibaca dan rumus tagihan tidak berlaku.
- Kolom tanggal dibaca sebagai string (`dateStrings: true`) supaya tidak mundur
  sehari akibat timezone WIB.
