import {schemas,defaults,route,packageSectionFields,roles,canAccessDocuments,canEditBusinessProfile} from './admin-schema.js?v=admin-role'
import {documentsUI} from './documents.js?v=admin-role'
import {descriptionLink,descriptionMarks,descriptionSizes,descriptionText} from './description-format.js?v=description-links'
const $=s=>document.querySelector(s),app=$('#app'),esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const date=x=>new Date(x).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})
let user,records=[],permissions=[],publish=false,view='dashboard',edit=null,dirty=false,filter='',status='',page=1,noticeTimer
const labels={dashboard:'Ringkasan',history:'Riwayat perubahan',users:'Pengguna',account:'Akun saya'}
const brand='<a class="brand" href="/admin"><img src="/gama-brand-logo.webp" alt=""><span>GTA<small>GAMA TRAVEL AGENT</small></span></a>'
async function api(path,data){
 const r=await fetch('/api/admin/'+path,{method:data===undefined?'GET':'POST',headers:data===undefined?{}:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)})
 const result=await r.json();if(!r.ok){if(r.status===401&&user){user=null;dirty=false;await start()}throw Error(result.error||'Permintaan gagal')}
 return result
}
function toast(text,error=false){clearTimeout(noticeTimer);const t=$('#toast');t.textContent=text;t.className=error?'error':'';t.style.display='block';noticeTimer=setTimeout(()=>t.style.display='none',6500)}
function error(e){toast(e.message,true);const f=$('#formerror');if(f){f.hidden=false;f.textContent=e.message;f.scrollIntoView({block:'nearest'})}}
function confirm(title,body){return new Promise(resolve=>{const d=$('#confirm');$('#confirm-title').textContent=title;$('#confirm-body').textContent=body;d.returnValue='';d.onclose=()=>resolve(d.returnValue==='ok');d.showModal()})}
function statusOf(r){return r.archived?'archived':r.live?(JSON.stringify(r.data)===JSON.stringify(r.live)?'published':'changes'):'draft'}
const badges={archived:'Arsip',published:'Terbit',changes:'Perubahan draft',draft:'Draft'}
const badge=r=>'<span class="badge '+(statusOf(r)==='published'?'':statusOf(r)==='archived'?'archived':'draft')+'">'+badges[statusOf(r)]+'</span>'
const med=id=>records.find(r=>r.type==='media'&&r.id===id)?.data
const title=r=>r.data.title||r.data.brand||r.id
async function refresh(){const c=await api('content');records=c.records;permissions=c.permissions;publish=c.publish}
function head(title,sub='',actions=''){return '<div class="pagehead"><div><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></div><div class="actions">'+actions+'</div></div>'}
function shell(){
 const settings = permissions.includes('settings')
 const accountMenu = (settings
  ? '<div class="navcaption">PENGATURAN</div><button data-nav="settings">Website & navigasi</button>'
  : '<div class="navcaption">AKTIVITAS & AKUN</div>')
  + (publish ? '<button data-nav="history">Riwayat perubahan</button>' : '')
  + (user.role==='Super Admin' ? '<button data-nav="users">Pengguna & akses</button>' : '')
  + '<button data-nav="account">Akun saya</button>'
 app.innerHTML='<div class="shell"><aside class="sidebar">'+brand+'<nav><button data-nav="dashboard" class="'+(view==='dashboard'?'active':'')+'"><img src="/compass.svg" alt="">Ringkasan</button><div class="navcaption">KELOLA KONTEN</div>'+permissions.filter(x=>x!=='settings').map(type=>'<button data-nav="'+type+'" class="'+(view===type?'active':'')+'"><img src="/'+schemas[type].icon+'.svg" alt="">'+schemas[type].label+'</button>').join('')+(canAccessDocuments(user.role)?'<div class="navcaption">MASTER DATA DOKUMEN</div><button data-nav="quotes">Penawaran</button><button data-nav="invoices">Invoice</button>':'')+accountMenu+'</nav></aside><div class="content"><header class="topbar"><button class="mobilemenu" aria-label="Buka menu" aria-expanded="false">☰</button><a href="/" target="_blank" rel="noopener">Lihat website ↗</a><div class="identity"><strong>'+esc(user.email)+'</strong>'+esc(user.role)+'</div></header><main id="main" tabindex="-1"></main></div></div>'
 document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>go(b.dataset.nav))
 $('.mobilemenu').onclick=e=>{const open=$('.sidebar').classList.toggle('open');e.currentTarget.setAttribute('aria-expanded',open)}
}
async function go(v){
 if(dirty&&!await confirm('Tinggalkan perubahan?','Perubahan yang belum disimpan akan hilang.'))return
 clearTimeout(noticeTimer);$('#toast').style.display='none';dirty=false;edit=null;view=v;filter='';status='';page=1;await refresh();shell()
 if(v==='dashboard')dashboard()
 else if(v==='quotes'||v==='invoices')await documentsUI(api,$('#main'),toast,canEditBusinessProfile(user.role)).index(v==='quotes'?'quote':'invoice')
 else if(v==='users')await users()
 else if(v==='history')await history()
 else if(v==='account')account()
 else if(v==='settings')openEditor(records.find(r=>r.type==='settings'))
 else list()
}
function dashboard(){
 const ps=records.filter(r=>r.type==='packages'&&!r.archived),draft=records.filter(r=>!r.archived&&statusOf(r)!=='published'&&permissions.includes(r.type))
 $('#main').innerHTML=head('Selamat datang kembali','Kelola perjalanan, cerita, dan informasi website dari satu tempat.')+'<div class="card welcome"><div><h2>Siapkan cerita perjalanan berikutnya.</h2><p>Simpan perubahan sebagai draft, periksa preview, lalu publikasikan saat sudah siap.</p><a href="/" target="_blank" rel="noopener">Buka website publik ↗</a></div><img src="/gama-brand-logo.webp" alt=""></div><div class="stats">'+[[ps.length,'Paket wisata'],[ps.filter(r=>r.live).length,'Paket terbit'],[draft.length,'Draft menunggu review'],[records.filter(r=>r.type==='media'&&!r.archived).length,'Foto di perpustakaan']].map(([n,s])=>'<div class="card stat"><span>'+s+'</span><b>'+n+'</b><em>Konten website</em></div>').join('')+'</div><h2>Mulai mengelola</h2><p>Pilih konten yang ingin Anda kerjakan.</p><div class="shortcut">'+permissions.filter(x=>['packages','articles','media','settings'].includes(x)).map(x=>'<button data-short="'+x+'"><b>'+schemas[x].label+' →</b><span>'+({packages:'Harga, itinerary, varian dan jadwal',articles:'Panduan dan inspirasi perjalanan',media:'Foto berlisensi untuk website',settings:'Kontak, beranda dan navigasi'})[x]+'</span></button>').join('')+'</div>'
 document.querySelectorAll('[data-short]').forEach(b=>b.onclick=()=>go(b.dataset.short))
}
function list(){
 const type=view,sc=schemas[type];let rows=records.filter(r=>r.type===type)
 if(filter)rows=rows.filter(r=>(title(r)+' '+(r.data.code||'')).toLowerCase().includes(filter.toLowerCase()))
 if(status)rows=rows.filter(r=>statusOf(r)===status)
 const count=rows.length;page=Math.min(page,Math.max(1,Math.ceil(count/10)));rows=rows.slice((page-1)*10,page*10)
 $('#main').innerHTML=head(sc.label,type==='media'?'Unggah foto, lengkapi alt text dan simpan sumber izin penggunaan.':'Simpan draft untuk ditinjau sebelum diterbitkan.',user.role==='Operasional'?'':'<button class="primary" id="new">+ '+(type==='media'?'Unggah foto':'Tambah '+sc.singular)+'</button>')+'<div class="card"><div class="toolbar"><input id="search" type="search" placeholder="Cari '+sc.singular+'…" aria-label="Cari '+sc.singular+'" value="'+esc(filter)+'"><select id="status" aria-label="Filter status"><option value="">Semua status</option>'+Object.entries(badges).map(([v,l])=>'<option value="'+v+'" '+(status===v?'selected':'')+'>'+l+'</option>').join('')+'</select></div>'+(rows.length?(type==='media'?'<div class="mediagrid">'+rows.map(r=>'<article class="mediaitem"><img src="'+esc(r.data.thumb)+'" alt="'+esc(r.data.alt)+'"><div><h3>'+esc(title(r))+'</h3><p class="muted">'+esc(r.data.credit)+'</p>'+badge(r)+' <button data-edit="'+r.id+'">Kelola</button></div></article>').join('')+'</div>':'<div class="tablewrap"><table><thead><tr><th>Nama konten</th><th>Status</th><th>Diperbarui</th><th>Aksi</th></tr></thead><tbody>'+rows.map(r=>'<tr><td class="namecell">'+(med(r.data.image)?'<img class="thumb" src="'+esc(med(r.data.image).thumb)+'" alt="">':'')+'<strong>'+esc(title(r))+'</strong><small>'+esc(r.data.code||r.data.slug||r.id)+'</small></td><td>'+badge(r)+'</td><td>'+date(r.updated)+'</td><td><button data-edit="'+r.id+'">Kelola →</button></td></tr>').join('')+'</tbody></table></div>'):'<div class="empty"><h2>Belum ada hasil</h2><p>Coba kata kunci lain atau tambahkan konten baru.</p><button id="clear">Reset pencarian</button></div>')+'<div class="pagination"><span class="muted">'+count+' konten · Halaman '+page+' / '+Math.max(1,Math.ceil(count/10))+'</span><div class="actions"><button id="prev" '+(page===1?'disabled':'')+' aria-label="Halaman sebelumnya">←</button><button id="next" '+(page*10>=count?'disabled':'')+' aria-label="Halaman berikutnya">→</button></div></div></div>'
 let timer;$('#search').oninput=e=>{filter=e.target.value;page=1;clearTimeout(timer);timer=setTimeout(()=>{const pos=$('#search').selectionStart;list();$('#search').focus();$('#search').setSelectionRange(pos,pos)},300)}
 $('#status').onchange=e=>{status=e.target.value;page=1;list()}
 if($('#new'))$('#new').onclick=()=>type==='media'?upload():openEditor({type,id:crypto.randomUUID(),data:defaults(sc.fields),live:null,version:0,archived:0})
 document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(records.find(r=>r.type===type&&r.id===b.dataset.edit)))
 if($('#clear'))$('#clear').onclick=()=>{filter='';status='';list()}
 $('#prev').onclick=()=>{page--;list()};$('#next').onclick=()=>{page++;list()}
}
const descriptionEditors = new WeakMap()
let quillLoad

