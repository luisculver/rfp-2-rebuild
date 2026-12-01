/* Toolkit Manager v19: owner dashboard add-on. Depends on the existing inline Owner Studio session. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const panel=$('toolkit-management'),feedback=$('toolkit-feedback'),list=$('toolkit-existing'),form=$('toolkit-create');
 if(!panel||!form)return;
 const report=(text,bad=false)=>{feedback.textContent=text;feedback.classList.toggle('error',bad)};
 const esc=s=>String(s??'');
 async function api(path,method='GET',body=null,headers={}){
  const access=(await supabase.auth.getSession()).data.session?.access_token;
  if(!access)throw Error('Owner sign-in required.');
  const r=await fetch('/api/toolkit-manager/'+path,{method,headers:{Authorization:'Bearer '+access,...headers,...((body&&!(body instanceof ArrayBuffer))?{'Content-Type':'application/json'}:{})},body:body instanceof ArrayBuffer?body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const d=await r.json().catch(()=>null);if(!r.ok||!d?.success)throw Error(d?.error||`Toolkit API HTTP ${r.status}`);return d;
 }
 let lastId='';
 function booksOptions(){const dropdown=$('toolkit-book'),previous=dropdown.value;dropdown.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='Select a book';dropdown.append(blank);
  const sorted=[...books].sort((a,b)=>a.title.localeCompare(b.title));for(const b of sorted){const opt=document.createElement('option');opt.value=b.id;opt.textContent=b.title+(b.is_published?'':' (draft)');dropdown.append(opt);}dropdown.value=previous;
 }
 async function refresh(){if(typeof supabase==='undefined'||!(await supabase.auth.getSession()).data.session)return;
  panel.hidden=false;booksOptions();report('Loading toolkit registry…');
  try{const r=await api('list');render(r.toolkits);report(r.toolkits.length?`${r.toolkits.length} owner-managed toolkit(s). Legacy toolkits remain active in the original system.`:'No new managed toolkits yet. The three existing downloads remain available.');
   for(const el of form.querySelectorAll('input,select,textarea,button'))el.disabled=!r.writeEnabled;
  }catch(e){report('Toolkit manager: '+e.message,true)}
 }
 const btn=(name,handler,disabled=false)=>{const b=document.createElement('button');b.className='button secondary';b.type='button';b.textContent=name;b.disabled=disabled;b.addEventListener('click',handler);return b};
 function render(rows){list.replaceChildren();for(const t of rows){const wrap=document.createElement('div');wrap.className='admin-panel';wrap.style.margin='12px 0';
  const h=document.createElement('h3');h.textContent=`${esc(t.toolkit_name)} · ${esc(t.book_title)}`;wrap.append(h);
  const p=document.createElement('p');p.className='admin-small';p.textContent=`${t.enabled?'ACTIVE':'DISABLED'} · Version ${esc(t.version||'—')} · ${esc(t.original_filename)} · ${new Date(t.updated_at||t.created_at).toLocaleDateString()}`;wrap.append(p);
  const actions=document.createElement('div');actions.style.display='flex';actions.style.gap='8px';actions.style.flexWrap='wrap';
  actions.append(btn(t.enabled?'Disable':'Enable',async()=>{
   if(!confirm(`${t.enabled?'Disable':'Enable'} the toolkit for ${t.book_title}?`))return;
   try{await api('toolkits/'+t.id,'PATCH',{enabled:!t.enabled});await refresh()}catch(e){report(e.message,true)}
  }));
  actions.append(btn('Rotate code',async()=>{const code=prompt(`Enter a NEW unique access code for ${t.toolkit_name} (10+ characters):`);if(code===null)return;
   if(!confirm('Rotating the code immediately invalidates the previous code. Continue?'))return;
   try{await api('toolkits/'+t.id,'PATCH',{code});report('Code rotated. Update the book or reader instructions with the new code.');await refresh()}catch(e){report(e.message,true)}
  }));
  actions.append(btn('Replace ZIP',async()=>{
   const field=document.createElement('input');field.type='file';field.accept='.zip,application/zip';field.addEventListener('change',async()=>{
    const f=field.files?.[0];if(!f)return;if(!confirm(`Replace ${t.toolkit_name} with ${f.name}? The existing access code will remain the same.`))return;
    try{if(f.size>25*1024*1024)throw Error('ZIP is larger than 25 MB.');
     const url=new URLSearchParams({name:t.toolkit_name,version:t.version||'',description:t.description||'',filename:f.name});
     await api('upload/'+t.id+'?'+url.toString(),'POST',await f.arrayBuffer(),{'Content-Type':'application/zip'});
     report('Replacement uploaded. The original access code is unchanged.');await refresh();
    }catch(e){report(e.message,true)}
   });field.click();
  }));wrap.append(actions);list.append(wrap)}
 }
 form.addEventListener('submit',async e=>{e.preventDefault();const submit=form.querySelector('[type=submit]');submit.disabled=true;
  try{const file=$('toolkit-file').files[0];if(!file||file.size>25*1024*1024||!/\.zip$/i.test(file.name))throw Error('Select a ZIP of 25 MB or less.');
   const code=$('toolkit-code').value.trim();if(!/^[A-Za-z0-9_-]{10,80}$/.test(code))throw Error('Access code needs 10–80 letters, numbers, hyphens or underscores.');
   const meta=new URLSearchParams({book_id:$('toolkit-book').value,name:$('toolkit-name').value,version:$('toolkit-version').value,description:$('toolkit-description').value,filename:file.name});
   if(!confirm('Upload this ZIP and enable its new access code for readers?'))return;
   report('Uploading and registering toolkit…');
   const r=await api('upload?'+meta.toString(),'POST',await file.arrayBuffer(),{'Content-Type':'application/zip','X-RFP-Toolkit-Code':code});
   form.reset();report('Toolkit created and enabled. Test the code at /toolkits/ before announcing it.');await refresh();
  }catch(e){report(e.message,true)}finally{submit.disabled=false}
 });
 // Hooks into the already deployed Owner Studio, without changing its login logic.
 // Refresh when studio is opened or library changes: observe visibility rather than intercepting auth.
 const obs=new MutationObserver(()=>{if(!document.getElementById('studio').hidden){obs.disconnect();refresh();}});
 const studio=document.getElementById('studio');if(studio.hidden)obs.observe(studio,{attributes:true,attributeFilter:['hidden']});else refresh();
 const reload=$('refresh');reload?.addEventListener('click',()=>setTimeout(refresh,250));
 const bookList=$('book-list');if(bookList){const bookObserver=new MutationObserver(()=>{if(!studio.hidden)booksOptions()});bookObserver.observe(bookList,{childList:true});}
 $('logout')?.addEventListener('click',()=>{panel.hidden=true;list.replaceChildren()});
})();
