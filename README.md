# Petty Cash

Aplikasi mobile (PWA) untuk mencatat bon petty cash, membuat Form Klaim Tanpa Bon/Struk, Rekap Biaya Transport, dan Laporan Petty Cash mingguan (periode Rabu–Selasa) dalam PDF A4.

Dirancang oleh **Sovie Y A** · 2026

## Fitur

- Input bon per tanggal (Tol, BBM, Parkir, Lain-lain), isi cepat dari bon yang sering dipakai, salin bon satu hari ke tanggal lain
- Foto struk dari kamera atau galeri, disimpan di Google Drive dengan nama file otomatis
- Bon tersimpan langsung di sheet FORM UTAMA: input dari aplikasi masuk ke sheet, input di sheet muncul di aplikasi
- Form Klaim Tanpa Bon/Struk otomatis untuk bon bertanda "Tanpa struk"
- Laporan Petty Cash mingguan: saldo dipegang otomatis dari saldo akhir periode sebelumnya, rincian pecahan uang, PDF sesuai format kantor
- Rekap Biaya Transport (PDF), lampiran foto struk (PDF), ekspor Excel
- Akun admin dan PIC (nama + PIN); PIC hanya input bon & melihat arsip
- Bisa dipakai saat offline; data terkirim otomatis ke Google Sheet saat online

## Cara pasang (sekali saja)

### 1. Pasang backend di Google Sheet

1. Buka spreadsheet petty cash Anda di Google Sheets.
2. Menu **Extensions → Apps Script**.
3. Hapus isi `Code.gs`, lalu tempel seluruh isi file [`apps-script/Code.gs`](apps-script/Code.gs) dari repo ini.
4. Di baris atas, isi nama login admin dan PIN admin (minimal 6 karakter, jangan dibagikan):
   ```
   const ADMIN_NAME = 'Sovie';
   const ADMIN_PIN = 'GANTI-PIN-INI';
   ```
5. Klik **Deploy → New deployment**, pilih jenis **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
6. Klik **Deploy**, izinkan akses (Google akan meminta izin ke Spreadsheet dan Drive), lalu salin **Web app URL** (berakhiran `/exec`).

Aplikasi akan membuat sheet `APP_PERIODE`, `APP_CONFIG` dan folder Drive `Petty Cash - Foto Struk`.

**Bon tersimpan langsung di sheet FORM UTAMA, dua arah.**
- Bon yang diinput di aplikasi langsung masuk ke FORM UTAMA (kolom No., Tanggal, Kategori, Keperluan, Nilai, Keterangan, Reimburse), urut tanggal.
- Bon yang diketik langsung di FORM UTAMA muncul di aplikasi saat aplikasi dibuka, setiap 1 menit, atau saat chip status di kanan atas diketuk.
- Di kanan tabel ditambahkan tiga kolom bantu: *ID Aplikasi* (disembunyikan, jangan dihapus), *Tanpa Struk* (isi `Ya` untuk bon tanpa struk; bon berisi kata "liar" otomatis dianggap tanpa struk), dan *Foto Struk*.
- Centang *Reimburse* mengikuti centang **Sudah direimburse** di tiap periode (menu Laporan → buka periode, khusus admin). Semua bon di periode yang dicentang ikut tercentang di FORM UTAMA.
- Kolom lain (misalnya *Periode*) dan sheet laporan lain tidak diubah.

**Foto struk diberi nama otomatis** dan disimpan per bulan, misalnya `Petty Cash - Foto Struk/2026-12/2026-12-03 Tol Limo Utama 1 - Rp 42.000.jpg`. Jika satu bon punya beberapa foto, namanya diberi (1), (2), dst. Nama ikut berubah bila bonnya diedit.

> URL Web App sudah ditanam di `index.html` (konstanta `DEFAULT_API`). Jika Apps Script di-deploy ulang sebagai *New deployment* (URL baru), ganti nilai itu. Memakai *Manage deployments → New version* tidak mengubah URL.

### 2. Buka aplikasi dan sambungkan

1. Buka alamat GitHub Pages aplikasi ini di HP.
2. Di menu **Lainnya**, isi **Nama** (`Sovie`) dan **PIN admin**, lalu tekan **Masuk**.
3. (Pertama kali) Di **Impor arsip**, pilih file `arsip-petty-cash.json`. Ini memasukkan 35 laporan mingguan lama dan pengaturan nama. Bon yang sudah ada di FORM UTAMA tetap dipakai (tidak dobel). File ini **tidak** ada di repo karena repo bersifat publik.

### 3. Install di HP

- **Android (Chrome):** tekan **Install aplikasi** di menu Lainnya, atau menu ⋮ → *Install aplikasi*.
- **iPhone (Safari):** tombol Bagikan → *Tambah ke Layar Utama*.

## Lampiran bon perjalanan

Di menu **Bon**, setiap tanggal punya tombol **📎 Lampiran & keterangan perjalanan**:

- **Urutan bon** mengikuti **Jam di bon** (isi jam yang tertera di struk saat input bon). Bon diberi nomor 1, 2, 3, ... sesuai urutan jam.
- **Keterangan perjalanan** (tujuan & keperluan) diisi oleh PIC dan dicetak di bagian paling bawah lembar lampiran.
- **Dokumentasi**: foto kegiatan dengan keterangan lokasi, dicetak di lembar terpisah.
- **Unduh PDF**: lembar 1 berisi foto bon bernomor, catatan bon tanpa foto (mis. parkir liar), dan keterangan perjalanan; lembar 2 berisi dokumentasi. Dari halaman periode tersedia PDF lampiran untuk semua tanggal sekaligus.

