const base=(process.env.MEKO_BASE_URL||"").replace(/\/$/,"");
const token=process.env.MEKO_API_TOKEN||"";
const datapack=process.env.MEKO_DATAPACK_ID||"";
export const mekoEnabled=()=>Boolean(base&&token&&datapack);
async function call(path,{method="POST",body}={}){if(!mekoEnabled())throw new Error("Meko is not configured");const response=await fetch(base+"/api/v1"+path,{method,headers:{authorization:"Bearer "+token,"content-type":"application/json",accept:"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});let payload={};try{payload=await response.json()}catch{}if(!response.ok)throw new Error("Meko API HTTP "+response.status+": "+(payload.error?.detail||payload.error||"request failed"));return payload.data??payload;}
export async function addMekoMemory({content,agent_id,workspace,namespace,tags,metadata}){const result=await call("/datapacks/"+encodeURIComponent(datapack)+"/memories",{body:{text:content,agent_id,metadata:{...metadata,workspace,namespace,tags,source:"contextrelay"}}});const rows=result.results||[];return{id:rows[0]?.id||null,result};}
export async function searchMekoMemory({query,workspace,namespace,agent_id,limit=20}){const filters={workspace};if(namespace)filters.namespace=namespace;return call("/datapacks/"+encodeURIComponent(datapack)+"/search",{body:{query,limit,force_source:"memory",agent_id,filters}});}
export async function deleteMekoMemory(id){return call("/memories/"+encodeURIComponent(id)+"?datapack_id="+encodeURIComponent(datapack),{method:"DELETE"});}
