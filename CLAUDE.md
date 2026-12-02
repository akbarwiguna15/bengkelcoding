Aturan kerja — Bengkel Kode
Repo ini dipakai untuk penelitian deteksi kebuntuan (stuck detection) pada materi HTML/CSS di SMK RPL. Data yang dihasilkan aplikasi ini akan dipakai sebagai data penelitian, bukan hanya untuk produk. Satu event yang salah direkam tidak bisa diperbaiki setelah sesi kelas selesai.
Aturan di bawah ini lahir dari kesalahan yang benar-benar terjadi di proyek ini. Baca sebelum mulai bekerja.
1. Bukti, bukan laporan
Jangan pernah menulis "sudah diperbaiki", "selesai", atau "berhasil" tanpa bukti yang bisa diperiksa orang lain.

* Perubahan database → tunjukkan hasil query.
* Perubahan tampilan → tunjukkan angka hasil pengukuran, bukan deskripsi.
* Event yang direkam → tunjukkan baris event-nya dari tabel.
* Perbaikan bug → tunjukkan kondisi yang dulu gagal sekarang lolos.

Kalau tidak bisa menjalankan sesuatu untuk membuktikannya, katakan tidak bisa. Jangan menggantinya dengan dugaan yang terdengar masuk akal.
Pernah terjadi: `attempt_close` dilaporkan beres tiga kali sebelum benar-benar tersimpan. Layout dilaporkan responsif padahal zoom 200% belum pernah diuji.
2. Jangan menebak penyebab
Kalau penyebab sebuah bug belum ditemukan, katakan belum ditemukan dan tunjukkan apa yang sudah diperiksa. Jangan memperbaiki berdasarkan dugaan.
Urutannya selalu: temukan buktinya → laporkan temuan → baru perbaiki. Untuk bug yang tidak sepele, laporkan temuan dulu dan tunggu persetujuan sebelum mengubah kode.
Pernah terjadi: dua perbaikan berturut-turut dibuat atas dugaan (format test case, lalu `is_hidden`) dan keduanya tidak menyentuh penyebab sebenarnya, yaitu kolom database yang tidak ada.
3. Satu sumber kebenaran
Angka yang sama tidak boleh dihitung dari dua tempat berbeda. Tampilan membaca dari sumber data, bukan menyimpulkan dari angka ringkasan.
Dilarang: menyimpulkan status tiap kriteria dari skor total, menebak isi dari jumlah, menampilkan nilai yang tidak pernah ada di data.
Pernah terjadi: dashboard guru menampilkan "nilai 100, Urgent" karena tabel membaca nilai dari database sementara badge prioritas membaca angka hardcoded yang berbeda.
4. Error tidak boleh menyamar jadi hasil
Kegagalan teknis dan hasil penilaian adalah dua hal berbeda dan harus tampil berbeda.

* Gagal mengirim, gagal menyimpan, server error → pesan kegagalan yang menyebut apa yang gagal.
* Nilai 0 atau kriteria tidak terpenuhi → hasil penilaian.

`catch` tidak boleh meratakan semua kegagalan menjadi satu hasil kosong. Setiap `catch` di jalur API wajib mencatat error aslinya ke log server.
Pernah terjadi: error 500 saat membuat submission ditampilkan ke siswa sebagai "soal ini belum memiliki kriteria penilaian otomatis". Tiga hari dihabiskan mencari bug di tempat yang salah.
5. Migrasi harus terbukti sampai ke database
Menulis migrasi tidak sama dengan menerapkannya. Setelah setiap perubahan schema, buktikan kolomnya benar-benar ada di database produksi dengan query ke `information_schema.columns`.
Pernah terjadi: kolom `test_results_json` ada di schema dan ada di file migrasi, tapi tidak pernah ter-apply ke produksi. Semua `create` gagal dengan 500.
6. Tata letak berlaku untuk semua model pembelajaran
Komponen tampilan siswa dipakai oleh keempat model: Problem Solving, Project Based Learning, Transformatif, Deep Learning. Perbaikan tampilan dibuat di komponen bersama, bukan di salah satu editor saja.
Aturan tetap untuk halaman siswa:

