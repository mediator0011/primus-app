'use strict';
/* PRIMUS · слой данных.
   Приложение работает только через объект Store. Где физически лежат данные,
   решает «адаптер». Сейчас это IndexedDB на устройстве (LocalAdapter).
   Чтобы подключить сервер (Supabase, PocketBase, свой API), достаточно написать
   адаптер с теми же методами, см. BACKEND.md и js/adapter-remote.example.js.

   Контракт адаптера:
     open()                       -> Promise<void>
     loadAll()                    -> Promise<{docs:{[coll]:Doc[]}, meta:{[key]:any}}>
     put(coll, doc)               -> Promise<void>
     remove(coll, id)             -> Promise<void>
     putMeta(key, value)          -> Promise<void>
     wipe()                       -> Promise<void>   (стереть всё)
   Doc: {id:string, createdAt:number, updatedAt:number, ...поля}
*/
const COLLECTIONS = ['members','events','posts','groups','barter','lots','offers','kb','invites','bookings','messages'];
const SCHEMA_VERSION = 1;

/* ---------- адаптер IndexedDB (с запасным вариантом на localStorage) ---------- */
function LocalAdapter(){
  const DB_NAME='primus', DB_VER=1;
  let db=null, mode='idb';
  const LS='primus.fallback.v1';
  function req(r){return new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
  function tx(store,rw){return db.transaction(store,rw?'readwrite':'readonly').objectStore(store)}
  function lsRead(){try{return JSON.parse(localStorage.getItem(LS)||'null')||{docs:{},meta:{}}}catch(e){return {docs:{},meta:{}}}}
  function lsWrite(o){localStorage.setItem(LS,JSON.stringify(o))}
  return {
    get mode(){return mode},
    async open(){
      if(!('indexedDB' in self)){mode='ls';return}
      try{
        db=await new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,DB_VER);
          r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('docs')){const s=d.createObjectStore('docs',{keyPath:['coll','id']});s.createIndex('coll','coll')}
            if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta')};
          r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);r.onblocked=()=>rej(new Error('blocked'))});
        db.onversionchange=()=>{db.close();location.reload()};
      }catch(e){console.warn('IndexedDB недоступна, используем localStorage',e);mode='ls'}
    },
    async loadAll(){
      if(mode==='ls')return lsRead();
      const all=await req(tx('docs').getAll());const docs={};
      for(const r of all){(docs[r.coll]=docs[r.coll]||[]).push(r.doc)}
      const meta={};const s=tx('meta');const keys=await req(s.getAllKeys());const vals=await req(tx('meta').getAll());
      keys.forEach((k,i)=>meta[k]=vals[i]);
      return {docs,meta};
    },
    async put(coll,doc){
      if(mode==='ls'){const o=lsRead();const a=(o.docs[coll]=o.docs[coll]||[]);const i=a.findIndex(x=>x.id===doc.id);i<0?a.push(doc):a[i]=doc;lsWrite(o);return}
      await req(tx('docs',1).put({coll,id:doc.id,doc}));
    },
    async remove(coll,id){
      if(mode==='ls'){const o=lsRead();o.docs[coll]=(o.docs[coll]||[]).filter(x=>x.id!==id);lsWrite(o);return}
      await req(tx('docs',1).delete([coll,id]));
    },
    async putMeta(key,value){
      if(mode==='ls'){const o=lsRead();if(value===undefined)delete o.meta[key];else o.meta[key]=value;lsWrite(o);return}
      if(value===undefined)await req(tx('meta',1).delete(key));else await req(tx('meta',1).put(value,key));
    },
    async replaceAll(docs){ /* массовая запись (импорт) одной транзакцией */
      if(mode==='ls'){const o=lsRead();o.docs=docs;lsWrite(o);return}
      await new Promise((res,rej)=>{const t=db.transaction('docs','readwrite');const s=t.objectStore('docs');s.clear();
        for(const c of Object.keys(docs))for(const d of docs[c])s.put({coll:c,id:d.id,doc:d});
        t.oncomplete=()=>res();t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)});
    },
    async wipe(){
      try{localStorage.removeItem(LS)}catch(e){}
      if(db){db.close();db=null}
      await new Promise(res=>{const r=indexedDB.deleteDatabase(DB_NAME);r.onsuccess=r.onerror=r.onblocked=()=>res()});
    }
  };
}

