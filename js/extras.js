/* Фон и диагностика, экономия трафика, умные плейлисты */
/* ---------- фон и диагностика, экономия трафика, скрытое, дубли, умные плейлисты ---------- */
const qLbl=v=>v==='low'?'Экономия':'Высокое';
SECH.bg=()=>{
  const mob=document.documentElement.classList.contains('mob'),and=/Android/i.test(navigator.userAgent);
  const st=NP?(audio.native?'подключён, музыка играет в системном сервисе':'плагин найден, сейчас играет встроенный плеер'):(BGA?'нативный режим iOS':'не подключён (ПК или браузер)');
  let h=`<h3 class="gt">Фон</h3>`+gp(
    `<div class="srow"><div><b>Нативный плеер</b><span id="bgst">${st}</span></div><button class="btn" data-act="bgping">Проверить</button></div>`
   +(and?`<div class="srow col"><div><b>Если музыка пропадает в фоне</b><span>На Xiaomi (MIUI и HyperOS) система часто останавливает фоновые сервисы, даже когда сборка правильная. Открой Настройки → Приложения → Alkonov music: включи «Автозапуск», в разделе экономии заряда выбери «Нет ограничений», а в списке недавних приложений закрепи карточку замком. Названия пунктов зависят от версии оболочки</span></div></div>`:''));
  if(mob)h+=`<h3 class="gt">Диагностика</h3>`+gp(act('bugrep','Сообщить об ошибке','Отправит журнал последних ошибок, источников звука и состояние нативного плеера','Отправить'));
  return h;
};
{const o=SECH.aud;if(o)SECH.aud=function(){
  return o.apply(this,arguments)+`<h3 class="gt">Экономия трафика</h3>`+gp(
    `<div class="srow"><div><b>Качество по Wi‑Fi</b><span>Применяется к новым трекам из YouTube Music и Яндекса, где источник отдаёт несколько потоков</span></div><button class="btn" data-act="qwifi">${qLbl(CFG.qWifi)}</button></div>`
   +`<div class="srow"><div><b>Качество по мобильной сети</b><span>Выбери «Экономия», чтобы тратить меньше трафика. Скачанные треки это не затрагивает</span></div><button class="btn" data-act="qmob">${qLbl(CFG.qMob)}</button></div>`)}}
{const o=SECH.sto;if(o)SECH.sto=function(){
  return o.apply(this,arguments)+`<h3 class="gt">Порядок в библиотеке</h3>`+gp(
    act('dups','Дубликаты','Найти повторы в избранном и внутри плейлистов и предложить объединить','Найти')
   +act('smart','Умные плейлисты','«Часто слушаю в этом месяце» и «Давно не слушал» собираются сами раз в сутки','Обновить')
   +act('unhide','Скрытое из рекомендаций',`Треков: ${HID.t.length}, исполнителей: ${HID.a.length}`,'Показать снова'))}}

/* дубликаты: одинаковые название и исполнитель, даже если площадки разные */
const dupKey=t=>lyNorm(clean(t.title))+'|'+lyNorm(arNames(t)[0]||t.artist||'');
function dupScan(){
  const seen=new Set(),fav=[];
  L.fav.forEach(t=>{const k=dupKey(t);if(k.length<3)return;if(seen.has(k))fav.push(key(t)+'#'+k);else seen.add(k)});
  let pl=0;L.pl.filter(q=>!q.smart).forEach(q=>{const z=new Set();(q.tracks||[]).forEach(t=>{const k=dupKey(t);if(k.length<3)return;if(z.has(k))pl++;else z.add(k)})});
  return {fav:fav.length,pl};
}
function dupMerge(){
  const seen=new Set();
  L.fav=L.fav.filter(t=>{const k=dupKey(t);if(k.length<3)return true;if(seen.has(k))return false;seen.add(k);return true});
  store.set('fav',L.fav.map(strip));
  L.pl.filter(q=>!q.smart).forEach(q=>{const z=new Set();q.tracks=(q.tracks||[]).filter(t=>{const k=dupKey(t);if(k.length<3)return true;if(z.has(k))return false;z.add(k);return true})});
  store.set('pl',L.pl);try{favIcon()}catch(e){elog('extras.js:36',e)}
}

