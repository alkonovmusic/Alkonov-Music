/* Alkonov Audio Studio: эквалайзер, скорость, эффекты */
/* ---------- Alkonov Audio Studio ---------- */
const PRESETS={'Flat':[[0,0,0,0,0,0,0,0,0,0],0,0],'Bass Boost':[[6,5,4,2,0,0,0,0,0,0],40,0],'Deep Bass':[[8,7,4,1,-1,-1,0,0,0,0],70,0],
 'Pop':[[-1,0,2,4,4,3,1,0,1,2],0,10],'Rock':[[5,4,2,0,-1,0,2,4,5,5],15,10],'Electronic':[[5,5,2,0,-2,1,0,2,4,5],30,15],'Vocal':[[-3,-2,-1,1,4,4,3,2,0,-1],0,0]};
const userPre=()=>store.get('studio_user',{});
let fxSaveT=0;
const fxSave=()=>{clearTimeout(fxSaveT);fxSaveT=setTimeout(()=>store.set('studio',FXS),200)};
addEventListener('beforeunload',()=>store.set('studio',FXS));
/* какие эффекты доступны для того, что играет сейчас */
function fxCaps(){
  if(!cur||mode==='audio')return cur&&cur.noFx?{fx:false,speed:true,pitchKeep:true,why:'Сервер этого трека не разрешает читать звук (CORS). Доступна только скорость.'}:{fx:true,speed:true,pitchKeep:true,why:''};
  const sw=directSteps().length?' Если тронуть эффект, плеер попробует переключить трек на прямой источник (Яндекс, VK).':'';
  if(mode==='yt')return {fx:false,speed:true,pitchKeep:false,why:'YouTube играет во встроенном плеере: эффекты недоступны, работает только скорость (шаги YouTube, тон сохраняется всегда).'+sw};
  return {fx:false,speed:false,pitchKeep:false,why:'SoundCloud играет во встроенном плеере: странице не отдаётся звук, поэтому эффекты и скорость недоступны.'+sw};
}
function setRate(r){rate=r;FXS.rate=r;audio.defaultPlaybackRate=r;audio.playbackRate=r;audio.preservesPitch=CFG.pitch;
  if(mode==='yt'){try{ytp.setPlaybackRate(r)}catch(e){elog('studio.js:17',e)}}}
