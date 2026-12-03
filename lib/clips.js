'use strict';
/**
 * clips.js — bank judul klip per kategori + pembuatan klip draft di server.
 *
 * Dua mode pembuatan klip:
 *  1. Video-aware (utama): kalau server berhasil mengambil metadata video
 *     (judul + channel, mis. lewat oEmbed YouTube), judul/deskripsi/
 *     hashtag klip diturunkan dari judul video ASLI — jadi klipnya
 *     nyambung dengan isi video yang ditempel pengguna.
 *  2. Bank kategori (fallback): kalau metadata tidak bisa diambil
 *     (link non-YouTube, video privat/dihapus, atau fetch gagal),
 *     klip dipilih dari bank judul per kategori seperti sebelumnya.
 *
 * Klip yang dihasilkan adalah DRAFT metadata (judul, deskripsi, hashtag,
 * caption karaoke, skor viral, durasi, titik awal) yang dibuat & disimpan
 * di server untuk akun yang sedang masuk. Pemotongan video sungguhan
 * (ffmpeg / AI transkripsi) belum ada di versi ini; itu butuh worker
 * video terpisah.
 */
const crypto = require('crypto');

const BANK = {"podcast":[{"t":"“Uang Itu Bukan Tujuan, Tapi Alat” — Mindset yang Mengubah Hidupnya","d":"Pengakuan jujur soal titik terendah sebelum bisnisnya tembus miliaran pertama.","tags":"#mindset #bisnis #podcast","cap":"uang itu bukan <em>TUJUAN</em>, tapi <em>ALAT</em>","words":["Uang","itu","bukan","tujuan,","tapi","alat","buat","beli","kebebasan","waktu."],"start":"42:17"},{"t":"Kesalahan Terbesar Anak Muda Umur 20-an Menurutnya","d":"Satu kebiasaan yang kelihatan sepele tapi diam-diam ngabisin masa depan.","tags":"#selfimprovement #anakmuda","cap":"kesalahan terbesar itu <em>NUNDA</em> mulai","words":["Kesalahan","terbesar","anak","muda","itu","satu:","nunda","mulai","dengan","alasan","belum","siap."],"start":"18:03"},{"t":"Cerita Gagal 7 Kali Sebelum Akhirnya Berhasil","d":"Bagian paling emosional — semua orang di studio ikut terdiam.","tags":"#inspirasi #gagal #bangkit","cap":"aku gagal <em>TUJUH KALI</em> sebelum ini jalan","words":["Aku","gagal","tujuh","kali,","dan","yang","kedelapan","itu","yang","mengubah","semuanya."],"start":"57:44"},{"t":"Rumus 3 Pertanyaan Sebelum Ambil Keputusan Besar","d":"Framework simpel yang dia pakai buat semua keputusan bisnisnya.","tags":"#framework #keputusan #bisnis","cap":"tanya <em>TIGA HAL</em> ini dulu ke diri sendiri","words":["Sebelum","keputusan","besar,","tanya","tiga","hal","ini","dulu","ke","diri","sendiri."],"start":"1:04:29"},{"t":"Kenapa Dia Berhenti Ngejar Validasi Orang Lain","d":"Momen reflektif yang paling banyak di-quote pendengar episode ini.","tags":"#mentalhealth #refleksi","cap":"validasi orang itu <em>NGAK ADA HABISNYA</em>","words":["Validasi","orang","itu","nggak","ada","habisnya,","serius,","capek","sendiri","nanti."],"start":"26:51"},{"t":"Rahasia Konsisten: Bukan Motivasi, Tapi Sistem","d":"Dia membongkar rutinitas hariannya yang membosankan tapi efektif.","tags":"#konsisten #produktivitas","cap":"yang menang itu <em>SISTEM</em>, bukan motivasi","words":["Yang","menang","itu","bukan","yang","paling","termotivasi,","tapi","yang","punya","sistem."],"start":"33:12"},{"t":"Jawaban Nyelekit Saat Ditanya Soal Pesaing","d":"Satu kalimat yang langsung jadi potongan paling dibagikan dari episode ini.","tags":"#viral #podcastindonesia","cap":"pesaingku itu <em>DIRIKU YANG KEMARIN</em>","words":["Pesaingku?","Diriku","yang","kemarin.","Yang","lain","nggak","pernah","aku","hitung."],"start":"49:37"},{"t":"Pelajaran dari Ayahnya yang Nggak Pernah Dia Lupa","d":"Cerita personal yang bikin host-nya ikut berkaca-kaca.","tags":"#keluarga #pelajaranhidup","cap":"kata ayahku: <em>JANGAN UTANG</em> buat gaya","words":["Kata","ayahku","dulu:","jangan","pernah","utang","cuma","buat","kelihatan","kaya."],"start":"1:12:05"},{"t":"Cara Dia Negosiasi Gaji Pertama Kali (dan Berhasil)","d":"Teknik negosiasi langkah demi langkah, lengkap dengan kalimat persisnya.","tags":"#karier #negosiasi #gaji","cap":"jangan sebut <em>ANGKA DULUAN</em>, biar mereka","words":["Jangan","pernah","sebut","angka","duluan,","biar","mereka","yang","buka","harga","pertama."],"start":"21:48"},{"t":"Prediksi Berani Soal AI 5 Tahun ke Depan","d":"Pendapat kontroversial yang memicu debat panjang di kolom komentar.","tags":"#ai #masadepan #teknologi","cap":"AI nggak gantiin kamu, <em>ORANG LAIN</em> yang iya","words":["AI","nggak","akan","gantiin","kamu.","Orang","lain","yang","pakai","AI,","itu","yang","iya."],"start":"1:21:33"}],"gaming":[{"t":"CLUTCH 1 vs 4 di Detik Terakhir — Chat Sampai Meledak!","d":"Momen paling menegangkan di stream minggu ini, reaction-nya nggak ternilai.","tags":"#gaming #clutch #viral","cap":"SATU LAWAN <em>EMPAT</em>, dan dia MENANG","words":["Satu","lawan","empat,","semua","bilang","udah","habis,","dan","dia","malah","menang!"],"start":"1:32:10"},{"t":"Bug Paling Absurd yang Pernah Ada di Game Ini","d":"Karakternya tembus peta dan satu lobby ketawa semua.","tags":"#bug #lucu #gaming","cap":"dia <em>TEMBUS PETA</em> dong, ngakak!","words":["Liat","ini,","dia","tembus","peta","dong!","Satu","lobby","ngakak","semua!"],"start":"48:26"},{"t":"Reaksi Kalah Karena Lag di Turnamen — “SUMPAAH!”","d":"Satu detik lag yang mengubah hasil pertandingan, ekspresinya priceless.","tags":"#esports #rage #momen","cap":"LAG <em>SATU DETIK</em> ngubah segalanya","words":["Sumpah,","lag","satu","detik","doang","dan","pertandingannya","berubah","total!"],"start":"2:05:41"},{"t":"Tips Aim yang Nggak Pernah Diajarkan Siapapun","d":"Pengaturan sensitivitas yang dia rahasiakan selama dua tahun.","tags":"#tips #fps #aim","cap":"turunin sensitivitas ke <em>SEGINI</em>, percaya deh","words":["Turunin","sensitivitas","ke","segini,","percaya","deh,","aim","kamu","langsung","beda."],"start":"15:19"},{"t":"Jump Scare Paling Parah — Kursinya Sampai Jatuh","d":"Streamer-nya teriak sekencang-kencangnya, donasi langsung berdatangan.","tags":"#horror #jumpscare #streamer","cap":"kursinya <em>JATUH</em> saking kagetnya","words":["Dia","kaget","sampai","kursinya","jatuh,","dan","chat","langsung","banjir","donasi!"],"start":"59:02"},{"t":"Comeback dari Skor 0–12, Ini yang Dia Lakukan","d":"Strategi gila di babak kedua yang membalikkan pertandingan mustahil.","tags":"#comeback #esports","cap":"dari 0-12 jadi <em>MENANG</em>, gimana caranya?","words":["Dari","nol","dua","belas,","semua","udah","nyerah,","tapi","babak","kedua","beda","cerita."],"start":"1:47:55"},{"t":"Donatur Misterius Ngasih Rp10 Juta di Tengah Stream","d":"Reaksi tulusnya saat notifikasi donasi terbesar masuk.","tags":"#donasi #streamer #haru","cap":"<em>SEPULUH JUTA</em> dari orang tak dikenal","words":["Ada","yang","donasi","sepuluh","juta,","dan","dia","nggak","bisa","ngomong","apa-apa."],"start":"36:44"},{"t":"Ranking Senjata Paling Overpowered Season Ini","d":"Peringkat kontroversial yang memicu debat di chat selama 20 menit.","tags":"#tierlist #meta #gaming","cap":"senjata ini <em>WAJIB DILARANG</em> sih","words":["Senjata","ini","tuh","harusnya","dilarang,","terlalu","kuat","buat","season","ini."],"start":"08:31"},{"t":"Speedrun Rekor Pribadi — Kurang 2 Detik dari Rekor Dunia","d":"Run nyaris sempurna yang bikin dia terdiam beberapa detik.","tags":"#speedrun #rekor","cap":"kurang <em>DUA DETIK</em> dari rekor dunia!","words":["Kurang","dua","detik","doang","dari","rekor","dunia,","dia","sampai","terdiam."],"start":"1:14:08"},{"t":"Momen Haru: Main Bareng Adiknya Setelah 5 Tahun","d":"Duo kakak-adik yang bikin penonton stream ikut menangis.","tags":"#keluarga #gaming #haru","cap":"lima tahun nggak main bareng, <em>AKHIRNYA</em>","words":["Lima","tahun","nggak","main","bareng,","dan","malam","ini","akhirnya","terjadi","lagi."],"start":"2:22:17"}],"edukasi":[{"t":"Kenapa Kita Lupa 90% yang Kita Pelajari (dan Cara Ngatasinnya)","d":"Penjelasan kurva lupa dengan contoh yang langsung nempel di kepala.","tags":"#belajar #psikologi #edukasi","cap":"otakmu <em>MENGHAPUS</em> 90% pelajaranmu","words":["Otakmu","menghapus","sembilan","puluh","persen","pelajaran,","kecuali","kamu","lakukan","ini."],"start":"04:12"},{"t":"Trik Menghafal 10x Lebih Cepat: Metode Istana Memori","d":"Demonstrasi langsung menghafal 20 kata dalam waktu kurang dari semenit.","tags":"#memori #tiptrik #belajar","cap":"hafal 20 kata dalam <em>60 DETIK</em>","words":["Dua","puluh","kata,","enam","puluh","detik,","dan","semuanya","nempel","pakai","metode","ini."],"start":"11:47"},{"t":"Kesalahan Grammar yang Dilakukan 95% Orang Indonesia","d":"Pembahasan ringan soal kesalahan yang bahkan penutur mahir pun lakukan.","tags":"#bahasainggris #grammar","cap":"95% orang salah di <em>KALIMAT INI</em>","words":["Sembilan","puluh","lima","persen","orang","Indonesia","salah","di","kalimat","yang","satu","ini."],"start":"19:30"},{"t":"Rumus Matematika yang Ternyata Semudah Ini","d":"Cara pandang baru yang bikin soal paling ditakuti jadi terasa main-main.","tags":"#matematika #sekolah","cap":"rumus ini <em>SEMUDAH</em> bagi-bagian kue","words":["Rumus","ini","sebenarnya","semudah","bagi-bagi","kue,","asal","kamu","lihat","dari","sini."],"start":"27:05"},{"t":"Sejarah yang Nggak Diajarkan di Sekolah: Bagian Paling Seru","d":"Fakta mengejutkan yang mengubah cara pandang soal peristiwa terkenal.","tags":"#sejarah #fakta","cap":"yang ini <em>NGAK ADA</em> di buku paketmu","words":["Bagian","sejarah","yang","satu","ini","nggak","pernah","masuk","buku","paketmu,","sayangnya."],"start":"33:58"},{"t":"Cara Baca Buku 300 Halaman dalam 3 Hari (Tanpa Speed Reading)","d":"Sistem catatan sederhana yang dia pakai untuk ratusan buku.","tags":"#buku #bacabuku #produktivitas","cap":"300 halaman, <em>3 HARI</em>, tanpa paksaan","words":["Tiga","ratus","halaman","dalam","tiga","hari","itu","mungkin,","tanpa","speed","reading","sekalipun."],"start":"41:21"},{"t":"Kenapa Multitasking Itu Mitos — Bukti dari Sains","d":"Eksperimen sederhana yang bisa kamu coba sendiri di rumah.","tags":"#sains #fokus #otak","cap":"multitasking itu <em>MITOS</em>, ini buktinya","words":["Multitasking","itu","mitos,","dan","kamu","bisa","membuktikannya","sendiri","dalam","semenit."],"start":"49:44"},{"t":"3 Kata Bahasa Inggris yang Artinya Sering Tertukar","d":"Penjelasan dengan contoh kalimat yang langsung bisa dipakai.","tags":"#bahasainggris #kosakata","cap":"tiga kata ini <em>SELALU</em> tertukar","words":["Tiga","kata","ini","selalu","tertukar,","padahal","bedanya","jelas","banget","kalau","tahu","triknya."],"start":"56:09"},{"t":"Teknik Feynman: Pahami Apapun dalam 4 Langkah","d":"Metode belajar dari fisikawan Nobel yang dijelaskan tanpa ribet.","tags":"#feynman #belajar #teknik","cap":"paham apapun dalam <em>4 LANGKAH</em>","words":["Kalau","kamu","nggak","bisa","jelaskan","dengan","sederhana,","berarti","belum","benar-benar","paham."],"start":"1:02:37"},{"t":"Fakta Tubuh Manusia yang Bikin Kamu Terdiam","d":"Satu fakta anatomi yang terdengar mustahil tapi benar adanya.","tags":"#fakta #sains #tubuh","cap":"tubuhmu bisa ini dan kamu <em>NGAK SADAR</em>","words":["Tubuhmu","melakukan","hal","ini","setiap","hari,","dan","kamu","nggak","pernah","menyadarinya."],"start":"1:10:52"}],"komedi":[{"t":"Cerita Ojol Paling Absurd: Penumpangnya Ternyata…","d":"Plot twist di akhir cerita yang bikin satu studio ngakak brutal.","tags":"#standup #komedi #lucu","cap":"penumpangnya ternyata <em>MANTAN GURUKU</em>","words":["Penumpangnya","turun,","lihat","mukaku,","dan","ternyata","dia","mantan","guruku","sendiri!"],"start":"07:41"},{"t":"Perbedaan Anak Kos vs Anak Rumahan — Akurat Banget","d":"Observasi receh yang terlalu relate buat semua perantau.","tags":"#anakkos #relate #komedi","cap":"anak kos itu <em>SPESIES LAIN</em> sih","words":["Anak","kos","itu","spesies","lain,","tanggal","tua","aja","masih","bisa","ketawa."],"start":"15:26"},{"t":"Ibu-ibu di Grup WhatsApp Keluarga Itu Level Lain","d":"Impersonasi chat keluarga yang persis seperti aslinya.","tags":"#keluarga #whatsapp #lucu","cap":"grup keluarga itu <em>ARENA GLADIATOR</em>","words":["Grup","WhatsApp","keluarga","itu","bukan","grup,","itu","arena","gladiator","ibu-ibu."],"start":"22:58"},{"t":"Pengalaman Interview Kerja Paling Memalukan","d":"Jawaban jujur yang seharusnya tidak pernah dia ucapkan ke HRD.","tags":"#kerja #interview #standup","cap":"aku jawab <em>SEJUJURNYA</em>, dan itu salah","words":["HRD-nya","tanya","kelemahanku,","dan","aku","jawab","sejujurnya,","itu","kesalahan","besar."],"start":"31:14"},{"t":"Kenapa Cowok Selalu Bilang “Udah Dekat” Padahal…","d":"Materi klasik yang dibawakan ulang dengan sudut pandang baru.","tags":"#relate #komedi #pasangan","cap":"“udah dekat” versi cowok itu <em>BOHONG</em>","words":["Kalau","cowok","bilang","udah","dekat,","itu","artinya","baru","aja","keluar","rumah."],"start":"39:47"},{"t":"Momen Salah Panggil Nama di Depan Umum","d":"Kejadian memalukan yang masih menghantuinya sampai sekarang.","tags":"#malu #cerita #lucu","cap":"aku panggil dia <em>“MAMA”</em>, di kantor","words":["Aku","panggil","atasanku","dengan","sebutan","mama,","di","depan","satu","kantor."],"start":"46:03"},{"t":"Logika Belanja Cewek vs Cowok di Minimarket","d":"Perbandingan dua menit yang bikin penonton tepuk tangan berdiri.","tags":"#belanja #relate #standup","cap":"cowok: 1 barang. cewek: <em>1 TROLI</em>","words":["Cowok","masuk","minimarket","beli","satu","barang.","Cewek","masuk,","keluar","bawa","satu","troli."],"start":"53:39"},{"t":"Cerita Kencan Pertama yang Gagal Total dalam 5 Menit","d":"Semuanya salah sejak kalimat pertama, dan makin parah.","tags":"#kencan #gagal #komedi","cap":"gagal total dalam <em>LIMA MENIT</em>","words":["Kencan","pertamaku","gagal","total","dalam","lima","menit,","dan","itu","baru","pemanasan."],"start":"1:01:22"},{"t":"Tetangga Kos yang Suaranya Mengalahkan Alarm","d":"Impersonasi tetangga yang terlalu akurat sampai penonton histeris.","tags":"#kos #tetangga #lucu","cap":"alarm kalah sama <em>SUARA DIA</em>","words":["Alarmku","kalah","sama","suara","tetangga","kosku,","tiap","pagi,","tanpa","gagal."],"start":"1:09:48"},{"t":"Closing Legendaris: “Dan Sejak Itu Saya Kapok…”","d":"Penutup show yang jadi potongan paling banyak dibagikan minggu ini.","tags":"#standup #closing #viral","cap":"sejak itu saya <em>KAPOK</em>, titik, selesai","words":["Dan","sejak","hari","itu,","saya","kapok,","titik,","nggak","pakai","tapi,","selesai."],"start":"1:17:31"}],"bisnis":[{"t":"Dari Modal Rp500 Ribu Jadi Omzet Rp1 Miliar — Langkah Pertamanya","d":"Strategi validasi produk yang bisa ditiru siapa pun tanpa modal besar.","tags":"#bisnis #umkm #omzet","cap":"modal 500 ribu, langkahnya <em>INI</em> doang","words":["Modalnya","cuma","lima","ratus","ribu,","dan","langkah","pertamanya","sesederhana","ini."],"start":"06:18"},{"t":"Kenapa 90% Bisnis Makanan Mati di Tahun Pertama","d":"Tiga penyebab yang jarang disadari pemilik usaha baru.","tags":"#kuliner #bisnis #umkm","cap":"90% mati karena <em>HAL SEPELE</em> ini","words":["Sembilan","puluh","persen","bisnis","makanan","mati","karena","hal","sepele","yang","satu","ini."],"start":"14:52"},{"t":"Cara Baca Laporan Keuangan Tanpa Background Akuntansi","d":"Penjelasan 5 menit yang bikin angka-angka itu akhirnya masuk akal.","tags":"#keuangan #bisnis #belajar","cap":"cukup lihat <em>TIGA ANGKA</em> ini aja","words":["Kamu","nggak","perlu","jadi","akuntan,","cukup","lihat","tiga","angka","ini","saja."],"start":"23:07"},{"t":"Strategi Harga Psikologis yang Dipakai Brand Besar","d":"Kenapa Rp99.000 terasa jauh lebih murah dari Rp100.000 — dan cara pakainya.","tags":"#marketing #harga #psikologi","cap":"selisih <em>SERIBU</em> yang mengubah segalanya","words":["Selisih","seribu","rupiah","bisa","mengubah","keputusan","beli","seseorang,","ini","alasannya."],"start":"31:44"},{"t":"Kesalahan Rekrutmen yang Menghabiskan Rp200 Juta","d":"Kisah nyata salah rekrut dan sistem yang dia bangun setelahnya.","tags":"#hrd #rekrutmen #bisnis","cap":"satu orang salah = <em>200 JUTA</em> melayang","words":["Satu","orang","yang","salah","direkrut","menghabiskan","dua","ratus","juta,","begini","ceritanya."],"start":"40:29"},{"t":"Framework Konten yang Menghasilkan 1.000 Order Pertama","d":"Rumus konten jualan tanpa terlihat seperti iklan.","tags":"#konten #jualanonline #marketing","cap":"1.000 order dari <em>KONTEN ORGANIK</em>","words":["Seribu","order","pertama","itu","datang","dari","konten","organik,","bukan","iklan","berbayar."],"start":"48:13"},{"t":"Kapan Harus Berani Naikkan Harga (Sinyal-sinyalnya)","d":"Empat tanda bisnismu sudah terlalu murah untuk kualitasnya.","tags":"#harga #strategi #bisnis","cap":"kalau 4 tanda ini ada, <em>NAIKKAN HARGA</em>","words":["Kalau","empat","tanda","ini","muncul,","itu","artinya","hargamu","sudah","terlalu","murah."],"start":"57:36"},{"t":"Negosiasi dengan Supplier: Kalimat Pembuka yang Ampuh","d":"Kalimat persis yang dia pakai untuk dapat harga 30% lebih murah.","tags":"#negosiasi #supplier #umkm","cap":"satu kalimat, harga turun <em>30%</em>","words":["Satu","kalimat","pembuka","ini","bikin","harga","supplier","turun","tiga","puluh","persen."],"start":"1:05:02"},{"t":"Pelajaran dari Kompetitor yang Hampir Membunuhnya","d":"Alih-alih panik, dia membedah strategi pesaingnya satu per satu.","tags":"#kompetitor #strategi","cap":"kompetitor itu <em>GURU GRATIS</em> terbaik","words":["Kompetitor","yang","hampir","membunuh","bisnisku","justru","jadi","guru","gratis","terbaikku."],"start":"1:13:47"},{"t":"Rencana 90 Hari Menyelamatkan Bisnis yang Sekarat","d":"Langkah darurat minggu demi minggu yang dia berikan ke peserta mentoring.","tags":"#bisnis #mentoring #strategi","cap":"90 hari buat <em>BALIKIN</em> bisnis sekarat","words":["Bisnis","sekarat","masih","bisa","diselamatkan","dalam","sembilan","puluh","hari,","asal","urutannya","benar."],"start":"1:22:19"}],"musik":[{"t":"Bagian Chorus yang Bikin Merinding Setiap Kali Dinyanyikan","d":"Puncak lagu yang selalu jadi momen paling ditunggu penonton live session.","tags":"#musik #akustik #cover","cap":"chorus ini <em>SELALU</em> bikin merinding","words":["Setiap","chorus","ini","dinyanyikan,","satu","ruangan","selalu","ikut","merinding","bersama."],"start":"03:26"},{"t":"Cerita di Balik Lagu: Ditulis dalam Satu Malam Patah Hati","d":"Pengakuan jujur soal malam lagu ini tercipta.","tags":"#ceritalagu #musisi","cap":"ditulis dalam <em>SATU MALAM</em> patah hati","words":["Lagu","ini","ditulis","dalam","satu","malam,","tepat","setelah","patah","hati","terbesarnya."],"start":"09:51"},{"t":"Teknik Vokal yang Bikin Suara Terdengar “Mahal”","d":"Demonstrasi sebelum-sesudah yang perbedaannya langsung terasa.","tags":"#vokal #tipsmenyanyi","cap":"suara “mahall” itu soal <em>TEKNIK</em> ini","words":["Suara","yang","terdengar","mahal","itu","bukan","bawaan","lahir,","tapi","teknik","yang","satu","ini."],"start":"17:14"},{"t":"Improvisasi Gitar yang Nggak Sengaja Jadi Bagian Terbaik","d":"Kesalahan kecil di tengah lagu yang justru jadi favorit pendengar.","tags":"#gitar #improvisasi #live","cap":"bagian terbaiknya justru <em>KEPLESET</em>","words":["Bagian","terbaik","lagu","ini","justru","datang","dari","kepleset","yang","nggak","disengaja."],"start":"24:39"},{"t":"Duet Dadakan dengan Penonton — Harmoninya Gila","d":"Penonton yang diajak naik panggung ternyata punya suara luar biasa.","tags":"#duet #live #viral","cap":"penonton ini suaranya <em>GILA</em> sih","words":["Penonton","yang","diajak","naik","panggung","ternyata","punya","suara","sekelas","penyanyi","profesional."],"start":"32:08"},{"t":"Aransemen Ulang Lagu Lawas yang Bikin Nostalgia Pecah","d":"Versi akustik pelan yang mengubah total rasa lagunya.","tags":"#nostalgia #akustik #cover","cap":"versi ini bikin <em>NOSTALGIA PECAH</em>","words":["Versi","pelan","ini","mengubah","total","rasa","lagunya,","dan","semua","orang","langsung","nostalgia."],"start":"40:47"},{"t":"High Note Terakhir yang Akhirnya Tembus Setelah 3 Tahun","d":"Momen keberhasilan yang dia latih bertahun-tahun, terekam live.","tags":"#highnote #vokal #haru","cap":"3 tahun latihan buat <em>SATU NADA</em> ini","words":["Tiga","tahun","latihan","cuma","buat","satu","nada","ini,","dan","malam","ini","akhirnya","tembus."],"start":"49:23"},{"t":"Medley 5 Lagu dalam 1 Menit — Transisinya Mulus Banget","d":"Potongan paling teknis dari sesi ini, favorit para musisi di komentar.","tags":"#medley #musisi #skill","cap":"5 lagu, 1 menit, <em>TANPA JEDA</em>","words":["Lima","lagu","dalam","satu","menit,","tanpa","jeda,","dan","transisinya","mulus","banget."],"start":"57:56"},{"t":"Lagu Original yang Belum Pernah Dirilis, Dibawakan Pertama Kali","d":"Premiere eksklusif yang cuma ada di sesi live ini.","tags":"#original #premiere #musik","cap":"lagu ini <em>BELUM RILIS</em> di mana pun","words":["Lagu","ini","belum","pernah","dirilis","di","mana","pun,","dan","malam","ini","pertama","kalinya."],"start":"1:06:31"},{"t":"Penutup: Semua Penonton Bernyanyi Bersama","d":"Finale hangat yang menutup sesi dengan satu suara.","tags":"#live #penutup #bersama","cap":"satu ruangan, <em>SATU SUARA</em>","words":["Di","lagu","terakhir,","satu","ruangan","bernyanyi","bersama,","dan","nggak","ada","yang","mau","pulang."],"start":"1:15:04"}]};

