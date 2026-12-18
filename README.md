# Dentara

Prototipe klinik lokal untuk simulasi dengan data fiktif. Jangan gunakan data pasien asli.

## Menjalankan aplikasi di komputer ini

Jalankan npm.cmd start dari folder proyek. Buka http://127.0.0.1:3001 dan masuk dengan akun lama. Setelah perubahan tampilan jalankan npm.cmd run build sebelum start. Node.js 22.16 dan MySQL Server 8.0 sudah terpasang.

## Database

- Aplikasi menjalankan instance lokal bila port 3307 belum aktif. Lokasi program C:/Program Files/MySQL/MySQL Server 8.0. Data tersimpan di .local/mysql. Jangan hapus atau bagikan .local maupun .env. Folder itu memuat data, sertifikat, kunci, cadangan dan informasi akses. Lindungi komputer dan buat cadangan terpisah.
- MySQL Workbench dapat memakai host 127.0.0.1, port 3307, database klinik, pengguna klinik. Ambil kata sandi akun database dari MYSQL_URL di .env. Pilih TLS Verify CA dan gunakan .local/mysql/ca.pem. Akun aplikasi terpisah dari akun masuk klinik. Instance lama 3306 tidak diubah.
- schema.sql mendefinisikan tabel. lib/mysql.mjs menyimpan tiap entitas dalam baris JSON terpisah. Versi data diperiksa sebelum pembaruan dalam transaksi. Kredensial akun berisi salt dan hash. Token sesi disimpan dalam bentuk hash.
- Migrasi awal sudah selesai. Jangan ulangi setup-local.mjs atau migrate.mjs pada instalasi aktif. .local/demo.json merupakan arsip sebelum migrasi. Perintah npm.cmd run demo memakai data terpisah dan tidak menyinkronkan perubahan dengan MySQL.
- Uji biasa dengan npm.cmd test. Untuk uji integrasi lokal di PowerShell, jalankan $env:TEST_MYSQL="1" lalu npm.cmd test saat MySQL 3307 aktif. Uji memakai tabel sementara.
- Simpan kode pemulihan secara pribadi. Setelah reset, kode lama tidak berlaku. Akun pasien baru dibuat melalui pendaftaran.
## Alur

- Daftarkan pasien, buat janji dan pilih dokter gigi atau umum. Buka baris jadwal untuk memasukkan pasien ke antrean atau membatalkan janji.
- Mulai pemeriksaan dari antrean. Buka kembali kunjungan dan pilih Isi rekam medis. Lengkapi SOAP, tindakan sesuai poli, resep bila perlu dan biaya tambahan di luar tindakan serta obat. Untuk dokter gigi pilih nomor gigi lalu kondisinya. Superadmin dapat memperbaiki catatan melalui Rekam Medis.
- Buka Pembayaran, pilih kunjungan dan catat pembayaran setelah diterima. Cetak tagihan melalui dialog. QRIS dan transfer dicatat manual.
- Laporan merangkum kunjungan berdasarkan tanggal janji dan penerimaan berdasarkan tanggal pembayaran. Muat ulang untuk melihat perubahan dari sesi lain.

## Struktur dan batasan

- app/page.js memuat navigasi, dasbor, tabel dan laporan. app/Dialog.js menangani formulir. app/globals.css memuat Tailwind dan gaya responsif.
- server.mjs menjalankan Express dan Next.js pada loopback. GET /api/ membaca data, POST /api/change memproses tindakan. Sesi MySQL berlaku satu jam.
- lib/clinic.mjs memuat aturan alur, dokter contoh, SOAP, penomoran FDI dan data simulasi. lib/store.mjs memilih penyimpanan. tests.mjs menguji alur utama.
- Superadmin dapat mengakses seluruh modul. Pasien hanya mendapat data sendiri dan dapat membuat janji. Dokter dikelola di Data Dokter. Odontogram hanya satu kondisi per gigi per kunjungan. Belum ada integrasi eksternal, verifikasi standar internasional, audit klinis atau uji kepatuhan. Sebelum penggunaan nyata perlu pengamanan akses per peran, audit, pencadangan dan pengujian pemulihan, serta peninjauan klinis dan privasi.




