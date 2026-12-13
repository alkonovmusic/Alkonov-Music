/* Тексты песен: поиск на нескольких площадках, ремиксы, подсветка строк */
/* текст песни (lrclib.net, запасной вариант lyrics.ovh) */
const clean=x=>String(x||'').replace(/\s*[\(\[].*?[\)\]]/g,'').replace(/\s*(feat\.?|ft\.?|prod\.?)\s.*$/i,'').replace(/\s*[-–—]\s*(topic|official.*)$/i,'').trim();
/* ---------- тексты со всех площадок: LRCLIB → NetEase, Textyl (с таймкодами) → YouTube Music, lyrics.ovh (простой текст) ---------- */
const lyTO=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),ms))]);
const lyNorm=x=>String(x||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
/* LRC → одна метка на строку, без служебных строк */
function lrcFix(raw){
  const out=[];
  String(raw||'').split(/\r?\n/).forEach(l=>{
    const ts=[...l.matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)];if(!ts.length)return;
    const tx=l.replace(/\[[^\]]*\]/g,'').trim();
    if(/^(作词|作曲|编曲|制作人|混音|母带|词|曲|Lyrics by|Written by|Composed by|Music by|Produced by)\s*[:：]/i.test(tx))return;
    ts.forEach(m=>out.push([parseInt(m[1])*60+parseFloat(m[2].replace(':','.')),tx]));
  });
  out.sort((a,b)=>a[0]-b[0]);
  return out.map(([s,x])=>{const m=Math.floor(s/60),r=(s-m*60).toFixed(2).padStart(5,'0');return `[${String(m).padStart(2,'0')}:${r}] ${x}`}).join('\n');
}
async function lyNetease(t){
  const ti=clean(t.title),ar=clean(t.artist);if(!ti)return null;
  const r=await getJSON('https://music.163.com/api/search/get/web?csrf_token=&hlpretag=&hlposttag=&type=1&offset=0&total=true&limit=8&s='+enc((ar+' '+ti).trim()));
  const wt=lyNorm(ti),wa=lyNorm(ar),dur=t.dur||0;
  const songs=(r.result&&r.result.songs)||[];
  const sc=x=>{const n=lyNorm(clean(x.name));if(n!==wt&&!n.includes(wt)&&!wt.includes(n))return -1;
    let v=n===wt?3:1;const a=(x.artists||[]).map(z=>lyNorm(z.name)).join('|');
    if(wa&&a&&(a.includes(wa)||wa.includes(a.split('|')[0])))v+=3;else if(wa)return -1;
    if(dur&&x.duration){const d=Math.abs(x.duration/1000-dur);if(d<=3)v+=2;else if(d>12)return -1}
    return v};
  const best=songs.map(x=>[sc(x),x]).filter(z=>z[0]>0).sort((a,b)=>b[0]-a[0])[0];
  if(!best)return null;
  const l=await getJSON('https://music.163.com/api/song/lyric?lv=1&kv=1&tv=-1&id='+best[1].id);
  const synced=lrcFix(l.lrc&&l.lrc.lyric);
  if(synced&&synced.split('\n').length>=3)return {synced,plain:'',from:'NetEase',ref:(best[1].duration||0)/1000};
  const pl=String((l.lrc&&l.lrc.lyric)||'').replace(/\[[^\]]*\]/g,'').trim();
  return pl.length>40?{synced:'',plain:pl,from:'NetEase'}:null;
}
async function lyTextyl(t){
  const q=(clean(t.artist)+' '+clean(t.title)).trim();if(!q)return null;
  const a=await getJSON('https://api.textyl.co/api/lyrics?q='+enc(q));
  if(!Array.isArray(a)||a.length<3)return null;
  const synced=a.map(z=>{const s=+z.seconds||0,m=Math.floor(s/60);return `[${String(m).padStart(2,'0')}:${(s-m*60).toFixed(2).padStart(5,'0')}] ${String(z.lyrics||'').trim()}`}).join('\n');
  return {synced,plain:'',from:'Textyl'};
}
async function lyYtm(t){
  const id=t.yt||(t.src==='ytm'?'':await ytFind(t).catch(()=>''));if(!id)return null;
  const n=await ytm('next',{videoId:id});
  const tab=deep(n,'tabRenderer').find(x=>/^MPLYt/.test(x?.endpoint?.browseEndpoint?.browseId||''));
  const bid=tab&&tab.endpoint.browseEndpoint.browseId;if(!bid)return null;
  const b=await ytm('browse',{browseId:bid});
  const sh=deep(b,'musicDescriptionShelfRenderer')[0];
  const text=((sh&&sh.description&&sh.description.runs)||[]).map(r=>r.text).join('').trim();
  return text.length>40?{synced:'',plain:text,from:'YouTube Music'}:null;
}
async function lyOvh(t){
  const o=await getJSON(`https://api.lyrics.ovh/v1/${enc(clean(t.artist))}/${enc(clean(t.title))}`);
  const x=String(o&&o.lyrics||'').trim();
  return x.length>40?{synced:'',plain:x,from:'lyrics.ovh'}:null;
}
/* все запасные площадки опрашиваются одновременно; побеждает текст с таймкодами, потом по порядку важности */
async function lyrMore(t){
  const jobs=[lyNetease,lyTextyl,lyYtm,lyOvh].map(f=>lyTO(f(t),9000).catch(e=>{console.warn('lyrics',f.name,e&&e.message);return null}));
  const res=await Promise.all(jobs);
  return res.find(r=>r&&r.synced)||res.find(r=>r&&r.plain)||null;
}
/* ремикс / slowed / sped up / edit: название оригинала без пометок. «Исполнитель - Название (… remix)» разбирается на исполнителя и название */
const LY_MARK='remix|mix|edit|version|ver\\.?|slowed|sped\\s*up|speed\\s*up|reverb|nightcore|vip|bootleg|flip|rework|cover|live|acoustic|instrumental|extended|radio|lofi|lo-fi|8d|bass\\s*boosted|ремикс|ускорен\\w*|замедлен\\w*|кавер';
function lyBaseTitle(t){
  let ti=String(t.title||''),ar=String(t.artist||'');
  const mk=new RegExp('\\b('+LY_MARK+')\\b','i');
  const had=mk.test(ti);
  ti=ti.replace(/\s*[\(\[\{][^\)\]\}]*[\)\]\}]/g,m=>mk.test(m)||/feat|ft\.|prod|official|video|audio|lyrics|visuali[sz]er/i.test(m)?'':m);
  ti=ti.replace(new RegExp('\\s[-–—|]\\s[^-–—|]*\\b('+LY_MARK+')\\b.*$','i'),'');
  ti=ti.replace(/\s*(feat\.?|ft\.?|prod\.?)\s.*$/i,'').replace(/\s*@\S+/g,'');
  const parts=ti.split(/\s[-–—]\s/);
  if(parts.length>=2){ar=parts[0];ti=parts.slice(1).join(' - ')}
  ti=ti.replace(new RegExp('\\b('+LY_MARK+')\\b','gi'),'').replace(/\s{2,}/g,' ').replace(/[\s\-–—|]+$/,'').trim();
  if(!ti)return null;
  return {title:ti,artist:ar.replace(/\s*-\s*topic$/i,'').trim(),remix:had};
}
/* свободный поиск оригинала: ищем по названию (с исполнителем и без), берём текст только при точном совпадении названия */
async function lyRelaxed(bt,w0,vers){
  const API='https://lrclib.net/api',nm=x=>lyNorm(clean(x)),want=nm(bt.title);
  if(want.length<3)return null;
  const arN=nm(bt.artist);
  const qs=[`track_name=${enc(bt.title)}&artist_name=${enc(bt.artist)}`,`q=${enc((bt.artist+' '+bt.title).trim())}`,`track_name=${enc(bt.title)}`];
  const seen=new Map();
  for(const q of qs){
    const l=await getJSON(`${API}/search?${q}`).catch(()=>null);
    (Array.isArray(l)?l:[]).forEach(x=>{if(x&&(x.syncedLyrics||x.plainLyrics)&&nm(x.trackName)===want&&!seen.has(x.id))seen.set(x.id,x)});
    if(seen.size>=6)break;
  }
  const pool=[...seen.values()];if(!pool.length)return null;
  const aOk=x=>{const a=nm(x.artistName);return !!arN&&!!a&&(a.includes(arN)||arN.includes(a))};
  const sc=x=>(aOk(x)?100:0)+(x.syncedLyrics?20:0)-(w0&&x.duration?Math.min(19,Math.abs(x.duration-w0)/10):0);
  const best=pool.sort((a,b)=>sc(b)-sc(a))[0];
  if(!aOk(best)&&!best.syncedLyrics&&want.length<6)return null; /* исполнитель не совпал: нужен хотя бы текст с таймкодами */
  return {synced:best.syncedLyrics||'',plain:best.plainLyrics||'',ref:vers?(+best.duration||0):0,from:'оригинал'};
}
/* ---------- постоянный кэш: найденные тексты хранятся на диске (lyc), свои тексты отдельно (lyu) и не вытесняются ---------- */
const LYC_MAX=250;
let LYU={};
try{Object.assign(LY,JSON.parse(localStorage.getItem('lyc')||'{}'));LYU=JSON.parse(localStorage.getItem('lyu')||'{}')}catch(e){elog('lyrics.js:cache',e)}
function lyStore(k,d){
  if(!d||(!d.synced&&!d.plain))return; /* пустой результат не запоминаем: позже текст может появиться */
  LY[k]={synced:d.synced||'',plain:d.synced?'':(d.plain||''),ref:d.ref||0,from:d.from||''};
  delete LY[k];LY[k]={synced:d.synced||'',plain:d.synced?'':(d.plain||''),ref:d.ref||0,from:d.from||''}; /* в конец: свежие не вытесняются */
  const keys=Object.keys(LY).filter(x=>LY[x]&&(LY[x].synced||LY[x].plain));
  let over=keys.length-LYC_MAX;for(let i=0;i<over;i++)delete LY[keys[i]];
  lySave();
}
function lySave(){
  const o={};Object.keys(LY).forEach(x=>{if(LY[x]&&(LY[x].synced||LY[x].plain))o[x]=LY[x]});
  for(let n=0;n<4;n++){
    try{localStorage.setItem('lyc',JSON.stringify(o));return}
    catch(e){const ks=Object.keys(o);ks.slice(0,Math.ceil(ks.length/2)).forEach(x=>delete o[x])} /* нет места: выбрасываем старую половину */
  }
}
function lyUserSave(){try{localStorage.setItem('lyu',JSON.stringify(LYU))}catch(e){elog('lyrics.js:lyu',e);toast('Не хватило места, текст не сохранён')}}
/* поиск текста для трека: возвращает {synced,plain,ref,from}; при отсутствии сети бросает ошибку */
async function lyFetch(t){
  let d;
      const API='https://lrclib.net/api';
      /* 404 = в базе нет такого текста; любая другая ошибка = нет связи, такой ответ не кэшируем */
      const get=q=>getJSON(`${API}/get?${q}`).catch(e=>{if(String(e.message).includes('404'))return null;throw e});
      const hasL=r=>!!(r&&(r.syncedLyrics||r.plainLyrics));
      /* текст берётся, только если совпадают название, исполнитель и длительность: иначе это другая песня или другая версия */
      const w0=t.dur||(cur&&key(cur)===key(t)?curDur():0)||0,vers=/slowed|sped|speed|nightcore|reverb|ускор|замедл|слоу/i.test(String(t.title||''));
      const nm=x=>lyNorm(clean(x)),names=arNames(t).map(nm).filter(Boolean);
      const okDur=d=>!w0||!d||(vers?(d/w0>.4&&d/w0<2.5):Math.abs(d-w0)<=8);
      const okArt=a=>{const b=nm(a);return !names.length||!b||names.some(n=>b.includes(n)||n.includes(b))};
      const okR=(x,tn,ta)=>{if(!x)return false;const a=nm(x.trackName),b=nm(tn);return (!a||!b||a===b||a.includes(b)||b.includes(a))&&okArt(x.artistName||ta)&&okDur(x.duration)};
      const pick=(l,tn,ta)=>{
        if(!Array.isArray(l))return null;
        const g=l.filter(x=>okR(x,tn,ta)),sy=g.filter(x=>x.syncedLyrics),pool=sy.length?sy:g.filter(x=>x.plainLyrics);
        if(!pool.length)return null;
        return w0?pool.slice().sort((a,b)=>Math.abs((a.duration||1e5)-w0)-Math.abs((b.duration||1e5)-w0))[0]:pool[0];
      };
      /* варианты названия: как есть, очищенное, и «Исполнитель - Название» из названия видео */
      const sm=CFG.spLy!==false?await spMeta(t).catch(()=>null):null;
      const pairs=[...(sm?[[sm.title,sm.artist,sm.album,sm.dur],[sm.title,sm.artist,'',sm.dur]]:[]),[t.title,t.artist||'',''],[clean(t.title),clean(t.artist),'']];
      const parts=String(t.title||'').split(/\s[-–—]\s/);
      if(parts.length>=2)pairs.push([parts.slice(1).join(' - '),parts[0],'']);
      const uniq=[...new Map(pairs.filter(p=>p[0]).map(p=>[p.join('|'),p])).values()];
      let r=null;
      for(const [tn,ta,al,du] of uniq){
        const dd=du||t.dur;
        r=await get(`track_name=${enc(tn)}&artist_name=${enc(ta)}${al?'&album_name='+enc(al):''}${dd?'&duration='+Math.round(dd):''}`);
        if(hasL(r)&&okR(r,tn,ta))break;
        const found=pick(await getJSON(`${API}/search?track_name=${enc(tn)}&artist_name=${enc(ta)}`).catch(e=>{if(String(e.message).includes('404'))return null;throw e}),tn,ta);
        if(found){r=found;break}
        r=null;
      }
      if(!hasL(r)){ /* последний шанс: поиск по названию, но только если название совпадает точно */
        const want=(clean(t.title)||t.title||'').toLowerCase();
        const list=await getJSON(`${API}/search?q=${enc(clean(t.title)||t.title)}`).catch(()=>[]);
        r=(Array.isArray(list)?list:[]).find(x=>(x.trackName||'').toLowerCase()===want&&(x.syncedLyrics||x.plainLyrics)&&okR(x,t.title,t.artist))||null;
      }
      d={synced:r?.syncedLyrics||'',plain:r?.plainLyrics||'',ref:+(r&&r.duration)||0};
      if(!d.synced&&!d.plain){
        const more=await lyrMore(t);
        if(more){d.synced=more.synced||'';d.plain=more.plain||'';d.from=more.from;d.ref=more.ref||0}
      }
      /* ремикс, slowed, edit и т.п.: своего текста нет, ищем текст оригинала по похожему названию */
      if(!d.synced&&!d.plain){
        const bt=lyBaseTitle(t);
        if(bt&&(bt.remix||bt.title.toLowerCase()!==String(t.title||'').toLowerCase())){
          const o=await lyRelaxed(bt,w0,vers).catch(()=>null)||await lyrMore({...t,title:bt.title,artist:bt.artist||t.artist,dur:0}).catch(()=>null);
          if(o){d.synced=o.synced||'';d.plain=o.plain||'';d.from=o.from||'оригинал';d.ref=o.ref||0}
        }
      }
  return d;
}
async function loadLyrics(t){
  const k=key(t),box=$('#lyr');
  lines=[];lyI=-1;lyBase=[];lyRef=0;lyK=1;
  let d=LYU[k]||LY[k];
  if(!d){
    box.innerHTML='<p class="ln">Ищу текст…</p>';
    try{d=await lyFetch(t);lyStore(k,d);if(!(d.synced||d.plain))LY[k]=d}
    catch(e){
      elog('lyrics.js:fetch',e);
      if(cur&&key(cur)===k)box.innerHTML='<p class="ln">Не удалось загрузить текст: нет связи. Открой трек ещё раз</p>';
      return;
    }
  }
  if(!cur||key(cur)!==k)return;
  if(d.synced)lines=d.synced.split('\n').map(l=>{const m=l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);return m?{t:parseInt(m[1])*60+parseFloat(m[2]),x:m[3]}:null}).filter(l=>l&&l.x);
  else if(d.plain)lines=d.plain.split('\n').filter(Boolean).map(x=>({t:null,x}));
  if(d.synced&&lines.length&&lines[0].t!=null){lyBase=lines.map(l=>l.t);lyRef=d.ref||0;lyK=1;lyScale()}
  lyrRender=()=>{const bx=$('#lyr');if(!bx)return;bx.innerHTML=lines.map((l,i)=>`<p class="ln${CFG.words?' w':''}" data-i="${i}">${esc(l.x)}${l.tr?`<small class="tl" style="display:block;font-size:.55em;opacity:.65">${esc(l.tr)}</small>`:''}</p>`).join('');lyAnim(bx);lyI=-1;lyrTick(lyrPos()+(CFG.lyOff||0))};
  box.innerHTML=lines.length?lines.map((l,i)=>`<p class="ln${CFG.words?' w':''}" data-i="${i}">${CFG.words?l.x.split(' ').map(w=>`<span>${esc(w)}</span>`).join(' '):esc(l.x)}</p>`).join(''):'<p class="ln">Для этого трека текста не нашлось</p>';
  lyAnim(box);box.scrollTop=0;
}

