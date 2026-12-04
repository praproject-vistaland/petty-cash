# Petty Cash

Aplikasi mobile (PWA) untuk mencatat bon petty cash, membuat Form Klaim Tanpa Bon/Struk, Rekap Biaya Transport, dan Laporan Petty Cash mingguan (periode Rabu–Selasa) dalam PDF A4.

Dirancang oleh **Sovie Y A** · 2026

## Fitur

- Input bon per tanggal (Tol, BBM, Parkir, Lain-lain), isi cepat dari bon yang sering dipakai, salin bon satu hari ke tanggal lain
- Foto struk dari kamera atau galeri (disimpan di Google Drive)
- Form Klaim Tanpa Bon/Struk otomatis untuk bon bertanda "Tanpa struk"
- Laporan Petty Cash mingguan: saldo dipegang otomatis dari saldo akhir periode sebelumnya, rincian pecahan uang, PDF sesuai format kantor
- Rekap Biaya Transport (PDF), lampiran foto struk (PDF), ekspor Excel
- Bisa dipakai saat offline; data terkirim otomatis ke Google Sheet saat online

## Cara pasang (sekali saja)

### 1. Pasang backend di Google Sheet

1. Buka spreadsheet petty cash Anda di Google Sheets.
2. Menu **Extensions → Apps Script**.
3. Hapus isi `Code.gs`, lalu tempel seluruh isi file [`apps-script/Code.gs`](apps-script/Code.gs) dari repo ini.
4. Di baris `const PIN = 'GANTI-PIN-INI';` ganti dengan PIN rahasia Anda (minimal 6 karakter).
5. Klik **Deploy → New deployment**, pilih jenis **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. Klik **Deploy**, izinkan akses (Google akan meminta izin ke Spreadsheet dan Drive), lalu salin **Web app URL** (berakhiran `/exec`).

Aplikasi akan membuat sheet `APP_BON`, `APP_PERIODE`, `APP_CONFIG` dan folder Drive `Petty Cash - Foto Struk`. Sheet lain di spreadsheet tidak diubah.

### 2. Buka aplikasi dan sambungkan

1. Buka alamat GitHub Pages aplikasi ini di HP.
2. Di menu **Lainnya**, tempel URL Web App dan PIN, lalu tekan **Hubungkan**.
3. (Pertama kali) Di **Impor arsip**, pilih file `arsip-petty-cash.json` untuk memasukkan data lama. File ini **tidak** ada di repo karena repo bersifat publik.

### 3. Install di HP

- **Android (Chrome):** tekan **Install aplikasi** di menu Lainnya, atau menu ⋮ → *Install aplikasi*.
- **iPhone (Safari):** tombol Bagikan → *Tambah ke Layar Utama*.

## Catatan

- Jika `Code.gs` diubah, buat versi baru: **Deploy → Manage deployments → Edit → Version: New version**. URL tetap sama.
- Foto struk di Drive dibagikan "siapa saja yang punya link" supaya bisa tampil di aplikasi. Link-nya hanya tersimpan di sheet Anda.
- Data tidak pernah disimpan di repo ini. Repo hanya berisi kode aplikasi.
