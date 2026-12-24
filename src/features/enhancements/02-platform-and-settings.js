/* === source lines 12284-12313 id=r13-js === */
(function(){
var p=document.getElementById('paste'),d=p&&p.closest('details');if(!d)return;
var x=document.createElement('div');x.id='siteBox';
x.innerHTML='<label for="siteUrl"><b>Or make an app from a website link</b></label><input id="siteUrl" type="url" inputmode="url" placeholder="https://example.com"><button type="button" id="siteBtn">Use this website</button><a id="siteOpen" target="_blank" rel="noopener" hidden style="display:block;padding:12px 0;min-height:44px">Open this link in the browser to check it</a><small id="siteMsg" role="status">The app will need internet. Some websites refuse to show inside another app and stay blank.</small>';
d.before(x);
var i=x.querySelector('input'),m=x.querySelector('#siteMsg'),last='';
var a=x.querySelector('#siteOpen');
i.addEventListener('input',function(){var v=i.value.trim();if(v&&!/^[a-z]+:/i.test(v))v='https://'+v;var u;try{u=new URL(v)}catch(e){}var ok=!!u&&u.protocol==='https:'&&!/\s/.test(i.value.trim())&&u.hostname.indexOf('.')>0&&!u.username&&!u.password;a.hidden=!ok;if(ok)a.href=u.href;else a.removeAttribute('href')});
i.onkeydown=function(e){if(e.key==='Enter'){e.preventDefault();x.querySelector('button').click()}};
x.querySelector('button').onclick=function(){
 if(i.value.trim().length>2000){m.textContent='That link is too long (over 2000 characters). Use the short version of the link.';return}
 var v=i.value.trim(),u;if(v&&!/^[a-z]+:/i.test(v))v='https://'+v;
 try{u=new URL(v)}catch(e){}
 if(u&&u.protocol==='http:'){m.textContent='Only secure links work. Start the link with https://';return}
 if(u&&/^(\d{1,3}(\.\d{1,3}){3}|\[.*\]|localhost)$/.test(u.hostname)){m.textContent='Number addresses and localhost cannot be used. Enter a website name, like https://example.com';return}
 if(/\s/.test(i.value.trim())||!u||u.hostname.indexOf('%')>=0||u.protocol!=='https:'||u.username||u.password||!/\.[a-z0-9-]{2,}\.?$/i.test(u.hostname)||!/^[a-z0-9.-]+$/i.test(u.hostname)||u.hostname.length>253||u.hostname.split('.').some(function(z){return z.length>63})){m.textContent='Enter a full https link, like https://example.com';return}
 var f=document.querySelectorAll('#fileList .file'),mine=last&&p.value===last&&f.length===1&&f[0].dataset.path==='index.html';
 if(!document.getElementById('zipBtn').disabled&&!mine){m.textContent='This project already has files. Tap + New project first.';return}
 var h=u.href.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
 var host=u.hostname.replace(/^www\./,'').replace(/\.$/,'');
 var parts=host.split('.'),at=parts.length-2;if(at>0&&/^(co|com|org|net|ac|gov|edu)$/.test(parts[at]))at--;var site=parts[at];
 if(/^xn--/.test(site)){var raw=i.value.trim().replace(/^https?:\/\//i,'').split(/[\/?#:]/)[0].toLowerCase().replace(/^www\./,'').replace(/\.$/,'').split('.');if(raw.length===parts.length&&!/^xn--|[%<>&"']/.test(raw[at]))site=raw[at]}
 var blocked=/(^|\.)(google\.[a-z.]+|youtube\.com|facebook\.com|instagram\.com|x\.com|twitter\.com|github\.com)$/.test(host)&&!/^(sites|docs)\.google\./.test(host);
 p.value=last='<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+site.split('-').filter(Boolean).map(function(w){return w.charAt(0).toUpperCase()+w.slice(1)}).join(' ')+'</title><style>html,body{margin:0;height:100%;font-family:sans-serif}iframe{border:0;width:100%;height:100%;display:block}div{position:fixed;inset:0;display:flex;flex-direction:column;gap:16px;align-items:center;justify-content:center;background:#fff;color:#111;text-align:center;padding:24px}div[hidden]{display:none}button{font-size:16px;padding:12px 24px}</style></head><body><iframe id="w" src="'+h+'" title="Website" allow="fullscreen; geolocation; camera; microphone; autoplay; clipboard-write"></iframe><div id="l" role="status">Loading…</div><div id="o" hidden role="alert"><b>No internet connection</b><button id="r">Try again</button></div><script>var w=document.getElementById("w"),o=document.getElementById("o"),l=document.getElementById("l"),ok=false;w.onload=function(){l.hidden=true;if(navigator.onLine)ok=true};function c(){o.hidden=navigator.onLine;if(!navigator.onLine)l.hidden=true}function again(){c();if(navigator.onLine&&!ok){l.hidden=false;w.src=w.src}}addEventListener("offline",c);addEventListener("online",again);document.getElementById("r").onclick=again;setTimeout(function(){l.hidden=true},15000);c();var h=o.querySelector("b");function t(){if(!navigator.onLine){h.textContent="No internet connection";return}fetch(w.src,{mode:"no-cors",cache:"no-store"}).then(function(){o.hidden=true},function(){h.textContent="Cannot reach this website";o.hidden=false;l.hidden=true})}document.getElementById("r").onclick=function(){if(!navigator.onLine){c();return}o.hidden=true;l.hidden=false;w.src=w.src;setTimeout(function(){l.hidden=true},15000);t()};addEventListener("offline",t);addEventListener("online",t);t()<\/script></body></html>';
 var lang=document.getElementById('pasteLang'),was=lang.value;lang.value='html';
 document.getElementById('pasteBtn').click();lang.value=was;
 var n=document.getElementById('internet');if(n&&!n.checked)n.click();
 m.textContent=blocked?'Added, but '+host+' usually refuses to show inside another app, so the app will probably be blank. Use a site you own or one that allows it.':'Added. Tap Preview on the Build page to check the website shows, then Build APK. If the site uses camera, microphone or location, switch that on in App options.';
};
})();
;
/* === source lines 12314-12320 id=r13-dmgquick === */
(function(){
  var q=document.getElementById('dmgQuick'), r=document.getElementById('dmgBtn'); if(!q||!r) return;
  function sync(){ q.disabled=r.disabled; var t=(r.textContent||'').trim(); q.textContent=/^Cancel/i.test(t)?t:'Mac .dmg'; q.setAttribute('aria-busy', /^Cancel/i.test(t)?'true':'false'); }
  q.addEventListener('click',function(){ if(!r.disabled || window.__dmgBusy) r.click(); });
  new MutationObserver(sync).observe(r,{attributes:true,attributeFilter:['disabled'],childList:true,characterData:true,subtree:true});
  sync(); setInterval(sync,500);
})();
;
/* === source lines 12321-12346 id=h2a-v271-settings === */
(function(){
  var LS={get:function(k){try{return localStorage.getItem(k)}catch(e){return null}},set:function(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}}};
  var de=document.documentElement;
  function sub(title,text){ var rows=document.querySelectorAll('#setCard .setRow'); for(var i=0;i<rows.length;i++){ var b=rows[i].querySelector('b'); if(b&&b.textContent===title){ var sm=rows[i].querySelector('small'); if(sm) sm.textContent=text; return rows[i]; } } }
  // Text size: Normal, Large, Extra large (the whole builder is zoomed, so it stays in proportion)
  var SIZES=[[1,'Normal'],[1.15,'Large'],[1.3,'Extra large']];
  function sizeIdx(){ var v=parseInt(LS.get('h2a-textsize'),10); return v>=0&&v<SIZES.length?v:0; }
  function applySize(){ var i=sizeIdx(); de.style.zoom=i?String(SIZES[i][0]):''; sub('Text size',SIZES[i][1]+'. Tap to change'); var r=sub('Text size',SIZES[i][1]+'. Tap to change'); if(r) r.setAttribute('aria-label','Text size: '+SIZES[i][1]+'. Tap to change'); }
  document.getElementById('textSizeBtn').onclick=function(){ LS.set('h2a-textsize',String((sizeIdx()+1)%SIZES.length)); applySize(); };
  // Reduce motion
  var rm=document.createElement('style'); rm.id='h2a-rm'; rm.textContent='*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}';
  function applyMotion(){ var on=LS.get('h2a-reducemotion')==='1'; if(on&&!rm.parentNode) document.head.appendChild(rm); if(!on&&rm.parentNode) rm.remove(); var r=sub('Reduce motion',on?'On. Tap to turn off':'Off. Tap to turn on'); if(r) r.setAttribute('aria-pressed',String(on)); }
  document.getElementById('motionBtn').onclick=function(){ LS.set('h2a-reducemotion',LS.get('h2a-reducemotion')==='1'?'0':'1'); applyMotion(); };
  // Keep my data safe: the signing key and projects live in this browser, which may clear them when space is low unless it agrees to keep them
  function persistTxt(p,keyDone){ return (p===true?'Protected: the browser will not clear your key and projects on its own.':p===false?'Not protected yet: the browser may clear your key and projects when space is low. Tap to ask it to keep them.':'This browser cannot say. Keep your key and project backups.'); }
  function refreshPersist(){ var q=navigator.storage&&navigator.storage.persisted?navigator.storage.persisted():Promise.resolve(null);
    q.then(function(p){ var t=persistTxt(p), ch=(document.getElementById('keyChip')||{}).textContent||'', done=/^\u2713/.test(ch), hasKey=!/No key yet/.test(ch)&&ch!==''; sub('Keep my data safe',t+(hasKey?(done?' Key backed up.':' Key NOT backed up: tap Export signing key.'):'')); },function(){ sub('Keep my data safe',persistTxt(null)); }); }
  document.getElementById('persistBtn').onclick=function(){
    if(!(navigator.storage&&navigator.storage.persist)){ sub('Keep my data safe','This browser cannot do that. Keep your key and project backups.'); return; }
    navigator.storage.persist().then(function(ok){ if(!ok){ var r=sub('Keep my data safe','The browser said no (it often needs the page to be installed or used for a while). Your key and projects are still saved; keep a backup file.'); } else refreshPersist(); },function(){ refreshPersist(); });
  };
  window.addEventListener('storage',function(){ refreshPersist(); });
  document.addEventListener('click',function(e){ if(e.target.closest&&e.target.closest('#keyExport,#keyNew,#keyImport,#keyVerifyIn'))setTimeout(refreshPersist,800); });
  var kc=document.getElementById('keyChip'); if(kc&&window.MutationObserver) new MutationObserver(refreshPersist).observe(kc,{childList:true,characterData:true,subtree:true});
  applySize(); applyMotion(); refreshPersist();
})();
;
/* === source lines 12347-12353 === */
// v2.81.0: search and "only on" filter for App options
(function(){const q=document.getElementById('optFind'),on=document.getElementById('optOnly'),msg=document.getElementById('optFindMsg');if(!q)return;
const ALIAS={gps:['location'],wifi:['internet'],photo:['camera'],qr:['camera'],record:['microphone'],audio:['microphone'],sleep:['awake'],compress:['shrink'],haptic:['vibrat'],splash:['loading screen'],copy:['selection']};
function run(){const w=q.value.trim().toLowerCase();let n=0;document.querySelectorAll('.ocat').forEach(c=>{let v=0;let par=false;c.querySelectorAll('.opt').forEach(o=>{const i=o.querySelector('input.sw');if(i)par=i.checked;const t=(function(){const c=o.cloneNode(true);c.querySelectorAll('button,.btn,[role=status]').forEach(function(x){x.remove()});return c.textContent.toLowerCase()})(),show=(!w||[w].concat(ALIAS[w]||[]).some(x=>t.includes(x)))&&(!on.checked||par);o.style.display=show?'':'none';if(show)v++});c.style.display=v||(!w&&!on.checked)?'':'none';n+=v});msg.hidden=!(w||on.checked);msg.textContent=n?n+(n===1?' option shown':' options shown'):'No option matches. Clear the search or the tick box.'}
q.addEventListener('input',run);on.addEventListener('change',run);document.addEventListener('change',e=>{if(on.checked&&e.target.matches('input.sw'))run()});document.addEventListener('click',()=>{if(on.checked)setTimeout(run,0)})})();
;
/* === source lines 12354-12379 === */
(function(){
var ids=['fullscreen','internet','cleartext','vibrate','camera','mic','geo','optImg','keepAwake','lockZoom','noSelect','noBounce','hideScroll','fastTap','noTapFlash','noImgDrag','smoothScroll','fixText','noCopy','calmMotion','showErrors','offlineBar','splash'];
var first=document.getElementById('fullscreen'),find=document.getElementById('optFind');
if(!first||!find)return;
var box=document.createElement('div');box.id='onSummary';box.setAttribute('aria-live','polite');
box.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:8px 0;align-items:center';
var host=find.closest('label')||find;host.parentNode.insertBefore(box,host);
var last='';
function name(e){var l=e.labels&&e.labels[0];var t=l?(l.querySelector('b,strong')||l).textContent:e.id;t=t.trim().split("\n")[0].slice(0,32);return t.charAt(0).toUpperCase()+t.slice(1)}
function draw(){
 var on=ids.map(function(i){return document.getElementById(i)}).filter(function(e){return e&&e.checked});
 var key=on.map(function(e){return e.id+e.disabled}).join();if(key===last)return;last=key;
 box.textContent='';
 var h=document.createElement('b');h.textContent='Turned on: '+on.length;h.style.width='100%';box.appendChild(h);
 on.forEach(function(e){var b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';
  b.textContent=name(e)+' ✕';b.setAttribute('aria-label','Turn off '+name(e));b.disabled=e.disabled;
  b.onclick=function(){if(e.checked)e.click();draw()};box.appendChild(b)});
 var ask=['camera','mic','geo'].filter(function(i){var e=document.getElementById(i);return e&&e.checked});
 if(ask.length){var p=document.createElement('small');p.style.width='100%';
  p.textContent='Your app can ask users for: '+ask.map(function(i){return {camera:'camera',mic:'microphone',geo:'location'}[i]}).join(', ')+'. Keep only what it needs.';box.appendChild(p)}
}
document.addEventListener('change',draw);document.addEventListener('click',function(){setTimeout(draw,0)});
setInterval(draw,1000);draw();
})();
;
/* === source lines 12380-12389 === */
(function(){
var ids=/^(fullscreen|internet|cleartext|vibrate|camera|mic|geo|optImg|keepAwake|awakeMins|lockZoom|noSelect|noBounce|hideScroll|fastTap|noTapFlash|noImgDrag|smoothScroll|fixText|noCopy|calmMotion|showErrors|offlineBar|offText|offPos|splash|splashLook|splashMin)$/,t;
document.addEventListener('change',function(e){
 if(!ids.test(e.target.id))return;
 clearTimeout(t);t=setTimeout(function(){var pv=document.getElementById('pv'),o=document.getElementById('pvOpts');
  if(pv&&o&&!pv.hidden&&o.checked)o.dispatchEvent(new Event('change'))},400);
});
})();
;
/* === source lines 12390-12398 === */
(function(){
var c=document.getElementById('cleartext'),n=document.getElementById('internet');if(!c||!n)return;
var m=document.createElement('p');m.id='netNote';m.style.cssText='margin:8px 0;font-weight:600';m.textContent='To allow http:// links, turn on internet access first.';
var row=c.closest('.opt')||c.parentNode;row.parentNode.insertBefore(m,row.nextSibling);
function u(){m.hidden=n.checked}
document.addEventListener('change',u);document.addEventListener('click',function(){setTimeout(u,0)});setInterval(u,1000);u();
})();
;
/* === source lines 12399-12412 === */
(function(){
var src=document.getElementById('iconCv'),at=document.getElementById('iconDrop');if(!src||!at)return;
var box=document.createElement('div');box.id='shapes';box.style.cssText='display:flex;gap:12px;flex-wrap:wrap;margin:8px 0';
var list=[['Circle','50%'],['Rounded','22%'],['Squircle','38%']].map(function(s){
 var f=document.createElement('figure');f.style.cssText='margin:0;text-align:center;font-size:.8rem';
 var c=document.createElement('canvas');c.width=c.height=96;c.setAttribute('role','img');c.setAttribute('aria-label','Icon cut to '+s[0]+' shape');
 c.style.cssText='width:48px;height:48px;display:block;border-radius:'+s[1];
 var t=document.createElement('figcaption');t.textContent=s[0];f.appendChild(c);f.appendChild(t);box.appendChild(f);return c});
at.parentNode.insertBefore(box,at.nextSibling);
function draw(){list.forEach(function(c){var x=c.getContext('2d');x.clearRect(0,0,96,96);x.drawImage(src,0,0,96,96)})}
setInterval(draw,700);draw();
})();
;
/* === source lines 12413-12424 === */
(function(){
var log=document.getElementById('log'),btn=document.getElementById('checkBtn'),inp=document.getElementById('inFiles');if(!log||!btn||!inp)return;
var box=document.createElement('div');box.id='missBox';box.hidden=true;box.style.cssText='margin:8px 0;width:100%';
var p=document.createElement('p');p.style.margin='0 0 6px';
var b=document.createElement('button');b.type='button';b.id='missAdd';b.style.minHeight='44px';b.textContent='Add missing files';b.onclick=function(){inp.click()};
box.appendChild(p);box.appendChild(b);log.parentNode.insertBefore(box,log);
function u(){var n=[],r=/"([^"]+)" is not in your files/g,m,t=log.textContent;while((m=r.exec(t)))if(n.indexOf(m[1])<0)n.push(m[1]);
 box.hidden=!n.length;var s='Missing: '+n.join(', ');if(p.textContent!==s)p.textContent=s}
new MutationObserver(u).observe(log,{childList:true,subtree:true,characterData:true});
})();
;
/* === source lines 12425-12436 === */
(function(){
var b=document.getElementById('projBackup');if(!b)return;
var p=document.createElement('p');p.id='bkWhen';p.style.cssText='margin:6px 0;font-size:.85rem;width:100%';
b.parentNode.parentNode.insertBefore(p,b.parentNode.nextSibling);
var K='h2a-last-backup';
function show(){var t=0;try{t=+localStorage.getItem(K)||0}catch(e){}
 if(!t){p.textContent='No project backup has been made in this browser yet.';return}
 var d=Math.floor((Date.now()-t)/864e5);p.textContent='Last project backup: '+new Date(t).toLocaleDateString()+(d>=30?'. That is over '+d+' days ago, so consider a new one.':'.')}
b.addEventListener('click',function(){try{if(!Object.keys(JSON.parse(localStorage.getItem('h2a-projects')||'{}')).length)return;localStorage.setItem(K,Date.now())}catch(e){}show()});show();
})();
;
/* === source lines 12438-12447 === */
(function(){
['gpMail','stMail'].forEach(function(id){var e=document.getElementById(id);if(!e)return;
 var m=document.createElement('small');m.id=id+'Warn';m.setAttribute('role','status');m.style.cssText='display:block;font-weight:600';m.hidden=true;
 m.textContent='Check this email address. Stores and users need one that works, like name@domain.com.';
 e.parentNode.insertBefore(m,e.nextSibling);
 function u(){var v=e.value.trim(),bad=!!v&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);m.hidden=!bad;e.setAttribute('aria-invalid',bad)}
 e.addEventListener('input',u);e.addEventListener('change',u);setInterval(u,1500);u()});
})();
;
/* === source lines 12448-12456 === */
(function(){
var t=document.getElementById('themeBtn');if(!t)return;
var b=document.createElement('button');b.type='button';b.className='small';b.id='textBig';b.textContent='A+';b.setAttribute('aria-label','Larger text');b.style.cssText='min-height:44px;min-width:44px';
t.parentNode.insertBefore(b,t);var K='h2a-big-text',on=false;try{on=localStorage.getItem(K)==='1'}catch(e){}
function set(){document.body.style.zoom=on?'1.15':'';b.setAttribute('aria-pressed',on)}
b.onclick=function(){on=!on;try{localStorage.setItem(K,on?'1':'0')}catch(e){}set()};set();
})();
;
/* === source lines 12457-12466 === */
(function(){
var b=document.getElementById('siteBtn'),i=document.getElementById('siteUrl'),n=document.getElementById('appName');if(!b||!i||!n)return;
b.addEventListener('click',function(){setTimeout(function(){
 if(!/^xn--/i.test(n.value))return;
 var p=i.value.trim().replace(/^[a-z]+:\/\//i,'').split(/[\/?#:]/)[0].replace(/^www\./i,'').split('.'),s=p[p.length-2];
 if(!s||/^xn--/i.test(s))return;
 n.value=s.charAt(0).toUpperCase()+s.slice(1);['input','change'].forEach(function(t){n.dispatchEvent(new Event(t,{bubbles:true}))})},300)});
})();
;
/* === source lines 12467-12481 === */
(function(){
var b=document.getElementById('siteBtn'),i=document.getElementById('siteUrl'),k=document.getElementById('pkg'),m=document.getElementById('siteMsg');if(!b||!i||!k||!m)return;
var bad=/^(abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|final|finally|float|for|goto|if|implements|import|instanceof|int|interface|long|native|new|package|private|protected|public|return|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|try|void|volatile|while|true|false|null)$/;
b.addEventListener('click',function(){setTimeout(function(){
 if(!/^Added\./.test(m.textContent)||!/^com\.example\./.test(k.value))return;
 var v=i.value.trim(),u;try{u=new URL(/^https:/i.test(v)?v:'https://'+v)}catch(e){return}
 var typedHost=v.replace(/^[a-z]+:\/\//i,'').split(/[\/?#:]/)[0];
 var readable=typedHost.normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
 var parts=(/^[a-z0-9.-]+$/i.test(readable)?readable:u.hostname).toLowerCase().replace(/^www\./,'').replace(/\.$/,'').split('.').reverse().map(function(s){s=s.replace(/[^a-z0-9_]/g,'');return !/^[a-z]/.test(s)||bad.test(s)?'a'+s:s});
 k.value=parts.concat('app').join('.');['input','change'].forEach(function(t){k.dispatchEvent(new Event(t,{bubbles:true}))});
 m.textContent+=' Package name set to '+k.value+'. Change it before publishing if this is not your own website.';
},500)});
})();
;
/* === source lines 12482-12503 === */
(function(){
var bb=document.getElementById('buildBtn'),n=document.getElementById('appName'),k=document.getElementById('pkg'),x=document.getElementById('keyExport');if(!bb||!n||!k)return;
var box=document.createElement('div');box.id='shareReady';box.style.cssText='margin:10px 0;width:100%';
bb.parentNode.parentNode.insertBefore(box,bb.parentNode.nextSibling);
var K='h2a-key-exported',last='';
var pd=document.getElementById('pwDlg');if(pd)pd.addEventListener('close',function(){setTimeout(function(){draw()},1500)}); // only a saved key file counts as exported
function draw(){
 var saved=false;try{saved=localStorage.getItem(K)==='1'}catch(e){}
 var src=(document.getElementById('iconSrc')||{}).textContent||'';
 var list=[[n.value.trim()&&n.value.trim()!=='My Web App','Give your app its own name'],
  [k.value&&!/^com\.example\./.test(k.value),'Use your own package name, not com.example'],
  [!/letter|auto|initial/i.test(src),'Choose your own icon'],
  [saved,'Export your signing key and keep it safe']];
 var key=list.map(function(r){return r[0]?1:0}).join('');if(key===last)return;last=key;
 box.textContent='';var h=document.createElement('b');
 h.textContent='Ready to share? '+(key.split('1').length-1)+' of 4 done';box.appendChild(h);
 list.forEach(function(r){var d=document.createElement('div');d.textContent=(r[0]?'✓ ':'○ ')+r[1];box.appendChild(d)});
}
setInterval(draw,1000);draw();
})();
;
/* === source lines 12504-12524 === */
// v3.3.0: My preset (your own switches and sub-settings, kept in this browser)
(function () {
  const KEY = 'h2aMyPreset', SUB = ['imgMax', 'imgMin', 'imgQ', 'awakeMins', 'offText', 'offPos', 'splashLook', 'splashMin'];
  const SW = ['fullscreen', 'internet', 'optImg', 'keepAwake', 'lockZoom', 'noSelect', 'noBounce', 'hideScroll', 'fastTap', 'noTapFlash', 'noImgDrag', 'smoothScroll', 'fixText', 'noCopy', 'calmMotion', 'keepScroll', 'showErrors', 'showErrors', 'offlineBar', 'splash'];
  const el = id => document.getElementById(id), say = t => { el('presetMsg').hidden = false; el('presetMsg').textContent = t; };
  const fire = e => ['input', 'change'].forEach(n => e.dispatchEvent(new Event(n, { bubbles: true })));
  el('mySave').onclick = () => {
    const d = { sw: {}, sub: {} };
    SW.forEach(i => d.sw[i] = el(i).checked); SUB.forEach(i => d.sub[i] = el(i).value);
    try { localStorage.setItem(KEY, JSON.stringify(d)); say('Saved as My preset.'); } catch (e) { say('This browser would not save the preset.'); }
  };
  el('myUse').onclick = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!d || !d.sw || !d.sub) return say('No preset saved yet. Set your switches, then tap Save as my preset.');
    window.H2A_presetStep(() => SW.forEach(i => { const e = el(i); if (i in d.sw && e.checked !== !!d.sw[i]) { e.checked = !!d.sw[i]; fire(e); } }));
    SUB.forEach(i => { if (typeof d.sub[i] === 'string') { el(i).value = d.sub[i]; fire(el(i)); } });
    say('My preset applied. Device permissions were not changed.');
  };
})();
;
/* === source lines 12525-12543 === */
(function(){
var f=document.getElementById('optOnly'),ids='fullscreen internet cleartext manualPerm vibrate camera mic geo optImg keepAwake lockZoom noSelect noBounce hideScroll fastTap noTapFlash noImgDrag smoothScroll fixText noCopy calmMotion showErrors offlineBar splash'.split(' ');
if(!f)return;
var box=document.createElement('div'),b=document.createElement('button'),m=document.createElement('span');
box.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0';
b.type='button';b.className='btn';b.id='optCopy';b.textContent='Copy list of switched-on options';
m.setAttribute('role','status');box.append(b,m);
var at=f.closest('label')||f;at.after(box);
b.onclick=function(){
var on=ids.map(function(i){return document.getElementById(i)}).filter(function(e){return e&&e.checked&&!e.disabled});
var t=on.map(function(e){var l=document.getElementById(e.getAttribute('aria-labelledby'))||e.labels&&e.labels[0];return '- '+(l?l.textContent.trim().replace(/\s+/g,' '):e.id)}).join('\n');
var dir=document.querySelector('input[name=orientSeg]:checked');t+=(t?'\n':'')+'Screen direction: '+({p:'Portrait',l:'Landscape'}[dir&&dir.value]||'Auto-rotate');
var done=function(){m.textContent='Copied '+on.length+' options.'};
var old=function(){var x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();var ok=document.execCommand('copy');x.remove();if(ok)done();else m.textContent='Could not copy. Your browser blocked it.'};
if(navigator.clipboard)navigator.clipboard.writeText(t).then(done,old);else old();
};
})();
;
/* === source lines 12544-12569 === */
(function(){
var after=document.getElementById('optCopy');if(!after)return;
var b=document.createElement('button'),m=document.createElement('span');
b.type='button';b.className='btn';b.id='permShow';b.textContent='Show permissions the app will ask for';
m.id='permList';m.setAttribute('role','status');m.style.flexBasis='100%';
after.parentNode.append(b,m);
function on(i){return document.getElementById(i).checked}
b.onclick=async function(){
var use={cam:false,mic:false,geo:false,vib:false},skipped=0,at={};
if(!on('manualPerm'))for(var f of window.H2A_files().slice()){
if(!/\.(html?|js|mjs|cjs|jsx|tsx?|vue|svelte)$/i.test(f.path))continue;
try{var r=window.H2A_detectHardware([{path:f.path,data:await f.get()}]);for(var k in use){use[k]=use[k]||r[k];if(r[k]&&!at[k])at[k]=f.path}}catch(e){skipped++}
}
var l=[];
[['internet',0,'Internet'],['vibrate','vib','Vibration'],['camera','cam','Camera'],['mic','mic','Microphone'],['geo','geo','Location']].forEach(function(x){
if(on(x[0]))l.push(x[2]);else if(x[1]&&use[x[1]])l.push(x[2]+' (found in '+at[x[1]]+')')});
var why={Internet:'to load online content',Vibration:'to give vibration feedback',Camera:'to take photos or scan with the camera',Microphone:'to record or recognise your voice',Location:'to know where you are'};
var notes=l.map(function(t){var n=t.split(' (')[0];return n+': used '+why[n]+'.'}).join('\n');
m.textContent=(l.length?'This app will ask for: '+l.join(', ')+'.':'This app will ask for no permissions.')+(skipped?' '+skipped+' file(s) could not be read.':'');
if(notes){var c=document.createElement('button');c.type='button';c.className='small';c.id='permWhy';c.style.cssText='min-height:44px;margin-left:8px';c.textContent='Copy permission reasons';
c.onclick=async function(){try{await navigator.clipboard.writeText(notes);c.textContent='Copied'}catch(e){c.textContent='Could not copy'}};m.appendChild(c)}
};
document.addEventListener('change',function(){m.textContent=''});
})();
;
/* === source lines 12571-12582 === */
(function(){
var v=document.getElementById('verName');if(!v)return;
var b=document.createElement('button');b.type='button';b.className='btn';b.id='verUp';b.textContent='Raise version name';
(v.closest('.grid2')||v.closest('label')||v).after(b);b.style.marginTop='8px';
b.onclick=function(){
var t=v.value.trim()||'1.0',m=t.match(/^(.*?)(\d+)(\D*)$/);
v.value=m?m[1]+(BigInt(m[2])+1n).toString().padStart(m[2].length,'0')+m[3]:t+'.1';
v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}));
};
})();
;
/* === source lines 12583-12591 === */
(function(){
var c=document.getElementById('optCopy');if(!c)return;
var box=c.parentNode,d=document.createElement('details'),s=document.createElement('summary');
d.id='optTools';s.textContent='Option tools: copy list, permissions, page behaviour';
s.style.cssText='min-height:44px;cursor:pointer;padding:10px 0';
box.before(d);d.append(s,box);
})();
;
/* === source lines 12592-12594 === */
/* step 2: Copy package ID button */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const p=pid();if(p){const b=mk('Copy package ID',()=>{copy(b,p.value||p.placeholder)});b.id='xPid';p.after(b)}})();
;
/* === source lines 12595-12597 === */
/* step 3: Save file list button */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const b=mk('Save file list (.txt)',()=>save('file-list.txt',$('fileSum').textContent+'\n\n'+[...$('fileList').children].map(r=>{const w=document.createTreeWalker(r,4),a=[];let n;while(n=w.nextNode())if(!n.parentElement.closest('button')&&n.textContent.trim())a.push(n.textContent.trim());return a.join('  ')}).filter(Boolean).join('\n')));b.id='xList';$('fileList').after(b)})();
;
/* === source lines 12598-12600 === */
/* step 4: Press / to search options */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};addEventListener('keydown',e=>{if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){e.preventDefault();for(let d=$('optFind');d;d=d.parentElement)if(d.tagName==='DETAILS')d.open=true;for(const t of document.querySelectorAll('[role=tab]')){if($('optFind').offsetParent)break;t.click()}$('optFind').focus()}})})();
;
/* === source lines 12601-12603 === */
/* step 5: Escape clears the option search */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};$('optFind').addEventListener('keydown',e=>{if(e.key==='Escape'){e.target.value='';e.target.dispatchEvent(new Event('input',{bubbles:true}))}})})();
;
/* === source lines 12604-12606 === */
/* step 9: App name length counter */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const i=$('appName'),o=document.createElement('small');o.id='xCnt';const u=()=>o.textContent=i.value.length>12?'A phone may cut this name under the icon.':'';i.after(o);i.addEventListener('input',u);setInterval(u,1000);u()})();
;
/* === source lines 12607-12609 === */
/* step 3: Line and character count for pasted code */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const t=$('paste'),o=document.createElement('small');o.id='xCode';t.after(o);const u=()=>o.textContent=t.value?t.value.split('\n').length+' lines, '+t.value.length+' characters':'';t.addEventListener('input',u);setInterval(u,800)})();
;
/* === source lines 12610-12612 === */
/* step 4: Clear pasted code, with undo */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const t=$('paste');let old='';const b=mk('Clear box',()=>{if(t.value){old=t.value;t.value='';b.textContent='Undo clear'}else if(old){t.value=old;b.textContent='Clear box'}t.dispatchEvent(new Event('input',{bubbles:true}))});b.id='xClr';t.after(b);t.addEventListener('input',()=>{if(t.value)b.textContent='Clear box'})})();
;
/* === source lines 12613-12615 === */
/* step 5: Open or close all sections */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};let open=false;const b=mk('Open all sections',()=>{open=!open;document.querySelectorAll('details').forEach(d=>d.open=open);b.textContent=open?'Close all sections':'Open all sections'});b.id='xAll';$('optFind').after(b)})();
;
/* === source lines 12616-12618 === */
/* step 6: Notice when the internet is off */
(()=>{const $=i=>document.getElementById(i),mk=(t,f)=>{const b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent=t;b.onclick=f;return b},copy=(b,v)=>navigator.clipboard.writeText(v).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser'),pid=()=>$('appId')||$('pkg')||$('pkgId')||$('packageId'),save=(n,v)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v]));a.download=n;a.click()};const o=document.createElement('p');o.id='xNet';o.setAttribute('role','status');o.textContent='You are offline. Downloading extra compilers needs internet.';document.querySelector('h1').after(o);const u=()=>o.hidden=navigator.onLine;addEventListener('online',u);addEventListener('offline',u);u()})();
;
/* === source lines 12621-12635 === */
/* one build status line */
(()=>{const $=i=>document.getElementById(i),name=document.title,o=document.createElement('p');o.id='xState';o.setAttribute('role','status');$('result').before(o);
let start=0,prev='',done=0,took='';
const link=()=>$('result').querySelector('a[download$=".apk"]')?.getAttribute('href')||'';
$('buildBtn').addEventListener('click',()=>{prev=link();start=Date.now();done=0},true);
const set=(e,v)=>{if(e.textContent!==v)e.textContent=v};
setInterval(()=>{const h=link(),stale=/changed something after/.test($('result').innerText||$('result').textContent);
if(start&&h&&h!==prev&&!stale){done=Date.now();took=((done-start)/1000).toFixed(1);start=0}
else if(start&&!$('buildBtn').disabled&&Date.now()-start>15000)start=0;
let text='',title=name;
if(start)title='Building - '+name;
else if(done&&stale)text='You changed something since the last build. Build again.';
else if(done&&h){const m=Math.floor((Date.now()-done)/60000);text=(m?'Built '+m+' min ago':'Built just now')+' (took '+took+' s)';title='Ready - '+name}
set(o,text);if(document.title!==title)document.title=title},250)})();
;
/* === source lines 12636-12638 === */
/* reset the Copied label */
(()=>{const b=document.getElementById('xPid');if(b)b.addEventListener('click',()=>{clearTimeout(b.t);b.t=setTimeout(()=>b.textContent='Copy package ID',2000)})})();
;
/* === source lines 12640-12646 === */
/* explain greyed-out platform buttons */
(()=>{const b=document.getElementById('macBtn');let d=b;while(d&&d.tagName!=='DETAILS')d=d.parentElement;if(!d)return;
const o=document.createElement('div');o.id='xNeed';o.setAttribute('role','status');o.style.margin='10px 0';
o.innerHTML='<p style="margin:0 0 8px">These buttons are greyed out because no files are added yet.</p><button type="button" class="small" style="min-height:44px">Add files</button>';
o.querySelector('button').onclick=()=>document.querySelector('#tabBar button').click();
d.querySelector('summary').after(o);const u=()=>o.hidden=!(b.disabled&&!document.getElementById('fileList').children.length);setInterval(u,300);u()})();
;
/* === source lines 12647-12655 id=r15-clip === */
(()=>{const t=document.getElementById('paste'),u=document.getElementById('pasteBtn');if(!t||!u||!(navigator.clipboard&&navigator.clipboard.readText))return;
const b=document.createElement('button');b.type='button';b.id='clipBtn';b.className='small';b.textContent='Paste from clipboard';b.style.cssText='min-height:44px;margin:0 8px 0 0';
const n=document.createElement('div');n.setAttribute('role','status');
b.onclick=async()=>{let v='';try{v=await navigator.clipboard.readText()}catch(e){n.textContent='Clipboard access was blocked. Long-press the box and choose Paste.';return}
if(!v.trim()){n.textContent='The clipboard has no text.';return}
t.value=v;t.dispatchEvent(new Event('input',{bubbles:true}));n.textContent='Pasted '+v.length+' characters. Now press “Use as index.html”.'};
u.before(b);u.after(n)})();
;
/* === source lines 12656-12662 id=r15-hex === */
['bgColor','statusColor','navColor','iconColor'].forEach(id=>{const c=document.getElementById(id);if(!c)return;const h=document.createElement('input');h.type='text';h.id=id+'Hex';h.maxLength=7;h.spellcheck=false;h.setAttribute('aria-label','Colour code for '+id.replace('Color',' colour'));h.style.cssText='width:7.5em;min-height:44px;margin:0 6px';
const show=()=>{if(document.activeElement!==h){h.value=c.value.toUpperCase();h.disabled=c.disabled}};
h.oninput=()=>{const m=h.value.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);if(!m||(m[1].length===3&&document.activeElement===h))return;c.value='#'+m[1];['input','change'].forEach(t=>c.dispatchEvent(new Event(t,{bubbles:true})))};
h.onchange=()=>{const m=h.value.trim().match(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i);if(m){c.value='#'+m[1]+m[1]+m[2]+m[2]+m[3]+m[3];['input','change'].forEach(t=>c.dispatchEvent(new Event(t,{bubbles:true})))}h.value=c.value.toUpperCase()};
c.after(h);show();setInterval(show,500)});
;
/* === source lines 12663-12670 id=r15-checkcopy === */
(()=>{const c=document.getElementById('checkBtn'),l=document.getElementById('log');if(!c||!l)return;const b=document.createElement('button');b.type='button';b.id='checkCopyBtn';b.className=c.className;b.textContent='Copy check results';b.style.minHeight='44px';
const n=document.createElement('div');n.setAttribute('role','status');
b.onclick=async()=>{if(c.disabled){n.textContent='Add your files first.';return}const before=l.textContent.length;c.click();b.disabled=true;let t='',last=-1;for(let i=0;i<40&&!(t&&t.length===last);i++){last=t.length;await new Promise(r=>setTimeout(r,500));t=[...l.children].map(e=>e.textContent).join('\n');t=l.textContent.length>before?t:''}
b.disabled=false;const all=[...l.children].map(e=>e.textContent),from=all.map(x=>/^Check/i.test(x.trim())&&!/found/i.test(x)).lastIndexOf(true),out=all.slice(Math.max(from,0)).join('\n');
try{await navigator.clipboard.writeText(out);n.textContent='Check results copied.'}catch(e){n.textContent='Could not copy. Use Copy log instead.'}};
c.after(b);b.parentElement.after(n)})();
;
/* === source lines 12671-12674 id=r15-swap === */
(()=>{const w=document.getElementById('winW'),h=document.getElementById('winH'),p=document.querySelector('[data-w][data-h]');if(!w||!h||!p)return;const b=document.createElement('button');b.type='button';b.id='winSwap';b.className=p.className;b.textContent='Swap width and height';b.style.minHeight='44px';
b.onclick=()=>{const a=w.value;w.value=h.value;h.value=a;[w,h].forEach(e=>['input','change'].forEach(n=>e.dispatchEvent(new Event(n,{bubbles:true}))))};p.parentElement.after(b)})();
;
/* === source lines 12675-12682 id=r16-why === */
(()=>{const $=i=>document.getElementById(i),c=$('checkBtn'),k=$('checkCopyBtn'),x=$('iosPwa');if(!c||!x)return;
const g=x.closest('.tg'),n=document.createElement('button');if(!g)return;n.type='button';n.id='platWhy';n.textContent='These buttons are off because no files are added yet. Tap here to add files.';
n.style.cssText='display:block;width:100%;min-height:44px;margin:0 0 10px;height:auto;white-space:normal;line-height:1.4';g.before(n);
n.onclick=()=>{if(window.h2aShowTab)h2aShowTab('projects',false);$('exampleBtn').scrollIntoView({block:'center'})};
const sync=()=>{n.hidden=!!document.querySelector('#fileList .file');if(k)k.disabled=c.disabled};
new MutationObserver(sync).observe(c,{attributes:true});new MutationObserver(sync).observe($('fileList'),{childList:true,subtree:true});sync()})();
;
/* === source lines 12683-12690 === */
(()=>{const $=i=>document.getElementById(i),v=$('verName'),h=document.createElement('div');h.className='hint';h.id='verNameWarn';h.style.color='var(--warn)';h.setAttribute('role','status');h.hidden=true;v.after(h);
const chk=()=>{const t=v.value.trim();h.hidden=!t||/^\d+(\.\d+){0,2}$/.test(t);h.textContent='Use numbers like 1.2.3. Some build targets change other names to 1.0.'};
v.addEventListener('input',chk);v.addEventListener('change',chk);addEventListener('load',chk);document.addEventListener('click',()=>setTimeout(chk,0));chk();
const b=document.createElement('button');b.type='button';b.className='small';b.id='swapCol';b.style.minHeight='44px';b.textContent='Swap icon and background colours';
b.onclick=()=>{const a=$('bgColorHex').value,c=$('iconColorHex').value;for(const [i,x] of [['bgColorHex',c],['iconColorHex',a]]){$(i).value=x;for(const t of ['input','change'])$(i).dispatchEvent(new Event(t,{bubbles:true}))}};
$('bgFromIcon').after(b)})();
;
/* === source lines 12691-12697 === */
(()=>{const $=i=>document.getElementById(i),b=document.createElement('button');b.type='button';b.className='small';b.id='pwMake';b.style.minHeight='44px';b.textContent='Suggest a strong passphrase';
$('pw2').after(b);
b.onclick=()=>{const c='abcdefghjkmnpqrstuvwxyz23456789',n=new Uint8Array(1),o=[];while(o.length<16){crypto.getRandomValues(n);if(n[0]<c.length*8)o.push(c[n[0]%c.length])}
const p=o.join('').match(/.{4}/g).join('-');$('pw1').value=$('pw2').value=p;$('pw1').type=$('pw2').type='text';if($('pwShow'))$('pwShow').checked=true;$('pwErr').textContent='Write this passphrase down before you press OK. It cannot be recovered.'};
new MutationObserver(()=>{b.hidden=$('pw2').hidden}).observe($('pw2'),{attributes:true,attributeFilter:['hidden']})})();
;
/* === source lines 12698-12703 === */
(()=>{const $=i=>document.getElementById(i),c=$('checkBtn'),k=$('checkCopyBtn'),l=$('log');if(!c||!k||!l)return;const b=document.createElement('button');b.type='button';b.id='checkSaveBtn';b.className=k.className;b.style.minHeight='44px';b.textContent='Save check results (.txt)';
b.onclick=async()=>{if(c.disabled)return;b.disabled=true;const old=new Set(l.children),fresh=()=>[...l.children].filter(e=>!old.has(e));c.click();let last=-1;for(let i=0;i<40&&!(fresh().length&&fresh().length===last);i++){last=fresh().length;await new Promise(r=>setTimeout(r,500))}
const t=fresh().map(e=>e.textContent).join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain'}));a.download='check-results.txt';a.click();b.disabled=false};
k.after(b)})();
;
/* === source lines 12704-12714 === */
(()=>{const $=i=>document.getElementById(i),at=$('sumIn');if(!at)return;const blobs=new Map(),make=URL.createObjectURL.bind(URL);let last=null;
URL.createObjectURL=o=>{const u=make(o);if(o instanceof Blob)blobs.set(u,o);if(blobs.size>30)blobs.delete(blobs.keys().next().value);return u};
const note=a=>{if(a.download&&blobs.has(a.href))last={n:a.download,b:blobs.get(a.href)}},click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){note(this);return click.call(this)};
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[download]');if(a)note(a)},true);
const b=document.createElement('button');b.type='button';b.className='small';b.id='sumLast';b.style.minHeight='44px';b.textContent='Checksum of last download';
b.onclick=async()=>{const o=$('sumOut');o.hidden=false;if(!last){o.textContent='Nothing downloaded yet. Build or save something first.';return}
const h=await crypto.subtle.digest('SHA-256',await last.b.arrayBuffer());o.textContent=last.n+': '+[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')};
(at.closest('label')||at).after(b)})();
;
/* === source lines 12715-12720 === */
addEventListener('load',()=>setTimeout(()=>{const r=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Run self-test'));if(!r)return;
const b=r.cloneNode(false);b.removeAttribute('id');b.id='appInfo';b.textContent='Save app info (.txt) for a bug report';b.style.minHeight='44px';
b.onclick=()=>{const t=['Universal App Builder '+window.H2A_VERSION,'Browser: '+navigator.userAgent,'Screen: '+innerWidth+' x '+innerHeight,'Online: '+navigator.onLine,'Signing tools available: '+!!(window.crypto&&crypto.subtle)].join('\n'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/plain'}));a.download='universal-app-builder-info.txt';a.click()};
r.after(b)},0));
;
/* === source lines 12721-12749 === */
(function(){ // v0.0.2: package ID box inside Stores, so Play and .aab can be unblocked without leaving
  var at=document.getElementById('stNote'), pkg=document.getElementById('pkg'); if(!at||!pkg) return;
  var box=document.createElement('div'); box.id='stPkg'; box.className='stx';
  box.innerHTML='<label class="f"><span>Package ID for the stores</span><input type="text" id="stPkgIn" maxlength="100" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="com.yourname.appname" aria-describedby="stPkgMsg"></label><p class="hint" id="stPkgMsg" role="status"></p><button type="button" class="small" id="stPkgUse" style="min-height:44px">Use this ID</button>';
  at.parentNode.insertBefore(box,at);
  var inp=box.querySelector('input'), msg=box.querySelector('p'), use=box.querySelector('button'), dirty=false, last='';
  var reserved=/^(abstract|assert|boolean|break|byte|case|catch|char|class|const|continue|default|do|double|else|enum|extends|final|finally|float|for|goto|if|implements|import|instanceof|int|interface|long|native|new|package|private|protected|public|return|short|static|strictfp|super|switch|synchronized|this|throw|throws|transient|try|void|volatile|while|true|false|null)$/;
  function why(v){
    if(/^com\.example(\.|$)/.test(v)) return 'com.example is a test ID. Google Play refuses it. Type your own, like com.yourname.appname.';
    if(!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v)) return 'Use lowercase letters, numbers and _, in two or more parts joined by dots. Each part starts with a letter.';
    var bad=v.split('.').filter(function(p){return reserved.test(p)})[0];
    return bad?'"'+bad+'" is a reserved word and cannot be a part of the ID.':'';
  }
  function show(){
    var v=inp.value.trim(), w=why(v), same=v===pkg.value.trim(), t=w||(same?'This ID is ready. It can never change after your first upload.':'Press "Use this ID" to apply it.');
    if(msg.textContent!==t) msg.textContent=t;
    inp.setAttribute('aria-invalid',w?'true':'false'); use.disabled=!!w||same;
  }
  function sync(){ if(pkg.value!==last){ last=pkg.value; dirty=false; } if(!dirty&&document.activeElement!==inp&&inp.value!==last) inp.value=last; show(); }
  inp.addEventListener('input',function(){dirty=true;show()});
  use.addEventListener('click',function(){
    pkg.value=inp.value.trim(); pkg.dataset.auto='';
    ['input','change','blur'].forEach(function(t){pkg.dispatchEvent(new Event(t,{bubbles:true}))});
    last=''; sync();
  });
  setInterval(sync,800); sync();
})();
;
/* === source lines 12750-12769 === */
(function(){ // v0.0.5: paste the Partner Center "Product identity" text and fill the three Microsoft Store boxes
  var first=document.getElementById('msName'); if(!first) return;
  var row=first.closest('label')||first.parentNode;
  var box=document.createElement('div');
  box.innerHTML='<label class="f"><span>Paste from Partner Center (Product identity page)</span><textarea id="msPaste" rows="3" spellcheck="false" placeholder="Copy the whole page text and paste it here"></textarea></label><p class="hint" id="msPasteMsg" role="status"></p>';
  row.parentNode.insertBefore(box,row);
  var ta=box.querySelector('textarea'), msg=box.querySelector('p');
  ta.addEventListener('input',function(){
    var t=ta.value, got=[];
    [['msName',/Package\/Identity\/Name\s*:?\s*([A-Za-z0-9][-.A-Za-z0-9]{2,49})/i,'name'],
     ['msPub',/Package\/Identity\/Publisher\s*:?\s*(CN=[^\r\n\t]+)/i,'publisher'],
     ['msPubName',/Package\/Properties\/PublisherDisplayName\s*:?[ \t]*\r?\n?[ \t]*([^\r\n\t]+)/i,'display name']].forEach(function(f){
      var m=f[1].exec(t); if(!m) return; var e=document.getElementById(f[0]); e.value=m[1].trim(); got.push(f[2]);
      ['input','change'].forEach(function(n){e.dispatchEvent(new Event(n,{bubbles:true}))});
    });
    msg.textContent=!t.trim()?'':got.length?'Filled: '+got.join(', ')+(got.length<3?'. Type the rest by hand.':'.'):'Nothing found. The text needs the labels, such as Package/Identity/Name.';
  });
})();
;
/* === source lines 12770-12776 === */
/* v0.0.8: remember the options filter and the Everything (.zip) choices */
(function(){var K='h2a.viewChoices',v={};try{v=JSON.parse(localStorage.getItem(K))||{}}catch(e){}
['optOnly','all_exeBtn','all_linuxBtn','all_macBtn','all_dmgBtn','all_iosPwa'].forEach(function(id){var e=document.getElementById(id);if(!e)return;
if(typeof v[id]==='boolean'&&e.checked!==v[id]){e.checked=v[id];e.dispatchEvent(new Event('change',{bubbles:true}))}
e.addEventListener('change',function(){v[id]=e.checked;try{localStorage.setItem(K,JSON.stringify(v))}catch(x){}})})})();
;
/* === source lines 12777-12787 === */
/* v0.0.9: tidy version name; copy app details */
(function(){var v=document.getElementById('verName'),c=document.getElementById('verCode');if(!v||!c)return;
v.addEventListener('change',function(){var t=v.value.trim()||'1.0';if(t!==v.value){v.value=t;v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}))}});
var b=document.createElement('button');b.type='button';b.id='copyDetails';b.className='btn';b.textContent='Copy app details';b.style.cssText='min-height:44px;margin:8px 0';
b.onclick=function(){var g=function(i){return document.getElementById(i).value},t='App name: '+g('appName')+'\nPackage ID: '+g('pkg')+'\nVersion name: '+g('verName')+'\nVersion code: '+g('verCode');
var done=function(m){b.textContent=m;setTimeout(function(){b.textContent='Copy app details'},2000)};
var old=function(){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();done(ok?'Copied':'Copy failed')};
navigator.clipboard?navigator.clipboard.writeText(t).then(function(){done('Copied')},old):old()};
(c.closest('.f')||c.parentNode).appendChild(b)})();
;
/* === source lines 12788-12796 === */
/* v0.0.10: colour boxes accept colour names and say why a value was refused */
document.addEventListener('change',function(e){var t=e.target;if(!t.id||!/ColorHex$/.test(t.id))return;
var v=t.value.trim(),n=document.getElementById(t.id+'Note');
if(!n){n=document.createElement('div');n.id=t.id+'Note';n.setAttribute('role','status');n.style.cssText='width:100%;font-size:13px';t.parentNode.insertAdjacentElement('afterend',n)}
n.textContent='';if(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v))return;
var x=document.createElement('canvas').getContext('2d');x.fillStyle='#010203';x.fillStyle=v;var h=x.fillStyle;
if(h!=='#010203'&&h.charAt(0)==='#'){t.value=h.toUpperCase();t.dispatchEvent(new Event('input',{bubbles:true}))}else if(v)n.textContent='⚠ "'+v+'" is not a colour. Use a name like red, or a code like #1E3A8A. The last colour is kept.'},true);
;
/* === source lines 12797-12805 === */
/* v0.0.11: one tap turns device permissions off; tap again to undo */
(function(){var g=document.getElementById('geo');if(!g)return;var last=[],b=document.createElement('button');
b.type='button';b.id='permOff';b.className='btn';b.style.cssText='min-height:44px;margin:8px 0';var T='Turn off camera, mic, location and vibration';b.textContent=T;
var set=function(i,on){var e=document.getElementById(i);if(e&&!e.disabled&&e.checked!==on)e.click()};
b.onclick=function(){var on=['camera','mic','geo','vibrate'].filter(function(i){var e=document.getElementById(i);return e&&e.checked&&!e.disabled});
if(on.length){last=on;on.forEach(function(i){set(i,false)});b.textContent='Undo: turn them back on'}else{last.forEach(function(i){set(i,true)});last=[];b.textContent=T}};
var l=g.closest('label')||g.parentNode;l.parentNode.appendChild(b)})();
;
/* === source lines 12806-12815 === */
/* v2.70.0: raise the version code alone, or name and code together for an update */
(function(){var c=document.getElementById('verCode'),r=document.getElementById('verBump'),m=document.getElementById('verMsg');if(!c||!r||!m)return;
function add(id,text,fn){var b=document.createElement('button');b.type='button';b.className='small';b.id=id;b.textContent=text;b.style.minHeight='44px';b.onclick=fn;m.before(b)}
function up(){var v=+c.value;if(!(Number.isInteger(v)&&v>=1&&v<2100000000)){m.textContent='The version code cannot be raised from this value.';return false}
c.value=v+1;['input','change'].forEach(function(n){c.dispatchEvent(new Event(n,{bubbles:true}))});return true}
add('codeBump','Raise version code',function(){if(up())m.textContent='Version code is now '+c.value+'.'});
add('bothBump','Raise both for an update',function(){if(!up())return;r.click();m.textContent='Version '+document.getElementById('verName').value+', code '+c.value+'.'});
})();
;
/* === source lines 12816-12830 === */
/* v0.0.12: one tap turns every Page behaviour switch off; tap again to undo */
(() => {
  const g = document.querySelector('.ocat[aria-label="Page behaviour"]'); if (!g) return;
  const b = document.createElement('button'), boxes = [...g.querySelectorAll('input[type=checkbox]')];
  b.type = 'button'; b.className = 'small'; b.id = 'pbOff'; b.style.cssText = 'min-height:44px;margin:4px 0';
  let undo = null;
  const set = (c, v) => { c.checked = v; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); };
  const paint = () => { const n = boxes.filter(c => c.checked).length; if (n) undo = null; b.textContent = undo ? 'Undo: turn ' + undo.length + ' back on' : 'Turn all Page behaviour off (' + n + ' on)'; b.disabled = !n && !undo; };
  b.onclick = () => { if (undo) { const u = undo; undo = null; u.forEach(c => set(c, true)); } else { const on = boxes.filter(c => c.checked); on.forEach(c => set(c, false)); undo = on; } paint(); };
  g.querySelector('h3').after(b);
  document.addEventListener('change', () => setTimeout(paint)); document.addEventListener('click', () => setTimeout(paint));
  paint();
})();
;
/* === source lines 12831-12853 === */
/* v0.0.14: list of files built in this session */
(function(){var row=document.getElementById('buildBtn');if(!row)return;row=row.closest('.row')||row.parentNode;
var map=new Map(),list=[],make=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,own=false;
URL.createObjectURL=function(o){var u=make.call(URL,o);if(o instanceof Blob){map.set(u,o);if(map.size>30)map.delete(map.keys().next().value)}return u};
var box=document.createElement('details');box.id='builtBox';box.hidden=true;box.style.margin='8px 0';
box.innerHTML='<summary style="min-height:44px;cursor:pointer"></summary><div></div><button type="button" class="small" style="min-height:44px">Copy checksums</button> <button type="button" class="small" style="min-height:44px">Clear list</button>';
row.after(box);var head=box.children[0],body=box.children[1],copy=box.children[2],clear=box.children[3];
function draw(){box.hidden=!list.length;head.textContent='Built files ('+list.length+')';body.textContent='';
list.forEach(function(f){var d=document.createElement('div'),t=document.createElement('span'),b=document.createElement('button');
d.style.cssText='display:flex;gap:8px;align-items:center;margin:6px 0';t.style.cssText='flex:1;min-width:0;overflow-wrap:anywhere';
t.textContent=f.name+' · '+(f.blob.size<1048576?(f.blob.size/1024).toFixed(1)+' KB':(f.blob.size/1048576).toFixed(1)+' MB');
b.type='button';b.className='small';b.textContent='Save again';b.style.minHeight='44px';
b.onclick=function(){var a=document.createElement('a');a.href=make.call(URL,f.blob);a.download=f.name;own=true;click.call(a);own=false;setTimeout(function(){URL.revokeObjectURL(a.href)},60000)};
d.append(t,b);body.appendChild(d)})}
function note(a){var blob=map.get(a.href),n=a.download;if(own||!blob||!/\.(apk|exe|zip|gz|dmg|aab|msix)$/i.test(n))return;
list=list.filter(function(f){return f.name!==n});var f={name:n,blob:blob};list.unshift(f);list.length=Math.min(list.length,8);draw()}
HTMLAnchorElement.prototype.click=function(){note(this);return click.call(this)};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[download]');if(a)note(a)},true);
clear.onclick=function(){list=[];draw()};
copy.onclick=function(){Promise.all(list.map(function(f){return f.blob.arrayBuffer().then(function(b){return crypto.subtle.digest('SHA-256',b)}).then(function(h){return Array.from(new Uint8Array(h),function(x){return x.toString(16).padStart(2,'0')}).join('')+'  '+f.name})})).then(function(l){return navigator.clipboard.writeText(l.join('\n'))}).then(function(){copy.textContent='Copied'},function(){copy.textContent='Copy failed'}).then(function(){setTimeout(function(){copy.textContent='Copy checksums'},2000)})};
})();
;
/* === source lines 12854-12868 === */
/* v0.0.15: publisher name and email beside the Stores buttons, linked to the Guide boxes */
(function(){var at=document.getElementById('storePv'),a=document.getElementById('stDev'),m=document.getElementById('stMail');if(!at||!a||!m)return;
var box=document.createElement('div');box.id='pubBox';box.style.cssText='width:100%;flex:1 0 100%;grid-column:1/-1;margin:8px 0';
function field(id,label,src,type){var l=document.createElement('label'),i=document.createElement('input');l.textContent=label;l.style.cssText='display:block;margin:4px 0';i.id=id;i.type=type;i.maxLength=80;i.value=src.value;i.style.cssText='display:block;width:100%;min-height:44px';
i.oninput=function(){src.value=i.value;['input','change'].forEach(function(n){src.dispatchEvent(new Event(n,{bubbles:true}))})};
src.addEventListener('input',function(){if(i.value!==src.value)i.value=src.value});at.addEventListener('pointerdown',function(){i.value=src.value});l.appendChild(i);box.appendChild(l);return i}
var n=field('pubName','Publisher name (for store texts)',a,'text'),e=field('pubMail','Support email',m,'email');
var msg=document.createElement('div');msg.setAttribute('role','status');msg.style.fontSize='13px';box.appendChild(msg);
function check(){msg.textContent=e.value&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value.trim())?'This email address looks incomplete.':''}
e.addEventListener('input',check);
at.before(box);
[n,e].forEach(function(i){i.addEventListener('input',function(){try{localStorage.setItem('h2a_'+i.id,i.value)}catch(x){}})});
setTimeout(function(){[[n,a],[e,m]].forEach(function(q){var v='';try{v=localStorage.getItem('h2a_'+q[0].id)||''}catch(x){}if(!q[1].value&&v){q[0].value=v;q[0].dispatchEvent(new Event('input',{bubbles:true}))}else q[0].value=q[1].value});check()},1500)})();
;
/* === source lines 12869-12884 === */
(function(){
  var t=document.getElementById('testBtn'); if(!t) return;
  var b=document.createElement('button'); b.type='button'; b.className='small'; b.id='phoneListBtn';
  b.textContent='Save phone test checklist (.txt)';
  b.onclick=function(){
    var n=(document.getElementById('appName')||{}).value||'My app';
    var list=['The APK installs','The icon and name look right','The app opens without a blank screen','Every button and link works','Text fits the screen, upright and sideways','The Back button does what you expect','Saved data is still there after closing and reopening','It works in airplane mode (if it should)','Camera, microphone or location work (if used)','A newer build installs over the old one'];
    var a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['Phone test: '+n+'\r\n\r\n'+list.map(function(x){return '[ ] '+x}).join('\r\n')+'\r\n'],{type:'text/plain'}));
    a.download='phone-test-checklist.txt'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},1000);
  };
  t.parentNode.appendChild(b);
})();
;
