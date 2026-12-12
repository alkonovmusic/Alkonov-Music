/* Меню настроения и приветствие */
/* ===== меню настроения и приветствие по времени суток ===== */
const SUN='<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M6 6l1 1M17 17l1 1M18 6l-1 1M7 17l-1 1"/>';
const MM=[
 ['normal','Обычное','вашего вкуса',['популярное','new music','хиты'],'<path d="m9 9 2 4 4 2-4 2-2 4-2-4-4-2 4-2zM17 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>'],
 ['calm','Чилл','выдохнуть',['chill','lofi','спокойная музыка'],'<path d="M4 9h13v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 10h1a3 3 0 0 1 0 6h-2M8 3v3M12 3v3"/>'],
 ['fun','Весёлое','улыбнуться',['весёлые песни','happy hits','dance pop'],SUN],
 ['sleep','Сон','уснуть',['sleep music','ambient sleep','колыбельная lofi'],'<path d="M20 14a8 8 0 1 1-9-10 6 6 0 0 0 9 10zM15 4h5l-5 5h5"/>'],
 ['hype','Хайп','разнести',['hype rap','рейдж','trap bangers'],'<path d="M12 3c1 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 2 2 2s0-4 1-7z"/>'],
 ['night','Ночное','гулять ночью',['night drive','ночной вайб','late night'],'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'],
 ['sad','Грустное','погрустить',['грустные песни','sad songs','сумні пісні'],'<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 10 1 3.5 3.5 0 0 1 0 7zM9 18v2M14 18v2"/>'],
 ['hard','Жёсткое','выпустить пар',['hard phonk','metal','жёсткий рэп'],'<path d="M13 3 5 14h6l-1 7 9-12h-6z"/>'],
 ['focus','Концентрация','сфокусироваться',['focus instrumental','deep work','ambient study'],'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m12 12 8-8"/>'],
 ['summer','Летнее','вспомнить лето',['summer hits','летние песни','tropical'],SUN],
 ['niche','Нишевое','найти редкое',['underground','андеграунд','unknown artist'],'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'],
 ['ice','Айсберг','нырнуть глубже',['deep underground','obscure','experimental'],'<path d="M12 3v18M4 7l16 10M4 17 20 7M9 4l3 3 3-3M9 20l3-3 3 3"/>']];
MOODS.splice(0,MOODS.length,...MM.map(m=>({id:m[0],t:m[2],q:m[3]})));
const FLAG=c=>`<svg viewBox="0 0 20 14">${c==='ru'?'<path fill="#fff" d="M0 0h20v14H0z"/><path fill="#0039a6" d="M0 4.7h20v4.6H0z"/><path fill="#d52b1e" d="M0 9.3h20V14H0z"/>':c==='ua'?'<path fill="#0057b7" d="M0 0h20v7H0z"/><path fill="#ffd700" d="M0 7h20v7H0z"/>':'<path fill="#fff" d="M0 0h20v14H0z"/><path stroke="#b22234" stroke-width="2" d="M0 1h20M0 5h20M0 9h20M0 13h20" style="stroke:#b22234"/><path fill="#3c3b6e" d="M0 0h9v7H0z"/>'}</svg>`;
function greet(){
  const h=new Date().getHours();
  return h>=5&&h<12?['Утро начинается с','вашего','вкуса']:h>=12&&h<18?['День звучит в ритме','вашего','вкуса']:h>=18&&h<23?['Вечер в оттенках','вашего','вкуса']:['Ночь в тишине','вашего','вкуса'];
}
{const f=homeHTML;homeHTML=()=>{const [a,b,c]=greet();return f().replace(/<h1>[\s\S]*?<\/h1>/,`<h1>${a}<br>${b} <span>${c}</span></h1>`)}}
setInterval(()=>{if(V==='home'&&!document.hidden&&$('.hero h1')&&!$('.hero h1').textContent.startsWith(greet()[0]))draw()},60000);
{const b=tasteBuild;tasteBuild=async()=>{
  const l=await b(),lg=tasteCfg().lang;
  const f=l.filter(t=>okLang(t)&&(lg!=='en'||!/[Ѐ-ӿ]/.test(t.title))&&(lg!=='ruua'||/[Ѐ-ӿ]/.test(t.title+t.artist)));
  return f}}
function moodClose(){$('#mood')?.remove()}
tastePanel=()=>{
  if($('#mood'))return moodClose();
  const c=tasteCfg(),lg=['ru','uk','ruua'].includes(c.lang)?'ruua':c.lang==='en'?'en':'any';
  const m=document.createElement('div');m.id='mood';m.setAttribute('role','dialog');m.setAttribute('aria-label','Мой вкус');
  m.innerHTML=`<h5>Какое настроение?</h5><div>${MM.map(x=>`<button data-md="${x[0]}" class="${c.mood===x[0]?'on':''}"><svg viewBox="0 0 24 24">${x[4]}</svg>${x[1]}</button>`).join('')}</div><h5>Язык</h5><div class="lg"><button data-lg="any" class="${lg==='any'?'on':''}">Любые</button><button data-lg="ruua" class="${lg==='ruua'?'on':''}" aria-label="Русский и украинский">${FLAG('ru')}${FLAG('ua')}</button><button data-lg="en" class="${lg==='en'?'on':''}" aria-label="Английский">${FLAG('us')}</button></div>`;
  document.body.append(m);
  const r=$('#htune').getBoundingClientRect();
  m.style.left=Math.max(12,Math.min(r.left,innerWidth-m.offsetWidth-12))+'px';
  m.style.top=Math.max(64,Math.min(r.bottom+10,innerHeight-m.offsetHeight-12))+'px';
  m.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.md&&b.dataset.md!=='normal'&&!premGate('Настроения'))return;
    const s=store.get('taste',{});if(b.dataset.md)s.mood=b.dataset.md;else s.lang=b.dataset.lg;store.set('taste',s);
    b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b))};
};
document.addEventListener('mousedown',e=>{if($('#mood')&&!e.target.closest('#mood,#htune'))moodClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')moodClose()});
document.querySelectorAll('.nv,#gear').forEach(b=>b.addEventListener('click',moodClose));
draw();
