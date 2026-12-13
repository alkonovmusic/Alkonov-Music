/* Мобильная версия (работает при <html class="mob">) */
/* ===== 2.0 mobile-only (работает только когда <html class="mob">; ПК-версия не затрагивается) ===== */
(function(){
if(!document.documentElement.classList.contains('mob'))return;
const $$=(s,r)=>[...(r||document).querySelectorAll(s)];
const ic=d=>`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const I={play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',next:'M16 5h2v14h-2zM4 5v14l10.5-7z',prev:'M6 5h2v14H6zM20 5v14L9.5 12z',
 shf:'M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z',
 rpt:'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',down:'M6 9l6 6 6-6',q:'M4 6h12v2H4zM4 11h12v2H4zM4 16h7v2H4zM15 15v6l5-3z',
 heart:'M12 21s-7.5-4.6-9.6-9.2C1 8.4 2.9 5 6.3 5c2 0 3.5 1.1 4.2 2.4h3C14.2 6.1 15.700 5 17.700 5c3.400 0 5.300 3.400 3.900 6.800C19.500 16.400 12 21 12 21z',
 lyr:'M5 5h14v3h-5.5v11h-3V8H5z',dis:'M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z',more:'M12 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 7a2 2 0 1 0 0-4 2 2 0 0 0 0-4z'};
const fill=d=>`<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;

/* ---------- маленькое уведомление внизу ---------- */
const mt=document.createElement('div');mt.id='mtoast';document.body.appendChild(mt);
let mtT=0;function say(m){mt.textContent=m;mt.classList.add('on');clearTimeout(mtT);mtT=setTimeout(()=>mt.classList.remove('on'),2600)}

/* ---------- 1. нижняя навигация ---------- */
const nav=document.createElement('nav');nav.id='mnav';nav.setAttribute('aria-label','Навигация');
const NAV=[['home','Главная','M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z'],['search','Поиск','M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.500-3.500'],
 ['fav','Избранное','M12 20.500s-7.500-4.500-7.500-10A4.500 4.500 0 0 1 12 7.500a4.500 4.500 0 0 1 7.500 3c0 5.500-7.500 10-7.500 10z'],['shop','Магазин','M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1'],['profile','Профиль','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.800-3.600 3.700-5.500 7.500-5.500s6.700 1.900 7.500 5.500']];
nav.innerHTML=NAV.map(n=>`<button data-n="${n[0]}" aria-label="${n[1]}">${ic(n[2])}<span>${n[1]}</span></button>`).join('');
document.body.appendChild(nav);
nav.onclick=e=>{const b=e.target.closest('button');if(!b)return;closeMfp();
  if(b.dataset.n==='profile'){const m=$('#meb');if(m)m.click();else go('profile')}
  else if(b.dataset.n==='shop'){if(typeof shopOpen==='function')shopOpen()}else go(b.dataset.n)};
function syncNav(){const v=(typeof V!=='undefined'?V:'home'),a=v==='rel'?'home':(['profile','social','friends','user'].includes(v)?'profile':v);
  $$('#mnav button').forEach(b=>b.classList.toggle('on',b.dataset.n===a))}

/* ---------- 2. полноэкранный плеер со свайпами ---------- */
const mfp=document.createElement('section');mfp.id='mfp';mfp.setAttribute('aria-label','Плеер');
mfp.innerHTML=`<div class="bg" id="mfbg"></div><div class="mh"><button id="mfx" aria-label="Свернуть">${fill(I.down)}</button><span>Сейчас играет</span><button id="mfq" aria-label="Очередь">${fill(I.q)}</button></div>
<div class="mc"><div id="mfc"></div></div><div class="mt"><b id="mft"></b><span id="mfa"></span></div>
<div class="ms"><input type="range" id="mfs" min="0" max="1000" value="0" aria-label="Перемотка"><div><span id="mfcu">0:00</span><span id="mfd">0:00</span></div></div>
<div class="mb"><button id="mshf" aria-label="Перемешать">${fill(I.shf)}</button><button id="mprev" aria-label="Предыдущий">${fill(I.prev)}</button><button class="pl" id="mpp" aria-label="Пауза">${fill(I.play)}</button><button id="mnext" aria-label="Следующий">${fill(I.next)}</button><button id="mrpt" aria-label="Повтор">${fill(I.rpt)}</button></div>
<div class="mx"><button id="mfv" aria-label="В избранное">${fill(I.heart)}</button><button id="mfl" aria-label="Текст песни">${fill(I.lyr)}</button><button id="mfd" aria-label="Не нравится">${fill(I.dis)}</button></div>`;
document.body.appendChild(mfp);
const g=id=>document.getElementById(id);
function openMfp(){if(!cur)return;
  const pc=document.getElementById('pc'),c=g('mfc'),r1=pc&&pc.getBoundingClientRect();
  mfp.style.transition='';mfp.style.transform='';
  mfp.classList.add('open');document.body.classList.add('mfp-on');sync(true);
  /* обложка «перелетает» из мини-плеера на своё место */
  if(r1&&r1.width>8&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
    const r2=c.getBoundingClientRect();
    if(r2.width>8){
      c.style.transition='none';c.style.transformOrigin='0 0';
      c.style.transform=`translate(${r1.left-r2.left}px,${r1.top-r2.top}px) scale(${r1.width/r2.width})`;
      void c.offsetWidth;
      c.style.transition='transform .65s cubic-bezier(.22,1,.36,1)';c.style.transform='';
      setTimeout(()=>{c.style.transition='';c.style.transformOrigin=''},700)}}}
function closeMfp(){mfp.classList.remove('open');document.body.classList.remove('mfp-on');
  mfp.style.transition='transform .45s cubic-bezier(.22,1,.36,1),opacity .35s,visibility 0s .45s';mfp.style.transform='translateY(12%)';
  setTimeout(()=>{if(!mfp.classList.contains('open')){mfp.style.transition='';mfp.style.transform=''}},480)}
g('mfx').onclick=closeMfp;g('mfq').onclick=()=>$('#qb').click();
g('mpp').onclick=()=>$('#pp').click();g('mprev').onclick=()=>$('#prev').click();g('mnext').onclick=()=>$('#next').click();
g('mshf').onclick=()=>$('#shf').click();g('mrpt').onclick=()=>$('#rpt').click();g('mfv').onclick=()=>$('#fav').click();
g('mfl').onclick=()=>{try{openFO(true)}catch(e){elog('mobile.js:44',e)}};
g('mfd').onclick=()=>{if(!cur)return;try{hideTrack(cur)}catch(e){elog('mobile.js:dis',e)}$('#next').click()};
let seeking=false;const mfs=g('mfs'),bs=()=>$('#seek');
mfs.addEventListener('input',()=>{seeking=true;const s=bs();s.value=mfs.value;s.dispatchEvent(new Event('input',{bubbles:true}))});
mfs.addEventListener('change',()=>{const s=bs();s.value=mfs.value;s.dispatchEvent(new Event('change',{bubbles:true}));seeking=false});
document.addEventListener('click',e=>{ /* тап по мини-плееру открывает большой */
  if(e.target.closest('#bar .now')&&!e.target.closest('button')){e.stopImmediatePropagation();e.preventDefault();openMfp()}},true);
const bp=document.createElement('i');bp.id='mbp';$('#bar').appendChild(bp);
/* свайпы: вниз закрывает, влево/вправо переключают треки */
let sx=0,sy=0,dx=0,dy=0,ax=null,skip=false;
mfp.addEventListener('touchstart',e=>{skip=!!e.target.closest('input[type=range]');const t=e.touches[0];sx=t.clientX;sy=t.clientY;dx=dy=0;ax=null},{passive:true});
mfp.addEventListener('touchmove',e=>{if(skip)return;const t=e.touches[0];dx=t.clientX-sx;dy=t.clientY-sy;
  if(!ax&&(Math.abs(dx)>10||Math.abs(dy)>10))ax=Math.abs(dx)>Math.abs(dy)?'x':'y';
  if(ax==='y'&&dy>0){mfp.style.transition='none';mfp.style.transform=`translateY(${dy}px)`}
  else if(ax==='x'){const c=g('mfc');c.style.transition='none';c.style.transform=`translateX(${dx}px) rotate(${dx/40}deg)`}},{passive:true});
mfp.addEventListener('touchend',()=>{if(skip)return;const c=g('mfc');mfp.style.transition='';c.style.transition='';
  if(ax==='y'&&dy>110){closeMfp()}
  else{mfp.style.transform='';
    if(ax==='x'&&Math.abs(dx)>70){const r=dx<0;c.style.transform=`translateX(${r?-120:120}%)`;
      setTimeout(()=>{c.style.transition='none';c.style.transform=`translateX(${r?120:-120}%)`;$(r?'#next':'#prev').click();
        requestAnimationFrame(()=>requestAnimationFrame(()=>{c.style.transition='';c.style.transform=''}))},180)}
    else c.style.transform=''}
  ax=null});
/* текстовый экран (#fo) тоже закрывается свайпом вниз */
let fy=0;const fo=$('#fo');
fo.addEventListener('touchstart',e=>{fy=e.touches[0].clientY},{passive:true});
fo.addEventListener('touchend',e=>{if(e.changedTouches[0].clientY-fy>120&&fo.scrollTop<=0)openFO(false)},{passive:true});

/* ---------- синхронизация плеера ---------- */
function sync(force){
  syncNav();const s=bs();if(s)bp.style.width=(s.value/10)+'%';
  if(!force&&!mfp.classList.contains('open'))return;
  const cv=getComputedStyle($('#pc')).backgroundImage;
  g('mfc').style.backgroundImage=cv;g('mfbg').style.backgroundImage=cv;
  g('mft').textContent=$('#pt').textContent;g('mfa').textContent=(cur&&cur.artist)||$('#pa').textContent;
  if(!seeking){mfs.value=s.value}g('mfcu').textContent=$('#cur').textContent;g('mfd').textContent=$('#dur').textContent;
  g('mpp').innerHTML=fill(playing?I.pause:I.play);
  try{g('mfv').classList.toggle('on',L.fav.some(z=>key(z)===key(cur)))}catch(e){elog('mobile.js:80',e)}
  g('mshf').classList.toggle('act',$('#shf').classList.contains('on')||$('#shf').getAttribute('aria-pressed')==='true');
  g('mrpt').classList.toggle('act',$('#rpt').classList.contains('on')||$('#rpt').getAttribute('aria-pressed')==='true');
}
setInterval(sync,300);

/* ---------- 3. списки: кнопка «⋮» вместо наведения ---------- */
function addMk(root){$$('.row:not([data-mk])',root).forEach(r=>{r.dataset.mk=1;if(!r.dataset.l)return;
  const b=document.createElement('button');b.className='mk';b.setAttribute('aria-label','Меню трека');b.innerHTML=fill(I.more);r.appendChild(b)})}
document.addEventListener('click',e=>{const b=e.target.closest('.row .mk');if(!b)return;e.stopImmediatePropagation();e.preventDefault();
  const r=b.closest('.row'),t=(L[r.dataset.l]||[])[+r.dataset.i];if(!t)return;
  const q=b.getBoundingClientRect();ctxMenu(Math.max(10,q.left-210),Math.min(q.bottom,innerHeight-380),t)},true);

/* ---------- 4. кэш обложек (Cache API): повторно из сети не грузим ---------- */
const CC='alk-covers-v1',cm=new Map();
async function cvGet(u){if(cm.has(u))return cm.get(u);
  try{const c=await caches.open(CC);let r=await c.match(u);
    if(!r){if(!navigator.onLine)return null;const f=await fetch(u);if(!f||!f.ok)return null;await c.put(u,f.clone());r=f;
      c.keys().then(k=>{if(k.length>600)k.slice(0,k.length-500).forEach(x=>c.delete(x))})}
    const o=URL.createObjectURL(await r.blob());cm.set(u,o);return o}catch(e){return null}}
function cvProc(el){let u='',isImg=el.tagName==='IMG';
  if(isImg){u=el.getAttribute('src')||''}else{const m=(el.style.backgroundImage||'').match(/url\(["']?(https?:[^"')]+)/);u=m?m[1]:''}
  if(!/^https?:/.test(u)||el.__cu===u)return;el.__cu=u;
  cvGet(u).then(o=>{if(!o||el.__cu!==u)return;if(isImg)el.src=o;else el.style.backgroundImage=`url('${o}')`})}
function scan(root){if(root.nodeType!==1)return;
  if(root.matches&&root.matches('img,[style*="background-image"]'))cvProc(root);
  $$('img,[style*="background-image"]',root).forEach(cvProc)}

/* ---------- 5. «только для телефона»: ПК-пункты удаляются из меню, а не прячутся ---------- */
const PCX=['key','ovl','mini','prx'];PCX.forEach(k=>delete SECH[k]);
[SEC,typeof SEC_ALL!=='undefined'?SEC_ALL:[]].forEach(S=>S.forEach(gr=>{gr[1]=gr[1].filter(x=>!PCX.includes(x[0]))}));
[SEC,typeof SEC_ALL!=='undefined'?SEC_ALL:[]].forEach(S=>{if(S[0])S[0][1].splice(1,0,['off','Офлайн и кэш','офлайн кэш обложки скачанные без сети'])});
IC.off='<path d="M12 3v12m0 0-4-4m4 4 4-4M5 20h14"/>';
SECH.sys=()=>`<h3 class="gt">Язык</h3>`+gp(`<div class="srow"><div><b>Язык интерфейса</b><span>Русский, Українська, English</span></div><div class="pfb">${[['ru','Русский'],['uk','Українська'],['en','English']].map(x=>`<button class="btn${LANG===x[0]?' pri':''}" data-act="lang-${x[0]}">${x[1]}</button>`).join('')}</div></div>`)
 +`<h3 class="gt">Звук и переходы</h3>`+gp(`<div class="srow"><div><b>Плавный переход между треками</b><span>Конец трека плавно затихает, следующий плавно набирает громкость</span></div><button class="btn" data-act="xf">${CFG.xf?CFG.xf+' с':'Выкл'}</button></div>`)
 +`<h3 class="gt">Обновления</h3>`+gp(tg('autoupd','Проверять при запуске','При запуске приложение само проверит новую версию и предложит кнопку «Обновить»')+act('upd','Проверить обновления','Версия <span id="appv">…</span>','Проверить')+act('elog','Журнал ошибок','Скопировать, чтобы показать разработчику, если что-то не работает','Скопировать'));
SECH.off=()=>`<h3 class="gt">Скачанные треки</h3>`+gp(`<div class="srow"><div><b>Офлайн-копии</b><span id="moc">Считаю…</span></div><button class="btn" data-mact="dlfav">Скачать избранное</button></div><div id="mol"></div>`)
 +`<h3 class="gt">Кэш обложек</h3>`+gp(`<div class="srow"><div><b>Обложки на устройстве</b><span id="mcc">Считаю…</span></div><button class="btn" data-mact="clrcov">Очистить</button></div>`)
 +`<h3 class="gt">Как это работает</h3>`+gp(`<div class="srow col"><span>Скачиваются треки из прямых ссылок и файлов (меню трека → «Скачать / удалить офлайн»). Обложки сохраняются сами при первом просмотре и потом берутся с устройства. Без сети приложение покажет баннер с кнопкой «Скачанные».</span></div>`);
async function offFill(){
  const d=await odb(),ks=await new Promise(r=>{const q=d.transaction('dl').objectStore('dl').getAllKeys();q.onsuccess=()=>r(q.result||[]);q.onerror=()=>r([])});
  L.dl=ks.map(k=>{try{return mig(histTrack(k))}catch(e){return null}}).filter(Boolean);
  const a=g('moc');if(a)a.textContent=ks.length?ks.length+' шт.':'Пока ничего не скачано';
  const l=g('mol');if(l){l.innerHTML=L.dl.map((t,i)=>row(t,'dl',i)).join('');addMk(l);scan(l)}
  try{const c=await caches.open(CC),n=(await c.keys()).length,b=g('mcc');if(b)b.textContent=n+' шт. в кэше'}catch(e){const b=g('mcc');if(b)b.textContent='недоступно'}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-mact]');if(!b)return;
  if(b.dataset.mact==='clrcov'){try{await caches.delete(CC);cm.clear();say('Кэш обложек очищен');offFill()}catch(x){elog('mobile.js:126',x)}}
  if(b.dataset.mact==='dlfav'){const fl=L.fav.filter(t=>OFF_SRC.includes(t.src));
    if(!fl.length)return say('Из '+L.fav.length+' треков в избранном скачать можно только добавленные по прямой ссылке. SoundCloud и YouTube играют во встроенных плеерах, их скачать нельзя');
    const todo=[];for(const t of fl){if(!(await dlGet(key(t)).catch(()=>null)))todo.push(t)}
    if(!todo.length)return say('Всё, что можно, уже скачано');
    let n=0;for(const t of todo){say('Скачиваю '+(n+1)+' из '+todo.length+'…');await dlToggle(t);n++}
    say('Скачано: '+n);offFill();offPanel()}
  if(b.dataset.mact==='showdl'){try{SS='off';setOpen=true;$('#gear').click()}catch(x){elog('mobile.js:133',x)}}});
/* заметная панель «Офлайн» на странице избранного и значок на уже скачанных треках */
let dlKeys=new Set();
async function dlKeysLoad(){try{const d=await odb();dlKeys=new Set(await new Promise(r=>{const q=d.transaction('dl').objectStore('dl').getAllKeys();q.onsuccess=()=>r(q.result||[]);q.onerror=()=>r([])}))}catch(e){elog('mobile.js:136',e)}
  $$('.row[data-l]').forEach(r=>{const t=(L[r.dataset.l]||[])[+r.dataset.i],c=r.querySelector('.cov');if(!t||!c)return;
    const has=dlKeys.has(key(t)),b=c.querySelector('.mdl');if(has&&!b){const i=document.createElement('i');i.className='mdl';i.innerHTML=fill('M12 4v10m0 0-4-4m4 4 4-4M6 19h12');c.appendChild(i)}else if(!has&&b)b.remove()})}
async function offPanel(){await dlKeysLoad();const el=g('mofs');if(!el)return;
  const can=L.fav.filter(t=>OFF_SRC.includes(t.src)),left=can.filter(t=>!dlKeys.has(key(t))).length;
  el.textContent='Скачано треков: '+dlKeys.size+(can.length?' · можно скачать ещё: '+left:' · из избранного скачиваются только прямые ссылки')+(navigator.onLine?'':' · сети нет')}
function offMount(root){const bar=(root.matches&&root.matches('.fbar'))?root:(root.querySelector&&root.querySelector('.fbar'));
  if(!bar||g('mofp')||V!=='fav')return;
  const d=document.createElement('div');d.id='mofp';d.className='mofp';
  d.innerHTML='<div><b>Офлайн</b><span id="mofs">Считаю…</span></div><div class="bt2"><button class="go" data-mact="dlfav">Скачать избранное</button><button data-mact="showdl">Скачанные</button></div>';
  bar.parentNode.insertBefore(d,bar);offPanel()}
const cleanSet=root=>{$$('h3.gt',root).forEach(h=>{if(/^Discord$/.test(h.textContent.trim())){const n=h.nextElementSibling;if(n&&n.classList.contains('grp'))n.remove();h.remove()}})};

/* ---------- 6. офлайн-баннер ---------- */
const ob=document.createElement('div');ob.id='moffb';ob.hidden=true;ob.innerHTML='<span>Нет сети. Доступны скачанные треки</span><button>Скачанные</button>';document.body.appendChild(ob);
ob.querySelector('button').onclick=()=>{try{SS='off';setOpen=true;$('#gear').click()}catch(e){elog('mobile.js:151',e)}};
const net=()=>{ob.hidden=navigator.onLine};addEventListener('online',net);addEventListener('offline',()=>{net();say('Сеть пропала: работает офлайн-режим')});net();

/* ---------- общий наблюдатель за интерфейсом ---------- */
new MutationObserver(ms=>{for(const m of ms){
  if(m.type==='attributes'){cvProc(m.target);continue}
  m.addedNodes.forEach(n=>{if(n.nodeType!==1)return;addMk(n);scan(n);cleanSet(n);offMount(n);if(n.querySelector&&(n.matches('.row')||n.querySelector('.row')))dlKeysLoad();if(n.querySelector&&(n.querySelector('#moc')||n.id==='moc'))offFill()})}})
 .observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style','src']});
addMk(document);scan(document.body);

/* ---------- 3.0: плавность на телефоне (Android и iPhone) ---------- */
(function(){
const st=document.createElement('style');st.id='m30';
let d='';for(let i=1;i<=12;i++)d+=`html.mob .view.in .row:nth-child(${i}){animation-delay:${.04+i*.035}s}`;
st.textContent=`
html.mob{--m-e:cubic-bezier(.22,1,.36,1);--m-s:cubic-bezier(.34,1.45,.64,1)}
html.mob,html.mob body{overscroll-behavior:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
html.mob #page,html.mob .view,html.mob #qbody{-webkit-overflow-scrolling:touch;overscroll-behavior-y:contain}
html.mob button,html.mob .row,html.mob .rc,html.mob .cc,html.mob .pill{transition:transform .4s var(--m-e),opacity .3s,background-color .3s,box-shadow .4s}
html.mob button:active,html.mob .row:active,html.mob .rc:active,html.mob .cc:active{transform:scale(.94);transition-duration:.1s}
html.mob #mnav button.on svg{animation:m30pop .6s var(--m-s)}
html.mob #mnav button span{transition:opacity .3s}
html.mob #mnav button:not(.on) span{opacity:.75}
@keyframes m30pop{0%{transform:scale(.7) translateY(5px)}60%{transform:scale(1.16)}100%{transform:none}}
@keyframes m30up{from{opacity:0;transform:translateY(22px) scale(.985)}to{opacity:1;transform:none}}
@keyframes m30t{from{opacity:0;transform:scale(.9);filter:blur(12px)}to{opacity:1;transform:none;filter:none}}
@keyframes m30tx{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
html.mob .view.in .row{animation:m30up .6s var(--m-e) both}
${d}
html.mob #mfp{transform:none;opacity:0;transition:opacity .4s var(--m-e),visibility 0s .4s}
html.mob #mfp.open{opacity:1;transition:opacity .45s var(--m-e),visibility 0s}
html.mob #mfp .mt,html.mob #mfp .ms,html.mob #mfp .mb,html.mob #mfp .mx{opacity:0;transform:translateY(28px);transition:opacity .3s,transform .3s}
html.mob #mfp.open .mt,html.mob #mfp.open .ms,html.mob #mfp.open .mb,html.mob #mfp.open .mx{opacity:1;transform:none;transition:opacity .6s var(--m-e),transform .75s var(--m-e)}
html.mob #mfp.open .mt{transition-delay:.06s}html.mob #mfp.open .ms{transition-delay:.11s}html.mob #mfp.open .mb{transition-delay:.16s}html.mob #mfp.open .mx{transition-delay:.21s}
html.mob #mfp #mfc{transition:transform .5s var(--m-e),box-shadow .5s}
html.mob #mfp #mfc.m30t{animation:m30t .65s var(--m-e)}
html.mob #mfp .mt.m30t{animation:m30tx .55s var(--m-e)}
html.mob #mtoast{transition:opacity .4s var(--m-e),transform .5s var(--m-s)}
html.mob #mfp .ms input{transition:height .2s}
html.mob #mfp{background:radial-gradient(85% 55% at 50% -5%,color-mix(in srgb,var(--amb) 75%,#000),transparent 72%),radial-gradient(70% 45% at 100% 100%,color-mix(in srgb,var(--amb) 45%,#000),transparent 70%),var(--bg) !important}
html.mob .row{content-visibility:auto;contain-intrinsic-size:auto 76px}
html.mob #mfp .mx{gap:6px}
html.mob #mfp #mfc{border-radius:32px}html.mob .cov,html.mob .cc,html.mob .ci{border-radius:18px}html.mob .pop,html.mob #mupd .sh,html.mob .grp,html.mob .st-card{border-radius:28px}html.mob .btn,html.mob .pill{border-radius:99px}html.mob #mnav{border-radius:28px 28px 0 0}html.mob #mtoast{border-radius:99px}html.mob input[type=text],html.mob input[type=search],html.mob input:not([type]){border-radius:99px}
html.mob p.st.sk{font-size:0;color:transparent;height:260px;margin:10px 0;border-radius:18px;overflow:hidden;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.13) 50%,transparent 70%) 150% 0/250% 100% no-repeat,repeating-linear-gradient(to bottom,rgba(255,255,255,.07) 0 56px,transparent 56px 72px);animation:m30sh 1.4s linear infinite}
@keyframes m30sh{from{background-position:150% 0,0 0}to{background-position:-50% 0,0 0}}
html.mob.eco *,html.mob.eco *::before,html.mob.eco *::after{backdrop-filter:none !important;-webkit-backdrop-filter:none !important;box-shadow:none !important;text-shadow:none !important}
html.mob.eco #mfp .bg{filter:none !important;opacity:.3 !important}
html.mob.eco #amb{display:none !important}
html.mob.eco #mfp{background:var(--bg) !important}
html.mob.eco .view.in>*,html.mob.eco .view.in .row{animation-duration:.22s !important;animation-delay:0s !important}

@media(prefers-reduced-motion:reduce){html.mob #mfp .mt,html.mob #mfp .ms,html.mob #mfp .mb,html.mob #mfp .mx{opacity:1;transform:none}}
`;
document.head.appendChild(st);
/* при смене трека обложка и название мягко «проявляются» */
const t=document.getElementById('mft'),c=document.getElementById('mfc'),m=t&&t.parentElement;
if(t&&c)new MutationObserver(()=>{[c,m].forEach(e=>{if(!e)return;e.classList.remove('m30t');void e.offsetWidth;e.classList.add('m30t')})}).observe(t,{childList:true,characterData:true,subtree:true});
})();

/* ---------- 7. уведомление в шторке и обложка на экране блокировки ---------- */
try{CFG.mkeys=true;msBind()}catch(e){elog('mobile.js:162',e)}
const cap=window.Capacitor||{},plug=n=>{try{return (cap.Plugins&&cap.Plugins[n])||(cap.registerPlugin&&cap.registerPlugin(n))}catch(e){return null}};
let msSig='',pos=0,perm=false;
let msOff=false;
function nativeMS(){const P=plug('MediaSession');if(!P||!cur)return;
  if(!perm){perm=true;try{const N=plug('LocalNotifications');N&&N.requestPermissions&&N.requestPermissions()}catch(e){elog('mobile.js:167',e)}
    [['play',()=>{if(!playing)$('#pp').click()}],['pause',()=>{if(playing)$('#pp').click()}],['nexttrack',()=>$('#next').click()],['previoustrack',()=>$('#prev').click()],
     ['seekto',d=>{try{audio.currentTime=d.seekTime}catch(e){elog('mobile.js:169',e)}}]].forEach(([a,f])=>{try{P.setActionHandler({action:a},f)}catch(e){elog('mobile.js:169',e)}})}

  if(audio.native&&mode!=='audio')audio.release(); /* переключились на SoundCloud/YouTube */
  if(audio.native){if(!msOff){msOff=true;try{P.setPlaybackState({playbackState:'none'})}catch(e){elog('mobile.js:172',e)}}return}
  if(msOff){msOff=false;msSig=''}
  const sg=key(cur)+'|'+playing;
  if(sg!==msSig){msSig=sg;const img=cur.big||cur.cover;
    try{P.setMetadata({title:cur.title||'',artist:cur.artist||'',album:(SRC[cur.src]&&SRC[cur.src].n)||'Alkonov music',artwork:img?[{src:img,sizes:'512x512',type:'image/jpeg'}]:[]})}catch(e){elog('mobile.js:176',e)}
    try{P.setPlaybackState({playbackState:playing?'playing':'paused'})}catch(e){elog('mobile.js:177',e)}}
  if(++pos%5===0&&typeof audio!=='undefined'&&isFinite(audio.duration)){try{P.setPositionState({duration:audio.duration,position:audio.currentTime,playbackRate:1})}catch(e){elog('mobile.js:178',e)}}}
setInterval(nativeMS,1000);

/* ---------- 7б. очередь в нативном слое: «дальше/назад» и автопереход работают и когда приложение смахнули ---------- */
const NQ={N:14,tok:0,sig:'',urls:new Map(),list:[]};
/* что будет играть дальше, в порядке воспроизведения; apply() повторяет то, что сделал бы step() */
function upcoming(){
  const out=[];
  if(repOn)return out; /* повтор одного трека делает сам плеер */
  uq.forEach(x=>out.push({t:x.t,apply(){inUq=true;const i=uq.findIndex(y=>key(y.t)===key(x.t));if(i>=0)uq.splice(i,1)}}));
  const n=queue.length;
  if(n&&idx>=0){
    if(shufOn&&n>1){
      let c=queue.map((t,i)=>i).filter(i=>i!==idx);
      for(let i=c.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[c[i],c[j]]=[c[j],c[i]]}
      c.slice(0,12).forEach(i=>out.push({t:queue[i],apply(){inUq=false;idx=i}}));
    }else{
      for(let i=idx+1;i<n&&out.length<14;i++)out.push({t:queue[i],apply(){inUq=false;idx=i}});
      if(CFG.auto&&L.recs.length&&out.length<14){const r=L.recs.slice();r.forEach((t,i)=>out.push({t,apply(){queue=r.slice();idx=i;radio=true;inUq=false}}))}
    }
  }
  return out;
}
/* адрес для плеера: офлайн-файл, прямая ссылка или поток Яндекса/VK; null, если трек играет только через встроенные плееры */
async function npUrl(t){
  const k=key(t),c=NQ.urls.get(k);if(c&&c.e>Date.now())return c.u;
  let u=null,e=Date.now()+20*60e3;
  try{
    const b=await dlGet(k).catch(()=>null);
    if(b){u=await nativeFile(k,b);e=Infinity}
    else if(!t.local){
      let url=t.url;
      const m=t.src==='soundcloud'||SRC[t.src].m;
      if(!url&&!m&&typeof t.resolve==='function')url=await t.resolve();
      if(!url&&m){
        /* тот же порядок площадок, что при обычном запуске; запросы идут одновременно, берётся первый удачный по приоритету */
        const bs=BEST[k],ord=bgOrder(t),jobs=ord.map(p=>{const pr=bgStream(p,t);pr.catch(e=>elog('mobile.js:214',e));return pr});
        for(let i=0;i<ord.length;i++){try{url=await jobs[i];if(url){BEST[k]=ord[i];break}}catch(x){BGLOG.push('queue '+ord[i]+': '+((x&&x.message)||x));if(BGLOG.length>40)BGLOG.shift()}}
      }
      if(url&&/^https?:/i.test(url)&&(NP||!/\.m3u8/.test(url)))u=playUrl({...t,url});
    }
  }catch(x){elog('mobile.js:219',x)}
  if(u)NQ.urls.set(k,{u,e});
  return u;
}
const npMeta=t=>({id:key(t),title:t.title||'',artist:t.artist||'',album:(SRC[t.src]&&SRC[t.src].n)||'Alkonov music',artwork:t.big||t.cover||''});
function npSave(){try{store.set('npq',{cur:strip(cur),idx,radio,queue:queue.slice(0,300).map(strip),uq:uq.map(u=>({t:strip(u.t),n:u.n}))})}catch(e){elog('mobile.js:224',e)}}
let npBusy=false;
async function npSync(){
  if(!NP||!audio.native||!cur)return;
  const sg=[key(cur),idx,queue.length,uq.map(u=>key(u.t)).join(','),shufOn,repOn,radio].join('|');
  if(sg===NQ.sig)return;
  NQ.sig=sg;const my=++NQ.tok;
  try{NP.setRepeat({one:!!repOn})}catch(e){elog('mobile.js:231',e)}
  npSave();
  const items=[],list=[],me=key(cur);
  const cand=upcoming().slice(0,NQ.N+5);
  const urls=cand.map(e=>{const pr=npUrl(e.t);pr.catch(e=>elog('mobile.js:235',e));return pr});
  for(let ci=0;ci<cand.length;ci++){
    const e=cand[ci];
    if(items.length>=NQ.N)break;
    const u=await urls[ci].catch(()=>null);
    if(my!==NQ.tok||!audio.native)return;
    if(!u)continue;
    items.push({...npMeta(e.t),url:u});list.push(e);NQ.list=list.slice();
    try{await NP.setQueue({currentId:me,items:items.slice()})}catch(x){elog('mobile.js:243',x)}
  }
  if(!items.length){NQ.list=[];try{await NP.setQueue({currentId:me,items:[]})}catch(x){elog('mobile.js:245',x)}}
}
setInterval(npSync,1500);
/* свернули/развернули приложение: проверяем, что в нативной очереди хватает треков */
document.addEventListener('visibilitychange',()=>{NQ.sig='';npSync()});
try{const A=plug('App');A&&A.addListener&&A.addListener('appStateChange',()=>{NQ.sig='';npSync()})}catch(e){elog('mobile.js:bg',e)}
/* показать в интерфейсе трек, который плеер включил сам (или который играл до перезапуска) */
function showCur(t){
  cur=t;mode='audio';chainFor=null;fadeReset();volFor(t);setMeta(t);mark();qRender();
}
audio.onItem=id=>{
  let e=NQ.list.find(x=>key(x.t)===id),t=e&&e.t;
  if(e)e.apply();
  else{const i=queue.findIndex(x=>key(x)===id);if(i<0)return;idx=i;inUq=false;t=queue[i]}
  NQ.sig='';NQ.list=[];
  showCur(t);logPlay(t);
  L.recent=[t,...L.recent.filter(x=>key(x)!==key(t))].slice(0,20);store.set('recent',L.recent.map(strip));
  if(!radio||idx>=queue.length-1)recommend(t);
  setPlaying(true);
  /* сразу пополняем очередь плеера: таймеры в фоне Android сильно замедляет, а событие от плеера приходит всегда */
  npSync();
};
/* приложение открыли заново, а музыка всё это время играла в сервисе: подхватываем трек и очередь */
(async()=>{
  if(!NP)return;
  let st;try{st=await NP.getState()}catch(e){return}
  if(!st||!st.has)return;
  const sv=store.get('npq',null);
  const pool=sv?[sv.cur,...(sv.queue||[]),...(sv.uq||[]).map(u=>u.t)]:[];
  const t=pool.concat(L.recent).find(x=>x&&key(x)===st.id);
  if(!t){try{NP.stop()}catch(e){elog('mobile.js:270',e)}return}
  if(sv){queue=(sv.queue||[]).map(x=>x);radio=!!sv.radio;uq.splice(0,uq.length,...(sv.uq||[]));
    const i=queue.findIndex(x=>key(x)===st.id);idx=i>=0?i:(sv.idx|0);inUq=false}
  audio.attachNative(st);
  showCur(t);setPlaying(!!st.playing);
  NQ.sig='';
})();

/* ---------- 7в. таймер сна, автокэш избранного, автосинхронизация, отчёт об ошибке ---------- */
/* журнал ошибок для отчёта */
const ERRLOG=[];
const errPush=m=>{ERRLOG.push(new Date().toISOString().slice(11,19)+' '+String(m).slice(0,300));if(ERRLOG.length>60)ERRLOG.shift()};
window.addEventListener('error',e=>errPush((e.message||'error')+' @'+(e.lineno||'')));
window.addEventListener('unhandledrejection',e=>errPush('promise: '+((e.reason&&e.reason.message)||e.reason)));
{const ce=console.error;console.error=function(){try{errPush([...arguments].join(' '))}catch(e){elog('mobile.js:284',e)}return ce.apply(console,arguments)}}
async function sendReport(){
  let diag='Capacitor: '+(window.Capacitor?('есть, платформа '+(Capacitor.getPlatform?Capacitor.getPlatform():'?')+', native '+(Capacitor.isNativePlatform?Capacitor.isNativePlatform():'?')):'нет')+', androidBridge: '+(window.androidBridge?'да':'нет')+', registerPlugin: '+(window.Capacitor&&typeof Capacitor.registerPlugin)+', Plugins: '+(window.Capacitor&&Capacitor.Plugins?Object.keys(Capacitor.Plugins).join('/'):'нет')+', Capacitor при загрузке: '+(window.__capAtLoad?'был':'не было')+', плагин AlkPlayer: ';
  if(NP){try{await Promise.race([NP.getState(),new Promise((_,j)=>setTimeout(()=>j(new Error('нет ответа 2.5 с')),2500))]);diag+='отвечает'}catch(e){diag+='ошибка: '+((e&&e.message)||e)}}else diag+='не подключён';
  const txt=['Alkonov music '+WEB_V,navigator.userAgent,'режим: '+mode+', нативный плеер: '+(audio.native?'да':'нет')+', BGA: '+(BGA?'да':'нет'),diag,
    'трек: '+(cur?key(cur):'-'),'очередь: '+queue.length+', idx '+idx,'--- источники ---',...BGLOG,'--- ошибки ---',...ERRLOG].join('\n');
  if(API_URL){
    const tk=await fbToken();
    const r=await http(API_URL+'/report',{method:'POST',headers:{'Authorization':'Bearer '+tk,'Content-Type':'text/plain'},body:txt,timeout:20000});
    if(r.status>=200&&r.status<300)return 'Отчёт отправлен';
    throw new Error('сервер ответил '+r.status);
  }
  try{await navigator.clipboard.writeText(txt);return 'Отчёт скопирован, отправь его разработчику'}catch(e){throw new Error('нет адреса сервера и буфера обмена')}
}

/* таймер сна */
const SLP=[0,10,15,30,45,60,90,-1];let slpI=0,slpEnd=0,slpT=0,slpBase=null;
const slpLabel=()=>!slpI?'Выкл':SLP[slpI]<0?'До конца трека':`${SLP[slpI]} мин${slpEnd?', осталось '+Math.max(1,Math.ceil((slpEnd-Date.now())/6e4)):''}`;
function slpRestore(){if(slpBase!=null){try{audio.volume=slpBase}catch(e){elog('mobile.js:sl',e)}slpBase=null}}
function slpStop(){
  slpI=0;slpEnd=0;clearInterval(slpT);
  try{pauseAll()}catch(e){elog('mobile.js:304',e)}try{audio.pause()}catch(e){elog('mobile.js:304',e)}try{playing&&$('#pp').click()}catch(e){elog('mobile.js:304',e)}
  setTimeout(slpRestore,900)}
/* таймер сна: звук плавно затихает последние 15 секунд; «до конца трека» останавливает после текущего */
function slpSet(i){
  clearInterval(slpT);slpRestore();slpI=i;slpEnd=0;if(!i)return;
  if(SLP[i]>0)slpEnd=Date.now()+SLP[i]*6e4;
  slpT=setInterval(()=>{
    const left=SLP[slpI]>0?(slpEnd-Date.now())/1000:(isFinite(audio.duration)?audio.duration-audio.currentTime:99);
    if(left<=.3){slpStop();return}
    if(left<15){if(slpBase==null)slpBase=audio.volume;audio.volume=slpBase*Math.max(0,left/15)}
  },400)}
/* автокэш: избранные треки из текущей и ближайшей очереди сохраняются офлайн сами, пока есть Wi-Fi */
let acBusy=false;
async function autoCache(){
  if(acBusy||!BGA||CFG.autocache===false||!navigator.onLine||!cur)return;
  const cn=navigator.connection;if(cn&&(cn.saveData||cn.type==='cellular'))return;
  acBusy=true;
  try{
    const favs=new Set(L.fav.map(key)),list=[cur,...upcoming().slice(0,3).map(e=>e.t)].filter(t=>favs.has(key(t))&&!t.local);
    for(const t of list){
      const k=key(t);if(await dlGet(k).catch(()=>null))continue;
      const n=await dlCount();
      if(n>=(premOn()&&!isPrem()?DL_FREE:300))return;
      const u=await npUrl(t);if(!u||!/^https?:/i.test(u))continue;
      const r=await fetch(u);if(!r.ok)continue;
      const b=await r.blob();if(b.size<50e3||b.size>60e6)continue;
      await dlPut(k,b);NQ.urls.delete(k);return; /* по одному треку за проход */
    }
  }catch(e){elog('mobile.js:323',e)}finally{acBusy=false}
}
setInterval(autoCache,60e3);

/* автосинхронизация (работает, когда в Настройки → Облако задан код): тянем при запуске, отправляем после изменений */
['npq','sccid','syn_at','bgbest','dlts'].forEach(k=>SYN_SKIP.add(k));
let synDirty=false,synReady=false,synBusy=false;
{const s0=store.set;store.set=function(k,v){s0.call(store,k,v);if(!SYN_SKIP.has(k))synDirty=true}}
const synOk=()=>{try{synUrl();return CFG.autosync!==false}catch(e){return false}};
(async()=>{
  if(!synOk()){synReady=false;return}
  try{
    const r=await http(await fbUrl(synUrl()),{timeout:30000});
    const o=r.status>=200&&r.status<300?JSON.parse(r.text||'null'):null;
    if(o&&o._at&&o._at>store.get('syn_at',0)){
      await synPull();localStorage.setItem('syn_at',JSON.stringify(o._at));
      if(!sessionStorage.getItem('synr')){sessionStorage.setItem('synr','1');location.reload();return}
    }
    synReady=true;
  }catch(e){errPush('sync: '+e.message)}
})();
setInterval(async()=>{
  if(!synReady||!synDirty||synBusy||!navigator.onLine||!synOk())return;
  synBusy=true;synDirty=false;
  try{await synPush();localStorage.setItem('syn_at',JSON.stringify(Date.now()))}catch(e){synDirty=true;errPush('sync push: '+e.message)}
  finally{synBusy=false}
},120e3);

/* строки в настройках */
{const o=SECH.ply;if(o)SECH.ply=function(){
  return o.apply(this,arguments)+`<h3 class="gt">Сон и поддержка</h3>`+gp(
    `<div class="srow"><div><b>Экономный режим</b><span>Без размытий и больших теней, проще фон: легче для слабых телефонов</span></div><button class="btn" data-act="eco">${CFG.eco?'Вкл':'Выкл'}</button></div>`
   +`<div class="srow"><div><b>Плавные переходы между треками</b><span>Конец трека плавно затихает, следующий плавно начинается</span></div><button class="btn" data-act="fade">${CFG.fade?'Вкл':'Выкл'}</button></div>`
   +`<div class="srow"><div><b>Пропуск тишины</b><span>Длинные паузы в треках пропускаются</span></div><button class="btn" data-act="skipsil">${CFG.skipsil?'Вкл':'Выкл'}</button></div>`
   +`<div class="srow"><div><b>Скачать очередь офлайн</b><span>Сохранит текущий и ближайшие 25 треков; старше 30 дней удаляются сами (кроме избранного)</span></div><button class="btn" data-act="dlq">Скачать</button></div>`
   +    `<div class="srow"><div><b>Таймер сна</b><span>Музыка остановится через выбранное время</span></div><button class="btn" data-act="sleep">${slpLabel()}</button></div>`
   +`<div class="srow"><div><b>Автокэш избранного</b><span>Любимые треки сохраняются офлайн сами, только по Wi-Fi</span></div><button class="btn" data-act="autocache">${CFG.autocache===false?'Выкл':'Вкл'}</button></div>`
   +`<div class="srow"><div><b>Автосинхронизация</b><span>Избранное, плейлисты и настройки обновляются между устройствами (нужен код в разделе «Облако»)</span></div><button class="btn" data-act="autosync">${CFG.autosync===false?'Выкл':'Вкл'}</button></div>`
   +`<div class="srow"><div><b>Сообщить об ошибке</b><span>Отправит журнал последних ошибок и источников звука</span></div><button class="btn" data-act="bugrep">Отправить</button></div>`)}}
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('[data-act]');if(!a)return;
  const k=a.dataset.act;
  if(k==='sleep'){slpSet((slpI+1)%SLP.length);a.textContent=slpLabel()}
  else if(k==='autocache'){CFG.autocache=CFG.autocache===false;try{applyCfg()}catch(x){elog('mobile.js:362',x)}a.textContent=CFG.autocache===false?'Выкл':'Вкл'}
  else if(k==='autosync'){CFG.autosync=CFG.autosync===false;try{applyCfg()}catch(x){elog('mobile.js:363',x)}a.textContent=CFG.autosync===false?'Выкл':'Вкл'}
  else if(k==='eco'){CFG.eco=!CFG.eco;try{saveCfg()}catch(x){elog('mobile.js:eco',x)}applyEco();a.textContent=CFG.eco?'Вкл':'Выкл'}
  else if(k==='fade'){CFG.fade=!CFG.fade;try{saveCfg()}catch(x){elog('mobile.js:fade',x)}applyNative();a.textContent=CFG.fade?'Вкл':'Выкл'}
  else if(k==='skipsil'){CFG.skipsil=!CFG.skipsil;try{saveCfg()}catch(x){elog('mobile.js:sil',x)}applyNative();a.textContent=CFG.skipsil?'Вкл':'Выкл'}
  else if(k==='dlq'){dlQueue(a)}
  else if(k==='bugrep'){a.textContent='Отправляю…';sendReport().then(m=>{a.textContent=m}).catch(x=>{a.textContent='Не вышло: '+x.message})}
  else return;
  e.stopPropagation();
},true);

/* ---------- 8. проверка обновлений при запуске + понятная кнопка «Обновить» ---------- */
const us=document.createElement('div');us.id='mupd';us.innerHTML='<div class="sh"><h3 id="muv"></h3><p id="mun"></p><div class="bt"><button class="go" id="mugo">Обновить</button><button id="mulat">Позже</button></div></div>';document.body.appendChild(us);
let updOpen=false;
us.onclick=e=>{if(e.target===us)us.classList.remove('on')};
g('mulat').onclick=()=>{us.classList.remove('on');const p=us.__p;if(p)store.set('updpost',{v:p.v,until:Date.now()+3*3600e3})};
g('mugo').onclick=()=>{const p=us.__p;if(p)window.open(p.apk,'_blank');us.classList.remove('on')};
webUpdate=async function(manual){
  if(!/Android/i.test(navigator.userAgent))return manual&&say('Обновление через приложение доступно на Android');
  if(!manual&&CFG.autoupd===false)return;
  if(!navigator.onLine)return manual&&say('Нет сети');
  try{
    const m=await (await fetch(UPD_BASE+(betaActive()?'/update-beta.json':'/update.json')+'?t='+Date.now()).then(r=>r.ok?r:fetch(UPD_BASE+'/update.json?t='+Date.now()))).json(),v=m.apkVersion||m.version;
    const a=String(v).split('.').map(Number),b=WEB_V.split('.').map(Number);let d=0;
    for(let i=0;i<Math.max(a.length,b.length)&&!d;i++)d=(a[i]||0)-(b[i]||0);
    const post=store.get('updpost',{});
    if(d>0&&m.apk&&String(m.apk).startsWith(UPD_BASE+'/')){
      if(!manual&&(post.v===v&&post.until>Date.now()||updOpen))return;
      updOpen=true;us.__p={v,apk:m.apk};g('muv').textContent='Доступна версия '+v;
      g('mun').textContent='У вас '+WEB_V+(m.notes?'\n\nЧто нового:\n'+m.notes:'');us.classList.add('on')}
    else if(manual)say(d>0?'Новая версия есть, но файла для телефона ещё нет':'У тебя последняя версия');
  }catch(e){if(manual)say('Не получилось проверить обновления')}};

/* ---------- 9. текст песни: только строки, без обложки, названия и автора (см. CSS) ---------- */

/* ---------- 10. видео вместо обложки на телефоне выключено, пункта в настройках нет ---------- */
try{Object.defineProperty(CFG,'canvas',{get:()=>false,set:()=>{},enumerable:true,configurable:true})}catch(e){elog('mobile.js:394',e)}
{const p0=SECH.ply;if(p0)SECH.ply=function(){return p0.apply(this,arguments).replace(/<div class="srow"><div><b>Видео вместо обложки<\/b>[\s\S]*?<\/button><\/div>/,'')}}
try{if(typeof placeVideo==='function'&&cur)placeVideo(cur)}catch(e){elog('mobile.js:396',e)}

/* ---------- 11. настройки: меню спрятано, открывается свайпом вправо или кнопкой ---------- */
const setDrawer=o=>document.body.classList.toggle('mset-on',!!o),drawerOpen=()=>document.body.classList.contains('mset-on');
window.addEventListener('click',e=>{if(drawerOpen()&&!e.target.closest('.sn,#msmenu')){e.preventDefault();e.stopPropagation();setDrawer(false)}},true);
{const s0=settingsHTML;settingsHTML=function(){
  const h=s0.apply(this,arguments);let name='Разделы';
  try{for(const gr of SEC)for(const x of gr[1])if(x[0]===SS)name=x[1]}catch(e){elog('mobile.js:403',e)}
  return h.replace('<h2>Настройки</h2>',`<div class="mseth"><h2>Настройки</h2><button id="msmenu" aria-label="Разделы настроек"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h10"/></svg>${esc(name)}</button></div>`)}}
document.addEventListener('click',e=>{
  if(e.target.closest('#msmenu'))setDrawer(true);
  else if(e.target.closest('.sn .si'))setTimeout(()=>setDrawer(false),0)},true);
setInterval(()=>{if(V!=='settings'&&drawerOpen())setDrawer(false)},300);
let gx=0,gy=0,gok=false;
document.addEventListener('touchstart',e=>{const t=e.touches[0],b=document.body.classList;gx=t.clientX;gy=t.clientY;
  gok=drawerOpen()||(V==='settings'&&!b.contains('mfp-on')&&!b.contains('fo-on')&&!e.target.closest('input[type=range],textarea,.pop,#mupd'))},{passive:true});
document.addEventListener('touchend',e=>{if(!gok)return;gok=false;const t=e.changedTouches[0],dx=t.clientX-gx,dy=t.clientY-gy;
  if(Math.abs(dx)<70||Math.abs(dx)<Math.abs(dy)*1.6)return;
  if(dx>0&&!drawerOpen())setDrawer(true);else if(dx<0&&drawerOpen())setDrawer(false)},{passive:true});

/* ---------- 12. кнопка «Назад»: закрывает окна по порядку, на главной сворачивает приложение, а не закрывает (музыка не обрывается) ---------- */
function mBack(){
  if(drawerOpen()){setDrawer(false);return true}
  if(mfp.classList.contains('open')){closeMfp();return true}
  if(typeof FO!=='undefined'&&FO){openFO(false);return true}
  if(document.querySelector('.pop.open')){popOpen('',false);return true}
  if(V!=='home'){go('home');return true}
  return false}
window.__mBack=mBack;
try{const AP=plug('App');if(AP&&AP.addListener)AP.addListener('backButton',()=>{if(!mBack()){try{AP.minimizeApp()}catch(e){elog('mobile.js:425',e)}}})}catch(e){elog('mobile.js:425',e)}
/* ---------- 3.0: экономный режим, плавные переходы, офлайн-очередь, жесты, предзагрузка ---------- */
function applyEco(){document.documentElement.classList.toggle('eco',!!CFG.eco)}
if(CFG.eco===undefined){ /* один раз выбираем по железу, дальше решает пользователь */
  CFG.eco=!!((navigator.deviceMemory&&navigator.deviceMemory<=3)||(navigator.hardwareConcurrency&&navigator.hardwareConcurrency<=4));
  try{saveCfg()}catch(e){elog('mobile.js:eco0',e)}}
applyEco();
function applyNative(){try{if(NP){NP.setFade&&NP.setFade({ms:CFG.fade?3000:0});NP.setSkipSilence&&NP.setSkipSilence({on:!!CFG.skipsil})}}catch(e){elog('mobile.js:nat',e)}}
setTimeout(applyNative,1500);
/* скелетоны вместо «Ищу…/Загружаю…», картинки грузятся лениво */
new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){
  if(n.nodeType!==1)continue;
  const ps=n.matches&&n.matches('p.st')?[n]:[...n.querySelectorAll?n.querySelectorAll('p.st'):[]];
  ps.forEach(p=>{if(/^(Ищу|Загружаю)/.test(p.textContent))p.classList.add('sk')});
  (n.tagName==='IMG'?[n]:[...n.querySelectorAll?n.querySelectorAll('img'):[]]).forEach(i=>{i.loading='lazy';i.decoding='async'})}}).observe(document.body,{childList:true,subtree:true});
