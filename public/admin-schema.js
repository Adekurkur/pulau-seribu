const f=(key,label,type='text',extra={})=>({key,label,type,...extra})
const title=f('title','Judul','text',{required:true,max:150})
const slug=f('slug','Alamat halaman (slug)','slug',{required:true,help:'Huruf kecil, angka, dan tanda hubung. Perubahan setelah publikasi membuat redirect otomatis.'})
const description=f('description','Deskripsi','textarea',{max:15000})
const formattedDescription={...description,type:'richtext'}
const image=f('image','Foto utama','media')
const seo=[f('seoTitle','Judul pencarian Google','text',{max:100}),f('seoDescription','Deskripsi pencarian','textarea',{max:320}),f('shareImage','Foto untuk dibagikan','media'),f('noindex','Sembunyikan dari mesin pencari','boolean')]
const texts=(key,label)=>f(key,label,'lines',{help:'Satu item per baris.'})
const priceUnits=['orang','grup','kamar','unit','malam','kapal','perjalanan']
export const packageSectionFields=[
 f('showItinerary','Tampilkan rencana perjalanan','boolean'),
 f('showFacilities','Tampilkan fasilitas','boolean'),
 f('showMeetingPoint','Tampilkan titik temu','boolean'),
 f('showTerms','Tampilkan ketentuan','boolean'),
 f('showReviews','Tampilkan ulasan','boolean')
]
export const schemas={
 packages:{label:'Paket wisata',singular:'paket',icon:'compass',fields:[
 title,slug,f('code','Kode paket','text',{required:true,max:30}),f('categoryId','Jenis paket','ref',{collection:'categories',required:true}),f('destinationId','Destinasi','ref',{collection:'destinations',required:true}),formattedDescription,image,f('gallery','Galeri foto','medias'),
 f('days','Durasi (hari)','number',{required:true,min:1,max:365,default:2}),f('demo','Tandai sebagai contoh paket','boolean',{default:true}),
 f('itinerary','Rencana perjalanan','rows',{fields:[f('day','Hari','number',{min:1,required:true,default:1}),f('time','Waktu kegiatan'),f('activity','Kegiatan','textarea',{required:true})]}),
 f('included','Fasilitas termasuk','refs',{collection:'facilities'}),f('excluded','Fasilitas tidak termasuk','refs',{collection:'facilities'}),f('meetingPointId','Titik temu','ref',{collection:'meetingPoints'}),f('terms','Ketentuan paket','textarea'),
 ...packageSectionFields,
 f('variants','Varian paket','rows',{fields:[f('name','Nama varian','text',{required:true}),f('description','Keterangan')]}),
 f('rates','Aturan harga','rows',{help:'Kosongkan untuk penawaran. Prioritas tanggal khusus → musim → dasar. Tarif satu prioritas dengan periode dan jumlah yang bertumpuk ditolak.',fields:[f('variant','Nama varian (kosong = semua)'),f('kind','Jenis tarif','select',{options:['dasar','musim','tanggal'],default:'dasar'}),f('amount','Harga estimasi (Rp)','number',{min:1,required:true}),f('unit','Satuan','select',{options:priceUnits,default:'orang'}),f('min','Jumlah minimum','number',{min:1,default:1,required:true}),f('max','Jumlah maksimum','number',{min:1}),f('start','Mulai berlaku','date'),f('end','Selesai berlaku','date')]}),
 f('weekdayPrices','Baris harga','rows',{
  help:'Tampil di halaman paket setelah dipublikasikan. Isi harga dalam angka, misalnya 1315000. Aturan harga di atas digunakan untuk kalkulator estimasi.',
  fields:[
   f('label','Tipe kamar atau pilihan paket','text',{required:true,max:150}),
   f('minimum','Minimum peserta','number',{min:1,max:9999}),
   f('weekday','Harga weekday (Rp)','number',{min:1,required:true}),
   f('weekend','Harga weekend (Rp)','number',{min:1,required:true}),
   f('unit','Harga per','select',{options:priceUnits,default:'orang'})
  ]
 }),
 f('scheduleMode','Mode jadwal','select',{options:['fleksibel','tetap'],default:'fleksibel'}),f('schedules','Jadwal & kapasitas','rows',{fields:[f('date','Tanggal mulai','date',{required:true}),f('end','Tanggal selesai','date'),f('variant','Nama varian (opsional)'),f('capacity','Kapasitas indikatif','number',{required:true,min:1}),f('unit','Satuan kapasitas','select',{options:['peserta','unit','slot'],default:'peserta'}),f('active','Aktif','boolean',{default:true})]}),...seo]},
 destinations:{label:'Destinasi',singular:'destinasi',icon:'map-pin',fields:[title,slug,f('regionId','Wilayah','ref',{collection:'regions',required:true}),formattedDescription,image,f('gallery','Katalog foto','medias',{help:'Pilih beberapa foto dari Media. Foto utama tampil pada kartu destinasi.'}),f('map','Tautan peta','url'),...seo]},
 categories:{label:'Jenis paket',singular:'jenis paket',icon:'compass',fields:[title,slug,description,image,f('gallery','Katalog foto','medias',{help:'Pilih beberapa foto dari Media. Foto utama tampil pada halaman jenis paket.'})]},
 regions:{label:'Wilayah',singular:'wilayah',icon:'map-pin',fields:[title,slug,f('country','Negara','text',{required:true,default:'Indonesia'}),f('province','Provinsi'),f('timezone','Zona waktu','select',{options:['Asia/Jakarta','Asia/Makassar','Asia/Jayapura'],default:'Asia/Jakarta'})]},
 facilities:{label:'Fasilitas',singular:'fasilitas',icon:'check',fields:[title,description]},
 meetingPoints:{label:'Titik temu',singular:'titik temu',icon:'map-pin',fields:[title,f('address','Alamat','textarea',{required:true}),f('map','Tautan peta','url')]},
 articles:{label:'Artikel',singular:'artikel',icon:'sun',fields:[title,slug,f('category','Kategori artikel','text',{required:true,default:'Panduan'}),image,f('body','Isi artikel','richtext',{required:true,max:50000}),...seo]},
 faqs:{label:'FAQ',singular:'pertanyaan',icon:'circle-help',fields:[f('title','Pertanyaan','text',{required:true}),f('body','Jawaban','textarea',{required:true})]},
 testimonials:{label:'Testimoni',singular:'testimoni',icon:'users',fields:[title,f('author','Nama pelanggan','text',{required:true}),f('quote','Isi testimoni','textarea',{required:true}),f('packageId','Paket terkait','ref',{collection:'packages'}),f('source','Sumber verifikasi','text',{required:true}),f('permission','Ada izin publikasi','boolean'),f('approved','Sudah diverifikasi','boolean')]},
 pages:{label:'Halaman',singular:'halaman',icon:'sun',fields:[title,slug,f('body','Isi halaman','textarea',{required:true,max:50000}),image,...seo]},
 settings:{label:'Pengaturan website',singular:'pengaturan',icon:'waves',singleton:true,fields:[f('brand','Nama brand','text',{required:true}),f('logo','Logo website','media'),f('phone','Nomor WhatsApp agen 1','tel',{help:'Contoh 0812… atau +62812…'}),f('phoneLabel','Nama agen 1','text',{max:50,help:'Opsional. Jika kosong, tampil sebagai Agen 1.'}),f('phoneSecond','Nomor WhatsApp agen 2','tel',{help:'Isi untuk menampilkan pilihan agen pada tombol WhatsApp.'}),f('phoneSecondLabel','Nama agen 2','text',{max:50,help:'Opsional. Jika kosong, tampil sebagai Agen 2.'}),f('email','Email kontak','email'),f('ga','Google Analytics ID','text',{help:'Opsional, format G-…'}),f('eyebrow','Label di atas judul beranda'),f('heroTitle','Judul beranda','text',{required:true}),f('heroAccent','Judul aksen beranda'),f('heroDescription','Deskripsi beranda','textarea'),f('heroImages','Foto slideshow beranda','medias'),f('ctaTitle','Judul ajakan konsultasi'),f('ctaBody','Deskripsi konsultasi','textarea'),f('footer','Teks footer','textarea'),f('navigation','Navigasi utama','rows',{fields:[f('label','Nama menu','text',{required:true}),f('path','Tujuan menu','path',{required:true}),f('enabled','Tampilkan','boolean',{default:true})]}),...seo]},
 media:{label:'Media',singular:'media',icon:'sun',fields:[title,f('alt','Deskripsi foto (alt text)','text',{required:true,max:300}),f('credit','Sumber / izin penggunaan','text',{required:true,max:1000})]}
}
export const roles={
 'Super Admin':Object.keys(schemas),
 'Admin':Object.keys(schemas).filter(type=>type!=='settings'),
 'Marketing':['packages'],
 'Content Editor':['destinations','categories','regions','facilities','meetingPoints','articles','faqs','testimonials','pages','media'],
 'Operasional':['packages']
}
export const canPublishContent=role=>role==='Super Admin'||role==='Admin'
export const canAccessDocuments=role=>canPublishContent(role)||role==='Marketing'
export const canEditBusinessProfile=role=>role==='Super Admin'||role==='Marketing'
export function defaults(fields){return Object.fromEntries(fields.map(f=>[f.key,f.default??(['rows','refs','medias','lines'].includes(f.type)?[]:f.type==='boolean'?false:f.type==='number'?null:'')]))}
export const route=(type,d)=>type==='packages'?'/paket/'+d.slug:type==='destinations'?'/destinasi/'+d.slug:type==='articles'?'/blog/'+d.slug:type==='categories'?'/jenis/'+d.slug:type==='regions'?'/wilayah/'+d.slug:type==='pages'?'/'+d.slug:type==='settings'?'/':type==='faqs'?'/faq':type==='testimonials'?'/testimoni':null
