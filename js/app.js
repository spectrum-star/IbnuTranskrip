// IbnuTranskrip — aplikasi transkripsi audio ke teks (bahasa Indonesia) yang berjalan di browser.
// Lisensi MIT. Lihat README.md untuk cara kerja dan cara memasang di GitHub Pages.
{
const $=id=>document.getElementById(id);
const aud=$('aud'),segsEl=$('segs'),sumEl=$('sum');
const IDX='ibnutranskrip-v3',PK='ibnutranskrip-p-',OLD='ibnutranskrip-v2',OLD1='bp3mi-transkrip-v1';
const COL=['#2563eb','#c2410c','#16a34a','#9333ea','#db2777','#0891b2','#ca8a04'];
const META=['m_nar','m_pw','m_tgl','m_top','m_kata'];
let gpuOK=false,gpuKey='gpu16',gpuChecked=false,liveOn=false,idx=[],cur=null,hist=[],sample=null,downloads=null,ms=null,mdl='small',inst={},busy=false,aiBusy=false,ctrl=null,pickF=null,active=-1,peaks=null,pool=[];

/* ---------- utilitas ---------- */
const pad=n=>String(n).padStart(2,'0');
function hms(s){s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return(h?h+':'+pad(m):m)+':'+pad(s%60)}
function stamp(s,sep){const ms=Math.round((s||0)*1000),h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),x=Math.floor(ms%60000/1000);return pad(h)+':'+pad(m)+':'+pad(x)+sep+String(ms%1000).padStart(3,'0')}
function today(){const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function fdate(t){try{return new Date(t).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})}catch(e){return''}}
function say(t){const m=$('msg');m.textContent=t;m.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>m.hidden=true,3500)}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}

/* ---------- unduhan file ---------- */
downloads={async save({filename,data}){
 const b=data instanceof Blob?data:new Blob([data],{type:'text/plain;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');
 a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return{status:'saved'}}};

/* ---------- AI: Google Gemini dengan kunci API milik pengguna ---------- */
const AIK='ibnutranskrip-gemini';
function aiCfg(){const o=lsGet(AIK)||{};return{key:o.key||'',model:(o.model||'').trim()||'gemini-flash-latest'}}
const partsText=c=>((c&&c.content&&c.content.parts)||[]).filter(p=>!p.thought).map(p=>p.text||'').join('');
async function gemini(prompt,{signal,onText}={}){
 const c=aiCfg();if(!c.key)throw{code:'no_key'};
 const url='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(c.model)+':'+(onText?'streamGenerateContent?alt=sse':'generateContent');
 let r;try{r=await fetch(url,{method:'POST',signal,headers:{'Content-Type':'application/json','x-goog-api-key':c.key},body:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}]})})}
 catch(e){if(signal&&signal.aborted)throw e;throw{code:'network'}}
 if(!r.ok){let m='';try{m=(await r.json()).error.message||''}catch(e){}
  throw{code:r.status===429?'rate_limited':(r.status===400&&/api key/i.test(m))||r.status===401||r.status===403?'bad_key':r.status===404?'bad_model':'http',status:r.status,message:m}}
 if(!onText){const j=await r.json(),c0=j.candidates&&j.candidates[0];if(!c0)throw{code:'blocked',message:(j.promptFeedback&&j.promptFeedback.blockReason)||''};return{text:partsText(c0),truncated:c0.finishReason==='MAX_TOKENS'}}
 const rd=r.body.getReader(),dec=new TextDecoder();let buf='',text='',fin='';
 for(;;){const{done,value}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
  while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line.startsWith('data:'))continue;
   try{const j=JSON.parse(line.slice(5)),c0=j.candidates&&j.candidates[0];if(c0){text+=partsText(c0);if(c0.finishReason)fin=c0.finishReason;onText({text})}}catch(e){}}}
 return{text,truncated:fin==='MAX_TOKENS'}}
sample=gemini;
function syncAI(){const c=aiCfg();$('aiDot').className='dot'+(c.key?' y':'');$('aiLbl').textContent=c.key?'AI: '+c.model:'Pengaturan AI (Gemini)'}
function openAI(msg){const c=aiCfg();$('aiKey').value=c.key;$('aiModel').value=lsGet(AIK)?.model||'';$('aiT').textContent=msg||'';$('aiT').style.color='';$('aiDlg').hidden=false;$('aiKey').focus()}
$('aiB').addEventListener('click',()=>openAI());
$('aiF').addEventListener('submit',e=>{e.preventDefault();lsSet(AIK,{key:$('aiKey').value.trim(),model:$('aiModel').value.trim()});syncAI();$('aiDlg').hidden=true;say($('aiKey').value.trim()?'Kunci API disimpan di browser ini.':'Kunci API dikosongkan.')});
$('aiDel').addEventListener('click',()=>{try{localStorage.removeItem(AIK)}catch(e){}$('aiKey').value='';syncAI();$('aiT').textContent='Kunci dihapus dari browser ini.'});
$('aiTest').addEventListener('click',async()=>{const old=lsGet(AIK);lsSet(AIK,{key:$('aiKey').value.trim(),model:$('aiModel').value.trim()});const t=$('aiT');t.style.color='';t.textContent='Menguji…';
 try{const r=await gemini('Balas hanya dengan kata: siap');t.style.color='var(--ok)';t.textContent='Berhasil. Gemini menjawab: "'+r.text.trim().slice(0,40)+'". Tekan Simpan.'}
 catch(e){t.style.color='var(--btn)';t.textContent=aiErr(e)}finally{if(old)lsSet(AIK,old);else try{localStorage.removeItem(AIK)}catch(e){}}});

/* ---------- audio di IndexedDB ---------- */
function adb(mode,fn){return new Promise((ok,no)=>{const r=indexedDB.open('ibnutranskrip-audio',1);r.onupgradeneeded=()=>r.result.createObjectStore('a');r.onerror=()=>no(r.error);
 r.onsuccess=()=>{const db=r.result,t=db.transaction('a',mode),q=fn(t.objectStore('a'));t.oncomplete=()=>{ok(q&&q.result);db.close()};t.onerror=t.onabort=()=>{no(t.error);db.close()}}})}
const aPut=(id,b)=>adb('readwrite',s=>s.put(b,id)),aGet=id=>adb('readonly',s=>s.get(id)),aDel=id=>adb('readwrite',s=>s.delete(id));

/* ---------- proyek ---------- */
function blank(){return{id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),title:'Transkrip baru',created:Date.now(),fname:'',dur:0,model:mdl,lang:'indonesian',nspk:2,segs:[],spk:{},sum:'',sumType:'umum',meta:{m_tgl:today()}}}
function saveIdx(){lsSet(IDX,idx)}
function save(){if(!cur)return;if(!lsSet(PK+cur.id,cur))say('Penyimpanan browser penuh. Hapus transkrip lama.');
 const e=idx.find(x=>x.id===cur.id);if(e){e.title=cur.title;e.dur=cur.dur}saveIdx();renderList()}
let sT;function saveSoon(){clearTimeout(sT);sT=setTimeout(save,500)}
function migrate(){
 idx=lsGet(IDX);if(!Array.isArray(idx))idx=[];if(lsGet('ibnutranskrip-mig3'))return;lsSet('ibnutranskrip-mig3',1);
 let o=lsGet(OLD),segs=null,meta={};
 if(o&&Array.isArray(o.segs)&&o.segs.length){segs=o.segs}
 else{const v=lsGet(OLD1);if(v&&v.t&&v.t.trim()){o=v;segs=[{s:null,e:null,t:v.t.trim(),sp:''}]}}
 if(segs){const p=blank();p.title=(o.fname||'Transkrip sebelumnya').replace(/\.[^.]+$/,'');p.fname=o.fname||'';p.segs=segs.map(x=>({s:x.s,e:x.e,t:String(x.t||''),sp:x.sp||''}));
  p.spk={P:'Pewawancara',N:'Narasumber'};p.sum=o.sum||'';META.forEach(k=>{if(o[k])p.meta[k]=o[k]});
  p.dur=Math.max(0,...p.segs.map(x=>x.e||0));lsSet(PK+p.id,p);idx.push({id:p.id,title:p.title,created:p.created,dur:p.dur})}
 saveIdx()}

function renderList(){
 const l=$('plist');if(!idx.length){l.innerHTML='<div class="sm mut" style="padding:8px 10px">Belum ada transkrip.</div>';return}
 l.innerHTML=[...idx].sort((a,b)=>b.created-a.created).map(p=>'<button type="button" class="pi'+(cur&&cur.id===p.id?' on':'')+'" data-id="'+esc(p.id)+'"><b>'+esc(p.title||'Tanpa judul')+'</b><span>'+esc(fdate(p.created))+(p.dur?' · '+hms(p.dur):'')+'</span></button>').join('')}
$('plist').addEventListener('click',e=>{const b=e.target.closest('.pi');if(b)openProj(b.dataset.id)});

function showNew(){
 if(liveOn){say('Hentikan transkrip langsung dulu.');return}
 if(busy){say('Tunggu transkripsi selesai atau hentikan dulu.');return}
 cur=null;$('viewNew').hidden=false;$('viewProj').hidden=true;setAudio(null);renderList();closeSb();$('scr').scrollTop=0}
