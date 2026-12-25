import {randomUUID} from 'node:crypto';
import {db, transaction, log} from './store.js';
import {Fault} from './validate.js';
import {canAccessDocuments,canEditBusinessProfile} from '../public/admin-schema.js';
const clean=(v,max=500)=>{if(typeof v!=='string')throw new Fault('Isi dokumen tidak valid');return v.trim().slice(0,max)};
const date=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v));
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e12;
const kinds=['quote','invoice'];
const unpack=r=>r&&{id:r.id,kind:r.kind,number:r.number,version:r.version,created:r.created,updated:r.updated,...JSON.parse(r.data)};
const today=()=>new Date().toISOString().slice(0,10);
function normalized(input,kind){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Fault('Dokumen tidak valid');
 const d={customer:clean(input.customer,200),customerAddress:clean(input.customerAddress||'',1000),customerEmail:clean(input.customerEmail||'',200),customerPhone:clean(input.customerPhone||'',50),subject:clean(input.subject,200),date:clean(input.date||today(),10),due:clean(input.due||'',10),details:clean(input.details||'',3000),notes:clean(input.notes||'',3000),terms:clean(input.terms||'',3000),status:clean(input.status||'draft',20),sourceId:clean(input.sourceId||'',100),discount:Number(input.discount||0),taxPercent:Number(input.taxPercent||0)};
 if(!d.customer||!d.subject||!date(d.date)||d.due&&!date(d.due))throw new Fault('Isi pelanggan, subjek, dan tanggal dengan benar');
 if(d.due&&d.due<d.date)throw new Fault('Batas berlaku/jatuh tempo mendahului tanggal dokumen');
 if(!['draft','issued','paid','cancelled'].includes(d.status)||kind==='quote'&&d.status==='paid')throw new Fault('Status tidak valid');
 if(!money(d.discount)||!Number.isFinite(d.taxPercent)||d.taxPercent<0||d.taxPercent>100)throw new Fault('Diskon atau pajak tidak valid');
 if(!Array.isArray(input.items)||!input.items.length||input.items.length>100)throw new Fault('Tambahkan minimal satu rincian biaya');
 d.items=input.items.map((r,i)=>{const item={description:clean(r.description,300),quantity:Number(r.quantity),unit:clean(r.unit||'unit',30),price:Number(r.price),duration:clean(r.duration||'',80)};if(!item.description||!Number.isFinite(item.quantity)||item.quantity<=0||item.quantity>1e6||!money(item.price)||!Number.isSafeInteger(Math.round(item.quantity*item.price)))throw new Fault('Rincian biaya baris '+(i+1)+' tidak valid');return item});
 const subtotal=d.items.reduce((n,r)=>n+Math.round(r.quantity*r.price),0);
 if(d.discount>subtotal)throw new Fault('Diskon melebihi subtotal');
 d.subtotal=subtotal;d.tax=Math.round((subtotal-d.discount)*d.taxPercent/100);d.total=subtotal-d.discount+d.tax;
 if(!money(d.total))throw new Fault('Total melebihi batas');
 return d;
}
async function get(id){return unpack(await db.prepare('SELECT * FROM business_documents WHERE id=?').get(id));}
async function nextNumber(kind,year){const prefix=(kind==='quote'?'PEN':'INV')+'-'+year+'-';const rows=await db.prepare('SELECT number FROM business_documents WHERE kind=? AND number LIKE ?').all(kind,prefix+'%');const max=Math.max(0,...rows.map(r=>Number(r.number.slice(prefix.length))||0));return prefix+String(max+1).padStart(4,'0');}
export async function documentApi(path,method,b,user,send){
 if(!path.startsWith('/api/admin/documents')&&!path.startsWith('/api/admin/business-profile'))return false;
 if(!canAccessDocuments(user.role))throw new Fault('Akses dokumen ditolak',403);
 if(path==='/api/admin/business-profile'){
  if(!canEditBusinessProfile(user.role))throw new Fault('Akses pengaturan identitas bisnis ditolak',403);
  if(method==='GET'){send(200,await businessProfile());return true}
  const p={};for(const key of ['name','companyName','address','phone','email','taxId','bank','accountName','accountNumber','signerName','signerTitle'])p[key]=clean(b[key]||'',key==='address'?1000:200);
  if(!p.name)throw new Fault('Nama bisnis wajib diisi');
  await transaction(async()=>{await db.prepare('INSERT INTO business_profile(id,data) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(JSON.stringify(p));await log(user.email,'business_profile','site','Ubah identitas dokumen')});send(200,p);return true;
 }
 if(path==='/api/admin/documents'&&method==='GET'){send(200,(await db.prepare('SELECT * FROM business_documents ORDER BY created DESC').all()).map(unpack));return true}
 if(path==='/api/admin/documents'&&method==='POST'){
  if(!kinds.includes(b.kind))throw new Fault('Jenis dokumen tidak valid');
  let result;
  await transaction(async()=>{
   const source=b.sourceId?await get(b.sourceId):null;
   if(b.sourceId&&(!source||source.kind!=='quote'||b.kind!=='invoice'))throw new Fault('Penawaran asal tidak ditemukan');
   const input=source?{...source,...b,items:b.items||source.items,customer:b.customer||source.customer,subject:b.subject||source.subject,status:'draft',date:b.date||today(),due:b.due||'',sourceId:source.id}:b;
   const d=normalized(input,b.kind),id=randomUUID(),number=await nextNumber(b.kind,d.date.slice(0,4)),now=new Date().toISOString();
   await db.prepare('INSERT INTO business_documents VALUES(?,?,?,?,1,?,?)').run(id,b.kind,number,JSON.stringify(d),now,now);await log(user.email,'business_documents',id,'Buat '+(b.kind==='quote'?'penawaran':'invoice'),null,{number,data:d});result=await get(id);
  });send(201,result);return true;
 }
 const match=path.match(/^\/api\/admin\/documents\/([a-f0-9-]{36})$/);
 if(match){const old=await get(match[1]);if(!old)throw new Fault('Dokumen tidak ditemukan',404);if(method==='GET'){send(200,old);return true}
  if(b.version!==old.version)throw new Fault('Dokumen berubah. Muat ulang sebelum menyimpan.',409);
  const d=normalized({...b,sourceId:old.sourceId},old.kind);
  if(old.status==='paid'&&d.status!=='paid')throw new Fault('Invoice lunas tidak dapat dibuka kembali');
  await transaction(async()=>{const changed=await db.prepare('UPDATE business_documents SET data=?,version=version+1,updated=? WHERE id=? AND version=?').run(JSON.stringify(d),new Date().toISOString(),old.id,old.version);if(!changed.rowsAffected)throw new Fault('Dokumen berubah. Muat ulang.',409);await log(user.email,'business_documents',old.id,'Ubah '+(old.kind==='quote'?'penawaran':'invoice'),{data:old},{data:d})});send(200,await get(old.id));return true;
 }
 throw new Fault('Endpoint dokumen tidak ditemukan',404);
}
const h=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const rupiah=n=>'Rp '+Number(n||0).toLocaleString('id-ID');
export async function printDocument(id,user){
 if(!canAccessDocuments(user.role))throw new Fault('Akses dokumen ditolak',403);
 const d=await get(id);if(!d)throw new Fault('Dokumen tidak ditemukan',404);
 const p=await businessProfile();
 const quote=d.kind==='quote';
 const dateFormat=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const displayDate=value=>dateFormat.format(new Date(value+'T00:00:00Z'));
 const business=p.name||'GTA — Gama Travel Agent';
 const contact=(...values)=>values.filter(Boolean).map(h).join(' &nbsp;·&nbsp; ');
 const line=value=>value?`<p>${h(value)}</p>`:'';
 const detail=(label,value)=>`<div><dt>${label}</dt><dd>${h(value)}</dd></div>`;
 const withDuration=quote && d.items.some(item=>item.duration);
 const subject=quote && !/^penawaran\b/i.test(d.subject)?'Penawaran '+d.subject:d.subject;
 const amount=(label,value,cls='')=>`<div class="${cls}"><span>${label}</span><b>${value}</b></div>`;
 const notes=(label,value)=>value?`<section class="notes"><h3>${label}</h3><p>${h(value)}</p></section>`:'';
 const rows=d.items.map((item,i)=>`
   <tr>
    <td class="num">${i+1}</td>
    <td>${h(item.description)}</td>
    ${withDuration?`<td>${h(item.duration||'—')}</td>`:''}
    <td>${item.quantity.toLocaleString('id-ID',{maximumFractionDigits:6})} ${h(item.unit)}</td>
    <td class="money">${rupiah(item.price)}</td>
    <td class="money">${rupiah(Math.round(item.quantity*item.price))}</td>
   </tr>`).join('');
 const recipient=contact(d.customerPhone,d.customerEmail);
 const companyContact=contact(p.phone && 'Hp: '+p.phone,p.email && 'Email: '+p.email);
 return `<!doctype html>
<html lang="id">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${quote?'Penawaran':'Invoice'} ${h(d.number)}</title>
 <link rel="icon" href="/gama-brand-logo.webp">
 <link rel="stylesheet" href="/print.css?v=orange-document-emblem">
 <script src="/print.js" defer></script>
</head>
<body>
 <div class="toolbar"><button id="print">Cetak / Simpan PDF</button><button id="close">Tutup</button></div>
 <main class="paper">
  <header>
   <div class="brand">
    <span class="brand-mark"><img src="/gama-brand-logo.webp" alt=""></span>
    <div>
     <h1>${h(business)}</h1>
     ${p.companyName?`<p class="company-name">${h(p.companyName)}</p>`:''}
    </div>
   </div>
   ${line(p.address)}
   ${companyContact?`<p>${companyContact}</p>`:''}
  </header>
  ${quote?'':'<h2>INVOICE</h2>'}
  <dl>
   ${detail('Nomor',d.number)}
   ${detail('Tanggal',displayDate(d.date))}
   ${quote?detail('Perihal',subject):detail('Jatuh tempo',d.due?displayDate(d.due):'—')}
  </dl>
  <section class="recipient">
   ${quote?'Kepada Yth.':'Ditagihkan kepada'}
   <strong>${h(d.customer)}</strong>
   ${line(d.customerAddress)}
   ${recipient?`<p>${recipient}</p>`:''}
  </section>
  ${quote?`<p>Dengan hormat,</p>
   <p class="intro">Berikut kami sampaikan rincian layanan dan biaya perjalanan yang kami tawarkan.</p>`:`<h3>${h(d.subject)}</h3>`}
  ${notes('Keterangan',d.details)}
  <table>
   <colgroup><col class="index"><col>${withDuration?'<col class="duration">':''}<col class="quantity"><col class="price"><col class="price"></colgroup>
   <thead><tr><th class="num">No.</th><th>Uraian layanan</th>${withDuration?'<th>Durasi</th>':''}<th>Kuantitas</th><th class="money">Harga satuan</th><th class="money">Jumlah</th></tr></thead>
   <tbody>${rows}</tbody>
  </table>
  <div class="settlement">
  ${p.accountNumber||p.bank?`<section class="payment">
   <h3>Informasi pembayaran</h3>
   ${[h(p.bank||''),p.accountNumber?'No. Rek. <b>'+h(p.accountNumber)+'</b>':''].filter(Boolean).join('<br>')}
   ${p.accountName?'<br>Atas nama '+h(p.accountName):''}
  </section>`:''}
  <section class="summary">
   ${d.discount||d.taxPercent?amount('Subtotal',rupiah(d.subtotal)):''}
   ${d.discount?amount('Diskon','− '+rupiah(d.discount)):''}
   ${d.taxPercent?amount('Pajak ('+d.taxPercent.toLocaleString('id-ID')+'%)',rupiah(d.tax)):''}
   ${amount(quote?'Total penawaran':'Total tagihan',rupiah(d.total),'total')}
  </section>
  </div>
  ${quote&&d.due?`<p>Penawaran ini berlaku sampai <b>${displayDate(d.due)}</b>.</p>`:''}
  ${notes('Included',d.notes)}
  ${notes('Ketentuan',d.terms)}
  ${quote?`<section class="closing">
   <p>Demikian penawaran ini kami sampaikan. Terima kasih atas perhatian Bapak/Ibu.</p>
   <div>Hormat kami,</div>
   <strong>${h(business)}</strong>
   <div class="signature">${p.signerName?`<strong>${h(p.signerName)}</strong>`:'<div class="line"></div>'}${line(p.signerTitle)}</div>
  </section>`:''}
 </main>
</body></html>`;
}

async function businessProfile(){
 const row=await db.prepare('SELECT data FROM business_profile WHERE id=1').get();
 if(row)return JSON.parse(row.data);
 return {
  name:'GTA — Gama Travel Agent',companyName:'',address:'',phone:'',email:'',
  taxId:'',bank:'',accountName:'',accountNumber:'',signerName:'',signerTitle:''
 };
}
