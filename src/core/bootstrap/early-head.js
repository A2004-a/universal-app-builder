/* === source lines 1335-1335 === */
try{if(top!==self){var fo=false;try{fo=!!top.location.href}catch(e){}if(!fo){addEventListener("DOMContentLoaded",function(){document.body.inert=true;var d=document.createElement("div");d.setAttribute("role","alert");d.style.cssText="position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#0f1412;color:#e6efe9;font:18px/1.5 system-ui,sans-serif;text-align:center";var p=document.createElement("p");p.textContent="This tool is shown inside another website. For your safety it is switched off here, because your signing key is handled on this page.";var a=document.createElement("a");a.textContent="Open it on its own";a.href=location.href;a.target="_blank";a.rel="noopener";a.style.cssText="display:inline-block;margin-top:12px;padding:12px 20px;min-height:44px;border-radius:10px;background:#3ddc84;color:#06210f;font-weight:700;text-decoration:none";var w=document.createElement("div");w.appendChild(p);w.appendChild(a);d.appendChild(w);document.documentElement.appendChild(d)})}}}catch(e){}
;
/* === Performance Engine: eliminate lag from 33 setInterval loops & 58 MutationObservers === */
(function(){
  if (window.__uabPerfPatched) return;
  window.__uabPerfPatched = true;

  var activeUntil = Date.now() + 4000;
  var scrollingUntil = 0;
  function markActive(){ activeUntil = Date.now() + 3000; }
  function markScrolling(){ scrollingUntil = Date.now() + 320; }
  ['pointerdown','click','input','change','keyup','drop','focusin'].forEach(function(ev){
    document.addEventListener(ev, markActive, { capture: true, passive: true });
  });
  window.addEventListener('scroll', markScrolling, { passive: true });
  window.addEventListener('wheel', markScrolling, { passive: true });
  window.addEventListener('touchmove', markScrolling, { passive: true });

  // 1. Default scroll/wheel/touchmove listeners to passive when options omitted (smooth 60-120fps scrolling)
  var origAdd = EventTarget.prototype.addEventListener;
  var passiveTypes = { scroll: 1, wheel: 1, touchstart: 1, touchmove: 1 };
  EventTarget.prototype.addEventListener = function(type, listener, opts){
    if (passiveTypes[type] && opts === undefined) {
      return origAdd.call(this, type, listener, { passive: true });
    }
    return origAdd.call(this, type, listener, opts);
  };

  // 2. Smart setInterval scheduler: skips ticks when hidden, gently relaxes idle UI polling (>= 250ms)
  //    while keeping every timer functional & instantly responsive on user interaction or builds.
  var nativeSetInterval = window.setInterval.bind(window);
  var nativeClearInterval = window.clearInterval.bind(window);
  var nextTimerId = 100000;
  var timers = new Map();
  var onReturn = []; // work held back while the page was hidden; it runs as soon as the page is seen again
  document.addEventListener('visibilitychange', function(){
    if (document.hidden) return;
    markActive();
    timers.forEach(function(state){ clearTimeout(state.timer); state.tick(); });
    var run = onReturn; onReturn = [];
    run.forEach(function(f){ f(); });
  });

  function isBuilding(){
    var b = document.getElementById('buildBtn');
    return !!(b && b.disabled && /building/i.test(b.textContent || ''));
  }

  window.setInterval = function(fn, delay){
    var ms = Number(delay) || 0;
    var extra = Array.prototype.slice.call(arguments, 2);
    // Leave critical short timers (< 250ms) untouched
    if (ms < 250 || typeof fn !== 'function') {
      return nativeSetInterval.apply(window, arguments);
    }
    var id = ++nextTimerId;
    var state = { alive: true, timer: 0 };
    timers.set(id, state);
    function schedule(){
      if (!state.alive) return;
      var now = Date.now();
      var idle = now > activeUntil && !isBuilding();
      var wait = document.hidden && !isBuilding()
        ? Math.max(ms, 10000)
        : (now < scrollingUntil ? 400 : (idle && ms <= 1500 ? Math.max(ms, 2500) : ms));
      state.timer = setTimeout(state.tick, wait);
    }
    state.tick = function(){
      if (!state.alive) return;
      if ((!document.hidden || isBuilding()) && Date.now() >= scrollingUntil) {
        try { fn.apply(window, extra); } catch (e) { console.error(e); }
      }
      schedule();
    };
    schedule();
    return id;
  };

  window.clearInterval = function(id){
    var state = timers.get(id);
    if (state) {
      state.alive = false;
      clearTimeout(state.timer);
      timers.delete(id);
      return;
    }
    return nativeClearInterval(id);
  };

  // 3. Batch MutationObserver callbacks per animation frame to prevent cascading synchronous DOM thrashing
  var NativeMO = window.MutationObserver;
  if (NativeMO) {
    window.MutationObserver = function(callback){
      var queued = [];
      var scheduled = false;
      var obs = new NativeMO(function(records){
        for (var i = 0; i < records.length; i++) queued.push(records[i]);
        if (scheduled) return;
        scheduled = true;
        var flush = function(){
          scheduled = false;
          if (!queued.length) return;
          var batch = queued;
          queued = [];
          try { callback.call(obs, batch, obs); } catch (e) { console.error(e); }
        };
        if (document.hidden) onReturn.push(flush);
        else if (window.requestAnimationFrame) requestAnimationFrame(flush);
        else setTimeout(flush, 16);
      });
      return obs;
    };
    window.MutationObserver.prototype = NativeMO.prototype;
  }
})();
;
/* === source lines 1336-1344 === */
/* one shared refresh timer: fast (0.75 s) only just after you do something or while building, slow (6 s) when idle, none while hidden */
window.h2aTick=(function(){var L=[],t=0,until=0,raf=0;
function building(){var b=document.getElementById('buildBtn');return !!(b&&b.disabled&&/building/i.test(b.textContent||''))}
function plan(){clearTimeout(t);if(!document.hidden)t=setTimeout(schedule,(Date.now()<until||building())?750:6000)}
function schedule(){if(raf)return;if(window.requestAnimationFrame){raf=requestAnimationFrame(function(){raf=0;run()})}else{run()}}
function run(){L.forEach(function(f){try{f()}catch(e){console.error(e)}});plan()}
function wake(){var slow=Date.now()>=until;until=Date.now()+3000;if(slow)plan()}
['input','change','click','keyup','drop'].forEach(function(n){document.addEventListener(n,wake,{capture:true,passive:true})});
document.addEventListener('visibilitychange',function(){if(!document.hidden){wake();schedule()}});
return function(f){L.push(f);if(!t)plan()}})();
;
/* === source lines 1345-1345 === */
try{var t=localStorage.getItem("h2a-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t}catch(e){}
;