async function openProj(id){
 if(liveOn&&(!cur||cur.id!==id)){say('Hentikan transkrip langsung dulu.');return}
 if(busy&&(!cur||cur.id!==id)){say('Tunggu transkripsi selesai atau hentikan dulu.');return}
 const p=lsGet(PK+id);if(!p){say('Transkrip tidak ditemukan.');idx=idx.filter(x=>x.id!==id);saveIdx();renderList();return}
 if(mr&&mrId!==id)recStop();
 cur=p;cur.spk=cur.spk||{};cur.meta=cur.meta||{};hist=[];$('undo').disabled=true;
 $('viewNew').hidden=true;$('viewProj').hidden=false;$('scr').scrollTop=0;closeSb();
 $('title').value=cur.title;META.forEach(k=>$(k).value=cur.meta[k]||'');sumEl.value=cur.sum||'';$('sumType').value=cur.sumType||'umum';
 $('aiS').textContent='';renderMeta();render();renderSpk();renderList();$('live').hidden=!cur.live;if(cur.live)liveUI();
 if(!busy){const b=await aGet(id).catch(()=>null);if(cur&&cur.id===id)setAudio(b,true)}}
function renderMeta(){const w=cur.segs.reduce((a,x)=>a+(x.t.trim()?x.t.trim().split(/\s+/).length:0),0);
 $('pmeta').innerHTML=[fdate(cur.created),cur.dur?hms(cur.dur):'',cur.segs.length+' kalimat',w+' kata',cur.live?'Transkrip langsung':cur.model==='base'?'Model Cepat':cur.model==='gpu'?'Model kartu grafis':'Model Akurat',cur.fname].filter(Boolean).map(x=>'<span>'+esc(x)+'</span>').join('')}

/* ---------- pembicara ---------- */
const spIds=()=>Object.keys(cur.spk);
const spCol=id=>{const i=spIds().indexOf(id);return i<0?'var(--mut)':COL[i%COL.length]};
const spName=id=>cur.spk[id]||'Pembicara?';
function newSpk(name){let n=1;while(cur.spk['S'+n])n++;const id='S'+n;cur.spk[id]=name||('Pembicara '+(spIds().length+1));return id}
function renderSpk(){
 $('spkList').innerHTML=spIds().length?spIds().map(id=>'<div style="display:flex;gap:8px;align-items:center"><span class="dot" style="background:'+spCol(id)+'"></span><input data-sid="'+esc(id)+'" value="'+esc(cur.spk[id])+'" aria-label="Nama pembicara"><span class="sm mut" style="white-space:nowrap">'+cur.segs.filter(x=>x.sp===id).length+'</span></div>').join(''):'<p class="sm mut" style="margin:0">Belum ada pembicara. Tekan "Kenali pembicara" atau tambahkan sendiri.</p>'}
$('spkList').addEventListener('input',e=>{const i=e.target.closest('[data-sid]');if(!i)return;cur.spk[i.dataset.sid]=i.value;saveSoon();clearTimeout(renderSpk.t);renderSpk.t=setTimeout(render,400)});
$('spkAdd').addEventListener('click',()=>{snap();newSpk();renderSpk();save()});

/* ---------- editor ---------- */
function render(){
 const S=cur.segs;
 if(!S.length){segsEl.innerHTML=busy?'':cur.live?'<div class="empty">Tekan "Mulai mendengarkan", lalu mulai berbicara.</div>':'<div class="empty">Transkrip kosong.</div>';renderMeta();return}
 let h='';
 S.forEach((x,i)=>{
  if(i===0||S[i-1].sp!==x.sp)h+=(i?'</div>':'')+'<div class="blk"><button type="button" class="chip" data-a="blk" data-i="'+i+'"><span class="dot" style="background:'+spCol(x.sp)+'"></span>'+esc(spName(x.sp))+'</button>';
  h+='<div class="seg" data-i="'+i+'"><button type="button" class="ts" data-a="ts" title="Putar · klik titik untuk ganti pembicara"><span class="dot" data-a="one" style="background:'+spCol(x.sp)+'"></span>'+(x.s==null?'—':hms(x.s))+'</button><div class="tx" contenteditable="true" spellcheck="false"></div></div>'});
 segsEl.innerHTML=h+'</div>';
 const tx=segsEl.querySelectorAll('.tx');tx.forEach((el,i)=>el.textContent=S[i].t);
 active=-1;renderMeta();markFind()}
const rowEl=i=>segsEl.querySelector('.seg[data-i="'+i+'"]');

segsEl.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b)return;
 const a=b.dataset.a,i=+(b.dataset.i??b.closest('.seg')?.dataset.i);
 if(a==='one'){e.stopPropagation();spMenu(b,i,false);return}
 if(a==='blk'){spMenu(b,i,true);return}
 if(a==='ts'){const x=cur.segs[i];if(x.s==null)return;if(!aud.src){say(cur.live?'Transkrip langsung tidak menyimpan suara. Lampirkan rekaman untuk memutar.':'Audio rekaman ini tidak tersimpan.');return}aud.currentTime=x.s;aud.play().catch(()=>{})}});
segsEl.addEventListener('input',e=>{const t=e.target.closest('.tx');if(!t)return;cur.segs[+t.parentNode.dataset.i].t=t.textContent;saveSoon();clearTimeout(markFind.t);markFind.t=setTimeout(markFind,300)});
let focusSnap=null;
segsEl.addEventListener('focusin',e=>{if(e.target.closest('.tx'))focusSnap=JSON.stringify(state())});
segsEl.addEventListener('focusout',e=>{if(e.target.closest('.tx')&&focusSnap&&focusSnap!==JSON.stringify(state())){hist.push(focusSnap);$('undo').disabled=false;renderMeta()}focusSnap=null});
segsEl.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('.tx')){e.preventDefault();e.target.blur()}});

/* menu pembicara */
const menu=$('menu');
function openMenu(anchor,items){
 menu.innerHTML=items.map((it,k)=>it==='-'?'<hr>':it.h?'<div class="h">'+esc(it.h)+'</div>':'<button type="button" role="menuitem" data-k="'+k+'">'+(it.c?'<span class="dot" style="background:'+it.c+'"></span>':'')+esc(it.t)+'</button>').join('');
 menu.hidden=false;const r=anchor.getBoundingClientRect(),mw=menu.offsetWidth,mh=menu.offsetHeight;
 menu.style.left=Math.max(8,Math.min(innerWidth-mw-8,r.left))+'px';menu.style.top=(r.bottom+mh+8>innerHeight?Math.max(8,r.top-mh-4):r.bottom+4)+'px';
 menu.onclick=e=>{const b=e.target.closest('[data-k]');if(!b)return;closeMenu();items[+b.dataset.k].f()};menu.querySelector('button')?.focus()}
function closeMenu(){menu.hidden=true;menu.onclick=null}
document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!e.target.closest('[data-a],#expB'))closeMenu()},true);
function blockRange(i){const sp=cur.segs[i].sp;let j=i;while(j+1<cur.segs.length&&cur.segs[j+1].sp===sp)j++;return[i,j]}
function spMenu(anchor,i,block){
 const[a,b]=block?blockRange(i):[i,i],curSp=cur.segs[i].sp;
 const set=id=>{snap();for(let k=a;k<=b;k++)cur.segs[k].sp=id;render();renderSpk();save()};
 const items=[{h:block?'Paragraf ini diucapkan oleh':'Kalimat ini diucapkan oleh'}];
 spIds().forEach(id=>items.push({t:cur.spk[id]+(id===curSp?'  ✓':''),c:spCol(id),f:()=>set(id)}));
 items.push({t:'+ Pembicara baru…',f:()=>ask('Nama pembicara baru','Pembicara '+(spIds().length+1),v=>{snap();const id=newSpk(v);for(let k=a;k<=b;k++)cur.segs[k].sp=id;render();renderSpk();save()})});
 if(curSp)items.push('-',{t:'Ganti nama "'+spName(curSp)+'"…',f:()=>ask('Ganti nama pembicara',spName(curSp),v=>{snap();cur.spk[curSp]=v;render();renderSpk();save()})},{t:'Tanpa pembicara',f:()=>set('')});
 openMenu(anchor,items)}

/* dialog nama */
function ask(title,val,cb){$('askH').textContent=title;$('askI').value=val;$('askDlg').hidden=false;$('askI').focus();$('askI').select();ask.cb=cb}
$('askF').addEventListener('submit',e=>{e.preventDefault();const v=$('askI').value.trim();$('askDlg').hidden=true;if(v&&ask.cb)ask.cb(v)});
document.querySelectorAll('.ov').forEach(o=>o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-close]'))o.hidden=true}));

/* riwayat */
const state=()=>({segs:cur.segs,spk:cur.spk,sum:sumEl.value});
function snap(){hist.push(JSON.stringify(state()));if(hist.length>40)hist.shift();$('undo').disabled=false}
$('undo').addEventListener('click',()=>{const h=hist.pop();if(!h)return;const o=JSON.parse(h);cur.segs=o.segs;cur.spk=o.spk;cur.sum=o.sum;sumEl.value=o.sum;render();renderSpk();save();$('undo').disabled=!hist.length;say('Dibatalkan.')});

/* judul, info, ringkasan */
$('title').addEventListener('input',()=>{cur.title=$('title').value;saveSoon()});
$('title').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur()});
META.forEach(k=>$(k).addEventListener('input',()=>{cur.meta[k]=$(k).value;saveSoon()}));
sumEl.addEventListener('input',()=>{cur.sum=sumEl.value;saveSoon()});
$('sumType').addEventListener('change',()=>{cur.sumType=$('sumType').value;saveSoon()});
document.querySelector('.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;
 document.querySelectorAll('.tabs [data-t]').forEach(x=>{const on=x===b;x.setAttribute('aria-selected',on);$(x.dataset.t).hidden=!on});if(b.dataset.t==='spkP')renderSpk()});
