/* Подборки, волна, итоги года, вкладки поиска, подсказки, меню трека */
/* ===== 2.1 ===== */
/* только русские, украинские и английские треки в подборках и чартах (по буквам и частым словам, точность не 100%) */
const okLang=t=>{const s=((t&&t.title)||'')+' '+((t&&(t.artist||t.by))||'');
  if(/[^\u0000-ɏЀ-ӿ -⯿︀-️\uD800-\uDFFF]/.test(s))return false;
  if(/[À-ɏ¿¡әғқңөұүһђјљњћџѓќѕўӣӯҳҷ]/i.test(s))return false;
  return !/(^|\s)(el|la|los|las|que|mi|tu|amor|corazon|ich|und|nicht|je|não|você)(\s|$)/i.test((t&&t.title)||'')};
const lf=l=>Array.isArray(l)?l.filter(okLang):l;
{const s=similarTo;similarTo=async t=>lf(await s(t));
 const l=load;load=(n,fn)=>l(n,()=>fn().then(lf));}

/* ---------- Моя волна ---------- */
let waveOn=false,waveBusy=false;
const banned=()=>store.get('wban',{k:[],a:{}});
const waveOk=(t,seen)=>{const b=banned();return !seen.has(key(t))&&!b.k.includes(key(t))&&(b.a[t.artist]||0)<2&&okLang(t)};
const mixUp=l=>l.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
async function waveMore(){
  const likes=L.fav.length?L.fav:L.recent;
  const seeds=mixUp(likes).slice(0,3);
  const rs=await Promise.allSettled(seeds.map(t=>similarTo({...t})));
  const seen=new Set(queue.map(key));
  let out=rs.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(t=>waveOk(t,seen)&&seen.add(key(t)));
  if(!out.length)out=likes.filter(t=>!queue.slice(-20).some(q=>key(q)===key(t)));
  return mixUp(out).slice(0,20);
}
async function waveStart(){
  if(!L.fav.length&&!L.recent.length)return toast('Поставь пару лайков, и волна заиграет');
  toast('Моя волна: подбираю…');queue=[];
  const l=await waveMore();if(!l.length)return toast('Ничего не нашлось');
  L.wave=l;waveOn=true;play('wave',0);waveOn=true;draw();
}
{const p=play;play=(n,i)=>{if(n!=='wave')waveOn=false;return p(n,i)};
 const s=start;start=async function(t){
  const r=s(t);
  if(waveOn&&!waveBusy&&queue.length-idx<=4){waveBusy=true;waveMore().then(l=>{if(waveOn)queue.push(...l);qRender()}).finally(()=>waveBusy=false)}
  return r}}
function waveNo(){
  if(!cur)return;const b=banned();b.k=[...b.k,key(cur)].slice(-500);b.a[cur.artist]=(b.a[cur.artist]||0)+1;store.set('wban',b);
  queue=queue.filter((t,i)=>i<=idx||t.artist!==cur.artist);toast('Понял, такого будет меньше');step(1);
}
async function waveYes(){
  if(!cur)return;const t=cur;toast('Ищу похожее…');
  try{const seen=new Set(queue.map(key));const l=(await similarTo({...t})).filter(x=>waveOk(x,seen)).slice(0,6);
    queue.splice(idx+1,0,...l);qRender();toast(l.length?'Добавил похожее: '+l.length:'Похожих не нашлось')}catch{toast('Не получилось найти похожее')}
}
{const h=homeHTML;homeHTML=()=>{const x=h(),bar=`<div class="wv"><button class="w1" data-w="go">∞ Моя волна</button>${waveOn?'<button data-w="no">Не то</button><button data-w="yes">Ещё такого</button>':''}<button data-w="year">Итоги года</button></div>`;
  return x.replace(/(<div class="mzs">|<p class="st">)/,bar+'$1')}}