/* ---------- хранилище с кэшем в памяти ---------- */
const Store=(function(){
  let adapter=LocalAdapter();
  const cache={};COLLECTIONS.forEach(c=>cache[c]=new Map());
  let meta={};
  const listeners=new Set();
  let onError=e=>console.error(e);
  const uid=()=>(self.crypto&&crypto.randomUUID)?crypto.randomUUID():'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
  function emit(coll){listeners.forEach(f=>{try{f(coll)}catch(e){console.error(e)}})}
  function guard(p){return p.catch(e=>{onError(e);throw e})}
  function clone(o){return JSON.parse(JSON.stringify(o))}
  function check(coll){if(!cache[coll])throw new Error('Неизвестная коллекция: '+coll)}

  return {
    uid,COLLECTIONS,SCHEMA_VERSION,
    get mode(){return adapter.mode},
    setAdapter(a){adapter=a},
    setErrorHandler(f){onError=f},
    subscribe(f){listeners.add(f);return ()=>listeners.delete(f)},
    async init(){
      await adapter.open();
      const {docs,meta:m}=await adapter.loadAll();
      COLLECTIONS.forEach(c=>{cache[c].clear();(docs[c]||[]).forEach(d=>d&&d.id&&cache[c].set(d.id,d))});
      meta=m||{};
    },
    list(coll,filter){check(coll);const a=[...cache[coll].values()];return filter?a.filter(filter):a},
    get(coll,id){check(coll);return cache[coll].get(id)||null},
    count(coll,filter){return this.list(coll,filter).length},
    /* создать или обновить документ; возвращает сохранённую копию */
    save(coll,doc){
      check(coll);const now=Date.now();const prev=doc.id?cache[coll].get(doc.id):null;
      const d=Object.assign({},prev||{},doc);
      if(!d.id)d.id=uid();if(!d.createdAt)d.createdAt=now;d.updatedAt=now;
      cache[coll].set(d.id,d);emit(coll);
      guard(adapter.put(coll,clone(d)));
      return d;
    },
    remove(coll,id){check(coll);if(!cache[coll].has(id))return;cache[coll].delete(id);emit(coll);guard(adapter.remove(coll,id))},
    removeWhere(coll,fn){this.list(coll,fn).forEach(d=>this.remove(coll,d.id))},
    getMeta(k,def){return k in meta?meta[k]:def},
    setMeta(k,v){if(v===undefined)delete meta[k];else meta[k]=v;emit('meta');return guard(adapter.putMeta(k,v===undefined?undefined:clone(v)))},
    hasDemo(){return COLLECTIONS.some(c=>this.list(c,d=>d.demo).length)},
    removeDemo(){COLLECTIONS.forEach(c=>this.removeWhere(c,d=>d.demo))},
    isEmpty(){return COLLECTIONS.every(c=>cache[c].size===0)},

    /* резервная копия: всё, кроме ПИН-кода и служебных флагов */
    exportAll(){
      const data={};COLLECTIONS.forEach(c=>data[c]=this.list(c).map(clone));
      return {app:'primus',schema:SCHEMA_VERSION,exportedAt:new Date().toISOString(),
        meta:{profile:clone(meta.profile||{}),settings:clone(meta.settings||{})},data};
    },
    validateBackup(obj){
      if(!obj||typeof obj!=='object'||obj.app!=='primus')return 'Это не резервная копия PRIMUS';
      if(typeof obj.schema!=='number'||obj.schema>SCHEMA_VERSION)return 'Копия сделана в более новой версии приложения. Обновите приложение.';
      if(!obj.data||typeof obj.data!=='object')return 'В файле нет данных';
      for(const c of Object.keys(obj.data)){
        if(!COLLECTIONS.includes(c))continue;
        if(!Array.isArray(obj.data[c]))return 'Повреждён раздел «'+c+'»';
        for(const d of obj.data[c])if(!d||typeof d!=='object'||typeof d.id!=='string'||d.id.length>100)return 'Повреждена запись в разделе «'+c+'»';
      }
      return null;
    },
    /* mode: 'replace' — заменить всё; 'merge' — добавить и обновить по id (новее побеждает) */
    async importAll(obj,mode){
      const err=this.validateBackup(obj);if(err)throw new Error(err);
      const next={};
      COLLECTIONS.forEach(c=>{
        const m=mode==='merge'?new Map(cache[c]):new Map();
        (obj.data[c]||[]).forEach(d=>{const old=m.get(d.id);if(!old||(d.updatedAt||0)>=(old.updatedAt||0))m.set(d.id,d)});
        next[c]=[...m.values()];
      });
      await adapter.replaceAll(next);
      COLLECTIONS.forEach(c=>{cache[c].clear();next[c].forEach(d=>cache[c].set(d.id,d))});
      if(obj.meta){
        if(obj.meta.profile&&typeof obj.meta.profile==='object'&&(mode==='replace'||!meta.profile||!meta.profile.name))await this.setMeta('profile',obj.meta.profile);
        if(obj.meta.settings&&typeof obj.meta.settings==='object')await this.setMeta('settings',Object.assign({},mode==='merge'?meta.settings:{},obj.meta.settings));
      }
      emit('*');
    },
    async wipe(){await adapter.wipe();COLLECTIONS.forEach(c=>cache[c].clear());meta={};emit('*')}
  };
})();
