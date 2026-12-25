import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {defaults,schemas} from '../public/admin-schema.js'
const cwd=process.cwd(),dir=mkdtempSync(join(tmpdir(),'seribu-uat-')),base='http://127.0.0.1:3219'
let proc,logs='',owner,editor,marketing,ops
async function start(){
 proc=spawn(process.execPath,['server.js'],{cwd,env:{...process.env,DATA_DIR:dir,PORT:'3219',SITE_URL:base}})
 proc.stdout.on('data',b=>logs+=b);proc.stderr.on('data',b=>logs+=b)
 for(let n=0;n<100;n++){try{const r=await fetch(base+'/api/admin/status');if(r.ok)return}catch{}await wait(60)}
 throw Error(logs)
}
async function api(path,data,cookie=owner,origin=base){
 const r=await fetch(base+'/api/admin/'+path,{method:data===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',cookie:cookie||''},body:data===undefined?undefined:JSON.stringify(data)})
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}
}
const login=async email=>(await api('login',{email,password:'Valid-Test-Password-2026'},'')).cookie
const record=async(type,id)=>(await api('content')).data.records.find(r=>r.type===type&&r.id===id)
async function save(type,id,data,action='draft',cookie=owner,version){const r=await record(type,id);return api('save',{type,id,data,action,version:version??r?.version??0},cookie)}
test('Phase 2 CMS acceptance',async t=>{
 await start()
 try{
 await t.test('panel route, compatible redirects, and reserved page slug',async()=>{
 const panel=await fetch(base+'/carik',{redirect:'manual'})
 assert.equal(panel.status,200)
 assert.match(panel.headers.get('x-robots-tag'),/noindex/)
 const old=await fetch(base+'/admin?source=bookmark',{redirect:'manual'})
 assert.equal(old.status,308)
 assert.equal(old.headers.get('location'),'/carik?source=bookmark')
 const robots=await (await fetch(base+'/robots.txt')).text()
 assert.match(robots,/Disallow: \/carik/)
 })
 await t.test('setup, authentication, CSRF and session',async()=>{
 assert.equal((await api('content',undefined,'')).status,401)
 assert.equal((await api('setup',{email:'owner@example.test',password:'Valid-Test-Password-2026'},'','https://evil.test')).status,403)
 assert.equal((await api('setup',{email:'owner@example.test',password:'Valid-Test-Password-2026'},'')).status,201)
 assert.equal((await api('setup',{email:'other@example.test',password:'Valid-Test-Password-2026'},'')).status,409)
 assert.equal((await api('login',{email:'owner@example.test',password:'bad'},'')).status,401)
 owner=await login('owner@example.test');assert.ok(owner)
 for(const [email,role] of [['editor@example.test','Content Editor'],['marketing@example.test','Marketing'],['ops@example.test','Operasional']])assert.equal((await api('users',{email,role,active:true,password:'Valid-Test-Password-2026'})).status,200)
 editor=await login('editor@example.test');marketing=await login('marketing@example.test');ops=await login('ops@example.test')
 })
 await t.test('RBAC, direct endpoints, role downgrade',async()=>{
 const s=await record('settings','site'),p=await record('packages','ST01')
 assert.equal((await save('settings','site',s.data,'draft',editor)).status,403)
 const reserved=await save('pages','reserved-carik',{...defaults(schemas.pages.fields),title:'Uji',slug:'carik',body:'Uji slug'})
 assert.equal(reserved.status,400)
 assert.match(reserved.data.error,/Slug digunakan halaman sistem/)
 assert.equal((await save('packages','ST01',p.data,'publish',marketing)).status,403)
 assert.equal((await save('packages','ST01',{...p.data,title:'forbidden'},'draft',ops)).status,403)
 assert.equal((await api('users',undefined,editor)).status,403)
 assert.equal((await api('history',undefined,editor)).status,403)
 assert.equal((await api('users',{email:'owner@example.test',role:'Marketing',active:true})).status,400)
 assert.equal((await save('packages','ST01',{...p.data,schedules:[{date:'2030-01-01',end:'',capacity:20,unit:'peserta',variant:'',active:true}]},'draft',ops)).status,200)
 })
 let article
 await t.test('Admin publishes content and manages documents without access to settings',async()=>{
 const email='admin@example.test'
 assert.equal((await api('users',{email,role:'Admin',active:true,password:'Valid-Test-Password-2026'})).status,200)
 const admin=await login(email)
 assert.ok(admin)
 const {data:access}=await api('content',undefined,admin)
 assert.equal(access.publish,true)
 assert.ok(access.permissions.includes('media'))
 assert.ok(!access.permissions.includes('settings'))
 assert.ok(access.records.every(r=>r.type!=='settings'))
 const settings=await record('settings','site')
 assert.equal((await save('settings','site',settings.data)).status,200)
 assert.equal((await save('settings','site',settings.data,'publish',admin)).status,403)
 assert.equal((await save('settings','site',settings.data,'draft',admin)).status,403)
 assert.equal((await fetch(base+'/preview/settings/site',{headers:{cookie:admin}})).status,403)
 assert.equal((await api('history?type=settings&id=site',undefined,admin)).status,403)
 assert.equal((await api('users',undefined,admin)).status,403)
 assert.equal((await api('users',{email,role:'Super Admin',active:true},admin)).status,403)
 assert.equal((await api('reset-link',{email:'owner@example.test'},admin)).status,403)
 assert.equal((await api('business-profile',undefined,admin)).status,403)
 assert.equal((await api('business-profile',{name:'Uji'},admin)).status,403)

 const published=await save('articles','uat-admin-role',{...defaults(schemas.articles.fields),title:'Artikel Admin',slug:'artikel-admin-uat',body:'Konten admin'},'publish',admin)
 assert.equal(published.status,200)
 const archive=await api('archive',{type:'articles',id:published.data.id,version:published.data.version},admin)
 assert.equal(archive.status,200)
 assert.equal((await api('unarchive',{type:'articles',id:published.data.id,version:(await record('articles',published.data.id)).version},admin)).status,200)

 const quote=await api('documents',{kind:'quote',customer:'Pelanggan uji',subject:'Paket uji',date:'2026-12-19',items:[{description:'Paket',quantity:1,price:100000}]},admin)
 assert.equal(quote.status,201)
 const invoice=await api('documents',{kind:'invoice',sourceId:quote.data.id,date:'2026-12-19'},admin)
 assert.equal(invoice.status,201)
 const printPath='/carik/document/'+invoice.data.id+'/print'
 assert.equal((await fetch(base+printPath)).status,401)
 assert.equal((await fetch(base+printPath,{headers:{cookie:admin}})).status,200)
 const oldPrint=await fetch(base+'/admin/document/'+invoice.data.id+'/print',{redirect:'manual'})
 assert.equal(oldPrint.status,308)
 assert.equal(oldPrint.headers.get('location'),printPath)
 const history=await api('history',undefined,admin)
 assert.equal(history.status,200)
 assert.ok(history.data.some(r=>r.type==='articles'&&r.entity===published.data.id))
 assert.ok(history.data.some(r=>r.type==='business_documents'&&r.entity===invoice.data.id))
 assert.ok(history.data.every(r=>!['settings','users','business_profile'].includes(r.type)))
 })
 await t.test('create draft, preview authorization, publication and isolation',async()=>{
 const d={...defaults(schemas.articles.fields),title:'Artikel UAT',slug:'artikel-uat',category:'Panduan',body:'Isi draft pertama',image:'seed-3'}
 assert.equal((await save('articles','uat-article',{...d,body:[{insert:'\n',attributes:{list:'bullet'}}]},'draft',editor)).status,400)
 article=(await save('articles','uat-article',d,'draft',editor)).data
 assert.equal(article.version,1)
 assert.equal((await fetch(base+'/blog/artikel-uat')).status,404)
 assert.equal((await fetch(base+'/preview/articles/uat-article')).status,401)
 assert.equal((await fetch(base+'/preview/articles/uat-article',{headers:{cookie:marketing}})).status,403)
 const pre=await fetch(base+'/preview/articles/uat-article',{headers:{cookie:editor}})
 assert.equal(pre.status,200);assert.match(pre.headers.get('x-robots-tag'),/noindex/)
 assert.match(await pre.text(),/Isi draft pertama/)
 assert.equal((await save('articles','uat-article',d,'publish')).status,200)
 assert.match(await (await fetch(base+'/blog/artikel-uat')).text(),/Isi draft pertama/)
 const changed={...d,body:'Isi draft kedua'}
 assert.equal((await save('articles','uat-article',changed,'draft',editor)).status,200)
 assert.doesNotMatch(await (await fetch(base+'/blog/artikel-uat')).text(),/Isi draft kedua/)
 assert.equal((await save('articles','uat-article',changed,'draft',editor,1)).status,409)
 })
 await t.test('SEO, redirect, sitemap and XSS',async()=>{
 const r=await record('articles','uat-article')
 const d={...r.data,slug:'artikel-uat-baru',seoTitle:'Judul SEO UAT',seoDescription:'Deskripsi SEO UAT',body:'<script>alert(1)</script> & "aman"'}
 assert.equal((await save('articles',r.id,d,'publish')).status,200)
 const old=await fetch(base+'/blog/artikel-uat',{redirect:'manual'});assert.equal(old.status,301);assert.equal(old.headers.get('location'),'/blog/artikel-uat-baru')
 const html=await (await fetch(base+'/blog/artikel-uat-baru')).text()
 assert.match(html,/<title>Judul SEO UAT/);assert.match(html,/content="Deskripsi SEO UAT"/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>alert/)
 const xml=await (await fetch(base+'/sitemap.xml')).text()
 assert.match(xml,/artikel-uat-baru/);assert.doesNotMatch(xml,/<loc>[^<]*\/blog\/artikel-uat<\/loc>/)
 })
 await t.test('navigation, homepage and contact updates',async()=>{
 const r=await record('settings','site')
 const d={...r.data,brand:'Brand UAT',phone:'628123456789',heroTitle:'Beranda UAT',navigation:[{label:'Artikel UAT',path:'/blog/artikel-uat-baru',enabled:true}]}
 assert.equal((await save('settings','site',{...d,navigation:[{label:'Bad',path:'/missing',enabled:true}]},'publish')).status,400)
 assert.equal((await save('settings','site',d,'publish')).status,200)
 const html=await (await fetch(base)).text()
 assert.match(html,/Beranda UAT/);assert.match(html,/data-phone="628123456789"/);assert.match(html,/Artikel UAT<\/a>/)
 assert.doesNotMatch(html,/id="whatsapp-agents"/)
 assert.equal((await save('settings','site',{...d,phoneSecond:'0812-3456-789'},'publish')).status,400)
 assert.equal((await save('settings','site',{...d,phoneSecond:'+62 813 9876 5432',phoneSecondLabel:'Agen Reservasi'},'publish')).status,200)
 const withAgents=await (await fetch(base)).text()
 assert.match(withAgents,/id="whatsapp-agents"/)
 assert.match(withAgents,/data-agent-phone="628123456789"/)
 assert.match(withAgents,/data-agent-phone="6281398765432"/)
 assert.match(withAgents,/<strong>Agen Reservasi<\/strong>/)
 })
 await t.test('master data, relationships, pricing overlap and dates',async()=>{
 assert.equal((await save('facilities','uat-facility',{title:'Makan siang',description:''},'publish')).status,200)
 assert.equal((await save('meetingPoints','uat-meeting',{title:'Dermaga UAT',address:'Alamat UAT',map:'https://maps.google.com/'},'publish')).status,200)
 const r=await record('packages','ST01')
 const rate={kind:'dasar',amount:100000,unit:'orang',min:1,max:null,start:'',end:'',variant:''}
 assert.equal((await save('packages',r.id,{...r.data,rates:[rate,rate]})).status,400)
 assert.equal((await save('packages',r.id,{...r.data,schedules:[{date:'2030-02-30',end:'',capacity:2,unit:'peserta',variant:'',active:true}]})).status,400)
 const d={...r.data,included:['uat-facility'],meetingPointId:'uat-meeting',rates:[{...rate,max:4},{...rate,min:5,amount:90000},{...rate,kind:'musim',start:'2030-01-01',end:'2030-01-31',amount:150000},{...rate,kind:'tanggal',start:'2030-01-15',amount:200000}]}
 assert.equal((await save('packages',r.id,d,'publish')).status,200)
 const html=await (await fetch(base+'/paket/st01')).text()
 assert.doesNotMatch(html,/<h[23]>(Rencana perjalanan|Fasilitas|Titik temu|Ketentuan|Ulasan)<\/h[23]>/)
 assert.doesNotMatch(html,/Makan siang|Dermaga UAT/)
 assert.match(html,/<form id="inquiry"/)
 const published=(await record('packages',r.id)).live
 assert.deepEqual(published.included,['uat-facility'])
 assert.equal(published.meetingPointId,'uat-meeting')
 const visible={...published,showFacilities:true}
 assert.equal((await save('packages',r.id,visible,'draft',ops)).status,403)
 assert.equal((await save('packages',r.id,visible)).status,200)
 assert.match(await (await fetch(base+'/preview/packages/ST01',{headers:{cookie:owner}})).text(),/Makan siang/)
 assert.doesNotMatch(await (await fetch(base+'/paket/st01')).text(),/Makan siang/)
 assert.equal((await save('packages',r.id,visible,'publish')).status,200)
 const publicWithFacilities=await (await fetch(base+'/paket/st01')).text()
 assert.match(publicWithFacilities,/<h3>Fasilitas<\/h3>.*Makan siang/)
 assert.doesNotMatch(publicWithFacilities,/Dermaga UAT/)
 assert.doesNotMatch(await (await fetch(base+'/paket/st02')).text(),/<h3>Fasilitas<\/h3>/)
 assert.equal((await save('packages',r.id,{...visible,showFacilities:false},'publish')).status,200)
 assert.doesNotMatch(await (await fetch(base+'/paket/st01')).text(),/Makan siang/)
 const f=await record('facilities','uat-facility')
 assert.equal((await api('archive',{type:f.type,id:f.id,version:f.version})).status,400)
 })
 await t.test('upload, file content checks, limits, media serving and alt text',async()=>{
 async function upload(bytes,type='image/webp',cookie=editor){return fetch(base+'/api/admin/upload',{method:'POST',headers:{origin:base,cookie,'content-type':type,'x-title':'UAT photo','x-alt':encodeURIComponent('Foto laut UAT'),'x-credit':'Owned test asset'},body:bytes})}
 assert.equal((await upload(Buffer.alloc(8*1024*1024+1))).status,413)
 assert.equal((await upload(Buffer.from('<svg/>'),'image/svg+xml')).status,415)
 const fake=await upload(Buffer.from('<script>alert(1)</script>'),'image/png');assert.equal(fake.status,400)
 assert.equal((await upload(readFileSync('public/3-720.webp'),'image/webp',marketing)).status,403)
 const r=await upload(readFileSync('public/3-720.webp'));assert.equal(r.status,201);const m=await r.json()
 const served=await fetch(base+m.data.url);assert.equal(served.status,200);assert.equal(served.headers.get('content-type'),'image/webp')
 const a=await record('articles','uat-article')
 assert.equal((await save('articles',a.id,{...a.data,image:m.id},'publish')).status,200)
 assert.match(await (await fetch(base+'/blog/artikel-uat-baru')).text(),/alt="Foto laut UAT"/)
 })
 await t.test('history, restoration and archive lifecycle',async()=>{
 const entries=(await api('history?type=articles&id=uat-article',undefined,editor)).data
 assert.ok(entries.every(h=>h.actor&&h.at));assert.ok(entries.some(h=>h.before?.data&&h.after?.data))
 const first=entries.find(h=>h.after?.data?.body==='Isi draft pertama')
 const r=await record('articles','uat-article')
 assert.equal((await api('restore',{historyId:first.id,version:r.version},editor)).status,200)
 const restored=await record('articles','uat-article')
 assert.equal(restored.data.body,'Isi draft pertama')
 assert.equal(restored.live.slug,'artikel-uat-baru')
 // Remove navigation reference before archiving.
 const s=await record('settings','site');await save('settings','site',{...s.data,navigation:[]},'publish')
 const latest=await record('articles','uat-article')
 assert.equal((await api('archive',{type:'articles',id:latest.id,version:latest.version})).status,200)
 assert.equal((await fetch(base+'/blog/artikel-uat-baru')).status,404)
 const ar=await record('articles',latest.id)
 assert.equal((await api('unarchive',{type:ar.type,id:ar.id,version:ar.version})).status,200)
 assert.equal((await fetch(base+'/blog/artikel-uat-baru')).status,404)
 })
 await t.test('password reset is one-use and revokes sessions',async()=>{
 const result=await api('reset-link',{email:'editor@example.test'})
 assert.match(result.data.path,/^\/carik#reset=[a-f0-9]{64}$/)
 const token=result.data.path.split('=')[1]
 const h=(await api('history')).data;assert.ok(!JSON.stringify(h).includes(token))
 assert.equal((await api('reset',{token,password:'Changed-Test-Password-2026'},'')).status,200)
 assert.equal((await api('content',undefined,editor)).status,401)
 assert.equal((await api('reset',{token,password:'Changed-Test-Password-2026'},'')).status,400)
 })
 await t.test('restart persistence and logout',async()=>{
 proc.kill();await new Promise(r=>proc.once('exit',r));await start()
 assert.equal((await record('settings','site')).data.brand,'Brand UAT')
 assert.equal((await api('logout',{})).status,200)
 assert.equal((await api('content')).status,401)
 })
 }finally{proc.kill();await new Promise(r=>proc.once('exit',r))}
})