/* ---------- Итоги года ---------- */
const YR=()=>new Date().getFullYear();
function wrData(){
  const all=store.get('wr',{}),y=YR();
  if(!all[y]){const d=all[y]={n:0,sec:0,t:{},a:{},g:{}};
    store.get('plays',[]).filter(p=>new Date(p.t).getFullYear()===y).forEach(p=>wrAdd(d,p.k,p.a,p.g));d.sec=d.n*150;store.set('wr',all)}
  return all;
}
function wrAdd(d,k,a,g){d.n++;d.t[k]=(d.t[k]||0)+1;if(a)d.a[a]=(d.a[a]||0)+1;if(g)d.g[g]=(d.g[g]||0)+1}
{const lp=logPlay;logPlay=t=>{const all=wrData();wrAdd(all[YR()],key(t),t.artist,t.genre);store.set('wr',all);lp(t)}}
setInterval(()=>{if(!playing)return;const all=wrData();all[YR()].sec+=10;store.set('wr',all)},10000);
function wrCard(title,rows,hue,big){
  const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d');
  const g=x.createLinearGradient(0,0,1080,1350);g.addColorStop(0,`hsl(${hue} 80% 55%)`);g.addColorStop(1,`hsl(${hue+70} 70% 14%)`);
  x.fillStyle=g;x.fillRect(0,0,1080,1350);
  x.fillStyle='rgba(255,255,255,.1)';for(let i=0;i<22;i++)for(let j=0;j<22;j++){x.beginPath();x.arc(620+i*26,j*26+20,Math.max(0,11-Math.hypot(i-11,j-11)),0,7);x.fill()}
  const fit=(s,w)=>{s=String(s);while(x.measureText(s).width>w&&s.length>2)s=s.slice(0,-2)+'…';return s};
  x.fillStyle='#fff';x.font='600 36px system-ui';x.fillText('Alkonov music · '+YR(),80,120);
  x.font='800 76px system-ui';x.fillText(fit(title,920),80,330);
  if(big!=null){x.font='800 240px system-ui';x.fillText(String(big),70,760);x.font='600 54px system-ui';x.fillText('минут с музыкой',80,860)}
  else (rows.length?rows:['Пока нет данных']).forEach((r,i)=>{const y=500+i*150;x.font='800 80px system-ui';x.globalAlpha=.6;x.fillText(String(i+1),80,y);x.globalAlpha=1;x.font='700 50px system-ui';x.fillText(fit(r,780),200,y-8)});
  return c;
}
function wrView(){
  const d=wrData()[YR()],top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);
  const cards=[wrCard('Твой год',[],265,Math.round(d.sec/60)),
    wrCard('Топ треков',top(d.t).map(k=>{const t=histTrack(k);return t?t.title+' · '+t.artist:k}),335),
    wrCard('Топ исполнителей',top(d.a),200),wrCard('Топ жанров',top(d.g),25)];
  const p=$('#page');p.innerHTML=`<div class="view in"><div class="rh"><button class="back" data-w="back">Назад</button></div><h2>Итоги ${YR()}</h2><p class="st">Прослушиваний: ${d.n}. Нажми «Сохранить», чтобы поделиться карточкой.</p><div class="wcs"></div></div>`;
  p.scrollTop=0;V='wr';
  cards.forEach((c,i)=>{const f=document.createElement('figure');f.style.animationDelay=i*.1+'s';const b=document.createElement('button');b.className='btn';b.textContent='Сохранить';
    b.onclick=()=>{const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=`alkonov-${YR()}-${i+1}.png`;a.click()};
    f.append(c,b);p.querySelector('.wcs').append(f)});
}
{const d=draw;draw=a=>{if(V==='wr')return;d(a);if(V==='search')tabsInit()}}
$('#page').addEventListener('click',e=>{const b=e.target.closest('[data-w]');if(!b)return;
  ({go:waveStart,no:waveNo,yes:waveYes,year:wrView,back:()=>go('home')})[b.dataset.w]()});

