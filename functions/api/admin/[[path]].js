// Owner-only API for RFP 2.0. Preview is read-only unless RFP_ADMIN_WRITES_ENABLED=true.
// All database operations are server-side. Never send the server key to the browser.
const ALLOWED_FIELDS=['title','subtitle','slug','category','description','cover_url','is_published','sort_order','creator_credit','additional_credit','language','amazon_url'];
const PUB_FIELDS='id,title,subtitle,slug,category,description,cover_url,is_published,sort_order,creator_credit,additional_credit,language,amazon_url';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(message,status=400,code='ERROR')=>json({success:false,error:message,code},status);
function config(env){const url=(env.SUPABASE_URL||'').replace(/\/$/,'');const anon=env.SUPABASE_ANON_KEY||env.SUPABASE_PUBLISHABLE_KEY||'';const server=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY||'';return {url,anon,server,owner:env.RFP_OWNER_USER_ID||'',writes:env.RFP_ADMIN_WRITES_ENABLED==='true'};}
function serverKeyKind(key){
 if(key.startsWith('sb_secret_'))return 'secret';
 if(key.startsWith('sb_publishable_'))return 'publishable';
 if(key.startsWith('eyJ')){try{const payload=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));return payload.role||'jwt-unknown';}catch{return 'jwt-unreadable';}}
 return 'unknown';
}
function keyHeaders(key){return {'apikey':key,...(key.startsWith('eyJ')?{'Authorization':`Bearer ${key}`}:{})};}
async function ownerSession(request,c){
 const token=(request.headers.get('Authorization')||'').match(/^Bearer\s+([^\s]+)$/i)?.[1];
 if(!token)return {error:fail('Sign in to continue.',401,'SIGN_IN_REQUIRED')};
 if(!c.owner)return {error:fail('Owner identity is not configured for this environment.',503,'OWNER_NOT_CONFIGURED')};
 const r=await fetch(`${c.url}/auth/v1/user`,{headers:{...keyHeaders(c.anon),Authorization:`Bearer ${token}`},redirect:'manual'});
 if(!r.ok)return {error:fail('The session is no longer valid. Sign in again.',401,'SESSION_INVALID')};
 const user=await r.json();
 if(!user?.id||user.id!==c.owner)return {error:fail('This account does not have owner access.',403,'NOT_OWNER')};
 return {user};
}
async function rest(c,path,options={}){
 const headers={...keyHeaders(c.server),'Content-Type':'application/json',Prefer:options.prefer||'return=representation'};
 const res=await fetch(`${c.url}/rest/v1/${path}`,{method:options.method||'GET',headers,body:options.body?JSON.stringify(options.body):undefined,redirect:'manual'});
 if(!res.ok){
  let details={};try{details=await res.json()}catch{}
  const kind=serverKeyKind(c.server);
  const code=typeof details.code==='string'&&/^[A-Z0-9_]{2,30}$/i.test(details.code)?details.code:'DB_REQUEST_FAILED';
  let msg=`Supabase database HTTP ${res.status} (code ${code}).`;
  if(kind==='anon'||kind==='publishable')msg+=' The server credential is a public/anon key; set SUPABASE_SERVICE_ROLE_KEY to the secret service_role key in Cloudflare.';
  else if(res.status===401)msg+=' Check that the Cloudflare server-side key belongs to this Supabase project and is valid.';
  else if(res.status===403)msg+=' The credential lacks permission to read this table. Confirm the service-role credential and database permissions.';
  else if(res.status===404)msg+=' Confirm the books table or API endpoint exists.';
  else if(code==='23514'){
   const message=typeof details.message==='string'?details.message:'';
   const constraint=/books_(language|publication_status)_check/.exec(message);
   if(constraint?.[1]==='language')msg+=' The books_language_check constraint requires English or Spanish. Check the workbook Language column.';
   else if(constraint?.[1]==='publication_status')msg+=' The books_publication_status_check constraint rejected the internal published value. Check database triggers and constraints.';
   else msg+=' A books-table CHECK constraint rejected the import. Check the workbook Language column and the database rule.';
  }
  else if(res.status===400)msg+=' This may be a column or schema mismatch. See Cloudflare function logs for details.';
  console.error('RFP admin database request failed',{httpStatus:res.status,code,credentialKind:kind});
  throw Object.assign(new Error(msg),{status:res.status,code});
 }
 return res.status===204?[]:res.json();
}
function validText(s,max=10000){return typeof s==='string'&&s.length<=max}
function canonicalLanguage(value){const v=String(value).trim().toLowerCase();if(v==='english'||v==='en'||v==='en-us'||v==='en_us')return 'English';if(v==='spanish'||v==='es'||v==='es-es'||v==='es_es')return 'Spanish';throw new Error('Invalid language: choose English or Spanish (or EN / ES).');}
function sanitize(input,create=false){if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Invalid book data');const b={};for(const key of ALLOWED_FIELDS){if(!Object.hasOwn(input,key))continue;const val=input[key];if(key==='is_published'){if(typeof val!=='boolean')throw new Error('Invalid publication state');}
 else if(key==='sort_order'){if(!Number.isInteger(val)||Math.abs(val)>1000000)throw new Error('Invalid sort order');}
 else if(!validText(val,key==='description'?20000:2000))throw new Error(`Invalid ${key}`);
 else if(key==='cover_url'||key==='amazon_url'){if(val&&!/^https:\/\//.test(val)&&!/^\/assets\/[a-zA-Z0-9_.-]+$/.test(val))throw new Error(`Invalid ${key}`);}
 else if(key==='slug'&&!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val))throw new Error('Invalid slug');
 else if(key==='language'){b[key]=canonicalLanguage(val);continue;}b[key]=val;}
 if(create){if(!b.title?.trim()||!b.slug)throw new Error('A title and URL slug are required');b.is_published=false;}return b;}