$('delB').addEventListener('click',()=>{
 if(busy)return;const b=$('delB');if(!b.dataset.c){b.dataset.c=1;b.textContent='Yakin hapus?';setTimeout(()=>{delete b.dataset.c;b.textContent='Hapus'},3000);return}
 const id=cur.id;try{localStorage.removeItem(PK+id)}catch(e){}aDel(id).catch(()=>{});idx=idx.filter(x=>x.id!==id);saveIdx();delete b.dataset.c;b.textContent='Hapus';showNew();say('Transkrip dihapus.')});

/* cari & ganti */
function findRx(){const q=$('fq').value;if(!q)return null;return new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi')}
function markFind(){
 const rx=$('findbar').hidden?null:findRx();let n=0;const ranges=[];
 if(rx)segsEl.querySelectorAll('.tx').forEach(el=>{const t=el.firstChild;if(!t||t.nodeType!==3)return;for(const m of t.data.matchAll(rx)){n++;try{const r=new Range();r.setStart(t,m.index);r.setEnd(t,m.index+m[0].length);ranges.push(r)}catch(e){}}});
 try{if(window.CSS&&CSS.highlights){ranges.length?CSS.highlights.set('cari',new Highlight(...ranges)):CSS.highlights.delete('cari')}}catch(e){}
 $('fn').textContent=rx?n+' ditemukan':''}
$('findB').addEventListener('click',()=>{const f=$('findbar');f.hidden=!f.hidden;if(!f.hidden)$('fq').focus();markFind()});
$('fClose').addEventListener('click',()=>{$('findbar').hidden=true;markFind()});
$('fq').addEventListener('input',markFind);
$('frAll').addEventListener('click',()=>{const rx=findRx();if(!rx)return;const r=$('fr').value;let n=0;snap();
 cur.segs.forEach(x=>{x.t=x.t.replace(rx,()=>{n++;return r})});render();save();say(n+' kata diganti.')});

/* ---------- pemutar & gelombang ---------- */
let aUrl=null;
function setAudio(blob,decodeWave){
 if(aUrl){URL.revokeObjectURL(aUrl);aUrl=null}peaks=null;
 if(!blob){aud.removeAttribute('src');aud.load();$('player').setAttribute('aria-disabled','true');$('tCur').textContent='0:00';$('tDur').textContent=cur&&cur.dur?hms(cur.dur):'0:00';drawWave();return}
 aUrl=URL.createObjectURL(blob);aud.src=aUrl;aud.playbackRate=+$('spd').value;$('player').setAttribute('aria-disabled','false');
 if(decodeWave)decode(blob).then(a=>{if(aud.src===aUrl){peaks=mkPeaks(a);drawWave()}}).catch(()=>{});drawWave()}
async function decode(b){const ab=await new OfflineAudioContext(1,1,16000).decodeAudioData(await b.arrayBuffer());const n=ab.length,o=new Float32Array(n),c=ab.numberOfChannels;for(let k=0;k<c;k++){const d=ab.getChannelData(k);for(let i=0;i<n;i++)o[i]+=d[i]/c}return o}
function mkPeaks(a){const N=800,o=new Float32Array(N),st=Math.max(1,Math.floor(a.length/N));let mx=0;for(let i=0;i<N;i++){let m=0;for(let k=i*st,e=Math.min(a.length,k+st);k<e;k+=4){const v=Math.abs(a[k]);if(v>m)m=v}o[i]=m;if(m>mx)mx=m}if(mx)for(let i=0;i<N;i++)o[i]/=mx;return o}
const adur=()=>isFinite(aud.duration)&&aud.duration>0?aud.duration:(cur&&cur.dur||0);
const wave=$('wave');
function drawWave(){
 const w=wave.clientWidth,h=wave.clientHeight;if(!w)return;const d=devicePixelRatio||1;
 if(wave.width!==Math.round(w*d)){wave.width=Math.round(w*d);wave.height=Math.round(h*d)}
 const c=wave.getContext('2d');c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
 const ink=getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()||'#e0424c',mut=getComputedStyle(wave).color;
 const dur=adur(),pos=dur?aud.currentTime/dur:0,bw=3,gap=2,n=Math.floor(w/(bw+gap));
 for(let i=0;i<n;i++){const v=peaks?peaks[Math.floor(i/n*peaks.length)]:0.08,bh=Math.max(2,v*(h-6));c.fillStyle=i/n<pos?ink:mut;c.globalAlpha=i/n<pos?1:.9;c.fillRect(i*(bw+gap),(h-bh)/2,bw,bh)}
 c.globalAlpha=1}
const ro=new ResizeObserver(drawWave);ro.observe(wave);
function seekAt(e){const r=wave.getBoundingClientRect(),d=adur();if(!d)return;aud.currentTime=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*d;drawWave()}
wave.addEventListener('pointerdown',e=>{seekAt(e);wave.setPointerCapture(e.pointerId);wave.onpointermove=seekAt});
wave.addEventListener('pointerup',()=>wave.onpointermove=null);
$('playB').addEventListener('click',()=>{if(!aud.src)return;aud.paused?aud.play().catch(()=>{}):aud.pause()});
aud.addEventListener('play',()=>{$('playB').textContent='❚❚';$('playB').setAttribute('aria-label','Jeda');tick()});
aud.addEventListener('pause',()=>{$('playB').textContent='▶';$('playB').setAttribute('aria-label','Putar')});
aud.addEventListener('loadedmetadata',()=>{$('tDur').textContent=hms(adur());drawWave()});
function tick(){drawWave();follow();$('tCur').textContent=hms(aud.currentTime);if(!aud.paused)requestAnimationFrame(tick)}
aud.addEventListener('seeked',()=>{$('tCur').textContent=hms(aud.currentTime);follow();drawWave()});
function follow(){
 if(!cur)return;const t=aud.currentTime,S=cur.segs;let i=-1;
 for(let k=0;k<S.length;k++){const x=S[k];if(x.s!=null&&x.s<=t&&t<(x.e??x.s+5)){i=k;break}}
 if(i===active)return;segsEl.querySelector('.seg.on')?.classList.remove('on');active=i;if(i<0)return;
 const r=rowEl(i);if(!r)return;r.classList.add('on');
 if(!segsEl.contains(document.activeElement)){const sr=$('scr').getBoundingClientRect(),rr=r.getBoundingClientRect();if(rr.top<sr.top+60||rr.bottom>sr.bottom-20)r.scrollIntoView({block:'center',behavior:'smooth'})}}
$('spd').addEventListener('change',e=>aud.playbackRate=+e.target.value);
$('back').addEventListener('click',()=>{aud.currentTime=Math.max(0,aud.currentTime-5)});
$('fwd').addEventListener('click',()=>{aud.currentTime=Math.min(adur(),aud.currentTime+5)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){closeMenu();document.querySelectorAll('.ov').forEach(o=>o.hidden=true);return}
 const t=e.target;
 if(liveOn&&cur&&/^[1-9]$/.test(e.key)&&!(t.closest&&t.closest('input,textarea,select,[contenteditable]'))){const id=spIds()[+e.key-1];if(id){liveSp=id;liveUI()}return}
 if(t.closest&&t.closest('input,textarea,select,[contenteditable],button'))return;
 if(!aud.src)return;
 if(e.key===' '){e.preventDefault();aud.paused?aud.play().catch(()=>{}):aud.pause()}
 else if(e.key==='ArrowLeft'){aud.currentTime=Math.max(0,aud.currentTime-5)}
 else if(e.key==='ArrowRight'){aud.currentTime=Math.min(adur(),aud.currentTime+5)}});

