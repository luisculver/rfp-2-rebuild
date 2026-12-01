// Public read-only featured metadata; does not expose private toolkit or draft records.
const all=['new-classics','original-fiction','the-unsolved-files','history-and-culture','veteran-resources','business-and-finance'];
export async function onRequestGet({env}){
 const root=String(env.SUPABASE_URL||'').replace(/\/rest\/v1\/?$/,'').replace(/\/$/,'');
 const key=String(env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY||'');
 if(!root||!key)return Response.json({success:false,error:'Featured service not configured'},{status:503});
 const headers={'apikey':key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})};
 try{
  const [fr,cr]=await Promise.all([
   fetch(root+'/rest/v1/rfp_featured_books?select=placement,book_id,display_order,books!inner(id,title,slug,subtitle,category,creator_credit,cover_url,amazon_url,is_published)&books.is_published=eq.true&order=display_order.asc&limit=100',{headers,redirect:'manual'}),
   fetch(root+'/rest/v1/rfp_featured_collections?select=collection_slug,display_order&order=display_order.asc',{headers,redirect:'manual'})
  ]);
  if(!fr.ok||!cr.ok)throw Error('Featured configuration is unavailable');
  const features=await fr.json(),order=await cr.json();
  return Response.json({success:true,books:features.map(r=>({placement:r.placement,order:r.display_order,book:r.books})),collections:order.filter(r=>all.includes(r.collection_slug))},{headers:{'Cache-Control':'public, max-age=60'}});
 }catch(e){console.error('Public featured API',e.message);return Response.json({success:false,error:'Featured content unavailable'},{status:503});}
}
