/* Deezer, Apple Music, итоги года, аккаунт по почте */
/* ===== 2.2: Deezer, Apple Music, итоги года до 10 декабря, аккаунт по почте и режим владельца ===== */
/* ---------- Deezer (публичный API без ключа) ---------- */
const dzT=x=>({src:'deezer',title:x.title,artist:(x.artist&&x.artist.name)||'',arts:x.artist&&x.artist.name?[x.artist.name]:[],album:(x.album&&x.album.title)||'',cover:(x.album&&(x.album.cover_big||x.album.cover_medium))||'',dur:x.duration||0});
const dzGet=async p=>{const j=await getJSON('https://api.deezer.com'+p);if(j&&j.error)throw new Error('Deezer: '+(j.error.message||j.error.type||'ошибка'));return j};
const dzSearch=async(q,n=40)=>((await dzGet('/search?limit='+n+'&q='+enc(q))).data||[]).filter(x=>x&&x.title).map(dzT);
IMP.deezer=async u=>{
  const m=u.match(/deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album|track)\/(\d+)/);
  if(!m)throw new Error('нужна ссылка на плейлист, альбом или трек Deezer (не короткая link.deezer.com)');
  if(m[1]==='track'){const t=await dzGet('/track/'+m[2]);return {title:t.title,cover:dzT(t).cover,tracks:[dzT(t)]}}
  const meta=await dzGet('/'+m[1]+'/'+m[2]),list=await dzGet('/'+m[1]+'/'+m[2]+'/tracks?limit=500'),cv=meta.cover_big||meta.cover_medium||'';
  return {title:meta.title,cover:cv,tracks:(list.data||[]).map(x=>{const t=dzT(x);if(!t.cover)t.cover=cv;return t})};
};
/* ---------- Apple Music: iTunes Search API без ключа, а с токеном разработчика полный Apple Music API ---------- */
const amTok=()=>ownOk()?String(store.get('amtok','')).trim():'',amSf=()=>String(store.get('amsf','')||'ru').trim().toLowerCase().slice(0,2)||'ru';
const amArt=u=>String(u||'').replace(/\{w\}x\{h\}(bb)?/,'600x600bb').replace(/\d+x\d+bb/,'600x600bb');
const amApi=async p=>{const r=await http('https://api.music.apple.com/v1'+p,{headers:{Authorization:'Bearer '+amTok()}});
  if(r.status===401||r.status===403)throw new Error('Apple Music: токен разработчика не принят');if(r.status<200||r.status>=300)throw new Error('Apple Music ответил '+r.status);return JSON.parse(r.text)};
const amT=a=>({src:'apple',title:a.name,artist:a.artistName||'',arts:a.artistName?[a.artistName]:[],album:a.albumName||'',cover:amArt(a.artwork&&a.artwork.url),dur:(a.durationInMillis||0)/1000});
const itT=x=>({src:'apple',title:x.trackName,artist:x.artistName||'',arts:x.artistName?[x.artistName]:[],album:x.collectionName||'',cover:amArt(x.artworkUrl100),dur:(x.trackTimeMillis||0)/1000});
async function amSearch(q,n=40){
  if(amTok()){const j=await amApi(`/catalog/${amSf()}/search?types=songs&limit=${Math.min(n,25)}&term=${enc(q)}`);return ((j.results.songs||{}).data||[]).map(x=>amT(x.attributes)).filter(t=>t.title)}
  const j=await getJSON(`https://itunes.apple.com/search?media=music&entity=song&limit=${n}&country=${amSf()}&term=${enc(q)}`);
  return (j.results||[]).filter(x=>x.trackName).map(itT);
}
const amImpPage=IMP.apple;
IMP.apple=async u=>{
  const x=new URL(u),sf=(x.pathname.split('/')[1]||'us').toLowerCase().slice(0,2),one=x.searchParams.get('i'),id=(x.pathname.match(/\/(?:album|song)\/[^/]+\/(\d+)/)||[])[1],pl=(x.pathname.match(/\/playlist\/[^/]+\/(pl\.[\w.-]+)/)||[])[1];
  if(amTok()&&pl){const j=await amApi(`/catalog/${sf}/playlists/${pl}?include=tracks`),p=j.data[0];return {title:p.attributes.name,cover:amArt(p.attributes.artwork&&p.attributes.artwork.url),tracks:((p.relationships.tracks||{}).data||[]).map(t=>amT(t.attributes)).filter(t=>t.title)}}
  if(one||id){const j=await getJSON(`https://itunes.apple.com/lookup?id=${one||id}&entity=song&country=${sf}`),r=j.results||[];
    const tr=r.filter(y=>y.wrapperType==='track'&&y.trackName).map(itT),head=r[0]||{};return {title:head.collectionName||head.trackName||'Apple Music',cover:amArt(head.artworkUrl100),tracks:tr}}
  return amImpPage(u);
};