/* ---------- unggah & transkripsi ---------- */
const drop=$('drop');
function pick(f){if(!f)return;pickF=f;$('picked').hidden=false;$('fname').textContent=f.name;$('fsize').textContent=(f.size/1048576).toFixed(1)+' MB';updGo()}
$('file').addEventListener('change',e=>pick(e.target.files[0]));
['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>pick(e.dataTransfer.files[0]));
const RK=m=>m==='gpu'?gpuKey:m;
async function detectGPU(){try{if(navigator.gpu){const ad=await navigator.gpu.requestAdapter();if(ad){gpuOK=true;gpuKey=ad.features.has('shader-f16')?'gpu16':'gpu32'}}}catch(e){}gpuChecked=true}
function updGo(){const ok=!!inst[mdl];$('mHint').hidden=ok||!ms;if(ms&&!ok)$('mHintT').textContent=ms.MODELS[RK(mdl)].nama+' (±'+ms.MODELS[RK(mdl)].mb+' MB) akan diunduh otomatis saat pertama dipakai, lalu tersimpan di browser.';$('go').disabled=!pickF||busy}
$('mSel').addEventListener('change',()=>{mdl=$('mSel').value;lsSet('ibnutranskrip-model-v3',mdl);syncModelUI()});
$('mHintB').addEventListener('click',openModel);

function sentences(x){const parts=x.t.split(/(?<=[.?!])\s+(?=\S)/).filter(Boolean);if(parts.length<2)return[{...x,sp:''}];
 const L=parts.reduce((a,p)=>a+p.length,0),D=(x.e??x.s)-x.s;let t=x.s;return parts.map(p=>{const s=t;t+=D*p.length/L;return{s:+s.toFixed(2),e:+t.toFixed(2),t:p,sp:''}})}
const SR=16000,WIN=28*SR,LOOK=5*SR,FR=SR/10;
function cuts(a){const out=[];let p=0;while(p<a.length){let end=Math.min(a.length,p+WIN);
 if(end<a.length){let best=end,min=Infinity;for(let q=end-LOOK;q+FR<=end;q+=FR/2){let s=0;for(let k=q;k<q+FR;k++)s+=a[k]*a[k];if(s<min){min=s;best=q+FR/2}}end=Math.floor(best)}
 out.push([p,end]);p=end}return out}
function rms(a){let s=0;for(let i=0;i<a.length;i+=4)s+=a[i]*a[i];return Math.sqrt(s/Math.max(1,a.length/4))}
function nWorkers(){const o=lsGet('ibnutranskrip-workers');if(o>0&&o<5)return o;const c=navigator.hardwareConcurrency||2,m=navigator.deviceMemory||4;
 if(window.crossOriginIsolated)return 1; // satu worker multi-thread
 return mdl==='gpu'?1:mdl==='small'?(c>=4&&m>=8?2:1):(c>=4&&m>=4?2:1)}
function prog(t,f,s){$('prog').hidden=false;$('progT').textContent=t;if(f!=null)$('barI').style.width=Math.min(100,f*100).toFixed(1)+'%';if(s!=null)$('progS').textContent=s}
function killPool(){pool.forEach(w=>w.terminate());pool=[]}
function setBusy(on){busy=on;if(window.liveBusy)on=true;document.querySelectorAll('.aib').forEach(b=>b.disabled=on||aiBusy);$('delB').disabled=on;updGo()}

$('go').addEventListener('click',async()=>{
 if(!pickF||busy)return;const f=pickF;
 const p=blank();p.title=f.name.replace(/\.[^.]+$/,'')||'Transkrip baru';p.fname=f.name;p.model=mdl;p.lang=$('lang').value;p.nspk=+$('nspk').value;
 idx.push({id:p.id,title:p.title,created:p.created,dur:0});saveIdx();lsSet(PK+p.id,p);
 let stored=true;await aPut(p.id,f).catch(()=>{stored=false});
 pickF=null;$('picked').hidden=true;$('file').value='';
 await openProj(p.id);setAudio(f,false);setBusy(true);
 prog('Membaca file audio…',0,'');let a;
 try{a=await decode(f)}catch(e){setBusy(false);prog('File ini tidak bisa dibaca browser.',0,'Coba ubah ke MP3 atau WAV, lalu unggah lagi.');$('cancel').hidden=true;return}
 cur.dur=+(a.length/SR).toFixed(1);peaks=mkPeaks(a);drawWave();save();
 if(!stored)say('Audio tidak bisa disimpan di browser; pilih ulang file untuk memutar nanti.');
 transcribe(a,p.id)});

function transcribe(a,pid,force){
 const UM=force||mdl,MK=RK(UM),isG=MK.startsWith('gpu'),C=cuts(a),res=new Array(C.length),W=isG?1:Math.min(force?1:nWorkers(),C.length);let next=0,done=0,shown=0,doneSec=0,t0=0,ready=0,stopped=false,gotRes=false;
 const total=a.length/SR,lang=cur.lang;$('cancel').hidden=false;if(cur&&cur.id===pid){cur.model=UM;renderMeta()}
 prog('Memuat model '+(isG?'kartu grafis':UM==='base'?'Cepat':'Akurat')+'…',0,W>1?'Memakai '+W+' proses paralel.':isG?'Menyiapkan kartu grafis; pertama kali bisa butuh 1–2 menit.':'');
 const fallback=msg=>{if(!isG||gotRes)return false;const fb='small';stopped=true;killPool();say('Kartu grafis tidak bisa dipakai ('+msg+'). Beralih ke model '+(fb==='small'?'Akurat':'Cepat')+'.');transcribe(a,pid,fb);return true};
 const flush=()=>{if(!cur||cur.id!==pid)return;const from=cur.segs.length;while(shown<res.length&&res[shown]!==undefined){res[shown].forEach(x=>cur.segs.push(...sentences(x)));shown++}
  if(cur.segs.length!==from){render();saveSoon()}};
 const finish=(t,s)=>{killPool();setBusy(false);$('cancel').hidden=true;prog(t,1,s);flush();
  if(cur&&cur.id===pid){cur.segs.forEach(x=>x.sp=x.sp||'');save();render();setTimeout(()=>{if(!busy)$('prog').hidden=true},6000)}};
 const give=w=>{if(stopped)return;while(next<C.length){const i=next++;const[s,e]=C[i],win=a.slice(s,e);
   if(win.length<SR/2||rms(win)<0.004){res[i]=[];done++;doneSec+=(e-s)/SR;continue}
   w.busy=true;w.postMessage({type:'job',i,audio:win,off:s/SR,wEnd:e/SR,language:lang},[win.buffer]);return}
  w.busy=false;if(pool.every(x=>!x.busy)){flush();const el=t0?(performance.now()-t0)/1000:0;finish('Selesai',(cur?cur.segs.length+' kalimat':'')+(el>1?' · selesai dalam '+hms(el)+' ('+(total>=el?(total/el).toFixed(1).replace('.',',')+'× lebih cepat dari':(el/total).toFixed(1).replace('.',',')+'× lebih lama dari')+' durasi rekaman)':'')+'. Periksa nama serta angka.')}};
 killPool();
 for(let k=0;k<W;k++){
  const w=new Worker(new URL('js/worker.js',location.href),{type:'module'});pool.push(w);
  w.onerror=()=>{if(stopped)return;if(fallback('gagal dimuat'))return;stopped=true;finish('Mesin transkripsi gagal dimuat.','Coba Chrome atau Edge versi terbaru di laptop.')};
  w.onmessage=e=>{const m=e.data;
   if(m.type==='load'&&k===0&&!ready)prog(inst[UM]?'Memuat model…':'Mengunduh model (sekali saja)…',m.total?m.loaded/m.total:0,(m.loaded/1048576).toFixed(0)+(m.total?' / '+(m.total/1048576).toFixed(0):'')+' MB');
   else if(m.type==='ready'){ready++;if(!t0){t0=performance.now();prog('Mentranskrip…',0,m.threads>1?'Memakai '+m.threads+' inti prosesor.':'');if(!inst[UM])refreshModel()}give(w)}
   else if(m.type==='res'){gotRes=true;res[m.i]=m.segs;done++;doneSec+=(C[m.i][1]-C[m.i][0])/SR;flush();
    const el=(performance.now()-t0)/1000,rest=doneSec>0?el*(total-doneSec)/doneSec:0;
    prog('Mentranskrip… '+Math.round(doneSec/total*100)+'%',doneSec/total,hms(doneSec)+' dari '+hms(total)+(el>8&&doneSec<total?' · sisa sekitar '+Math.max(1,Math.round(rest/60))+' menit':'')+(W>1?' · '+W+' proses paralel':''));give(w)}
   else if(m.type==='error'){if(stopped)return;if(fallback(m.message))return;stopped=true;finish('Transkripsi gagal',m.message+(isG?' Kartu grafis tidak bisa dipakai di laptop ini; pilih model Akurat.':''))}};
  w.postMessage({type:'init',model:MK})}
 $('cancel').onclick=()=>{stopped=true;finish('Dihentikan','Teks yang sudah jadi tetap tersimpan.')}}

/* ---------- pengenal suara browser (Web Speech API) ----------
   Dibungkus agar punya bentuk yang sama: start/stop/active/onPartial/onFinal/onState. */
function speechDict(){
 const SRc=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SRc)return null;
 let rec=null,want=false,state='idle',lang='id-ID',fails=0,reason='';const H={p:[],f:[],s:[]};
 const emit=(k,v)=>H[k].forEach(f=>{try{f(v)}catch(e){console.error(e)}});
 const set=(st,why)=>{state=st;emit('s',why?{state:st,reason:why}:{state:st})};
 function make(){const r=new SRc();r.lang=lang;r.continuous=true;r.interimResults=true;r.maxAlternatives=1;
  r.onstart=()=>{if(state!=='listening')set('listening')};
  r.onresult=e=>{fails=0;let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const x=e.results[i],t=x[0].transcript.trim();if(x.isFinal){if(t)emit('f',{text:' '+t})}else interim+=' '+t}emit('p',{text:interim.trim()})};
  r.onerror=e=>{const c=e.error;if(c==='no-speech'||c==='aborted')return;
   if(c==='not-allowed'||c==='service-not-allowed'||c==='audio-capture'){want=false;reason='not_granted'}
   else if(c==='language-not-supported'){want=false;reason='unavailable'}
   else if(c==='network'){if(++fails>=3){want=false;reason='upstream_error'}}
   else{reason='upstream_error'}};
  r.onend=()=>{if(want){rec=make();try{rec.start();return}catch(e){want=false;reason='upstream_error'}}emit('p',{text:''});set('idle',reason||'stopped')};
  return r}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&want){want=false;reason='hidden';try{rec.stop()}catch(e){}}});
 return{
  start(opt){if(state!=='idle')return Promise.resolve();lang=({id:'id-ID',en:'en-US',ms:'ms-MY'})[opt&&opt.language]||(opt&&opt.language)||navigator.language||'id-ID';
   want=true;reason='';fails=0;set('starting');rec=make();
   try{rec.start()}catch(e){want=false;set('idle','upstream_error');return Promise.reject({code:'upstream_error'})}
   return new Promise((ok,no)=>{const t=setInterval(()=>{if(state==='listening'){clearInterval(t);ok()}else if(state==='idle'){clearInterval(t);no({code:reason||'stopped'})}},100)})},
  stop(){want=false;reason='stopped';if(rec)try{rec.stop()}catch(e){}return Promise.resolve()},
  active:()=>state!=='idle',
  onPartial:f=>H.p.push(f),onFinal:f=>H.f.push(f),onState:f=>H.s.push(f)}}

