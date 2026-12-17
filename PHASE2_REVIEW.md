# Phase 2 — hasil implementasi dan review

Tanggal pengujian 16 Desember 2026. Lingkup mengacu CMS-01 sampai CMS-06 pada BRD. Panel tersedia di /admin.

| Kebutuhan | Implementasi | Verifikasi |
|---|---|---|
| CMS-01 | Login internal, 4 role, cookie HttpOnly, pemeriksaan Origin, pembatasan login, reset satu kali dan masa berlaku, sesi dicabut saat perubahan kredensial/role | API tanpa login ditolak, endpoint role salah ditolak, CSRF ditolak, token tak bisa dipakai dua kali |
| CMS-02 | Form wilayah, destinasi, kategori, paket, fasilitas, titik temu, itinerary; draft/publikasi/arsip | Draft tidak publik, relasi valid, arsip terpakai ditolak, perubahan terlihat tanpa restart |
| CMS-03 | Varian, tarif dasar/musim/tanggal, tier jumlah, tanggal jadwal dan kapasitas indikatif | Tarif bertumpuk dan tanggal kalender tidak valid ditolak, harga valid dipublikasikan |
| CMS-04 | Upload media, alt dan izin; artikel, FAQ, halaman, beranda, preview internal | Upload gambar berhasil, format palsu/terlarang/besar ditolak, form diuji melalui Chromium |
| CMS-05 | WhatsApp, email, SEO, foto berbagi, testimoni, menu, slug dan redirect | Metadata, nomor kontak, menu dan redirect 301 diverifikasi pada HTML publik |
| CMS-06 | Aktor, waktu, sebelum/sesudah, pagination dan pemulihan versi | Pemulihan menjadi draft, versi publik tetap, audit tidak memuat password/token |

14 tes Node lulus. Uji browser menguji alur pembuatan artikel, draft, preview, publikasi, pengisian harga, riwayat, upload dan navigasi. Semua 33 URL sitemap pada database uji merespons 200 dan tidak overflow horizontal pada 360px. Tidak ada error JavaScript browser dalam alur tersebut. Angka 33 mencakup satu artikel uji. Preview desktop dan mobile ditinjau secara visual.

Data tes terpisah dari database lokal pengguna. Screenshot review menggunakan akun dan isi contoh dari database tes.

## Alur review yang disarankan

1. Buat pemilik pertama jika belum ada akun, kemudian masuk.
2. Kelola paket dan simpan draft perubahan judul atau tarif.
3. Periksa preview draft, lalu bandingkan dengan halaman publik.
4. Publikasikan sebagai Super Admin.
5. Lihat riwayat dan pulihkan versi sebelumnya sebagai draft.
6. Unggah foto dengan alt dan izin, pilih di form konten.
7. Ubah kontak, SEO atau menu di Pengaturan website.
8. Tambah akun editor untuk menguji pemisahan izin.

## Pilihan implementasi dan batas lingkungan

- Publikasi dan arsip dibatasi ke Super Admin. Editor, Marketing dan Operasional bekerja dalam draft sesuai izin. Matriks tersedia dalam README.
- Format media yang didukung adalah gambar JPG/PNG/WebP. Foto dioptimalkan otomatis. Video tidak menjadi format upload pada CMS ini.
- Reset password disampaikan sebagai tautan privat oleh Super Admin atau pemelihara lokal. Pengiriman email otomatis belum dihubungkan.
- Publikasi yang diuji merupakan website lokal. Belum ada deployment domain/HTTPS publik, konfigurasi email, GA langsung, atau audit penetrasi independen.
- Identitas sementara, foto ilustrasi, paket contoh dan draf kebijakan tetap ditandai. Data bisnis final perlu diisi dan disetujui melalui CMS.
- Booking dan pembayaran berada di fase berikutnya.
