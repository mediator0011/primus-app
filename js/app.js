'use strict';
/* PRIMUS v2 · рабочее приложение клуба собственников (PWA, данные на устройстве).
   Все данные проходят через Store (js/store.js). Обработчики событий навешиваются
   делегированием по атрибутам data-act, поэтому в разметке нет inline-скриптов (строгая CSP). */
const APP_VERSION='2.1.0';

/* ---------- утилиты ---------- */
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>Number(n||0).toLocaleString('ru-RU');
const rub=n=>Math.round(Number(n)||0).toLocaleString('ru-RU')+'\u00a0₽';
const digits=s=>String(s||'').replace(/\D/g,'');
const toNum=s=>{const v=parseFloat(String(s||'').replace(/\s/g,'').replace(',','.'));return isFinite(v)?v:0};
const pad=n=>String(n).padStart(2,'0');
const MON=['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
const isoOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today=()=>isoOf(new Date());
const addDays=(iso,n)=>{const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return isoOf(d)};
const parseISO=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');return m?new Date(+m[1],+m[2]-1,+m[3]):null};
const dShort=s=>{const d=parseISO(s);return d?`${d.getDate()} ${MON[d.getMonth()]}`:'—'};
const dFull=s=>{const d=parseISO(s);return d?d.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',weekday:'short'}):'—'};
const daysUntil=s=>{const d=parseISO(s);if(!d)return null;const t=parseISO(today());return Math.round((d-t)/864e5)};
const hhmm=ts=>{const d=new Date(ts);return pad(d.getHours())+':'+pad(d.getMinutes())};
function when(ts){const d=new Date(ts),t=new Date();if(d.toDateString()===t.toDateString())return hhmm(ts);const y=new Date(Date.now()-864e5);if(d.toDateString()===y.toDateString())return 'вчера';return d.getDate()+' '+MON[d.getMonth()]+(d.getFullYear()!==t.getFullYear()?' '+d.getFullYear():'')}
const plural=(n,a,b,c)=>{const m=Math.abs(n)%100,k=m%10;return m>10&&m<20?c:k>1&&k<5?b:k===1?a:c};
const daysWord=n=>n===0?'сегодня':n===1?'завтра':`через ${n} ${plural(n,'день','дня','дней')}`;
const list=s=>Array.isArray(s)?s:String(s||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean).slice(0,20);
const safeUrl=u=>{u=String(u||'').trim();return /^https?:\/\/[^\s]+$/i.test(u)?u:''};
const tgName=s=>{s=String(s||'').trim().replace(/^@/,'').replace(/^https?:\/\/t\.me\//i,'');return /^[A-Za-z0-9_]{4,32}$/.test(s)?s:''};
const phoneNorm=s=>{let d=digits(s);if(d.length===11&&d[0]==='8')d='7'+d.slice(1);if(d.length===10)d='7'+d;return d.length>=10?d:''};
const COLORS=['#C9A35B','#9BB7A4','#C98F6F','#A9A0C9','#8FB3C9','#D4BE8A','#B7A08F'];
const colOf=id=>{let h=0;for(const ch of String(id))h=(h*31+ch.charCodeAt(0))|0;return COLORS[Math.abs(h)%COLORS.length]};
const ini=n=>String(n||'?').trim().split(/\s+/).map(x=>x[0]||'').join('').slice(0,2).toUpperCase()||'?';

/* ---------- профиль и настройки ---------- */
const profile=()=>Store.getMeta('profile',{})||{};
const settings=()=>Object.assign({autolock:5,parkingPlaces:0,parkingPrefix:'A',clubName:'PRIMUS',managerName:'',managerPhone:''},Store.getMeta('settings',{})||{});
const myName=()=>profile().name||'Я';
function who(id){
  if(id==='me')return {id:'me',name:myName(),company:profile().company||'',me:true};
  if(id==='club')return {id:'club',name:settings().clubName||'Клуб',company:'Объявление клуба',club:true};
  const m=id&&Store.get('members',id);return m?Object.assign({},m,{company:m.company||''}):{id:'',name:'Удалённый участник',company:'',gone:true};
}
function av(id,cls='',big){const w=who(id);const bg=w.me?'var(--gold)':w.club?'var(--gold)':colOf(id||'x');
  return `<div class="av ${cls}" style="background:${bg}" aria-hidden="true">${esc(w.club?'P':ini(w.name))}</div>`}
const members=()=>Store.list('members').sort((a,b)=>a.name.localeCompare(b.name,'ru'));

/* ---------- тосты, диалоги ---------- */
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(e._t);e._t=setTimeout(()=>e.classList.remove('show'),2600)}
function ask(text,ok='Да',danger){return new Promise(res=>{
  const h=$('#dlgHost');const prev=document.activeElement;
  h.innerHTML=`<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlgT"><div><p id="dlgT">${esc(text)}</p><div class="row"><button class="btn ghost" id="dlgNo" type="button">Отмена</button><button class="btn ${danger?'danger':''}" id="dlgYes" type="button">${esc(ok)}</button></div></div></div>`;
  const done=v=>{h.innerHTML='';document.removeEventListener('keydown',kd,true);prev&&prev.focus&&prev.focus({preventScroll:true});res(v)};
  const kd=e=>{if(e.key==='Escape'){e.stopPropagation();done(false)}};document.addEventListener('keydown',kd,true);
  $('#dlgNo').onclick=()=>done(false);$('#dlgYes').onclick=()=>done(true);$('#dlgYes').focus();
});}
async function copyText(t,msg='Скопировано'){try{await navigator.clipboard.writeText(t);toast(msg)}catch(e){toast('Не удалось скопировать: выделите текст вручную')}}
function download(name,content,type){
  if(window.PRIMUS_NATIVE){try{window.AndroidBridge.saveFile(name,String(content),type||'application/octet-stream')}catch(e){toast('Не удалось сохранить файл')}return}
  const b=new Blob([content],{type});const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
/* ответ оболочки Android после выбора места сохранения */
window.__nativeSaved=function(ok,name){
  if(!ok){toast('Сохранение отменено');return}
  toast('Файл сохранён: '+name);
  if(/^primus-backup/.test(name)){Store.setMeta('lastBackup',Date.now());render()}
};
function openExternal(url){if(/^https?:/i.test(url))window.open(url,'_blank','noopener,noreferrer');else location.href=url}

/* ---------- шторка (второй уровень) с поддержкой кнопки «назад» ---------- */
let sheetOpen=false,pendingBack=false,queued=null,lastFocus=null,cur=null;
const inertTargets=()=>['header.top','#view','#tabs'].map(s=>$(s));
/* view: имя функции из VIEWS, args — аргументы; edit=true — форма, не перерисовывать при изменениях данных */
function show(view,arg,opts={}){
  const html=VIEWS[view](arg);if(html==null)return;
  cur={view,arg,edit:!!opts.edit};
  if(pendingBack){queued=html;return}
  const s=$('#sheet');const keep=opts.keepScroll&&s.querySelector('.body')?s.querySelector('.body').scrollTop:0;
  s.innerHTML=html;
  if(!sheetOpen){sheetOpen=true;lastFocus=document.activeElement;history.pushState({sheet:1},'');inertTargets().forEach(e=>e&&(e.inert=true));requestAnimationFrame(()=>s.classList.add('open'))}
  const h=s.querySelector('header h2');s.setAttribute('aria-label',h?h.textContent:'Раздел');
  const body=s.querySelector('.body');if(body)body.scrollTop=keep;
  if(!opts.keepScroll){const f=s.querySelector('[autofocus]')||s.querySelector('header .iconbtn');if(f)setTimeout(()=>f.focus({preventScroll:true}),40)}
}
function hideSheet(){sheetOpen=false;cur=null;$('#sheet').classList.remove('open');inertTargets().forEach(e=>e&&(e.inert=false));if(lastFocus&&lastFocus.isConnected)lastFocus.focus({preventScroll:true})}
function closeSheet(){if(!sheetOpen)return;hideSheet();if(history.state&&history.state.sheet){pendingBack=true;history.back()}}
addEventListener('popstate',()=>{if(pendingBack){pendingBack=false;if(queued){const q=queued;queued=null;const c=cur;const s=$('#sheet');s.innerHTML=q;sheetOpen=true;cur=c;history.pushState({sheet:1},'');inertTargets().forEach(e=>e&&(e.inert=true));s.classList.add('open')}return}if(sheetOpen)hideSheet()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&sheetOpen&&!$('#dlgHost').firstChild)closeSheet()});
(function(){let x0=null,y0=0;const s=$('#sheet');
 s.addEventListener('touchstart',e=>{const t=e.touches[0];x0=t.clientX<28?t.clientX:null;y0=t.clientY},{passive:true});
 s.addEventListener('touchend',e=>{if(x0==null)return;const t=e.changedTouches[0];if(t.clientX-x0>80&&Math.abs(t.clientY-y0)<60)goBack();x0=null},{passive:true});})();
const ICON_BACK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
/* заголовок шторки; to/toArg — куда ведёт «назад» (по умолчанию закрыть) */
function hdr(title,to,toArg,extra=''){backTo={to,toArg};return `<header><button class="iconbtn" type="button" data-act="back" aria-label="Назад">${ICON_BACK}</button><h2 class="grow ell">${esc(title)}</h2>${extra}</header>`}
let backTo={};
function goBack(){const b=backTo;if(b&&b.to&&VIEWS[b.to])show(b.to,b.toArg);else closeSheet()}

/* ---------- универсальные формы ---------- */
const STATUS_M=['Участник','Гость','Кандидат','Партнёр','Бывший участник'];
const EV_TYPES=['Завтрак','Форум','Мастермайнд','Ужин','Бизнес-миссия','Лекция','Онлайн-встреча','Другое'];
function whoOptions(withClub,withMe=true){return [...(withMe?[['me','Я ('+myName()+')']]:[]),...(withClub?[['club','От имени клуба']]:[]),...members().map(m=>[m.id,m.name])]}
const SCHEMAS={
 members:{title:'участника',fields:[
  {k:'name',l:'Имя и фамилия',req:1,max:80,ac:'name'},{k:'status',l:'Статус',t:'select',opts:STATUS_M},
  {k:'company',l:'Компания',max:100,ac:'organization'},{k:'role',l:'Должность',max:80},
  {k:'industry',l:'Отрасль',max:60,dl:()=>[...new Set(Store.list('members').map(m=>m.industry).filter(Boolean))]},{k:'city',l:'Город',max:60},
  {k:'phone',l:'Телефон',t:'tel',max:30},{k:'email',l:'Эл. почта',t:'email',max:100},{k:'telegram',l:'Telegram (ник без @)',max:40,ph:'username'},
  {k:'bday',l:'День рождения (ДД.ММ)',max:5,ph:'31.12',pattern:'bday'},{k:'revenue',l:'Выручка (как сказал сам участник)',max:40},
  {k:'offer',l:'Предлагает (через запятую)',t:'tags'},{k:'need',l:'Ищет (через запятую)',t:'tags'},{k:'hobby',l:'Увлечения (через запятую)',t:'tags'},
  {k:'bio',l:'О себе и о бизнесе',t:'textarea',max:1000},{k:'notes',l:'Мои заметки (видны только вам)',t:'textarea',max:2000}]},
 events:{title:'мероприятие',fields:[
  {k:'title',l:'Название',req:1,max:140},{k:'date',l:'Дата',t:'date',req:1},{k:'time',l:'Время',t:'time'},
  {k:'place',l:'Место или ссылка на онлайн',max:160},{k:'type',l:'Формат',t:'select',opts:EV_TYPES},
  {k:'capacity',l:'Мест (пусто — без ограничения)',t:'number'},{k:'groupId',l:'Форум-группа',t:'select',opts:()=>[['','—'],...Store.list('groups').map(g=>[g.id,g.name])]},
  {k:'description',l:'Описание и программа',t:'textarea',max:2000}]},
 posts:{title:'публикацию',fields:[
  {k:'author',l:'Автор',t:'select',opts:()=>whoOptions(true)},{k:'text',l:'Текст',t:'textarea',req:1,max:3000,af:1},
  {k:'tag',l:'Тема',t:'select',opts:['#запрос','#предложение','#сделки','#инвестиции','#опыт','#клуб','#новость']}]},
 groups:{title:'форум-группу',fields:[
  {k:'name',l:'Название',req:1,max:80},{k:'description',l:'Описание и правила',t:'textarea',max:1500},
  {k:'moderatorId',l:'Модератор',t:'select',opts:()=>[['','—'],...whoOptions(false)]},
  {k:'chatUrl',l:'Ссылка на чат группы (Telegram и т.п.)',t:'url',ph:'https://t.me/...'},{k:'memberIds',l:'Участники группы',t:'members'}]},
 barter:{title:'бартерное предложение',fields:[
  {k:'owner',l:'Чьё предложение',t:'select',opts:()=>whoOptions(false)},{k:'give',l:'Что отдаёт',t:'textarea',req:1,max:300,ph:'Товар или услуга, объём, срок'},
  {k:'want',l:'Что хочет взамен',t:'textarea',req:1,max:300},{k:'cat',l:'Категория',t:'select',opts:['Услуги','Сырьё','Производство','Недвижимость','Реклама и сбыт','Техника','Другое']},
  {k:'value',l:'Рыночная оценка, ₽',t:'number',req:1},{k:'city',l:'Город',max:60},{k:'status',l:'Статус',t:'select',opts:['Открыто','Переговоры','Закрыто']}]},
 lots:{title:'лот',fields:[
  {k:'side',l:'Сторона',t:'select',opts:[['sell','Продажа'],['buy','Покупка']]},{k:'owner',l:'Чей лот',t:'select',opts:()=>whoOptions(false)},
  {k:'product',l:'Товар и марка',req:1,max:100,ph:'Арматура А500С d12'},{k:'cat',l:'Категория',t:'select',opts:['Агро','Металл','Нефтепродукты','Удобрения','Лес','Стройматериалы','Химия','Другое']},
  {k:'vol',l:'Объём',t:'number',req:1},{k:'unit',l:'Единица',t:'select',opts:['т','м³','шт','кг','л','усл.']},
  {k:'price',l:'Цена за единицу, ₽ без НДС',t:'number',req:1},{k:'basis',l:'Базис поставки',max:100,ph:'EXW / FCA / CPT + город'},
  {k:'term',l:'Срок поставки',max:60},{k:'pay',l:'Оплата',t:'select',opts:['100% предоплата','50% предоплата','Аккредитив','По факту отгрузки','Отсрочка 14 дней','Отсрочка 30 дней']},
  {k:'status',l:'Статус',t:'select',opts:['Активен','Сделка','Снят']}]},
 offers:{title:'привилегию',fields:[
  {k:'partner',l:'Партнёр',req:1,max:100},{k:'condition',l:'Условие для участников',req:1,max:200},{k:'code',l:'Промокод (если есть)',max:40},
  {k:'contact',l:'Контакт или сайт партнёра',max:200},{k:'until',l:'Действует до',t:'date'},{k:'note',l:'Примечание',t:'textarea',max:600}]},
 kb:{title:'материал',fields:[
  {k:'title',l:'Название',req:1,max:160},{k:'kind',l:'Тип',t:'select',opts:['Заметка','Ссылка','Видео','PDF','Презентация','Кейс']},
  {k:'url',l:'Ссылка (Яндекс Диск, Google Диск, сайт)',t:'url',ph:'https://...'},{k:'text',l:'Текст или краткое содержание',t:'textarea',max:20000},{k:'tags',l:'Метки (через запятую)',t:'tags'}]},
 invites:{title:'приглашение',fields:[
  {k:'guest',l:'Имя гостя',req:1,max:80},{k:'phone',l:'Телефон гостя',t:'tel',max:30},{k:'inviter',l:'Кто приглашает',t:'select',opts:()=>whoOptions(false)},
  {k:'eventId',l:'На мероприятие',t:'select',opts:()=>[['','— без привязки'],...Store.list('events',e=>e.date>=today()).sort((a,b)=>a.date.localeCompare(b.date)).map(e=>[e.id,dShort(e.date)+' · '+e.title])]},
  {k:'date',l:'Дата визита',t:'date'},{k:'status',l:'Статус',t:'select',opts:['Выдано','Пришёл','Отменено']},{k:'note',l:'Примечание',t:'textarea',max:500}]},
};
const optsOf=f=>(typeof f.opts==='function'?f.opts():f.opts).map(o=>Array.isArray(o)?o:[o,o]);
function fieldHTML(f,v){
  const id='f_'+f.k,lab=`<label class="lbl" for="${id}">${esc(f.l)}${f.req?' <span aria-hidden="true" class="req">*</span>':''}</label>`;
  const common=`id="${id}" name="${f.k}" ${f.req?'required aria-required="true"':''} ${f.af?'autofocus':''}`;
  if(f.t==='textarea')return lab+`<textarea ${common} maxlength="${f.max||2000}" placeholder="${esc(f.ph||'')}">${esc(v)}</textarea>`;
  if(f.t==='tags')return lab+`<textarea ${common} maxlength="600" class="short" placeholder="${esc(f.ph||'')}">${esc(list(v).join(', '))}</textarea>`;
  if(f.t==='select')return lab+`<select class="search" ${common}>${optsOf(f).map(([val,t])=>`<option value="${esc(val)}" ${String(v??'')===String(val)?'selected':''}>${esc(t)}</option>`).join('')}</select>`;
  if(f.t==='members'){const sel=new Set(v||[]);const ms=members();
    return `<fieldset class="msel"><legend class="lbl">${esc(f.l)}</legend>${ms.length>8?`<input class="search" type="search" placeholder="Найти участника" aria-label="Найти участника" data-input="mselFilter">`:''}
    <div class="msel-list">${ms.map(m=>`<label class="msel-i" data-name="${esc(m.name.toLowerCase())}"><input type="checkbox" name="${f.k}" value="${esc(m.id)}" ${sel.has(m.id)?'checked':''}> ${esc(m.name)}<span class="muted"> ${esc(m.company||'')}</span></label>`).join('')||'<div class="muted">Сначала добавьте участников в разделе «Участники».</div>'}</div></fieldset>`}
  const type=f.t==='number'?'text" inputmode="decimal':f.t==='date'?'date':f.t==='time'?'time':f.t==='tel'?'tel':f.t==='email'?'email':f.t==='url'?'url':'text';
  const val=f.t==='number'&&v!=null&&v!==''?String(v):v;
  return lab+`<input class="search" type="${type}" ${common} ${f.max?`maxlength="${f.max}"`:''} ${f.ac?`autocomplete="${f.ac}"`:''} placeholder="${esc(f.ph||'')}" value="${esc(val??'')}" ${f.dl?`list="dl_${f.k}"`:''}>${f.dl?`<datalist id="dl_${f.k}">${f.dl().map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`:''}`;
}
function formHTML(fields,vals){return fields.map(f=>`<div class="fld">${fieldHTML(f,vals[f.k])}</div>`).join('')}
function readForm(fields,root=$('#sheet')){
  const out={};
  for(const f of fields){
    if(f.t==='members'){out[f.k]=[...root.querySelectorAll(`input[name="${f.k}"]:checked`)].map(i=>i.value);continue}
    const el=root.querySelector('#f_'+f.k);if(!el)continue;let v=el.value.trim();
    const fail=msg=>{el.focus();el.setAttribute('aria-invalid','true');toast(msg);return {error:msg}};
    el.removeAttribute('aria-invalid');
    if(f.req&&!v)return fail(`Заполните поле «${f.l.replace(/\s*\(.*$/,'')}»`);
    if(f.t==='number'){if(v&&(!isFinite(toNum(v))||toNum(v)<0))return fail(`«${f.l}»: нужно неотрицательное число`);v=v?toNum(v):''}
    if(f.t==='tags')v=list(v);
    if(f.t==='email'&&v&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))return fail('Проверьте адрес почты');
    if(f.t==='url'&&v&&!safeUrl(v))return fail('Ссылка должна начинаться с https://');
    if(f.pattern==='bday'&&v){const m=/^(\d{1,2})\.(\d{1,2})$/.exec(v);if(!m||+m[1]<1||+m[1]>31||+m[2]<1||+m[2]>12)return fail('День рождения в формате ДД.ММ, например 05.09');v=pad(+m[1])+'.'+pad(+m[2])}
    if(f.k==='telegram'&&v){if(!tgName(v))return fail('Ник Telegram: латиница, цифры и _, от 4 символов');v=tgName(v)}
    if(f.t==='tel'&&v&&digits(v).length<10)return fail('Телефон: не меньше 10 цифр');
    out[f.k]=v;
  }
  return {values:out};
}
let ED=null;
function openEditor(coll,id,o={}){ED={coll,id,after:o.after,back:o.back,defaults:o.defaults||{}};show('editor',null,{edit:true})}

/* ---------- вкладки ---------- */
let tab='feed',renderedTab=null;
const F={evWhen:'upcoming',evType:'Все',evQ:'',pplF:'Все',pplQ:'',feedTag:'Все',msgQ:'',bxSide:'all',bxCat:'Все',exSide:'sell',exCat:'Все',kbQ:''};
const titles={feed:'Лента',events:'События',people:'Участники',chats:'Связь',club:'Клуб'};
const scrollMem={};
const chip=(label,on,act,val)=>`<button type="button" class="chip ${on?'on':''}" aria-pressed="${!!on}" data-act="${act}" data-id="${esc(val)}">${esc(label)}</button>`;
const tagList=(arr,cls='')=>list(arr).map(o=>`<span class="tag ${cls}">${esc(o)}</span>`).join('');
const svgI=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">${p}</svg>`;
const ICO={barter:'<path d="M7 7h13l-4-4M17 17H4l4 4"/>',exch:'<path d="M3 20h18M6 16V9M11 16V5M16 16v-5M21 16V8"/>',forum:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>',park:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 17V7h4a3 3 0 0 1 0 6H9"/>',gift:'<path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7S10 2 7 3s0 4 5 4zM12 7s2-5 5-4 0 4-5 4z"/>',kb:'<path d="M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM20 19v2H6"/>',inv:'<path d="M4 4h16v16H4z"/><path d="m4 4 8 8 8-8"/>',plus:'<path d="M12 5v14M5 12h14"/>',data:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',lock:'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',qr:'<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v7h-6"/>'};
const addBtn=(label,act,id='')=>`<button class="btn ghost addbtn" type="button" data-act="${act}" data-id="${esc(id)}">${svgI(ICO.plus)} ${esc(label)}</button>`;

function updBadges(){const n=getNotifs().filter(x=>!Store.getMeta('seen',[]).includes(x.id)).length;$('#notifDot').hidden=!n;$('#notifBtn').setAttribute('aria-label',n?`Уведомления: ${n} новых`:'Уведомления')}
function render(){
  if(locked)return;
  const v=$('#view');const same=renderedTab===tab;const top=v.scrollTop;if(renderedTab)scrollMem[renderedTab]=top;
  const ae=document.activeElement;const focusSel=ae&&v.contains(ae)&&ae.dataset&&ae.dataset.input?`[data-input="${ae.dataset.input}"]`:null;const caret=focusSel?ae.selectionStart:0;
  $('#title').textContent=titles[tab];document.title=(settings().clubName||'PRIMUS')+' — '+titles[tab];
  $$('#tabs button').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('on',on);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
  let html;try{html=TABS[tab]()}catch(err){console.error(err);html=`<div class="empty">Не удалось показать раздел. Попробуйте перезапустить приложение.<br><small class="muted">${esc(err.message)}</small></div>`}
  v.innerHTML=`<div class="offline" role="status">Нет интернета · всё работает, данные сохраняются на устройстве</div>`+html;
  v.scrollTop=same?top:(scrollMem[tab]||0);renderedTab=tab;updBadges();
  if(focusSel){const el=v.querySelector(focusSel);if(el){el.focus({preventScroll:true});try{el.setSelectionRange(caret,caret)}catch(e){}}}
}
function setTab(t){if(!TABS[t])return;if(sheetOpen)closeSheet();if(t===tab){$('#view').scrollTo({top:0,behavior:'smooth'});return}tab=t;render();$('#view').focus({preventScroll:true})}

/* --- баннеры --- */
function banners(){
  let h='';
  if(Store.hasDemo())h+=`<div class="demo-note row"><div class="grow">Сейчас загружены <b>демо-данные</b>: люди и компании вымышлены.</div><button class="btn sm ghost" data-act="removeDemo">Удалить демо</button></div>`;
  const n=Store.COLLECTIONS.reduce((a,c)=>a+Store.count(c,d=>!d.demo),0);const lb=Store.getMeta('lastBackup',0);
  if(n>=5&&(!lb||Date.now()-lb>14*864e5))h+=`<div class="warn-note row"><div class="grow">${lb?'Резервной копии не было '+Math.floor((Date.now()-lb)/864e5)+' дн.':'Резервной копии ещё нет.'} Данные хранятся только на этом устройстве.</div><button class="btn sm" data-act="exportJSON">Сохранить копию</button></div>`;
  return h;
}

/* --- Лента --- */
function nextBday(m){if(!m.bday)return null;const[d,mo]=m.bday.split('.').map(Number);const t=parseISO(today());let x=new Date(t.getFullYear(),mo-1,d);if(x<t)x=new Date(t.getFullYear()+1,mo-1,d);return Math.round((x-t)/864e5)}
function bdays(limit){return Store.list('members').map(m=>({m,days:nextBday(m)})).filter(x=>x.days!=null&&x.days<=limit).sort((a,b)=>a.days-b.days)}
function postHTML(p,full){
  const a=who(p.author);const cm=(p.comments||[]).length;const clickable=a.id&&!a.me&&!a.club&&!a.gone;
  return `<article class="card post ${p.pinned?'pinned':''}"><div class="row" ${clickable?`data-act="profile" data-id="${esc(a.id)}"`:''}>${av(p.author)}<div class="grow"><b class="t">${esc(a.name)}</b><div class="muted ell">${esc(a.company)}${a.company?' · ':''}${when(p.createdAt)}${p.pinned?' · закреплено':''}</div></div></div>
  <p class="wrap pre">${esc(p.text)}</p>${p.tag?`<span class="tag">${esc(p.tag)}</span>`:''}
  <div class="divider"></div><div class="actions">
   ${full?'':`<button type="button" data-act="post" data-id="${p.id}">Комментарии · ${cm}</button>`}
   <button type="button" data-act="pinPost" data-id="${p.id}" aria-pressed="${!!p.pinned}">${p.pinned?'Открепить':'Закрепить'}</button>
   <button type="button" data-act="sharePost" data-id="${p.id}">Поделиться</button><span class="sp"></span>
   <button type="button" data-act="editPost" data-id="${p.id}">Изменить</button></div></article>`;
}
function renderFeed(){
  if(Store.isEmpty()&&!profile().name)return welcomeCard();
  const b=bdays(14)[0];
  const myNext=Store.list('events',e=>e.meGoing&&e.date>=today()).sort((x,y)=>(x.date+x.time).localeCompare(y.date+y.time))[0];
  const posts=Store.list('posts').sort((x,y)=>(y.pinned?1:0)-(x.pinned?1:0)||y.createdAt-x.createdAt);
  const tags=['Все',...new Set(posts.map(p=>p.tag).filter(Boolean))];if(!tags.includes(F.feedTag))F.feedTag='Все';
  const shown=F.feedTag==='Все'?posts:posts.filter(p=>p.tag===F.feedTag);
  return banners()+(Store.isEmpty()?welcomeCard(true):'')+`
  ${b?`<div class="card row hl"><div class="big-emoji" aria-hidden="true">🎂</div><div class="grow"><b class="t">День рождения · ${daysWord(b.days)}</b><div class="muted">${esc(b.m.name)} · ${esc(b.m.bday)}</div></div><button class="btn sm" data-act="congrats" data-id="${b.m.id}">Поздравить</button></div>`:''}
  ${myNext?`<div class="card row" data-act="event" data-id="${myNext.id}"><div class="ev-date"><b>${parseISO(myNext.date).getDate()}</b><small>${MON[parseISO(myNext.date).getMonth()]}</small></div><div class="grow"><div class="muted">Вы идёте · ${daysWord(daysUntil(myNext.date))}</div><b class="t wrap">${esc(myNext.title)}</b><div class="muted">${esc(myNext.time||'')} ${esc(myNext.place||'')}</div></div></div>`:''}
  <div class="grid2">
   <button class="tile" data-act="barter">${svgI(ICO.barter)}<b>Бартер</b><span class="muted">${Store.count('barter',x=>x.status!=='Закрыто')} открытых</span></button>
   <button class="tile" data-act="exchange">${svgI(ICO.exch)}<b>Сырьевая биржа</b><span class="muted">${Store.count('lots',x=>x.status==='Активен')} активных лотов</span></button>
  </div>
  <h2 class="h2 serif">Новости и заметки</h2>
  <button type="button" class="card row composer-hint" data-act="newPost">${av('me')}<span class="muted">Новость клуба, запрос или заметка…</span></button>
  ${tags.length>2?`<div class="chips" role="group" aria-label="Темы">${tags.map(t=>chip(t,t===F.feedTag,'feedTag',t)).join('')}</div>`:''}
  ${shown.length?shown.map(p=>postHTML(p)).join(''):'<div class="empty">Публикаций пока нет. Нажмите на поле выше, чтобы написать первую.</div>'}`;
}
function welcomeCard(inline){
  return `<div class="card welcome"><h2 class="serif">С чего начать</h2>
  <ol class="steps"><li><b>Заполните свой профиль</b><span class="muted">Имя, компания, что предлагаете и что ищете.</span></li>
  <li><b>Добавьте участников клуба</b><span class="muted">Вручную или списком из Excel (CSV).</span></li>
  <li><b>Создайте первое мероприятие</b><span class="muted">Отмечайте, кто идёт, и выгружайте в календарь.</span></li>
  <li><b>Сохраняйте резервную копию</b><span class="muted">Данные хранятся только на этом устройстве.</span></li></ol>
  <div class="btn-col"><button class="btn" data-act="editProfile">Заполнить профиль</button><button class="btn ghost" data-act="newMember">Добавить участника</button><button class="btn ghost" data-act="importCSVpick">Загрузить участников из CSV</button>
  <button class="linkbtn" data-act="loadDemo">Посмотреть на демо-данных</button></div></div>`;
}

/* --- События --- */
function evCard(e){const d=parseISO(e.date);const past=e.date<today();const n=(e.attendeeIds||[]).length+(e.meGoing?1:0);const full=e.capacity&&n>=e.capacity;
  return `<div class="card row ${past?'past':''}" data-act="event" data-id="${e.id}"><div class="ev-date"><b>${d?d.getDate():'?'}</b><small>${d?MON[d.getMonth()]:''}</small></div><div class="grow"><span class="tag">${esc(e.type||'Встреча')}</span>${full&&!past?'<span class="tag need">мест нет</span>':''}<div class="ev-t wrap">${esc(e.title)}</div><div class="muted">${esc(e.time||'')}${e.time&&e.place?' · ':''}${esc(e.place||'')} · ${n}${e.capacity?' из '+e.capacity:''} ${plural(n,'участник','участника','участников')}</div></div>${e.meGoing&&!past?'<span class="ok-mark" role="img" aria-label="Вы идёте">✓</span>':''}</div>`}
function renderEvents(){
  const all=Store.list('events');const t=today();const q=F.evQ.toLowerCase().trim();
  let l=all.filter(e=>F.evWhen==='upcoming'?e.date>=t:F.evWhen==='past'?e.date<t:F.evWhen==='mine'?e.meGoing:true);
  if(F.evType!=='Все')l=l.filter(e=>e.type===F.evType);
  if(q)l=l.filter(e=>[e.title,e.place,e.description,e.type].join(' ').toLowerCase().includes(q));
  l.sort((a,b)=>F.evWhen==='past'?(b.date+b.time).localeCompare(a.date+a.time):(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')));
  const types=['Все',...new Set(all.map(e=>e.type).filter(Boolean))];
  return `<input class="search" type="search" data-input="evQ" value="${esc(F.evQ)}" placeholder="Поиск по названию, месту" aria-label="Поиск мероприятий" enterkeyhint="search">
  <div class="chips" role="group" aria-label="Период">${[['upcoming','Предстоящие'],['mine','Я иду'],['past','Прошедшие'],['all','Все']].map(([k,n])=>chip(n,F.evWhen===k,'evWhen',k)).join('')}</div>
  ${types.length>2?`<div class="chips" role="group" aria-label="Формат">${types.map(x=>chip(x,x===F.evType,'evType',x)).join('')}</div>`:''}
  ${addBtn('Новое мероприятие','newEvent')}
  ${l.length?`<div class="cards">${l.map(evCard).join('')}</div>`:`<div class="empty">${all.length?'Под условия ничего не подходит.':'Мероприятий пока нет. Создайте первое: дата, место, кто идёт.'}</div>`}`;
}

/* --- Участники --- */
function pplFiltered(){const q=F.pplQ.toLowerCase().trim();
  let l=members().filter(m=>!q||[m.name,m.company,m.industry,m.city,m.role,...list(m.offer),...list(m.need),...list(m.hobby),m.notes].join(' ').toLowerCase().includes(q));
  if(F.pplF==='Избранные')l=l.filter(m=>m.fav);else if(STATUS_M.includes(F.pplF))l=l.filter(m=>(m.status||'Участник')===F.pplF);else if(F.pplF!=='Все')l=l.filter(m=>m.industry===F.pplF);return l}
function personCard(m){return `<div class="card" data-act="profile" data-id="${m.id}"><div class="row">${av(m.id)}<div class="grow"><b class="t">${esc(m.name)}${m.fav?' <span class="star" aria-label="избранный">★</span>':''}</b><div class="muted ell">${esc([m.role,m.company].filter(Boolean).join(', ')||'—')}</div><div class="muted ell">${esc([m.industry,m.city].filter(Boolean).join(' · '))}</div></div>${m.status&&m.status!=='Участник'?`<span class="tag">${esc(m.status)}</span>`:''}</div>
  ${list(m.offer).length||list(m.need).length?`<div class="mt">${list(m.offer).slice(0,1).map(o=>`<span class="tag offer">предлагает: ${esc(o)}</span>`).join('')}${list(m.need).slice(0,1).map(o=>`<span class="tag need">ищет: ${esc(o)}</span>`).join('')}</div>`:''}</div>`}
function renderPeople(){
  const all=Store.list('members');const l=pplFiltered();
  const st=[...new Set(all.map(m=>m.status||'Участник'))].filter(s=>s!=='Участник');
  const inds=[...new Set(all.map(m=>m.industry).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
  const chips=['Все',...(all.some(m=>m.fav)?['Избранные']:[]),...(st.length?['Участник',...st]:[]),...inds];if(!chips.includes(F.pplF))F.pplF='Все';
  return `<input class="search" type="search" data-input="pplQ" enterkeyhint="search" autocomplete="off" aria-label="Поиск участников" placeholder="Имя, компания, «ищет», «предлагает», город…" value="${esc(F.pplQ)}">
  ${all.length?`<div class="chips" role="group" aria-label="Фильтр">${chips.map(t=>chip(t,t===F.pplF,'pplF',t)).join('')}</div>`:''}
  <div class="row between"><div class="muted" aria-live="polite">${l.length} ${plural(l.length,'человек','человека','человек')}</div></div>
  ${addBtn('Добавить участника','newMember')}
  ${l.length?`<div class="cards">${l.map(personCard).join('')}</div>`:`<div class="empty">${all.length?'Никого не найдено. Измените запрос или фильтр.':'Список пуст. Добавьте участников вручную или загрузите таблицу CSV в разделе «Клуб → Данные».'}</div>`}`;
}

/* --- Связь (журнал сообщений) --- */
function threads(){
  const map=new Map();
  Store.list('messages').forEach(m=>{const k=m.to;const t=map.get(k)||{to:k,msgs:[]};t.msgs.push(m);map.set(k,t)});
  return [...map.values()].map(t=>{t.msgs.sort((a,b)=>a.ts-b.ts);t.last=t.msgs[t.msgs.length-1];return t}).sort((a,b)=>b.last.ts-a.last.ts);
}
function threadTitle(to){const g=Store.get('groups',to);if(g)return {name:g.name,sub:(g.memberIds||[]).length+' участн.',group:true};const w=who(to);return {name:w.name,sub:w.company}}
function renderChats(){
  const q=F.msgQ.toLowerCase().trim();
  const ts=threads().filter(t=>!q||threadTitle(t.to).name.toLowerCase().includes(q)||t.msgs.some(m=>m.text.toLowerCase().includes(q)));
  return `<p class="muted intro">Здесь хранится история общения с участниками. Сообщение отправляется через Telegram, WhatsApp, SMS или почту, а копия остаётся в журнале.</p>
  ${threads().length>3?`<input class="search" type="search" data-input="msgQ" value="${esc(F.msgQ)}" placeholder="Поиск по имени и тексту" aria-label="Поиск по сообщениям">`:''}
  ${addBtn('Новое сообщение','pickRecipient')}
  ${ts.length?`<div class="cards">${ts.map(t=>{const tt=threadTitle(t.to);return `<div class="card row" data-act="thread" data-id="${esc(t.to)}">${tt.group?'<div class="av grp" aria-hidden="true">ФГ</div>':av(t.to)}<div class="grow"><div class="row between"><b class="t ell">${esc(tt.name)}</b><span class="muted nowrap">${when(t.last.ts)}</span></div><div class="muted ell">${t.last.dir==='in'?'':'Вы: '}${esc(t.last.text)}</div></div></div>`}).join('')}</div>`:`<div class="empty">${q?'Ничего не найдено.':'Переписки пока нет. Откройте профиль участника и нажмите «Написать».'}</div>`}`;
}

/* --- Клуб --- */
function renderClub(){
  const P=profile(),S=settings();
  const nextPk=Store.list('bookings',b=>b.who==='me'&&b.date>=today()).sort((a,b)=>a.date.localeCompare(b.date))[0];
  return banners()+`<div class="card clubcard" data-act="editProfile"><div class="row">${av('me','lg')}<div class="grow"><b class="wrap cc-name">${esc(P.name||'Ваш профиль не заполнен')}</b><div class="muted">${esc([P.role,P.company].filter(Boolean).join(', ')||'Нажмите, чтобы заполнить')}</div>${P.status||P.validUntil?`<div class="cc-status">${esc(P.status||'')}${P.validUntil?' · до '+esc(dShort(P.validUntil)):''}</div>`:''}</div></div>
   ${P.cardNo?`<div class="divider"></div><div class="row between"><span class="serif cc-no">${esc(S.clubName||'PRIMUS')} · ${esc(P.cardNo)}</span></div>`:''}</div>
  <div class="grid2">
   <button class="tile" data-act="barter">${svgI(ICO.barter)}<b>Бартер</b><span class="muted">${Store.count('barter',b=>b.owner==='me')} моих · ${barterMatches().length} совпад.</span></button>
   <button class="tile" data-act="exchange">${svgI(ICO.exch)}<b>Сырьевая биржа</b><span class="muted">${Store.count('lots')} лотов</span></button>
   <button class="tile" data-act="groups">${svgI(ICO.forum)}<b>Форум-группы</b><span class="muted">${Store.count('groups')} групп</span></button>
   <button class="tile" data-act="parking">${svgI(ICO.park)}<b>Парковка</b><span class="muted">${nextPk?'Моё место '+esc(nextPk.place)+' · '+dShort(nextPk.date):S.parkingPlaces?S.parkingPlaces+' мест':'Не настроена'}</span></button>
   <button class="tile" data-act="offers">${svgI(ICO.gift)}<b>Привилегии</b><span class="muted">${Store.count('offers')} предложений</span></button>
   <button class="tile" data-act="kb">${svgI(ICO.kb)}<b>База знаний</b><span class="muted">${Store.count('kb')} материалов</span></button>
   <button class="tile" data-act="invites">${svgI(ICO.inv)}<b>Приглашения гостей</b><span class="muted">${Store.count('invites',i=>i.status==='Выдано')} активных</span></button>
   <button class="tile" data-act="myCard">${svgI(ICO.qr)}<b>Моя визитка</b><span class="muted">QR-код с контактами</span></button>
  </div>
  <div class="card"><b class="sec">МОЙ ПРОФИЛЬ</b><div class="mt">${tagList(P.offer,'offer')}${tagList(P.need,'need')||''}${!list(P.offer).length&&!list(P.need).length?'<span class="muted">Укажите, что вы предлагаете и что ищете: так проще находить совпадения в бартере.</span>':''}</div>
   <button class="btn ghost mt" data-act="editProfile">Редактировать профиль</button></div>
  <div class="card"><div class="kv"><span>Менеджер клуба</span>${S.managerPhone?`<a class="linkbtn" href="tel:+${esc(phoneNorm(S.managerPhone))}">${esc(S.managerName||'Позвонить')} · позвонить</a>`:`<button class="linkbtn" data-act="settings">Указать</button>`}</div>
   <div class="kv"><span>Настройки клуба</span><button class="linkbtn" data-act="settings">Открыть</button></div>
   <div class="kv"><span>Данные и резервные копии</span><button class="linkbtn" data-act="data">Открыть</button></div>
   <div class="kv"><span>ПИН-код и блокировка</span><button class="linkbtn" data-act="security">Открыть</button></div>
   <div class="kv"><span>Справка</span><button class="linkbtn" data-act="help">Как пользоваться</button></div></div>
  ${isStandalone()?'':`<button class="btn" data-act="install">Установить приложение на экран</button>`}
  <button class="btn ghost" data-act="lockNow">${svgI(ICO.lock)} Заблокировать</button>
  <p class="muted center ver">PRIMUS ${APP_VERSION} · данные хранятся на этом устройстве (${Store.mode==='idb'?'IndexedDB':'localStorage'})</p>`;
}
const TABS={feed:renderFeed,events:renderEvents,people:renderPeople,chats:renderChats,club:renderClub};

/* ---------- экраны второго уровня ---------- */
const kv=(k,v)=>v!=null&&v!==''?`<div class="kv"><span>${esc(k)}</span><span>${v}</span></div>`:'';
const VIEWS={
 editor(){
  const {coll,id,defaults}=ED;const sc=SCHEMAS[coll];const doc=id?Store.get(coll,id):null;
  if(id&&!doc){toast('Запись не найдена');return null}
  const vals=Object.assign({},defaults,doc||{});
  return hdr((doc?'Изменить ':'Новое: ')+sc.title,ED.back&&ED.back.to,ED.back&&ED.back.arg)+`<form class="body" id="edForm" novalidate>${formHTML(sc.fields,vals)}
   <button class="btn" type="submit">Сохранить</button>${doc?`<button class="btn ghost danger-t" type="button" data-act="edDelete">Удалить</button>`:''}</form>`;
 },
 profile(id){
  const m=Store.get('members',id);if(!m){toast('Участник удалён');return null}
  const tg=tgName(m.telegram),ph=phoneNorm(m.phone);
  const evs=Store.list('events',e=>(e.attendeeIds||[]).includes(id)).sort((a,b)=>b.date.localeCompare(a.date));
  const bx=Store.list('barter',b=>b.owner===id),lots=Store.list('lots',l=>l.owner===id);
  return hdr('Участник')+`<div class="body">
  <div class="center">${av(id,'lg')}<h2 class="serif pname wrap">${esc(m.name)}</h2><div class="muted">${esc([m.role,m.company].filter(Boolean).join(', '))}</div>${m.status?`<span class="tag mt">${esc(m.status)}</span>`:''}</div>
  <div class="btn-row"><button class="btn" data-act="compose" data-id="${id}">Написать</button>${ph?`<a class="btn ghost" href="tel:+${ph}">Позвонить</a>`:''}<button class="btn ghost" data-act="favToggle" data-id="${id}" aria-pressed="${!!m.fav}">${m.fav?'★ В избранном':'☆ В избранное'}</button></div>
  <div class="card"><b class="sec">КОНТАКТЫ</b>${kv('Телефон',ph?`<a href="tel:+${ph}">+${esc(ph)}</a>`:'')}${kv('Почта',m.email?`<a href="mailto:${esc(m.email)}">${esc(m.email)}</a>`:'')}${kv('Telegram',tg?`<a href="https://t.me/${tg}" target="_blank" rel="noopener noreferrer">@${esc(tg)}</a>`:'')}${!ph&&!m.email&&!tg?'<div class="muted mt">Контакты не указаны. Добавьте их, чтобы писать и звонить из приложения.</div>':''}</div>
  <div class="card"><b class="sec">БИЗНЕС</b>${kv('Компания',esc(m.company))}${kv('Отрасль',esc(m.industry))}${kv('Город',esc(m.city))}${kv('Выручка',esc(m.revenue))}${m.bio?`<p class="muted wrap pre mt">${esc(m.bio)}</p>`:''}</div>
  ${list(m.offer).length?`<div class="card"><b class="sec ok">ПРЕДЛАГАЕТ</b><div class="mt">${tagList(m.offer,'offer')}</div></div>`:''}
  ${list(m.need).length?`<div class="card"><b class="sec warn">ИЩЕТ</b><div class="mt">${tagList(m.need,'need')}</div></div>`:''}
  ${list(m.hobby).length||m.bday?`<div class="card"><b class="sec">ЛИЧНОЕ</b><div class="mt">${tagList(m.hobby)}</div>${kv('День рождения',esc(m.bday))}</div>`:''}
  ${m.notes?`<div class="card"><b class="sec">МОИ ЗАМЕТКИ</b><p class="wrap pre mt">${esc(m.notes)}</p></div>`:''}
  ${evs.length?`<div class="card"><b class="sec">МЕРОПРИЯТИЯ</b>${evs.slice(0,6).map(e=>`<div class="kv" data-act="event" data-id="${e.id}"><span>${dShort(e.date)}</span><span>${esc(e.title)}</span></div>`).join('')}</div>`:''}
  ${bx.length||lots.length?`<div class="card"><b class="sec">БАРТЕР И ЛОТЫ</b>${bx.map(b=>`<div class="kv" data-act="barterItem" data-id="${b.id}"><span>Бартер</span><span>${esc(b.give)}</span></div>`).join('')}${lots.map(l=>`<div class="kv" data-act="lot" data-id="${l.id}"><span>${l.side==='sell'?'Продаёт':'Покупает'}</span><span>${esc(l.product)}</span></div>`).join('')}</div>`:''}
  <button class="btn ghost" data-act="editMember" data-id="${id}">Редактировать</button></div>`;
 },
 event(id){
  const e=Store.get('events',id);if(!e){toast('Мероприятие удалено');return null}
  const past=e.date<today();const att=(e.attendeeIds||[]).map(x=>who(x)).filter(x=>!x.gone);const n=att.length+(e.meGoing?1:0);const free=e.capacity?Math.max(0,e.capacity-n):null;
  const waits=(e.waitIds||[]).map(x=>who(x)).filter(x=>!x.gone);const g=e.groupId&&Store.get('groups',e.groupId);
  return hdr('Мероприятие')+`<div class="body">
  <span class="tag">${esc(e.type||'Встреча')}</span>${past?'<span class="tag">прошло</span>':''}<h2 class="serif etitle wrap">${esc(e.title)}</h2>
  <div class="card">${kv('Дата',esc(dFull(e.date)))}${kv('Время',esc(e.time))}${kv('Место',esc(e.place))}${kv('Мест',e.capacity?`${n} из ${e.capacity}${free===0?' · мест нет':''}`:'без ограничения')}${g?kv('Группа',`<button class="linkbtn" data-act="group" data-id="${g.id}">${esc(g.name)}</button>`):''}</div>
  ${e.description?`<div class="card"><p class="wrap pre">${esc(e.description)}</p></div>`:''}
  ${past?'':`<button class="btn ${e.meGoing?'ghost':''}" data-act="meGoing" data-id="${id}">${e.meGoing?'Я не иду':free===0?'Я иду (сверх лимита)':'Я иду'}</button>`}
  <div class="h3">${past?'Были':'Идут'}: ${n}</div>
  <div class="cards">${e.meGoing?`<div class="row person-mini">${av('me')}<b class="t">${esc(myName())} (вы)</b></div>`:''}${att.map(p=>`<div class="row person-mini" data-act="profile" data-id="${p.id}">${av(p.id)}<div class="grow"><b class="t">${esc(p.name)}</b><div class="muted ell">${esc(p.company)}</div></div></div>`).join('')}</div>
  ${waits.length?`<div class="h3">Лист ожидания: ${waits.length}</div><div class="cards">${waits.map(p=>`<div class="row person-mini">${av(p.id)}<b class="t grow">${esc(p.name)}</b><button class="btn sm" data-act="promoteWait" data-id="${id}|${p.id}">В список</button></div>`).join('')}</div>`:''}
  <button class="btn ghost" data-act="evPeople" data-id="${id}">Отметить участников</button>
  ${past?(e.rating?`<div class="card mt"><b class="sec">МОЯ ОЦЕНКА</b><div class="stars-ro" aria-label="${e.rating.score} из 5">${'★'.repeat(e.rating.score)}${'☆'.repeat(5-e.rating.score)}</div>${e.rating.text?`<p class="wrap pre">${esc(e.rating.text)}</p>`:''}</div>`:`<button class="btn" data-act="rate" data-id="${id}">Оценить и записать итоги</button>`):''}
  <div class="btn-row mt"><button class="btn ghost" data-act="ics" data-id="${id}">В календарь (.ics)</button><button class="btn ghost" data-act="shareEvent" data-id="${id}">Пригласить</button></div>
  ${e.meGoing&&!past&&settings().parkingPlaces?`<button class="btn ghost" data-act="parkingOn" data-id="${e.date}">Забронировать парковку</button>`:''}
  <button class="btn ghost" data-act="editEvent" data-id="${id}">Редактировать</button></div>`;
 },
 evPeople(id){
  const e=Store.get('events',id);if(!e)return null;
  return hdr('Кто идёт','event',id)+`<form class="body" id="evPeopleForm">
  <p class="muted mb">Отметьте участников. ${e.capacity?`Лимит: ${e.capacity} мест (вместе с вами). Кто не поместится, попадёт в лист ожидания.`:''}</p>
  ${fieldHTML({k:'att',l:'Участники мероприятия',t:'members'},[...(e.attendeeIds||[]),...(e.waitIds||[])])}
  <button class="btn" type="submit">Сохранить</button></form>`;
 },
 rate(id){
  const e=Store.get('events',id);if(!e)return null;
  return hdr('Итоги мероприятия','event',id)+`<form class="body" id="rateForm"><h2 class="serif h2 wrap">${esc(e.title)}</h2>
  <b class="t" id="stl">Общая оценка</b><div class="stars" role="radiogroup" aria-labelledby="stl">${[1,2,3,4,5].map(i=>`<button type="button" role="radio" aria-checked="false" aria-label="${i} из 5" data-act="star" data-id="${i}">★</button>`).join('')}</div>
  <label class="lbl" for="rtT">Итоги, договорённости, что улучшить</label><textarea id="rtT" maxlength="3000"></textarea>
  <button class="btn" type="submit">Сохранить</button></form>`;
 },
 post(id){
  const p=Store.get('posts',id);if(!p)return null;
  return hdr('Публикация')+`<div class="body">${postHTML(p,true)}
  <h3 class="h3">Комментарии · ${(p.comments||[]).length}</h3>
  ${(p.comments||[]).map(c=>`<div class="card"><div class="row">${av(c.author||'me')}<div class="grow"><b class="t">${esc(who(c.author||'me').name)}</b><div class="muted">${when(c.ts)}</div></div><button class="linkbtn" data-act="delComment" data-id="${id}|${c.id}" aria-label="Удалить комментарий">Удалить</button></div><p class="wrap pre mt">${esc(c.text)}</p></div>`).join('')||'<div class="muted mb">Комментариев нет.</div>'}
  <form id="cmForm"><label class="lbl" for="cmWho">От кого</label><select class="search" id="cmWho">${whoOptions(true).map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
  <label class="lbl" for="cmT">Комментарий</label><textarea id="cmT" maxlength="1000" class="short"></textarea><button class="btn" type="submit">Добавить комментарий</button></form></div>`;
 },
 barter(){
  const cats=['Все',...new Set(Store.list('barter').map(b=>b.cat))];if(!cats.includes(F.bxCat))F.bxCat='Все';
  const matches=new Set(barterMatches().map(b=>b.id));
  let l=Store.list('barter').filter(b=>F.bxSide==='mine'?b.owner==='me':F.bxSide==='match'?matches.has(b.id):true);
  if(F.bxCat!=='Все')l=l.filter(b=>b.cat===F.bxCat);
  l.sort((a,b)=>(a.status==='Закрыто')-(b.status==='Закрыто')||b.createdAt-a.createdAt);
  const total=Store.list('barter',b=>b.owner!=='me'&&b.status!=='Закрыто').reduce((a,b)=>a+(+b.value||0),0);
  return hdr('Бартерные сделки')+`<div class="body">
  <div class="card hl"><div class="muted">Открытые предложения участников</div><div class="serif bigsum">${rub(total)}</div><div class="muted">Обмен товарами и услугами внутри клуба. «Совпадения» — предложения, где слова в «отдаёт/хочет» пересекаются с вашими.</div></div>
  <div class="seg" role="group" aria-label="Фильтр">${[['all','Все'],['match','Совпадения '+matches.size],['mine','Мои']].map(([k,t])=>`<button type="button" class="${F.bxSide===k?'on':''}" aria-pressed="${F.bxSide===k}" data-act="bxSide" data-id="${k}">${t}</button>`).join('')}</div>
  ${cats.length>2?`<div class="chips">${cats.map(c=>chip(c,c===F.bxCat,'bxCat',c)).join('')}</div>`:''}
  ${addBtn('Разместить предложение','newBarter')}
  ${l.length?`<div class="cards">${l.map(b=>{const o=who(b.owner);return `<div class="card ${matches.has(b.id)?'match':''} ${b.status==='Закрыто'?'past':''}" data-act="barterItem" data-id="${b.id}">
   <div class="row between top"><div class="row">${av(b.owner,'sm')}<div class="grow"><b class="t">${esc(o.name)}</b><div class="muted">${esc([b.city,b.cat].filter(Boolean).join(' · '))}</div></div></div><span class="tag nowrap">${esc(b.status)}</span></div>
   <div class="swap"><div><small>Отдаёт</small>${esc(b.give)}</div><span aria-label="в обмен на">⇄</span><div><small>Хочет взамен</small>${esc(b.want)}</div></div>
   <div class="row between mt"><span class="muted">Оценка</span><span class="lot-price">${rub(b.value)}</span></div>
   ${matches.has(b.id)?'<div class="match-t">★ Совпадает с вашим предложением</div>':''}</div>`}).join('')}</div>`:`<div class="empty">${F.bxSide==='match'?'Совпадений пока нет. Разместите своё предложение, и приложение подберёт пары.':'Предложений пока нет.'}</div>`}
  <p class="note">Бартер оформляется договором мены (ст. 567 ГК РФ); выручку и НДС каждая сторона учитывает по налоговым правилам. Текст справки стоит согласовать с юристом.</p></div>`;
 },
 barterItem(id){
  const b=Store.get('barter',id);if(!b)return null;const o=who(b.owner);const mine=b.owner==='me';
  const myOpen=Store.list('barter',x=>x.owner==='me'&&x.status!=='Закрыто');
  return hdr('Бартерное предложение','barter')+`<div class="body">
  <span class="tag">${esc(b.cat)}</span><span class="tag">${esc(b.status)}</span>
  <div class="swap big"><div><small>Отдаёт</small>${esc(b.give)}</div><span aria-label="в обмен на">⇄</span><div><small>Хочет взамен</small>${esc(b.want)}</div></div>
  <div class="card">${kv('Оценка',rub(b.value))}${kv('Город',esc(b.city))}${kv('Чьё',o.gone?esc(o.name):(mine?'Моё':`<button class="linkbtn" data-act="profile" data-id="${esc(b.owner)}">${esc(o.name)}</button>`))}${kv('Размещено',when(b.createdAt))}</div>
  ${!mine&&!o.gone?`<label class="lbl" for="bxMine">Что предложить взамен</label><select class="search" id="bxMine">${myOpen.map(m=>`<option value="${m.id}">${esc(m.give)} — ${rub(m.value)}</option>`).join('')}<option value="">Другое (опишу в сообщении)</option></select>
   <label class="lbl" for="bxDop">Доплата деньгами, ₽ (если оценки не равны)</label><input class="search" id="bxDop" inputmode="numeric">
   <button class="btn" data-act="proposeBarter" data-id="${id}">Предложить обмен</button>`:''}
  <div class="btn-row mt"><button class="btn ghost" data-act="barterStatus" data-id="${id}">${b.status==='Закрыто'?'Открыть снова':'Закрыть'}</button><button class="btn ghost" data-act="editBarter" data-id="${id}">Редактировать</button></div></div>`;
 },
 exchange(){
  const all=Store.list('lots');const cats=['Все',...new Set(all.map(l=>l.cat))];if(!cats.includes(F.exCat))F.exCat='Все';
  let l=F.exSide==='my'?all.filter(x=>x.owner==='me'||(x.bids||[]).some(b=>b.who==='me')):all.filter(x=>x.side===F.exSide&&x.status!=='Снят');
  if(F.exCat!=='Все')l=l.filter(x=>x.cat===F.exCat);l.sort((a,b)=>b.createdAt-a.createdAt);
  return hdr('Сырьевая биржа')+`<div class="body">
  <div class="seg" role="group" aria-label="Сторона">${[['sell','Продажа'],['buy','Покупка'],['my','Мои']].map(([k,t])=>`<button type="button" class="${F.exSide===k?'on':''}" aria-pressed="${F.exSide===k}" data-act="exSide" data-id="${k}">${t}</button>`).join('')}</div>
  ${cats.length>2?`<div class="chips">${cats.map(c=>chip(c,c===F.exCat,'exCat',c)).join('')}</div>`:''}
  ${addBtn('Разместить лот','newLot')}
  ${l.length?`<div class="cards">${l.map(lotCard).join('')}</div>`:'<div class="empty">Лотов нет.</div>'}
  <p class="note">Это закрытая доска заявок участников, а не организованные торги по 325-ФЗ: договор поставки стороны заключают напрямую. Формулировку стоит проверить у юриста.</p></div>`;
 },
 lot(id){
  const l=Store.get('lots',id);if(!l)return null;const o=who(l.owner),own=l.owner==='me';
  const bids=(l.bids||[]).slice().sort((a,b)=>l.side==='sell'?b.price-a.price:a.price-b.price);
  return hdr('Лот','exchange')+`<div class="body">
  <span class="side ${l.side}">${l.side==='sell'?'ПРОДАЖА':'ПОКУПКА'}</span>${l.status!=='Активен'?`<span class="tag">${esc(l.status)}</span>`:''}
  <h2 class="serif etitle wrap">${esc(l.product)}</h2><div class="lot-price big">${num(l.price)} ₽/${esc(l.unit)}</div>
  <div class="card">${kv('Объём',num(l.vol)+' '+esc(l.unit))}${kv('Сумма',rub(l.price*l.vol))}${kv('Базис',esc(l.basis))}${kv('Срок',esc(l.term))}${kv('Оплата',esc(l.pay))}${kv(l.side==='sell'?'Продавец':'Покупатель',own?'Я':o.gone?esc(o.name):`<button class="linkbtn" data-act="profile" data-id="${esc(l.owner)}">${esc(o.name)}</button>`)}</div>
  <h3 class="h3">${l.side==='sell'?'Ставки покупателей':'Предложения поставщиков'} · ${bids.length}</h3>
  <div class="card">${bids.length?bids.map(b=>`<div class="kv"><span>${esc(who(b.who).name)}</span><span>${num(b.vol)} ${esc(l.unit)} × <b>${num(b.price)}</b> <button class="linkbtn" data-act="delBid" data-id="${id}|${b.id}" aria-label="Удалить ставку">✕</button></span></div>`).join(''):'<div class="muted">Пока нет</div>'}</div>
  <form id="bidForm"><b class="t">Записать ставку</b>
   <label class="lbl" for="bW">От кого</label><select class="search" id="bW">${whoOptions(false).filter(([v])=>v!==l.owner).map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
   <div class="row top"><div class="grow"><label class="lbl" for="bP">Цена, ₽/${esc(l.unit)}</label><input class="search" id="bP" inputmode="decimal" value="${l.price}"></div><div class="grow"><label class="lbl" for="bV">Объём, ${esc(l.unit)}</label><input class="search" id="bV" inputmode="decimal" value="${l.vol}"></div></div>
   <button class="btn" type="submit">Записать ставку</button></form>
  ${own||o.gone?'':`<button class="btn ghost" data-act="acceptLot" data-id="${id}">Написать ${l.side==='sell'?'продавцу':'покупателю'}</button>`}
  <button class="btn ghost" data-act="editLot" data-id="${id}">Редактировать</button></div>`;
 },
 groups(){
  const gs=Store.list('groups').sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  return hdr('Форум-группы')+`<div class="body"><p class="muted mb">Постоянные группы участников для регулярных встреч «личного совета директоров».</p>${addBtn('Новая группа','newGroup')}
  ${gs.length?`<div class="cards">${gs.map(g=>`<div class="card" data-act="group" data-id="${g.id}"><b class="t">${esc(g.name)}</b><div class="muted">${(g.memberIds||[]).length} участн.${g.moderatorId?' · модератор '+esc(who(g.moderatorId).name):''}</div></div>`).join('')}</div>`:'<div class="empty">Групп пока нет.</div>'}</div>`;
 },
 group(id){
  const g=Store.get('groups',id);if(!g)return null;const ms=(g.memberIds||[]).map(who).filter(x=>!x.gone);
  const nextEv=Store.list('events',e=>e.groupId===id&&e.date>=today()).sort((a,b)=>a.date.localeCompare(b.date))[0];
  const reqs=g.requests||[];
  return hdr(g.name,'groups')+`<div class="body">
  ${g.description?`<div class="card"><p class="wrap pre">${esc(g.description)}</p></div>`:''}
  <div class="card">${kv('Следующая встреча',nextEv?`<button class="linkbtn" data-act="event" data-id="${nextEv.id}">${dShort(nextEv.date)} ${esc(nextEv.time||'')}</button>`:'не назначена')}${kv('Модератор',g.moderatorId?esc(who(g.moderatorId).name):'—')}</div>
  <div class="btn-row"><button class="btn" data-act="thread" data-id="${id}">Сообщения группы</button><button class="btn ghost" data-act="newEventFor" data-id="${id}">Назначить встречу</button></div>
  <h3 class="h3">Запросы на разбор · ${reqs.filter(r=>r.status!=='Разобран').length}</h3>
  ${reqs.map(r=>`<div class="card row"><div class="grow"><b class="t wrap">${esc(r.topic)}</b><div class="muted">${esc(who(r.who).name)} · ${esc(r.status)}</div></div><button class="btn sm ghost" data-act="reqStatus" data-id="${id}|${r.id}">${r.status==='Разобран'?'Вернуть':'Разобран'}</button></div>`).join('')}
  <form id="reqForm" class="card"><label class="lbl" for="rqW">Чей запрос</label><select class="search" id="rqW">${whoOptions(false).map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
   <label class="lbl" for="rqT">Тема запроса</label><input class="search" id="rqT" maxlength="200"><button class="btn" type="submit">Добавить запрос</button></form>
  <h3 class="h3">Участники · ${ms.length}</h3><div class="cards">${ms.map(p=>`<div class="row person-mini" data-act="profile" data-id="${p.id}">${av(p.id)}<div class="grow"><b class="t">${esc(p.name)}</b><div class="muted ell">${esc(p.company)}</div></div></div>`).join('')||'<div class="muted">Нет участников</div>'}</div>
  <button class="btn ghost mt" data-act="editGroup" data-id="${id}">Редактировать группу</button></div>`;
 },
 parking(date){
  const S=settings();if(!S.parkingPlaces)return hdr('Парковка')+`<div class="body"><div class="empty">Парковка не настроена.<br>Укажите число мест в настройках клуба.</div><button class="btn" data-act="settings">Открыть настройки</button></div>`;
  const d=date||PK.date||addDays(today(),1);PK.date=d;
  const bs=Store.list('bookings',b=>b.date===d);const byPlace=new Map(bs.map(b=>[b.place,b]));
  const places=Array.from({length:S.parkingPlaces},(_,i)=>(S.parkingPrefix||'')+(i+1));
  const upcoming=Store.list('bookings',b=>b.date>=today()).sort((a,b)=>(a.date+a.place).localeCompare(b.date+b.place));
  return hdr('Парковка')+`<div class="body">
  <label class="lbl" for="pkD">Дата</label><input class="search" type="date" id="pkD" value="${d}" min="${today()}" data-input="pkDate">
  <div class="slots" role="group" aria-label="Места">${places.map(p=>{const b=byPlace.get(p);return `<button type="button" class="slot ${PK.sel===p?'sel':''} ${b?'busy':''}" data-act="${b?'pkBusy':'pkSel'}" data-id="${esc(p)}" aria-pressed="${PK.sel===p}" ${b?`aria-label="${esc(p)}: занято, ${esc(who(b.who).name)}"`:''}>${esc(p)}${b?`<small>${esc(ini(who(b.who).name))}</small>`:''}</button>`}).join('')}</div>
  <label class="lbl mt" for="pkW">Для кого</label><select class="search" id="pkW">${whoOptions(false).map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>
  <button class="btn" data-act="pkBook">Забронировать${PK.sel?' место '+esc(PK.sel):''}</button>
  <h3 class="h3">Ближайшие брони</h3>${upcoming.map(b=>`<div class="card row"><div class="grow"><b class="t">${esc(b.place)} · ${dShort(b.date)}</b><div class="muted">${esc(who(b.who).name)}</div></div><button class="btn sm ghost" data-act="pkCancel" data-id="${b.id}">Отменить</button></div>`).join('')||'<div class="muted">Броней нет</div>'}</div>`;
 },
 offers(){
  const l=Store.list('offers').sort((a,b)=>a.partner.localeCompare(b.partner,'ru'));
  return hdr('Привилегии')+`<div class="body"><p class="muted mb">Предложения партнёров клуба для участников.</p>${addBtn('Добавить привилегию','newOffer')}
  ${l.length?`<div class="cards">${l.map(o=>{const exp=o.until&&o.until<today();const u=safeUrl(o.contact);return `<div class="card ${exp?'past':''}"><b class="t">${esc(o.partner)}</b><div class="muted wrap">${esc(o.condition)}${o.until?' · до '+dShort(o.until):''}${exp?' · истекло':''}</div>${o.note?`<p class="muted wrap pre mt">${esc(o.note)}</p>`:''}
   <div class="btn-row mt">${o.code?`<button class="btn sm" data-act="copy" data-id="${esc(o.code)}">Код ${esc(o.code)}</button>`:''}${u?`<a class="btn sm ghost" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Сайт</a>`:o.contact?`<span class="muted">${esc(o.contact)}</span>`:''}<button class="btn sm ghost" data-act="editOffer" data-id="${o.id}">Изменить</button></div></div>`}).join('')}</div>`:'<div class="empty">Привилегий пока нет.</div>'}</div>`;
 },
 kb(){
  const q=F.kbQ.toLowerCase().trim();const l=Store.list('kb',k=>!q||[k.title,k.text,...list(k.tags)].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.updatedAt-a.updatedAt);
  return hdr('База знаний')+`<div class="body">${Store.count('kb')>4?`<input class="search" type="search" data-input="kbQ" value="${esc(F.kbQ)}" placeholder="Поиск по материалам" aria-label="Поиск по базе знаний">`:''}
  ${addBtn('Добавить материал','newKb')}
  ${l.length?`<div class="cards">${l.map(k=>`<div class="card" data-act="kbItem" data-id="${k.id}"><b class="t wrap">${esc(k.title)}</b><div class="muted">${esc(k.kind||'')}${list(k.tags).length?' · '+esc(list(k.tags).join(', ')):''}</div></div>`).join('')}</div>`:`<div class="empty">${q?'Ничего не найдено.':'Материалов пока нет. Добавляйте заметки, ссылки на записи встреч, презентации и кейсы.'}</div>`}</div>`;
 },
 kbItem(id){
  const k=Store.get('kb',id);if(!k)return null;const u=safeUrl(k.url);
  return hdr(k.kind||'Материал','kb')+`<div class="body"><h2 class="serif etitle wrap">${esc(k.title)}</h2><div class="mb">${tagList(k.tags)}</div>
  ${u?`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Открыть ссылку</a>`:''}
  ${k.text?`<div class="card mt"><p class="wrap pre">${esc(k.text)}</p></div>`:''}
  <button class="btn ghost" data-act="editKb" data-id="${id}">Редактировать</button></div>`;
 },
 invites(){
  const l=Store.list('invites').sort((a,b)=>b.createdAt-a.createdAt);
  return hdr('Приглашения гостей')+`<div class="body"><p class="muted mb">Реестр гостей. Код приглашения создаётся случайно; на входе менеджер сверяет его с этим списком.</p>${addBtn('Новое приглашение','newInvite')}
  ${l.length?`<div class="cards">${l.map(i=>`<div class="card"><div class="row between top"><div class="grow"><b class="t">${esc(i.guest)}</b><div class="muted">${i.date?dShort(i.date)+' · ':''}приглашает ${esc(who(i.inviter).name)}</div></div><span class="tag">${esc(i.status)}</span></div>
   <div class="row between mt"><span class="serif code-big">${esc(i.code)}</span><div class="btn-row"><button class="btn sm" data-act="shareInvite" data-id="${i.id}">Отправить</button><button class="btn sm ghost" data-act="editInvite" data-id="${i.id}">Изменить</button></div></div></div>`).join('')}</div>`:'<div class="empty">Приглашений пока нет.</div>'}</div>`;
 },
 thread(to){
  const tt=threadTitle(to);const msgs=Store.list('messages',m=>m.to===to).sort((a,b)=>a.ts-b.ts);
  return hdr(tt.name,null,null,tt.group?'':`<button class="iconbtn" data-act="profile" data-id="${esc(to)}" aria-label="Профиль">${svgI('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>')}</button>`)+
  `<div class="msgs" id="msgs" role="log">${msgs.map(m=>`<div class="bub ${m.dir==='in'?'in':'out'}">${esc(m.text)}<small>${when(m.ts)}${m.channel?' · '+esc(m.channel):''} <button class="msgdel" data-act="delMsg" data-id="${m.id}" aria-label="Удалить из журнала">✕</button></small></div>`).join('')||'<div class="empty">Сообщений пока нет</div>'}</div>
  <form class="composer col" id="msgForm" autocomplete="off"><textarea id="mi" maxlength="4000" aria-label="Текст сообщения" placeholder="Текст сообщения…" class="short">${esc(COMPOSE_DRAFT)}</textarea>
  <div class="send-row">${channelsFor(to).map(c=>`<button class="btn sm ${c.primary?'':'ghost'}" type="button" data-act="send" data-id="${c.id}">${esc(c.label)}</button>`).join('')}</div></form>`;
 },
 pickRecipient(){
  const ms=members();const gs=Store.list('groups');
  return hdr('Кому написать')+`<div class="body">${ms.length>8?`<input class="search" type="search" placeholder="Найти" aria-label="Найти получателя" data-input="pickFilter" autofocus>`:''}
  <div id="pickList">${gs.map(g=>`<div class="row person-mini" data-act="thread" data-id="${g.id}" data-name="${esc(g.name.toLowerCase())}"><div class="av grp" aria-hidden="true">ФГ</div><b class="t">${esc(g.name)}</b></div>`).join('')}${ms.map(m=>`<div class="row person-mini" data-act="thread" data-id="${m.id}" data-name="${esc(m.name.toLowerCase())}">${av(m.id)}<div class="grow"><b class="t">${esc(m.name)}</b><div class="muted ell">${esc(m.company||'')}</div></div></div>`).join('')||'<div class="empty">Сначала добавьте участников.</div>'}</div></div>`;
 },
 search(){
  return `<header><button class="iconbtn" type="button" data-act="back" aria-label="Назад">${ICON_BACK}</button><input class="search" type="search" id="gs" data-input="gsearch" enterkeyhint="search" autocomplete="off" aria-label="Поиск по всему приложению" placeholder="Люди, события, публикации, бартер…" autofocus></header><div class="body" id="gsr"><div class="empty">Начните вводить запрос</div></div>`;
 },
 notifs(){
  const ns=getNotifs();const seen=NOTIF_SEEN_BEFORE||Store.getMeta('seen',[]);
  return hdr('Уведомления')+`<div class="body">${ns.length?ns.map(n=>`<div class="card ${seen.includes(n.id)?'':'unseen'}" data-act="${n.act}" data-id="${esc(n.arg||'')}">${esc(n.t)}</div>`).join(''):'<div class="empty">Новых уведомлений нет. Здесь появляются дни рождения участников, ближайшие мероприятия и напоминания о резервной копии.</div>'}</div>`;
 },
 editProfile(){
  const P=profile();
  const fields=PROFILE_FIELDS;
  return hdr('Мой профиль')+`<form class="body" id="profileForm" novalidate>${formHTML(fields,P)}<button class="btn" type="submit">Сохранить</button></form>`;
 },
 settings(){
  return hdr('Настройки клуба')+`<form class="body" id="settingsForm" novalidate>${formHTML(SETTINGS_FIELDS,settings())}<button class="btn" type="submit">Сохранить</button></form>`;
 },
 myCard(){
  const P=profile();if(!P.name)return hdr('Моя визитка')+`<div class="body"><div class="empty">Сначала заполните профиль: имя, телефон, почту.</div><button class="btn" data-act="editProfile">Заполнить профиль</button></div>`;
  let svg='';try{svg=qrSVG(vcard(P))}catch(e){svg='<div class="muted">Слишком много данных для QR-кода. Сократите поля профиля.</div>'}
  return hdr('Моя визитка')+`<div class="body center"><p class="muted mb">Наведите камеру телефона: контакт сохранится в адресную книгу.</p><div class="qrbox" role="img" aria-label="QR-код с вашими контактами">${svg}</div>
  <h2 class="serif pname">${esc(P.name)}</h2><div class="muted">${esc([P.role,P.company].filter(Boolean).join(', '))}</div>
  <button class="btn mt" data-act="downloadVcf">Скачать визитку (.vcf)</button></div>`;
 },
 data(){
  const counts=Store.COLLECTIONS.map(c=>[c,Store.count(c)]).filter(x=>x[1]);const lb=Store.getMeta('lastBackup',0);
  const names={members:'Участники',events:'Мероприятия',posts:'Публикации',groups:'Группы',barter:'Бартер',lots:'Лоты',offers:'Привилегии',kb:'База знаний',invites:'Приглашения',bookings:'Брони парковки',messages:'Сообщения'};
  return hdr('Данные и резервные копии')+`<div class="body">
  <div class="card">${counts.map(([c,n])=>kv(names[c],num(n))).join('')||'<div class="muted">Данных пока нет</div>'}${kv('Последняя копия',lb?when(lb):'не делалась')}<div id="quota" class="muted mt"></div></div>
  <h3 class="h3">Резервная копия</h3><p class="muted mb">Все данные (кроме ПИН-кода) в одном файле JSON. Храните его в надёжном месте: в нём персональные данные участников.</p>
  <button class="btn" data-act="exportJSON">Сохранить резервную копию</button>
  <button class="btn ghost" data-act="importJSONpick">Восстановить из копии…</button>
  <h3 class="h3">Участники в Excel (CSV)</h3><p class="muted mb">Столбцы: Имя; Статус; Компания; Должность; Отрасль; Город; Телефон; Email; Telegram; ДР; Предлагает; Ищет; Увлечения; Заметки. Первая строка — заголовки.</p>
  <div class="btn-row"><button class="btn ghost" data-act="exportCSV">Выгрузить CSV</button><button class="btn ghost" data-act="importCSVpick">Загрузить CSV</button></div>
  <button class="linkbtn" data-act="csvTemplate">Скачать пустой шаблон CSV</button>
  <h3 class="h3">Демо-данные</h3>${Store.hasDemo()?`<button class="btn ghost" data-act="removeDemo">Удалить демо-данные</button>`:`<button class="btn ghost" data-act="loadDemo">Загрузить демо-данные</button>`}
  <p class="muted mt">Демо-записи помечены и удаляются отдельно, ваши данные не затрагиваются.</p></div>`;
 },
 security(){
  const S=settings();
  return hdr('ПИН-код и блокировка')+`<div class="body">
  <label class="lbl" for="alk">Автоблокировка</label><select class="search" id="alk" data-input="autolock">${[[1,'через 1 минуту'],[5,'через 5 минут'],[15,'через 15 минут'],[60,'через 1 час'],[0,'только вручную']].map(([v,t])=>`<option value="${v}" ${+S.autolock===v?'selected':''}>${t}</option>`).join('')}</select>
  <button class="btn" data-act="changePin">Сменить ПИН-код</button><button class="btn ghost" data-act="lockNow">Заблокировать сейчас</button>
  <div class="card mt"><p class="muted">ПИН-код защищает от случайного доступа: хранится только его «отпечаток» (PBKDF2 с солью), сами данные на устройстве не шифруются. Включите блокировку экрана телефона и делайте резервные копии.</p></div>
  <h3 class="h3">Стереть всё</h3><p class="muted mb">Удалит все данные, ПИН-код и настройки на этом устройстве. Отменить нельзя.</p>
  <button class="btn danger" data-act="wipeAll">Стереть все данные</button></div>`;
 },
 install(){
  const ua=navigator.userAgent,ios=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const steps=ios?['Откройте страницу в Safari.','Нажмите «Поделиться» (квадрат со стрелкой).','Выберите «На экран “Домой”» и нажмите «Добавить».']:/android/i.test(ua)?['В меню браузера (⋮) выберите «Установить приложение» или «Добавить на главный экран».','Подтвердите установку.']:['В адресной строке Chrome, Edge или Яндекс Браузера нажмите значок установки.','Подтвердите установку.'];
  return hdr('Установка')+`<div class="body"><p class="muted mb">После установки у PRIMUS свой значок, полноэкранный режим и работа без интернета.</p>
  ${deferredInstall?'<button class="btn" data-act="doInstall">Установить сейчас</button>':`<div class="card"><ol class="ol">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol></div>`}</div>`;
 },
 help(){
  return hdr('Как пользоваться')+`<div class="body help">
  <div class="card"><b class="t">Где хранятся данные</b><p class="muted">Только на этом устройстве, в памяти браузера. Другие участники их не видят. Чтобы перенести данные на другое устройство, сохраните резервную копию и восстановите её там.</p></div>
  <div class="card"><b class="t">Участники</b><p class="muted">Карточка: контакты, что человек предлагает и ищет, заметки. Кнопка «Написать» откроет Telegram, WhatsApp, SMS или почту и сохранит текст в журнале «Связь».</p></div>
  <div class="card"><b class="t">События</b><p class="muted">Создайте мероприятие, отметьте, кто идёт. При лимите мест лишние попадают в лист ожидания. Кнопка «В календарь» скачает файл .ics, а «Пригласить» отправит текст приглашения.</p></div>
  <div class="card"><b class="t">Бартер и биржа</b><p class="muted">Записывайте предложения участников и свои. «Совпадения» подсказывают пары по ключевым словам. Ставки по лотам записываются вручную, со слов участников.</p></div>
  <div class="card"><b class="t">Безопасность</b><p class="muted">Вход по ПИН-коду, автоблокировка. Если забыли ПИН, данные можно только стереть, поэтому регулярно делайте резервную копию.</p></div></div>`;
 },
};
const PROFILE_FIELDS=[{k:'name',l:'Имя и фамилия',req:1,max:80,ac:'name'},{k:'company',l:'Компания',max:100,ac:'organization'},{k:'role',l:'Должность',max:80},{k:'industry',l:'Отрасль',max:60},{k:'city',l:'Город',max:60},
 {k:'phone',l:'Телефон',t:'tel',max:30,ac:'tel'},{k:'email',l:'Эл. почта',t:'email',max:100,ac:'email'},{k:'telegram',l:'Telegram (ник без @)',max:40},
 {k:'offer',l:'Предлагаю (через запятую)',t:'tags'},{k:'need',l:'Ищу (через запятую)',t:'tags'},
 {k:'status',l:'Статус в клубе',max:60,ph:'Участник, основатель…'},{k:'cardNo',l:'Номер клубной карты',max:20},{k:'validUntil',l:'Участие действует до',t:'date'}];
const SETTINGS_FIELDS=[{k:'clubName',l:'Название клуба',max:60},{k:'managerName',l:'Имя менеджера клуба',max:60},{k:'managerPhone',l:'Телефон менеджера',t:'tel',max:30},
 {k:'parkingPlaces',l:'Мест на парковке (0 — раздел скрыт)',t:'number'},{k:'parkingPrefix',l:'Буква перед номером места',max:3}];
let PK={date:null,sel:null};let COMPOSE_DRAFT='';

/* ---------- бизнес-логика ---------- */
const words=t=>String(t||'').toLowerCase().replace(/[^а-яёa-z0-9 ]/g,' ').split(' ').filter(w=>w.length>4).map(w=>w.slice(0,6));
const overlap=(a,b)=>{const B=new Set(words(b));return words(a).some(w=>B.has(w))};
function barterMatches(){const mine=Store.list('barter',b=>b.owner==='me'&&b.status!=='Закрыто');return Store.list('barter',b=>b.owner!=='me'&&b.status!=='Закрыто'&&mine.some(m=>overlap(b.give,m.want)||overlap(b.want,m.give)))}
function lotCard(l){const bids=l.bids||[];const best=bids.length?(l.side==='sell'?Math.max(...bids.map(b=>b.price)):Math.min(...bids.map(b=>b.price))):null;
  return `<div class="card ${l.status!=='Активен'?'past':''}" data-act="lot" data-id="${l.id}"><div class="row between"><span class="side ${l.side}">${l.side==='sell'?'ПРОДАЖА':'ПОКУПКА'}</span><span class="muted">${esc(l.cat)}${l.status!=='Активен'?' · '+esc(l.status):''}</span></div>
  <div class="ev-t wrap">${esc(l.product)}</div><div class="muted wrap">${num(l.vol)} ${esc(l.unit)}${l.basis?' · '+esc(l.basis):''}</div>
  <div class="row between mt wrapflex"><span class="lot-price">${num(l.price)} ₽/${esc(l.unit)}</span><span class="muted">${bids.length?`${bids.length} ${plural(bids.length,'ставка','ставки','ставок')} · лучшая ${num(best)}`:'ставок нет'}</span></div>
  <div class="muted">${esc(who(l.owner).name)} · сумма ≈ ${rub(l.price*l.vol)}</div></div>`}
function getNotifs(){
  const n=[];
  bdays(7).forEach(b=>n.push({id:'bd'+b.m.id+'-'+addDays(today(),b.days),t:`День рождения: ${b.m.name} (${daysWord(b.days)})`,act:'profile',arg:b.m.id}));
  Store.list('events',e=>e.meGoing&&e.date>=today()&&daysUntil(e.date)<=3).forEach(e=>n.push({id:'ev'+e.id+e.date,t:`Вы идёте: «${e.title}» ${daysWord(daysUntil(e.date))}${e.time?' в '+e.time:''}`,act:'event',arg:e.id}));
  Store.list('events',e=>e.meGoing&&e.date<today()&&!e.rating&&daysUntil(e.date)>-30).forEach(e=>n.push({id:'rate'+e.id,t:`Запишите итоги мероприятия «${e.title}»`,act:'rate',arg:e.id}));
  Store.list('invites',i=>i.status==='Выдано'&&i.date===today()).forEach(i=>n.push({id:'inv'+i.id,t:`Сегодня гость: ${i.guest} (код ${i.code})`,act:'invites'}));
  const lb=Store.getMeta('lastBackup',0);const cnt=Store.count('members',m=>!m.demo);
  if(cnt>=3&&(!lb||Date.now()-lb>14*864e5))n.push({id:'bk'+Math.floor(Date.now()/(7*864e5)),t:'Пора сохранить резервную копию данных',act:'data'});
  return n;
}
function channelsFor(to){
  const g=Store.get('groups',to);const c=[];
  if(g){if(safeUrl(g.chatUrl))c.push({id:'grp',label:'В чат группы',primary:1})}
  else{const m=Store.get('members',to)||{};
    if(tgName(m.telegram))c.push({id:'tg',label:'Telegram',primary:1});
    if(phoneNorm(m.phone)){c.push({id:'wa',label:'WhatsApp'});c.push({id:'sms',label:'SMS'})}
    if(m.email)c.push({id:'mail',label:'Почта'});}
  if(navigator.share)c.push({id:'share',label:'Поделиться…'});
  c.push({id:'copy',label:'Скопировать'});c.push({id:'log',label:'Только записать'});c.push({id:'in',label:'Записать ответ'});
  if(!c.some(x=>x.primary))c[0].primary=1;return c;
}
async function sendMsg(ch){
  const to=cur&&cur.arg;const t=$('#mi').value.trim();if(!t)return toast('Напишите текст');
  const g=Store.get('groups',to),m=Store.get('members',to)||{};const enc=encodeURIComponent(t);
  const names={tg:'Telegram',wa:'WhatsApp',sms:'SMS',mail:'Почта',share:'Поделиться',copy:'Копия',log:'',grp:'Чат группы',in:''};
  try{
    if(ch==='tg'){await copyText(t,'Текст скопирован. Вставьте его в чат Telegram');openExternal('https://t.me/'+tgName(m.telegram))}
    else if(ch==='wa')openExternal('https://wa.me/'+phoneNorm(m.phone)+'?text='+enc);
    else if(ch==='sms')openExternal('sms:+'+phoneNorm(m.phone)+'?&body='+enc);
    else if(ch==='mail')openExternal('mailto:'+encodeURIComponent(m.email)+'?subject='+encodeURIComponent(settings().clubName||'PRIMUS')+'&body='+enc);
    else if(ch==='grp'){await copyText(t,'Текст скопирован. Вставьте его в чат группы');openExternal(safeUrl(g.chatUrl))}
    else if(ch==='share'){await navigator.share({text:t})}
    else if(ch==='copy')await copyText(t);
  }catch(e){if(e&&e.name==='AbortError')return;toast('Не удалось открыть приложение для отправки')}
  Store.save('messages',{to,toType:g?'group':'member',dir:ch==='in'?'in':'out',channel:names[ch]||'',text:t,ts:Date.now()});
  COMPOSE_DRAFT='';show('thread',to,{keepScroll:false});scrollMsgs();
}
const scrollMsgs=()=>setTimeout(()=>{const x=$('#msgs');if(x)x.scrollTop=x.scrollHeight},30);
function openThread(to,draft=''){COMPOSE_DRAFT=draft;show('thread',to,{edit:true});scrollMsgs()}
function vcard(P){const e=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');const ph=phoneNorm(P.phone),tg=tgName(P.telegram);
  return ['BEGIN:VCARD','VERSION:3.0','FN:'+e(P.name),'N:'+e(P.name.split(' ').slice(1).join(' '))+';'+e(P.name.split(' ')[0])+';;;',P.company?'ORG:'+e(P.company):'',P.role?'TITLE:'+e(P.role):'',ph?'TEL;TYPE=CELL:+'+ph:'',P.email?'EMAIL:'+e(P.email):'',tg?'URL:https://t.me/'+tg:'','END:VCARD'].filter(Boolean).join('\r\n')}
function qrSVG(text){qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];const q=qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let p='';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))p+=`M${c+4} ${r+4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n+8} ${n+8}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#111"/></svg>`}
function icsFor(e){const f=s=>String(s||'').replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');const d=e.date.replace(/-/g,'');
  const t=e.time?e.time.replace(':','')+'00':null;const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  let end;if(t){const dt=new Date(e.date+'T'+e.time+':00');dt.setHours(dt.getHours()+2);end=isoOf(dt).replace(/-/g,'')+'T'+pad(dt.getHours())+pad(dt.getMinutes())+'00'}
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PRIMUS//RU','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+e.id+'@primus.local','DTSTAMP:'+stamp,
   t?'DTSTART:'+d+'T'+t:'DTSTART;VALUE=DATE:'+d,t?'DTEND:'+end:'DTEND;VALUE=DATE:'+addDays(e.date,1).replace(/-/g,''),'SUMMARY:'+f(e.title),e.place?'LOCATION:'+f(e.place):'',e.description?'DESCRIPTION:'+f(e.description):'','END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n')}
function eventText(e){return `Приглашение: ${e.title}\n${dFull(e.date)}${e.time?', '+e.time:''}${e.place?'\n'+e.place:''}${e.description?'\n\n'+e.description:''}`}
const inviteCode=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return String(100000+a[0]%900000)};

/* CSV */
const CSV_COLS=[['name','Имя'],['status','Статус'],['company','Компания'],['role','Должность'],['industry','Отрасль'],['city','Город'],['phone','Телефон'],['email','Email'],['telegram','Telegram'],['bday','ДР'],['offer','Предлагает'],['need','Ищет'],['hobby','Увлечения'],['notes','Заметки']];
function csvCell(v){v=Array.isArray(v)?v.join(', '):String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[";\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}
function membersCSV(rows){return '\ufeff'+[CSV_COLS.map(c=>c[1]).join(';'),...rows.map(m=>CSV_COLS.map(([k])=>csvCell(m[k])).join(';'))].join('\r\n')}
function parseCSV(text){text=text.replace(/^\ufeff/,'');const first=text.split(/\r?\n/)[0]||'';const sep=(first.match(/;/g)||[]).length>=(first.match(/,/g)||[]).length?';':',';
  const rows=[];let row=[],f='',q=false;for(let i=0;i<text.length;i++){const ch=text[i];
   if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
   else if(ch==='"')q=true;else if(ch===sep){row.push(f);f=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=ch}
  if(f||row.length){row.push(f);rows.push(row)}return rows.filter(r=>r.some(c=>c.trim()))}
function importMembersCSV(text){
  const rows=parseCSV(text);if(rows.length<2)throw new Error('В файле нет строк с участниками');
  const head=rows[0].map(h=>h.trim().toLowerCase());const idx={};
  const alias={name:['имя','фио','имя и фамилия','name'],status:['статус'],company:['компания','организация'],role:['должность'],industry:['отрасль'],city:['город'],phone:['телефон','phone'],email:['email','e-mail','почта'],telegram:['telegram','телеграм'],bday:['др','день рождения'],offer:['предлагает'],need:['ищет'],hobby:['увлечения','хобби'],notes:['заметки','примечание']};
  for(const k in alias){const i=head.findIndex(h=>alias[k].includes(h));if(i>=0)idx[k]=i}
  if(idx.name==null)throw new Error('Не найден столбец «Имя»');
  const exist=new Map(Store.list('members').map(m=>[m.name.trim().toLowerCase(),m]));let add=0,upd=0;
  rows.slice(1).forEach(r=>{const o={};for(const k in idx){let v=(r[idx[k]]||'').trim().replace(/^'(?=[=+\-@])/,'');if(['offer','need','hobby'].includes(k))v=list(v);if(k==='telegram')v=tgName(v);if(v&&(!Array.isArray(v)||v.length))o[k]=v}
   if(!o.name)return;o.name=o.name.slice(0,80);const ex=exist.get(o.name.toLowerCase());if(ex){Store.save('members',Object.assign({id:ex.id},o));upd++}else{Store.save('members',Object.assign({status:'Участник'},o));add++}});
  return {add,upd};
}

/* ---------- действия (делегирование по data-act) ---------- */
const split=id=>String(id).split('|');
const ACT={
 back:goBack,
 tab:id=>setTab(id),
 search:()=>show('search'),notifs:()=>{NOTIF_SEEN_BEFORE=Store.getMeta('seen',[]);show('notifs');Store.setMeta('seen',[...new Set([...NOTIF_SEEN_BEFORE,...getNotifs().map(n=>n.id)])].slice(-200));updBadges()},
 profile:id=>show('profile',id),event:id=>show('event',id),post:id=>show('post',id),
 barter:()=>show('barter'),barterItem:id=>show('barterItem',id),exchange:()=>show('exchange'),lot:id=>show('lot',id),
 groups:()=>show('groups'),group:id=>show('group',id),parking:()=>{PK={date:null,sel:null};show('parking')},parkingOn:id=>{PK={date:id,sel:null};show('parking',id)},
 offers:()=>show('offers'),kb:()=>show('kb'),kbItem:id=>show('kbItem',id),invites:()=>show('invites'),
 thread:id=>openThread(id),pickRecipient:()=>show('pickRecipient'),compose:id=>openThread(id),
 myCard:()=>show('myCard'),data:()=>show('data'),security:()=>show('security'),install:()=>show('install'),help:()=>show('help'),
 settings:()=>show('settings',null,{edit:true}),editProfile:()=>show('editProfile',null,{edit:true}),
 rate:id=>{RATE=0;show('rate',id,{edit:true})},evPeople:id=>show('evPeople',id,{edit:true}),
 newMember:()=>openEditor('members',null,{defaults:{status:'Участник'},after:d=>show('profile',d.id)}),
 editMember:id=>openEditor('members',id,{back:{to:'profile',arg:id},after:d=>show('profile',d.id)}),
 newEvent:()=>openEditor('events',null,{defaults:{date:addDays(today(),7),type:'Завтрак',meGoing:true,attendeeIds:[],waitIds:[]},after:d=>show('event',d.id)}),
 newEventFor:id=>openEditor('events',null,{defaults:{date:addDays(today(),7),type:'Форум',groupId:id,meGoing:true,attendeeIds:(Store.get('groups',id)||{}).memberIds||[],waitIds:[],title:'Встреча: '+((Store.get('groups',id)||{}).name||'')},back:{to:'group',arg:id},after:d=>show('event',d.id)}),
 editEvent:id=>openEditor('events',id,{back:{to:'event',arg:id},after:d=>show('event',d.id)}),
 newPost:()=>openEditor('posts',null,{defaults:{author:'me',tag:'#новость',comments:[]},after:()=>closeSheet()}),
 editPost:id=>openEditor('posts',id,{after:d=>show('post',d.id)}),
 newBarter:()=>openEditor('barter',null,{defaults:{owner:'me',status:'Открыто',city:profile().city||''},back:{to:'barter'},after:d=>{toast(barterMatches().length?'Размещено · есть совпадения':'Размещено');show('barter')}}),
 editBarter:id=>openEditor('barter',id,{back:{to:'barterItem',arg:id},after:d=>show('barterItem',d.id)}),
 newLot:()=>openEditor('lots',null,{defaults:{side:'sell',owner:'me',status:'Активен',bids:[]},back:{to:'exchange'},after:d=>show('lot',d.id)}),
 editLot:id=>openEditor('lots',id,{back:{to:'lot',arg:id},after:d=>show('lot',d.id)}),
 newGroup:()=>openEditor('groups',null,{defaults:{memberIds:[],requests:[]},back:{to:'groups'},after:d=>show('group',d.id)}),
 editGroup:id=>openEditor('groups',id,{back:{to:'group',arg:id},after:d=>show('group',d.id)}),
 newOffer:()=>openEditor('offers',null,{back:{to:'offers'},after:()=>show('offers')}),editOffer:id=>openEditor('offers',id,{back:{to:'offers'},after:()=>show('offers')}),
 newKb:()=>openEditor('kb',null,{defaults:{kind:'Заметка'},back:{to:'kb'},after:d=>show('kbItem',d.id)}),editKb:id=>openEditor('kb',id,{back:{to:'kbItem',arg:id},after:d=>show('kbItem',d.id)}),
 newInvite:()=>openEditor('invites',null,{defaults:{inviter:'me',status:'Выдано',date:addDays(today(),1)},back:{to:'invites'},after:()=>show('invites')}),
 editInvite:id=>openEditor('invites',id,{back:{to:'invites'},after:()=>show('invites')}),
 async edDelete(){const {coll,id}=ED;if(!await ask('Удалить запись? Отменить нельзя.','Удалить',true))return;
   if(coll==='members'){Store.list('events').forEach(e=>{if((e.attendeeIds||[]).includes(id)||(e.waitIds||[]).includes(id))Store.save('events',{id:e.id,attendeeIds:(e.attendeeIds||[]).filter(x=>x!==id),waitIds:(e.waitIds||[]).filter(x=>x!==id)})});
     Store.list('groups').forEach(g=>{if((g.memberIds||[]).includes(id))Store.save('groups',{id:g.id,memberIds:g.memberIds.filter(x=>x!==id)})})}
   if(coll==='groups')Store.removeWhere('messages',m=>m.to===id);
   Store.remove(coll,id);toast('Удалено');const b=ED.back;const back={members:'',events:'',posts:'',barter:'barter',lots:'exchange',groups:'groups',offers:'offers',kb:'kb',invites:'invites'}[coll];
   if(back)show(back);else closeSheet();},
 favToggle:id=>{const m=Store.get('members',id);Store.save('members',{id,fav:!m.fav});toast(m.fav?'Убрано из избранного':'Добавлено в избранное')},
 meGoing:id=>{const e=Store.get('events',id);Store.save('events',{id,meGoing:!e.meGoing});toast(e.meGoing?'Отметка снята':'Вы в списке')},
 promoteWait:v=>{const[id,m]=split(v);const e=Store.get('events',id);Store.save('events',{id,waitIds:(e.waitIds||[]).filter(x=>x!==m),attendeeIds:[...(e.attendeeIds||[]),m]})},
 star:v=>{RATE=+v;$$('#sheet .stars button').forEach(x=>{const on=+x.dataset.id<=RATE;x.classList.toggle('on',on);x.setAttribute('aria-checked',+x.dataset.id===RATE)})},
 ics:id=>{const e=Store.get('events',id);download(('primus-'+e.date+'.ics'),icsFor(e),'text/calendar');toast('Файл календаря сохранён')},
 shareEvent:async id=>{const t=eventText(Store.get('events',id));if(navigator.share){try{await navigator.share({text:t})}catch(e){}}else copyText(t,'Текст приглашения скопирован')},
 pinPost:id=>{const p=Store.get('posts',id);Store.save('posts',{id,pinned:!p.pinned})},
 sharePost:async id=>{const p=Store.get('posts',id);const t=who(p.author).name+': '+p.text;if(navigator.share){try{await navigator.share({text:t})}catch(e){}}else copyText(t,'Текст скопирован')},
 delComment:async v=>{const[id,c]=split(v);if(!await ask('Удалить комментарий?','Удалить',true))return;const p=Store.get('posts',id);Store.save('posts',{id,comments:(p.comments||[]).filter(x=>x.id!==c)})},
 congrats:id=>openThread(id,'С днём рождения! Здоровья, сил и сильных решений!'),
 feedTag:v=>{F.feedTag=v;render()},evWhen:v=>{F.evWhen=v;render()},evType:v=>{F.evType=v;render()},pplF:v=>{F.pplF=v;render()},
 bxSide:v=>{F.bxSide=v;show('barter',null,{keepScroll:true})},bxCat:v=>{F.bxCat=v;show('barter',null,{keepScroll:true})},
 exSide:v=>{F.exSide=v;show('exchange',null,{keepScroll:true})},exCat:v=>{F.exCat=v;show('exchange',null,{keepScroll:true})},
 proposeBarter:id=>{const b=Store.get('barter',id);const m=Store.get('barter',$('#bxMine').value);const dop=toNum($('#bxDop').value);
   openThread(b.owner,`Предлагаю бартер: ваше «${b.give}» в обмен на ${m?'«'+m.give+'» (оценка '+rub(m.value)+')':'наши товары или услуги'}${dop?', доплата '+rub(dop):''}. Обсудим?`);toast('Проверьте текст и выберите, как отправить')},
 barterStatus:id=>{const b=Store.get('barter',id);Store.save('barter',{id,status:b.status==='Закрыто'?'Открыто':'Закрыто'})},
 delBid:async v=>{const[id,b]=split(v);if(!await ask('Удалить ставку?','Удалить',true))return;const l=Store.get('lots',id);Store.save('lots',{id,bids:(l.bids||[]).filter(x=>x.id!==b)})},
 acceptLot:id=>{const l=Store.get('lots',id);openThread(l.owner,`Готовы ${l.side==='sell'?'купить':'поставить'} «${l.product}» ${num(l.vol)} ${l.unit} по ${num(l.price)} ₽/${l.unit}${l.basis?', базис '+l.basis:''}. Направьте, пожалуйста, проект договора.`)},
 reqStatus:v=>{const[id,r]=split(v);const g=Store.get('groups',id);Store.save('groups',{id,requests:(g.requests||[]).map(x=>x.id===r?Object.assign({},x,{status:x.status==='Разобран'?'Ждёт разбора':'Разобран'}):x)})},
 pkSel:p=>{PK.sel=p;show('parking',PK.date,{keepScroll:true})},
 pkBusy:p=>{const b=Store.list('bookings',x=>x.date===PK.date&&x.place===p)[0];toast(`${p} занято: ${b?who(b.who).name:''}`)},
 pkBook:()=>{if(!PK.sel)return toast('Выберите свободное место');const w=$('#pkW').value;
   if(Store.list('bookings',b=>b.date===PK.date&&b.who===w).length)return toast('На эту дату у этого человека уже есть место');
   Store.save('bookings',{date:PK.date,place:PK.sel,who:w});toast(`Место ${PK.sel} на ${dShort(PK.date)} забронировано`);PK.sel=null;show('parking',PK.date)},
 pkCancel:async id=>{if(!await ask('Отменить бронь?','Отменить бронь'))return;Store.remove('bookings',id)},
 copy:v=>copyText(v,'Скопировано: '+v),
 shareInvite:async id=>{const i=Store.get('invites',id);const e=i.eventId&&Store.get('events',i.eventId);
   const t=`${i.guest}, приглашаем вас в клуб ${settings().clubName||'PRIMUS'}${e?` на мероприятие «${e.title}», ${dFull(e.date)}${e.time?' в '+e.time:''}${e.place?', '+e.place:''}`:i.date?', '+dFull(i.date):''}.\nКод приглашения: ${i.code}. Назовите его на входе.`;
   if(navigator.share){try{await navigator.share({text:t})}catch(e){}}else copyText(t,'Текст приглашения скопирован')},
 send:ch=>sendMsg(ch),
 delMsg:async id=>{if(!await ask('Удалить сообщение из журнала? У получателя оно останется.','Удалить',true))return;Store.remove('messages',id)},
 downloadVcf:()=>download('vizitka.vcf',vcard(profile()),'text/vcard'),
 exportJSON:()=>{const d=Store.exportAll();download('primus-backup-'+today()+'.json',JSON.stringify(d,null,1),'application/json');if(!window.PRIMUS_NATIVE){Store.setMeta('lastBackup',Date.now());toast('Резервная копия сохранена в «Загрузки»');render()}},
 importJSONpick:()=>{$('#fileJSON').value='';$('#fileJSON').click()},
 importCSVpick:()=>{$('#fileCSV').value='';$('#fileCSV').click()},
 exportCSV:()=>{download('primus-uchastniki-'+today()+'.csv',membersCSV(members()),'text/csv');toast('Таблица участников сохранена')},
 csvTemplate:()=>download('primus-shablon.csv',membersCSV([]),'text/csv'),
 loadDemo:async()=>{if(Store.hasDemo())return toast('Демо-данные уже загружены');loadDemoData();toast('Демо-данные загружены');if(sheetOpen)closeSheet();tab='feed';render()},
 removeDemo:async()=>{if(!await ask('Удалить все демо-записи? Ваши данные останутся.','Удалить демо',true))return;Store.removeDemo();toast('Демо-данные удалены');if(sheetOpen&&cur&&cur.view==='data')show('data');render()},
 doInstall:async()=>{if(!deferredInstall)return;deferredInstall.prompt();try{await deferredInstall.userChoice}catch(e){}deferredInstall=null;closeSheet();render()},
 lockNow:()=>lock(),changePin:()=>{if(sheetOpen)closeSheet();Lock.start('change')},
 wipeAll:async()=>{if(!await ask('Стереть ВСЕ данные на этом устройстве? Сначала сохраните резервную копию, если она нужна.','Стереть всё',true))return;if(!await ask('Точно стереть? Отменить нельзя.','Да, стереть',true))return;await wipeEverything()},
 updateApp:()=>{if(waitingSW)waitingSW.postMessage('SKIP_WAITING')},
};
let NOTIF_SEEN_BEFORE=null,RATE=0,deferredInstall=null,waitingSW=null;
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el)return;if(el.closest('[inert]'))return;
  const fn=ACT[el.dataset.act];if(!fn)return;if(el.tagName==='A')return;e.preventDefault();
  try{const r=fn(el.dataset.id,el,e);if(r&&r.catch)r.catch(err=>{console.error(err);toast('Ошибка: '+err.message)})}catch(err){console.error(err);toast('Ошибка: '+err.message)}
});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-act]:not(button):not(a):not(input):not(select):not(textarea)')){e.preventDefault();e.target.click()}});
function enhance(root){root.querySelectorAll('[data-act]:not(button):not(a):not(input):not(select):not(textarea):not([role])').forEach(e=>{e.setAttribute('role','button');e.tabIndex=0})}
new MutationObserver(()=>enhance($('#app'))).observe($('#app'),{childList:true,subtree:true});

/* ввод в полях поиска */
document.addEventListener('input',e=>{
  const k=e.target.dataset&&e.target.dataset.input;if(!k)return;const v=e.target.value;
  if(['evQ','pplQ','msgQ'].includes(k)){F[k]=v;render()}
  else if(k==='kbQ'){F.kbQ=v;show('kb',null,{keepScroll:true});const i=$('#sheet [data-input=kbQ]');if(i){i.focus();i.setSelectionRange(v.length,v.length)}}
  else if(k==='mselFilter'){const q=v.toLowerCase();e.target.closest('fieldset').querySelectorAll('.msel-i').forEach(l=>l.hidden=!l.dataset.name.includes(q))}
  else if(k==='pickFilter'){const q=v.toLowerCase();$$('#pickList [data-name]').forEach(l=>l.hidden=!l.dataset.name.includes(q))}
  else if(k==='gsearch')globalSearch(v);
});
document.addEventListener('change',e=>{
  const k=e.target.dataset&&e.target.dataset.input;
  if(k==='pkDate'&&e.target.value){PK.date=e.target.value;PK.sel=null;show('parking',PK.date,{keepScroll:true})}
  if(k==='autolock'){Store.setMeta('settings',Object.assign({},Store.getMeta('settings',{}),{autolock:+e.target.value}));toast('Сохранено')}
});
function globalSearch(v){
  const q=v.toLowerCase().trim();const box=$('#gsr');if(!q){box.innerHTML='<div class="empty">Начните вводить запрос</div>';return}
  const has=(...a)=>a.flat().join(' ').toLowerCase().includes(q);
  const sec=(t,arr,f)=>arr.length?`<h3 class="h3">${t} · ${arr.length}</h3>`+arr.slice(0,20).map(f).join(''):'';
  const h=sec('Участники',Store.list('members',m=>has(m.name,m.company,m.industry,m.city,list(m.offer),list(m.need),m.notes||'')),m=>personCard(m))+
   sec('Мероприятия',Store.list('events',e=>has(e.title,e.place||'',e.description||'')),evCard)+
   sec('Публикации',Store.list('posts',p=>has(p.text,p.tag||'')),p=>`<div class="card wrap" data-act="post" data-id="${p.id}">${esc(p.text.slice(0,140))}${p.text.length>140?'…':''}</div>`)+
   sec('Бартер',Store.list('barter',b=>has(b.give,b.want)),b=>`<div class="card" data-act="barterItem" data-id="${b.id}"><b class="t wrap">${esc(b.give)}</b><div class="muted">⇄ ${esc(b.want)}</div></div>`)+
   sec('Биржа',Store.list('lots',l=>has(l.product,l.cat,l.basis||'')),lotCard)+
   sec('База знаний',Store.list('kb',k=>has(k.title,k.text||'',list(k.tags))),k=>`<div class="card" data-act="kbItem" data-id="${k.id}"><b class="t">${esc(k.title)}</b></div>`)+
   sec('Группы',Store.list('groups',g=>has(g.name,g.description||'')),g=>`<div class="card" data-act="group" data-id="${g.id}"><b class="t">${esc(g.name)}</b></div>`);
  box.innerHTML=h||'<div class="empty">Ничего не найдено</div>';
}

/* отправка форм */
document.addEventListener('submit',e=>{
  const f=e.target;e.preventDefault();
  try{
  if(f.id==='edForm'){const sc=SCHEMAS[ED.coll];const r=readForm(sc.fields);if(r.error)return;
    let v=r.values;if(!ED.id)v=Object.assign({},ED.defaults,v);
    if(ED.coll==='invites'&&!ED.id)v.code=inviteCode();
    if(ED.coll==='events'&&v.capacity==='')v.capacity=0;
    const d=Store.save(ED.coll,Object.assign(ED.id?{id:ED.id}:{},v));toast('Сохранено');ED.after?ED.after(d):closeSheet();}
  else if(f.id==='profileForm'){const r=readForm(PROFILE_FIELDS);if(r.error)return;Store.setMeta('profile',Object.assign({},profile(),r.values));toast('Профиль сохранён');closeSheet();render()}
  else if(f.id==='settingsForm'){const r=readForm(SETTINGS_FIELDS);if(r.error)return;const v=r.values;v.parkingPlaces=Math.min(200,Math.floor(+v.parkingPlaces||0));Store.setMeta('settings',Object.assign({},Store.getMeta('settings',{}),v));toast('Настройки сохранены');closeSheet();render()}
  else if(f.id==='evPeopleForm'){const id=cur.arg;const e2=Store.get('events',id);const sel=[...f.querySelectorAll('input[name=att]:checked')].map(i=>i.value);
    const keepOrder=[...(e2.attendeeIds||[]).filter(x=>sel.includes(x)),...(e2.waitIds||[]).filter(x=>sel.includes(x)),...sel.filter(x=>!(e2.attendeeIds||[]).includes(x)&&!(e2.waitIds||[]).includes(x))];
    const cap=e2.capacity?Math.max(0,e2.capacity-(e2.meGoing?1:0)):Infinity;const att=keepOrder.slice(0,cap),wait=keepOrder.slice(cap);
    Store.save('events',{id,attendeeIds:att,waitIds:wait});toast(wait.length?`Сохранено · в листе ожидания: ${wait.length}`:'Сохранено');show('event',id)}
  else if(f.id==='rateForm'){if(!RATE)return toast('Поставьте оценку');Store.save('events',{id:cur.arg,rating:{score:RATE,text:$('#rtT').value.trim(),ts:Date.now()}});toast('Итоги сохранены');show('event',cur.arg)}
  else if(f.id==='cmForm'){const t=$('#cmT').value.trim();if(!t)return toast('Напишите комментарий');const p=Store.get('posts',cur.arg);Store.save('posts',{id:p.id,comments:[...(p.comments||[]),{id:Store.uid(),author:$('#cmWho').value,text:t,ts:Date.now()}]});toast('Комментарий добавлен');show('post',p.id,{keepScroll:true})}
  else if(f.id==='bidForm'){const l=Store.get('lots',cur.arg);const p=toNum($('#bP').value),v=toNum($('#bV').value),w=$('#bW').value;if(!w)return toast('Сначала добавьте участников');if(!p||!v)return toast('Укажите цену и объём');if(v>l.vol)return toast('Объём больше, чем в лоте');
    Store.save('lots',{id:l.id,bids:[...(l.bids||[]).filter(b=>b.who!==w),{id:Store.uid(),who:w,price:p,vol:v,ts:Date.now()}]});toast('Ставка записана');show('lot',l.id,{keepScroll:true})}
  else if(f.id==='reqForm'){const t=$('#rqT').value.trim();if(!t)return toast('Укажите тему запроса');const g=Store.get('groups',cur.arg);Store.save('groups',{id:g.id,requests:[...(g.requests||[]),{id:Store.uid(),who:$('#rqW').value,topic:t,status:'Ждёт разбора',ts:Date.now()}]});toast('Запрос добавлен');show('group',g.id,{keepScroll:true})}
  else if(f.id==='msgForm'){sendMsg(channelsFor(cur.arg).find(c=>c.primary).id)}
  }catch(err){console.error(err);toast('Ошибка: '+err.message)}
});

/* файлы: импорт */
$('#fileJSON').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;
  if(file.size>30*1024*1024)return toast('Файл слишком большой');
  let obj;try{obj=JSON.parse(await file.text())}catch(_){return toast('Файл повреждён или это не JSON')}
  const err=Store.validateBackup(obj);if(err)return toast(err);
  const n=Store.COLLECTIONS.reduce((a,c)=>a+((obj.data[c]||[]).length),0);
  const replace=Store.isEmpty()||await ask(`В копии ${n} записей от ${new Date(obj.exportedAt).toLocaleString('ru-RU')}. Заменить текущие данные копией? «Отмена» — объединить с текущими.`,'Заменить',true);
  try{await Store.importAll(obj,replace?'replace':'merge');toast(replace?'Данные восстановлены':'Данные объединены');if(sheetOpen)closeSheet();if(onboardingImport){onboardingImport=false;finishOnboarding()}else render()}catch(x){toast('Не удалось восстановить: '+x.message)}
});
$('#fileCSV').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;
  try{let text=await file.text();if(/�/.test(text.slice(0,500))){const buf=await file.arrayBuffer();text=new TextDecoder('windows-1251').decode(buf)}
   const r=importMembersCSV(text);toast(`Добавлено: ${r.add}, обновлено: ${r.upd}`);if(sheetOpen)closeSheet();tab='people';render()}catch(x){toast('CSV: '+x.message)}
});