/* ---------- rekam suara saat transkrip langsung (MediaRecorder) ---------- */
let mr=null,mrChunks=[],mrId='',mrStream=null;
async function recStart(){
 if(!cur||!$('recAud').checked||!window.MediaRecorder)return;
 if(mr&&mrId===cur.id){if(mr.state==='paused')mr.resume();return}
 recStop();
 if((cur.liveSec||0)>1&&cur.fname){$('recS').textContent+=' Rekaman suara baru tidak digabung dengan rekaman sebelumnya.';return}
 try{mrStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
  mr=new MediaRecorder(mrStream);mrChunks=[];mrId=cur.id;mr.ondataavailable=e=>{if(e.data&&e.data.size)mrChunks.push(e.data)};mr.start(1000)}
 catch(e){mr=null;say('Suara tidak bisa direkam; transkrip teks tetap berjalan.')}}
function recPause(){
 if(!mr||mr.state!=='recording')return;const r=mr,id=mrId;r.pause();r.requestData();
 setTimeout(()=>{const b=new Blob(mrChunks,{type:r.mimeType||'audio/webm'});if(!b.size)return;aPut(id,b).catch(()=>{});
  if(cur&&cur.id===id){cur.fname=cur.fname||'rekaman-langsung.webm';setAudio(b,true);save();renderMeta()}},400)}
function recStop(){if(mr){try{mr.stop()}catch(e){}}if(mrStream)mrStream.getTracks().forEach(t=>t.stop());mr=null;mrStream=null}

/* ---------- transkrip langsung (dikte) ---------- */
let dict=null,liveSp='',sessT0=0,phraseT=null,phraseSp='',noLang=false,tmr=null;
const nowSec=()=>(cur.liveSec||0)+(liveOn&&sessT0?(performance.now()-sessT0)/1000:0);
function newLive(){
 if(busy||liveOn)return;
 const p=blank();p.live=true;p.liveSec=0;p.lang=$('lang').value;p.model='';
 const d=new Date();p.title='Wawancara '+d.toLocaleDateString('id-ID',{day:'numeric',month:'short'})+' '+pad(d.getHours())+'.'+pad(d.getMinutes());
 const n=Math.max(2,Math.min(5,+$('nspk').value||2));p.spk={S1:'Pewawancara',S2:'Narasumber'};for(let k=3;k<=n;k++)p.spk['S'+k]='Pembicara '+k;
 idx.push({id:p.id,title:p.title,created:p.created,dur:0});saveIdx();lsSet(PK+p.id,p);liveSp='S1';openProj(p.id)}
$('liveGo').addEventListener('click',newLive);$('liveNew').addEventListener('click',()=>{if(liveOn){say('Transkrip langsung sedang berjalan.');return}showNew();newLive()});
function liveUI(){
 if(!cur||!cur.live)return;if(!cur.spk[liveSp])liveSp=spIds()[0]||'';
 $('spkbar').innerHTML='<span class="lb">Sedang bicara:</span>'+spIds().map((id,k)=>'<button type="button" class="sb2" data-sp="'+esc(id)+'" aria-pressed="'+(id===liveSp)+'"><span class="dot" style="background:'+spCol(id)+'"></span>'+esc(cur.spk[id])+(k<9?' <kbd>'+(k+1)+'</kbd>':'')+'</button>').join('')+'<button type="button" class="gh" data-sp="+" title="Tambah pembicara">+</button>';
 $('recB').classList.toggle('on',liveOn);$('recL').textContent=liveOn?'Jeda':(cur.liveSec?'Lanjutkan':'Mulai mendengarkan');
 $('recB').disabled=!dict;$('recT').textContent=hms(nowSec());
 if(!dict)$('recS').textContent=dictMsg()}
const dictMsg=()=>'Transkrip langsung butuh pengenal suara browser: pakai Chrome atau Edge di laptop.';
$('spkbar').addEventListener('click',e=>{const b=e.target.closest('[data-sp]');if(!b)return;
 if(b.dataset.sp==='+'){ask('Nama pembicara baru','Pembicara '+(spIds().length+1),v=>{liveSp=newSpk(v);renderSpk();save();liveUI()});return}
 liveSp=b.dataset.sp;liveUI()});
$('recB').addEventListener('click',()=>{
 if(!dict||!cur||!cur.live)return;
 if(dict.active()){dict.stop().catch(()=>{});return}
 const L={indonesian:'id',english:'en',malay:'ms'}[cur.lang],opt=L&&!noLang?{language:L}:undefined;
 $('recS').textContent='Meminta izin mikrofon…';
 dict.start(opt).catch(err=>{const c=err&&err.code;
  if(c==='unavailable'&&opt){noLang=true;$('recS').textContent='Bahasa ini belum tersedia untuk dikte. Tekan lagi untuk memakai bahasa browser Anda.'}
  else $('recS').textContent=c==='not_granted'?'Izin mikrofon ditolak. Izinkan mikrofon lewat ikon gembok di bilah alamat browser, lalu tekan lagi.':c==='dismissed'?'Pertanyaan izin ditutup. Tekan lagi untuk mencoba.':c==='rate_limited'?'Dikte sedang dipakai di tempat lain. Coba lagi sebentar.':c==='unavailable'?'Dikte tidak tersedia untuk akun atau tampilan ini.':c==='stopped'?'':'Mikrofon atau layanan suara gagal. Coba lagi.'})});
function pickSp(){return phraseSp||liveSp}
function showPartial(t){const p=$('partial');if(!t){p.hidden=true;return}p.hidden=false;$('pTx').textContent=t;$('pDot').style.background=spCol(pickSp());
 const sc=$('scr');if(sc.scrollHeight-sc.scrollTop-sc.clientHeight<240)p.scrollIntoView({block:'end'})}
function addFinal(text){
 if(!cur||!cur.live||cur.id!==liveId)return;let t=text.replace(/\s+/g,' ').trim();if(!t)return;
 const e=+nowSec().toFixed(1),s=+(phraseT??Math.max(0,e-2)).toFixed(1),sp=pickSp();phraseT=null;phraseSp='';
 const S=cur.segs,last=S[S.length-1];
 if(last&&last.sp===sp&&!/[.?!]$/.test(last.t)&&s-(last.e||0)<2.5&&last.t.length<240){last.t+=' '+t;last.e=e;
  const el=segsEl.querySelector('.seg[data-i="'+(S.length-1)+'"] .tx');if(el&&document.activeElement!==el)el.textContent=last.t}
 else{t=t[0].toUpperCase()+t.slice(1);S.push({s,e,t,sp});appendSeg(S.length-1)}
 cur.dur=e;saveSoon();renderMeta()}
function appendSeg(i){
 const S=cur.segs,x=S[i];if(i===0)segsEl.innerHTML='';
 const row=document.createElement('div');row.className='seg';row.dataset.i=i;
 row.innerHTML='<button type="button" class="ts" data-a="ts"><span class="dot" data-a="one" style="background:'+spCol(x.sp)+'"></span>'+hms(x.s)+'</button><div class="tx" contenteditable="true" spellcheck="false"></div>';
 row.lastChild.textContent=x.t;
 let blk=segsEl.lastElementChild;
 if(!blk||!blk.classList.contains('blk')||i===0||S[i-1].sp!==x.sp){blk=document.createElement('div');blk.className='blk';blk.innerHTML='<button type="button" class="chip" data-a="blk" data-i="'+i+'"><span class="dot" style="background:'+spCol(x.sp)+'"></span>'+esc(spName(x.sp))+'</button>';segsEl.append(blk)}
 blk.append(row);const sc=$('scr');if(sc.scrollHeight-sc.scrollTop-sc.clientHeight<320)row.scrollIntoView({block:'end'})}
let liveId='';
function bindDict(d){
 dict=d;
 d.onPartial(({text})=>{if(!liveOn)return;if(text&&phraseT==null){phraseT=nowSec();phraseSp=liveSp}showPartial(text)});
 d.onFinal(({text})=>{addFinal(text);showPartial('')});
 d.onState(({state,reason})=>{
  if(state==='listening'){if(!liveOn&&cur&&cur.live){liveOn=true;liveId=cur.id;sessT0=performance.now();window.liveBusy=true;setBusy(busy);$('delB').disabled=true;
    $('recS').textContent='Mendengarkan… bicaralah dengan jelas.';recStart();clearInterval(tmr);tmr=setInterval(()=>{$('recT').textContent=hms(nowSec())},500);liveUI()}}
  else if(state==='idle'){
   if(liveOn){recPause();const p=cur&&cur.id===liveId?cur:null;if(p)p.liveSec=(p.liveSec||0)+(performance.now()-sessT0)/1000;liveOn=false;sessT0=0;window.liveBusy=false;clearInterval(tmr);showPartial('');phraseT=null;setBusy(busy);if(p){save();render()}}
   const M={stopped:'Dijeda. Tekan Lanjutkan untuk meneruskan.',viewer_stopped:'Dihentikan. Tekan Lanjutkan untuk meneruskan.',hidden:'Terhenti karena tab atau jendela disembunyikan. Tekan Lanjutkan.',time_limit:'Satu sesi maksimal 60 menit. Tekan Lanjutkan untuk meneruskan.',not_granted:'Mikrofon diblokir atau izin dikte dimatikan.',dismissed:'',unavailable:'Dikte tidak tersedia di sini.',rate_limited:'Dikte sedang dipakai di tempat lain. Coba lagi sebentar.'};
   if(reason&&cur&&cur.live)$('recS').textContent=M[reason]??'Mikrofon atau layanan suara bermasalah. Tekan Lanjutkan.';liveUI()}})}