/* ---------- вкладки поиска ---------- */
const TABS=['Все','Треки','Артисты','Альбомы','Плейлисты','Жанры','По тексту'];
let stab='Все',sq='',tTok=0,tItems=[];
function tabsInit(){
  const f=$('#sf');if(!f||$('#stabs'))return;
  f.insertAdjacentHTML('afterend',`<div class="stabs" id="stabs">${TABS.map(t=>`<button type="button" data-tab="${t}" class="${t===stab?'on':''}">${t}</button>`).join('')}</div><div id="tres" hidden></div>`);
  if(sq)$('#q').value=sq;tabShow();
}
{const s=search;search=q=>{sq=q;tabShow();return s(q)}}
async function tabShow(){
  const r=$('#sres'),box=$('#tres');if(!box)return;
  const plain=stab==='Все'||stab==='Треки',tok=++tTok;r.hidden=!plain;box.hidden=plain;if(plain)return;
  if(stab==='Жанры'){box.innerHTML=`<div class="gns">${['Поп','Рок','Хип-хоп','Электроника','Танцевальная','R&B','Инди','Метал','Джаз','Блюз','Классика','Фолк','Кантри','Регги','Латино'].map((g,i)=>`<button class="gn" style="--h:${i*47%360}" data-gn="${g}">${g}</button>`).join('')}</div>`;return}
  const q=sq.trim(),none='<p class="st">Ничего не найдено</p>';
  if(!q){box.innerHTML='<p class="st">Введи запрос и нажми «Найти»</p>';return}
  box.innerHTML='<p class="st">Ищу…</p>';const tab=stab;
  try{
    let l=[];
    if(tab==='Плейлисты')l=(await ytmPlaylists(q)).map(p=>({...p,sub:p.by,pic:p.cover}));
    else if(tab==='По тексту'){const a=await getJSON('https://lrclib.net/api/search?q='+enc(q)),n=q.toLowerCase();
      l=a.filter(x=>(x.plainLyrics||'').toLowerCase().includes(n)).slice(0,24).map(x=>({title:x.trackName,sub:x.artistName,pic:''}))}
    else{const re=tab==='Артисты'?/^UC/:/^MPRE/,seen=new Set();
      deep(await ytm('search',{query:q}),'musicResponsiveListItemRenderer').concat(deep(await ytm('search',{query:q+(tab==='Артисты'?' artist':' album')}),'musicResponsiveListItemRenderer')).forEach(x=>{
        const id=x.navigationEndpoint?.browseEndpoint?.browseId;if(!re.test(id||'')||seen.has(id))return;seen.add(id);
        const col=i=>rcol(x.flexColumns?.[i]).map(y=>y.text).join('').trim(),th=x.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        l.push({id,title:col(0),sub:col(1),pic:upc(th&&th.length?th[th.length-1].url:'')})})}
    if(tok!==tTok)return;tItems=l;
    box.innerHTML=l.length?`<div class="rels">${l.map((x,i)=>`<button class="cd" data-ti="${i}"><div class="cc" style="${x.pic?`background-image:url('${esc(x.pic)}')`:''}"></div><b>${esc(x.title)}</b><span>${esc(x.sub||'')}</span></button>`).join('')}</div>`:none;
  }catch(e){if(tok===tTok)box.innerHTML=`<p class="st">${esc(e.message)}</p>`}
}
$('#page').addEventListener('click',async e=>{
  const tb=e.target.closest('[data-tab]');
  if(tb){stab=tb.dataset.tab;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b===tb));return tabShow()}
  const g=e.target.closest('[data-gn]');
  if(g){stab='Треки';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===stab));$('#q').value=g.dataset.gn;return search(g.dataset.gn)}
  const c=e.target.closest('[data-ti]');if(!c)return;const x=tItems[+c.dataset.ti];
  try{
    if(stab==='Артисты')return openArtist(x.title,{src:'ytm',aid:x.id,artist:x.title,arts:[x.title]},true);
    if(stab==='По тексту'){stab='Треки';document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===stab));const q=x.sub+' '+x.title;$('#q').value=q;return search(q)}
    const tr=stab==='Альбомы'?await ytmAlbum({id:x.id,cover:x.pic}):await ytmPlaylist(x.id);
    if(!tr.length)throw new Error('пусто');relTitle=x.title;relPlId=null;relFrom='search';ST.relTracks='';L.relTracks=tr;go('rel');
  }catch(err){toast('Не удалось открыть: '+err.message)}
});

/* ---------- подсказки прямо в поле ---------- */
let ytSug=[],sgT=0;
{const sl=sugList;sugList=q=>{const a=sl(q),have=new Set(a.map(x=>x.txt.toLowerCase()));
  if(q.trim())ytSug.forEach(t=>{if(!have.has(t.toLowerCase()))a.push({txt:t,kind:'t'})});return a.slice(0,8)};
 const sd=sugDraw;sugDraw=()=>{sd();ghost()}}
function ghost(){
  const i=$('#q');if(!i)return;let g=$('#ghost');
  if(!g){g=document.createElement('div');g.id='ghost';i.parentNode.append(g)}
  const v=i.value,m=v&&sugList(v).find(x=>x.txt.toLowerCase().startsWith(v.toLowerCase())),cs=getComputedStyle(i);
  Object.assign(g.style,{left:i.offsetLeft+'px',top:i.offsetTop+'px',width:i.offsetWidth+'px',height:i.offsetHeight+'px',font:cs.font,padding:cs.padding,border:cs.border,borderColor:'transparent',boxSizing:'border-box'});
  g.dataset.full=m?m.txt:'';g.innerHTML=m?esc(v)+'<i>'+esc(m.txt.slice(v.length))+'</i>':'';
}
$('#page').addEventListener('input',e=>{if(e.target.id!=='q')return;sq=e.target.value;clearTimeout(sgT);const v=e.target.value.trim();
  if(!v){ytSug=[];return}
  sgT=setTimeout(async()=>{try{const d=await ytm('music/get_search_suggestions',{input:v});
    ytSug=deep(d,'searchSuggestionRenderer').map(x=>(x.suggestion?.runs||[]).map(r=>r.text).join('')).filter(Boolean);
    if($('#q')&&document.activeElement===$('#q'))sugDraw()}catch(e){elog('discover.js:147',e)}},250)});
