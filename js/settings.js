/* Настройки */
/* ===== настройки: вид, плеер, оверлей, ускорение, Spotify, общие плейлисты ===== */
const DEF={fw:0,rad:-1,plat:false,wbtn:'auto',wz:1,pst:0,ta:1,artav:true,om:'off',oauto:false,oround:true,opos:1,oop:90,osc:100,ow:340,oh:76};
for(const k in DEF)if(CFG[k]===undefined)CFG[k]=k==='pst'&&CFG.vinyl?1:DEF[k];
const N=window.native;
const opt=(k,list)=>`<div class="opt">${list.map(([v,n])=>`<button data-o="${k}" data-v='${JSON.stringify(v)}' class="${CFG[k]===v?'on':''}">${n}</button>`).join('')}</div>`;
const ob=(t,d,x)=>`<div class="ob"><b>${t}</b><span>${d}</span>${x}</div>`;
const sl=(k,t,min,max,u)=>`<label><i>${t}</i><input type="range" data-rg="${k}" min="${min}" max="${max}" value="${CFG[k]}" aria-label="${t}"><em>${CFG[k]}${u}</em></label>`;
{const o=SECH.view;SECH.view=()=>o()+`<h3 class="gt">Форма</h3>`+gp(
  ob('Жирность шрифта','Насколько толстые буквы в обычном тексте',opt('fw',[[0,'Авто'],[400,'400'],[500,'500'],[600,'600'],[700,'700']]))+
  ob('Скругление углов','Насколько круглые углы у панелей, обложек и кнопок',opt('rad',[[-1,'Авто'],[0,'Нет'],[6,'Маленькое'],[12,'Среднее'],[22,'Большое']]))+
  tg('plat','Показывать площадки','Значок сервиса рядом с треком')+
  ob('Кнопки окна','Как выглядят кнопки свернуть, развернуть и закрыть',opt('wbtn',[['auto','Авто'],['win','Windows'],['mac','macOS']]))+
  ob('Масштаб в окне','Размер интерфейса, пока окно не на весь экран',opt('wz',[[.75,'75%'],[.9,'90%'],[1,'100%'],[1.1,'110%'],[1.25,'125%']]))+
  (N&&N.gpu?`<div class="srow"><div><b>Видеоускорение</b><span>Плавнее анимации. Выключи, если картинка мерцает. Нужен перезапуск</span></div><button class="btn" data-x="gpu">${gpuOn?'Выключить':'Включить'}</button></div>`:''))}
let gpuOn=false;N&&N.gpu&&N.gpu().then(v=>gpuOn=v);
{const o=SECH.ply;SECH.ply=()=>{const x=o(),i=x.indexOf('<h3 class="gt">Обложка');return `<h3 class="gt">Вид плеера</h3>`+gp(
  ob('Стиль плеера','Как выглядит большой плеер',opt('pst',[[0,'Обычный'],[1,'Пластинка'],[2,'Большой']]))+
  ob('Выравнивание заголовка','Где стоят название и исполнитель',opt('ta',[[0,'Слева'],[1,'По центру'],[2,'Справа']]))+
  tg('artav','Аватарки артистов','Маленькое фото перед именем исполнителя')+
  ob('Визуализатор','Где показывать визуализатор в плеере',opt('viz',[[2,'Выключено'],[1,'Полоса'],[0,'На обложке'],[3,'На полном экране']]))+
  ob('Тип ползунка','Как выглядит полоска времени трека',opt('seekSt',[[0,'Обычный'],[1,'Тонкий'],[2,'Плавный']])))+(i<0?'':x.slice(i))}}
SECH.ovl=()=>{const o=SECH._ovl();return `<h3 class="gt">Оверлей</h3>`+gp(
  ob('Режим','Маленький плеер поверх других программ и игр',opt('om',[['off','Отключён'],['full','Полноэкранный'],['island','Остров'],['card','Карточка'],['stick','Прилипший']]))+
  tg('oauto','Появляться само','Открывается, когда окно свёрнуто или закрыто')+
  ob('Форма','Углы плашки оверлея',opt('oround',[[false,'Квадратная'],[true,'Скруглённая']]))+
  ob('Положение на экране','В каком месте экрана он стоит',`<div class="pgrid">${[0,1,2,3,4,5,6,7,8].map(i=>`<button data-o="opos" data-v="${i}" class="${CFG.opos===i?'on':''}" aria-label="Позиция ${i+1}">●</button>`).join('')}</div>`)+
  ob('Размер и прозрачность','',sl('oop','Непрозрачность',30,100,'%')+sl('osc','Масштаб',70,150,'%')+sl('ow','Ширина',280,600,'px')+sl('oh','Высота',68,120,'px')))+o};