/* ---------- ПИН-код, блокировка, первый запуск ---------- */
let locked=true,onboardingImport=false;
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function pinHash(pin,saltB64,iter){
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);
  return b64(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unb64(saltB64),iterations:iter},key,256));
}
async function setPin(pin){const salt=new Uint8Array(16);crypto.getRandomValues(salt);const s=b64(salt),iter=210000;await Store.setMeta('auth',{salt:s,iter,hash:await pinHash(pin,s,iter),fails:0,until:0,v:1})}
function eqConst(a,b){if(a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}
const Lock={mode:null,step:null,first:null,
  el:()=>$('#lock'),
  start(mode){this.mode=mode;this.first=null;
    if(!(self.crypto&&crypto.subtle)){this.el().classList.remove('hide');this.el().querySelector('.in').innerHTML=`<h1 class="serif">PRIMUS</h1><p class="errmsg">Для защиты ПИН-кодом приложение нужно открыть по защищённому адресу (https://), установить версию для Android (APK) или открыть файл в Chrome.</p>`;return}
    if(mode==='setup')this.step='welcome';else if(mode==='change')this.step='old';else this.step='unlock';
    locked=mode!=='change'||locked;this.show()},
  show(){const L=this.el();L.classList.remove('hide');setInert(true);const c=L.querySelector('.in');const s=this.step;
    const pinField=(lbl,hint)=>`<form id="pinForm" autocomplete="off" novalidate><label class="lbl" for="pin">${lbl}</label>
      <input id="pin" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" minlength="4" autocomplete="off" enterkeyhint="go" aria-describedby="pinErr pinHint" autofocus>
      <div class="muted" id="pinHint">${hint||''}</div><div class="errmsg" id="pinErr" role="alert"></div><button class="btn" type="submit">Продолжить</button></form>`;
    let h=`<div class="kicker">Закрытый клуб собственников</div><h1 class="serif">${esc(settings().clubName||'PRIMUS')}</h1>`;
    if(s==='welcome')h+=`<p class="lead">Рабочее приложение клуба: участники, мероприятия, бартер, биржа, форум-группы и журнал общения.</p>
      <ul class="feat"><li>Данные хранятся только на этом устройстве и работают без интернета.</li><li>Вход защищён вашим ПИН-кодом.</li><li>Резервная копия в один файл: можно перенести на другое устройство.</li></ul>
      <button class="btn" data-lock="toPin">Начать</button><button class="btn ghost" data-lock="restore">Восстановить из резервной копии</button>`;
    else if(s==='pin1')h+=`<p class="lead">Придумайте ПИН-код из 4–6 цифр. Он понадобится при каждом входе.</p>`+pinField('Новый ПИН-код','Не используйте 1234, 0000 и дату рождения.');
    else if(s==='pin2')h+=`<p class="lead">Повторите ПИН-код.</p>`+pinField('ПИН-код ещё раз')+`<button class="linkbtn" data-lock="toPin">Ввести заново</button>`;
    else if(s==='profile')h+=`<p class="lead">Как вас подписывать? Это можно изменить позже.</p><form id="obProfile" novalidate><label class="lbl" for="obN">Имя и фамилия</label><input class="search" id="obN" maxlength="80" autocomplete="name" value="${esc(profile().name||'')}" autofocus>
      <label class="lbl" for="obC">Компания</label><input class="search" id="obC" maxlength="100" autocomplete="organization" value="${esc(profile().company||'')}"><button class="btn" type="submit">Далее</button></form>`;
    else if(s==='start')h+=`<p class="lead">Почти готово. С чего начнём?</p><button class="btn" data-lock="clean">Начать с чистого листа</button><button class="btn ghost" data-lock="demo">Загрузить демо-данные</button><p class="muted mt">Демо-данные вымышлены и удаляются одной кнопкой.</p>`;
    else if(s==='unlock')h+=pinField('Введите ПИН-код')+`<button class="linkbtn forgot" data-lock="forgot">Забыли ПИН-код?</button>`;
    else if(s==='old')h+=`<p class="lead">Смена ПИН-кода</p>`+pinField('Текущий ПИН-код')+`<button class="linkbtn" data-lock="cancel">Отмена</button>`;
    c.innerHTML=h;const f=c.querySelector('[autofocus]')||c.querySelector('button');if(f)setTimeout(()=>f.focus(),50);
  },
  async onPin(pin){const err=t=>{$('#pinErr').textContent=t;const p=$('#pin');p.value='';p.focus()};
    if(!/^\d{4,6}$/.test(pin))return err('Нужно от 4 до 6 цифр');
    const s=this.step;
    if(s==='pin1'){if(/^(\d)\1+$/.test(pin)||'0123456789'.includes(pin)||'9876543210'.includes(pin))return err('Слишком простой ПИН-код, выберите другой');this.first=pin;this.step='pin2';return this.show()}
    if(s==='pin2'){if(pin!==this.first){this.step='pin1';this.show();return $('#pinErr').textContent='ПИН-коды не совпали, попробуйте ещё раз'}
      await setPin(pin);this.first=null;if(this.mode==='change'){toast('ПИН-код изменён');return this.done()}this.step='profile';return this.show()}
    const a=Store.getMeta('auth');if(!a)return Lock.start('setup');
    if(a.until&&Date.now()<a.until)return err(`Слишком много попыток. Подождите ${Math.ceil((a.until-Date.now())/1000)} с.`);
    const ok=eqConst(await pinHash(pin,a.salt,a.iter),a.hash);
    if(!ok){const fails=(a.fails||0)+1;const wait=fails>=5?Math.min(15*60,30*2**(fails-5))*1000:0;await Store.setMeta('auth',Object.assign({},a,{fails,until:wait?Date.now()+wait:0}));
      return err(wait?`Неверный ПИН-код. Следующая попытка через ${Math.round(wait/1000)} с.`:`Неверный ПИН-код. Осталось попыток до паузы: ${5-fails}`)}
    await Store.setMeta('auth',Object.assign({},a,{fails:0,until:0}));
    if(s==='old'){this.step='pin1';return this.show()}
    this.done();
  },
  done(){this.el().classList.add('hide');this.el().querySelector('.in').innerHTML='';locked=false;setInert(false);lastActive=Date.now();render();$('#view').focus({preventScroll:true})}
};
function setInert(v){['header.top','#view','#tabs','#sheet'].forEach(s=>{const e=$(s);if(e)e.inert=v?true:(s==='#sheet'?false:sheetOpen)})}
function lock(){if(sheetOpen)closeSheet();locked=true;$('#view').innerHTML='';Lock.start('unlock')}
function finishOnboarding(){if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});Lock.done()}
async function wipeEverything(){await Store.wipe();try{Object.keys(localStorage).filter(k=>k.startsWith('primus')).forEach(k=>localStorage.removeItem(k))}catch(e){}
  if(sheetOpen)closeSheet();await Store.init();toast('Все данные стёрты');tab='feed';renderedTab=null;Lock.start('setup')}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-lock]');if(!b)return;e.preventDefault();const a=b.dataset.lock;
  if(a==='toPin'){Lock.step='pin1';Lock.show()}
  else if(a==='restore'){onboardingImport=true;Lock.step='pin1';Lock.show();toast('Сначала задайте ПИН-код, затем выберите файл копии')}
  else if(a==='clean')finishOnboarding();
  else if(a==='demo'){loadDemoData();finishOnboarding()}
  else if(a==='cancel')Lock.done();
  else if(a==='forgot'){if(!await ask('ПИН-код восстановить нельзя. Можно только стереть все данные на этом устройстве и начать заново (потом восстановить из резервной копии). Стереть?','Стереть всё',true))return;await wipeEverything()}
});
document.addEventListener('submit',async e=>{
  if(e.target.id==='pinForm'){e.preventDefault();const btn=e.target.querySelector('button[type=submit]');btn.disabled=true;try{await Lock.onPin($('#pin').value.trim())}finally{if(btn.isConnected)btn.disabled=false}}
  else if(e.target.id==='obProfile'){e.preventDefault();const n=$('#obN').value.trim(),c=$('#obC').value.trim();if(n||c)await Store.setMeta('profile',Object.assign({},profile(),{name:n,company:c}));
    if(onboardingImport){$('#fileJSON').value='';$('#fileJSON').click();Lock.step='start';Lock.show()}else{Lock.step='start';Lock.show()}}
});
/* автоблокировка */
let lastActive=Date.now(),hiddenAt=0;
['pointerdown','keydown','touchstart'].forEach(t=>addEventListener(t,()=>{lastActive=Date.now()},{passive:true,capture:true}));
const lockMin=()=>+settings().autolock||0;
setInterval(()=>{if(!locked&&lockMin()&&Date.now()-lastActive>lockMin()*6e4)lock()},15000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hiddenAt=Date.now();else if(!locked&&lockMin()&&hiddenAt&&Date.now()-hiddenAt>lockMin()*6e4)lock()});

