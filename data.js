export const region={country:'Indonesia',province:'DKI Jakarta',name:'Kepulauan Seribu'}
export const categories=['Open Trip','Private Trip','One Day Trip','Resort & Villa','Camping','Sewa Kapal','Custom Trip','Penginapan','Outbound & Corporate']
export const destinations=[
 ['pari',8,'Pantai Pasir Perawan menjadi tujuan untuk menikmati pasir putih dan menghabiskan sore di tepi laut.'],
 ['tidung',3,'Jelajahi pulau dengan sepeda dan singgah di Jembatan Cinta yang menghubungkan Tidung Besar dan Tidung Kecil.'],
 ['harapan',10,'Jadikan Pulau Harapan titik awal untuk menjelajahi pulau kecil di sekitarnya dengan perahu.'],
 ['pramuka',11,'Kenali kehidupan laut dan pelajari konservasi penyu di pusat pemerintahan Kepulauan Seribu.']
].map(([id,img,desc])=>({id,img,desc,name:'Pulau '+id[0].toUpperCase()+id.slice(1)}))
export const packages=[
 ['ST01','pari',0,2,'Nikmati sore di pantai bersama peserta lain.',['Berangkat dan jelajah pantai','Jalan pagi dan kembali ke Jakarta']],
 ['ST02','tidung',2,1,'Bersepeda santai ke Jembatan Cinta dalam sehari.',['Penyeberangan pagi, bersepeda, makan siang dan perjalanan pulang']],
 ['ST03','harapan',1,3,'Susun perjalanan antarpulau khusus untuk rombongan Anda.',['Tiba dan beristirahat','Jelajah pulau dengan perahu','Sarapan dan perjalanan pulang']],
 ['ST04','pramuka',2,1,'Perjalanan edukasi tentang habitat laut dan penyu.',['Tiba di pulau, kunjungan edukasi sesuai izin dan kembali sore hari']],
 ['ST05','pari',1,2,'Liburan keluarga dengan waktu bebas di pantai.',['Penyeberangan dan piknik keluarga','Jelajah pulau dan pulang']]
].map(([id,place,type,days,desc,plan])=>({id,place,type,days,desc,plan,status:'published',demo:true,rates:[],dates:[],fixed:type===0,variants:[],gallery:[],included:[],excluded:[],meeting:'',terms:'',map:'',quota:null}))
export const reviews=[] // {source,permission,approved,packageId,quote,author}
export const posts=[
 ['sehari-atau-menginap','Panduan',4,'Sehari atau menginap di Kepulauan Seribu?','Mulailah dari kegiatan yang paling ingin Anda lakukan. Jika tujuannya bersepeda dan makan siang di satu pulau, cek dulu selisih waktu antara kapal tiba dan kapal pulang. Sisakan waktu untuk kembali ke dermaga.','Jika ingin menikmati matahari terbenam dan suasana pagi, pertimbangkan menginap. Tanyakan jenis kamar, jam masuk, serta jarak penginapan dari pantai sebelum memilih paket.'],
 ['open-atau-private','Panduan',6,'Pilih Open Trip atau Private Trip?','Open Trip cocok jika Anda senang bertemu teman baru dan bisa mengikuti tanggal keberangkatan bersama. Tanyakan jumlah minimum peserta serta kemungkinan perubahan jadwal.','Untuk keluarga atau komunitas yang punya agenda khusus, ajukan Private Trip. Sampaikan jumlah peserta dan kegiatan prioritas agar penawaran mudah dibandingkan.'],
 ['isi-tas','Tips',8,'Isi tas untuk akhir pekan di pulau','Pisahkan barang yang diperlukan di kapal dari pakaian untuk menginap. Simpan tiket, ponsel dan uang secukupnya dalam kantong kedap air yang mudah dijangkau.','Bawa botol minum isi ulang, topi dan tas untuk pakaian basah. Sebelum pulang, periksa kembali area duduk dan bawa sampah Anda ke tempat pembuangan.']
]
export const faq=[['Bagaimana cara menanyakan paket?','Buka detail paket, isi tanggal dan jumlah peserta jika sudah tahu, lalu pilih WhatsApp. Periksa pesan sebelum mengirim.'],['Apakah harga dan keberangkatan sudah pasti?','Tim perlu mengonfirmasi tarif, fasilitas, jadwal kapal dan kapasitas untuk tanggal pilihan Anda.'],['Apakah saya bisa memesan langsung?','Situs ini melayani permintaan informasi. Kesepakatan perjalanan dan pembayaran dilakukan terpisah bersama tim.'],['Bisa meminta perjalanan khusus?','Sampaikan pulau tujuan, tanggal, jumlah peserta dan aktivitas yang diinginkan melalui halaman Kontak.']]