SECH._ovl=()=>gp(tg('top','Поверх всех окон','Плеер не прячется за другими окнами'));
const ovlSend=()=>N&&N.ovl&&N.ovl({mode:CFG.om,auto:CFG.oauto,round:CFG.oround,pos:CFG.opos,op:CFG.oop,sc:CFG.osc,w:CFG.ow,h:CFG.oh});
let omLast=CFG.om;
const zoomNow=()=>{try{N&&N.zoom&&N.zoom((+CFG.fs||1)*(outerWidth>=screen.availWidth?1:CFG.wz))}catch(e){elog('settings.js:32',e)}};
let zT;addEventListener('resize',()=>{clearTimeout(zT);zT=setTimeout(zoomNow,250)});
document.body.insertAdjacentHTML('beforeend','<div id="macb"><button data-wa="min" style="background:#ffbd2e" aria-label="Свернуть"></button><button data-wa="max" style="background:#28c840" aria-label="Развернуть"></button><button data-wa="close" style="background:#ff5f57" aria-label="Закрыть"></button></div>');
$('#macb').onclick=e=>{const a=e.target.dataset.wa;a&&N&&N.winact(a)};
{const a=applyCfg;applyCfg=()=>{
  CFG.vinyl=CFG.pst===1;CFG.fviz=CFG.viz===3;a();
  const b=document.body,s=document.documentElement.style;
  if(CFG.rad<0)delete b.dataset.rad;else{b.dataset.rad=1;s.setProperty('--rad',CFG.rad+'px')}
  if(!CFG.fw)delete b.dataset.fw;else{b.dataset.fw=1;s.setProperty('--fw',CFG.fw)}
  b.classList.toggle('show-plat',!!CFG.plat);b.classList.toggle('big-pl',CFG.pst===2);
  b.classList.toggle('ta-0',CFG.ta===0);b.classList.toggle('ta-2',CFG.ta===2);
  const mac=CFG.wbtn==='mac'&&!!(N&&N.winbtn)&&!b.classList.contains('mac');
  b.classList.toggle('mac-btn',mac);N&&N.winbtn&&N.winbtn(mac?'mac':'win');
  zoomNow();ovlSend();
  if(CFG.om!==omLast){omLast=CFG.om;N&&N.miniOpen&&N.miniOpen(CFG.om!=='off')}
}}
const redrawKeep=()=>{const y=$('#page').scrollTop;draw(false);$('#page').scrollTop=y};
$('#page').addEventListener('click',async e=>{
  const o=e.target.closest('[data-o]');
  if(o){CFG[o.dataset.o]=JSON.parse(o.dataset.v);applyCfg();redrawKeep()}
  if(e.target.closest('[data-x=gpu]')){gpuOn=await N.gpu(!gpuOn);redrawKeep();toast('Перезапускаю…');setTimeout(()=>N.relaunch(),900)}
});
$('#page').addEventListener('input',e=>{const k=e.target.dataset.rg;if(!k)return;CFG[k]=+e.target.value;e.target.nextElementSibling.textContent=CFG[k]+(k==='oop'||k==='osc'?'%':'px');saveCfg();ovlSend()});

/* аватарка артиста в большом плеере */
const AVC={};
async function artAv(t){
  const el=$('#fa');el.querySelector('.avm')?.remove();if(!CFG.artav||!t.artist)return;
  const name=(t.arts&&t.arts[0])||t.artist;
  if(AVC[name]===undefined){AVC[name]='';try{const r=deep(await ytm('search',{query:name}),'musicResponsiveListItemRenderer').concat(deep(await ytm('search',{query:name+' artist'}),'musicResponsiveListItemRenderer')).find(x=>/^UC/.test(x.navigationEndpoint?.browseEndpoint?.browseId||''));
    const th=r?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;if(th)AVC[name]=th[0].url}catch(e){elog('settings.js:62',e)}}
  if(AVC[name]&&cur&&key(cur)===key(t)){el.querySelector('.avm')?.remove();el.insertAdjacentHTML('afterbegin',`<img class="avm" alt="" src="${esc(AVC[name])}">`)}
}
{const s=setMeta;setMeta=t=>{s(t);setTimeout(()=>artAv(t),450)}}