function loadDescriptionEditor() {
 if (typeof window.Quill === 'function') return Promise.resolve(window.Quill)
 quillLoad ??= new Promise((resolve, reject) => {
  const script = document.createElement('script')
  script.src = '/admin-assets/quill.js?v=2.0.2'
  script.onload = () => {
   if (typeof window.Quill === 'function') resolve(window.Quill)
   else reject(new Error('Editor format belum tersedia'))
  }
  script.onerror = () => reject(new Error('Editor format gagal dimuat'))
  document.head.append(script)
 }).catch(error => {
  quillLoad = undefined
  throw error
 })
 return quillLoad
}

function descriptionField(field, key, value, disabled) {
 const state = disabled ? ' disabled' : ''
 const label = esc(field.label) + (field.required ? ' <abbr title="Wajib diisi">*</abbr>' : '')
 const required = field.required ? ' required' : ''
 return `<div class="field wide" data-description-editor data-field="${key}">
  <label class="field-caption" id="label-${key}" for="plain-${key}">${label}</label>
  <textarea class="description-fallback" id="plain-${key}" rows="${field.key === 'body' ? 12 : 6}" maxlength="${field.max}"${state}${required}>${esc(descriptionText(value))}</textarea>
  <small class="description-editor-status" role="status" hidden></small>
  <div class="description-toolbar" role="group" aria-label="Format teks" hidden>
   <button type="button" class="ql-bold" title="Tebal" aria-label="Tebal"${state}><strong>B</strong></button>
   <button type="button" class="ql-italic" title="Miring" aria-label="Miring"${state}><em>I</em></button>
   <button type="button" class="ql-underline" title="Garis bawah" aria-label="Garis bawah"${state}><u>U</u></button>
   <button type="button" class="ql-list" value="bullet" title="Daftar bullet" aria-label="Daftar bullet"${state}>• Daftar</button>
   <button type="button" class="ql-list" value="ordered" title="Daftar bernomor" aria-label="Daftar bernomor"${state}>1. Daftar</button>
   <button type="button" class="ql-link" title="Tambah atau ubah tautan"${state}>Tautan</button>
   <select class="ql-size" aria-label="Ukuran huruf"${state}>
    <option value="small">${descriptionSizes.small} px</option>
    <option value="" selected>16 px</option>
    <option value="large">${descriptionSizes.large} px</option>
    <option value="huge">${descriptionSizes.huge} px</option>
   </select>
  </div>
  <div class="description-input" id="f-${key}" hidden></div>
 </div>`
}

