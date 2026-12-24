import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { mekoEnabled, addMekoMemory, searchMekoMemory, deleteMekoMemory } from "./mekoClient.js";
const { Pool } = pg;
const port=Number(process.env.PORT||3000);
const pool=process.env.DATABASE_URL?new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSL==="disable"?false:{rejectUnauthorized:false}}):null;
const publicDir=path.join(path.dirname(fileURLToPath(import.meta.url)),"..","public"),memories=new Map(),authKey=process.env.CONTEXTRELAY_API_KEY||"",maxBody=64*1024;
const json=(res,status,data)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store","access-control-allow-origin":process.env.ALLOWED_ORIGIN||"*"});res.end(JSON.stringify(data));};
async function body(req){let raw="";for await(const chunk of req){raw+=chunk;if(raw.length>maxBody)throw Object.assign(new Error("Body too large"),{status:413});}return raw?JSON.parse(raw):{};}
async function init(){if(pool){await pool.query(`CREATE TABLE IF NOT EXISTS memories (id text PRIMARY KEY, meko_memory_id text, workspace text NOT NULL, agent_id text NOT NULL, namespace text NOT NULL DEFAULT 'default', content text NOT NULL, tags text[] NOT NULL DEFAULT '{}', metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz)`);await pool.query("ALTER TABLE memories ADD COLUMN IF NOT EXISTS meko_memory_id text");}}
function extractMekoMemories(result){const bucket=result?.results?.memory??result?.memory??[];const hits=Array.isArray(bucket)?bucket:(bucket.hits||[]);return hits.map(hit=>({id:hit.id,meko_memory_id:hit.id,workspace:hit.metadata?.workspace||"default",agent_id:hit.agent_id||"meko",namespace:hit.metadata?.namespace||"default",content:hit.memory||hit.text||hit.data||hit.content||"",tags:hit.metadata?.tags||[],metadata:hit.metadata||{},created_at:hit.created_at||null,score:hit.score??hit.raw_similarity_score??null,source:"meko"}));}
async function route(req,res){
 const url=new URL(req.url,"http://localhost");
 if(req.method==="GET"&&["/","/index.html","/style.css","/app.js"].includes(url.pathname)){try{const file=path.join(publicDir,url.pathname==="/"? "index.html":url.pathname.slice(1)),data=await readFile(file);res.writeHead(200,{"content-type":file.endsWith(".css")?"text/css":file.endsWith(".js")?"text/javascript":"text/html"});return res.end(data)}catch{return json(res,404,{error:"asset not found"})}}
 if(req.method==="OPTIONS"){res.writeHead(204,{"access-control-allow-origin":process.env.ALLOWED_ORIGIN||"*","access-control-allow-methods":"GET,POST,DELETE,OPTIONS","access-control-allow-headers":"content-type,x-api-key"});return res.end();}
 if(req.method==="GET"&&url.pathname==="/health")return json(res,200,{ok:true,service:"contextrelay",storage:pool?"yugabytedb-or-postgresql":"memory",meko:mekoEnabled(),time:new Date().toISOString()});
 if(authKey&&req.headers["x-api-key"]!==authKey)return json(res,401,{error:"unauthorized"});
 if(req.method==="POST"&&url.pathname==="/v1/memories"){
  const b=await body(req);if(typeof b.content!=="string"||!b.content.trim()||b.content.length>12000)return json(res,400,{error:"content must be a non-empty string under 12000 characters"});
  const row={id:randomUUID(),meko_memory_id:null,workspace:String(b.workspace||"default").slice(0,100),agent_id:String(b.agent_id||"anonymous").slice(0,100),namespace:String(b.namespace||"default").slice(0,100),content:b.content,tags:Array.isArray(b.tags)?b.tags.slice(0,30).map(String):[],metadata:b.metadata&&typeof b.metadata==="object"&&!Array.isArray(b.metadata)?b.metadata:{},created_at:new Date().toISOString(),expires_at:Number.isFinite(Number(b.ttl_seconds))&&Number(b.ttl_seconds)>0?new Date(Date.now()+Math.min(Number(b.ttl_seconds),2592000)*1000).toISOString():null};
  if(mekoEnabled()){try{const saved=await addMekoMemory({content:row.content,agent_id:row.agent_id,workspace:row.workspace,namespace:row.namespace,tags:row.tags,metadata:row.metadata});row.meko_memory_id=saved.id;}catch(e){return json(res,502,{error:"Meko memory write failed",detail:e.message});}}
  if(pool)await pool.query("INSERT INTO memories(id,meko_memory_id,workspace,agent_id,namespace,content,tags,metadata,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[row.id,row.meko_memory_id,row.workspace,row.agent_id,row.namespace,row.content,row.tags,row.metadata,row.expires_at]);else memories.set(row.id,row);
  return json(res,201,{memory:row,context_engine:mekoEnabled()?"meko":"local"});
 }
 if(req.method==="GET"&&url.pathname==="/v1/memories"){
  const workspace=url.searchParams.get("workspace")||"default",namespace=url.searchParams.get("namespace"),q=(url.searchParams.get("q")||"").trim(),limit=Math.min(100,Math.max(1,Number(url.searchParams.get("limit")||20)));
  if(q&&mekoEnabled()){try{const result=await searchMekoMemory({query:q,workspace,namespace,agent_id:"contextrelay",limit});const rows=extractMekoMemories(result);return json(res,200,{memories:rows,count:rows.length,source:"meko",meko:result,storage:pool?"yugabytedb-or-postgresql":"memory"});}catch(e){return json(res,502,{error:"Meko search failed",detail:e.message});}}
  let rows;if(pool){const r=await pool.query("SELECT * FROM memories WHERE workspace=$1 AND (expires_at IS NULL OR expires_at>now()) AND ($2::text IS NULL OR namespace=$2) AND ($3='' OR content ILIKE '%'||$3||'%') ORDER BY created_at DESC LIMIT $4",[workspace,namespace,q.toLowerCase(),limit]);rows=r.rows;}else rows=[...memories.values()].filter(x=>x.workspace===workspace&&(!x.expires_at||Date.parse(x.expires_at)>Date.now())&&(!namespace||x.namespace===namespace)&&(!q||x.content.toLowerCase().includes(q.toLowerCase()))).sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,limit);
  return json(res,200,{memories:rows,count:rows.length,source:"yugabyte-mirror",storage:pool?"yugabytedb-or-postgresql":"memory"});
 }
 const match=url.pathname.match(/^\/v1\/memories\/([\w-]+)$/);
 if(match&&req.method==="DELETE"){const id=match[1];let row;if(pool){const r=await pool.query("SELECT * FROM memories WHERE id=$1 AND workspace=$2",[id,url.searchParams.get("workspace")||"default"]);row=r.rows[0];if(!row)return json(res,404,{error:"not found"});}else{row=memories.get(id);if(!row||row.workspace!==(url.searchParams.get("workspace")||"default"))return json(res,404,{error:"not found"});}if(row.meko_memory_id&&mekoEnabled()){try{await deleteMekoMemory(row.meko_memory_id,row.agent_id);}catch(e){return json(res,502,{error:"Meko memory delete failed",detail:e.message});}}if(pool)await pool.query("DELETE FROM memories WHERE id=$1",[id]);else memories.delete(id);return json(res,200,{deleted:true});}
 return json(res,404,{error:"not found"});
}
const server=http.createServer((req,res)=>route(req,res).catch(e=>json(res,e.status||500,{error:e.status?e.message:"internal server error"})));
init().then(()=>server.listen(port,"0.0.0.0",()=>console.log("ContextRelay listening on",port))).catch(e=>{console.error(e);process.exit(1);});