$('attF').addEventListener('change',async e=>{const f=e.target.files[0];if(!f||!cur)return;await aPut(cur.id,f).catch(()=>{});setAudio(f,true);cur.fname=f.name;save();renderMeta();say('Rekaman dilampirkan. Cap waktu cocok bila rekaman dimulai bersamaan dengan transkrip langsung.');e.target.value=''});

/* ---------- ekspor ---------- */
function blocks(){const out=[];cur.segs.forEach(x=>{const l=out[out.length-1];if(l&&l.sp===x.sp&&x.sp)l.t+=' '+x.t.trim();else out.push({s:x.s,sp:x.sp,t:x.t.trim()})});return out}
function header(){const m=cur.meta;return[cur.title,m.m_tgl&&'Tanggal: '+m.m_tgl,m.m_nar&&'Narasumber: '+m.m_nar,m.m_pw&&'Pewawancara: '+m.m_pw,m.m_top&&'Topik: '+m.m_top,cur.fname&&'Rekaman: '+cur.fname].filter(Boolean).join('\n')}
function asTxt(ts){return header()+'\n\n'+blocks().map(b=>(ts&&b.s!=null?'['+hms(b.s)+'] ':'')+(cur.spk[b.sp]?cur.spk[b.sp]+': ':'')+b.t)
 .join(Object.keys(cur.spk).length?'\n\n':'\n')+(sumEl.value.trim()?'\n\n────────\n'+sumEl.value.trim():'')+'\n'}
const cue=x=>(cur.spk[x.sp]?cur.spk[x.sp]+': ':'')+x.t.trim();
function asSrt(){let n=0;return cur.segs.filter(x=>x.s!=null).map(x=>(++n)+'\n'+stamp(x.s,',')+' --> '+stamp(Math.max(x.e??x.s+2,x.s+.5),',')+'\n'+cue(x)+'\n').join('\n')}
function asVtt(){return'WEBVTT\n\n'+cur.segs.filter(x=>x.s!=null).map(x=>stamp(x.s,'.')+' --> '+stamp(Math.max(x.e??x.s+2,x.s+.5),'.')+'\n'+cue(x)+'\n').join('\n')}
const fbase=()=>(cur.title||'transkrip').replace(/[^\p{L}\p{N} _-]/gu,'').trim().replace(/\s+/g,'-')||'transkrip';
async function dl(ext,data){
 if(!cur.segs.length){say('Transkrip masih kosong.');return}
 if(!downloads){if(typeof data!=='string'){say('Unduhan tidak tersedia di tampilan ini.');return}try{await navigator.clipboard.writeText(data);say('Unduhan tidak tersedia di sini, jadi isinya disalin.')}catch(e){say('Unduhan tidak tersedia di sini.')}return}
 try{await downloads.save({filename:fbase()+ext,data});say('File '+ext+' disimpan.')}catch(e){say(e&&e.code==='declined'?'Unduhan dibatalkan.':'Tidak bisa mengunduh. Pakai Salin.')}}
function loadDocx(){return window.docx?Promise.resolve(window.docx):new Promise((ok,no)=>{const sc=document.createElement('script');sc.src=new URL('lib/docx.iife.js',location.href).href;sc.onload=()=>ok(window.docx);sc.onerror=no;document.head.append(sc)})}
async function asDocx(){
 const D=await loadDocx(),{Document,Packer,Paragraph,TextRun,HeadingLevel,BorderStyle}=D,F='Calibri',k=[],m=cur.meta;
 k.push(new Paragraph({heading:HeadingLevel.TITLE,children:[new TextRun(cur.title||'Transkrip')]}));
 header().split('\n').slice(1).forEach(l=>k.push(new Paragraph({spacing:{after:40},children:[new TextRun({text:l,color:'555555'})]})));
 k.push(new Paragraph({spacing:{after:200},border:{bottom:{style:BorderStyle.SINGLE,size:6,color:'A8865A',space:8}},children:[]}));
 const hasSp=Object.keys(cur.spk).length>0;
 blocks().forEach(b=>{const r=[];if(b.s!=null)r.push(new TextRun({text:'['+hms(b.s)+']  ',color:'888888',size:20}));
  if(cur.spk[b.sp])r.push(new TextRun({text:cur.spk[b.sp]+': ',bold:true,color:spCol(b.sp).replace('#','')}));
  b.t.split(/(\[[^\]]*\])/).forEach(p=>{if(p)r.push(/^\[.*\]$/.test(p)?new TextRun({text:p,italics:true,color:'8A8A8A'}):new TextRun(p))});
  k.push(new Paragraph({spacing:{after:hasSp?140:60,line:300},children:r}))});
 if(sumEl.value.trim()){k.push(new Paragraph({heading:HeadingLevel.HEADING_1,children:[new TextRun('Ringkasan')]}));sumEl.value.trim().split('\n').forEach(l=>k.push(new Paragraph({spacing:{after:60},children:[new TextRun(l)]})))}
 const doc=new Document({styles:{default:{document:{run:{font:F,size:23}}},paragraphStyles:[
  {id:'Title',name:'Title',basedOn:'Normal',run:{font:F,size:36,bold:true},paragraph:{spacing:{before:0,after:120},keepNext:true}},
  {id:'Heading1',name:'Heading 1',basedOn:'Normal',run:{font:F,size:28,bold:true},paragraph:{spacing:{before:320,after:120},keepNext:true}}]},
  sections:[{properties:{page:{margin:{top:1300,bottom:1300,left:1300,right:1300}}},children:k}]});
 return Packer.toBlob(doc)}
$('expB').addEventListener('click',e=>{e.stopPropagation();if(!menu.hidden){closeMenu();return}openMenu($('expB'),[
 {h:'Unduh'},{t:'Word (.docx)',f:async()=>{if(!cur.segs.length){say('Transkrip masih kosong.');return}say('Menyiapkan file Word…');try{dl('.docx',await asDocx())}catch(e){say('File Word gagal dibuat. Coba .txt.')}}},{t:'Teks (.txt)',f:()=>dl('.txt',asTxt(true))},{t:'Teks tanpa cap waktu (.txt)',f:()=>dl('.txt',asTxt(false))},{t:'Subtitle (.srt)',f:()=>dl('.srt',asSrt())},{t:'Subtitle web (.vtt)',f:()=>dl('.vtt',asVtt())},'-',
 {t:'Salin teks',f:async()=>{try{await navigator.clipboard.writeText(asTxt(true));say('Disalin.')}catch(e){say('Tidak bisa menyalin di sini.')}}}])});

/* ---------- AI ---------- */
const aiS=$('aiS');
const metaTxt=()=>{const m=cur.meta;return[m.m_top&&'Topik: '+m.m_top,m.m_nar&&'Narasumber: '+m.m_nar,m.m_pw&&'Pewawancara: '+m.m_pw,m.m_tgl&&'Tanggal: '+m.m_tgl].filter(Boolean).join('\n')};
const numbered=(arr,from,withSp)=>arr.map((x,j)=>'['+(from+j+1)+'] '+(withSp&&cur.spk[x.sp]?cur.spk[x.sp]+': ':'')+x.t.replace(/\s+/g,' ').trim()).join('\n');
function parseLines(t){const m=new Map();for(const l of t.split('\n')){const r=/^\s*\[(\d+)\]\s?(.*)$/.exec(l);if(r)m.set(+r[1]-1,r[2].trim())}return m}
const P={
 rapi:'Berikut potongan transkrip berbahasa Indonesia hasil pengenalan suara otomatis (Whisper), yang sering salah dengar. Tiap baris diawali nomor dalam kurung siku. Perbaiki tanda baca, huruf kapital, dan ejaan baku. Perbaiki kata yang salah dengar menjadi kata yang paling masuk akal menurut bunyi dan konteks kalimat (misalnya kata yang tidak ada artinya atau janggal). Untuk nama orang, nama tempat, dan angka, ubah hanya jika sangat jelas; tandai yang meragukan dengan [?] di belakangnya. Jangan menggabung, memecah, menghapus, atau meringkas baris; pertahankan istilah daerah dan gaya bahasa lisan. Balas dengan baris berjumlah sama persis, format "[nomor] teks", tanpa penjelasan apa pun.',
 bicara:'Berikut potongan transkrip percakapan. Tiap baris diawali nomor. Tentukan siapa yang mengucapkan tiap baris berdasarkan isi dan alur percakapan (pertanyaan, jawaban, sapaan, perpindahan giliran). Beri nomor pembicara 1, 2, 3, dan seterusnya secara konsisten. Balas satu baris per nomor dengan format "[nomor baris] nomor pembicara", misalnya "[12] 2". Setelah itu tambahkan satu baris per pembicara dengan format "#nomor = sebutan singkat", memakai nama orang bila disebut dalam percakapan, atau perannya (misalnya Pewawancara, Narasumber, Moderator). Tanpa penjelasan lain.',
 umum:'Buat ringkasan dari transkrip berikut dalam bahasa Indonesia yang jelas. Format: judul "RINGKASAN", satu paragraf ikhtisar, lalu "Poin utama" berupa daftar, lalu "Tindak lanjut" bila ada.',
 rapat:'Buat notulen rapat dari transkrip berikut dalam bahasa Indonesia formal. Bagian: Topik, Peserta yang disebut, Pembahasan (per pokok bahasan), Keputusan, Tindak lanjut (apa, siapa, kapan).',
 tanya:'Berikut potongan transkrip wawancara hasil dikte otomatis. Dalam satu potongan sering bercampur ucapan pewawancara dan narasumber tanpa tanda. Pisahkan tiap potongan menjadi giliran bicara. Pewawancara biasanya bertanya, menegaskan ulang jawaban, atau mengarahkan; narasumber menjawab dan bercerita. Jawaban pendek seperti "Bisa", "Tidak", "Belum", "SD" biasanya milik narasumber. Bila pewawancara mengulang jawaban narasumber, itu tetap ucapan pewawancara. Jangan mengubah, menambah, menghapus, atau meringkas kata; boleh menambah tanda baca dan huruf kapital. Balas satu baris per giliran, berurutan, dengan format "[nomor potongan] P: teks" untuk Pewawancara, "[nomor potongan] N: teks" untuk Narasumber, atau "[nomor potongan] L: teks" untuk orang lain. Tanpa penjelasan.',
 kasus:'Buat ringkasan pengaduan/kasus dari transkrip berikut dalam bahasa Indonesia formal. Poin berlabel: Identitas pengadu, Pokok masalah, Kronologi singkat, Pihak terkait, Kerugian atau dampak, Tuntutan/harapan, Tindak lanjut yang disebut.',
 wawancara:'Buat ringkasan wawancara penelitian dari transkrip berikut dalam bahasa Indonesia. Bagian: Profil narasumber, Tema utama (tiap tema dengan penjelasan singkat dan kutipan pendek beserta cap waktunya), Temuan penting, Hal yang perlu ditanyakan lagi.'};