/* настройки платформ: токен Apple Music */
{const g=SECH.gen;SECH.gen=()=>g()+`<h3 class="gt">Apple Music и Deezer</h3>`+gp(
  inp('amtok','Токен разработчика Apple Music','',amTok(),'eyJ…','amtok','Сохранить')
 +inp('amsf','Страна каталога Apple Music','Две буквы: us, ru, ua, gb',amSf(),'ru','amsf','Сохранить')
 +`<div class="srow"><div><b>Deezer</b><span></span></div></div>`)}
document.addEventListener('click',e=>{const a=e.target.closest('[data-act=amtok],[data-act=amsf]');if(!a)return;if(!ownOk())return toast('Токены и ключи API доступны только владельцу');
  if(a.dataset.act==='amtok'){store.set('amtok',$('#amtok').value.trim());toast(amTok()?'Токен Apple Music сохранён':'Токен удалён')}
  else{store.set('amsf',$('#amsf').value.trim().toLowerCase().slice(0,2));toast('Страна: '+amSf())}});

/* ---------- итоги года: только 1–10 декабря ---------- */
const recapOpen=()=>{const d=new Date();return d.getMonth()===11&&d.getDate()<=10};
{const h=homeHTML;homeHTML=()=>{const x=h();return recapOpen()?x:x.replace(/<button data-w="year">[^<]*<\/button>/,'')}}
{const w=wrView;wrView=()=>{if(!recapOpen()){toast('Итоги года доступны до 10 декабря');return go('home')}return w()}}

/* ---------- аккаунт по почте и владелец ---------- */
const OWNER='alkonovdesign@gmail.com',OWN_ONLY=['prx','cus','wrk','syn'];
const ACC=()=>store.get('acct',null);
const isOwner=()=>{const a=ACC();return !!(a&&a.ver&&String(a.email||'').toLowerCase()===OWNER)};
const IDT='https://identitytoolkit.googleapis.com/v1/';
const accMsg={EMAIL_EXISTS:'Эта почта уже занята. Нажми «Войти»',INVALID_PASSWORD:'Неверный пароль',INVALID_LOGIN_CREDENTIALS:'Неверная почта или пароль',EMAIL_NOT_FOUND:'Такой почты нет, нажми «Создать аккаунт»',INVALID_EMAIL:'Некорректная почта',MISSING_PASSWORD:'Введи пароль',WEAK_PASSWORD:'Пароль короче 6 символов',TOO_MANY_ATTEMPTS_TRY_LATER:'Слишком много попыток, подожди немного',USER_DISABLED:'Аккаунт отключён',CREDENTIAL_TOO_OLD_LOGIN_AGAIN:'Войди заново',MISSING_EMAIL:'Введи почту'};
async function idCall(ep,body){
  const r=await fbCall(IDT+ep+'?key='+encodeURIComponent(fbKey()),JSON.stringify(body),true);
  if(!r.ok){const m=String((r.j.error&&r.j.error.message)||r.st);throw new Error(accMsg[m.split(/[ :]/)[0]]||(/OPERATION_NOT_ALLOWED/.test(m)?'Firebase отклонил вход по почте. Включи Email/Password в проекте с базой '+FB_DEFAULT.url.replace(/^https:\/\/|\.firebaseio\.com$/g,'')+' (ключ '+fbKey().slice(0,10)+'…). Ответ: '+m:'Ошибка: '+m))}
  return r.j;
}
function accSession(j){store.set('fb_rt',j.refreshToken);store.set('fb_rt2',j.refreshToken);FB.tok=j.idToken;FB.exp=Date.now()+(+j.expiresIn||3600)*1000}
async function accSync(){
  const t=await fbToken();if(!t)return;
  const u=((await idCall('accounts:lookup',{idToken:t})).users||[])[0];
  store.set('acct',u&&u.email?{email:u.email,ver:!!u.emailVerified}:null);
}
async function accRegister(email,pw){
  if(!/^\S+@\S+\.\S+$/.test(email))throw new Error('Некорректная почта');
  const t=await fbToken();if(!t)throw new Error('Нет связи с Firebase');
  const j=await idCall('accounts:signUp',{idToken:t,email,password:pw,returnSecureToken:true}); /* анонимный аккаунт становится почтовым, профиль и данные остаются */
  accSession(j);store.set('acct',{email:j.email||email,ver:false});
  await idCall('accounts:sendOobCode',{requestType:'VERIFY_EMAIL',idToken:j.idToken}).catch(e=>elog('services.js:71',e));
}
async function accLogin(email,pw){
  const j=await idCall('accounts:signInWithPassword',{email,password:pw,returnSecureToken:true});
  accSession(j);const m=meGet();m.uid=j.localId;delete m.un;
  try{const u=await socReq('users/'+j.localId);if(u)['n','un','av','ban','bio','st'].forEach(k=>{if(u[k]!==undefined)m[k]=u[k]});if(u&&u.links)m.links=linksOf(u.links)}catch(e){elog('services.js:76',e)}
  store.set('me',m);await accSync();
}
function accOut(){store.set('fb_rt','');store.set('fb_rt2','');store.set('acct',null);store.set('me',null);FB.tok='';FB.exp=0;location.reload()}
const accForm=()=>`<div class="accf"><input type="email" id="acce" placeholder="Почта" autocomplete="email" aria-label="Почта"><input type="password" id="accp" placeholder="Пароль, от 6 символов" autocomplete="current-password" aria-label="Пароль"><div class="accm" id="accm" role="status"></div>
  <div class="row2"><button class="btn pri" data-ac="reg">Создать аккаунт</button><button class="btn" data-ac="in">Войти</button></div><div class="row2"><button class="btn" data-ac="reset">Забыл пароль</button></div>
  <p>Если ты уже пользуешься приложением, «Создать аккаунт» просто добавит к текущему профилю почту и пароль, ничего не потеряется.</p></div>`;