Saat mengunggah foto bon atau dokumentasi, layar **Potong bon** muncul: bingkai otomatis mencari kertas bon (paling akurat bila bon diletakkan di permukaan gelap), sudutnya bisa digeser, dan ada tombol putar.

## Akun PIC

Admin membuat akun PIC di menu **Lainnya → Akun PIC** (nama + PIN). PIC tidak perlu mendaftar.

1. Isi nama (mis. `Alfian`) dan PIN, tekan **Tambah akun PIC**.
2. Tekan **Salin link**, kirim link itu ke PIC lewat WhatsApp beserta nama dan PIN-nya.
3. PIC membuka link, mengisi nama dan PIN, lalu memasang aplikasi di HP-nya.

| | Admin | PIC |
|---|---|---|
| Input bon & foto | ✓ | ✓ (mulai tanggal periode berjalan) |
| Ubah / hapus bon | semua | hanya miliknya, di periode berjalan |
| Lihat arsip periode, form tanpa struk, unduh PDF | ✓ | ✓ |
| Tutup periode, pecahan uang, tujuan rekap | ✓ | — |
| Pengaturan, impor arsip, kelola akun | ✓ | — |

Batasan ini juga diperiksa di Apps Script. Setiap bon mencatat **Diinput Oleh** (kolom baru di FORM UTAMA). Daftar akun tersimpan di sheet `APP_AKUN`; untuk menonaktifkan PIC, hilangkan centang *Aktif* atau hapus akunnya.

## Reimburse per periode

Alur uang: **Finance → Admin (Sovie) → PIC (Alfian)**. Buka **Laporan → periode**:

1. **① Reimburse dari Finance (debit):** isi nominal dan tanggal, lampirkan bukti dari finance, tekan *Simpan bukti & tutup periode*. Rincian periode dikunci dan debit periode berikutnya mengikuti nominal ini.
2. **② Reimburse ke PIC:** tersedia setelah langkah ①. Nominal otomatis sama dengan uang dari finance (bisa diubah). Lampirkan bukti transfer ke PIC, tekan *Tandai sudah direimburse & kirim ke Telegram*. Kolom *Reimburse* di FORM UTAMA tercentang dan PIC menerima pesan Telegram beserta bukti transfernya.

Status periode: **Menunggu finance** → **Menunggu reimburse ke PIC** → **Selesai**. PIC hanya melihat status reimburse untuknya dan bukti transfernya, tidak melihat bukti dari finance.

Semua bukti tersimpan di Google Drive, folder `Petty Cash - Foto Struk/Bukti Reimburse`, dengan nama otomatis.

## Notifikasi Telegram (sekali pasang)

1. Di Telegram, buka **@BotFather**, kirim `/newbot`, beri nama (mis. *Petty Cash Pra Project*) dan username yang berakhiran `bot`. Salin **token** yang diberikan.
2. Di aplikasi, **Lainnya → Notifikasi Telegram**, tempel token, tekan **Simpan token**. Token disimpan di Script Properties Apps Script, tidak di sheet atau di repo.
3. Minta PIC membuka `t.me/<username bot>` dan menekan **Start**.
4. Di **Lainnya → Akun PIC**, tekan **Hubungkan Telegram** pada akun PIC, pilih akun Telegram-nya. Pesan tes langsung dikirim.

## Catatan

- Jika `Code.gs` diubah, buat versi baru: **Deploy → Manage deployments → Edit → Version: New version**. URL tetap sama.
- Foto struk di Drive dibagikan "siapa saja yang punya link" supaya bisa tampil di aplikasi. Link-nya hanya tersimpan di sheet Anda.
- Data tidak pernah disimpan di repo ini. Repo hanya berisi kode aplikasi.


## Form Klaim Perjalanan Dinas, Lampiran, dan Rekap Biaya Transport

Setiap periode menghasilkan dua PDF.

**1. Form Klaim Dinas + Lampiran (A4)**, dengan urutan:
- Form Pengajuan Klaim Perjalanan Dinas (FRM-A.HRG.28-01.01), satu form per tanggal perjalanan. Satu lembar A4 memuat dua form A5 (atas dan bawah), lalu potong di garis putus-putus.
- Lampiran Bon & Dokumentasi per tanggal:
  - Foto bon diberi nomor sesuai jam di struk.
  - Bon tanpa struk dicetak sebagai Form Klaim Tanpa Bon/Struk (FRM-A.HRG.28-03.00) di lembar yang sama.
  - Keterangan perjalanan ada di paling bawah.
  - Foto kegiatan dicetak di lembar berikutnya.

**2. Rekap Biaya Transport (lembar tersendiri, kertas A4 potret, form ukuran A5 di setengah atas)** (FRM-A.HRG.28-02.00). Berisi semua tanggal dalam periode. Kolom BBM, Tol, Parkir, dan Lain-lain diisi sesuai kategori bon.

**Cara pakai:**
- **Admin:** isi pilihan no. rekening di **Pengaturan → Klaim perjalanan dinas**.
- **Per tanggal:** buka **📎 Lampiran & keterangan perjalanan**, pilih rekening, isi tujuan, lalu tekan **Unduh PDF Form Klaim + Lampiran**.
- **Per periode:** buka halaman periode, lalu pilih **Unduh PDF Form Klaim Dinas + Lampiran Bon & Dokumentasi** atau **Unduh PDF Rekap Biaya Transport**.
