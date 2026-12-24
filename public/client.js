import {price,message,whatsapp} from './domain.js'
const $=s=>document.querySelector(s), menu=$('nav')
$('.toggle').onclick=e=>e.currentTarget.setAttribute('aria-expanded',menu.classList.toggle('open'))
document.onkeydown=e=>{if(e.key==='Escape'&&menu.classList.contains('open'))$('.toggle').click()}
let index=0
function slide(i){
 const slides=document.querySelectorAll('.slide')
 index=(i+slides.length)%slides.length
 slides.forEach((s,j)=>{s.hidden=j!==index})
 $('.counter').textContent='0'+(index+1)
}
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>slide(index+Number(b.dataset.step)))

const protectedContent = $('[data-protected-content]')
if (protectedContent) {
 const isEditable = element => element?.closest?.('input, textarea, [contenteditable="true"]')
 document.addEventListener('copy', event => {
  if (isEditable(event.target) || isEditable(document.activeElement)) return
  const selection = window.getSelection()
  if (selection?.rangeCount && !selection.isCollapsed && selection.getRangeAt(0).intersectsNode(protectedContent)) {
   event.preventDefault()
  }
 })
 for (const type of ['contextmenu', 'dragstart']) {
  protectedContent.addEventListener(type, event => {
   if (event.target instanceof HTMLImageElement) event.preventDefault()
  })
 }
}

const gallery = $('[data-package-gallery]')
if (gallery) {
 const mainPhoto = gallery.querySelector(':scope > img')
 const strip = gallery.querySelector('.package-thumbnails')
 const photos = [...strip.querySelectorAll('[data-gallery-src]')]
 const playback = gallery.querySelector('[data-gallery-play]')
 const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
 let currentPhoto = 0
 let playing = !reducedMotion.matches
 let animation

 function selectPhoto(position, direction) {
  const next = (position + photos.length) % photos.length
  if (next === currentPhoto) return
  photos[currentPhoto].setAttribute('aria-pressed', 'false')
  currentPhoto = next
  const selected = photos[next]
  selected.setAttribute('aria-pressed', 'true')
  mainPhoto.src = selected.dataset.gallerySrc
  mainPhoto.alt = selected.dataset.galleryAlt
  const behavior = reducedMotion.matches ? 'instant' : 'smooth'
  strip.scrollTo({ left: selected.offsetLeft + (selected.offsetWidth - strip.clientWidth) / 2, behavior })
  if (!reducedMotion.matches) {
   animation?.cancel()
   animation = mainPhoto.animate(
    [{ opacity: 0.55, transform: `translateX(${direction * 4}%)` }, { opacity: 1, transform: 'translateX(0)' }],
    { duration: 280, easing: 'ease-out' }
   )
  }
 }

 function updatePlayback() {
  playback.textContent = playing ? 'Jeda' : 'Putar otomatis'
 }

 photos.forEach((thumbnail, position) => {
  thumbnail.onclick = () => selectPhoto(position, position > currentPhoto ? 1 : -1)
 })
 gallery.querySelectorAll('[data-gallery-step]').forEach(button => {
  button.onclick = () => {
   const direction = Number(button.dataset.galleryStep)
   selectPhoto(currentPhoto + direction, direction)
  }
 })
 playback.onclick = () => {
  playing = !playing
  updatePlayback()
 }
 reducedMotion.addEventListener('change', event => {
  if (!event.matches) return
  playing = false
  updatePlayback()
 })
 updatePlayback()
 setInterval(() => {
  const bounds = mainPhoto.getBoundingClientRect()
  if (playing && !document.hidden && bounds.bottom > 0 && bounds.top < innerHeight && !gallery.matches(':hover, :focus-within')) {
   selectPhoto(currentPhoto + 1, 1)
  }
 }, 5000)
}

const form=$('#inquiry')
if(form?.dataset.rates){
 const rates=JSON.parse(form.dataset.rates)
 const estimate=$('#price-estimate')
 form.oninput=()=>{
  const date=form.elements.date.value
  const count=form.elements.count.value
  const variant=form.elements.variant?.value
  estimate.hidden=!date&&!count&&!variant
  estimate.textContent=estimate.hidden?'':price(rates,date,Number(count)||1,variant)
 }
}
const {phone,ga,product}=document.body.dataset
const agentPicker=$('#whatsapp-agents')
const whatsappPreview=$('#whatsapp-preview')||$('dialog')
const previewMessage=whatsappPreview.querySelector('textarea')
function event(action,id,source){if(window.gtag)gtag('event',action,{product_id:id,source})}
function analytics(){
 if(!ga||localStorage.analytics!=='yes'||window.gtag)return
 window.dataLayer=[]
 window.gtag=function(){dataLayer.push(arguments)}
 gtag('js',new Date())
 gtag('config',ga,{page_location:location.origin+location.pathname,page_referrer:'',allow_google_signals:false,allow_ad_personalization_signals:false})
 if(product)event('view_item',product,'detail')
 let script=document.createElement('script')
 script.src='https://www.googletagmanager.com/gtag/js?id='+ga
 document.head.append(script)
}
document.querySelectorAll('[data-wa]').forEach(button=>{
 button.onclick=()=>{
  const form=button.closest('form')
  if(form&&!form.reportValidity())return
  const fields=form?.elements
  const msg=message(button.dataset.wa||'paket wisata Kepulauan Seribu',location.origin+(button.dataset.path||location.pathname),fields?.date.value,fields?.count.value,fields?.variant?.value,document.body.dataset.brand)
  const trackClick=()=>event('whatsapp_click',button.dataset.id||'',button.dataset.source)
  if(agentPicker){
   for(const link of agentPicker.querySelectorAll('[data-agent-phone]')){
    link.href=whatsapp(link.dataset.agentPhone,msg)
    link.onclick=()=>{
     trackClick()
     agentPicker.close()
    }
   }
   agentPicker.showModal()
  }else if(phone){
   trackClick()
   window.open(whatsapp(phone,msg),'_blank','noopener,noreferrer')
  }else{
   previewMessage.value=msg
   whatsappPreview.showModal()
  }
 }
})
async function copy(value,b){try{await navigator.clipboard.writeText(value);b.textContent='Tersalin'}catch{prompt('Salin teks ini',value)}}
$('#copy').onclick=e=>copy(previewMessage.value,e.currentTarget)
if($('#share'))$('#share').onclick=e=>copy(location.href,e.currentTarget)
if($('#consent')){
 $('#consent').checked=localStorage.analytics==='yes'
 $('#consent').onchange=e=>{localStorage.analytics=e.target.checked?'yes':'no';location.reload()}
}
analytics()
document.querySelectorAll('.finder label').forEach(label=>label.onclick=e=>{
 if(e.target.tagName==='SELECT')return
 const select=label.querySelector('select')
 if(select.showPicker){e.preventDefault();select.focus();select.showPicker()}
})
if(form)form.onsubmit=e=>e.preventDefault()