let lyrRender=null;
let scPos=0,scAt=0;
/* версии slowed / sped up / nightcore длиннее или короче оригинала: если известна длительность версии текста, таймкоды растягиваются под наш трек */
let lyBase=[],lyRef=0,lyK=1;
function lyScale(){
  if(!lines.length||lyBase.length!==lines.length||lines[0].t==null)return;
  const dur=curDur()||(cur&&cur.dur)||0;let k=1;
  if(lyRef>20&&dur>20){const r=dur/lyRef;if(Math.abs(r-1)>.07&&r>.4&&r<2.5)k=r}
  if(Math.abs(k-lyK)<.002)return;
  lyK=k;lines.forEach((l,i)=>{l.t=lyBase[i]*k});
}
/* у текста без таймкодов время строк оценивается по длине строк и длительности трека (грубо, но текст хотя бы идёт вместе с песней) */
let lyEstK='',lyEstT=null;
function lyTimes(){
  if(!lines.length)return null;
  if(lines[0].t!=null)return lines.map(l=>l.t);
  const dur=curDur();if(!(dur>20))return null;
  const ck=(cur?key(cur):'')+'|'+lines.length+'|'+Math.round(dur);
  if(ck===lyEstK&&lyEstT)return lyEstT;
  const w=lines.map(l=>Math.max(10,String(l.x).length)),tot=w.reduce((a,b)=>a+b,0),a=dur*.07,span=dur*.86;
  let acc=0;lyEstT=w.map(x=>{const t=a+span*acc/tot;acc+=x;return t});lyEstK=ck;
  return lyEstT;
}
/* текущая позиция в секундах из активного плеера */
function lyrPos(){
  if(mode==='yt'&&ytp&&typeof ytp.getCurrentTime==='function'){const v=ytp.getCurrentTime();if(typeof v==='number'&&isFinite(v))return v}
  if(mode==='sc')return scPos+(playing?(performance.now()-scAt)/1000:0);
  return audio.currentTime||0;
}
/* подсветка строки каждый кадр, а не раз в 250 мс; сдвиг задаётся в настройках */
(function lyrLoop(){
  requestAnimationFrame(lyrLoop);
  if(!FO||!playing||!lines.length)return;
  if(lyBase.length)lyScale();
  lyrTick(lyrPos()+(CFG.lyOff||0));
})();
/* каждая строка получает свой номер: от него зависят задержка появления и фаза «плавания» */
function lyAnim(box){[...box.children].forEach((e,i)=>{e.style.setProperty('--i',Math.min(i,14));e.style.setProperty('--fd',(7+(i%4)*.9)+'s')})}
function lyrTick(sec){
  if(!FO||!lines.length)return;
  const T=lyTimes();if(!T)return;
  let i=-1;while(i+1<lines.length&&T[i+1]<=sec)i++;
  if(CFG.words&&i>=0&&lines[i+1]){const sp=$('#lyr').children[i]?.children;if(sp){const f=(sec-T[i])/Math.max(.5,T[i+1]-T[i])*sp.length;[...sp].forEach((x,k)=>x.classList.toggle('d',k<f))}}
  if(i===lyI)return;lyI=i;
  const box=$('#lyr');
  [...box.children].forEach((e,j)=>e.classList.toggle('on',j===i));
  const e=box.children[i];
  if(e)lyScroll(box,e.offsetTop-box.clientHeight/2+e.offsetHeight/2);
}
/* собственная плавная прокрутка: ease-in-out по времени, а не короткий «рывок» встроенного smooth */
function lyScroll(box,to){
  const from=box.scrollTop,d=to-from;
  cancelAnimationFrame(box.__ly);
  if(Math.abs(d)<1)return;
  if(document.hidden||(typeof CFG!=='undefined'&&CFG.anim===false)){box.scrollTop=to;return}
  const t0=performance.now(),dur=Math.min(950,380+Math.abs(d)*.55);
  const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  const step=t=>{
    const k=Math.min(1,(t-t0)/dur);
    box.scrollTop=from+d*ease(k);
    if(k<1)box.__ly=requestAnimationFrame(step);
  };
  box.__ly=requestAnimationFrame(step);
}

