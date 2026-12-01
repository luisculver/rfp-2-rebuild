// Owner-only featured management, using the same Supabase auth and write flag as Publisher's Desk.
const slugs=['home','new-classics','original-fiction','the-unsolved-files','history-and-culture','veteran-resources','business-and-finance'];
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fail=(error,status=400)=>json({success:false,error},status);
const uuid=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s||'');
export async function onRequest({request,env}){
 const root=String(env.SUPABASE_URL||'').replace(/\/rest\/v1\/?$/,'').replace(/\/$/,'');
 const anon=String(env.SUPABASE_ANON_KEY||env.SUPABASE_PUBLISHABLE_KEY||'');
 const secret=String(env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY||'');
 const ownerId=String(env.RFP_OWNER_USER_ID||'');
 if(!root||!anon||!secret||!ownerId)return fail('Owner feature management not configured',503);
 const bearer=(request.headers.get('Authorization')||'').match(/^Bearer\s+(\S+)$/i)?.[1];
 if(!bearer)return fail('Sign in to continue',401);
 const au=await fetch(root+'/auth/v1/user',{headers:{apikey:anon,Authorization:'Bearer '+bearer},redirect:'manual'});
 if(!au.ok)return fail('Session expired',401);
 const user=await au.json().catch(()=>({}));if(user.id!==ownerId)return fail('Owner access required',403);
 const h={apikey:secret,...(secret.startsWith('eyJ')?{Authorization:'Bearer '+secret}:{}),'Content-Type':'application/json',Prefer:'return=representation,resolution=merge-duplicates'};
 async function db(path,method='GET',body){const r=await fetch(root+'/rest/v1/'+path,{method,headers:h,body:body?JSON.stringify(body):undefined,redirect:'manual'});const v=await r.json().catch(()=>null);if(!r.ok)throw Error('Supabase HTTP '+r.status+' ('+String(v?.code||'unknown')+')');return v;}
 const seg=new URL(request.url).pathname.split('/').filter(Boolean).slice(2),action=seg[0]||'list';
 try{
  if(request.method==='GET'&&action==='list'){
   const [features,collections]=await Promise.all([db('rfp_featured_books?select=id,placement,book_id,display_order&order=display_order.asc'),db('rfp_featured_collections?select=collection_slug,display_order&order=display_order.asc')]);
   return json({success:true,writeEnabled:env.RFP_ADMIN_WRITES_ENABLED==='true',features,collections});
  }
  if(env.RFP_ADMIN_WRITES_ENABLED!=='true')return fail('Owner writes disabled',403);
  if(request.method==='POST'&&action==='books'){
   const b=await request.json().catch(()=>({}));if(!slugs.includes(b.placement)||!uuid(b.book_id)||!Number.isInteger(b.display_order)||b.display_order<1||b.display_order>999)return fail('Invalid placement, book, or order');
   const existing=await db('books?select=id,is_published&id=eq.'+encodeURIComponent(b.book_id)+'&limit=1');if(!existing[0]?.is_published)return fail('Feature a published book only');
   const rows=await db('rfp_featured_books?on_conflict=placement,book_id','POST',{placement:b.placement,book_id:b.book_id,display_order:b.display_order});
   return json({success:true,feature:rows[0]});
  }
  if(request.method==='PATCH'&&action==='books'&&uuid(seg[1])){
   const b=await request.json().catch(()=>({}));if(!Number.isInteger(b.display_order)||b.display_order<1||b.display_order>999)return fail('Invalid display order');
   const rows=await db('rfp_featured_books?id=eq.'+seg[1],'PATCH',{display_order:b.display_order});return rows.length?json({success:true}):fail('Feature not found',404);
  }
  if(request.method==='DELETE'&&action==='books'&&uuid(seg[1])){
   await db('rfp_featured_books?id=eq.'+seg[1],'DELETE');return json({success:true});
  }
  if(request.method==='PUT'&&action==='collections'){
   const b=await request.json().catch(()=>null);if(!Array.isArray(b)||b.length!==6||new Set(b.map(x=>x.collection_slug)).size!==6||new Set(b.map(x=>x.display_order)).size!==6||b.some(x=>!slugs.slice(1).includes(x.collection_slug)||!Number.isInteger(x.display_order)||x.display_order<1||x.display_order>6))return fail('Provide all six collections with unique positions 1–6');
   // Upsert six rows as one REST request.
   await db('rfp_featured_collections?on_conflict=collection_slug','POST',b);return json({success:true});
  }
  return fail('Unknown featured management action',404);
 }catch(e){console.error('Featured manager',e.message);return fail(e.message,500)}
}
