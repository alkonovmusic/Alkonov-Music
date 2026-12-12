// Проверка правил Firebase симулятором: npm i && npm run test:rules (пакет targaryen нужен только для этой проверки)
let t;try{t=require('targaryen')}catch(e){console.log('нужен пакет targaryen: npm i');process.exit(0)}
const rules=JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'..','database.rules.json'),'utf8'));
const S={uid:'S'},B={uid:'B'},X={uid:'X'},OW={uid:'OW',token:{email:'alkonovdesign@gmail.com',email_verified:true}};
const init={soc:{
  users:{S:{n:'s',seen:1,un:'seller1'},B:{n:'b',seen:1,un:'buyer1'},X:{n:'x',seen:1}},
  names:{seller1:'S',buyer1:'B',spare:'S',spare2:'B'},
  nm:{S:{seller1:true,spare:true},B:{buyer1:true,spare2:true}},
  coins:{S:10,B:500,X:5},
  inv:{S:{b01:true,b02:true},B:{b03:true}},
  shop:{items:{b01:{n:'a',img:'data:image/png;base64,AAAA',p:50,c:'t'},b04:{n:'d',img:'data:image/png;base64,AAAA',p:40,c:'t'},b02:{n:'c',img:'data:image/png;base64,AAAA',p:30,c:'t'},b03:{n:'e',img:'data:image/png;base64,AAAA',p:30,c:'t'}}}
}};
let db=t.database(rules,init,Date.now());
let fails=0;
const chk=(name,res,want)=>{const ok=res.allowed===want;if(!ok)fails++;console.log((ok?'ok   ':'FAIL ')+name+(ok?'':'\n'+(res.info||'').toString().slice(0,1200)));return res};
const upd=(auth,patch,base)=> (base||db).as(auth).update('/soc',patch);
const now=Date.now();
// ---- листинг
const lotI={s:'S',k:'i',i:'b01',p:100,t:now};
let r=chk('продавец выставляет свой предмет',upd(S,{'auc/S_i_b01':lotI}),true);
chk('чужой предмет выставить нельзя',upd(S,{'auc/S_i_b03':{...lotI,i:'b03'}}),false);
chk('предмет, которого нет, выставить нельзя',upd(S,{'auc/S_i_zzz':{...lotI,i:'zzz'}}),false);
chk('от чужого имени нельзя',upd(X,{'auc/S_i_b01':lotI}),false);
chk('цена 0 нельзя',upd(S,{'auc/S_i_b01':{...lotI,p:0}}),false);
chk('дробная цена нельзя',upd(S,{'auc/S_i_b01':{...lotI,p:1.5}}),false);
chk('неверный id лота нельзя',upd(S,{'auc/whatever':lotI}),false);
chk('лишнее поле нельзя',upd(S,{'auc/S_i_b01':{...lotI,x:1}}),false);
// надетое
let dbEq=t.database(rules,{...init,soc:{...init.soc,users:{...init.soc.users,S:{...init.soc.users.S,bd:'b01'}}}},now);
chk('надетый предмет выставить нельзя',upd(S,{'auc/S_i_b01':lotI},dbEq),false);
chk('снять и выставить одним запросом можно',upd(S,{'auc/S_i_b01':lotI,'users/S/bd':''},dbEq),true);
// ---- с лотом
const dbL=r.newDatabase;
chk('надеть выставленный нельзя',upd(S,{'users/S/bd':'b01'},dbL),false);
chk('надеть другой можно',upd(S,{'users/S/bd':'b02'},dbL),true);
chk('снять лот может продавец',dbL.as(S).write('/soc/auc/S_i_b01',null),true);
chk('чужой снять лот не может',dbL.as(X).write('/soc/auc/S_i_b01',null),false);
chk('менять цену нельзя',dbL.as(S).write('/soc/auc/S_i_b01/p',1),false);
chk('читать лоты может любой вошедший',dbL.as(X).read('/soc/auc'),true);
// ---- покупка
const buy={'coins/B':400,'auc/S_i_b01':null,'inv/B/b01':true,'inv/S/b01':null,'pend/S/S_i_b01':100,'buy/B':'S_i_b01'};
let rb=chk('покупка предмета проходит',upd(B,buy,dbL),true);
chk('без списания монет нельзя',upd(B,{...buy,'coins/B':500},dbL),false);
chk('списать меньше цены нельзя',upd(B,{...buy,'coins/B':450},dbL),false);
chk('продавец не может остаться с предметом',upd(B,{...buy,'inv/S/b01':undefined},dbL)&&upd(B,Object.fromEntries(Object.entries(buy).filter(([k])=>k!=='inv/S/b01')),dbL),false);
chk('нельзя не выдать выручку продавцу',upd(B,Object.fromEntries(Object.entries(buy).filter(([k])=>k!=='pend/S/S_i_b01')),dbL),false);
chk('нельзя занизить выручку',upd(B,{...buy,'pend/S/S_i_b01':1},dbL),false);
chk('нельзя купить без своего инвентаря',upd(B,Object.fromEntries(Object.entries(buy).filter(([k])=>k!=='inv/B/b01')),dbL),false);
chk('продавец не покупает у себя',upd(S,{'coins/S':0,'auc/S_i_b01':null,'inv/S/b01':true,'pend/S/S_i_b01':100,'buy/S':'S_i_b01'},dbL),false);
chk('нельзя забрать лот без оплаты',upd(B,{'auc/S_i_b01':null,'inv/B/b01':true,'inv/S/b01':null,'buy/B':'S_i_b01'},dbL),false);
chk('нельзя прописать предмет себе, не удаляя лот',upd(B,{'inv/B/b01':true,'buy/B':'S_i_b01','coins/B':400},dbL),false);
chk('нельзя обнулить чужой инвентарь без лота',upd(B,{'inv/S/b02':null}),false);
chk('нельзя обнулить чужой инвентарь с чужим лотом',upd(B,{'inv/S/b02':null,'auc/S_i_b01':null},dbL),false);
// ---- выручка
const dbS=rb.newDatabase;
chk('продавец видит свою выручку',dbS.as(S).read('/soc/pend/S'),true);
chk('чужую выручку читать нельзя',dbS.as(B).read('/soc/pend/S'),false);
const claim={'coins/S':110,'pend/S/S_i_b01':null,'claim/S':'S_i_b01'};
let rc=chk('продавец забирает выручку',upd(S,claim,dbS),true);
chk('нельзя забрать больше',upd(S,{...claim,'coins/S':1000},dbS),false);
chk('нельзя забрать без удаления записи',upd(S,{'coins/S':110,'claim/S':'S_i_b01'},dbS),false);
chk('покупатель не может забрать выручку продавца',upd(B,{'coins/B':500,'pend/S/S_i_b01':null,'claim/B':'S_i_b01'},dbS),false);
chk('просто накрутить монеты нельзя',upd(S,{'coins/S':9999},dbS),false);
chk('после получения повтор невозможен',upd(S,{'coins/S':210,'claim/S':'S_i_b01','pend/S/S_i_b01':null},rc.newDatabase),false);
chk('покупатель не может приписать выручку себе',upd(B,{'pend/B/S_i_b01':100}),false);
// ---- магазин как раньше
chk('обычная покупка в магазине',upd(B,{'coins/B':460,'inv/B/b04':true}),true);
chk('обычная покупка с занижением',upd(B,{'coins/B':499,'inv/B/b04':true}),false);
chk('владелец выдаёт монеты',upd(OW,{'coins/B':999}),true);
chk('владелец выдаёт предмет',upd(OW,{'inv/B/b04':true}),true);
// ---- имена
const lotN={s:'S',k:'n',i:'spare',p:400,t:now};
let rn=chk('выставить запасное имя',upd(S,{'auc/S_n_spare':lotN}),true);
chk('активное имя выставить нельзя',upd(S,{'auc/S_n_seller1':{...lotN,i:'seller1'}}),false);
chk('чужое имя выставить нельзя',upd(S,{'auc/S_n_spare2':{...lotN,i:'spare2'}}),false);
chk('сделать выставленное имя активным нельзя',upd(S,{'users/S/un':'spare'},rn.newDatabase),false);
const buyN={'coins/B':100,'auc/S_n_spare':null,'names/spare':'B','nm/B/spare':true,'nm/S/spare':null,'pend/S/S_n_spare':400,'buy/B':'S_n_spare'};
let rnb=chk('покупка имени',upd(B,buyN,rn.newDatabase),true);
chk('имя без оплаты нельзя',upd(B,{...buyN,'coins/B':500},rn.newDatabase),false);
chk('имя не перейдёт без записи в реестре',upd(B,Object.fromEntries(Object.entries(buyN).filter(([k])=>k!=='names/spare')),rn.newDatabase),false);
chk('имя без удаления лота нельзя забрать',upd(B,{'names/spare':'B'},rn.newDatabase),false);
chk('имя без лота нельзя забрать',upd(B,{'names/spare':'B'}),false);
chk('новый владелец ставит купленное имя',upd(B,{'users/B/un':'spare'},rnb.newDatabase),true);
chk('нельзя поставить имя, которым не владеешь',upd(B,{'users/B/un':'seller1'}),false);
chk('новое имя по-прежнему можно занять, если свободно',upd(X,{'names/freshname':'X'}),true);
chk('занятое имя не перехватить',upd(X,{'names/seller1':'X'}),false);
console.log(fails?('ПРОВАЛОВ: '+fails):'все проверки прошли');process.exit(fails?1:0);
