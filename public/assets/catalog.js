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

const collections=[
 {id:'all',label:'All books'},
 {id:'new-classics',label:'New Classics'},
 {id:'original-fiction',label:'Original Fiction'},
 {id:'the-unsolved-files',label:'The Unsolved Files'},
 {id:'history-and-culture',label:'History & Culture'},
 {id:'veteran-resources',label:'Veteran Resources'},
 {id:'business-and-finance',label:'Business & Finance'},
 {id:'mos-unpacked',label:'MOS Unpacked'}
];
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
async function initListing(){
 const grid=document.querySelector('#books-grid'),status=document.querySelector('#status'),search=document.querySelector('#search'),filter=document.querySelector('#filter'),retry=document.querySelector('#retry');
 const params=new URLSearchParams(location.search);const initial=params.get('collection')||'all';
 collections.forEach(c=>{const option=el('option','',c.label);option.value=c.id;filter.append(option)});filter.value=collections.some(c=>c.id===initial)?initial:'all';
 let records=[];
 function render(){const q=search.value.trim().toLowerCase(),id=filter.value;const items=records.filter(b=>belongs(b,id)&&(!q||words(b).includes(q)||String(b.description||'').toLowerCase().includes(q)));renderList(grid,items);message(status,`${items.length} ${items.length===1?'title':'titles'} shown${q?' for your search':''}`);if(!items.length)message(status,`No matching titles in ${collections.find(c=>c.id===id)?.label||'this collection'} yet.`);}
 search.addEventListener('input',render);filter.addEventListener('change',()=>{const url=new URL(location.href);if(filter.value==='all')url.searchParams.delete('collection');else url.searchParams.set('collection',filter.value);history.replaceState(null,'',url);render()});
 async function refresh(){message(status,'Loading the Red Folder Press library…');retry.hidden=true;try{records=await loadBooks();records.sort((a,b)=>(a.sort_order||100)-(b.sort_order||100)||a.title.localeCompare(b.title));render()}catch(err){grid.replaceChildren();message(status,`The catalog could not load: ${err.message}`);retry.hidden=false;}}
 retry.addEventListener('click',refresh);await refresh();
}
async function initDetail(){const target=document.querySelector('#detail'),status=document.querySelector('#status');const slug=new URLSearchParams(location.search).get('slug');if(!slug){message(status,'No book selected.');return}try{const data=await loadBooks();const book=data.find(x=>x.slug===slug);if(!book){message(status,'This book is not currently in the public catalog.');return}document.title=`${book.title} | Red Folder Press`;target.replaceChildren();const cover=el('img');cover.src=coverSource(book.cover_url);cover.alt=`${book.title} cover`;cover.onerror=()=>{cover.onerror=null;cover.src=imageFallback};const copy=el('div');copy.append(el('p','eyebrow',book.category||'Red Folder Press'),el('h1','',book.title));if(book.subtitle)copy.append(el('h2','',book.subtitle));if(book.description)copy.append(el('p','',book.description));copy.append(retailerAction(book));const toolkit=toolkitAction(book);if(toolkit)copy.append(toolkit)
 const browse=el('a','button secondary','Browse all books');browse.href='/books/';copy.append(browse);target.append(cover,copy);message(status,'')}catch(e){message(status,`Unable to load this book: ${e.message}`)}}
if(document.body.dataset.page==='listing')initListing();if(document.body.dataset.page==='detail')initDetail();
