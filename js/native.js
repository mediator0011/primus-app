'use strict';
/* Мост для Android-приложения (APK). В обычном браузере ничего не делает.
   Объект AndroidBridge создаёт оболочка WebView (см. android/). */
(function(){
  const B=window.AndroidBridge;if(!B)return;
  window.PRIMUS_NATIVE=true;
  try{Object.defineProperty(navigator,'share',{value:d=>{B.share(String((d&&(d.text||d.title))||''));return Promise.resolve()},configurable:true})}catch(e){}
  try{Object.defineProperty(navigator,'clipboard',{value:{writeText:t=>{B.copy(String(t));return Promise.resolve()}},configurable:true})}catch(e){}
})();