async function useFx(){
  if(NP&&audio.native&&nativeFxOk(FXS)){applyNativeFx();return}
  if(mode==='audio'&&cur&&!engine&&audio.src&&!audio.src.startsWith('blob:')){
    /* сначала убеждаемся, что звук можно прочитать: подключённый к движку чужой поток без CORS играл бы тишину */
    const t=cur;try{await blobOf(t)}catch(e){t.noFx=true;eqUI();toast('Этот поток нельзя обработать (CORS)');return}
    fx();await viaBlob();return;
  }
  if(!cur&&!engine)return;
  if(mode==='audio'&&!(cur&&cur.noFx))fx();
}
const sld=(k,label,min,max,step,fmtv,dis)=>`<div class="rr"><span>${label}</span><input type="range" data-fx="${k}" min="${min}" max="${max}" step="${step}" value="${k==='rate'?rate:FXS[k]}" aria-label="${label}"${dis?' disabled':''}><b data-v="${k}">${fmtv}</b></div>`;
const fxFmt={bass:v=>v+'%',treble:v=>v+'%',rev:v=>v+'%',revSize:v=>(+v).toFixed(1)+' с',echo:v=>v+'%',echoTime:v=>Math.round(v*1000)+' мс',echoFb:v=>v+'%',d3:v=>v+'%',d3Speed:v=>(v/100).toFixed(2)+' Гц',width:v=>v+'%',gain:v=>(v>0?'+':'')+v+' дБ',pitch:v=>(v>0?'+':'')+v+' пт',pan:v=>+v===0?'Центр':(v<0?'Л ':'П ')+Math.round(Math.abs(v)*100),compThr:v=>v+' дБ',compRatio:v=>v+':1',limCeil:v=>v+' дБ',rate:v=>(+v).toFixed(2)+'×'};
function eqUI(){
  const box=$('#studio');if(!box)return;
  const c=fxCaps(),off=!c.fx&&!directSteps().length,y=$('#eq').scrollTop;
  const s=(k,l,a,b,st)=>sld(k,l,a,b,st,fxFmt[k](k==='rate'?rate:FXS[k]),k==='rate'?!c.speed&&!directSteps().length:off);
  const chip=(k,on,l)=>`<button class="chip${on?' on':''}" data-tg="${k}" aria-pressed="${on}"${(k==='pitchKeep'?!c.speed:off)?' disabled':''}>${l}</button>`;
  const names=[...Object.keys(PRESETS),...Object.keys(userPre())];
  box.innerHTML=`<div class="sth"><h3>Alkonov Audio Studio</h3><button class="chip" data-st="close" aria-label="Закрыть">✕</button></div>
  ${c.why?`<p class="fxn">${c.why}</p>`:''}
  <div class="pills">${names.map(n=>`<button data-pre="${esc(n)}" class="${FXS.preset===n?'on':''}"${off?' disabled':''}>${esc(n)}</button>`).join('')}</div>
  <section><h4>10-полосный эквалайзер</h4><canvas id="eqc" width="960" height="160"></canvas>
   <div class="bands" id="bands">${BL.map((l,i)=>`<div><input type="range" min="-12" max="12" step="1" value="${FXS.eq[i]}" data-b="${i}" aria-label="${l} Гц"${off?' disabled':''}><span>${l}</span></div>`).join('')}</div></section>
  <section><h4>Тон и громкость</h4>${s('bass','Bass Boost',0,100,1)}${s('treble','Treble',-100,100,1)}${s('gain','Усиление',0,12,1)}${s('pitch','Высота',-12,12,1)}</section>
  <section><h4>Пространство</h4>${s('rev','Reverb',0,100,1)}${s('revSize','Размер зала',.5,5,.1)}${s('echo','Echo',0,100,1)}${s('echoTime','Задержка',.05,1,.01)}${s('echoFb','Повторы',0,80,1)}${s('d3','3D Audio',0,100,1)}${s('d3Speed','Вращение 3D',2,50,1)}${s('width','Stereo Width',0,200,1)}${s('pan','Баланс',-1,1,.05)}</section>
  <section><h4>Динамика</h4><div class="pills">${chip('comp',FXS.comp,'Compressor')}${chip('lim',FXS.lim,'Limiter')}</div>${s('compThr','Порог',-50,0,1)}${s('compRatio','Степень',1,20,1)}${s('limCeil','Потолок',-12,0,1)}<div class="mtr"><i id="mtr"></i></div></section>
  <section><h4>Скорость</h4><div class="pills" id="spd"><button data-r="0.85">Slowed</button><button data-r="1">Default</button><button data-r="1.2">Speed</button></div>${s('rate','Speed',.5,1.5,.05)}<div class="pills">${chip('pitchKeep',!!CFG.pitch,'Pitch Preservation')}<input id="spdx" type="range" min="0.5" max="2" step="0.05" value="${rate}" aria-label="Любая скорость (Infinity)" title="Любая скорость (Infinity)"></div><div class="pills" id="tq"></div></section>
  <section><h4>Мои пресеты</h4><div class="rr2"><input type="text" id="pren" placeholder="Название" maxlength="24" aria-label="Название пресета"><button class="chip" data-st="save">Сохранить</button></div>
   <div class="pills">${Object.keys(userPre()).map(n=>`<button data-del="${esc(n)}">Удалить «${esc(n)}»</button>`).join('')}</div>
   <div class="pills"><button data-st="file">Открыть аудиофайл</button><button data-st="reset">Сбросить всё</button></div><input type="file" id="locf" accept="audio/*" multiple hidden></section>`;
  qualUI();eqCurve();$('#eq').scrollTop=y;
}
/* кривая эквалайзера считается теми же фильтрами, что и звук */
let eqProbe=null;
function eqCurve(){
  const cv=$('#eqc');if(!cv)return;
  if(!eqProbe){const o=new OfflineAudioContext(1,1,48000);eqProbe=BANDS.map((f,i)=>{const b=o.createBiquadFilter();b.type=i===0?'lowshelf':i===9?'highshelf':'peaking';b.frequency.value=f;b.Q.value=1.2;return b})}
  const n=240,hz=new Float32Array(n),mag=new Float32Array(n),ph=new Float32Array(n),sum=new Float32Array(n).fill(1);
  for(let i=0;i<n;i++)hz[i]=20*1000**(i/(n-1));
  eqProbe.forEach((b,i)=>{b.gain.value=FXS.eq[i];b.getFrequencyResponse(hz,mag,ph);mag.forEach((m,j)=>sum[j]*=m)});
  const x=cv.getContext('2d'),W=cv.width,H=cv.height;x.clearRect(0,0,W,H);
  x.strokeStyle='rgba(128,128,128,.3)';x.beginPath();x.moveTo(0,H/2);x.lineTo(W,H/2);x.stroke();
  x.strokeStyle=CFG.acc||'#fff';x.lineWidth=4;x.beginPath();
  sum.forEach((m,i)=>{const px=i/(n-1)*W,py=H/2-20*Math.log10(m)/18*(H/2);i?x.lineTo(px,py):x.moveTo(px,py)});x.stroke();
}
setInterval(()=>{const m=$('#mtr');if(!m||!meter||!$('#eq').classList.contains('open'))return;
  const b=new Float32Array(meter.fftSize);meter.getFloatTimeDomainData(b);let p=0;for(const v of b)p=Math.max(p,Math.abs(v));m.style.width=Math.min(100,p*100)+'%'},80);