/** Bersihkan judul video: rapikan spasi/tanda baca berlebih, batasi panjang. */
function cleanTitle(title) {
  let t = String(title || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/[.]{2,}/g, '.').replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?');
  if (t.length > 90) {
    t = t.slice(0, 90);
    const cut = t.lastIndexOf(' ');
    if (cut > 40) t = t.slice(0, cut);
    t = t.trim() + '…';
  }
  return t;
}

/** Judul versi pendek (~50 karakter) untuk dipakai di dalam judul klip. */
function shortTitle(title) {
  const t = cleanTitle(title);
  if (t.length <= 52) return t;
  const cut = t.slice(0, 52).lastIndexOf(' ');
  return (cut > 25 ? t.slice(0, cut) : t.slice(0, 52)).trim() + '…';
}

/** Kata-kata judul video untuk caption karaoke & hashtag. */
function titleWords(title) {
  return cleanTitle(title).replace(/[.…!?"“”'()#]/g, '').split(' ').filter(Boolean);
}

function titleTags(title, channel) {
  const seen = new Set();
  const out = [];
  const push = (w) => {
    const tag = String(w || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (tag.length >= 3 && !seen.has(tag)) { seen.add(tag); out.push('#' + tag); }
  };
  titleWords(title).slice(0, 6).forEach(push);
  String(channel || '').split(/[\s_-]+/).forEach(push);
  return out.slice(0, 4);
}

/**
 * Template hook per kategori — [judul, deskripsi], dengan placeholder:
 *   {short}   judul video versi pendek
 *   {title}   judul video lengkap (sudah dibersihkan)
 *   {channel} nama channel / pembuat video
 */
const HOOKS = {
  gaming: [
    ['{short} — Momen yang Bikin Chat Meledak', 'Potongan paling seru dari "{title}" — momen yang bikin penonton {channel} rame di chat.'],
    ['"{short}" — Bagian Paling Seru Menurut Penonton', 'Bagian dari "{title}" ini paling banyak dibicarakan penonton.'],
    ['{channel} Main {short} — Detik Paling Menegangkan', 'Detik-detik paling menegangkan dari "{title}".'],
    ['Kenapa Semua Orang Ngomongin "{short}"', '"{title}" lagi ramai dibahas — ini momen yang bikin orang penasaran.'],
    ['{short} — Reaksi {channel} yang Paling Jujur', 'Reaksi spontan {channel} di "{title}" — tanpa dibuat-buat.'],
    ['Bagian Ini dari "{short}" Wajib Kamu Tonton', 'Kalau cuma sempat nonton satu menit dari "{title}", tonton bagian ini.'],
    ['{short}: Dari Awal Sampai Plot Twist-nya', 'Rangkuman momen terbaik "{title}" — dari pembuka sampai twist di akhir.'],
    ['Kompilasi Momen Terbaik "{short}"', 'Momen-momen pilihan dari "{title}" ({channel}) dalam satu klip padat.'],
  ],
  podcast: [
    ['{short} — Satu Kalimat yang Mengubah Cara Pandang', 'Kutipan paling kuat dari "{title}" — dijamin bikin mikir.'],
    ['"{short}" — Cerita Paling Jujur di Episode Ini', 'Bagian paling jujur dari "{title}" ({channel}).'],
    ['{channel} Bahas {short} — Ini Intinya', 'Inti pembahasan "{title}" dalam satu potongan padat.'],
    ['Kenapa "{short}" Layak Kamu Dengarkan', 'Alasan episode "{title}" ini banyak dibagikan ulang.'],
    ['{short} — Pelajaran yang Nggak Dia Lupakan', 'Pelajaran dari "{title}" yang membekas.'],
    ['Momen Paling Emosional di "{short}"', 'Bagian yang bikin suasana ikut terdiam di "{title}".'],
    ['{short}: Pertanyaan yang Bikin Terdiam', 'Satu pertanyaan di "{title}" yang jawabannya nggak terduga.'],
    ['Rangkuman Terbaik "{short}" dalam 60 Detik', 'Poin-poin penting "{title}" ({channel}) tanpa basa-basi.'],
  ],
  edukasi: [
    ['{short} — Penjelasan Paling Gampang Dipahami', 'Penjelasan paling sederhana dari "{title}" — langsung nempel.'],
    ['"{short}" — Fakta yang Bikin Kamu Kaget', 'Fakta mengejutkan dari "{title}" yang jarang diketahui orang.'],
    ['{channel} Jelaskan {short} — Ini Caranya', 'Cara {channel} menjelaskan "{title}" langkah demi langkah.'],
    ['Kenapa "{short}" Penting Buat Kamu', 'Alasan "{title}" layak kamu tonton sampai habis.'],
    ['{short} — Trik yang Langsung Bisa Dipakai', 'Trik praktis dari "{title}" yang bisa langsung kamu coba.'],
    ['Satu Kesalahan di "{short}" yang Sering Dilakukan', 'Kesalahan umum yang dibahas di "{title}" — jangan sampai kamu lakukan.'],
    ['{short}: Belajar Sambil Ketawa', 'Belajar "{title}" dengan cara yang ringan dan menyenangkan.'],
    ['Rangkuman "{short}" — Poin Pentingnya Saja', 'Poin-poin penting "{title}" ({channel}) dalam satu klip.'],
  ],
  komedi: [
    ['{short} — Bagian Paling Ngakak', 'Bagian paling lucu dari "{title}" — siap-siap ngakak.'],
    ['"{short}" — Plot Twist yang Nggak Ketebak', 'Plot twist di "{title}" yang bikin satu ruangan ketawa.'],
    ['{channel} Bawakan {short} — Penonton Ngakak', 'Penonton ikut ngakak saat {channel} membawakan "{title}".'],
    ['Kenapa "{short}" Bikin Ketawa Terus', '"{title}" ini lucunya nggak habis-habis — ini alasannya.'],
    ['{short} — Momen Paling Relate', 'Momen dari "{title}" yang terlalu relate buat banyak orang.'],
    ['Bagian Ini dari "{short}" Paling Banyak Dibagikan', 'Potongan "{title}" yang paling sering dibagikan ulang.'],
    ['{short}: Dari Canggung Jadi Legendaris', 'Dari momen canggung jadi legendaris di "{title}".'],
    ['Kompilasi Lawakan Terbaik "{short}"', 'Lawakan-lawakan terbaik dari "{title}" ({channel}).'],
  ],
  bisnis: [
    ['{short} — Pelajaran Bisnis Paling Mahal', 'Pelajaran bisnis dari "{title}" yang harganya mahal kalau dipelajari sendiri.'],
    ['"{short}" — Strategi yang Bisa Kamu Tiru', 'Strategi dari "{title}" yang bisa langsung kamu terapkan.'],
    ['{channel} Bahas {short} — Ini Langkah Pertamanya', 'Langkah pertama dari pembahasan "{title}" menurut {channel}.'],
    ['Kenapa "{short}" Penting Buat Pebisnis', 'Alasan "{title}" wajib ditonton pebisnis dan calon pebisnis.'],
    ['{short} — Kesalahan yang Harus Dihindari', 'Kesalahan yang dibahas di "{title}" — hindari sebelum terlambat.'],
    ['Rumus Sukses dari "{short}"', 'Rumus yang dibagikan di "{title}" — sederhana tapi jarang dilakukan.'],
    ['{short}: Dari Nol Sampai Tembus', 'Perjalanan dari nol sampai tembus seperti di "{title}".'],
    ['Satu Keputusan di "{short}" yang Mengubah Segalanya', 'Satu keputusan di "{title}" yang mengubah jalannya semuanya.'],
  ],
  musik: [
    ['{short} — Bagian yang Bikin Merinding', 'Bagian dari "{title}" yang bikin merinding setiap kali didengar.'],
    ['"{short}" — Chorus Paling Ikonik', 'Chorus paling ikonik dari "{title}" — pasti langsung ikut nyanyi.'],
    ['{channel} Bawakan {short} — Live Session', 'Live session "{title}" dari {channel} — versi yang ini beda.'],
    ['Kenapa "{short}" Enak Didengar Berulang Kali', '"{title}" ini nggak pernah bosan didengar — ini alasannya.'],
    ['{short} — Momen Paling Haru', 'Momen paling haru dari "{title}" yang bikin penonton terdiam.'],
    ['Bagian Ini dari "{short}" Paling Ditunggu', 'Bagian dari "{title}" yang selalu ditunggu penonton.'],
    ['{short}: Dari Intro Sampai Akhir', 'Perjalanan "{title}" dari intro sampai akhir — semuanya enak.'],
    ['Versi Terbaik "{short}" Menurut Penonton', 'Versi "{title}" yang paling disukai penonton ({channel}).'],
  ],
};

const BASE_TAGS = {
  podcast: '#podcast #viral', gaming: '#gaming #viral', edukasi: '#edukasi #belajar',
  komedi: '#komedi #lucu', bisnis: '#bisnis #viral', musik: '#musik #viral',
};

/** Bangun klip dari judul video asli (mode video-aware). */
function buildFromVideo(opts) {
  const title = cleanTitle(opts.videoTitle);
  const channel = String(opts.videoChannel || 'kreatornya').trim() || 'kreatornya';
  const category = opts.category;
  const count = opts.count;
  const duration = String(opts.duration || '60');
  const seedHex = crypto.createHash('sha256').update((opts.url || '') + '|' + title + '|' + Date.now() + '|' + crypto.randomBytes(8).toString('hex')).digest('hex');
  const rnd = seededRandom(seedHex);
  const hooks = (HOOKS[category] || HOOKS.podcast).slice();
  for (let i = hooks.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const tmp = hooks[i]; hooks[i] = hooks[j]; hooks[j] = tmp; }
  const fill = (s) => s.replaceAll('{short}', shortTitle(title)).replaceAll('{title}', title).replaceAll('{channel}', channel);
  const tags = [BASE_TAGS[category] || '#viral', ...titleTags(title, channel)].join(' ');
  // Subtitle karaoke memakai kalimat ucapan dari bank kategori, BUKAN
  // kata-kata judul video — supaya strip subtitle tidak menampilkan
  // judul video (dulu: words = titleWords, jadi subtitle-nya judul).
  const bank = (BANK[category] || BANK.podcast).slice();
  for (let i = bank.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const tmp = bank[i]; bank[i] = bank[j]; bank[j] = tmp; }
  const range = duration === '30' ? [18, 29] : duration === '90' ? [61, 90] : [31, 59];
  const clips = [];
  for (let idx = 0; idx < count; idx++) {
    const hook = hooks[idx % hooks.length];
    const entry = bank[idx % bank.length];
    const extra = idx >= hooks.length ? ' (Lanjutan)' : '';
    const score = Math.min(98, Math.max(74, Math.round(97 - idx * (3 + rnd() * 3) - rnd() * 3)));
    const mins = Math.floor(rnd() * 75);
    const secs = Math.floor(rnd() * 60);
    const start = mins >= 60 ? `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}:${String(secs).padStart(2, '0')}` : `${mins}:${String(secs).padStart(2, '0')}`;
    clips.push({
      title: fill(hook[0]) + extra,
      description: fill(hook[1]),
      tags,
      caption: entry.cap,
      words: entry.words,
      startAt: start,
      score,
      durationSec: Math.floor(range[0] + rnd() * (range[1] - range[0])),
    });
  }
  clips.sort((a, b) => b.score - a.score);
  return clips;
}

/**
 * Ambil metadata video YouTube (judul + channel) lewat oEmbed — tanpa API key.
 * Mengembalikan { title, channel, thumbnail } atau null kalau gagal
 * (link bukan YouTube, video privat/dihapus, atau fetch timeout).
 * Timeout 4 detik dan selalu fail-soft: pemanggil memakai bank fallback.
 */
async function fetchVideoMeta(rawUrl) {
  try {
    const u = String(rawUrl || '');
    const m = u.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|live\/|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    if (!m) return null;
    const id = m[1];
    const res = await fetch(
      'https://www.youtube.com/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json',
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return null;
    const j = await res.json();
    if (!j || !j.title) return null;
    return { title: String(j.title), channel: String(j.author_name || ''), thumbnail: String(j.thumbnail_url || '') };
  } catch (e) { return null; }
}

function seededRandom(seedHex) {
  let seed = parseInt(seedHex.slice(0, 8), 16) || 7;
  return function rnd() {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

/** Bangun `count` klip draft untuk satu batch generate. */
function buildClips(opts) {
  // Kalau judul video aslinya diketahui, klip diturunkan dari judul itu.
  if (opts.videoTitle && cleanTitle(opts.videoTitle)) return buildFromVideo(opts);
  const category = opts.category;
  const count = opts.count;
  const duration = String(opts.duration || "60");
  const seedHex = crypto.createHash("sha256").update(opts.url + "|" + category + "|" + Date.now() + "|" + crypto.randomBytes(8).toString("hex")).digest("hex");
  const rnd = seededRandom(seedHex);
  const bank = (BANK[category] || BANK.podcast).slice();
  for (let i = bank.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const tmp = bank[i]; bank[i] = bank[j]; bank[j] = tmp; }
  const range = duration === "30" ? [18, 29] : duration === "90" ? [61, 90] : [31, 59];
  const clips = bank.slice(0, count).map((c, idx) => {
    const score = Math.min(98, Math.max(74, Math.round(97 - idx * (3 + rnd() * 3) - rnd() * 3)));
    return {
      title: c.t, description: c.d, tags: c.tags, caption: c.cap,
      words: c.words, startAt: c.start, score,
      durationSec: Math.floor(range[0] + rnd() * (range[1] - range[0])),
    };
  });
  clips.sort((a, b) => b.score - a.score);
  return clips;
}

module.exports = { BANK, HOOKS, buildClips, buildFromVideo, cleanTitle, fetchVideoMeta };
