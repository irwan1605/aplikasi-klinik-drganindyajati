import fs from 'node:fs'
import mysql from 'mysql2/promise'
import {ensureLocal} from '../lib/local-mysql.mjs'
await ensureLocal()
const c=await mysql.createConnection({host:'127.0.0.1',port:3307,database:'klinik',user:'root',password:JSON.parse(fs.readFileSync('.local/mysql-admin.json')).root,ssl:{ca:fs.readFileSync('.local/mysql/ca.pem'),rejectUnauthorized:true,verifyIdentity:false}})
try{
for(const sql of fs.readFileSync('db/inventory.sql','utf8').split(';'))if(sql.trim())await c.query(sql)
for(const table of ['medicines','medicine_batches','stock_moves'])console.log(table,(await c.query('SELECT COUNT(*) total FROM '+table))[0][0].total)
}finally{await c.end()}