export async function onRequest(context){const {request,env}=context;const c=config(env),url=new URL(request.url);const parts=url.pathname.split('/').filter(Boolean).slice(2);const action=parts[0]||'session';
 if(request.method==='GET'&&action==='config'){
  return json({success:true,configured:!!(c.url&&c.anon&&c.server&&c.owner),supabaseUrl:c.url,anonKey:c.anon,writeEnabled:c.writes});
 }
 if(!c.url||!c.anon||!c.server)return fail('Supabase environment is not configured.',503,'CONFIG_MISSING');
 try{
  const session=await ownerSession(request,c);if(session.error)return session.error;
  if(request.method==='GET'&&action==='session')return json({success:true,user:{id:session.user.id,email:session.user.email},writeEnabled:c.writes});
  if(request.method==='GET'&&action==='books'){
   const list=await rest(c,`books?select=${PUB_FIELDS}&order=sort_order.asc,title.asc&limit=500`);
   return json({success:true,data:list,writeEnabled:c.writes});
  }
  if(!c.writes)return fail('Preview is read-only. Enable writes only after confirming owner access and safe data handling.',403,'READ_ONLY');
  if(action==='bulk-import'&&request.method==='POST'){
   if(!c.writes)return fail('Bulk import is locked until owner writes are deliberately enabled.',403,'READ_ONLY');
   const payload=await request.json();
   if(!payload||!Array.isArray(payload.rows)||payload.rows.length<1||payload.rows.length>100)return fail('Send between 1 and 100 books per upload.',400,'INVALID_BATCH');
   const clean=[];const slugs=new Set();
   for(let i=0;i<payload.rows.length;i++){
    let record;try{record=sanitize(payload.rows[i],true)}catch(e){return fail(`Workbook row ${i+2}: ${e.message}`,400,'INVALID_IMPORT_ROW');}
    const slug=record.slug;
    if(slugs.has(slug))return fail(`Duplicate slug in workbook at row ${i+2}: ${slug}`,400,'DUPLICATE_BATCH_SLUG');
    // Bulk imports are sale-ready publications. Status is fixed server-side, not from the workbook.
    slugs.add(slug);clean.push({...record,is_published:true,publication_status:'published'});
   }
   const existing=await rest(c,'books?select=slug&limit=10000');
   const existingSet=new Set(existing.map(x=>x.slug));
   const conflicts=clean.filter(x=>existingSet.has(x.slug)).map(x=>x.slug);
   if(conflicts.length)return fail('Existing catalog slug(s): '+conflicts.slice(0,15).join(', ')+'. No books were imported.',409,'DUPLICATE_EXISTING_SLUG');
   // Single bulk PostgREST insertion; on failure the statement does not partially insert rows.
   const inserted=await rest(c,'books',{method:'POST',body:clean});
   return json({success:true,count:inserted.length,data:inserted},201);
  }
  if(action==='books'&&request.method==='POST'&&parts.length===1){const input=await request.json();const book=sanitize(input,true);const rows=await rest(c,'books',{method:'POST',body:book});return json({success:true,data:rows[0]},201);}
  if(action==='books'&&request.method==='PATCH'&&/^[0-9a-f-]{36}$/.test(parts[1]||'')){
   const input=await request.json();const book=sanitize(input);if(!Object.keys(book).length)return fail('No changes to save.');const rows=await rest(c,`books?id=eq.${encodeURIComponent(parts[1])}`,{method:'PATCH',body:book});if(!rows.length)return fail('Book not found.',404);return json({success:true,data:rows[0]});
  }
  if(action==='cover'&&request.method==='POST'&&/^[0-9a-f-]{36}$/.test(parts[1]||'')){
   const mime=request.headers.get('Content-Type')||'';const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};if(!extensions[mime])return fail('Use a JPG, PNG, or WebP image.');const bytes=await request.arrayBuffer();if(bytes.byteLength<100||bytes.byteLength>5*1024*1024)return fail('Cover must be between 100 bytes and 5 MB.');
   // Unique filename: no overwrite, and existing cover remains intact if the upload fails.
   const name=`books/${parts[1]}/cover-${crypto.randomUUID()}.${extensions[mime]}`;
   const r=await fetch(`${c.url}/storage/v1/object/book-covers/${name}`,{method:'POST',headers:{...keyHeaders(c.server),'Content-Type':mime,'x-upsert':'false'},body:bytes,redirect:'manual'});
   if(!r.ok)return fail(`Cover upload failed (${r.status}). Confirm book-covers bucket exists and server key has upload access.`,502,'COVER_UPLOAD_FAILED');
   const cover_url=`${c.url}/storage/v1/object/public/book-covers/${name}`;
   const rows=await rest(c,`books?id=eq.${encodeURIComponent(parts[1])}`,{method:'PATCH',body:{cover_url}});
   if(!rows.length)return fail('Cover uploaded, but the book record was not found.',404);
   return json({success:true,cover_url,data:rows[0]});
  }
  return fail('Unknown admin endpoint.',404,'NOT_FOUND');
 }catch(err){console.error('Admin API error',String(err?.code||err?.message||'unknown'));return fail(err.message||'Admin operation failed.',err.status>=400&&err.status<500?err.status:500,err.code||'ADMIN_ERROR')}
}
