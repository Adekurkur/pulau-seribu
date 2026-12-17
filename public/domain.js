export function price(rates,date='',count=1,variant=''){
 const rows=rates.filter(r=> (!r.variant||r.variant===variant)&&(r.date?r.date===date:r.start?date>=r.start&&date<=r.end:true))
 const rank=r=>(r.date?2:r.start?1:0)*2+(r.variant?1:0)
 const eligible=rows.filter(r=>(r.min||1)<=count&&(!r.max||count<=r.max))
 const top=Math.max(...eligible.map(rank))
 const r=eligible.filter(r=>rank(r)===top&&(r.min||1)<=count&&(!r.max||count<=r.max)).sort((a,b)=>(b.min||1)-(a.min||1))[0]
 return r?.amount>0?'Estimasi Rp'+r.amount.toLocaleString('id-ID')+' / '+r.unit:'Hubungi Kami'
}
export function message(name,url,date,count,variant,brand='SeribuTrip'){
 return ['Halo '+brand+', saya ingin menanyakan '+name+'.',url,variant&&'Varian: '+variant,date&&'Tanggal: '+date,count&&'Peserta: '+count,'Mohon info harga, fasilitas dan ketersediaannya.'].filter(Boolean).join('\n')
}
export const whatsapp=(number,msg)=>'https://wa.me/'+number+'?text='+encodeURIComponent(msg)
