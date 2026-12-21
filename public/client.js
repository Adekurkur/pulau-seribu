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
document.querySelectorAll('[data-wa]').forEach(b=>b.onclick=()=>{
 let f=b.closest('form')
 if(f&&!f.reportValidity())return
 let fields=f?.elements
 let msg=message(b.dataset.wa||'paket wisata Kepulauan Seribu',location.origin+(b.dataset.path||location.pathname),fields?.date.value,fields?.count.value,fields?.variant?.value,document.body.dataset.brand)
 if(phone){
 event('whatsapp_click',b.dataset.id||'',b.dataset.source)
 window.open(whatsapp(phone,msg),'_blank','noopener,noreferrer')
 }else{
 $('textarea').value=msg
 $('dialog').showModal()
 }
})
async function copy(value,b){try{await navigator.clipboard.writeText(value);b.textContent='Tersalin'}catch{prompt('Salin teks ini',value)}}
$('#copy').onclick=e=>copy($('textarea').value,e.currentTarget)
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