/* iPhone: за 30 секунд до конца заранее готовим следующий трек, чтобы между треками не было паузы */
const PF={k:'',u:null,w:'',a:new Audio()};PF.a.preload='none';
setInterval(async()=>{
  try{
    if(audio.native||!playing||!cur||mode!=='audio')return;
    const e=upcoming()[0];if(!e)return;const k=key(e.t);
    if(PF.k!==k){PF.k=k;PF.w='';PF.u=null;PF.u=await npUrl(e.t).catch(()=>null)}
    const rem=audio.duration-audio.currentTime;
    if(PF.u&&PF.w!==k&&rem<30&&/^https?:/i.test(PF.u)&&!/\.m3u8/.test(PF.u)){PF.w=k;PF.a.src=PF.u;PF.a.preload='auto';PF.a.load()}
  }catch(e){elog('mobile.js:pf',e)}},3000);
/* скачать очередь офлайн; старое (30 дней, не избранное) чистится само */
let dqBusy=false;
async function dlQueue(btn){
  if(dqBusy)return;
  const cn=navigator.connection;if(cn&&cn.type==='cellular'&&!confirm('Сейчас мобильная сеть. Скачать очередь и потратить трафик?'))return;
  dqBusy=true;const list=[cur,...upcoming().slice(0,25).map(e=>e.t)].filter(t=>t&&!t.local);
  if(!list.length){dqBusy=false;return say('Очередь пуста')}
  let ok=0,n=0;const ts=store.get('dlts',{});
  try{
    for(const t of list){
      n++;if(btn)btn.textContent=n+'/'+list.length;
      const k=key(t);
      if(await dlGet(k).catch(()=>null)){ok++;continue}
      if((await dlCount())>=(premOn()&&!isPrem()?DL_FREE:300)){say('Достигнут лимит офлайн-треков');break}
      const u=await npUrl(t);if(!u||!/^https?:/i.test(u))continue;
      const r=await fetch(u);if(!r.ok)continue;
      const b=await r.blob();if(b.size<50e3||b.size>60e6)continue;
      await dlPut(k,b);NQ.urls.delete(k);ts[k]=Date.now();ok++}
    store.set('dlts',ts);say('Офлайн: сохранено '+ok+' из '+list.length)
  }catch(e){elog('mobile.js:dlq',e);say('Не удалось скачать')}
  finally{dqBusy=false;if(btn)btn.textContent='Скачать'}}
