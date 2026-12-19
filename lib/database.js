import {AsyncLocalStorage} from 'node:async_hooks'
import {mkdirSync,chmodSync} from 'node:fs'
import {resolve} from 'node:path'

export const dir=resolve(process.env.DATA_DIR||'storage')
export const remoteDatabase=!!process.env.TURSO_DATABASE_URL
export const readOnlyDeployment=!!process.env.VERCEL&&!remoteDatabase
const context=new AsyncLocalStorage()
let backend,backendPromise,queue=Promise.resolve()
async function exclusive(fn){
 const previous=queue
 let release
 queue=new Promise(r=>release=r)
 await previous
 try{return await fn()}finally{release()}
}
async function connect(){
 if(backend)return backend
 if(!backendPromise)backendPromise=(async()=>{
 if(remoteDatabase){
 const {createClient}=await import('@libsql/client/web')
 const client=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'number'})
 return {kind:'remote',client}
 }
 const {DatabaseSync}=await import('node:sqlite')
 if(!readOnlyDeployment){mkdirSync(dir+'/media',{recursive:true});chmodSync(dir,0o700)}
 const client=new DatabaseSync(readOnlyDeployment?':memory:':dir+'/cms.sqlite')
 if(!readOnlyDeployment)chmodSync(dir+'/cms.sqlite',0o600)
 client.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
 return {kind:'local',client}
 })().catch(e=>{backendPromise=null;throw e})
 backend=await backendPromise
 return backend
}
async function execute(sql,args=[]){
 const tx=context.getStore()
 if(tx)return tx.execute({sql,args})
 const b=await connect()
 if(b.kind==='remote')return b.client.execute({sql,args})
 return exclusive(()=>localExecute(b.client,sql,args))
}
function localExecute(client,sql,args){
 const statement=client.prepare(sql)
 if(statement.columns().length)return {rows:statement.all(...args),rowsAffected:0}
 const r=statement.run(...args)
 return {rows:[],rowsAffected:r.changes,lastInsertRowid:r.lastInsertRowid}
}
export const db={
 prepare(sql){return {
 async get(...args){return (await execute(sql,args)).rows[0]},
 async all(...args){return (await execute(sql,args)).rows},
 async run(...args){return execute(sql,args)}
 }},
 async exec(sql){
 const statements=sql.split(';').map(s=>s.trim()).filter(Boolean)
 for(const statement of statements)await execute(statement)
 }
}
export async function transaction(fn){
 if(context.getStore())return fn()
 const b=await connect()
 if(b.kind==='remote'){
 const tx=await b.client.transaction('write')
 try{const result=await context.run(tx,fn);await tx.commit();return result}catch(e){try{await tx.rollback()}catch{}throw e}finally{tx.close()}
 }
 return exclusive(async()=>{
 b.client.exec('BEGIN IMMEDIATE')
 try{const result=await context.run({execute:({sql,args})=>localExecute(b.client,sql,args)},fn);b.client.exec('COMMIT');return result}catch(e){b.client.exec('ROLLBACK');throw e}
 })
}