function editDescriptionLink(editor) {
 const range = editor.getSelection()
 if (!range?.length || !editor.getText(range.index, range.length).trim()) {
  toast('Sorot dulu teks yang ingin diberi tautan.', true)
  return
 }

 const dialog = $('#description-link')
 const form = dialog.querySelector('form')
 const input = $('#description-link-url')
 const {link} = editor.getFormat(range)
 input.value = typeof link === 'string' ? link : ''
 input.setCustomValidity('')
 input.oninput = () => input.setCustomValidity('')
 form.querySelector('[value="remove"]').hidden = !editor.getContents(range.index, range.length).ops.some(op => op.attributes?.link)
 form.onsubmit = event => {
  if (event.submitter?.value !== 'save' || descriptionLink(input.value.trim())) return
  event.preventDefault()
  input.setCustomValidity('Masukkan URL yang dimulai dengan https://, http://, atau path seperti /paket.')
  input.reportValidity()
 }
 dialog.returnValue = ''
 dialog.onclose = () => {
  if (dialog.returnValue === 'save' || dialog.returnValue === 'remove') {
   const value = dialog.returnValue === 'remove' ? false : descriptionLink(input.value.trim())
   editor.formatText(range.index, range.length, 'link', value, 'user')
  }
  editor.setSelection(range, 'user')
 }
 dialog.showModal()
}

