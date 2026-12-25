# GTA · Gama Travel Agent

Website publik dan CMS internal untuk review lokal. Foto masih berupa ilustrasi sementara. Node.js 24+ diperlukan. SQLite menyimpan draft, versi publik, pengguna, sesi, audit dan redirect. Sharp memproses gambar.

## Menjalankan

Jalankan `npm install` lalu `npm start`. Website tersedia di http://localhost:3000 dan panel di http://localhost:3000/admin. Buat Super Admin pertama melalui form setup. Tidak ada akun atau password bawaan.

Setup tanpa token hanya diizinkan dari loopback. Untuk deployment di host lain, gunakan SETUP_TOKEN yang panjang dan acak sebelum membuka setup. Hapus nilai tersebut setelah akun dibuat. Gunakan HTTPS dan SITE_URL yang sesuai origin publik. Domain belum dibeli atau dipublikasikan oleh proyek ini.

## Konfigurasi lingkungan

| Variabel | Fungsi |
|---|---|
| PORT | Default 3000 |
| HOST | Default 127.0.0.1. Gunakan 0.0.0.0 di container jika diperlukan |
| SITE_URL | Origin publik, misalnya https://domain-anda.com, tanpa slash akhir. Menentukan canonical, sitemap, verifikasi Origin dan cookie Secure |
| DATA_DIR | Default storage. Database dan file media harus berada di volume persisten |
| SETUP_TOKEN | Token untuk pembuatan pemilik pertama dari jaringan nonlokal |
| WHATSAPP / EMAIL / GA_ID | Fallback opsional jika nilai kontak/analitik di CMS kosong |
| CHROMIUM_PATH | Opsional, executable browser khusus untuk tes |

Jangan expose port Node langsung jika menggunakan reverse proxy HTTPS. Gunakan SITE_URL yang persis sama dengan origin browser. Aktifkan HTTPS pada proxy. Batasi akses host/volume kepada pemelihara aplikasi.

## Mengelola konten

Untuk menampilkan bagian tertentu pada detail paket, buka **Paket Wisata → Kelola → Tampilan detail paket**. Centang bagian yang siap, lalu publikasikan paket. Bagian yang tidak dicentang tetap tersembunyi.

1. Pilih jenis konten di sidebar, lalu Tambah.
2. Isi form dan pilih media dari perpustakaan. Harga, varian, itinerary, jadwal dan navigasi memakai baris yang bisa ditambah, dihapus, serta dipindahkan.
3. Simpan draft. Versi publik sebelumnya tetap tampil.
4. Buka Preview draft, yang memerlukan sesi dan izin role. Preview tidak masuk sitemap dan menggunakan noindex/no-store.
5. Super Admin menekan Publikasikan setelah review.
6. Arsipkan untuk menarik konten dari website. Arsip dapat dipulihkan menjadi draft. Data yang masih direferensikan ditolak untuk diarsipkan.

Perubahan slug menghasilkan redirect 301. Slug harus unik dan tidak berbenturan dengan halaman sistem. Navigasi hanya boleh diterbitkan menuju halaman publik atau redirect yang valid. Pengarsipan halaman yang masih menjadi tujuan navigasi ditolak.

## Penawaran dan Invoice lokal

Super Admin, Admin, dan Marketing dapat membuka **Penawaran** atau **Invoice** dari bagian Master Data Dokumen. Super Admin dan Marketing dapat mengisi **Identitas bisnis**, termasuk nama, alamat, kontak, identitas pajak, dan rekening. Buat penawaran dengan pelanggan dan rincian biaya. Invoice dapat dibuat manual atau melalui tombol **Buat Invoice dari Penawaran** pada penawaran yang sudah tersimpan. Nomor `PEN-TAHUN-0001` dan `INV-TAHUN-0001` dibuat otomatis, dengan riwayat perubahan di audit CMS.

Setelah dokumen disimpan, buka **Cetak / Simpan PDF**, lalu pilih printer atau **Save as PDF** di dialog browser. Dokumen ini hanya dapat dibuka oleh pengguna admin yang berwenang. Status pembayaran ditandai manual; fitur ini belum melakukan pembayaran atau pengiriman otomatis.

Cetakan Penawaran memakai format surat A4 dengan kop GTA, nomor/tanggal/perihal, penerima, rincian harga dan durasi, total, ketentuan, serta ruang tanda tangan. Nama dan jabatan penandatangan diisi melalui **Identitas bisnis**. Durasi pada tiap rincian biaya bersifat opsional.

Bagian pengaturan mencakup nama/logo, WhatsApp, email, Google Analytics, konten beranda, slideshow, footer, menu dan SEO homepage. Setiap paket, destinasi, artikel dan halaman memiliki SEO serta foto berbagi. Halaman informasi umum dan landing page dapat dibuat di menu Halaman. Body menggunakan paragraf teks biasa untuk menjaga format dan keamanan.

Foto menerima JPG, PNG atau WebP, maksimal 8 MB dan 25 megapiksel, satu frame. MIME dan isi diperiksa, gambar di-decode dan diubah menjadi WebP berukuran maksimum 1920 dan 720 piksel. Alt text dan sumber izin wajib diisi. SVG, video, PDF dan gambar animasi tidak diterima. Perpustakaan dibatasi 2.000 gambar. Unggahan langsung tersedia sebagai aset, sementara konten yang memakai gambar tetap mengikuti alur publikasi.

