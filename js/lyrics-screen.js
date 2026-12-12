/* Экран текста: меню плеера слева (волна, время, кнопки) */
/* ---------- меню плеера на экране текста: волна, время, кнопки ---------- */
const fwBars={k:'',a:[]};
function fwShape(n){
  const k=cur?key(cur):'';
  if(fwBars.k!==k||fwBars.a.length!==n){
    let h=0;for(const c of k)h=(h*31+c.charCodeAt(0))>>>0;
    const r=()=>{h=(h+0x6D2B79F5)>>>0;let x=h;x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);return((x^x>>>14)>>>0)/4294967296};
    fwBars.k=k;fwBars.a=Array.from({length:n},(_,i)=>.28+.72*Math.pow(r(),1.4)*(.6+.4*Math.sin(i/n*Math.PI*3+r())));
  }
  return fwBars.a;
}
let fwLast=-1;
function fwSync(rel,sec){
  if(!FO)return;
  const c=$('#fwc');if(!c)return;
  const w=c.clientWidth,h=c.clientHeight;if(!w)return;
  const dpr=window.devicePixelRatio||1;
  if(c.width!==Math.round(w*dpr)){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);fwLast=-1}
  const bw=4,gap=3,n=Math.max(10,Math.floor((w+gap)/(bw+gap)));
  const sig=Math.round(rel*n*4)+'|'+n+'|'+fwBars.k+(cur?key(cur):'');
  $('#fcu').textContent=fmt(sec);$('#fdu').textContent=$('#dur').textContent;
  $('#fpi').innerHTML=playing?'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>':'<path d="M8 5v14l11-7z"/>';
  $('#frpt').classList.toggle('on',$('#rpt').classList.contains('tg-on'));
  $('#fshf').classList.toggle('on',$('#shf').classList.contains('tg-on'));
  if(sig===fwLast)return;fwLast=sig;
  const g=c.getContext('2d'),a=fwShape(n),at=Math.floor(rel*n);
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
  const off=(w-(n*(bw+gap)-gap))/2;
  for(let i=0;i<n;i++){
    const near=Math.max(0,1-Math.abs(i-at)/3),bh=Math.max(4,a[i]*h*(i<=at?1:.85)*(1+near*.0));
    g.fillStyle=i<=at?'#fff':'rgba(255,255,255,.26)';
    g.beginPath();g.roundRect(off+i*(bw+gap),(h-bh)/2,bw,bh,2);g.fill();
  }
}
{
  const c=$('#fwc');let dn=false;
  const go=e=>{const b=c.getBoundingClientRect(),r=Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),s=$('#seek');s.value=Math.round(r*1000);s.dispatchEvent(new Event('input'));fwLast=-1;fwSync(r,(cur&&+cur.dur||curDur()||0)*r)};
  c.addEventListener('pointerdown',e=>{dn=true;c.setPointerCapture(e.pointerId);go(e)});
  c.addEventListener('pointermove',e=>{if(dn)go(e)});
  c.addEventListener('pointerup',()=>dn=false);c.addEventListener('pointercancel',()=>dn=false);
  $('#fpp').onclick=()=>$('#pp').click();
  $('#fprev').onclick=()=>$('#prev').click();$('#fnext').onclick=()=>$('#next').click();
  $('#frpt').onclick=()=>{$('#rpt').click();fwLast=-1;fwSync(+$('#seek').value/1000,0)};
  $('#fshf').onclick=()=>{$('#shf').click();fwLast=-1;fwSync(+$('#seek').value/1000,0)};
  $('#ffv').onclick=()=>$('#fav').click();
  $('#flw').onclick=()=>lyWrong();$('#flo').onclick=()=>lyOwn();
  window.addEventListener('resize',()=>{fwLast=-1});
}