/* перед изменением: если трек во встроенном плеере, пробуем прямой источник */
let fxGateP=null;
const gateFor=kind=>kind==='rate'&&mode==='yt'?Promise.resolve(true):(fxGateP||(fxGateP=fxGate().finally(()=>fxGateP=null)));
async function addLocal(files){
  const list=[];
  for(const f of files){
    const t={src:'direct',local:1,title:f.name.replace(/\.[^.]+$/,''),artist:'Файл с устройства',cover:'',url:'local:'+f.name};
    try{await dlPut(key(t),f);list.push(t)}catch(e){toast('Не удалось сохранить файл')}
  }
  if(list.length){L.local=list;play('local',0)}
}
const fxChanged=()=>{fxSave();useFx()};
$('#eq').addEventListener('input',async e=>{
  const el=e.target,b=el.dataset.b,k=el.dataset.fx;if(b===undefined&&!k)return;
  if(b!==undefined&&+b%2&&!premGate('10-полосный эквалайзер'))return eqUI();
  const v=+el.value;
  if(!(await gateFor(k)))return eqUI();
  if(b!==undefined){FXS.eq[+b]=v;FXS.preset='';eqCurve()}
  else{if(k==='rate')setRate(v);else FXS[k]=v;
    if(k==='bass'||k==='treble')FXS.preset='';
    const o=$(`[data-v="${k}"]`);if(o)o.textContent=fxFmt[k](v)}
  $('#studio').querySelectorAll('[data-pre]').forEach(x=>x.classList.toggle('on',x.dataset.pre===FXS.preset));
  fxChanged();
});
$('#eq').addEventListener('change',async e=>{
  if(e.target.id==='locf')return addLocal([...e.target.files]);
  if(e.target.id!=='spdx')return;
  const v=+e.target.value;if(premGate('Любая скорость')&&await gateFor('rate'))setRate(v);fxSave();eqUI();
});
$('#eq').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.q)return setQuality(d.q);
  if(d.r){if(await gateFor('rate'))setRate(+d.r);fxSave();return eqUI()}
  if(d.st==='close')return popOpen('',false);
  if(d.st==='file')return $('#locf').click();
  if(d.st==='save'){const n=$('#pren').value.trim();if(!n||PRESETS[n])return toast('Придумай своё название');
    const u=userPre(),{rate:_r,preset:_p,...rest}=FXS;u[n]=JSON.parse(JSON.stringify(rest));store.set('studio_user',u);FXS.preset=n;fxSave();toast('Пресет сохранён');return eqUI()}
  if(d.del){const u=userPre();delete u[d.del];store.set('studio_user',u);return eqUI()}
  if(d.st==='reset'){Object.assign(FXS,FX_DEF,{eq:FX_DEF.eq.slice()});setRate(1);fxChanged();return eqUI()}
  if(d.tg==='pitchKeep'){CFG.pitch=!CFG.pitch;applyCfg();return eqUI()}
  if(d.tg){if(!(await gateFor(d.tg)))return eqUI();FXS[d.tg]=!FXS[d.tg];fxChanged();return eqUI()}
  if(d.pre){
    if(!(await gateFor('pre')))return eqUI();
    const p=PRESETS[d.pre];
    if(d.pre==='Flat')Object.assign(FXS,FX_DEF,{eq:FX_DEF.eq.slice(),rate:FXS.rate});
    else if(p)Object.assign(FXS,{eq:p[0].slice(),bass:p[1],treble:p[2]});
    else Object.assign(FXS,JSON.parse(JSON.stringify(userPre()[d.pre]||{})));
    FXS.preset=d.pre;fxChanged();eqUI();
  }
});
$('#eqb').onclick=()=>{eqUI();popTog('#eq')};
document.addEventListener('click',e=>{
  if(!e.composedPath().some(n=>n.matches&&n.matches('#eq,#eqb,[data-act=eq],#qp,#qb,#sl,#slb,.rb')))popOpen('',false);
});

