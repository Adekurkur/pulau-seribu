import {randomBytes,createHash} from 'node:crypto'
import {db,transaction,log} from '../lib/store.js'
const email=process.argv[2]?.toLowerCase()
if(!email||!db.prepare('SELECT email FROM users WHERE email=? AND active=1').get(email)){
 console.error('Gunakan npm run reset-password -- email-akun-aktif')
 process.exitCode=1
}else{
 const token=randomBytes(32).toString('hex')
 transaction(()=>{
 db.prepare('DELETE FROM resets WHERE email=?').run(email)
 db.prepare('INSERT INTO resets VALUES(?,?,?)').run(createHash('sha256').update(token).digest('hex'),email,Date.now()+1800000)
 log('local-maintainer','users',email,'Pemulihan akun melalui CLI')
 })
 console.log('Tautan sekali pakai, berlaku 30 menit. Simpan secara pribadi.')
 console.log((process.env.SITE_URL||'http://localhost:'+(process.env.PORT||3000))+'/admin#reset='+token)
}
