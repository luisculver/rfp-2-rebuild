// Public, code-gated toolkit lookup. Reuses the original site's Supabase RPC and storage bucket.
// Only the Supabase anon key is sent to the RPC. Never publish the service role key.
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequestPost({request,env}){
  let input;
  try {input=await request.json()}catch{return reply({success:false,error:'Enter an access code.'},400)}
  const code=String(input?.code||'').toUpperCase().replace(/\s+/g,'');
  if(!/^[A-Z0-9_-]{4,80}$/.test(code))return reply({success:false,error:'Check the access code printed in your book.'},400);
  const root=String(env.SUPABASE_URL||'').replace(/\/+$/,'').replace(/\/rest\/v1$/,'');
  const key=String(env.SUPABASE_ANON_KEY||'').trim();
  if(!/^https:\/\//.test(root)||!key)return reply({success:false,error:'Toolkit service is not configured.'},503);
  let resp;
  try {resp=await fetch(root+'/rest/v1/rpc/unlock_toolkit',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','apikey':key,'Authorization':'Bearer '+key},body:JSON.stringify({p_code:code}),redirect:'manual'});}catch{return reply({success:false,error:'Toolkit service is temporarily unavailable.'},503)}
  if(!resp.ok)return reply({success:false,error:'Toolkit lookup is currently unavailable.',status:resp.status},502);
  let data;try{data=await resp.json()}catch{return reply({success:false,error:'Invalid toolkit service response.'},502)}
  const row=Array.isArray(data)?data[0]:data;
  if(!row)return reply({success:false,error:'Access code not recognized. Check the code printed in your book.'},404);
  const path=String(row.file_path||'').replace(/^\/+/, '');
  // Keep the path constrained to the existing public toolkits bucket.
  if(!path||path.split('/').some(x=>!x||x==='.'||x==='..')||/[?#\\]/.test(path))return reply({success:false,error:'This toolkit file needs administrator review.'},502);
  const url=root+'/storage/v1/object/public/toolkits/'+path.split('/').map(encodeURIComponent).join('/');
  return reply({success:true,toolkit:{name:String(row.toolkit_name||'Companion toolkit'),title:String(row.book_title||''),version:String(row.version||''),description:String(row.description||''),filename:String(row.original_filename||'toolkit.zip'),url}});
}