## Pendaftaran berdasarkan peran

Pilih Pasien untuk membuat profil pribadi atau Superadmin untuk mengakses seluruh modul. Siapa saja yang dapat membuka pendaftaran bisa membuat akun superadmin selama kuota tersedia. Batas tiga superadmin termasuk akun awal diperiksa oleh server saat pendaftaran. Jangan membuka akses pendaftaran kepada pihak yang tidak dipercaya.


## Manajemen Pengguna dan tindakan tabel

- Superadmin membuka Manajemen Pengguna untuk mencari, memfilter, menambah, mengubah peran, mengubah kata sandi, dan menghapus akun. Akun pasien dapat dikaitkan dengan profil lama yang belum memiliki akun. Pastikan identitas cocok karena riwayat pasien akan terlihat setelah masuk.
- Perubahan peran memerlukan kata sandi baru. Simpan kode pemulihan saat ditampilkan dan berikan hanya kepada pemilik akun. Akun sendiri tidak dapat dihapus atau diubah perannya saat sedang digunakan.
- Hapus akun mencabut akses dan mempertahankan profil pasien. Penghapusan profil ditolak selama profil memiliki akun atau kunjungan. Hapus kunjungan dari Dasbor, Janji Temu atau Antrean menghapus rincian medis dan pembayaran yang terkait secara permanen.
- Hapus tagihan tidak menghapus rekam medis. Untuk membuatnya kembali, buka detail rekam medis lalu pilih Buat tagihan. Hapus rekam medis mengembalikan status ke Diperiksa. Tagihan yang telah lunas perlu dihapus atau dibatalkan terlebih dahulu. Perubahan data pembayaran tidak melakukan transaksi bank.
- Laporan adalah ringkasan yang dihitung dari kunjungan dan pembayaran. Perbaiki baris di modul sumber, lalu buka kembali laporan. Perubahan langsung di Workbench tidak melalui kontrol peran aplikasi.
- File app/Users.js, app/RowActions.js, dan lib/users.mjs memuat tampilan, tindakan tabel, dan aturan pengelolaan pengguna. lib/mysql.mjs menyimpan perubahan dalam transaksi dan menjaga identitas baris saat ada ID yang terputus.

## Stok Obat dan Laporan

- Menu Superadmin → Stok Obat → Tambah obat menyimpan kode, nama dan kekuatan, kategori, satuan, batas minimum, harga jual dan rak. Stok awal dicatat dengan Mutasi → Masuk. Gunakan satu satuan dasar untuk seluruh transaksi. Gunakan nomor batch yang sama hanya bila tanggal kedaluwarsa, pemasok dan harga beli sama.
- Mutasi → Keluar hanya untuk batch bersaldo yang belum mencapai tanggal kedaluwarsa. Batch terdekat ditawarkan terlebih dahulu. Catat tiap batch secara terpisah. Kunjungan terkait opsional. Resep berupa teks tidak otomatis mengurangi stok. Mutasi manual tidak menambah tagihan pasien. Gunakan bagian Obat yang diserahkan di rekam medis untuk penagihan otomatis.
- Opname meminta jumlah fisik akhir, bukan selisih. Pemusnahan mencatat pengurangan disertai alasan. Keduanya tersimpan di riwayat. Saldo tersedia tidak mencakup batch yang sudah mencapai tanggal kedaluwarsa. Peringatan muncul dalam 30 hari sebelum batas. Obat bersaldo nol dapat diarsipkan dan diaktifkan kembali.
- Menu Laporan mencakup 8 laporan pelayanan, 4 keuangan, 8 farmasi. Rentang tanggal inklusif, WIB. Tagihan dan piutang menggunakan tanggal kunjungan dengan status terkini. Penerimaan menggunakan tanggal lunas. Diagnosis memakai teks asesmen SOAP, tanpa pengodean otomatis. Baru/lama mengacu pada kunjungan selain batal yang masih tercatat.
- Nilai persediaan adalah jumlah fisik termasuk stok kedaluwarsa dikali harga beli batch. Pembelian dihitung dari penerimaan stok dan bukan bukti pembayaran pemasok. Saldo historis dihitung dari mutasi sampai tanggal pilihan menggunakan nama, harga jual dan batas minimum master terkini.
- Judul kolom mengurutkan tabel. CSV dan Cetak menyertakan semua baris hasil pencarian dan filter, termasuk halaman berikutnya. Gunakan dialog cetak untuk menyimpan PDF. Simpan ekspor yang memuat identitas pasien di tempat yang aksesnya terbatas.
- Tabel medicines, medicine_batches dan stock_moves ditambahkan oleh db/inventory.sql. Untuk instalasi lokal lama jalankan node db/install-inventory.mjs sekali sebelum memulai aplikasi versi baru. Jangan mengubah mutasi secara manual di Workbench karena dapat membuat saldo tidak konsisten.
- Ini laporan operasional klinik rawat jalan. Belum ada integrasi BPJS, SATUSEHAT, rawat inap atau pelaporan regulasi rumah sakit.