/* ---------- импорт лайков из Spotify ---------- */
async function spLikes(){
  const id=spKeys()[0];
  if(!N||!N.spAuth)return toast('Импорт лайков работает только в приложении для компьютера');
  if(!id)return toast('Сначала впиши Client ID Spotify: Настройки → Общее');
  try{
    const tok=await N.spAuth(id),have=new Set(L.fav.map(key)),add=[];
    let url='https://api.spotify.com/v1/me/tracks?limit=50';
    while(url&&L.fav.length+add.length<LIM().fav){
      const r=await http(url,{headers:{Authorization:'Bearer '+tok}});
      if(r.status!==200)throw new Error('Spotify ответил '+r.status);
      const d=JSON.parse(r.text);
      d.items.forEach(({track:x})=>{if(!x)return;const t={src:'spotify',title:x.name,artist:x.artists.map(a=>a.name).join(', '),arts:x.artists.map(a=>a.name),cover:x.album.images?.[0]?.url||'',dur:x.duration_ms/1000,link:x.external_urls?.spotify};
        if(!have.has(key(t))&&L.fav.length+add.length<LIM().fav){have.add(key(t));add.push(t)}});
      url=d.next;toast('Импортирую: '+add.length);
    }
    L.fav=[...L.fav,...add];store.set('fav',L.fav.map(strip));redrawKeep();toast('Добавлено лайков: '+add.length);
  }catch(e){toast('Не получилось: '+e.message)}
}

/* ---------- общие плейлисты с друзьями ---------- */
let SHP=[],FRN=[];
const shTracks=p=>{try{return JSON.parse(p.t||'[]').filter(t=>t&&SRC[t.src])}catch{return[]}};
async function shLoad(){
  await fbToken();const me=meGet().uid;
  const ids=Object.keys(await socReq('inbox/'+me)||{});
  SHP=(await Promise.all(ids.map(id=>socReq('shared/'+id).then(p=>p&&{...p,id}).catch(()=>null)))).filter(Boolean);
  const fr=await socReq('fr/'+me)||{};
  FRN=await Promise.all(Object.keys(fr).filter(k=>fr[k]==='friend').map(async id=>({id,n:await socReq('users/'+id+'/n').catch(()=>id)})));
  shDraw();
}
function shDraw(){
  const b=$('#shb');if(!b)return;
  b.innerHTML=SHP.map((p,i)=>`<div class="grp ob"><b>${esc(p.n)}</b><span>Треков: ${shTracks(p).length}</span><div class="opt"><button data-sh="play" data-i="${i}">Открыть</button><button data-sh="add" data-i="${i}">Добавить играющий трек</button>${p.o===meGet().uid?FRN.filter(f=>!(p.m||{})[f.id]).map(f=>`<button data-sh="inv" data-i="${i}" data-f="${esc(f.id)}">+ ${esc(f.n)}</button>`).join(''):''}</div></div>`).join('')||'<p class="st">Пока нет общих плейлистов.</p>';
}
async function shAct(a,el){
  const me=meGet().uid,p=SHP[+el.dataset.i];
  if(a==='new'){const n=$('#shn').value.trim().slice(0,60);if(!n)return toast('Напиши название');
    await fbToken();const id=me+'_'+Date.now().toString(36);
    await socReq('shared/'+id,'PUT',{o:me,n,t:JSON.stringify(store.get('mypl',[]).map(strip))});await socReq('inbox/'+me+'/'+id,'PUT',true);$('#shn').value='';return shLoad()}
  if(a==='play'){L.relTracks=shTracks(p);if(!L.relTracks.length)return toast('Плейлист пока пуст');relTitle=p.n;relPlId=null;relFrom='fav';ST.relTracks='';return go('rel')}
  if(a==='add'){if(!cur)return toast('Сначала включи трек');
    const fresh=await socReq('shared/'+p.id),l=shTracks(fresh);if(l.some(t=>key(t)===key(cur)))return toast('Уже есть');
    await socReq('shared/'+p.id+'/t','PUT',JSON.stringify([...l,strip(cur)].slice(-300)));toast('Добавлено');return shLoad()}
  if(a==='inv'){await socReq('shared/'+p.id+'/m/'+el.dataset.f,'PUT',true);await socReq('inbox/'+el.dataset.f+'/'+p.id,'PUT',true);toast('Друг добавлен');return shLoad()}
}
{const d=draw;draw=a=>{d(a);if(V!=='fav'||$('#shb'))return;
  $('#page .view').insertAdjacentHTML('beforeend',`<h3 class="gt">Импорт лайков</h3><div class="opt"><button data-x="spl">Импортировать лайки из Spotify</button></div><h3 class="gt">Общие с друзьями</h3><div class="sf"><input type="text" id="shn" placeholder="Название нового плейлиста" aria-label="Название"><button class="go" data-sh="new">Создать</button></div><div id="shb"><p class="st">Загружаю…</p></div>`);
  shLoad().catch(e=>{const b=$('#shb');if(b)b.innerHTML=`<p class="st">Не удалось загрузить: ${esc(e.message)}</p>`})}}
$('#page').addEventListener('click',e=>{
  if(e.target.closest('[data-x=spl]'))return spLikes();
  const s=e.target.closest('[data-sh]');if(s)shAct(s.dataset.sh,s).catch(err=>toast('Не получилось: '+err.message))});
applyCfg();
if(CFG.om!=='off'&&!CFG.oauto)N&&N.miniOpen&&N.miniOpen(true);