async function dlClean(){
  try{const ts=store.get('dlts',{}),fav=new Set(L.fav.map(key)),old=Date.now()-30*864e5;let ch=false;
    for(const k of Object.keys(ts))if(ts[k]<old&&!fav.has(k)){await dlDel(k).catch(()=>{});delete ts[k];ch=true}
    if(ch)store.set('dlts',ts)}catch(e){elog('mobile.js:dlc',e)}}
setTimeout(dlClean,20e3);
/* свайп влево по треку в списке: «играть следом» */
(()=>{let r=null,sx=0,sy=0,dx=0,lock=0,blk=0;const root=document.getElementById('page')||document.body;
  root.addEventListener('touchstart',e=>{const w=e.target.closest&&e.target.closest('.row[data-l]');if(!w||e.touches.length>1){r=null;return}r=w;const t=e.touches[0];sx=t.clientX;sy=t.clientY;dx=0;lock=0},{passive:true});
  root.addEventListener('touchmove',e=>{if(!r)return;const t=e.touches[0];dx=t.clientX-sx;const dy=t.clientY-sy;
    if(!lock){if(Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.6)lock=1;else if(Math.abs(dy)>10){r=null;return}}
    if(lock&&dx<0){r.style.transition='none';r.style.transform=`translateX(${Math.max(dx,-150)*.6}px)`;r.style.background=dx<-90?'rgba(120,120,255,.22)':''}},{passive:true});
  root.addEventListener('touchend',()=>{if(!r)return;const w=r;r=null;w.style.transition='';w.style.transform='';w.style.background='';
    if(lock&&dx<-90){blk=Date.now();const t=(L[w.dataset.l]||[])[+w.dataset.i];if(t){enqueue(t,true);try{navigator.vibrate&&navigator.vibrate(12)}catch(e){elog('mobile.js:vib',e)}}}});
  document.addEventListener('click',e=>{if(Date.now()-blk<350){e.stopImmediatePropagation();e.preventDefault()}},true)})();

setTimeout(()=>webUpdate(false),1200);
})();
