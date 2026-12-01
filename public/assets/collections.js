const api='/api/catalog';
const imageFallback='/assets/book-placeholder.svg';
function purchaseUrl(book){const v=String(book.amazon_url||'').trim();try{const u=new URL(v);return u.protocol==='https:'?u.href:null}catch{return null}}
function amazonSearch(book){return 'https://www.amazon.com/s?k='+encodeURIComponent([book.title,book.creator_credit||'', 'book'].filter(Boolean).join(' '))}
function retailerAction(book){const link=purchaseUrl(book);const a=el('a','button purchase',link?'Buy on Amazon':'Find on Amazon');a.href=link||amazonSearch(book);a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',(link?'Buy ':'Search Amazon for ')+book.title);if(!link)a.title='Search Amazon listings; a direct retailer link has not yet been entered';return a} 
function coverSource(url){
 const src=String(url||'').trim();
 if(!src)return imageFallback;
 // The first RFP titles store root-relative images on the original site.
 // Those assets are not part of the new independent deployment.
 if(src.startsWith('/assets/'))return `https://redfolderpress.com${src}`;
 if(src.startsWith('https://')||src.startsWith('http://'))return src;
 return imageFallback;
}

const words=(b)=>`${b.title||''} ${b.slug||''} ${b.category||''} ${b.subtitle||''}`.toLowerCase();
function belongs(b,id){
 const w=words(b),cat=(b.category||'').toLowerCase(),slug=(b.slug||'').toLowerCase(),t=(b.title||'').toLowerCase();
 const mos=slug.startsWith('mos-unpacked')||t.startsWith('mos unpacked');
 const classics=cat.includes('classic')||cat.includes('gothic')||slug.includes('annotated')||t.includes('(annotated)');
 const business=/business|money|finance|landscap|window.cleaning|entrepreneur|start.?up/.test(w);
 const history=/history|culture|saint.nick|three.kings|tradition|christmas/.test(w) && !classics;
 const unsolved=/unsolved.files|perfect.crime|vanished.without.a.trace/.test(w);
 const veteran=/veteran|military|army|transition|leadership|claim|soldier|civilian/.test(w);
 switch(id){
 case 'all':return true;
 case 'mos-unpacked':return mos;
 case 'new-classics':return classics;
 case 'the-unsolved-files':return unsolved;
 case 'business-and-finance':return business&&!mos;
 case 'history-and-culture':return history;
 case 'veteran-resources':return veteran&&!mos&&!classics;
 case 'original-fiction':return /fiction|comedy|humor|romance|thriller|horror|mystery/.test(cat)||(!mos&&!classics&&!business&&!history&&!unsolved&& /the.man.we.buried|say.that.again|even.death|civilian.terrain/.test(slug));
 default:return false;
 }
}
function el(tag,cls,text){let x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x}
function message(node,text){if(node)node.textContent=text}

// Explicit companion resource register. Add only after the actual file is deployed.
let managedToolkitSlugs=new Set();
async function loadManagedToolkitSlugs(){try{const r=await fetch('/api/toolkits/available');if(!r.ok)return;const d=await r.json();if(d.success)managedToolkitSlugs=new Set(d.slugs.map(x=>String(x).toLowerCase()));}catch{}}
const toolkitRegistry={
  'your-record-your-claim': {url:'/toolkits/your-record-your-claim/', label:'Companion Toolkit v1.1'},
  'your-record-your-claim-field-kit': {url:'/toolkits/your-record-your-claim/', label:'Companion Toolkit v1.1'}
};
function toolkitFor(book){
 const slug=String(book.slug||'').toLowerCase();
 const title=String(book.title||'').toLowerCase();
 return (managedToolkitSlugs.has(slug)?{url:'/toolkits/',label:'Companion toolkit access'}:null) || toolkitRegistry[slug] || ((title.includes('your record')&&title.includes('your claim'))?toolkitRegistry['your-record-your-claim']:(/now\s+what\??/i.test(title)?{url:'/toolkits/',label:'Original NOW WHAT? toolkit access'}:null));
}
function toolkitAction(book){
 const t=toolkitFor(book);if(!t)return null;
 const link=el('a','button secondary toolkit-link','Download companion toolkit');
 link.href=t.url; link.setAttribute('aria-label',`Get the companion toolkit for ${book.title}`);
 return link;
}

function bookCard(book){
 const card=el('article','book'),cover=el('a','cover-link'),body=el('div','book-body');
 cover.href=`/book/?slug=${encodeURIComponent(book.slug)}`;
 const image=document.createElement('img'); image.loading='lazy';image.alt=`${book.title} cover`;image.src=coverSource(book.cover_url);image.onerror=()=>{image.onerror=null;image.src=imageFallback};cover.append(image);
 const category=el('span','category',book.category||'Red Folder Press');const title=el('h3','',book.title);
 const subtitle=el('p','',book.subtitle||'');const read=el('a','read','Explore title →');read.href=cover.href;
 body.append(category,title);if(book.subtitle)body.append(subtitle);body.append(read);
 body.append(retailerAction(book));const toolkit=toolkitAction(book);if(toolkit)body.append(toolkit)
 card.append(cover,body);return card;
}
async function loadBooks(){await loadManagedToolkitSlugs();const response=await fetch(api,{headers:{Accept:'application/json'}});const data=await response.json().catch(()=>null);if(!response.ok||!data?.success||!Array.isArray(data.data))throw new Error(data?.error||`Catalog unavailable (${response.status})`);return data.data}
function renderList(container,books){container.replaceChildren(...books.map(bookCard))}

async function loadCollection(){
 const group=document.body.dataset.collection;
 const grid=document.querySelector('#collection-books');
 const status=document.querySelector('#collection-status');
 const featured=document.querySelector('#featured-title');
 const btn=document.querySelector('#retry-collection');
 const render=async()=>{
  btn.hidden=true;message(status,'Opening the collection…');
  try{
   const all=await loadBooks();
   const matched=all.filter(b=>group==='veteran-resources'?(belongs(b,'veteran-resources')||belongs(b,'mos-unpacked')):belongs(b,group));
   matched.sort((a,b)=>(a.sort_order||100)-(b.sort_order||100)||a.title.localeCompare(b.title));
   renderList(grid,matched);
   message(status,matched.length?`${matched.length} ${matched.length===1?'title':'titles'} in this collection`:'This collection is being prepared. Explore all books in the meantime.');
   if(featured){featured.textContent=matched.length?matched[0].title:'New worlds are being written';}
  }catch(err){grid.replaceChildren();message(status,`This collection could not load: ${err.message}`);btn.hidden=false;}
 };
 btn.addEventListener('click',render);await render();
}
loadCollection();