SECH.acc=()=>{
  const a=ACC();
  return `<h3 class="gt">Аккаунт</h3>`+gp(a?`<div class="srow"><div><b>${esc(a.email)}</b><span>${a.ver?'Почта подтверждена':'Подтверди почту по письму от Firebase'}${isOwner()?' · Владелец':''}</span></div><div style="display:flex;gap:8px"><button class="btn" data-ac="chk">Проверить</button><button class="btn" data-ac="out">Выйти</button></div></div>`:accForm());
};
IC.acc='<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>';
const SEC_ALL=SEC.map(g=>[g[0],g[1].slice()]);SEC_ALL[0][1].unshift(['acc','Аккаунт','почта вход регистрация пароль владелец']);
for(const k of OWN_ONLY){const o=SECH[k];SECH[k]=()=>isOwner()?o():`<h3 class="gt">Только для владельца</h3>`+gp('<div class="lockc">Эта настройка влияет на всё приложение и открывается только на аккаунте владельца с подтверждённой почтой.</div>')}
{const s=settingsHTML;settingsHTML=()=>{SEC.forEach((g,i)=>{g[1]=SEC_ALL[i][1].filter(x=>isOwner()||!OWN_ONLY.includes(x[0]))});if(!isOwner()&&OWN_ONLY.includes(SS))SS='acc';return s()}}
/* поля токенов и ключей API (VK, Яндекс, Spotify, Apple Music) видит только владелец */
{const g=SECH.gen;SECH.gen=()=>{const h=g();if(isOwner())return h;return h.split('<h3 class="gt">').filter((c,i)=>i===0||!/^(VK Музыка|Spotify|Apple Music и Deezer)</.test(c)).join('<h3 class="gt">').replace(/ \(нужен токен ниже\)/g,'')}}
/* вещи владельца не действуют у остальных: свой CSS, прокси, чужая база */
{const a=applyCfg;applyCfg=()=>{a();if(!isOwner()){const cs=$('#ccss');if(cs)cs.textContent=''}}}
{const sb=socBase;socBase=()=>isOwner()?sb():FB_DEFAULT.url}
{const d=draw;draw=x=>{d(x);if(!isOwner())document.querySelectorAll('.pfdb').forEach(e=>e.remove())}}
async function accDo(btn){
  const k=btn.dataset.ac,box=btn.closest('.accf,#acm'),em=box&&box.querySelector('#acce'),pw=box&&box.querySelector('#accp'),msg=box&&box.querySelector('#accm');
  const say=t=>{if(msg)msg.textContent=t};
  try{
    if(k==='out')return accOut();
    if(k==='chk'){await accSync();toast(isOwner()?'Ты владелец':ACC()&&ACC().ver?'Почта подтверждена':'Почта пока не подтверждена');return draw()}
    const email=em.value.trim();
    if(k==='reset'){await idCall('accounts:sendOobCode',{requestType:'PASSWORD_RESET',email});return say('Письмо для сброса пароля отправлено')}
    if(k==='skip'){store.set('acc_skip',1);$('#acm')?.remove();return}
    btn.disabled=true;say('Подожди…');
    if(k==='reg')await accRegister(email,pw.value);else await accLogin(email,pw.value);
    $('#acm')?.remove();toast(k==='reg'?'Аккаунт создан. Подтверди почту по письму':'Вход выполнен');
    k==='in'?location.reload():draw();
  }catch(e){say(e.message);btn.disabled=false}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ac]');if(b)accDo(b)});
/* первый запуск: предлагаем завести аккаунт, можно пропустить */
function accWelcome(){
  if(ACC()||store.get('acc_skip',0)||$('#acm'))return;
  const m=document.createElement('div');m.id='acm';m.setAttribute('role','dialog');m.setAttribute('aria-label','Аккаунт');
  m.innerHTML=`<div><h3>Создай аккаунт</h3><p>Почта и пароль нужны, чтобы вернуть профиль и данные на другом устройстве.</p><input type="email" id="acce" placeholder="Почта" autocomplete="email"><input type="password" id="accp" placeholder="Пароль, от 6 символов" autocomplete="new-password"><div class="accm" id="accm" role="status"></div><div class="row2"><button class="btn pri" data-ac="reg">Создать аккаунт</button><button class="btn" data-ac="in">Войти</button></div><div class="row2"><button class="btn" data-ac="skip">Позже</button></div></div>`;
  document.body.append(m);
}
setTimeout(()=>{accSync().catch(e=>elog('services.js:120',e)).finally(()=>{if(!ACC())accWelcome();else if(V==='settings')draw()})},1800);
applyCfg();