/* умные плейлисты: собираются из истории прослушиваний и избранного */
function smartBuild(){
  const plays=store.get('plays',[]),now=Date.now(),D=864e5,pool=new Map();
  [...L.fav,...L.recent,...L.pl.filter(q=>!q.smart).flatMap(q=>q.tracks||[]),...store.get('mypl',[])].forEach(t=>{if(t&&t.title&&!pool.has(key(t)))pool.set(key(t),t)});
  const cnt={},last={};
  plays.forEach(x=>{last[x.k]=Math.max(last[x.k]||0,x.t);if(now-x.t<30*D)cnt[x.k]=(cnt[x.k]||0)+1});
  const often=Object.entries(cnt).filter(e=>pool.has(e[0])).sort((a,b)=>b[1]-a[1]).map(e=>pool.get(e[0])).filter(t=>!isHid(t)).slice(0,30);
  const old=L.fav.filter(t=>!isHid(t)&&(!last[key(t)]||now-last[key(t)]>60*D)).sort((a,b)=>(last[key(a)]||0)-(last[key(b)]||0)).slice(0,40);
  const def=[[910001,'Часто слушаю в этом месяце',often],[910002,'Давно не слушал',old]];
  def.forEach(([id,title,tr])=>{
    L.pl=L.pl.filter(q=>q.id!==id);
    if(tr.length)L.pl.unshift({id,src:'ytm',url:'',title,cover:tr[0].cover||'',tracks:tr,smart:true});
  });
  store.set('pl',L.pl);store.set('smart_at',now);
  return {often:often.length,old:old.length};
}
setTimeout(()=>{try{if(Date.now()-store.get('smart_at',0)>12*36e5){smartBuild();if(V==='home')draw()}}catch(e){console.error('smart: '+e.message)}},4000);

{const rb=document.getElementById('qrad');if(rb)rb.onclick=()=>radioFrom(cur)}
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('[data-act]');if(!a)return;
  const k=a.dataset.act;
  if(k==='qwifi'){CFG.qWifi=CFG.qWifi==='low'?'high':'low';try{applyCfg()}catch(x){elog('extras.js:61',x)}a.textContent=qLbl(CFG.qWifi)}
  else if(k==='qmob'){CFG.qMob=CFG.qMob==='low'?'high':'low';try{applyCfg()}catch(x){elog('extras.js:62',x)}a.textContent=qLbl(CFG.qMob)}
  else if(k==='bgping'){
    const el=document.getElementById('bgst');
    if(!NP){if(el)el.textContent='плагин не подключён: это ПК, браузер или сборка без нативного плеера';return e.stopPropagation()}
    a.textContent='Проверяю…';
    Promise.race([NP.getState(),new Promise((_,j)=>setTimeout(()=>j(new Error('нет ответа 2.5 с')),2500))])
      .then(()=>{if(el)el.textContent='плагин отвечает'+(audio.native?', музыка играет в системном сервисе':'');a.textContent='Проверить'})
      .catch(x=>{if(el)el.textContent='ошибка: '+((x&&x.message)||x);a.textContent='Проверить'});
  }
  else if(k==='dups'){
    const r=dupScan();
    if(!r.fav&&!r.pl)toast('Дубликатов не найдено');
    else if(confirm('Найдено повторов: в избранном '+r.fav+', внутри плейлистов '+r.pl+'.\nОставить по одному экземпляру?')){dupMerge();toast('Дубликаты объединены');if(V==='fav')favDraw();else draw()}
  }
  else if(k==='smart'){const r=smartBuild();toast('Умные плейлисты обновлены: '+r.often+' и '+r.old+' треков')}
  else if(k==='unhide'){HID.t.length=0;HID.a.length=0;hidSave();toast('Скрытые треки и исполнители снова доступны');const sp=a.parentElement&&a.parentElement.querySelector('span');if(sp)sp.textContent='Треков: 0, исполнителей: 0'}
  else return;
  e.stopPropagation();
},true);
/* Capacitor мог появиться в WebView позже скрипта страницы: тогда нативный плеер не подхватился бы до перезапуска */
(function(){
  if(!/Android/i.test(navigator.userAgent)||window.__capAtLoad)return;
  const chk=()=>{try{if(!NP&&window.Capacitor&&!sessionStorage.getItem('alkCapReload')){sessionStorage.setItem('alkCapReload','1');location.reload()}}catch(e){elog('extras.js:84',e)}};
  [300,1200,3000].forEach(ms=>setTimeout(chk,ms));
})();