/* полноэкранный плеер */
$('#lyb').onclick=()=>openFO(!FO);
$('#pc').onclick=()=>openFO(true);
$('#fx').onclick=()=>openFO(false);
$('#lyr').onclick=e=>{
  const p=e.target.closest('.ln'),l=p&&lines[+p.dataset.i];
  if(l&&l.t!=null){if(mode==='sc'&&scw)scw.seekTo(l.t*1000);else if(mode==='yt'&&ytp)ytp.seekTo(l.t,true);else audio.currentTime=l.t}
};
document.addEventListener('keydown',e=>{if(e.key==='Escape'){popOpen('',false);openFO(false)}});
new ResizeObserver(()=>document.documentElement.style.setProperty('--fh',$('#bar').offsetHeight+'px')).observe($('#bar'));

/* главная: подборки, карточки, чарты */
async function openRelease(p){
  if(!p)return;
  try{
    const tr=await relTracks(p);
    if(!tr.length)throw new Error('в релизе нет треков');
    relTitle=p.title;relPlId=null;relFrom='home';ST.relTracks='';L.relTracks=tr;go('rel');
  }catch(err){toast('Не удалось открыть релиз: '+err.message)}
}
async function openChartPl(p){
  if(!p)return;
  try{
    const tr=await (p.scid?scPlaylistTracks(p.scid):ytmPlaylist(p.id));
    if(!tr.length)throw new Error('в плейлисте нет треков');
    relTitle=p.title;relPlId=null;relFrom='home';ST.relTracks='';L.relTracks=tr;go('rel');
  }catch(err){toast('Не удалось открыть плейлист: '+err.message)}
}
$('#page').addEventListener('click',e=>{
  const mz=e.target.closest('.mzc');
  if(mz){const c=HCARDS[+mz.dataset.m];if(c){relTitle=c.title;relPlId=null;relFrom='home';ST.relTracks='';L.relTracks=c.list;go('rel')}return}
  if(e.target.closest('#hplay')){tastePlay();return}
  if(false){const c=HCARDS[0],l=c?c.list:L.chart;if(l.length){L.hero=l;play('hero',0)}else toast('Подборки ещё загружаются');return}
  if(e.target.closest('#htune')){tastePanel();return}
  const cu=e.target.closest('.cu');
  if(cu){const u=(L.recArtists||[])[+cu.dataset.u];if(u)openArtist(u.name,{src:'ytm',aid:u.id},true);return}
  const cd=e.target.closest('.cd');
  if(cd){play(cd.dataset.l,+cd.dataset.i);return}
  const ch=e.target.closest('.chr');
  if(ch){
    const k=ch.dataset.k,i=+ch.dataset.i;
    if(k==='t')play('chart',i);
    else if(k==='a'){const u=chartArtists()[i];if(u)openArtist(u.name,u.src==='soundcloud'?{src:'soundcloud',uid:u.id,artist:u.name}:{src:'ytm',aid:u.id},true)}
    else if(k==='r')openRelease(chartAlbums()[i]);
    else if(k==='p')openChartPl((L.chartPl||[])[i]);
  }
});
/* авторы и настройки */
$('#page').addEventListener('click',async e=>{
  const au=e.target.closest('.au');
  if(au){
    const u=L.recArtists[+au.dataset.u];
    if(u)openArtist(u.name,{src:'ytm',aid:u.id},true);
    return;
  }
  const t=e.target.closest('.tg');
  if(t){if(t.dataset.k==='beta'&&!CFG.beta&&!premGate('Бета-версии'))return;CFG[t.dataset.k]=!CFG[t.dataset.k];if(t.dataset.k==='beta')betaSync();t.setAttribute('aria-checked',CFG[t.dataset.k]);applyCfg();if(t.dataset.k==='rpc')rpcSend();return}
  const dsw=e.target.closest('.dsw');if(dsw){CFG.dotColor=dsw.dataset.c;applyCfg();draw();return}
  const sw=e.target.closest('.sw');
  if(sw){CFG.acc=sw.dataset.c;applyCfg();document.querySelectorAll('.sw').forEach(x=>x.setAttribute('aria-pressed',x===sw));return}
  const a=e.target.closest('[data-act]');if(!a)return;
  const k=a.dataset.act;
  if(['spsave','yatok','vktok','yatoklink','vktoklink'].includes(k)&&!ownOk())return toast('Токены и ключи API доступны только владельцу');
  if(k==='eq')eqOpen(true);
  if(k==='scurls'){store.set('scurls',$('#scu').value.split('\n').map(x=>x.trim()).filter(Boolean));toast('Сохранено');load('sc',scLoad)}
  if(k==='spsave'){
    store.set('spid',$('#spid').value.trim());store.set('spsec',$('#spsec').value.trim());spTok=null;spMc.clear();
    if(!spHas())return toast('Ключи Spotify удалены');
    toast('Проверяю ключи Spotify…');
    spToken().then(()=>toast('Spotify подключён: поиск, превью и тексты работают')).catch(e=>toast('Spotify: '+e.message));
  }
  if(k==='yatoklink'){window.open('https://oauth.yandex.ru/authorize?response_type=token&client_id=23cabbbdc6cd418abb4b39c32c41195d','_blank');return}
  if(k==='vktoklink'){window.open('https://oauth.vk.com/authorize?client_id=2685278&scope=audio,offline&redirect_uri=https://oauth.vk.com/blank.html&display=page&response_type=token&v=5.131','_blank');return}
  if(k==='yatok'){const v=$('#yatok').value.trim();store.set('yatok',v);toast(v?'Токен Яндекса сохранён':'Токен Яндекса удалён')}
  if(k==='vktok'){const v=$('#vktok').value.trim();store.set('vktok',v);vkHint=false;toast(v?'Токен VK сохранён':'Токен VK удалён')}
  if(k==='clr-recent'){L.recent=[];store.set('recent',[]);toast('Недавнее очищено')}
  if(k==='clr-fav'){L.fav=[];store.set('fav',[]);favIcon();toast('Избранное очищено')}
  if(k==='reset'){localStorage.clear();location.reload()}
});

