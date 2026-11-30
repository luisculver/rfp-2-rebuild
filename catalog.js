// Cloudflare Pages Function: same-origin, public-only catalog bridge.
// No secrets, user-controlled upstream URL, or admin functionality.
const UPSTREAM = 'https://redfolderpress.com/api/v1/catalog/books';
const FIELDS = ['id','slug','title','subtitle','category','description','cover_url','publication_status','sort_order','author_id','publication_date'];
export async function onRequestGet() {
  try {
    const response = await fetch(UPSTREAM, {headers:{Accept:'application/json'}, cf:{cacheTtl:45,cacheEverything:true}});
    if (!response.ok) return json({success:false,error:'Catalog source unavailable',code:'UPSTREAM_HTTP'},502);
    const payload = await response.json();
    if (payload?.success !== true || !Array.isArray(payload.data)) return json({success:false,error:'Unexpected catalog response',code:'UPSTREAM_FORMAT'},502);
    const data = payload.data.filter(b=>b && b.publication_status==='published' && typeof b.slug==='string' && typeof b.title==='string').map(book=>Object.fromEntries(FIELDS.filter(k=>book[k]!==undefined).map(k=>[k,book[k]])));
    return json({success:true,data,count:data.length},200);
  } catch (error) {
    console.error('Catalog bridge failed', error?.message||'unknown');
    return json({success:false,error:'Catalog connection unavailable',code:'UPSTREAM_CONNECTION'},502);
  }
}
function json(value,status){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=30','X-Content-Type-Options':'nosniff'}})}
