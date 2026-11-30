# BirthdayVerse

BirthdayVerse adalah situs ucapan ulang tahun interaktif. Pengirim merancang kue 3D, menulis ucapan, memilih musik, lalu menyalin tautan untuk penerima. Halaman penerima menampilkan kue dengan tombol aksi di bawah layar.

## Fitur

- Studio bertahap untuk desain kue, pengirim dan penerima, ucapan, serta musik.
- Kue 3D yang bisa diputar dan diperbesar. Penerima bisa meniup lilin melalui mikrofon atau menggunakan tombol cadangan, lalu memotong dan memindahkan potongan kue.
- Musik bawaan, pemutar Spotify atau YouTube, dan unggahan file audio hingga 15 MB.
- Penempatan AR dan perekaman tersedia pada browser dan perangkat yang mendukungnya.

## Struktur kode

| Path | Isi |
| --- | --- |
| [dist/index.html](dist/index.html) | Markup landing page, studio, dan halaman penerima |
| [dist/style.css](dist/style.css) | Tata letak responsif dan gaya antarmuka |
| [dist/app.js](dist/app.js) | Alur studio, tautan, musik, mikrofon, AR, dan rekaman |
| [dist/scene.js](dist/scene.js) | Adegan Three.js, kue, lilin, potongan, dan confetti |
| [worker/index.js](worker/index.js) | Rute halaman dan API file audio |
| [build.mjs](build.mjs) | Build Worker dari kode sumber dan aset frontend |

Frontend menggunakan HTML, CSS, JavaScript, dan Three.js, tanpa React atau Next.js. Three.js dimuat dari CDN. Backend berjalan di Cloudflare Workers dan menyimpan file audio di R2. Tautan pendek Vercel menyimpan konfigurasi kue dan ucapan di Blob. Tautan cadangan menyimpan konfigurasi di fragmen URL halaman utama.

## Menjalankan di lokal

Gunakan Node.js 22 atau lebih baru dengan npm. Jalankan build dari direktori repositori.

~~~sh
node build.mjs
~~~

Buat file lokal `wrangler.jsonc` di direktori yang sama.

~~~json
{
  "name": "birthdayverse",
  "main": "dist/server/index.js",
  "compatibility_date": "2026-11-30",
  "r2_buckets": [
    { "binding": "BUCKET", "bucket_name": "birthdayverse-audio" }
  ]
}
~~~

Jalankan Worker dan buka [http://localhost:8787](http://localhost:8787).

~~~sh
npx wrangler dev --local
~~~

Wrangler menyimulasikan R2 secara lokal. Jalankan lagi `node build.mjs` setelah mengubah sumber. Simpan hanya sumber frontend di direktori `dist/` dalam Git. File di `dist/server/` adalah hasil build dan sudah diabaikan oleh Git. [Dokumentasi pengembangan lokal R2](https://developers.cloudflare.com/r2/local-development/)

## Deployment

Untuk deployment langsung ke Cloudflare, siapkan bucket R2 di akunmu, isi `bucket_name` dengan nama bucket tersebut, lalu jalankan `node build.mjs` dan `npx wrangler deploy`. Nama binding harus `BUCKET` agar endpoint unggah dan pemutaran audio bisa mengakses penyimpanan.

Deployment BirthdayVerse di Sites menggunakan konfigurasi `.openai/hosting.json` dan akses penerima mengikuti pengaturan berbagi situs.

### Vercel

Impor repositori ke Vercel dengan root directory di akar repositori. [vercel.json](vercel.json) menentukan output statis dan rute untuk halaman penerima.

1. Di proyek Vercel, buka **Storage**, buat **Vercel Blob** dengan akses **Private**, lalu hubungkan ke proyek. Pastikan koneksi berlaku untuk Production. Vercel menyediakan `BLOB_STORE_ID` untuk OIDC atau `BLOB_READ_WRITE_TOKEN` untuk koneksi lama.
2. Untuk menetapkan domain canonical dan domain tautan baru, tambahkan `PUBLIC_SITE_URL` berisi URL produksi HTTPS. Jika variabel ini kosong, situs menggunakan origin yang menerima permintaan.
3. Deploy ulang ke **Production**. Pastikan URL produksi dapat dibuka tanpa login jika akan dikirim ke penerima dan layanan pratinjau.

Tautan baru berbentuk `/birthday/<id>`. Halaman utama dan halaman penerima menyajikan judul, deskripsi, dan gambar Open Graph pada HTML awal. Nama dan ucapan tetap berada di halaman penerima dan halaman hadiah menggunakan `noindex`. Tautan versi lama tetap bisa dibuka melalui `/birthday#birthday=...`.

Jika Blob belum terhubung, aplikasi tetap bisa membagikan tautan cadangan melalui `/#birthday=...`. Vercel Blob pada konfigurasi ini menyimpan data tautan. Unggahan file musik di Vercel masih membutuhkan backend `/api/audio`. [Dokumentasi Vercel Blob](https://vercel.com/docs/vercel-blob/private-storage)