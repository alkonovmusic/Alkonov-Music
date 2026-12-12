/* Платформы: импорт по ссылке, YouTube Music, Spotify */
/* ---------- платформы и импорт по ссылке ---------- */
const http=(u,o)=>window.native?window.native.http(u,o):fetch(u,o).then(async r=>({status:r.status,text:await r.text()}));
const PLAT=['ytm','soundcloud','spotify','apple','deezer','yandex','vk'];
const PING={ytm:'https://www.youtube.com/generate_204',soundcloud:'https://soundcloud.com',spotify:'https://open.spotify.com',yandex:'https://api.music.yandex.net/landing3',vk:'https://vk.com',apple:'https://itunes.apple.com/search?term=a&limit=1',deezer:'https://api.deezer.com/infos',mts:'https://music.mts.ru',zvuk:'https://zvuk.com'};
const PS={};
const deep=(o,k,out=[])=>{if(o&&typeof o==='object'){if(k in o)out.push(o[k]);for(const v of Object.values(o))deep(v,k,out)}return out};
const txt=x=>x?.simpleText||(x?.runs||[]).map(r=>r.text).join('')||'';
const secs=s=>String(s||'').split(':').reduce((a,b)=>a*60+(+b||0),0);
const iso=s=>{const m=/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s||'');return m?(+m[1]||0)*3600+(+m[2]||0)*60+(+m[3]||0):0};
const thumb=v=>v?.thumbnail?.thumbnails?.slice(-1)[0]?.url;
const jparse=r=>{try{return JSON.parse(r.text)}catch{throw new Error('сервис ответил не так, как ждали (код '+r.status+')')}};
async function yt(ep,body){
  return jparse(await http('https://www.youtube.com/youtubei/v1/'+ep+'?prettyPrint=false',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({context:{client:{clientName:'WEB',clientVersion:'2.20241201.00.00',hl:'en',gl:'GB'}},...body})}));
}
const ytI2=v=>({src:'ytm',yt:v.videoId,title:txt(v.title),artist:txt(v.ownerText||v.longBylineText||v.shortBylineText).replace(/ - Topic$/,''),cover:thumb(v),dur:+v.lengthSeconds||secs(txt(v.lengthText))});