/* ---------- перерисовка при изменении данных ---------- */
let refreshQueued=false;
Store.subscribe(()=>{if(refreshQueued)return;refreshQueued=true;queueMicrotask(()=>{refreshQueued=false;if(locked)return;render();
  if(sheetOpen&&cur&&!cur.edit&&VIEWS[cur.view]){if(!Store.get||true){const b=$('#sheet .body');const st=b?b.scrollTop:0;const html=VIEWS[cur.view](cur.arg);if(html!=null){$('#sheet').innerHTML=html;const nb=$('#sheet .body');if(nb)nb.scrollTop=st}else closeSheet()}}})});
Store.setErrorHandler(e=>{console.error(e);toast(e&&e.name==='QuotaExceededError'?'Память устройства заполнена: данные не сохранены. Сохраните копию и удалите лишнее.':'Не удалось сохранить данные на устройстве')});

/* ---------- viewport: клавиатура, iOS ---------- */
const vv=window.visualViewport;
function fit(){const h=vv?vv.height:innerHeight;const st=document.documentElement.style;st.setProperty('--app-h',Math.round(h)+'px');st.setProperty('--vv-top',(vv?Math.round(vv.offsetTop):0)+'px');
  const kb=/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'')&&screen.height-h>200&&matchMedia('(pointer:coarse)').matches;document.body.classList.toggle('kb',kb);if(window.scrollY)window.scrollTo(0,0)}