const SUMTAIL=' Hanya pakai informasi yang ada di transkrip; tulis "tidak disebutkan" bila tidak ada. Sebut cap waktu [m:ss] untuk fakta penting. Teks polos tanpa markdown tebal. Balas hanya dengan hasilnya.';
function aiErr(e){const c=e&&e.code;if(ctrl&&ctrl.signal.aborted)return'Dihentikan.';return c==='no_key'?'Belum ada kunci API Gemini. Buka Pengaturan AI di kiri bawah.':c==='bad_key'?'Kunci API Gemini ditolak. Periksa lagi di Pengaturan AI.'+(e.message?' ('+e.message+')':''):c==='bad_model'?'Nama model Gemini tidak ditemukan. Kosongkan kolom Model di Pengaturan AI.':c==='rate_limited'?'Kuota Gemini habis atau terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.':c==='network'?'Tidak bisa terhubung ke Gemini. Periksa koneksi internet.':c==='blocked'?'Gemini menolak memproses teks ini.':'Gemini gagal memproses'+(e&&e.status?' ('+e.status+(e.message?': '+e.message:'')+')':'')+'. Coba lagi nanti.'}
async function runRapi(){
 const size=50,n=Math.ceil(cur.segs.length/size),kata=(cur.meta.m_kata||'').trim();let c=0;
 for(let b=0;b<n;b++){aiS.textContent='Merapikan… bagian '+(b+1)+' dari '+n;const from=b*size,part=cur.segs.slice(from,from+size);
  const ctx=from?'Konteks sebelumnya (jangan dibalas):\n'+cur.segs.slice(Math.max(0,from-3),from).map(x=>x.t).join('\n')+'\n\n':'';
  const r=await sample(P.rapi+(kata?'\n\nNama dan istilah yang benar (pakai ejaan ini bila ada kata yang bunyinya mirip): '+kata:'')+(metaTxt()?'\n\nKonteks:\n'+metaTxt():'')+'\n\n'+ctx+'Baris:\n'+numbered(part,from),{signal:ctrl.signal,cache:false});
  for(const[i,v]of parseLines(r.text))if(i>=from&&i<from+part.length&&v&&v!==cur.segs[i].t){cur.segs[i].t=v;c++}
  render();save()}
 return c+' kalimat diperbaiki.'}
