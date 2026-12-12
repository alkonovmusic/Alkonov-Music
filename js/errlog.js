/* Журнал ошибок: ловит необработанные ошибки и то, что раньше глоталось пустыми catch. Настройки → Обновления → «Журнал ошибок» копирует его. */
(function(){
  const KEY='errlog',MAX=150;let L=[];
  try{L=JSON.parse(localStorage.getItem(KEY)||'[]')}catch(e){L=[]}
  const idx=new Map();L.forEach(x=>idx.set(x.k,x));
  let tm=0;
  const save=()=>{clearTimeout(tm);tm=setTimeout(()=>{try{localStorage.setItem(KEY,JSON.stringify(L))}catch(e){}},1500)};
  /* tag: где случилось («lyrics.js:120»), e: ошибка. Одинаковые ошибки считаются, а не дублируются */
  window.elog=function(tag,e){
    try{
      const m=String(e&&e.message||e||'').slice(0,200),k=tag+'|'+m;let x=idx.get(k);
      if(x){x.n++;x.t=Date.now()}
      else{
        x={k,tag,m,n:1,t:Date.now(),st:String(e&&e.stack||'').split('\n').slice(1,3).map(s=>s.trim()).join(' | ').slice(0,300)};
        L.push(x);idx.set(k,x);
        if(L.length>MAX){const o=L.shift();idx.delete(o.k)}
      }
      save();
    }catch(_){}
  };
  window.addEventListener('error',ev=>elog('window',ev.error||((ev.message||'error')+' @'+String(ev.filename||'').split('/').pop()+':'+ev.lineno)));
  window.addEventListener('unhandledrejection',ev=>elog('promise',ev.reason));
  window.elogText=function(){
    let v='?';try{v=WEB_V}catch(e){}
    const h=['Alkonov music '+v,navigator.userAgent,new Date().toISOString(),'online: '+navigator.onLine,'записей: '+L.length,''];
    return h.concat(L.slice().sort((a,b)=>b.t-a.t).map(x=>`${new Date(x.t).toISOString().slice(0,19)}  ${x.tag}  x${x.n}  ${x.m}${x.st?'\n    '+x.st:''}`)).join('\n');
  };
  window.elogClear=function(){L=[];idx.clear();try{localStorage.removeItem(KEY)}catch(e){}};
})();
