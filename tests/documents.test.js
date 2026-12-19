import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'gta-docs-'));
process.env.DATA_DIR=dir;
const {ensureStore}=await import('../lib/store.js');
const {documentApi,printDocument}=await import('../lib/documents.js');
await ensureStore();
const user={email:'owner@example.com',role:'Super Admin'};
async function call(path,method,data={}){let result,status;await documentApi(path,method,data,user,(s,v)=>{status=s;result=v});return {status,result}}
test('penawaran menjadi invoice dengan nomor unik dan PDF aman',async()=>{
 const quote=(await call('/api/admin/documents','POST',{kind:'quote',customer:'Pelanggan <uji>',subject:'Trip Pari',details:'Uji <detail>',date:'2026-12-19',items:[{description:'Paket 2 hari',quantity:3,unit:'orang',price:400000,duration:'2 hari 1 malam'}],discount:100000,taxPercent:10})).result;
 assert.equal(quote.number,'PEN-2026-0001');assert.equal(quote.total,1210000);
 const invoice=(await call('/api/admin/documents','POST',{kind:'invoice',sourceId:quote.id,date:'2026-12-19'})).result;
 assert.equal(invoice.number,'INV-2026-0001');assert.equal(invoice.sourceId,quote.id);assert.equal(invoice.details,quote.details);assert.equal(invoice.total,quote.total);
 const manual=(await call('/api/admin/documents','POST',{kind:'invoice',customer:'Manual',subject:'Kapal',date:'2026-12-19',items:[{description:'Sewa kapal',quantity:1,unit:'kapal',price:800000}]})).result;
 assert.equal(manual.number,'INV-2026-0002');
 const html=await printDocument(quote.id,user);assert.match(html,/Cetak \/ Simpan PDF/);assert.match(html,/Kepada Yth/);assert.match(html,/Perihal/);assert.match(html,/Uji &lt;detail&gt;/);assert.match(html,/2 hari 1 malam/);assert.match(html,/Hormat kami/);assert.match(html,/Pelanggan &lt;uji&gt;/);assert.doesNotMatch(html,/<uji>/);
 await assert.rejects(()=>call('/api/admin/documents/'+quote.id,'POST',{...quote,version:0}),/Dokumen berubah/);
});
test.after(()=>rmSync(dir,{recursive:true,force:true}));
