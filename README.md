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

Frontend menggunakan HTML, CSS, JavaScript, dan Three.js, tanpa React atau Next.js. Three.js dimuat dari CDN. Backend berjalan di Cloudflare Workers dan menyimpan file audio di R2. Konfigurasi kue dan ucapan ada di fragmen URL halaman penerima.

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

Impor repositori ke Vercel. Konfigurasi [vercel.json](vercel.json) menyajikan frontend dari `dist/` dan mengarahkan rute `/birthday` ke halaman utama. Unggah file musik memerlukan backend yang menyediakan `/api/audio`.