$('#page').addEventListener('click',e=>{
  const n=e.target.closest('.si');
  if(n){SS=n.dataset.s;store.set('sec',SS);draw();if(['gen','int','abt'].includes(SS))pingAll();if(SS==='inf'&&premOn())infLoad();return}
  const p=e.target.closest('.pl');
  if(p){const x=L.pl[+p.dataset.p];relTitle=x.title;relPlId=x.id;relFrom='fav';L.relTracks=x.tracks;go('rel');return}
  const a=e.target.closest('[data-act]');if(!a)return;
  const k=a.dataset.act,nat=window.native;
  if(k==='inf-buy'||k==='inf-manage'){premCall(k==='inf-buy'?'/checkout':'/portal').then(u=>window.open(u,'_blank')).catch(e=>toast(e.message));return}
  if(k==='inf-refresh'){infLoad();return}
  if(k==='imp2'){const v=$('#il2').value.trim();if(v){$('#il2').value='';doImport(v)}}
  if(k==='plrefall'&&premGate('Обновление всех плейлистов'))refreshPlaylists(L.pl);
  if(k==='plref'){const x=L.pl.find(x=>x.id===relPlId);if(x)refreshPlaylists([x])}
  if(k.startsWith('clr-')){if(k==='clr-pl'){L.pl=[];store.set('pl',[]);toast('Плейлисты удалены')}draw()}
  if(k==='prx'){CFG.proxy=$('#prx').value.trim();applyCfg();nat&&nat.proxy(CFG.proxy);toast(CFG.proxy?'Прокси применён':'Прокси выключен')}
  if(k==='prx0'){CFG.proxy='';applyCfg();nat&&nat.proxy('');draw();toast('Прокси сброшен')}
  if(k==='css'){CFG.css=$('#css').value;applyCfg();toast('Стили применены')}
  if(k==='elog'){const t=elogText();(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>toast('Журнал скопирован')).catch(()=>{prompt('Скопируй журнал вручную',t.slice(0,4000))})}
  if(k==='elogx'){elogClear();toast('Журнал очищен')}
  if(k==='wexp'){
    /* копия: плейлисты, избранное, настройки, купленное и вход в аккаунт; без кэшей (тексты, обложки) и журнала */
    const skip=/^(hc|hc2|errlog|lyc)$/,o={};
    for(let i=0;i<localStorage.length;i++){const m=localStorage.key(i);if(!skip.test(m))o[m]=localStorage.getItem(m)}
    const d=new Date().toISOString().slice(0,10);
    const l=document.createElement('a');l.href=URL.createObjectURL(new Blob([JSON.stringify({app:'alkonov-music',v:WEB_V,at:new Date().toISOString(),data:o})],{type:'application/json'}));
    l.download='alkonov-music-backup-'+d+'.json';l.click();toast('Копия сохранена. В файле есть вход в аккаунт, не передавай его другим')}
  if(k==='wimp')$('#wf').click();
  if(k==='xf'){if(!premGate('Автомикс'))return;CFG.xf=XFS[(XFS.indexOf(+CFG.xf)+1)%XFS.length];applyCfg();draw()}
  if(k==='upd'){
    const n=window.native;if(!n||!n.checkUpdate)return webUpdate(true);
    toast('Проверяю…');
    n.checkUpdate().then(r=>toast(({none:'У тебя последняя версия',new:'Найдена новая версия',off:'Адрес обновлений не настроен',error:'Не получилось проверить: нет связи с хранилищем'})[r]||'Готово'));
  }
  if(k&&k.startsWith('lang-')){setLang(k.slice(5));try{draw(true)}catch(e){elog('studio.js:225',e)}return}
  if(k==='syn-save'){store.set('syn_url',($('#synu').value||'').trim());store.set('syn_code',($('#sync').value||'').trim());fbSetKey($('#synk').value);toast('Сохранено')}
  if(k==='syn-push'){if($('#synk'))fbSetKey($('#synk').value);store.set('syn_url',($('#synu').value||store.get('syn_url','')).trim());store.set('syn_code',($('#sync').value||store.get('syn_code','')).trim());
    toast('Отправляю…');synPush().then(()=>toast('Отправлено в облако')).catch(e=>toast('Не получилось: '+e.message))}
  if(k==='syn-pull'){if($('#synk'))fbSetKey($('#synk').value);store.set('syn_url',($('#synu').value||store.get('syn_url','')).trim());store.set('syn_code',($('#sync').value||store.get('syn_code','')).trim());
    toast('Получаю…');synPull().then(()=>{toast('Готово, перезагружаю');setTimeout(()=>location.reload(),700)}).catch(e=>toast('Не получилось: '+e.message))}
});
$('#page').addEventListener('input',e=>{
  if(e.target.id==='opc'){CFG.opac=+e.target.value;applyCfg()}
  if(e.target.id==='ssq'){const q=e.target.value.toLowerCase();document.querySelectorAll('.si').forEach(b=>b.hidden=!!q&&!(b.textContent+' '+b.dataset.kw).toLowerCase().includes(q))}
});
$('#page').addEventListener('change',async e=>{
  if(e.target.id!=='wf'||!e.target.files[0])return;
  try{
    let o=JSON.parse(await e.target.files[0].text());
    if(o&&o.app==='alkonov-music'&&o.data)o=o.data; /* новый формат с шапкой; старый плоский тоже читается */
    const ent=Object.entries(o||{}).filter(([k,v])=>typeof v==='string');
    if(!ent.length||Array.isArray(o))throw new Error('empty');
    if(!confirm('Загрузить копию ('+ent.length+' записей)? Текущие настройки, плейлисты и избранное будут заменены данными из файла.'))return;
    ent.forEach(([k,v])=>localStorage.setItem(k,v));toast('Готово, перезагружаю');setTimeout(()=>location.reload(),600)}
  catch(err){elog('studio.js:backup',err);toast('Это не файл резервной копии')}
});
document.addEventListener('keydown',e=>{
  if(KBCAP)return;
  const T=e.target.tagName;
  if(!CFG.keys||T==='INPUT'||T==='TEXTAREA'||T==='SELECT'||e.isComposing)return;
  const c=kbCombo(e);if(!c)return;
  const m=kbMap(false),id=Object.keys(m).find(k=>m[k]===c);
  if(!id||(id==='pp'&&c==='Space'&&T==='BUTTON'))return;
  e.preventDefault();kbRun(id);
});
if(window.native&&window.native.onHotkey){window.native.onHotkey(id=>kbRun(id));kbGlobalSync()}
$('#page').addEventListener('click',e=>{
  const th=e.target.closest('#thm button');
  if(th){CFG.theme=th.dataset.t;applyCfg();draw();return}
  const fb=e.target.closest('#fnt button');if(fb){CFG.font=fb.dataset.f;applyCfg();draw();return}
  const zb=e.target.closest('#fsz button');if(zb){CFG.fs=+zb.dataset.z;applyCfg();draw();return}
  const kb=e.target.closest('[data-kb]');if(kb){KBCAP={id:kb.dataset.kb,g:KBT==='glob'};draw();return}
  const kt=e.target.closest('#kbt button');if(kt){KBT=kt.dataset.t;KBCAP=null;draw();return}
  if(e.target.closest('[data-kbreset]')){if(KBT==='glob')CFG.kbg={};else CFG.kb={};KBCAP=null;applyCfg();kbGlobalSync();draw();toast('Клавиши сброшены');return}
  const a=e.target.closest('[data-act]');if(!a)return;
  if(a.dataset.act==='mini'){window.native&&window.native.miniOpen&&window.native.miniOpen(true);toast('Мини-плеер открыт')}
  if(a.dataset.act==='cside'){CFG.coverSide=((CFG.coverSide||0)+1)%2;applyCfg();draw()}
  if(a.dataset.act==='qpos'){CFG.qpos=((CFG.qpos||0)+1)%3;applyCfg();draw()}
  if(a.dataset.act==='viz'){CFG.viz=((CFG.viz||0)+1)%3;applyCfg();draw()}
  if(a.dataset.act==='psave'){const pl=store.get('presets',[]);pl.push({name:'Пресет '+(pl.length+1),cfg:Object.fromEntries(THEME_KEYS.filter(k=>CFG[k]!==undefined).map(k=>[k,CFG[k]]))});store.set('presets',pl);draw();toast('Пресет сохранён')}
  if(a.dataset.act==='papply'){const pr=store.get('presets',[])[+a.dataset.i];if(pr){Object.assign(CFG,pr.cfg);applyCfg();draw();toast('Пресет применён')}}
  if(a.dataset.act==='pdel'){const pl=store.get('presets',[]);pl.splice(+a.dataset.i,1);store.set('presets',pl);draw()}
  if(a.dataset.act==='dmode'){const order=['pulse','wave','spectrum','random','shape','meta','off'];CFG.dotMode=order[(order.indexOf(CFG.dotMode||'pulse')+1)%order.length];applyCfg();draw()}
  if(a.dataset.act==='cover_r'){CFG.coverR=((CFG.coverR||0)+1)%3;applyCfg();draw()}
  if(a.dataset.act==='seek'){CFG.seekSt=((CFG.seekSt||0)+1)%3;applyCfg();draw()}
  if(a.dataset.act==='ord'){CFG.order=(CFG.order||[]).slice().reverse();applyCfg();draw()}
  if(a.dataset.act==='wall')$('#wlf').click();
  if(a.dataset.act==='wall0'){CFG.wall='';applyCfg();draw()}
  if(a.dataset.act==='rpcid'){CFG.rpcid=$('#rpcid').value.trim();applyCfg();rpcSend();toast('Application ID сохранён')}
});
$('#page').addEventListener('input',e=>{
  if(e.target.id==='lyoff'){CFG.lyOff=+e.target.value/10;applyCfg();return}
  if(['dsz','dpw','dsp','fbl','gls'].includes(e.target.id)){
    const v=+e.target.value;
    if(e.target.id==='dsz')CFG.dotSize=v;
    if(e.target.id==='dpw')CFG.dotPower=v/100;
    if(e.target.id==='dsp')CFG.dotSpeed=v/100;
    if(e.target.id==='fbl')CFG.fblur=v;
    if(e.target.id==='gls')CFG.gls=v;
    applyCfg();return;
  }
  if(e.target.id==='lyz'){CFG.lyz=+e.target.value;applyCfg()}});