/* ---------- YouTube Music: поиск песен, чарт, релизы, страницы исполнителей (music.youtube.com) ---------- */
async function ytm(ep,body,loc){
  return jparse(await http('https://music.youtube.com/youtubei/v1/'+ep+'?prettyPrint=false',{method:'POST',
    headers:{'Content-Type':'application/json','Origin':'https://music.youtube.com','Referer':'https://music.youtube.com/'},
    body:JSON.stringify({context:{client:{clientName:'WEB_REMIX',clientVersion:'1.20241127.01.00',hl:(loc&&loc.hl)||'en',gl:(loc&&loc.gl)||'GB'}},...body})}));
}
const upc=u=>u?String(u).replace(/=w\d+-h\d+[^\s]*$/,'=w400-h400-l90-rj'):'';
const rcol=c=>c?.musicResponsiveListItemFlexColumnRenderer?.text?.runs||[];
const TM=/^\d{1,2}:\d{2}(?::\d{2})?$/;
/* одна строка списка YouTube Music -> трек. o.filtered: поиск уже отфильтрован по песням, o.artist: имя исполнителя известно заранее */
function ytmItem(r,o={}){
  if(!r)return null;
  const id=r.playlistItemData?.videoId||deep(r.overlay||{},'watchEndpoint')[0]?.videoId;
  if(!id)return null;
  const title=rcol(r.flexColumns?.[0]).map(x=>x.text).join('').trim();
  if(!title)return null;
  const runs=rcol(r.flexColumns?.[1]);
  const free=!o.filtered&&!o.artist;
  const lab=free&&runs.length&&/^(song|video|episode|album|single|ep|playlist|artist|podcast|profile)$/i.test(String(runs[0].text).trim())?String(runs[0].text).trim().toLowerCase():'';
  if(free&&lab!=='song')return null;
  const ar=runs.filter(x=>/^UC/.test(x.navigationEndpoint?.browseEndpoint?.browseId||''));
  let names=o.artist?[o.artist]:ar.map(x=>String(x.text).trim()).filter(Boolean);
  if(!names.length&&!o.artist){
    const f=runs.map(x=>String(x.text).trim()).find(z=>z&&z!=='•'&&!TM.test(z)&&!/^(song|video)$/i.test(z));
    if(f)names=[f];
  }
  const fx=(r.fixedColumns||[]).flatMap(c=>c?.musicResponsiveListItemFixedColumnRenderer?.text?.runs||[]);
  const d=[...runs,...fx].map(x=>String(x.text).trim()).find(z=>TM.test(z));
  const th=r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
  const out={src:'ytm',yt:id,title,artist:names.join(', '),cover:upc(th&&th.length?th[th.length-1].url:''),dur:d?secs(d):0};
  if(names.length)out.arts=names;
  const aid=o.aid||ar[0]?.navigationEndpoint?.browseEndpoint?.browseId;if(aid)out.aid=aid;
  return out;
}
/* элемент «радио» (следующие треки) */
const ytmPanel=v=>{
  if(!v||!v.videoId)return null;
  const by=v.longBylineText?.runs||v.shortBylineText?.runs||[];
  const ar=by.filter(x=>/^UC/.test(x.navigationEndpoint?.browseEndpoint?.browseId||''));
  const names=(ar.length?ar:by.slice(0,1)).map(x=>String(x.text).trim()).filter(Boolean);
  const o={src:'ytm',yt:v.videoId,title:txt(v.title),artist:names.join(', '),cover:upc(thumb(v)),dur:secs(txt(v.lengthText))};
  if(names.length)o.arts=names;
  const aid=ar[0]?.navigationEndpoint?.browseEndpoint?.browseId;if(aid)o.aid=aid;
  return o.title?o:null;
};
const dedupYt=l=>{const seen=new Set();return l.filter(x=>x&&!seen.has(x.yt)&&seen.add(x.yt))};
const YTM_SONGS='EgWKAQIIAWoMEA4QChADEAQQCRAF';
async function ytmSearch(q,n=20){
  let l=deep(await ytm('search',{query:q,params:YTM_SONGS}),'musicResponsiveListItemRenderer').map(r=>ytmItem(r,{filtered:true})).filter(Boolean);
  if(!l.length)l=deep(await ytm('search',{query:q}),'musicResponsiveListItemRenderer').map(r=>ytmItem(r)).filter(Boolean);
  return dedupYt(l).slice(0,n);
}
async function ytmChart(cc='ZZ'){
  const d=await ytm('browse',{browseId:'FEmusic_charts',formData:{selectedValues:[cc]}});
  const l=dedupYt(deep(d,'musicResponsiveListItemRenderer').map(r=>ytmItem(r,{filtered:true})).filter(Boolean)).slice(0,30);
  if(!l.length)throw new Error('чарт сейчас недоступен');
  return l;
}
async function ytmReleases(loc){
  const d=await ytm('browse',{browseId:'FEmusic_new_releases_albums'},loc);
  const out=[];
  deep(d,'musicTwoRowItemRenderer').forEach(x=>{
    const id=x.navigationEndpoint?.browseEndpoint?.browseId;
    if(!id||!/^MPRE/.test(id))return;
    const th=x.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails||[];
    const sub=(x.subtitle?.runs||[]).map(r=>r.text).join('').replace(/^\s*(album|single|ep)\s*•\s*/i,'').trim();
    out.push({id,title:txt(x.title),artist:sub,cover:upc(th.length?th[th.length-1].url:'')});
  });
  if(!out.length)throw new Error('релизы сейчас недоступны');
  return out.slice(0,20);
}
const subRu=t=>String(t||'').replace(/\s*subscribers?/i,'').replace(/(\d)\s*M\b/,'$1 млн').replace(/(\d)\s*K\b/,'$1 тыс.').trim();
async function ytmChartArtists(cc='ZZ'){
  const d=await ytm('browse',{browseId:'FEmusic_charts',formData:{selectedValues:[cc]}});
  const out=[],seen=new Set();
  deep(d,'musicResponsiveListItemRenderer').forEach(r=>{
    const id=r.navigationEndpoint?.browseEndpoint?.browseId;
    if(!/^UC/.test(id||'')||seen.has(id)||r.playlistItemData?.videoId)return;
    const name=rcol(r.flexColumns?.[0]).map(x=>x.text).join('').trim();
    if(!name)return;seen.add(id);
    const th=r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
    out.push({id,name,sub:subRu(rcol(r.flexColumns?.[1]).map(x=>x.text).join('')),pic:upc(th&&th.length?th[th.length-1].url:'')});
  });
  if(!out.length)throw new Error('нет данных');
  return out.slice(0,10);
}
const YTM_PLAYLISTS='EgWKAQIoAWoMEA4QChADEAQQCRAF';
async function ytmPlaylists(qq){
  const q=async p=>deep(await ytm('search',p),'musicResponsiveListItemRenderer');
  let rows=[];try{rows=await q({query:qq||'top hits',params:YTM_PLAYLISTS})}catch(e){elog('platforms.js:108',e)}
  const out=[],seen=new Set();
  const take=list=>list.forEach(r=>{
    const id=r.navigationEndpoint?.browseEndpoint?.browseId;
    if(!/^VL/.test(id||'')||seen.has(id))return;
    const title=rcol(r.flexColumns?.[0]).map(x=>x.text).join('').trim();if(!title)return;seen.add(id);
    const runs=rcol(r.flexColumns?.[1]).map(x=>String(x.text).trim()).filter(z=>z&&z!=='•'&&!/^playlist$/i.test(z)&&!/(song|view|track|play)s?$/i.test(z));
    const th=r.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
    out.push({id,title,by:runs[0]||'',cover:upc(th&&th.length?th[th.length-1].url:'')});
  });
  take(rows);
  if(!out.length){try{take(await q({query:(qq||'top hits')+' playlist'}))}catch(e){elog('platforms.js:119',e)}}
  if(!out.length)throw new Error('нет данных');
  return out.slice(0,10);
}
async function ytmPlaylist(id){
  const d=await ytm('browse',{browseId:id});
  return dedupYt(deep(d,'musicResponsiveListItemRenderer').map(r=>ytmItem(r,{filtered:true})).filter(Boolean));
}
async function ytmAlbum(rel){
  const d=await ytm('browse',{browseId:rel.id});
  return dedupYt(deep(d,'musicResponsiveListItemRenderer').map(r=>ytmItem(r,{artist:rel.artist||''})).filter(Boolean)).map(t=>({...t,cover:t.cover||rel.cover}));
}
/* страница исполнителя YouTube Music: все песни, если открывается список «Песни», иначе популярные */
async function ytmArtist(aid,name){
  const d=await ytm('browse',{browseId:aid});
  const shelves=deep(d,'musicShelfRenderer');
  const sh=shelves.find(x=>/song/i.test(txt(x.title)))||shelves[0];
  const top=sh?(sh.contents||[]).map(c=>ytmItem(c.musicResponsiveListItemRenderer,{artist:name,aid})).filter(Boolean):[];
  const more=sh?.bottomEndpoint?.browseEndpoint?.browseId;
  if(more){
    try{
      const all=deep(await ytm('browse',{browseId:more}),'musicResponsiveListItemRenderer').map(r=>ytmItem(r,{filtered:true,aid})).filter(Boolean);
      if(all.length)return dedupYt(all);
    }catch(e){elog('platforms.js:142',e)}
  }
  return dedupYt(top);
}
async function ytFind(t){
  const q=((t.artist||'')+' '+t.title).trim();
  let r=[];try{r=await ytmSearch(q,6)}catch(e){elog('platforms.js:148',e)}
  if(r.length){
    const w=z=>String(z||'').toLowerCase(),n=w(clean(t.title));
    const sc=x=>(w(x.title).includes(n)?0:1e6)+(t.dur&&x.dur?Math.abs(x.dur-t.dur):0);
    return r.slice().sort((a,b)=>sc(a)-sc(b))[0].yt;
  }
  /* запасной путь: обычный поиск по видео (тот же плеер) */
  const v=deep(await yt('search',{query:q+' audio'}),'videoRenderer')[0];
  if(!v)throw new Error('не нашёл этот трек на YouTube Music');
  return v.videoId;
}

