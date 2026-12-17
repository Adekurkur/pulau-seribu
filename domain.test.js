import test from 'node:test'
import assert from 'node:assert/strict'
import {price,whatsapp,message} from './public/domain.js'
import {packages,destinations,categories} from './data.js'
const rates=[{amount:120000},{amount:100000,min:5},{start:'2030-01-01',end:'2030-01-31',amount:150000},{date:'2030-01-02',amount:200000}].map(r=>({...r,unit:'orang'}))
test('tarif dasar, grup, musim dan tanggal khusus',()=>{
 for(const [date,count,amount] of [['',1,'120.000'],['',5,'100.000'],['2030-01-31',6,'150.000'],['2030-01-02',6,'200.000']])assert.equal(price(rates,date,count),'Estimasi Rp'+amount+' / orang')
 assert.equal(price([]),'Hubungi Kami')
})
test('pesan terenkode, kolom opsional',()=>{
 const msg=message('A & B','https://example.org/p','2030-02-01',3)
 const u=new URL(whatsapp('628000000000',msg))
 assert.equal(u.pathname,'/628000000000')
 assert.equal(u.searchParams.get('text'),msg)
 assert.match(msg,/Peserta: 3/)
 assert.doesNotMatch(message('A','url'),/undefined|Tanggal/)
})
test('relasi paket dan tarif',()=>{
 assert.equal(new Set(packages.map(p=>p.id)).size,packages.length)
 for(const p of packages){
 assert.ok(categories[p.type]&&destinations.some(d=>d.id===p.place)&&p.days>0)
 assert.ok(p.rates.every(r=>r.unit&&r.amount>0))
 }
})
