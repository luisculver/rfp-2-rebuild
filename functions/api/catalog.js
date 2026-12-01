// Public, allowlisted Supabase catalog projection. Never return server credentials.
// Reads the same books table used by the verified Owner Studio.
const COLUMNS='id,slug,title,subtitle,category,description,cover_url,publication_status,is_published,sort_order,amazon_url,publication_date';
function response(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=30','X-Content-Type-Options':'nosniff'}})}
function headers(key){return {'apikey':key,...(key.startsWith('eyJ')?{'Authorization':`Bearer ${key}`}:{})};}
export async function onRequestGet({env}) {
 const url=(env.SUPABASE_URL||'').replace(/\/$/,'');
 const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY||'';
 if(!url||!key)return response({success:false,error:'Catalog configuration unavailable'},503);
 try{
  const endpoint=`${url}/rest/v1/books?select=${encodeURIComponent(COLUMNS)}&publication_status=eq.published&is_published=eq.true&order=sort_order.asc,title.asc&limit=1000`;
  const res=await fetch(endpoint,{headers:headers(key),redirect:'manual'});
  if(!res.ok){console.error('Public catalog Supabase response',res.status);return response({success:false,error:'Catalog temporarily unavailable'},502)}
  const books=await res.json();
  if(!Array.isArray(books))return response({success:false,error:'Unexpected catalog response'},502);
  return response({success:true,data:books,count:books.length});
 }catch(err){console.error('Public catalog fetch failed',err?.message);return response({success:false,error:'Catalog connection unavailable'},502)}
}