if(vv){vv.addEventListener('resize',fit);vv.addEventListener('scroll',fit)}addEventListener('resize',fit);document.addEventListener('focusin',fit);document.addEventListener('focusout',()=>setTimeout(fit,100));fit();

/* ---------- офлайн, установка, обновления ---------- */
const isStandalone=()=>!!window.PRIMUS_NATIVE||matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function net(){document.body.classList.toggle('is-offline',!navigator.onLine)}addEventListener('online',net);addEventListener('offline',net);net();
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;if(tab==='club')render()});
addEventListener('appinstalled',()=>{deferredInstall=null;toast('Приложение установлено');render()});
function showUpdate(sw){waitingSW=sw;$('#updBar').hidden=false}
if(!window.PRIMUS_NATIVE&&'serviceWorker' in navigator&&(location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname))){
  addEventListener('load',async()=>{try{
    const reg=await navigator.serviceWorker.register('sw.js');
    if(reg.waiting&&navigator.serviceWorker.controller)showUpdate(reg.waiting);
    reg.addEventListener('updatefound',()=>{const n=reg.installing;n&&n.addEventListener('statechange',()=>{if(n.state==='installed'&&navigator.serviceWorker.controller)showUpdate(n)})});
    let reloaded=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloaded||!waitingSW)return;reloaded=true;location.reload()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)reg.update().catch(()=>{})});
  }catch(e){console.warn('SW',e)}});
}

/* ---------- кнопки шапки и вкладок ---------- */
$$('#tabs button').forEach(b=>b.addEventListener('click',()=>setTab(b.dataset.tab)));
$('#searchBtn').addEventListener('click',()=>show('search'));
$('#notifBtn').addEventListener('click',()=>ACT.notifs());
$('#updBtn').addEventListener('click',()=>ACT.updateApp());

/* ---------- старт ---------- */
(async function boot(){
  try{await Store.init()}catch(e){console.error(e);$('#lock .in').innerHTML='<p class="errmsg">Не удалось открыть хранилище браузера. Проверьте, что не включён режим «инкогнито» с запретом хранения.</p>';return}
  {const q=new URLSearchParams(location.search).get('tab');if(q&&TABS[q])tab=q}
  history.replaceState(null,'',location.pathname);
  Lock.start(Store.getMeta('auth')?'unlock':'setup');
})();