$('#page').addEventListener('change',e=>{
  if(e.target.id==='fnt'){CFG.font=e.target.value;applyCfg()}
  if(e.target.id==='wlf'&&e.target.files[0]){
    const f=e.target.files[0];if(f.size>3e6)return toast('Файл больше 3 МБ');
    const r=new FileReader();r.onload=()=>{CFG.wall=r.result;applyCfg();draw()};r.readAsDataURL(f);
  }
});
if(CFG.proxy&&window.native)window.native.proxy(CFG.proxy);
if(CFG.rpc)setTimeout(rpcSend,1500);
applyCfg();eqUI();setRate(rate);
draw(true);
loadHome();
setTimeout(()=>webUpdate(false),6000);
setInterval(()=>{if(!document.hidden)webUpdate(false)},6*3600e3); /* приложение может быть открыто долго: проверяем ещё и по таймеру */

/* появление списков при прокрутке */
(()=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const RV='.rel,.au,.qi,.grp,.rb';
  const io=new IntersectionObserver(es=>es.forEach(e=>{
    if(!e.isIntersecting)return;
    io.unobserve(e.target);e.target.classList.add('rv-go');
    setTimeout(()=>e.target.classList.remove('rv','rv-go'),700);
  }),{rootMargin:'0px 0px -6% 0px'});
  const scan=root=>root.querySelectorAll(RV).forEach(el=>{
    if(el.dataset.rv)return;el.dataset.rv=1;el.classList.add('rv');io.observe(el);
  });
  new MutationObserver(()=>scan($('#page'))).observe($('#page'),{childList:true,subtree:true});
  scan($('#page'));
})();
document.documentElement.lang=LANG;if(LANG!=='ru')i18nAll();