* Tidak boleh ada scroll horizontal pada lebar viewport 360px sampai 1600px.
* Panel editor punya lebar minimum yang masih terbaca (sekitar 420px). Di bawah itu panel menumpuk ke bawah, tidak menyempit terus.
* Tombol tidak boleh terpotong pada lebar berapa pun.
* Preview tidak boleh terpotong; kalau tidak muat di samping, pindah ke bawah.

Uji dengan Playwright pada lebar 600, 768, 1024, dan 1440px. Laporkan untuk tiap lebar: `document.scrollWidth` vs `window.innerWidth`, dan lebar piksel panel editor.
Catatan: siswa di lab memakai zoom browser yang tidak bisa dikontrol. Pada zoom 200%, viewport efektif bisa turun sampai sekitar 600px.
7. Aturan khusus instrumentasi penelitian
Bagian ini menyangkut kualitas data penelitian. Lebih ketat dari sisanya.
Iframe probe. Jangan pernah memasang `allow-same-origin` bersama `allow-scripts` pada iframe yang menjalankan kode siswa. Kode siswa akan bisa menjangkau session dan localStorage aplikasi. Komunikasi keluar hanya lewat `postMessage`.
ID asli. Event hanya boleh direkam dengan `student_id`, `class_id`, `task_id`, dan `attempt_id` yang asli dari database. Dilarang keras memakai nilai contoh seperti `"demo-class"` atau `"1"`. Pernah terjadi: 694 dari 701 event tidak bisa dipakai karena ID-nya hardcoded.
Ambang. Semua angka ambang hanya boleh ada di `src/lib/stuck/thresholds.ts`. Dilarang menulis angka ambang di tempat lain. Semua angka di sana masih tebakan dan belum dikalibrasi — jangan dipakai untuk menyimpulkan apa pun tentang siswa sungguhan.
Pengukuran CSS. Nilai properti CSS selalu dibaca dengan `getComputedStyle` di dalam iframe probe pada ukuran asli. Tidak pernah dari geometri elemen yang sedang ditampilkan (`getBoundingClientRect`, `offsetWidth`), karena itu terpengaruh skala tampilan.
Zoom. Rekam `window.devicePixelRatio` dan rasio zoom pada setiap event render dan pada `attempt_open`. Perubahan zoom di tengah sesi mengubah semua computed style serentak dan akan terlihat seperti render berubah tanpa edit. Tanpa jejak zoom, sinyal palsu itu tidak bisa dikenali saat analisis.
Deteksi otomatis. Hanya model Problem Solving yang boleh memicu deteksi kebuntuan otomatis. Angkat tangan dan badge triase (Urgent/Tinggi/Sedang) berlaku untuk keempat model.
Kalimat untuk guru. Alasan yang ditampilkan ke guru harus menyebut bukti yang bisa diperiksa, bukan kesimpulan tentang siswa. Buruk: "Siswa kesulitan memahami flexbox". Baik: "Selector .nav tidak mengenai elemen mana pun sejak menit ke-2".
8. Jangan merusak pekerjaan siswa
Kode siswa tidak boleh hilang karena tindakan aplikasi. Setelah mengirim jawaban, kode tetap di editor dan hasil penilaian muncul di tempat yang sama. Jangan me-reset editor, jangan unmount komponen editor untuk menampilkan loading.
Pernah terjadi: `fetchData()` setelah submit memicu loading state yang meng-unmount editor, sehingga kode siswa hilang tanpa pesan apa pun.
9. Batas pekerjaan
Kerjakan yang diminta. Kalau menemukan masalah lain di luar itu, laporkan dan tunggu, jangan langsung perbaiki. Perubahan yang tidak diminta menyulitkan pelacakan kalau ada yang rusak.