## Hak akses yang diterapkan

Matriks berikut merupakan pilihan implementasi untuk review.

| Role | Kemampuan |
|---|---|
| Super Admin | Semua form, publikasi, arsip, pengguna, tautan reset, seluruh riwayat |
| Admin | Kelola, terbitkan, dan arsipkan konten serta media. Buat, edit, dan cetak dokumen. Akses riwayat konten dan dokumen. |
| Marketing | Draft paket, harga, varian, itinerary, jadwal, preview dan riwayat paket |
| Content Editor | Draft destinasi, kategori, wilayah, fasilitas, titik temu, artikel, FAQ, testimoni, halaman, media dan riwayatnya |
| Operasional | Hanya mengubah draft jadwal/mode jadwal/kapasitas paket, preview dan riwayat paket |

Pemeriksaan dijalankan di backend, termasuk API dan preview. Semua role bisa mengganti password sendiri dan keluar. Pengaturan website dan akses pengguna ditangani oleh Super Admin. Pengguna yang dinonaktifkan atau diubah role-nya kehilangan sesi lama. Sistem mempertahankan minimal satu Super Admin aktif.

Super Admin dapat membuat tautan reset sekali pakai dengan masa berlaku 30 menit. Pengiriman tautan dilakukan manual melalui kanal pribadi. Integrasi email otomatis belum dikonfigurasi. Jika pemilik tunggal lupa password, pemelihara lokal dapat menjalankan `npm run reset-password -- email-pemilik` menggunakan DATA_DIR yang sama. Token hanya ditampilkan sekali di terminal, disimpan sebagai hash, dan tidak masuk audit.

## Riwayat dan konsistensi

Setiap draft, publikasi, arsip, pemulihan, unggahan serta perubahan pengguna tercatat dengan aktor dan waktu. Perubahan konten memiliki snapshot sebelum/sesudah. Password dan token tidak disimpan pada audit. Riwayat memakai pagination 50 catatan. Pemulihan versi menyimpan draft baru tanpa mengubah versi publik. Audit merupakan log aplikasi di SQLite, bukan penyimpanan antimanipulasi terhadap pemelihara yang memiliki akses langsung ke database.

Versi optimistis menolak penyimpanan stale dengan HTTP 409. Pengguna harus memuat ulang sebelum menyimpan. Transaksi SQLite menyatukan perubahan konten dan audit. Referensi konten diperiksa saat simpan dan harus sudah dipublikasikan saat menerbitkan konten yang menggunakannya.

Tarif berprioritas tanggal khusus, lalu musim, lalu dasar. Pada prioritas sama, varian khusus lebih tinggi daripada tarif umum. Rentang jumlah harus cocok. Aturan dengan prioritas/varian sama dan rentang tanggal serta jumlah bertumpuk ditolak. Harga kosong berarti Hubungi Kami. Jumlah, tanggal kalender, varian dan kapasitas divalidasi di server.

## Migrasi dan backup

Pada startup pertama versi ini, tabel legacy content dimigrasikan otomatis menjadi entitas ber-ID stabil dan catatan audit lama dipertahankan. Pengguna dan sesi yang sudah ada tetap tersimpan. Tabel lama tidak dihapus.

Sebelum upgrade, hentikan proses lalu salin seluruh DATA_DIR termasuk media. Untuk backup database saat aplikasi berjalan, gunakan SQLite backup API atau VACUUM INTO ke file baru, kemudian salin media. Restore dilakukan saat proses berhenti dengan mengganti database dan direktori media dari satu backup yang konsisten. Hindari menyalin file SQLite saja ketika ada WAL aktif. Backup awal sebelum migrasi lokal tersimpan di storage/backups bila sudah dibuat oleh sesi pengembangan.

## Pengujian

- `npm test` menjalankan unit harga/WhatsApp dan uji penerimaan API dengan server serta database sementara.
- `npx playwright install chromium --only-shell` menyiapkan Chromium.
- `npm run test:browser` memeriksa form admin, upload, draft preview, publikasi, harga, riwayat, menu, seluruh sitemap dan lebar mobile 360px.
- Test browser memakai akun example.test di database sementara. Akun dan konten test tidak dimasukkan ke database review lokal.
- Screenshot hasil tes berada di review/. Laporan cakupan ada di PHASE2_REVIEW.md.

Situs lokal belum merupakan deployment produksi. Nomor resmi, nama final, foto milik bisnis, penawaran nyata, kebijakan dan persetujuan publikasi tetap membutuhkan data pemilik. CMS sudah memungkinkan pengisian semua konten tersebut tanpa perubahan kode. CMS tidak melakukan booking, pembayaran atau pengendalian stok transaksi.

## Sumber aset dan referensi

Font Plus Jakarta Sans serta ikon Lucide disertai lisensi di public. Foto awal Unsplash merupakan ilustrasi. Daftar sumber ada di ASSETS.md. Deskripsi awal destinasi merujuk https://pulauseribu.jakarta.go.id/?id=6609&p=berita.

Panduan keamanan yang digunakan untuk peninjauan upload dan reset password:
- https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