async function mountDescriptionEditor(field, value) {
 const fallback = field.querySelector('.description-fallback')
 const toolbar = field.querySelector('.description-toolbar')
 const container = field.querySelector('.description-input')
 const state = {fallback, editor: null, changed: false}
 descriptionEditors.set(field, state)
 fallback.addEventListener('input', () => {
  state.changed = true
  dirty = true
 })
 try {
  const Quill = await loadDescriptionEditor()
  if (!field.isConnected) return
  const Delta = Quill.import('delta')
  const editor = new Quill(container, {
   modules: {
    toolbar: {container: toolbar, handlers: {link() { editDescriptionLink(this.quill) }}},
    history: {userOnly: true}
   },
   formats: [...descriptionMarks,'size','list','link'],
   readOnly: fallback.disabled
  })
  editor.clipboard.addMatcher('A', (node, delta) => {
   const link = descriptionLink(node.getAttribute('href'))
   return delta.compose(new Delta().retain(delta.length(), {link: link || null}))
  })
  if (!state.changed && Array.isArray(value)) editor.setContents(value, 'silent')
  else editor.setText(state.changed ? fallback.value : value ?? '', 'silent')
  editor.root.setAttribute('role','textbox')
  editor.root.setAttribute('aria-multiline','true')
  editor.root.setAttribute('aria-labelledby','label-'+field.dataset.field)
  if (fallback.required) editor.root.setAttribute('aria-required','true')
  state.editor = editor
  editor.on('text-change', () => {
   state.changed = true
   dirty = true
  })
  toolbar.hidden = false
  container.hidden = false
  if (document.activeElement === fallback) {
   editor.setSelection(fallback.selectionStart, fallback.selectionEnd - fallback.selectionStart, 'silent')
   editor.focus()
  }
  fallback.required = false
  fallback.hidden = true
 } catch {
  const status = field.querySelector('.description-editor-status')
  status.textContent = 'Editor format belum termuat. Anda masih bisa mengedit dalam mode teks biasa.'
  status.hidden = false
 }
}

function readDescription(field, original) {
 const {editor,fallback,changed} = descriptionEditors.get(field)
 if (!changed) return original ?? ''
 if (!editor) return fallback.value
 const operations = editor.getContents().ops
 return operations.some(operation => operation.attributes) ? operations : descriptionText(operations)
}

