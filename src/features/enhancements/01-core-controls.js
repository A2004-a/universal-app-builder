/* === source lines 11728-11732 === */
(function(){var c=document.getElementById("netChip");if(!c)return;
function u(){var off=navigator.onLine===false;c.hidden=false;c.className="net"+(off?" off":"");c.textContent=off?"Offline: everything still works":"Online";if(!off)setTimeout(function(){if(navigator.onLine!==false)c.hidden=true},3000)}
addEventListener("online",u);addEventListener("offline",u);if(navigator.onLine===false)u()})();
;
/* === source lines 11733-11737 === */
(function(){var l=document.getElementById("log"),b=["logCopy","logSave","logClear"].map(function(i){return document.getElementById(i)});if(!l||b.some(function(x){return!x}))return;
function u(){var has=l.children.length>0;b.forEach(function(x){x.disabled=!has})}
new MutationObserver(u).observe(l,{childList:true});u()})();
;
/* === source lines 11738-11741 === */
(function(){[["bgColor","bgHex"],["iconColor","icHex"]].forEach(function(p){var c=document.getElementById(p[0]),h=document.getElementById(p[1]);if(!c||!h)return;
function u(){h.textContent=(c.value||"").toUpperCase()}["input","change"].forEach(function(e){c.addEventListener(e,u)});u();h2aTick(u)})})();
;
/* === source lines 11742-11754 === */
(function(){var pk=document.getElementById("pkg"),pi=document.getElementById("pkgPrefix"),pb=document.getElementById("pkgPrefixBtn"),pm=document.getElementById("pkgPrefixMsg"),sel=document.getElementById("projSel");
if(pk&&pi&&pb){
function go(){var v=pi.value.trim().toLowerCase().replace(/\.+$/,"");pm.className="pfxm";pm.textContent="";
if(!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v)){pm.className="pfxm bad";pm.textContent="Use at least two parts of letters, digits or underscores, like com.yourname.";return}
if(/^com\.example(\.|$)/.test(v)){pm.className="pfxm bad";pm.textContent="Choose your own prefix, not com.example.";return}
var kw=typeof JAVA_KW!=="undefined"?v.split(".").find(function(x){return JAVA_KW.has(x)}):"";if(kw){pm.className="pfxm bad";pm.textContent="\""+kw+"\" is a reserved word in Android code and cannot be part of a Package ID. Use another word, like com.yourname.";return}
var last=(pk.value.trim().split(".").pop()||"webapp").replace(/[^a-zA-Z0-9_]/g,"").toLowerCase()||"webapp";if(/^[0-9]/.test(last))last="app"+last;
pk.value=v+"."+last;pk.dispatchEvent(new Event("input",{bubbles:true}));pk.dispatchEvent(new Event("change",{bubbles:true}));
try{localStorage.setItem("h2a-prefix",v)}catch(e){}pi.value=""}
pb.addEventListener("click",go);pi.addEventListener("keydown",function(e){if(e.key==="Enter"){e.preventDefault();go()}})}
if(sel){function t(){var o=sel.options[sel.selectedIndex];sel.title=o?o.text:""}sel.addEventListener("change",t);new MutationObserver(t).observe(sel,{childList:true});t()}})();
;
/* === source lines 11755-11761 === */
(function(){var r=document.getElementById("remember"),h=document.getElementById("remHint");if(!r||!h)return;
function u(){h.textContent=r.checked?"Saved only on this device, never uploaded. Projects over 150 MB are not remembered.":"Your files will be gone when you close or reload this page. Use Save files (.zip) to keep a copy."}
r.addEventListener("change",u);u()})();
(function(){var e=document.getElementById("entry");if(!e)return;function u(){var none=e.options.length===1&&!e.value;e.disabled=none}
new MutationObserver(u).observe(e,{childList:true});u()})();
;
/* === source lines 11762-11774 === */
(function(){
  var nm=document.getElementById('appName'), sel=document.getElementById('projSel'); if(!nm||!sel) return;
  var sec=nm.closest('section'), mq=matchMedia('(min-width:861px)');
  function mk(title,nodes,cls){ var d=document.createElement('details'); d.className='grp '+cls; var s=document.createElement('summary'); s.innerHTML=title; d.appendChild(s); var b=document.createElement('div'); b.className='grpBody'; d.appendChild(b); nodes.forEach(function(n){ if(n) b.appendChild(n); }); return d; }
  var look=mk('Screen &amp; icon <span class="grpN" id="lookN"><canvas id="lookIco" width="40" height="40" aria-hidden="true"></canvas><span id="lookTxt"></span></span>',[document.getElementById('orientBox'),document.getElementById('bgColor').closest('.swatch-row'),sec.querySelector('.icon-row')],'grpLook');
  var opts=mk('App options <span class="grpN" id="optN"></span>',[sec.querySelector('.optgrp')],'grpOpts');
  sec.appendChild(look); sec.appendChild(opts); look.open=opts.open=false; // collapsed by default on every screen size
  if(window.syncPanels) window.syncPanels(); // fills both summary chips; every later change goes through saveSettings
  var row=sel.parentNode, more=document.createElement('button'); more.type='button'; more.id='projMore'; more.className='small'; more.textContent='\u22EF'; more.setAttribute('aria-label','Project actions'); more.setAttribute('aria-expanded','false');
  row.insertBefore(more,sel.nextSibling); more.onclick=function(){ var o=row.classList.toggle('projOpen'); more.setAttribute('aria-expanded',String(o)); };
})();
;
/* === source lines 11775-11791 === */
// ---------- Install button (shows only when the browser offers to install this page) ----------
(function(){
  var b=document.getElementById('installBtn'),ev=null;
  if(!b)return;
  try{if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone)return}catch(e){}
  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ev=e;b.hidden=false});
  window.addEventListener('appinstalled',function(){ev=null;b.hidden=true});
  try{var ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    if(ios&&location.protocol==='https:')b.hidden=false}catch(e){}
  b.addEventListener('click',function(){
    if(!ev){if(window.h2aNote)window.h2aNote('To install on iPhone or iPad: tap the Share button, then Add to Home Screen.','OK');return}
    var p=ev;ev=null;b.hidden=true;
    try{p.prompt();Promise.resolve(p.userChoice).catch(function(){})}catch(e){}
  });
})();
;
/* === source lines 11792-11801 === */
// ---------- Remember two small choices: paste language and preview width ----------
(function(){
  [['pasteLang','h2a-pastelang'],['pvSize','h2a-pvsize']].forEach(function(p){
    var el=document.getElementById(p[0]); if(!el)return;
    try{var v=localStorage.getItem(p[1]); if(v&&[].some.call(el.options,function(o){return o.value===v}))el.value=v}catch(e){}
    el.addEventListener('change',function(){try{localStorage.setItem(p[1],el.value)}catch(e){}});
  });
})();
;
/* === source lines 11802-11880 id=h2a-v110-js === */
(function(){
  var $=function(i){return document.getElementById(i)};
  var SV={
    fullscreen:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    internet:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    cleartext:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    vibrate:'<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 8v8M20 8v8"/>',
    camera:'<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    geo:'<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    optImg:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/>',
    keepAwake:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    lockZoom:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.2-4.2M8.5 11h5"/>',
    noSelect:'<path d="M4 7h16M4 12h10M4 17h13"/><path d="M3 3l18 18"/>',
    noBounce:'<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>',
    hideScroll:'<rect x="4" y="3" width="13" height="18" rx="2"/><path d="M20.5 6v6"/>',
    fastTap:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
    noTapFlash:'<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M3 3l18 18"/>',
    offlineBar:'<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.5 16.5a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
    splash:'<rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="12" r="3"/>',
    noImgDrag:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9M3 3l18 18"/>'
  };
  var INFO='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>';
  function svg(p){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>'}

  /* ---------- App options: icons, tap-to-expand help, counts per group ---------- */
  Object.keys(SV).forEach(function(id){
    var sw=$(id); if(!sw) return; var opt=sw.closest('.opt'), lab=opt&&opt.querySelector(':scope>label'); if(!lab||lab.querySelector('.oic')) return;
    var ic=document.createElement('i'); ic.className='oic'; ic.setAttribute('aria-hidden','true'); ic.innerHTML=svg(SV[id]); lab.insertBefore(ic,lab.firstChild);
    var b=document.createElement('button'); b.type='button'; b.className='oinfo'; b.innerHTML=INFO;
    var name=($(id+'Lbl')||{}).textContent||id; b.setAttribute('aria-label','More about: '+name); b.setAttribute('aria-expanded','false');
    b.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();var o=opt.classList.toggle('xo');b.setAttribute('aria-expanded',String(o));});
    var ttl=lab.querySelector('b'); ttl.parentNode.insertBefore(b,ttl.nextSibling);
    // v1.0.9: the info button sits inside the label, so a tap on the option text was handed to it (help opened, switch stayed). Tapping the text now flips the switch.
    lab.addEventListener('click',function(e){ if(e.target===sw||(e.target.closest&&e.target.closest('.oinfo'))) return; e.preventDefault(); sw.click(); });
  });
  document.querySelectorAll('.grp .ocat').forEach(function(c){
    var h=c.querySelector(':scope>h3'); if(!h||h.querySelector('.ocnt')||!c.querySelector('input.sw')) return;
    var s=document.createElement('span'); s.className='ocnt'; h.appendChild(s);
  });
  function counts(){
    document.querySelectorAll('.grp .ocat').forEach(function(c){
      var s=c.querySelector('.ocnt'); if(!s) return;
      var all=c.querySelectorAll('input.sw'), on=[].filter.call(all,function(i){return i.checked&&!i.disabled}).length;
      var t=all.length===1?(on?'On':'Off'):on+' of '+all.length+' on';
      if(s.textContent!==t) s.textContent=t; s.classList.toggle('on',on>0);
    });
  }

  /* ---------- Screen & icon: live preview ---------- */
  var body=document.querySelector('.grpLook .grpBody'), orientBox=$('orientBox');
  var ph=null, shapes=[], phCv=null;
  if(body&&orientBox){
    var card=document.createElement('div'); card.className='lookPrev';
    card.innerHTML='<div class="pvStage"><div class="pvPhone" id="pvPhone" data-o="a" role="img" aria-label="Preview of the app on a phone"><canvas id="pvIcon" width="96" height="96"></canvas><span class="pvAuto" aria-hidden="true">\u27F3</span></div></div>'+
      '<div class="pvSide"><div class="pvTtl">Preview</div><div class="pvShapes" aria-hidden="true"><canvas width="96" height="96"></canvas><canvas width="96" height="96"></canvas><canvas width="96" height="96"></canvas></div><div class="pvCap" id="pvCap"></div></div>';
    body.insertBefore(card,body.firstChild);
    ph=$('pvPhone'); phCv=$('pvIcon'); shapes=[].slice.call(card.querySelectorAll('.pvShapes canvas'));
  }
  var last='';
  function look(){
    if(!ph) return;
    var o=$('orient')?$('orient').value:'-1', kind=(o==='1'||o==='7')?'p':(o==='0'||o==='6')?'l':'a';
    var bg=$('bgColor')?$('bgColor').value:'#ffffff', src=$('iconCv');
    var sig=o+'|'+bg+'|'+(src?src.toDataURL().length:0)+'|'+($('appName')?$('appName').value:'');
    if(sig===last) return; last=sig;
    ph.dataset.o=kind; ph.style.background=bg;
    var cap=$('pvCap'); if(cap) cap.textContent=({a:'Turns with the phone. ',p:'Stays upright. ',l:'Stays sideways. '})[kind]+'Same icon in three launcher shapes.';
    if(src) [phCv].concat(shapes).forEach(function(c){var x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);x.drawImage(src,0,0,c.width,c.height)});
  }
  var raf=0; function soon(){cancelAnimationFrame(raf);raf=requestAnimationFrame(function(){counts();look()})}
  ['input','change','click','drop'].forEach(function(n){document.addEventListener(n,function(){setTimeout(soon,30)},true)});
  [$('optN'),$('lookTxt'),$('iconName'),$('iconSrc')].forEach(function(n){if(n) new MutationObserver(soon).observe(n,{childList:true,characterData:true,subtree:true})});
  document.querySelectorAll('details.grp').forEach(function(d){d.addEventListener('toggle',soon)});
  h2aTick(function(){var d=document.querySelector('details.grpLook');if(d&&d.open) look()}); // catches icon images that finish loading late
  soon();
})();
;
/* === source lines 11881-11891 id=h2a-v111-js === */
(function(){
  var nm=document.getElementById('appName'); if(!nm) return;
  var lab=nm.closest('label'), sp=lab&&lab.querySelector('span'); if(!sp) return;
  var c=document.createElement('span'); c.className='cnt'; sp.appendChild(c);
  function u(){var n=Array.from(nm.value).length,max=+nm.maxLength||50;c.textContent=n+' / '+max;c.classList.toggle('warn',n>30);c.title=n>30?'Google Play shows only the first 30 characters of the name.':'';}
  ['input','change'].forEach(function(e){nm.addEventListener(e,u)}); u();
  new MutationObserver(u).observe(nm,{attributes:true,attributeFilter:['value']});
  h2aTick(u); // catches the name being filled in when you switch or restore a project
})();
;
/* === source lines 11892-11908 id=h2a-v112-js === */
(function(){
  var t=document.querySelector('.targets'); if(!t) return;
  var tgs=[].slice.call(t.querySelectorAll(':scope>.tg')), pick=tgs.filter(function(x){var s=x.querySelector('strong');return s&&/^(iOS|Windows|Linux and Mac)$/.test(s.textContent.trim())});
  if(pick.length){
    var d=document.createElement('details'); d.className='morePl';
    var s=document.createElement('summary'); s.innerHTML='Other platforms <small>Mac .dmg · Windows .exe · Linux · iOS</small>'; d.appendChild(s);
    var b=document.createElement('div'); b.className='mpBody'; d.appendChild(b);
    pick[0].parentNode.insertBefore(d,pick[0]); pick.forEach(function(x){b.appendChild(x)});
  }
  var fab=document.getElementById('fab'); if(fab){
    var tm=0; function wake(){fab.classList.remove('rest');clearTimeout(tm);tm=setTimeout(function(){fab.classList.add('rest')},1800)}
    window.addEventListener('scroll',wake,{passive:true}); window.addEventListener('touchstart',wake,{passive:true}); wake();
    window.addEventListener('scroll',function(){document.documentElement.classList.toggle('scrolled',scrollY>120)},{passive:true}); // no arrow over the first buttons
  }
})();
;
/* === source lines 11909-11989 id=h2a-v120-js === */
(function(){
  var $=function(i){return document.getElementById(i)};
  function fire(el,types){types.forEach(function(t){el.dispatchEvent(new Event(t,{bubbles:true}))})}
  function setChk(id,v){var e=$(id); if(!e||e.disabled||e.checked===v) return; e.checked=v; fire(e,['input','change'])}

  /* ---------- Screen & icon ---------- */
  var card=document.querySelector('.lookPrev'), side=card&&card.querySelector('.pvSide'), ttl=side&&side.querySelector('.pvTtl');
  if(card&&ttl&&!card.querySelector('.pvTheme')){
    var hd=document.createElement('div'); hd.className='pvHead'; ttl.parentNode.insertBefore(hd,ttl); hd.appendChild(ttl);
    var th=document.createElement('div'); th.className='pvTheme'; th.setAttribute('role','group'); th.setAttribute('aria-label','Home screen look');
    th.innerHTML='<button type="button" data-hs="l" aria-pressed="true">Light</button><button type="button" data-hs="d" aria-pressed="false">Dark</button>';
    hd.appendChild(th); card.dataset.hs='l';
    th.addEventListener('click',function(e){var b=e.target.closest('button'); if(!b) return; card.dataset.hs=b.dataset.hs; [].forEach.call(th.children,function(x){x.setAttribute('aria-pressed',String(x===b))})});
  }
  var tip=$('iconTip');
  if(tip&&!document.querySelector('.icPal')){
    var pal=document.createElement('div'); pal.className='icPal';
    var cols=['#3ddc84','#4285f4','#7c4dff','#e91e63','#ff6d00','#ffc107','#009688','#212121'], emo=['\u26A1','\uD83D\uDE80','\uD83C\uDFAE','\uD83D\uDCDD','\uD83D\uDED2','\uD83D\uDCF7','\uD83C\uDFB5','\u2B50'];
    pal.innerHTML='<div class="palT">Icon colour</div><div class="palRow" role="group" aria-label="Quick icon colours">'+cols.map(function(c){return '<button type="button" data-ic="'+c+'" style="--c:'+c+'" aria-label="Colour '+c+'" aria-pressed="false"></button>'}).join('')+'</div>'+
      '<div class="palT">Quick icon</div><div class="palRow emo" role="group" aria-label="Quick icon symbols">'+emo.map(function(t){return '<button type="button" data-it="'+t+'" aria-label="Use '+t+'" aria-pressed="false">'+t+'</button>'}).join('')+'</div>';
    tip.parentNode.insertBefore(pal,tip);
    pal.addEventListener('click',function(e){
      var b=e.target.closest('button'); if(!b) return;
      if(b.dataset.ic){var i=$('iconColor'); if(i.disabled) return; i.value=b.dataset.ic; fire(i,['input','change'])}
      else if(b.dataset.it){var t=$('iconText'); if(t.disabled) return; t.value=(t.value.trim()===b.dataset.it?'':b.dataset.it); fire(t,['input','change'])}
    });
  }
  function palSync(){
    var p=document.querySelector('.icPal'); if(!p) return;
    var own=$('iconAuto')&&$('iconAuto').classList.contains('off'); p.classList.toggle('off',!!own);
    var c=($('iconColor').value||'').toLowerCase(), t=$('iconText').value.trim();
    [].forEach.call(p.querySelectorAll('[data-ic]'),function(b){b.setAttribute('aria-pressed',String(!own&&b.dataset.ic===c))});
    [].forEach.call(p.querySelectorAll('[data-it]'),function(b){b.setAttribute('aria-pressed',String(!own&&b.dataset.it===t))});
  }

  /* ---------- App options ---------- */
  var body=document.querySelector('.grpOpts .grpBody');
  if(body&&!body.querySelector('.optPre')){
    var pre=document.createElement('div'); pre.className='optPre';
    pre.innerHTML='<div class="preT">Quick setup</div><div class="preRow"><button type="button" data-p="off" aria-pressed="false"><b>Offline app</b><small>No internet, no permissions</small></button><button type="button" data-p="on" aria-pressed="false"><b>Online, safer</b><small>Internet, https only</small></button></div>';
    body.insertBefore(pre,body.firstChild);
    pre.addEventListener('click',function(e){var b=e.target.closest('button'); if(!b) return;
      if(b.dataset.p==='off'){['vibrate','camera','mic','geo'].forEach(function(i){setChk(i,false)}); setChk('internet',false)}
      else{setChk('internet',true); setChk('cleartext',false)}
      soon();
    });
    var ps=document.createElement('div'); ps.className='permSum'; ps.setAttribute('aria-live','polite');
    ps.innerHTML='<div class="psT">Your app will ask for</div><div class="psChips"></div><div class="psNote"></div>';
    body.appendChild(ps);
  }
  var perms=document.querySelector('.grp .ocat.perms>h3');
  if(perms&&!perms.querySelector('.ocAll')){
    var all=document.createElement('button'); all.type='button'; all.className='small ocAll'; all.textContent='All off'; all.hidden=true; all.setAttribute('aria-label','Turn all device permissions off');
    perms.insertBefore(all,perms.querySelector('.ocnt')); all.addEventListener('click',function(){['vibrate','camera','mic','geo'].forEach(function(i){setChk(i,false)}); soon()});
  }
  function optSync(){
    var on=function(i){return $(i)&&$(i).checked&&!$(i).disabled}, auto=function(i){var o=$(i)&&$(i).closest('.opt');return !!(o&&o.classList.contains('auto'))};
    var net=on('internet'), sub=['vibrate','camera','mic','geo'].some(on);
    var pb=document.querySelectorAll('.optPre button');
    if(pb.length){pb[0].setAttribute('aria-pressed',String(!net&&!sub)); pb[1].setAttribute('aria-pressed',String(net&&!on('cleartext')&&!sub))}
    var all=document.querySelector('.ocAll'); if(all) all.hidden=!sub;
    var chips=document.querySelector('.permSum .psChips'), note=document.querySelector('.permSum .psNote'); if(!chips) return;
    var items=[];
    if(net) items.push(['Internet',0]);
    if(on('vibrate')) items.push(['Vibration',0]);
    [['camera','Camera'],['mic','Microphone'],['geo','Location']].forEach(function(p){ if(on(p[0])) items.push([p[1],0]); else if(auto(p[0])) items.push([p[1],1]) });
    var html=items.length?items.map(function(x){return '<span'+(x[1]?' class="auto"':'')+'>'+x[0]+(x[1]?' \u00B7 auto':'')+'</span>'}).join(''):'<span class="none">\u2713 Nothing. Fully offline app</span>';
    if(chips.innerHTML!==html) chips.innerHTML=html;
    var cam=items.some(function(x){return /Camera|Microphone|Location/.test(x[0])});
    var n=(net&&on('cleartext'))?'Tip: if your code only uses https://, turn off plain http:// to make the app safer.':(cam?'Android asks the person the first time the app needs the camera, microphone or location.':'');
    note.className='psNote'+((net&&on('cleartext'))?' tip':''); if(note.textContent!==n) note.textContent=n; note.hidden=!n;
  }
  var raf=0; function soon(){cancelAnimationFrame(raf);raf=requestAnimationFrame(function(){palSync();optSync()})}
  ['input','change','click','drop'].forEach(function(n){document.addEventListener(n,function(){setTimeout(soon,60)},true)});
  [$('optN'),$('lookTxt'),$('iconSrc')].forEach(function(n){if(n) new MutationObserver(soon).observe(n,{childList:true,characterData:true,subtree:true})});
  document.querySelectorAll('details.grp').forEach(function(d){d.addEventListener('toggle',soon)});
  h2aTick(soon);
  soon();
})();
;
/* === source lines 11990-12021 id=h2a-v121-js === */
(function(){
  /* v1.2.12: a version code error is now also shown next to the Version code field */
  var MSG='Version code must be a whole number from 1 to 2100000000.';
  function field(){return document.getElementById('verCode')}
  function clearErr(){
    var f=field(), e=document.getElementById('verCodeErr');
    if(e) e.remove();
    if(f){f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby')}
  }
  function showErr(){
    var f=field(); if(!f) return;
    try{ if(window.h2aShowTab) window.h2aShowTab('app',false) }catch(_){}
    var e=document.getElementById('verCodeErr');
    if(!e){
      e=document.createElement('div'); e.id='verCodeErr'; e.className='hint'; e.setAttribute('role','alert');
      e.style.color='var(--err)'; e.style.marginTop='4px';
      var l=f.closest('label')||f; l.insertAdjacentElement('afterend',e);
    }
    e.textContent=MSG;
    f.setAttribute('aria-invalid','true'); f.setAttribute('aria-describedby','verCodeErr');
    try{ f.scrollIntoView({block:'center'}); f.focus({preventScroll:true}) }catch(_){}
  }
  var f=field(); if(f) f.addEventListener('input',clearErr);
  var log=document.getElementById('log');
  if(log) new MutationObserver(function(list){
    list.forEach(function(m){ m.addedNodes.forEach(function(n){
      if(n.nodeType===1 && n.classList.contains('e') && (n.textContent||'').indexOf(MSG)===0) showErr();
    })});
  }).observe(log,{childList:true});
})();
;
/* === source lines 12031-12031 === */
(function(){var $=function(i){return document.getElementById(i)};function upd(){var p=$('pvPhone'),on=$('barOn'),fs=$('fullscreen');if(!p||!on)return;var show=on.checked&&!(fs&&fs.checked);if(show){var a=$('statusColor').value,b=$('navColor').value;if(p.style.getPropertyValue('--sb')!==a)p.style.setProperty('--sb',a);if(p.style.getPropertyValue('--nb')!==b)p.style.setProperty('--nb',b);if(!p.hasAttribute('data-bars'))p.setAttribute('data-bars','')}else if(p.hasAttribute('data-bars'))p.removeAttribute('data-bars');var l=show?'Preview of the app on a phone, with a coloured status bar and navigation bar':'Preview of the app on a phone';if(p.getAttribute('aria-label')!==l)p.setAttribute('aria-label',l)}upd();h2aTick(upd);document.addEventListener('input',upd);document.addEventListener('change',upd)})();
;
/* === source lines 12032-12056 id=r4-details === */
(function(){
  function note(el){var n=document.createElement('p');n.setAttribute('role','status');n.hidden=true;n.style.cssText='margin:6px 0;color:var(--warn)';(el.closest('label')||el).after(n);return n}
  function say(n,t){n.textContent=t;n.hidden=!t}
  [['appName','App name is empty. Type the name people should see under the icon.'],['verName','Version name is empty. Use something like 1.0.']].forEach(function(x){
    var el=document.getElementById(x[0]); if(!el) return; var n=note(el);
    el.addEventListener('input',function(){say(n,el.value.trim()?'':x[1])});
  });
  var c=document.getElementById('verCode'); if(!c) return; var n=note(c);
  /* v2.70.0: remember the last good code, so a slip never drops it to 1 */
  var last=c.value;
  function good(x){return /^\d{1,10}$/.test(String(x).trim())&&+x>=1&&+x<=2100000000}
  c.addEventListener('focus',function(){if(good(c.value))last=c.value});
  c.addEventListener('change',function(){
    var v=Number(c.value);
    if(good(c.value)){last=c.value;say(n,'');return}
    if(!(v>2100000000)&&good(last)){c.value=last;c.dispatchEvent(new Event('input',{bubbles:true}));say(n,'Version code must be a whole number from 1 to 2100000000, so your last code '+last+' was kept.');return}
    // never jump to the maximum: after that the number cannot rise again
    if(v>2100000000){say(n,'Version code is too big. The highest is 2100000000. Type your last version code plus 1.');return}
    var ok=Math.min(2100000000,Math.max(1,Math.floor(v)||1));
    if(c.value!==String(ok)){c.value=ok;c.dispatchEvent(new Event('input',{bubbles:true}));say(n,'Version code must be a whole number from 1 to 2100000000, so it was changed to '+ok+'.')}
    else say(n,'');
  });
})();
;
/* === source lines 12057-12059 === */
/* v1.4.2: the feature strip is a swipe list on phones; make it keyboard-scrollable only when it really scrolls */
(function(){var f=document.getElementById('featList');if(!f)return;function u(){if(f.scrollWidth>f.clientWidth+1)f.setAttribute('tabindex','0');else f.removeAttribute('tabindex')}u();addEventListener('resize',u);addEventListener('load',u);if(window.ResizeObserver)new ResizeObserver(u).observe(f)})();
;
/* === source lines 12060-12091 === */
/* v1.9.3: make the tool installable and available offline. Runs only when the tool is opened from a web address
   (https or localhost) with manifest.webmanifest, h2a-tool-sw.js and the icons folder next to it. From a file it does nothing.
   A new version is never swapped in by surprise: you get a "Reload" button, and only your own tap reloads the page. */
(function(){
  if(!/^https?:$/.test(location.protocol))return;
  var h=document.head;
  function add(rel,href){var e=document.createElement('link');e.rel=rel;e.href=href;h.appendChild(e)}
  function meta(n,c){var m=document.createElement('meta');m.name=n;m.content=c;h.appendChild(m)}
  if(!document.querySelector('link[rel="manifest"]'))add('manifest','manifest.webmanifest');
  if(!document.querySelector('link[rel="apple-touch-icon"]'))add('apple-touch-icon','./public/icons/generated/icon-180.png');
  meta('mobile-web-app-capable','yes'); meta('apple-mobile-web-app-title','Universal App Builder');
  /* a small message with one button; also used by the Install button on iPhone and iPad */
  window.h2aNote=function(msg,label,fn){
    var t=document.getElementById('h2aUpd');
    if(!t){t=document.createElement('div');t.id='h2aUpd';t.setAttribute('role','status');document.body.appendChild(t)}
    t.textContent='';var m=document.createElement('span');m.textContent=msg;t.appendChild(m);
    var b=document.createElement('button');b.type='button';b.textContent=label||'OK';
    b.onclick=function(){t.hidden=true;if(fn)fn()};t.appendChild(b);t.hidden=false;
  };
  if(!('serviceWorker' in navigator)||!(location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname)))return;
  var hadCtl=!!navigator.serviceWorker.controller,asked=false;
  function ready(w){window.h2aNote('A new version is ready.','Reload',function(){asked=true;try{w.postMessage('skip-waiting')}catch(e){location.reload()}})}
  navigator.serviceWorker.addEventListener('controllerchange',function(){if(!hadCtl){hadCtl=true;return}if(asked)location.reload()});
  addEventListener('load',function(){
    navigator.serviceWorker.register('./sw.js').then(function(reg){
      if(reg.waiting&&navigator.serviceWorker.controller)ready(reg.waiting);
      reg.addEventListener('updatefound',function(){var n=reg.installing;if(!n)return;n.addEventListener('statechange',function(){if(n.state==='installed'&&navigator.serviceWorker.controller)ready(n)})});
      document.addEventListener('visibilitychange',function(){if(!document.hidden)reg.update().catch(function(){})});
    }).catch(function(){});
  });
})();
;
/* === source lines 12098-12125 === */
(function(){
  function g(i){return document.getElementById(i)}
  var main=g('main'); if(!main) return;
  var c=document.createElement('section'); c.id='coach'; c.setAttribute('aria-label','Next step');
  c.innerHTML='<div><span role="status"><b></b><small></small></span><button type="button" class="primary"></button><button type="button" id="coachAlt" hidden></button></div>';
  main.parentNode.insertBefore(c,main);
  var b=c.querySelector('b'), sm=c.querySelector('small'), go=c.querySelector('button'), alt=c.querySelector('#coachAlt'), target, altTarget, last='';
  function next(){
    var has=g('entry')&&g('entry').value, name=g('appName').value.trim(), pkg=g('pkg');
    if(!has) return ['Step 1 of 3: add your web page','An APK is an Android app file. Add your web page files (the start page is usually index.html), or try a ready-made page first.','Add my files','drop','Try an example','exampleBtn'];
    if(!name||name==='My Web App') return ['Step 2 of 3: name your app','This is the name shown under the icon.','Name it','appName'];
    if(pkg.classList.contains('bad')) return ['Step 2 of 3: fix the Package ID','It is your app\u2019s unique ID, like com.yourname.app.','Fix it','pkg'];
    var r=g('result'); if(r&&r.classList.contains('show')) return g('resStale').hidden
      ? ['Done: your APK is ready','Download it, then open it on your Android phone.','Go to download','dl']
      : ['You changed something','Build again to include your changes.','Go to Build','buildBtn'];
    if(/^com\.example(\.|$)/.test(pkg.value.trim())) return ['Step 3 of 3: build your app','Fine for testing. Before you share or publish, set your own app ID, like com.yourname.app.','Go to Build','buildBtn','Set my ID','pkgPrefix'];
    return ['Step 3 of 3: build your app','Everything needed is filled in.','Go to Build','buildBtn'];
  }
  function draw(){var n=next(), k=n.join('|'); target=n[3]; altTarget=n[5]; if(k===last) return; last=k; b.textContent=n[0]; sm.textContent=n[1]; go.textContent=n[2]; alt.hidden=!n[4]; alt.textContent=n[4]||'';}
  function jump(id){var el=g(id); if(!el) return; if(id==='exampleBtn'){el.click(); return;} var f=id==='drop'?g('inFiles'):el, seen=id==='drop'?el:f, sec=seen.closest('[data-tab]'); if(sec&&window.h2aShowTab) h2aShowTab(sec.getAttribute('data-tab'),false);
    var d=seen.closest('details'); if(d) d.open=true;
    if(id==='drop'){f.click(); return;}
    setTimeout(function(){seen.scrollIntoView({block:'center'}); f.focus({preventScroll:true});},60);}
  go.addEventListener('click',function(){jump(target)}); alt.addEventListener('click',function(){jump(altTarget)});
  draw(); h2aTick(draw);
})();
;
/* === source lines 12131-12175 === */
/* v1.5.6 step 3: keyboard support for tab rows, tab/panel links, focus return after dialogs */
(function(){
  var lists=[].slice.call(document.querySelectorAll('[role=tablist]'));
  var panels={gtabs:document.querySelector('#guideDlg .gbody'),spTabs:document.getElementById('spBody'),doneTabs:document.querySelector('#doneDlg .dn-pre')};
  lists.forEach(function(list){
    var key=list.id||list.className, panel=panels[key];
    if(panel){ if(!panel.id) panel.id=key+'Panel'; panel.setAttribute('role','tabpanel'); }
    function sync(){
      var tabs=[].slice.call(list.querySelectorAll('[role=tab]'));
      var sel=tabs.filter(function(t){return t.getAttribute('aria-selected')==='true'})[0]||tabs[0];
      tabs.forEach(function(t,i){
        var ti=t===sel?0:-1; if(t.tabIndex!==ti) t.tabIndex=ti;
        if(!t.id) t.id=key+'Tab'+i;
        if(panel) t.setAttribute('aria-controls',panel.id);
      });
      if(panel&&sel) panel.setAttribute('aria-labelledby',sel.id);
    }
    new MutationObserver(sync).observe(list,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-selected']});
    sync();
    list.addEventListener('keydown',function(e){
      var tabs=[].slice.call(list.querySelectorAll('[role=tab]')), i=tabs.indexOf(e.target), n=tabs.length, j;
      if(i<0||e.ctrlKey||e.metaKey||e.altKey) return;
      if(e.key==='ArrowRight'||e.key==='ArrowDown') j=(i+1)%n;
      else if(e.key==='ArrowLeft'||e.key==='ArrowUp') j=(i+n-1)%n;
      else if(e.key==='Home') j=0;
      else if(e.key==='End') j=n-1;
      else return;
      e.preventDefault(); e.stopPropagation(); tabs[j].click(); tabs[j].focus();
    });
  });
  var last=null;
  document.addEventListener('focusin',function(e){ if(e.target.closest&&!e.target.closest('dialog')) last=e.target; });
  [].forEach.call(document.querySelectorAll('dialog'),function(d){
    d.addEventListener('close',function(){ setTimeout(function(){
      var a=document.activeElement;
      if(document.querySelector('dialog[open]')||(a&&a!==document.body&&a.getClientRects().length)) return;
      [last,document.getElementById('reopenDone'),document.getElementById('buildBtn')].some(function(t){
        if(!t||t.disabled||!t.getClientRects().length) return false;
        t.focus({preventScroll:true}); return document.activeElement===t;
      });
    },0); });
  });
})();
;
/* === source lines 12184-12214 === */
/* v2.0.1: hide the bottom bars only while the on-screen keyboard is really open (the visible area shrinks) */
(function(){
  var vv=window.visualViewport, skip=/^(checkbox|radio|file|button|submit|color|range|hidden)$/, full=0, width=0;
  function typing(e){return !!e&&(e.tagName==='TEXTAREA'||(e.tagName==='INPUT'&&!skip.test(e.type)))&&!e.readOnly}
  function sync(){
    if(!vv) return;
    var h=vv.height*vv.scale;
    if(innerWidth!==width){width=innerWidth;full=0}
    full=Math.max(full,h,innerHeight);
    document.body.classList.toggle('kbd',typing(document.activeElement)&&full-h>150);
  }
  if(vv) vv.addEventListener('resize',sync);
  document.addEventListener('focusin',sync);
  document.addEventListener('focusout',function(){setTimeout(sync,120)});
  sync();
})();
/* v2.0.1: keyboard focus is never left hidden behind a floating bar */
document.addEventListener('focusin',function(e){
  var el=e.target; if(!el.matches||!el.matches(':focus-visible')||el.closest('dialog,#dock,#tabBar,#fab')) return;
  requestAnimationFrame(function(){
    var r=el.getBoundingClientRect(), hit=0;
    ['dock','tabBar','fab'].forEach(function(id){
      var b=document.getElementById(id); if(!b||!b.getClientRects().length) return;
      var q=b.getBoundingClientRect();
      if(r.right>q.left&&r.left<q.right&&r.bottom>q.top&&r.top<q.bottom) hit=Math.max(hit,r.bottom-q.top+12);
    });
    if(hit) scrollBy(0,hit);
  });
});
;
/* === source lines 12215-12215 id=r6-1 === */
(function(){var inApp=location.protocol==='content:'||/Android.*; wv\)/.test(navigator.userAgent);if(!inApp)return;var d=document.createElement('div');d.id='viewerWarn';d.setAttribute('role','alert');d.innerHTML='<b>Open this file in Chrome.</b> A file viewer may block choosing files or downloading your APK. Use \u22EE &gt; Open with &gt; Chrome, if offered.';var h=document.querySelector('header');h?h.after(d):document.body.prepend(d);})();
;
/* === source lines 12218-12218 id=r6-3 === */
(function(){function f(){var b=document.getElementById('coachAlt');if(!b)return;var d=b.textContent.trim()==='Try an example'?'none':'';if(b.style.display!==d)b.style.display=d}new MutationObserver(f).observe(document.body,{subtree:true,childList:true,characterData:true});f();})();
;
/* === source lines 12219-12219 id=r6-4 === */
(function(){var inApp=location.protocol==='content:'||/Android.*; wv\)/.test(navigator.userAgent);var i=document.getElementById('inDir');if(!inApp||!i)return;i.closest('label').style.display='none';var p=document.createElement('small');p.textContent='Have a folder? Zip it, then tap Open .zip.';i.closest('label').parentElement.after(p);})();
;
/* === source lines 12222-12222 id=r6-7 === */
(function(){var k=document.getElementById('doneKey'),a=document.querySelector('#doneDlg .dn-act');if(k&&a)a.after(k);})();
;
/* === source lines 12234-12239 id=r7-js === */
(function(){
var z=document.getElementById('zipBtn'),o=[].find.call(document.querySelectorAll('select'),function(e){return /add an \.html file/.test(e.textContent)});
if(o){o.classList.add('r7hide');var l=o.labels&&o.labels[0]||o.previousElementSibling;if(l)l.classList.add('r7hide')}
function f(){document.body.classList.toggle('nofiles',z.disabled)}
new MutationObserver(f).observe(z,{attributes:true});f();
})();
;
/* === source lines 12257-12266 id=r9-js === */
(function(){
var p=document.getElementById('pkgPrefixBtn');if(p)p.parentElement.classList.add('r9stack');
var box=[].find.call(document.querySelectorAll('input[type=checkbox]'),function(c){return c.labels&&c.labels[0]&&/status and navigation bars/.test(c.labels[0].textContent)});
var cols=[].filter.call(document.querySelectorAll('input[type=color]'),function(c){return c.id!=='bgColor'});
if(!box||cols.length<2)return;
var row=cols[0];while(row&&!row.contains(cols[1]))row=row.parentElement;
if(!row||row.contains(box))return;
function f(){row.classList.toggle('r9off',!box.checked)}
box.addEventListener('change',f);setInterval(f,500);f();
})();
;
/* === source lines 12271-12276 id=r10-js === */
(function(){
function fold(el,title,id){if(!el||el.closest('.r10'))return;var d=document.createElement('details');d.className='r10';d.id=id;var m=document.createElement('summary');m.textContent=title;el.before(d);d.append(m,el)}
var a=document.getElementById('playBtn'),b=document.getElementById('storeBtn');
while(a&&!(a.contains(b)&&/Contact email/.test(a.textContent)))a=a.parentElement;
if(a&&!a.contains(document.getElementById('buildBtn')))fold(a,'Publish to a store (Google Play, Microsoft)','r10store');
})();
;
/* === source lines 12277-12281 id=r11-js === */
document.addEventListener('click',function(e){
var b=e.target.closest('button');if(!b||b.textContent.indexOf('Export signing key')<0||!document.getElementById('keyExport').disabled)return;
e.stopImmediatePropagation();
var w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode())if(/Back up your key|No key yet/.test(n.nodeValue))n.nodeValue='No key yet. Build an APK or import a key first.';
},true);
;