/* ---------- «Не тот текст»: перебор других вариантов ---------- */
const LYAL={};
async function lyCandidates(t){
  const API='https://lrclib.net/api',bt=lyBaseTitle(t)||{title:clean(t.title),artist:clean(t.artist)};
  const qs=[`q=${enc((bt.artist+' '+bt.title).trim())}`,`track_name=${enc(bt.title)}&artist_name=${enc(bt.artist)}`,`q=${enc(clean(t.title)||t.title)}`];
  const out=[],seen=new Set();
  for(const q of qs){
    const l=await getJSON(`${API}/search?${q}`).catch(()=>null);
    (Array.isArray(l)?l:[]).forEach(x=>{if(x&&(x.syncedLyrics||x.plainLyrics)&&!seen.has(x.id)){seen.add(x.id);out.push({synced:x.syncedLyrics||'',plain:x.syncedLyrics?'':(x.plainLyrics||''),ref:0,from:'LRCLIB: '+(x.artistName||'')+' – '+(x.trackName||'')})}});
    if(out.length>=12)break;
  }
  const more=await lyrMore({...t,title:bt.title,artist:bt.artist||t.artist,dur:0}).catch(()=>null);
  if(more)out.push(more);
  return out;
}
async function lyWrong(){
  if(!cur)return;const k=key(cur);
  if(LYU[k])return toast('Сейчас стоит твой текст. Удали его кнопкой «Свой текст»');
  toast('Ищу другие варианты…');
  let c=LYAL[k];
  if(!c){
    const now=LY[k],sig=x=>String(x&&(x.synced||x.plain)||'').slice(0,160);
    c=LYAL[k]={list:(await lyCandidates(cur).catch(e=>{elog('lyrics.js:cands',e);return[]})).filter(x=>sig(x)!==sig(now)),i:-1};
  }
  if(!c.list.length)return toast('Других вариантов не нашлось. Можно вставить свой текст');
  c.i=(c.i+1)%c.list.length;
  const d=c.list[c.i];
  delete LY[k];lyStore(k,d);
  loadLyrics(cur);
  toast('Вариант '+(c.i+1)+' из '+c.list.length+': '+(d.from||'найден'));
}
/* ---------- «Свой текст»: можно вставить обычный текст или LRC с таймкодами [мм:сс.хх] ---------- */
function lyOwn(){
  if(!cur||$('#lyo'))return;const k=key(cur);
  const ov=document.createElement('div');ov.id='lyo';
  const has=!!LYU[k],txt=has?(LYU[k].raw||LYU[k].plain||''):'';
  ov.innerHTML=`<div><h4>Свой текст для «${esc(cur.title)}»</h4><p>Вставь обычный текст или LRC с таймкодами вида [01:23.45]. Он будет открываться вместо найденного, даже без интернета.</p><textarea id="lyot" placeholder="Текст песни…"></textarea><div class="row">${has?'<button class="btn" id="lyod">Удалить свой текст</button>':''}<button class="btn" id="lyoc">Отмена</button><button class="btn" id="lyos" style="background:#fff;color:#000">Сохранить</button></div></div>`;
  document.body.appendChild(ov);$('#lyot').value=txt;
  const close=()=>ov.remove();
  ov.addEventListener('click',e=>{if(e.target===ov)close()});
  $('#lyoc').onclick=close;
  if(has)$('#lyod').onclick=()=>{delete LYU[k];lyUserSave();close();loadLyrics(cur);toast('Свой текст удалён')};
  $('#lyos').onclick=()=>{
    const raw=$('#lyot').value.trim();if(!raw){close();return}
    const synced=/\[\d+:\d+/.test(raw)?lrcFix(raw):'';
    LYU[k]=synced&&synced.split('\n').length>=2?{synced,plain:'',raw,ref:0,from:'свой текст'}:{synced:'',plain:raw.replace(/\[[^\]]*\]\s*/g,''),raw,ref:0,from:'свой текст'};
    lyUserSave();close();loadLyrics(cur);toast('Текст сохранён');
  };
  setTimeout(()=>$('#lyot').focus(),50);
}
/* ---------- офлайн: тексты избранных треков подтягиваются в фоне, по одному, пока есть сеть ---------- */
const lyTried=new Set();let lyPreN=0;
setInterval(async()=>{
  try{
    if(CFG.lyPre===false||!navigator.onLine||document.hidden||lyPreN>=60||typeof L==='undefined'||!Array.isArray(L.fav))return;
    const t=L.fav.find(x=>x&&x.title&&!LYU[key(x)]&&!(LY[key(x)]&&(LY[key(x)].synced||LY[key(x)].plain))&&!lyTried.has(key(x)));
    if(!t)return;
    lyTried.add(key(t));lyPreN++;
    lyStore(key(t),await lyFetch(t));
  }catch(e){elog('lyrics.js:prefetch',e)}
},25000);