function field(f,v,key=f.key,disabled=false){
 const id='f-'+key,attr=' id="'+id+'" data-field="'+key+'" '+(disabled?'disabled ':'')+(f.required?'required ':'')
 const label=esc(f.label)+(f.required?' <abbr title="Wajib diisi">*</abbr>':'')
 const help=f.help?'<small>'+esc(f.help)+'</small>':''
 let html=''
 if(f.type==='richtext')return descriptionField(f,key,v,disabled)
 if(f.type==='rows'){
 html='<div class="repeater" data-repeater="'+key+'">'+(v??[]).map((r,i)=>'<div class="repeat"><div class="repeathead"><b>'+esc(f.label)+' '+(i+1)+'</b><div class="actions"><button type="button" data-up="'+key+'|'+i+'" '+(i===0||disabled?'disabled':'')+' aria-label="Pindah ke atas">↑</button><button type="button" data-remove="'+key+'|'+i+'" '+(disabled?'disabled':'')+'>Hapus</button></div></div><div class="formgrid">'+f.fields.map(c=>field(c,r[c.key],key+'.'+i+'.'+c.key,disabled)).join('')+'</div></div>').join('')+'<button type="button" data-add="'+key+'" '+(disabled?'disabled':'')+'>+ Tambah '+esc(f.label.toLowerCase())+'</button></div>'
 return '<div class="field wide"><span>'+label+'</span>'+help+html+'</div>'
 }
 if(f.type==='boolean')return '<label class="field check" for="'+id+'"><input type="checkbox" '+attr+(v?' checked':'')+'><span>'+label+'</span></label>'
 if(['refs','medias'].includes(f.type)){
 const type=f.type==='medias'?'media':f.collection,options=records.filter(r=>r.type===type&&!r.archived)
 html='<div class="choices" data-multi="'+key+'">'+(options.length?options.map(r=>'<label class="check"><input type="checkbox" value="'+r.id+'" '+((Array.isArray(v)&&v.includes(r.id))?'checked ':'')+(disabled?'disabled':'')+'>'+(f.type==='medias'&&med(r.id)?'<img width="64" height="48" src="'+esc(med(r.id).thumb)+'" alt="">':'')+'<span>'+esc(title(r))+'</span></label>').join(''):'<small>Tambahkan '+esc(schemas[type].label.toLowerCase())+' terlebih dahulu.</small>')+'</div>'
 }else if(['select','ref','media'].includes(f.type)){
 const options=f.type==='select'?f.options.map(o=>[o,o]):records.filter(r=>r.type===(f.type==='media'?'media':f.collection)&&!r.archived).map(r=>[r.id,title(r)+(r.live?'':' (draft)')])
 html='<select '+attr+'>'+ (f.type==='select'?'':'<option value="">Pilih '+esc(f.label.toLowerCase())+'</option>')+options.map(([id,label])=>'<option value="'+esc(id)+'" '+(v===id?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select>'
 }else if(f.type==='textarea'||f.type==='lines')html='<textarea '+attr+(f.max?'maxlength="'+f.max+'"':'')+' rows="'+(f.key==='body'?12:4)+'">'+esc(f.type==='lines'?v.join('\n'):v)+'</textarea>'
 else html='<input '+attr+' type="'+(['number','date','email','url','tel'].includes(f.type)?f.type:'text')+'" value="'+esc(v??'')+'" '+(f.min!==undefined?'min="'+f.min+'" ':'')+(f.max&&f.type==='number'?'max="'+f.max+'" ':f.max?'maxlength="'+f.max+'" ':'')+'>'
 if(f.type==='media'&&med(v))html+='<div class="media-preview"><img src="'+esc(med(v).thumb)+'" alt="'+esc(med(v).alt)+'"></div>'
 return '<div class="field '+(['textarea','refs','medias','lines'].includes(f.type)?'wide':'')+'"><label for="'+id+'"><span>'+label+'</span></label>'+html+help+'</div>'
}
function readFields(defs,obj,prefix=''){
 const d={}
 for(const f of defs){
 const k=prefix+f.key,el=$('[data-field="'+k+'"]')
 if(f.type==='rows')d[f.key]=(obj[f.key]||[]).map((r,i)=>readFields(f.fields,r,k+'.'+i+'.'))
 else if(['refs','medias'].includes(f.type))d[f.key]=[...document.querySelectorAll('[data-multi="'+k+'"] input:checked')].map(x=>x.value)
 else if(f.type==='number')d[f.key]=el.value===''?null:Number(el.value)
 else if(f.type==='boolean')d[f.key]=el.checked
 else if(f.type==='richtext')d[f.key]=readDescription(el,obj[f.key])
 else if(f.type==='lines')d[f.key]=el.value.split('\n').map(x=>x.trim()).filter(Boolean)
 else d[f.key]=el.value
 }
 return d
}
const groups={
 packages:[
  ['Informasi paket',['title','slug','code','categoryId','destinationId','description','image','gallery','days','demo']],
  ['Tampilan detail paket',packageSectionFields.map(field=>field.key)],
  ['Itinerary & fasilitas',['itinerary','included','excluded','meetingPointId','terms']],
  ['Varian & harga',['variants','rates']],
  ['Tabel harga weekday & weekend',['weekdayPrices']],
  ['Jadwal & kapasitas',['scheduleMode','schedules']]
 ],
 settings:[['Identitas & kontak',['brand','logo','phone','phoneLabel','phoneSecond','phoneSecondLabel','email','ga']],['Beranda',['eyebrow','heroTitle','heroAccent','heroDescription','heroImages','ctaTitle','ctaBody','footer']],['Navigasi',['navigation']]]
}
function openEditor(r){
 edit=structuredClone(r)
 const type=r.type,sc=schemas[type],op=user.role==='Operasional',d=edit.data
 const sections=groups[type]||[['Informasi '+sc.singular,sc.fields.filter(f=>!['seoTitle','seoDescription','shareImage','noindex'].includes(f.key)).map(f=>f.key)]]
 const seo=sc.fields.filter(f=>['seoTitle','seoDescription','shareImage','noindex'].includes(f.key))
 $('#main').innerHTML=head(r.version?title(r):'Tambah '+sc.singular,'Perubahan draft tidak mengubah versi yang sudah terbit.','<button id="back">← Kembali</button>')+'<form id="editor"><div class="editor"><div class="editmain"><div id="formerror" class="formerror" role="alert" hidden></div>'+(op?'<p class="notice">Role Operasional hanya dapat mengubah jadwal dan kapasitas. Admin atau Super Admin menerbitkan perubahan.</p>':'')+sections.map(([name,keys])=>'<section class="card"><h2 class="sectiontitle">'+name+'</h2><div class="formgrid">'+keys.map(key=>{const f=sc.fields.find(f=>f.key===key);return field(f,d[key],key,!!r.archived||op&&!['scheduleMode','schedules'].includes(key))}).join('')+'</div></section>').join('')+(seo.length?'<section class="card"><h2 class="sectiontitle">SEO & tampilan saat dibagikan</h2><p class="muted">Kosongkan untuk menggunakan judul, deskripsi dan foto konten.</p><div class="formgrid">'+seo.map(f=>field(f,d[f.key],f.key,!!r.archived||op)).join('')+'</div></section>':'')+'</div><aside class="editaside"><div class="card"><h3>Status konten</h3>'+badge(r)+'<p class="muted">'+(r.version?'Versi '+r.version+' · '+date(r.updated):'Belum disimpan')+'</p>'+(r.archived?(publish?'<button type="button" id="unarchive">Pulihkan arsip</button>':''):'<button class="primary" type="submit" id="save">Simpan draft</button>'+(publish?'<button class="gold" type="button" id="publish">Publikasikan</button>':'')+(r.version&&route(type,d)?'<a class="button" id="preview" href="/preview/'+type+'/'+r.id+'" target="_blank" rel="noopener">Preview draft ↗</a>':'')+(r.live&&route(type,r.live)?'<a class="button" href="'+esc(route(type,r.live))+'" target="_blank" rel="noopener">Lihat versi publik ↗</a>':''))+(r.version?'<button type="button" id="history">Riwayat perubahan</button>':'')+(publish&&r.version&&!r.archived&&type!=='settings'?'<button type="button" class="danger" id="archive">Arsipkan konten</button>':'')+'</div></aside></div></form>'
 $('#back').onclick=()=>go(view)
 const form=$('#editor');form.oninput=()=>dirty=true;form.onchange=()=>dirty=true
 for(const field of form.querySelectorAll('[data-description-editor]')){
  mountDescriptionEditor(field,d[field.dataset.field])
 }
 if(r.version===0&&$('#f-title')&&$('#f-slug')){
 let automatic=true
 $('#f-slug').addEventListener('input',()=>automatic=false)
 $('#f-title').addEventListener('input',()=>{if(automatic)$('#f-slug').value=$('#f-title').value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')})
 }
 for(const f of sc.fields.filter(f=>f.type==='media'))$('#f-'+f.key).addEventListener('change',e=>{
 const parent=e.target.closest('.field');parent.querySelector('.media-preview')?.remove();const m=med(e.target.value)
 if(m)parent.insertAdjacentHTML('beforeend','<div class="media-preview"><img src="'+esc(m.thumb)+'" alt="'+esc(m.alt)+'"></div>')
 })
 const capture=()=>edit.data=readFields(sc.fields,edit.data)
 document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{capture();edit.data[b.dataset.add].push(defaults(sc.fields.find(f=>f.key===b.dataset.add).fields));dirty=true;openEditor(edit)})
 document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{capture();const [k,i]=b.dataset.remove.split('|');edit.data[k].splice(Number(i),1);dirty=true;openEditor(edit)})
 document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{capture();const [k,v]=b.dataset.up.split('|'),i=Number(v);[edit.data[k][i-1],edit.data[k][i]]=[edit.data[k][i],edit.data[k][i-1]];dirty=true;openEditor(edit)})
 async function save(action){
 if(!form.reportValidity())return
 if(action==='publish'&&!await confirm('Publikasikan perubahan?','Pengunjung akan melihat versi ini setelah diterbitkan.'))return
 capture();const buttons=[...document.querySelectorAll('#save,#publish')];buttons.forEach(b=>b.disabled=true)
 try{const result=await api('save',{type,id:r.id,data:edit.data,version:r.version,action});dirty=false;await refresh();openEditor(result);toast(action==='publish'?'Konten berhasil diterbitkan.':'Draft tersimpan. Anda bisa membuka preview.')}catch(e){error(e);buttons.forEach(b=>b.disabled=false)}
 }
 form.onsubmit=e=>{e.preventDefault();save('draft')}
 if($('#publish'))$('#publish').onclick=()=>save('publish')
 if($('#preview'))$('#preview').onclick=e=>{if(dirty){e.preventDefault();toast('Simpan draft terlebih dahulu agar preview memuat perubahan terbaru.',true)}}
 if($('#history'))$('#history').onclick=async()=>{if(dirty&&!await confirm('Buka riwayat?','Perubahan yang belum disimpan akan hilang.'))return;dirty=false;await history(type,r.id)}
 if($('#archive'))$('#archive').onclick=async()=>{if(!await confirm('Arsipkan konten?','Konten akan dihapus dari tampilan publik. Konten yang masih digunakan harus dilepaskan terlebih dahulu.'))return;try{await api('archive',{type,id:r.id,version:r.version});dirty=false;await go(type);toast('Konten diarsipkan.')}catch(e){error(e)}}
 if($('#unarchive'))$('#unarchive').onclick=async()=>{try{await api('unarchive',{type,id:r.id,version:r.version});await refresh();openEditor(records.find(x=>x.type===type&&x.id===r.id));toast('Arsip dipulihkan sebagai draft.')}catch(e){error(e)}}
}
function upload(){
 $('#main').innerHTML=head('Unggah foto','JPG, PNG, atau WebP. Maksimal 8 MB dan 25 megapiksel.','<button id="back">← Media</button>')+'<section class="card"><form id="upload"><div id="formerror" role="alert" class="formerror" hidden></div><div class="uploadzone"><h2>Pilih foto perjalanan</h2><p>Foto dioptimalkan menjadi WebP untuk website.</p><input type="file" name="file" accept="image/jpeg,image/png,image/webp" required aria-label="Pilih foto"><div class="media-preview" id="filepreview"></div></div><div class="formgrid">'+field({key:'title',label:'Judul foto',type:'text',required:true},'')+field({key:'alt',label:'Deskripsi foto (alt text)',type:'text',required:true,help:'Jelaskan isi foto untuk pembaca layar.'},'')+field({key:'credit',label:'Sumber / izin penggunaan',type:'textarea',required:true},'')+'</div><p class="muted">Unggah foto milik sendiri atau yang memiliki izin penggunaan.</p><button class="primary" type="submit">Unggah & simpan</button><progress class="progress" hidden></progress></form></section>'
 $('#back').onclick=()=>go('media')
 let blob
 $('[name=file]').onchange=e=>{if(blob)URL.revokeObjectURL(blob);const f=e.target.files[0];if(f){blob=URL.createObjectURL(f);$('#filepreview').innerHTML='<img src="'+blob+'" alt="Preview foto pilihan">';if(!$('#f-title').value)$('#f-title').value=f.name.replace(/\.[^.]+$/,'')}}
 $('#upload').onsubmit=async e=>{e.preventDefault();const file=e.target.elements.file.files[0];if(file.size>8*1024*1024){error(Error('Ukuran maksimal 8 MB'));return}
 const button=e.target.querySelector('button');button.disabled=true;$('progress').hidden=false
 try{const r=await fetch('/api/admin/upload',{method:'POST',headers:{'Content-Type':file.type,'X-Title':encodeURIComponent($('#f-title').value),'X-Alt':encodeURIComponent($('#f-alt').value),'X-Credit':encodeURIComponent($('#f-credit').value)},body:file});const result=await r.json();if(!r.ok)throw Error(result.error);if(blob)URL.revokeObjectURL(blob);await go('media');toast('Foto berhasil diunggah. Pilih foto ini dari form konten.')}catch(e){error(e);button.disabled=false;$('progress').hidden=true}}
}
function friendly(snapshot,type){
 if(!snapshot)return '—'
 const data=snapshot.data||snapshot
 return Object.entries(data).map(([k,v])=>{const label=schemas[type]?.fields.find(f=>f.key===k)?.label||k;return label+': '+(typeof v==='object'?JSON.stringify(v,null,2):String(v))}).join('\n\n')
}
async function history(type,id,offset=0){
 const entries=await api('history?offset='+offset+(type?'&type='+type+'&id='+id:''))
 $('#main').innerHTML=head('Riwayat perubahan',type?'Jejak perubahan konten dan versi yang dapat dipulihkan.':'Aktivitas terbaru tim. Password dan token tidak disimpan dalam riwayat.','<button id="back">← Kembali</button>')+'<section class="card">'+(entries.length?entries.map(h=>'<article class="historyitem"><div class="row"><b>'+esc(h.action)+'</b><span class="badge">'+esc(schemas[h.type]?.label||h.type)+'</span></div><p class="muted">'+esc(h.actor)+' · '+date(h.at)+' · '+esc(h.entity)+'</p><details><summary>Lihat perubahan sebelum dan sesudah</summary><div class="diff"><div><strong>Sebelum</strong><pre>'+esc(friendly(h.before,h.type))+'</pre></div><div><strong>Sesudah</strong><pre>'+esc(friendly(h.after,h.type))+'</pre></div></div></details>'+(type&&h.after?.data&&user.role!=='Operasional'?'<button data-restore="'+h.id+'">Pulihkan versi ini sebagai draft</button>':'')+'</article>').join(''):'<p>Belum ada riwayat.</p>')+'</section>'
 $('#main').insertAdjacentHTML('beforeend','<div class="pagination"><button id="historyprev" '+(offset===0?'disabled':'')+'>← Lebih baru</button><span>Halaman '+(offset/50+1)+'</span><button id="historynext" '+(entries.length<50?'disabled':'')+'>Lebih lama →</button></div>')
 $('#historyprev').onclick=()=>history(type,id,Math.max(0,offset-50))
 $('#historynext').onclick=()=>history(type,id,offset+50)
 $('#back').onclick=()=>type?openEditor(records.find(r=>r.type===type&&r.id===id)):go('dashboard')
 document.querySelectorAll('[data-restore]').forEach(b=>b.onclick=async()=>{if(!await confirm('Pulihkan versi ini?','Versi terpilih akan disimpan sebagai draft. Versi publik tetap berlaku sampai Anda menerbitkan draft.'))return
 try{const r=records.find(r=>r.type===type&&r.id===id),result=await api('restore',{historyId:Number(b.dataset.restore),version:r.version});await refresh();openEditor(result);toast('Versi dipulihkan sebagai draft.')}catch(e){error(e)}})
}
async function users(){
 const rows=await api('users')
 $('#main').innerHTML=head('Pengguna & akses','Atur role dan status akun tim. Reset password menggunakan tautan sekali pakai.','<button class="primary" id="newuser">+ Tambah pengguna</button>')+'<section class="card tablewrap"><table><thead><tr><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'+rows.map((u,i)=>'<tr><td>'+esc(u.email)+'</td><td>'+esc(u.role)+'</td><td>'+ (u.active?'Aktif':'Nonaktif')+'</td><td><div class="actions"><button data-user="'+i+'">Kelola</button><button data-reset="'+i+'" '+(!u.active?'disabled':'')+'>Reset password</button></div></td></tr>').join('')+'</tbody></table></section><div id="userform"></div>'
 function form(u={email:'',role:'Content Editor',active:true},existing=false){
 $('#userform').innerHTML='<section class="card"><h2>'+ (existing?'Kelola pengguna':'Pengguna baru')+'</h2><p>Super Admin memiliki akses penuh. Admin mengelola konten dan dokumen kecuali pengaturan. Marketing mengelola paket dan dokumen. Editor mengelola konten dan media. Operasional mengelola jadwal dan kapasitas.</p><form id="usereditor"><div class="formgrid"><label class="field"><span>Email</span><input name="email" type="email" required value="'+esc(u.email)+'" '+(existing?'readonly':'')+'></label><div class="field"><label for="user-role"><span>Peran</span></label><select id="user-role" name="role">'+Object.keys(roles).map(r=>'<option '+(u.role===r?'selected':'')+'>'+r+'</option>').join('')+'</select></div>'+(!existing?'<label class="field"><span>Password awal (12–128 karakter)</span><input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required></label>':'')+'<label class="check"><input name="active" type="checkbox" '+(u.active?'checked':'')+'>Akun aktif</label></div><button class="primary">Simpan pengguna</button></form></section>'
 $('#usereditor').onsubmit=async e=>{e.preventDefault();if(!await confirm('Simpan hak akses?','Sesi pengguna akan diakhiri dan hak akses baru diterapkan.'))return
 try{const b=Object.fromEntries(new FormData(e.target));b.active=e.target.elements.active.checked;await api('users',b);toast('Pengguna disimpan.');if(b.email===user.email){user=null;start()}else users()}catch(e){error(e)}}
 $('#userform').scrollIntoView({behavior:'smooth'})
 }
 $('#newuser').onclick=()=>form()
 document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>form(rows[Number(b.dataset.user)],true))
 document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=async()=>{const u=rows[Number(b.dataset.reset)];if(!await confirm('Buat tautan reset?','Tautan berlaku 30 menit dan hanya dapat digunakan sekali. Sampaikan kepada '+u.email+' melalui kanal pribadi.'))return
 try{const r=await api('reset-link',{email:u.email});$('#userform').innerHTML='<section class="card"><h2>Tautan reset siap</h2><p>Tautan berlaku 30 menit. Kirim kepada pengguna melalui kanal pribadi.</p><input readonly id="reseturl" aria-label="Tautan reset" value="'+esc(location.origin+r.path)+'"><button id="copyreset">Salin tautan</button></section>';$('#copyreset').onclick=async()=>{try{await navigator.clipboard.writeText($('#reseturl').value);toast('Tautan disalin.')}catch{$('#reseturl').select();toast('Salin tautan yang dipilih.')}}}catch(e){error(e)}})
}
function account(){
 $('#main').innerHTML=head('Akun saya',user.email)+'<section class="card"><h2>Ganti password</h2><form id="password"><div class="formgrid"><label class="field"><span>Password lama</span><input name="current" type="password" autocomplete="current-password" required></label><label class="field"><span>Password baru</span><input name="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label></div><p class="muted">Setelah disimpan, semua sesi akun Anda akan diakhiri.</p><button class="primary">Simpan password</button></form></section><button id="logout">Keluar dari panel</button>'
 $('#password').onsubmit=async e=>{e.preventDefault();try{await api('password',Object.fromEntries(new FormData(e.target)));user=null;await start();toast('Password diperbarui. Silakan masuk kembali.')}catch(e){error(e)}}
 $('#logout').onclick=async()=>{await api('logout',{});user=null;await start()}
}
async function start(){
 const s=await api('status');user=s.user
 if(s.storageReady===false){app.innerHTML='<main class="auth">'+brand+'<section class="card"><h1>Panel admin belum tersedia</h1><p>Website sudah dapat dilihat. Agar perubahan konten tersimpan di Vercel, hubungkan database Turso ke proyek ini.</p><a href="/">← Kembali ke website</a></section></main>';return}
 const reset=new URLSearchParams(location.hash.slice(1)).get('reset')
 if(!user||reset){
 app.innerHTML='<main class="auth">'+brand+'<section class="card"><h1>'+(reset?'Atur password baru':s.setup?'Siapkan akun pemilik':'Selamat datang')+'</h1><p>'+(reset?'Tautan hanya berlaku sekali selama 30 menit.':s.setup?'Buat Super Admin pertama untuk mulai mengelola website.':'Masuk untuk mengelola paket dan cerita perjalanan.')+'</p><div id="formerror" role="alert" class="formerror" hidden></div><form id="auth">'+(!reset?'<label class="field"><span>Email</span><input name="email" type="email" required autocomplete="username"></label>':'')+'<label class="field"><span>Password'+(s.setup||reset?' (minimal 12 karakter)':'')+'</span><input name="password" type="password" required '+(s.setup||reset?'minlength="12"':'')+' maxlength="128" autocomplete="'+(s.setup||reset?'new-password':'current-password')+'"></label>'+(s.setup&&s.setupTokenRequired?'<label class="field"><span>Token setup</span><input name="setupToken" type="password" required></label>':'')+'<button class="primary">'+(reset?'Simpan password':s.setup?'Buat akun pemilik':'Masuk ke panel')+'</button></form><p class="muted">Lupa password? Minta tautan reset kepada Super Admin.</p><a href="/">← Kembali ke website</a></section></main>'
 $('#auth').onsubmit=async e=>{e.preventDefault();const b=Object.fromEntries(new FormData(e.target));if(reset)b.token=reset;const button=e.target.querySelector('button');button.disabled=true
 try{await api(reset?'reset':s.setup?'setup':'login',b);if(reset)historyReplace();await start();if(s.setup)toast('Akun berhasil dibuat. Silakan masuk.');if(reset)toast('Password diperbarui. Silakan masuk.')}catch(e){error(e);button.disabled=false}}
 return
 }
 await go('dashboard')
}
function historyReplace(){window.history.replaceState(null,'','/admin')}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
document.addEventListener('keydown',e=>{if(e.key==='Escape'){$('.sidebar')?.classList.remove('open');$('.mobilemenu')?.setAttribute('aria-expanded','false')}})
start().catch(error)