$('#page').addEventListener('keydown',e=>{if(e.target.id!=='q')return;const g=$('#ghost');
  if((e.key==='Tab'||(e.key==='ArrowRight'&&e.target.selectionStart===e.target.value.length))&&g&&g.dataset.full){e.preventDefault();e.target.value=sq=g.dataset.full;sugDraw()}});

/* ---------- меню трека ---------- */
ctxMenu=(x,y,t)=>{
  closeCtx();const fav=L.fav.some(z=>key(z)===key(t));
  const quick=[[fav?'♥':'♡','Лайк',()=>favT(t)],['＋','В «Мой плейлист»',()=>myAdd(t)],['≡','В конец очереди',()=>enqueue(t,false)],['↗','Поделиться',()=>shareT(t)]];
  const list=[['✦  Вкус по треку',async()=>{toast('Собираю похожее…');try{const l=await similarTo({...t});if(!l.length)throw 0;L.hero=[t,...l];play('hero',0)}catch{toast('Похожих не нашлось')}}],
    ['▷  Следующим',()=>enqueue(t,true)],
    ...(arNames(t).length?[['◉  К исполнителю',()=>openArtist(arNames(t)[0],t,true)]]:[]),
    ...(OFF_SRC.includes(t.src)?[['⤓  Кешировать / удалить',()=>dlToggle(t)]]:[])];
  const all=[...quick.map(q=>q[2]),...list.map(q=>q[1])];
  const m=document.createElement('div');m.className='ctx cm';
  m.innerHTML=`<div class="hd" style="${t.cover?`background-image:url('${esc(t.cover)}')`:''}"><div><b>${esc(t.title)}</b><span>${esc(t.artist||'')}</span></div></div><div class="qa">${quick.map((q,i)=>`<button data-i="${i}" title="${q[1]}" aria-label="${q[1]}">${q[0]}</button>`).join('')}</div><div class="ls">${list.map((q,i)=>`<button data-i="${i+4}">${q[0]}</button>`).join('')}</div>`;
  document.body.appendChild(m);
  m.style.left=Math.max(8,Math.min(x,innerWidth-m.offsetWidth-8))+'px';m.style.top=Math.max(8,Math.min(y,innerHeight-m.offsetHeight-8))+'px';
  m.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;closeCtx();all[+b.dataset.i]()});ctxEl=m;
};
/* правый клик также по карточкам и чарту треков (строки .row уже обрабатываются) */
document.addEventListener('contextmenu',e=>{
  const c=e.target.closest('.cd[data-l],.chr[data-k="t"]');if(!c)return;
  const t=c.dataset.l?L[c.dataset.l]?.[+c.dataset.i]:L.chart[+c.dataset.i];if(t){e.preventDefault();ctxMenu(e.clientX,e.clientY,t)}
});

/* ---------- три точки на вступлении и проигрышах ---------- */
const DOTS='<span class="dt"><s></s><s></s><s></s></span>';
{const ll=loadLyrics;loadLyrics=async t=>{
  const p=ll(t);const bx=$('#lyr');if(!LY[key(t)])bx.innerHTML=`<p class="ln">${DOTS}</p>`;
  await p;const d=LY[key(t)];
  if(!cur||key(cur)!==key(t)||!d||!d.synced||!lines.length||lines.some(l=>l.x===''))return;
  const gaps=[...d.synced.matchAll(/^\[(\d+):(\d+(?:\.\d+)?)\][ \t♪]*$/gm)].map(m=>+m[1]*60+ +m[2])
    .filter(g=>{const n=lines.find(l=>l.t>g);return n&&n.t-g>4});
  if(lines[0].t>1.5)gaps.unshift(0);
  if(!gaps.length)return;
  lines=[...lines.filter(l=>l.x!=='♪'),...gaps.map(g=>({t:g,x:''}))].sort((a,b)=>a.t-b.t);lyrRender();
}}
new MutationObserver(()=>{$('#lyr').querySelectorAll('.ln').forEach(e=>{if(!e.firstChild&&lines[+e.dataset.i]?.x==='')e.innerHTML=DOTS})}).observe($('#lyr'),{childList:true});
setInterval(()=>{if(!FO||lyI<0||!lines[lyI]||lines[lyI].x!==''||!lines[lyI+1])return;
  const f=(lyrPos()+(CFG.lyOff||0)-lines[lyI].t)/(lines[lyI+1].t-lines[lyI].t);
  $('#lyr').children[lyI]?.querySelectorAll('s').forEach((s,i)=>s.style.opacity=f>(i+.5)/3?1:.3)},120);
draw();