/* ---------- Spotify: поиск, превью, данные для текстов (нужны Client ID и Client secret с developer.spotify.com) ---------- */
const spKeys=()=>ownOk()?[store.get('spid',''),store.get('spsec','')]:['',''];
const spHas=()=>{const k=spKeys();return !!(k[0]&&k[1])};
let spTok=null;
async function spToken(){
  if(spTok&&spTok.exp>Date.now()+30000)return spTok.v;
  const [id,sec]=spKeys();
  if(!id||!sec)throw new Error('нужны Client ID и Client secret (Настройки → Общее)');
  const d=jparse(await http('https://accounts.spotify.com/api/token',{method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded','Authorization':'Basic '+btoa(id+':'+sec)},
    body:'grant_type=client_credentials'}));
  if(!d.access_token)throw new Error(d.error_description||'Spotify не выдал токен, проверь ключи');
  spTok={v:d.access_token,exp:Date.now()+(d.expires_in||3600)*1000};
  return spTok.v;
}
async function spApi(path){
  for(let a=0;a<2;a++){
    const r=await http('https://api.spotify.com/v1'+path,{headers:{Authorization:'Bearer '+await spToken()}});
    if(r.status===401){spTok=null;continue}
    if(r.status===429)throw new Error('Spotify просит подождать (429)');
    if(r.status===403)throw new Error('Spotify отказал (403): у владельца приложения должен быть Premium');
    if(r.status<200||r.status>=300)throw new Error('ошибка '+r.status);
    return jparse(r);
  }
  throw new Error('Spotify не принял токен');
}
const spT=x=>{
  const im=x.album?.images||[],ar=(x.artists||[]).map(a=>a.name).filter(Boolean);
  const o={src:'spotify',sid:x.id,title:x.name,artist:ar.join(', '),arts:ar,cover:(im[1]||im[0]||{}).url||'',dur:(x.duration_ms||0)/1000};
  if(x.album?.name)o.album=x.album.name;
  if(x.preview_url)o.pv=x.preview_url;
  if(x.external_ids?.isrc)o.isrc=x.external_ids.isrc;
  return o;
};
/* Spotify отдаёт не больше 10 результатов за запрос, поэтому листаем по страницам */
async function spSearch(q,n=20){
  const out=[];
  for(let off=0;off<n;off+=10){
    const it=(await spApi(`/search?type=track&limit=10&offset=${off}&q=${encodeURIComponent(q)}`)).tracks?.items||[];
    out.push(...it.filter(x=>x&&x.id).map(spT));
    if(it.length<10)break;
  }
  return out;
}
/* 30-секундное превью: сначала из поиска, иначе со страницы-вставки трека */
async function spPreview(t){
  if(t.pv)return t.pv;
  let sid=t.sid;
  if(!sid){
    const m=(await spSearch(clean(t.artist)+' '+clean(t.title),10))[0];
    if(!m)throw new Error('в Spotify такого трека нет');
    if(m.pv)return m.pv;
    sid=m.sid;
  }
  const r=await http('https://open.spotify.com/embed/track/'+sid);
  let u='';
  const h=r.text.match(/id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if(h){try{u=deep(JSON.parse(h[1]),'audioPreview').map(x=>x&&x.url).find(Boolean)||''}catch(e){elog('platforms.js:217',e)}}
  if(!u){const m=r.text.match(/https:\/\/p\.scdn\.co\/mp3-preview\/[A-Za-z0-9]+[^"'\\\s]*/);u=m?m[0]:''}
  if(!u)throw new Error('у Spotify нет превью для этого трека');
  t.pv=u;
  return u;
}
async function playPreview(t){
  const u=await spPreview(t);
  mode='audio';if(scw)scw.pause();ytStop();clearTimeout(scWd);
  if(hasFx())fx();
  audio.src=await srcFor({...t,url:u});setRate(rate);await audio.play();
}
/* данные Spotify для точного поиска текста: название, исполнитель, альбом, длительность */
const spMc=new Map();
async function spMeta(t){
  if(t.src==='spotify'&&t.album)return {title:t.title,artist:(t.arts&&t.arts[0])||t.artist,album:t.album,dur:t.dur};
  if(!spHas())return null;
  const k=key(t);
  if(spMc.has(k))return spMc.get(k);
  const norm=z=>String(z||'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
  const want=norm(clean(t.title));
  let res=null;
  for(const x of await spSearch((clean(t.artist)+' '+clean(t.title)).trim(),10)){
    const n=norm(x.title);
    if(!n||!(n===want||n.includes(want)||want.includes(n)))continue;
    if(t.dur&&x.dur&&Math.abs(x.dur-t.dur)>8)continue;
    res={title:x.title,artist:(x.arts&&x.arts[0])||x.artist,album:x.album||'',dur:x.dur};
    break;
  }
  spMc.set(k,res);
  return res;
}
const IMP={
  async spotify(u){
    const m=u.match(/spotify\.com\/(?:intl-[a-z]+\/)?(playlist|album|track)\/(\w+)/);
    if(!m)throw new Error('нужна ссылка на плейлист, альбом или трек');
    const h=(await http(`https://open.spotify.com/embed/${m[1]}/${m[2]}`)).text.match(/id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if(!h)throw new Error('Spotify не отдал страницу');
    const e=JSON.parse(h[1]).props.pageProps.state.data.entity,c=(e.coverArt?.sources||[]).slice(-1)[0]?.url||'';
    const tl=e.trackList||[{title:e.name||e.title,subtitle:(e.artists||[]).map(a=>a.name).join(', '),duration:e.duration}];
    return {title:e.title||e.name,cover:c,tracks:tl.map(t=>({src:'spotify',title:t.title,artist:(t.subtitle||'').replace(/\u00a0/g,' '),cover:c,dur:(t.duration||0)/1000}))};
  },
  async ytm(u){
    const x=new URL(u),list=x.searchParams.get('list'),v=x.searchParams.get('v')||(x.hostname==='youtu.be'?x.pathname.slice(1):'');
    if(list){
      const d=await yt('browse',{browseId:'VL'+list}),items=deep(d,'playlistVideoRenderer');
      if(!items.length)throw new Error('плейлист пуст или закрыт');
      return {title:txt(deep(d,'playlistHeaderRenderer')[0]?.title)||'Плейлист YouTube Music',cover:thumb(items[0]),tracks:items.map(ytI2)};
    }
    if(!v)throw new Error('нужна ссылка на видео или плейлист');
    const o=jparse(await http('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent(u)));
    return {title:o.title,tracks:[{src:'ytm',yt:v,title:o.title,artist:(o.author_name||'').replace(/ - Topic$/,''),cover:o.thumbnail_url}]};
  },
  async yandex(u){
    const H={headers:{'X-Yandex-Music-Client':'YandexMusicAndroid/24023231'}},api=async p=>jparse(await http('https://api.music.yandex.net'+p,H)).result;
    const T=t=>{const c=t.coverUri||t.albums?.[0]?.coverUri;return {src:'yandex',title:t.title,artist:(t.artists||[]).map(a=>a.name).join(', '),cover:c?'https://'+c.replace('%%','400x400'):'',dur:(t.durationMs||0)/1000}};
    let m;
    if(m=u.match(/users\/([^/?#]+)\/playlists\/(\d+)/)){const r=await api(`/users/${m[1]}/playlists/${m[2]}`);return {title:r.title,tracks:(r.tracks||[]).map(x=>T(x.track||x)).filter(t=>t.title)}}
    if(m=u.match(/track\/(\d+)/)){const r=await api('/tracks/'+m[1]);return {title:r[0].title,tracks:[T(r[0])]}}
    if(m=u.match(/album\/(\d+)/)){const r=await api(`/albums/${m[1]}/with-tracks`);return {title:r.title,tracks:(r.volumes||[]).flat().map(T)}}
    throw new Error('поддерживаются ссылки music.yandex.ru/users/…/playlists/…, /album/… и /track/…');
  },
  async page(u,p){
    const r=await http(u),tl=[];let name='';
    for(const m of r.text.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){
      try{for(const x of [].concat(JSON.parse(m[1]))){if(Array.isArray(x.track)){name=name||x.name;
        x.track.forEach(t=>t&&t.name&&tl.push({src:p,title:t.name,artist:[].concat(t.byArtist||x.byArtist||[]).map(a=>a.name).filter(Boolean).join(', '),dur:iso(t.duration)}))}}}catch(e){elog('platforms.js:283',e)}
    }
    if(!tl.length)throw new Error(SRC[p].n+' не отдаёт список треков без входа в аккаунт');
    return {title:name||SRC[p].n,tracks:tl};
  }
};
['apple','mts','zvuk','vk'].forEach(p=>IMP[p]=u=>IMP.page(u,p));
IMP.soundcloud=async u=>{
  let tr=[];try{tr=await scSounds(u)}catch(e){elog('platforms.js:291',e)}
  if(!tr.length){const m=await getJSON('https://soundcloud.com/oembed?format=json&url='+encodeURIComponent(u)).catch(()=>({}));tr=[{src:'soundcloud',link:u,title:m.title||u,artist:m.author_name||'SoundCloud',cover:m.thumbnail_url}]}
  return {title:'SoundCloud',tracks:tr};
};
function detect(u){
  let h;try{h=new URL(u).hostname}catch{return''}
  return [[/spotify\.com$/,'spotify'],[/(youtube\.com|youtu\.be)$/,'ytm'],[/soundcloud\.com$/,'soundcloud'],[/yandex\.(ru|com|by|kz|uz)$/,'yandex'],[/(vk\.com|vk\.ru)$/,'vk'],[/apple\.com$/,'apple'],[/deezer\.com$/,'deezer'],[/mts\.ru$/,'mts'],[/zvuk\.com$/,'zvuk']].find(r=>r[0].test(h))?.[1]||'';
}
async function importLink(u){
  // Любая прямая ссылка на аудиофайл (mp3, ogg, m4a, flac, wav) с любого бесплатного сайта
  const dm=u.match(/^https?:\/\/[^?#]+\.(mp3|ogg|oga|m4a|flac|wav|aac|opus)(?:[?#].*)?$/i);
  if(dm){
    const nm=decodeURIComponent(u.split(/[?#]/)[0].split('/').pop()).replace(/\.[^.]+$/,'');
    const t={src:'direct',title:nm,artist:'',url:u,cover:'',dur:0};
    if(!L.fav.some(x=>key(x)===key(t))){L.fav=[t,...L.fav];store.set('fav',L.fav.map(strip))}
    return {name:nm,n:1,all:1};
  }
  const p=detect(u);if(!p)throw new Error('не узнаю платформу по этой ссылке');
  if(CFG['p_'+p]===false)throw new Error(SRC[p].n+' отключён в настройках');
  const r=await IMP[p](u),tr=r.tracks.filter(t=>t.title);
  if(!tr.length)throw new Error('в ссылке не нашлось треков');
  const seen=new Set(L.fav.map(key)),add=tr.filter(t=>!seen.has(key(t))&&seen.add(key(t))).slice(0,Math.max(0,LIM().fav-L.fav.length));
  L.fav=[...add,...L.fav];store.set('fav',L.fav.map(strip));
  if(tr.length>1&&L.pl.filter(x=>x.src!==p||x.title!==r.title).length>=LIM().pl)limMsg(LIM().pl+' плейлистов');
  else if(tr.length>1){
    L.pl=[{id:Date.now(),src:p,url:u,title:r.title||SRC[p].n,cover:r.cover||tr[0].cover||'',tracks:tr.slice(0,LIM().trk)},...L.pl.filter(x=>x.src!==p||x.title!==r.title)];
    store.set('pl',L.pl);
  }
  return {name:r.title,n:add.length,all:tr.length};
}
/* обновление: новые треки подтягиваются по сохранённой ссылке, ничего из плейлиста не удаляется */
let plBusy=false;
async function refreshPl(pl){
  if(CFG['p_'+pl.src]===false)throw new Error(SRC[pl.src].n+' отключён в настройках');
  const r=await IMP[pl.src](pl.url),fresh=r.tracks.filter(t=>t.title);
  if(!fresh.length)throw new Error('платформа не вернула треков');
  const old=new Map(pl.tracks.map(t=>[key(t),t])),fk=new Set(fresh.map(key)),sn=new Set();
  const added=fresh.filter(t=>{const k=key(t);if(old.has(k)||sn.has(k))return false;sn.add(k);return true});
  pl.tracks=fresh.map(t=>old.get(key(t))||t).concat(pl.tracks.filter(t=>!fk.has(key(t))));
  if(r.cover)pl.cover=r.cover;
  const have=new Set(L.fav.map(key)),fa=added.filter(t=>!have.has(key(t))&&have.add(key(t)));
  L.fav=[...fa,...L.fav];
  store.set('pl',L.pl);store.set('fav',L.fav.map(strip));
  return added.length;
}
async function refreshPlaylists(list){
  if(plBusy)return toast('Обновление уже идёт…');
  const todo=list.filter(p=>p.url),skip=list.length-todo.length;
  if(!todo.length)return toast('У этих плейлистов не сохранена ссылка. Импортируй их заново, и дальше они будут обновляться одной кнопкой');
  plBusy=true;toast('Обновляю плейлисты…');
  let n=0,tot=0;const bad=[];
  for(const p of todo){try{tot+=await refreshPl(p);n++}catch(e){bad.push(p.title+': '+e.message)}}
  plBusy=false;
  toast(`Обновлено: ${n}, новых треков: ${tot}`+(bad.length?` · не удалось: ${bad.join('; ')}`:'')+(skip?` · без ссылки: ${skip}`:''));
  if(V==='rel'&&relPlId){const x=L.pl.find(x=>x.id===relPlId);if(x)L.relTracks=x.tracks}
  if(V==='fav'||V==='rel')draw();
}
async function doImport(u){
  toast('Импортирую…');
  try{const r=await importLink(u);toast(`«${r.name}»: в избранное добавлено ${r.n} из ${r.all}`)}
  catch(e){toast('Импорт не удался: '+e.message)}
  if(V==='fav')draw();
}
async function pingAll(){
  await Promise.all(PLAT.map(async k=>{PS[k]=await http(PING[k],{timeout:8000}).then(r=>r.status<500?'ok':'bad').catch(()=>'bad')}));
  const b=$('#plat');if(b&&V==='settings')b.innerHTML=PLATROWS();
}

let playing=false;
function rpcSend(){
  const n=window.native;if(!n||!n.rpc)return;
  if(!CFG.rpc||!CFG.rpcid){n.rpc('',null);return}
  if(!cur)return;
  const f=x=>String(x||'').slice(0,128).padEnd(2,' ');
  /* type 2 = «Слушает» (а не «Играет в»), обложка трека показывается как большая картинка, а при известной длительности ещё и полоса прогресса */
  const cover=/^https:\/\//.test(cur.cover||'')&&cur.cover.length<=250?cur.cover:'';
  const start=Date.now()-secs($('#cur').textContent)*1000,dur=+cur.dur||0;
  n.rpc(CFG.rpcid,{type:2,details:f(cur.title),state:f(cur.artist||'—'),
    ...(cover?{assets:{large_image:cover,large_text:f(cur.title)}}:{}),
    ...(playing?{timestamps:{start,...(dur>0?{end:start+dur*1000}:{})}}:{})});
}
