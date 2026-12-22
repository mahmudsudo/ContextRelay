import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const publicDir=path.join(path.dirname(fileURLToPath(import.meta.url)),"..","public");
import { randomUUID } from "node:crypto";
import pg from "pg";
const { Pool } = pg;
const port = Number(process.env.PORT || 3000);
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.PGSSL === "disable" ? false : { rejectUnauthorized: false } }) : null;
const memories = new Map();
const authKey = process.env.CONTEXTRELAY_API_KEY || "";
const maxBody = 64 * 1024;
const json = (res, status, data) => { res.writeHead(status, { "content-type":"application/json", "cache-control":"no-store", "access-control-allow-origin": process.env.ALLOWED_ORIGIN || "*" }); res.end(JSON.stringify(data)); };
async function body(req) { let s=""; for await (const c of req) { s+=c; if (s.length>maxBody) throw Object.assign(new Error("Body too large"),{status:413}); } return s ? JSON.parse(s) : {}; }
async function init() { if(pool) await pool.query(`CREATE TABLE IF NOT EXISTS memories (id text PRIMARY KEY, workspace text NOT NULL, agent_id text NOT NULL, namespace text NOT NULL DEFAULT 'default', content text NOT NULL, tags text[] NOT NULL DEFAULT '{}', metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz)`); }
async function route(req,res) {
 if(req.method==="GET"&&["/","/index.html","/style.css","/app.js"].includes(url.pathname)){try{const file=path.join(publicDir,url.pathname==="/"? "index.html":url.pathname.slice(1));const data=await readFile(file);res.writeHead(200,{"content-type":file.endsWith(".css")?"text/css":file.endsWith(".js")?"text/javascript":"text/html"});return res.end(data)}catch{return json(res,404,{error:"asset not found"})}}
 if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-origin":process.env.ALLOWED_ORIGIN||"*","access-control-allow-methods":"GET,POST,DELETE,OPTIONS","access-control-allow-headers":"content-type,x-api-key"});return res.end();}
 if(authKey && req.headers["x-api-key"]!==authKey) return json(res,401,{error:"unauthorized"});
 const url=new URL(req.url,"http://localhost");
 if(req.method==="GET"&&url.pathname==="/health") return json(res,200,{ok:true,service:"contextrelay",storage:pool?"postgresql":"memory",time:new Date().toISOString()});
 if(req.method==="POST"&&url.pathname==="/v1/memories"){
  const b=await body(req); if(typeof b.content!=="string"||!b.content.trim()||b.content.length>12000) return json(res,400,{error:"content must be a non-empty string under 12000 characters"});
  const row={id:randomUUID(),workspace:String(b.workspace||"default").slice(0,100),agent_id:String(b.agent_id||"anonymous").slice(0,100),namespace:String(b.namespace||"default").slice(0,100),content:b.content,tags:Array.isArray(b.tags)?b.tags.slice(0,30).map(String):[],metadata:b.metadata&&typeof b.metadata==="object"&&!Array.isArray(b.metadata)?b.metadata:{},created_at:new Date().toISOString(),expires_at:Number.isFinite(Number(b.ttl_seconds))&&Number(b.ttl_seconds)>0?new Date(Date.now()+Math.min(Number(b.ttl_seconds),2592000)*1000).toISOString():null};
  if(pool) await pool.query("INSERT INTO memories(id,workspace,agent_id,namespace,content,tags,metadata,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[row.id,row.workspace,row.agent_id,row.namespace,row.content,row.tags,row.metadata,row.expires_at]); else memories.set(row.id,row);
  return json(res,201,{memory:row});
 }
 if(req.method==="GET"&&url.pathname==="/v1/memories"){
  const workspace=url.searchParams.get("workspace")||"default", namespace=url.searchParams.get("namespace"), q=(url.searchParams.get("q")||"").toLowerCase(), limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||20)));
  let rows;
  if(pool){const r=await pool.query("SELECT * FROM memories WHERE workspace=$1 AND (expires_at IS NULL OR expires_at>now()) AND ($2::text IS NULL OR namespace=$2) AND ($3='' OR content ILIKE '%'||$3||'%') ORDER BY created_at DESC LIMIT $4",[workspace,namespace,q,limit]); rows=r.rows;}
  else rows=[...memories.values()].filter(x=>x.workspace===workspace&&(!x.expires_at||Date.parse(x.expires_at)>Date.now())&&(!namespace||x.namespace===namespace)&&(!q||x.content.toLowerCase().includes(q))).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,limit);
  return json(res,200,{memories:rows,count:rows.length,storage:pool?"postgresql":"memory"});
 }
 const match=url.pathname.match(/^\/v1\/memories\/([\w-]+)$/);
 if(match&&req.method==="DELETE"){const id=match[1]; if(pool){const r=await pool.query("DELETE FROM memories WHERE id=$1 AND workspace=$2",[id,url.searchParams.get("workspace")||"default"]);return json(res,r.rowCount?200:404,{deleted:!!r.rowCount});} const row=memories.get(id); if(!row||row.workspace!==(url.searchParams.get("workspace")||"default"))return json(res,404,{error:"not found"}); memories.delete(id);return json(res,200,{deleted:true});}
 return json(res,404,{error:"not found"});
}
const server=http.createServer((req,res)=>route(req,res).catch(e=>json(res,e.status||500,{error:e.status?e.message:"internal server error"})));
init().then(()=>server.listen(port,"0.0.0.0",()=>console.log("ContextRelay listening on",port))).catch(e=>{console.error(e);process.exit(1);});