## Resep dan tagihan otomatis

1. Isi master obat beserta harga jual dan catat stok masuk per batch. Buka kunjungan berstatus Diperiksa → Isi rekam medis. Untuk kunjungan lama yang belum lunas, pilih Rekam Medis → Edit.
2. Dalam Obat yang diserahkan, pilih obat, masukkan jumlah aktual per satuan dasar dan aturan pakai. Periksa batch yang ditampilkan dan cocokkan dengan batch yang diserahkan. Catatan resep bebas tidak mengurangi stok. Biaya layanan diisi tanpa harga obat.
3. Saat pemeriksaan disimpan, sistem mengambil stok tersedia dari batch terdekat kedaluwarsa lebih dahulu dan mencatat mutasi per batch, petugas dan kunjungan dalam satu transaksi dengan tagihan. Resep tidak memproses ulang teks lama. Jangan catat transaksi keluar manual kedua untuk obat yang sama.
4. Harga per satuan dikunci pada saat item pertama ditambahkan. Mengedit biaya layanan di Pembayaran tetap mempertahankan subtotal obat. Rincian tersedia pada detail dan cetak tagihan, portal pasien, serta laporan.
5. Mengedit jumlah obat mencatat selisih saja. Penurunan jumlah membutuhkan konfirmasi bahwa selisih masih berada di klinik pada batch asal. Untuk tagihan lunas, jumlah dikunci. Menghapus kunjungan, tagihan atau rekam medis dengan obat yang masih tercatat diserahkan akan ditolak. Koreksi data tidak memproses pengembalian uang atau penarikan obat dari pasien.

## Data Dokter dan Tindakan & Tarif

Untuk instalasi lokal lama jalankan `node db/install-masters.mjs` sebelum menjalankan versi ini. Pada server MySQL lain terapkan `db/masters.sql` sebelum startup. Periksa ketiga profil awal di Data Dokter. Di Data Dokter → Edit → Tambah sesi, pilih hari, jam mulai dan berakhir (WIB) serta menit per pasien. Simpan satu sesi untuk setiap rentang praktik mingguan. Tanpa sesi, dokter tidak menerima janji baru. Catatan bebas tidak menentukan jam. Janji lama tetap berlaku, dengan asumsi 30 menit jika belum ada durasi. Pemesanan melalui Buat janji menampilkan slot per bulan dan diperbarui setiap 20 detik. Gunakan Edit untuk mengubah status menjadi Nonaktif sambil mempertahankan riwayat.

Masukkan kode unik, nama, poli, satuan dan tarif rupiah di Tindakan & Tarif. Pada rekam medis pilih tindakan yang dikerjakan dan jumlahnya. Biaya tambahan hanya untuk layanan di luar tindakan dan obat. Saat melengkapi kunjungan lama, kurangi biaya manual yang sudah tercakup oleh tindakan agar tidak dihitung dua kali. Tindakan tersimpan memakai tarif saat pertama dicatat dan terkunci setelah lunas. Lihat Laporan → Rincian tindakan untuk memeriksa subtotal per kunjungan.