async function runBicara(){
 const size=80,n=Math.ceil(cur.segs.length/size),ns=cur.nspk||0,names={};let known='';
 for(let b=0;b<n;b++){aiS.textContent='Mengenali pembicara… bagian '+(b+1)+' dari '+n;const from=b*size,part=cur.segs.slice(from,from+size);
  const ctx=from?'Baris sebelumnya beserta nomor pembicaranya (jangan dibalas):\n'+cur.segs.slice(Math.max(0,from-6),from).map((x,j)=>'['+(Math.max(0,from-6)+j+1)+'] (pembicara '+String(x.sp).replace('S','')+') '+x.t).join('\n')+'\n\n':'';
  const r=await sample(P.bicara+(ns?' Jumlah pembicara: '+(ns>=5?'5 atau lebih':ns)+'.':' Tentukan sendiri jumlah pembicaranya (sering 2).')+(known?'\n\nPembicara yang sudah dikenali: '+known:'')+(metaTxt()?'\n\nKonteks:\n'+metaTxt():'')+'\n\n'+ctx+'Baris:\n'+numbered(part,from),{signal:ctrl.signal,cache:false});
  for(const[i,v]of parseLines(r.text)){const k=parseInt(v,10);if(i>=from&&i<from+part.length&&k>0&&k<10)cur.segs[i].sp='S'+k}
  for(const l of r.text.split('\n')){const m=/^\s*#\s*(\d+)\s*=\s*(.+)$/.exec(l);if(m&&!names[m[1]])names[m[1]]=m[2].trim().slice(0,40)}
  const used=[...new Set(cur.segs.map(x=>x.sp).filter(Boolean))].sort();
  cur.spk={};used.forEach(id=>{const k=id.slice(1);cur.spk[id]=names[k]||('Pembicara '+k)});
  known=used.map(id=>'#'+id.slice(1)+' = '+cur.spk[id]).join(', ');render();renderSpk();save()}
 return Object.keys(cur.spk).length+' pembicara dikenali. Klik nama untuk mengganti.'}
async function runTanya(){
 const find=rx=>spIds().find(id=>rx.test(cur.spk[id]||''));
 const P0=find(/wawancara|penanya|interview|moderator/i)||newSpk('Pewawancara'),N0=find(/narasumber|responden|pengadu/i)||newSpk('Narasumber');let L0=null;
 const items=[];
 cur.segs.forEach(x=>{const words=x.t.split(/\s+/).filter(Boolean),parts=[];let c='';
  for(const w of words){if(c&&(c.length+w.length>900)){parts.push(c);c=''}c+=(c?' ':'')+w}if(c)parts.push(c);
  const L=parts.reduce((a,q)=>a+q.length,0)||1,D=x.s==null?0:((x.e??x.s)-x.s);let t=x.s;
  parts.forEach(q=>{const s0=t;if(t!=null)t+=D*q.length/L;items.push({s:s0,e:t,t:q,sp:x.sp})})});
 const batches=[];let b=[],n=0;for(const it of items){if(b.length&&(n+it.t.length>3500||b.length>=12)){batches.push(b);b=[];n=0}b.push(it);n+=it.t.length}if(b.length)batches.push(b);
 const out=[];let done=0,turns=0;
 try{
  for(let bi=0;bi<batches.length;bi++){aiS.textContent='Memisahkan tanya-jawab… bagian '+(bi+1)+' dari '+batches.length;
   const B=batches[bi],prev=out.slice(-3).map(x=>(cur.spk[x.sp]||'?')+': '+x.t).join('\n');
   const r=await sample(P.tanya+(metaTxt()?'\n\nKonteks:\n'+metaTxt():'')+(prev?'\n\nGiliran sebelumnya (jangan dibalas):\n'+prev:'')+'\n\nPotongan:\n'+B.map((it,j)=>'['+(j+1)+'] '+it.t).join('\n'),{signal:ctrl.signal,cache:false});
   const m=new Map();for(const l of r.text.split('\n')){const q=/^\s*\[(\d+)\]\s*([PNL])\s*:\s*(.+)$/i.exec(l);if(q){const k=+q[1]-1;if(!m.has(k))m.set(k,[]);m.get(k).push({r:q[2].toUpperCase(),t:q[3].trim()})}}
   B.forEach((it,k)=>{const tt=m.get(k);if(!tt||!tt.length){out.push({s:it.s,e:it.e,t:it.t,sp:it.sp});return}
    const L=tt.reduce((a,q)=>a+q.t.length,0)||1,D=it.s==null?0:((it.e??it.s)-it.s);let t=it.s;
    tt.forEach(q=>{const s0=t;if(t!=null)t+=D*q.t.length/L;const sp=q.r==='P'?P0:q.r==='N'?N0:(L0||(L0=newSpk('Lainnya')));
     out.push({s:s0==null?null:+s0.toFixed(2),e:t==null?null:+t.toFixed(2),t:q.t,sp});turns++})});
   done=bi+1}
 }finally{
  for(let bi=done;bi<batches.length;bi++)batches[bi].forEach(it=>out.push({s:it.s,e:it.e,t:it.t,sp:it.sp}));
  const merged=[];out.forEach(x=>{const l=merged[merged.length-1];if(l&&l.sp===x.sp&&x.sp&&(x.t.length+l.t.length<160)&&!/[.?!]$/.test(l.t)){l.t+=' '+x.t;l.e=x.e}else merged.push(x)});
  cur.segs=merged;render();renderSpk();save()}
 return turns+' giliran bicara dipisahkan. Periksa ulang bagian yang penting.'}
async function runRingkas(){
 aiS.textContent='Menulis ringkasan…';const full=blocks().map(b=>(b.s!=null?'['+hms(b.s)+'] ':'')+(cur.spk[b.sp]?cur.spk[b.sp]+': ':'')+b.t).join('\n');
 const r=await sample(P[cur.sumType||'umum']+SUMTAIL+(metaTxt()?'\n\nKonteks:\n'+metaTxt():'')+'\n\nTranskrip:\n"""\n'+full+'\n"""',{signal:ctrl.signal,cache:false,onText:({text})=>{if(text&&text!=='Thinking...')sumEl.value=text}});
 sumEl.value=r.text.trim();cur.sum=sumEl.value;save();
 return r.truncated?'Ringkasan terpotong karena transkrip sangat panjang.':'Ringkasan selesai. Periksa nama dan angka.'}
document.querySelectorAll('.aib').forEach(b=>b.addEventListener('click',async()=>{
 if(busy||aiBusy||!cur)return;if(!aiCfg().key){openAI('Masukkan kunci API Gemini dulu untuk memakai tombol AI.');return}if(!cur.segs.length){aiS.textContent='Transkrip masih kosong.';return}
 const k=b.dataset.k;snap();ctrl=new AbortController();aiBusy=true;setBusy(false);$('stopAI').hidden=false;
 if(k==='ringkas'){document.querySelector('[data-t=sumP]').click();if(innerWidth<=1240)$('sumP').scrollIntoView({block:'start',behavior:'smooth'})}
 try{aiS.textContent=await(k==='rapi'?runRapi():k==='bicara'?runBicara():k==='tanya'?runTanya():runRingkas())}
 catch(e){aiS.textContent=aiErr(e);render();save()}
 aiBusy=false;setBusy(busy);$('stopAI').hidden=true}));
$('stopAI').addEventListener('click',()=>ctrl&&ctrl.abort());

/* ---------- model Whisper (diunduh otomatis dari Hugging Face) ---------- */
const radios=[...document.querySelectorAll('input[name=mdl]')],mS=$('mS');
function openModel(){$('mdlDlg').hidden=false;syncModelUI();refreshModel()}
$('modelB').addEventListener('click',openModel);
async function refreshModel(){if(!ms)return;for(const m of Object.keys(ms.MODELS))inst[m]=await ms.cached(m);
 if(inst.gpu32&&!inst.gpu16)gpuKey='gpu32';inst.gpu=!!inst[gpuKey];syncModelUI()}
function syncModelUI(){
 $('mSel').value=mdl;radios.forEach(r=>r.checked=r.value===mdl);
 if(!ms){updGo();return}
 for(const m of['small','base','gpu']){const el=$('mst_'+m);el.textContent=inst[m]?'Sudah diunduh':m==='gpu'&&gpuChecked&&!gpuOK?'Tidak didukung':'Belum diunduh';el.className=inst[m]?'y':''}
 const gr=document.querySelector('input[name=mdl][value=gpu]');gr.disabled=gpuChecked&&!gpuOK;$('gpuSel').disabled=gr.disabled;$('gpuMB').textContent='±'+ms.MODELS[gpuKey].mb+' MB';
 if(gr.disabled)$('gpuNote').textContent='Browser atau laptop ini tidak menyediakan WebGPU. Coba Chrome terbaru di laptop dengan kartu grafis.';
 const M=ms.MODELS[RK(mdl)];
 $('mSteps').hidden=!!inst[mdl];$('mDone').hidden=!inst[mdl];$('mOk').textContent='✓ '+M.nama+' sudah tersimpan di browser';
 $('mWill').textContent=M.nama+' (±'+M.mb+' MB) akan diunduh otomatis saat transkrip pertama.';
 $('mDot').className='dot'+(inst[mdl]?' y':'');$('mLbl').textContent=M.nama;
 updGo()}
radios.forEach(r=>r.addEventListener('change',()=>{mdl=r.value;lsSet('ibnutranskrip-model-v3',mdl);mS.textContent='';syncModelUI()}));
// Unduh model sekarang (tanpa menunggu transkrip pertama).
$('mPre').addEventListener('click',()=>{
 if(busy){say('Tunggu transkripsi selesai dulu.');return}
 const MK=RK(mdl),w=new Worker(new URL('js/worker.js',location.href),{type:'module'});$('mPre').disabled=true;mS.style.color='';mS.textContent='Menyiapkan unduhan…';
 const end=t=>{w.terminate();$('mPre').disabled=false;mS.textContent=t;refreshModel()};
 w.onerror=()=>end('Gagal memuat mesin transkripsi.');
 w.onmessage=e=>{const m=e.data;if(m.type==='load')mS.textContent='Mengunduh… '+(m.loaded/1048576).toFixed(0)+(m.total?' / '+(m.total/1048576).toFixed(0):'')+' MB';
  else if(m.type==='ready')end('Model siap dipakai.');else if(m.type==='error')end('Gagal: '+m.message)};
 w.postMessage({type:'init',model:MK})});
$('mDel').addEventListener('click',async()=>{if(busy)return;await ms.clear(RK(mdl)).catch(()=>{});await refreshModel();mS.textContent='Model dihapus dari browser ini. Akan diunduh lagi bila dipakai.'});
/* uji kartu grafis */
$('gRun').addEventListener('click',async()=>{
 if(busy){say('Tunggu transkripsi selesai dulu.');return}
 const out=$('gOut'),L=[];const log=t=>{L.push(t);out.textContent=L.join('\n')};out.hidden=false;$('gCopy').hidden=false;$('gRun').disabled=true;$('gS').textContent='Menguji…';
 log('Browser: '+navigator.userAgent);log('Cross-origin isolated (multi-thread): '+(window.crossOriginIsolated?'ya':'tidak'));
 try{if(!navigator.gpu)log('navigator.gpu: TIDAK ADA');else{const ad=await navigator.gpu.requestAdapter();if(!ad)log('Adapter: TIDAK DITEMUKAN');else{const i=ad.info||{};
  log('GPU: '+[i.vendor,i.architecture,i.device,i.description].filter(Boolean).join(' / '));log('shader-f16: '+(ad.features.has('shader-f16')?'ya':'tidak'));
  log('maxBufferSize: '+Math.round(ad.limits.maxBufferSize/1048576)+' MB · maxStorageBufferBindingSize: '+Math.round(ad.limits.maxStorageBufferBindingSize/1048576)+' MB')}}}catch(e){log('Adapter error: '+e)}
 log('Model kartu grafis: '+gpuKey+(inst.gpu?' (sudah diunduh)':' (akan diunduh ±'+ms.MODELS[gpuKey].mb+' MB)'));
 const w=new Worker(new URL('js/worker.js',location.href),{type:'module'}),t0=performance.now();let tl=0;
 const end=(ok,msg)=>{log(msg);w.terminate();$('gRun').disabled=false;$('gS').textContent=ok?'Berhasil':'Gagal';refreshModel()};
 const to=setTimeout(()=>end(false,'Waktu habis: model belum siap setelah 10 menit.'),600000);
 w.onerror=e=>{clearTimeout(to);end(false,'Worker error: '+(e.message||'tidak diketahui'))};
 w.onmessage=e=>{const m=e.data;
  if(m.type==='load'){const pc=m.total?Math.round(m.loaded/m.total*100):0;if(pc>=tl+25){tl=pc;log('Memuat model… '+pc+'%')}}
  else if(m.type==='ready'){log('Model siap dalam '+((performance.now()-t0)/1000).toFixed(1)+' dtk. Mencoba 10 detik audio uji…');
   const a=new Float32Array(SR*10);for(let k=0;k<a.length;k++)a[k]=Math.sin(k/SR*2*Math.PI*220)*0.2*(Math.floor(k/SR)%2);
   w.t1=performance.now();w.postMessage({type:'job',i:0,audio:a,off:0,wEnd:10,language:'indonesian'},[a.buffer])}
  else if(m.type==='res'){clearTimeout(to);end(true,'Berhasil: 10 detik audio diproses dalam '+((performance.now()-w.t1)/1000).toFixed(1)+' dtk.')}
  else if(m.type==='error'){clearTimeout(to);end(false,'ERROR: '+m.message)}};
 log('Memuat model '+gpuKey+' ke kartu grafis…');w.postMessage({type:'init',model:gpuKey})});
$('gCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('gOut').textContent);say('Hasil uji disalin.')}catch(e){say('Tidak bisa menyalin; pilih teksnya lalu Ctrl+C.')}});

/* ---------- sidebar seluler ---------- */
function closeSb(){$('sb').classList.remove('open')}
$('menuB').addEventListener('click',e=>{e.stopPropagation();$('sb').classList.toggle('open')});
document.addEventListener('click',e=>{if($('sb').classList.contains('open')&&!$('sb').contains(e.target))closeSb()});
$('newB').addEventListener('click',showNew);

/* ---------- mulai ---------- */
{const v=lsGet('ibnutranskrip-model-v3');let old=null;try{old=localStorage.getItem('ibnutranskrip-model')}catch(e){}mdl=v==='base'||v==='small'||v==='gpu'?v:old==='base'?'base':'small'}
migrate();renderList();
if(idx.length){openProj([...idx].sort((a,b)=>b.created-a.created)[0].id)}else showNew();
import(new URL('js/models.js',location.href).href).then(async m=>{ms=m;await detectGPU();await refreshModel()})
 .catch(()=>{$('mLbl').textContent='Model Whisper';say('Gagal memuat daftar model.')});
setBusy(false);syncAI();
{const d=speechDict();if(d)bindDict(d);else $('liveNote').textContent=dictMsg();if(cur&&cur.live)liveUI()}
}
