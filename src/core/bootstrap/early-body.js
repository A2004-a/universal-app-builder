/* === source lines 2271-2271 === */
document.addEventListener('DOMContentLoaded',function(){var n=document.getElementById('bootNote');if(n)n.remove()})
;
/* === source lines 2610-2662 === */
(function(){
  var main=document.getElementById('main'); if(!main) return;
  var secs=[].slice.call(main.querySelectorAll('section')).filter(function(x){return x.id!=='promo'}), promo=document.getElementById('promo');
  var map=['projects','app','app','build']; // files | details + key | build
  secs.forEach(function(el,i){ el.setAttribute('data-tab', map[i]||'build'); });
  if(promo) promo.setAttribute('data-tab','projects');
  var titles={projects:'My Projects',app:'App & key',build:'Build',settings:'Settings'};
  var ic={projects:'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',app:'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z',settings:'M12 12c2.2 0 4-1.8 4-4s-1.8-4-4-4-4 1.8-4 4 1.8 4 4 4zm0 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4z',build:'M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z'};
  var lbl={projects:'Projects',app:'Details',build:'Build',settings:'Settings'};
  var title=document.createElement('h2'); title.id='tabTitle'; main.insertBefore(title,main.firstChild);
  var np=document.createElement('button'); np.id='newProj'; np.type='button'; np.setAttribute('data-tab','projects'); np.textContent='+  New project';
  np.onclick=function(){ var b=document.getElementById('projNew'); if(b) b.click(); };
  main.insertBefore(np,title.nextSibling);
  var bar=document.createElement('div'); bar.id='tabBar'; bar.setAttribute('aria-label','Sections'); bar.setAttribute('role','tablist'); var barNav=document.createElement('nav'); barNav.setAttribute('aria-label','Sections'); barNav.style.display='contents'; barNav.appendChild(bar);
  var set=document.createElement('section'); set.id='setCard'; set.setAttribute('data-tab','settings'); set.style.background='transparent'; set.style.border='0';
  var rows=[['Appearance',[['\u25D0','Theme','Switch light and dark','themeBtn'],['A','Text size','Normal','textSizeBtn'],['\u25CE','Reduce motion','Off','motionBtn']]],
    ['Projects & signing',[['\u26BF','Export signing key','Back up your key (keep it private)','keyExport'],['\u21E9','Import signing key','Use a key you saved before','keyImport'],['\u21EA','Back up projects','Save all projects to one file','projBackup'],['\u21E7','Restore projects','Load a projects backup file','projRestore'],['\u26C1','Keep my data safe','Checking\u2026','persistBtn']]],
    ['Help & checks',[['?','How to use','Guide to every step','guideBtn'],['\u2605','Features','What this tool can do','featBtn'],['\u2713','Run self-test','Checks that the builder works','testBtn']]]];
  rows.forEach(function(g){ var h=document.createElement('div'); h.className='setH'; h.textContent=g[0]; set.appendChild(h); var bx=document.createElement('div'); bx.className='setBox';
    g[1].forEach(function(r){ var b=document.createElement('button'); b.type='button'; b.className='setRow'; b.innerHTML='<i>'+r[0]+'</i><span><b>'+r[1]+'</b><small>'+r[2]+'</small></span>';
      b.onclick=function(){ var t=document.getElementById(r[3]);
        if(r[3]==='featBtn'){ var pr=document.getElementById('promo'); if(pr.hidden&&t) t.click(); pr.classList.add('showAll'); var fd=pr.querySelector('.featd'); if(fd) fd.open=true; if(window.h2aGo) window.h2aGo('all'); setTimeout(function(){ try{pr.scrollIntoView({block:'start'})}catch(e){} },60); return; }
        if(t) t.click();
        if(r[3]==='testBtn'){ show('build',true); setTimeout(function(){ var o=document.getElementById('testOut'); try{ (o&&!o.hidden?o:document.getElementById('testBtn')).scrollIntoView({block:'center'}) }catch(e){} },400); } }; bx.appendChild(b); }); set.appendChild(bx); });
  var ab=document.createElement('div'); ab.className='setAbout'; window.H2A_VERSION='0.1.0'; ab.innerHTML='Universal App Builder \u00B7 v'+window.H2A_VERSION+'<br>We do not store or see your data. Everything runs in your browser.'; set.appendChild(ab); main.appendChild(set);
  // v6.60.0: how much this builder has saved in the browser
  (function(){ var u=document.createElement('div'); u.id='storeUse'; u.className='hint'; u.style.textAlign='center'; set.insertBefore(u,ab);
    function f(){ try{ var n=0; for(var i=0;i<localStorage.length;i++){ var k=localStorage.key(i); if(k.indexOf('h2a')===0) n+=k.length+String(localStorage.getItem(k)).length; } u.textContent='Saved in this browser: about '+(n<1024?n+' characters':Math.round(n/1024)+' thousand characters')+'. Clearing browser data erases it, so keep backups.'; }catch(e){ u.textContent='This browser is not letting the builder save anything.'; } }
    f(); document.addEventListener('click',function(){ setTimeout(f,100); }); })();
  (function(){ var sm=set.querySelector('.setRow small'), de=document.documentElement; if(!sm) return; function u(){ sm.textContent=(de.dataset.theme==='light'?'Light':'Dark')+' now. Tap to switch'; } u(); new MutationObserver(u).observe(de,{attributes:true,attributeFilter:['data-theme']}); })();
  ['projects','app','build','settings'].forEach(function(k){
    var b=document.createElement('button'); b.type='button'; b.setAttribute('role','tab'); b.dataset.k=k;
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+ic[k]+'"/></svg><span>'+lbl[k]+'</span>';
    b.onclick=function(){ show(k,true); }; bar.appendChild(b);
  });
  document.body.appendChild(barNav);
  function show(k,top){
    document.body.setAttribute('data-tab',k); title.textContent=titles[k];
    np.style.display=''; [].forEach.call(bar.children,function(b){ b.setAttribute('aria-selected',b.dataset.k===k); });
    try{localStorage.setItem('h2a-tab',k)}catch(e){}
    if(top){ window.scrollTo({top:0}); if(window.h2aGo) window.h2aGo(k); }
  }
  window.h2aShowTab=show;
  var start='projects'; try{ start=localStorage.getItem('h2a-tab')||start }catch(e){}
  show(titles[start]?start:'projects',false);
  // starting a build shows the Build tab, where the progress and any error appear
  document.addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('#buildBtn,#dockBuild,#allBtn,#exeBtn,#exeZipBtn,#linuxBtn,#macBtn,#dmgBtn,#msixBtn,#aabBtn,#playBtn,#iosPwa,#iosKit,#storeBtn');
    if(t&&matchMedia('(max-width:860px)').matches){ show('build',false); if(window.h2aGo&&t.id==='dockBuild') window.h2aGo('build'); }
  },true);
})();
;
/* === source lines 2669-2719 === */
// ---------- quick scroll arrows (up / down) ----------
(function(){
  var fab=document.getElementById('fab'),up=document.getElementById('fabUp'),dn=document.getElementById('fabDown');
  if(!fab||!up||!dn) return;
  var TH=240, raf=0;
  function docH(){ var d=document.documentElement,b=document.body; return Math.max(d.scrollHeight,b?b.scrollHeight:0); }
  function y(){ return window.pageYOffset||document.documentElement.scrollTop||0; }
  function modalOpen(){ return !!document.querySelector('dialog[open]'); }
  function visible(el){ if(!el||el.hidden||el.hasAttribute('data-off')) return false; var cs=getComputedStyle(el); return cs.display!=='none'&&cs.visibility!=='hidden'; }
  function lift(){
    // keep the arrows clear of the bottom bars that float over the page
    var vh=window.innerHeight, vw=window.innerWidth, bottom=18, safe=0;
    ['tabBar','dock'].forEach(function(id){
      var e=document.getElementById(id); if(!visible(e)) return;
      var r=e.getBoundingClientRect(); if(r.height<=0) return;
      if(r.right>vw-74 && r.top<vh && r.bottom>vh-300) bottom=Math.max(bottom,vh-r.top+12);
    });
    fab.style.setProperty('--fab-b',bottom+'px');
  }
  function update(){
    raf=0;
    var scrollable=docH()>window.innerHeight+TH, cur=y(), max=docH()-window.innerHeight;
    var showUp=scrollable&&cur>TH, showDn=scrollable&&(max-cur)>TH;
    if(modalOpen()){ showUp=showDn=false; }
    up.hidden=!showUp; dn.hidden=!showDn; fab.hidden=!(showUp||showDn);
    if(!fab.hidden) lift();
  }
  function queue(){ if(!raf) raf=requestAnimationFrame(update); }
  function go(top){
    var smooth=!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
    var t=top?0:docH();
    try{ window.scrollTo({top:t,behavior:smooth?'smooth':'auto'}); }catch(e){ window.scrollTo(0,t); }
  }
  up.addEventListener('click',function(){ go(true); });
  dn.addEventListener('click',function(){ go(false); });
  window.addEventListener('scroll',queue,{passive:true});
  window.addEventListener('resize',queue);
  window.addEventListener('orientationchange',queue);
  document.addEventListener('toggle',queue,true);
  document.addEventListener('click',function(){ setTimeout(queue,60); },true);
  try{
    if(window.ResizeObserver) new ResizeObserver(queue).observe(document.body);
    var mo=new MutationObserver(queue);
    mo.observe(document.body,{attributes:true,attributeFilter:['data-tab','class']});
    var dk=document.getElementById('dock'); if(dk) mo.observe(dk,{attributes:true,attributeFilter:['hidden','data-off','style']});
  }catch(e){}
  h2aTick(queue);
  queue();
})();
;
/* === source lines 2722-2722 === */
(function(){var b=document.getElementById('buildBtn'),s=document.querySelector('.build'),d=document.getElementById('dock'),db=document.getElementById('dockBuild'),t=document.getElementById('dockTxt'),f=document.getElementById('fileSum');if(!b||!s||!d)return;function sync(){db.disabled=b.disabled;db.textContent=b.textContent;t.textContent=f?f.textContent:'';if(!document.querySelector('#fileList .file'))d.setAttribute('data-off','');else d.removeAttribute('data-off')}var o={attributes:true,childList:true,characterData:true,subtree:true};new MutationObserver(sync).observe(b,o);if(f)new MutationObserver(sync).observe(f,o);sync();db.onclick=function(){b.click();s.scrollIntoView({behavior:'smooth',block:'start'})};if('IntersectionObserver'in window)new IntersectionObserver(function(e){d.hidden=e[0].isIntersecting}).observe(s);else d.hidden=true})();
;
/* === source lines 2723-2737 === */
(function(){var $=function(i){return document.getElementById(i)};
document.querySelectorAll('.tgnote').forEach(function(u){var d=document.createElement('details');d.className='tgd';d.innerHTML='<summary>What do these do?</summary>';u.parentNode.insertBefore(d,u);d.appendChild(u)});
var hs=document.querySelectorAll('main section h2');var st={};
hs.forEach(function(h){var n=h.querySelector('.n');if(!n)return;var sp=document.createElement('span');sp.className='stat';h.appendChild(sp);st[n.textContent.trim()]=sp});
function set(k,t,c){var e=st[k];if(!e)return;if(e.textContent!==t)e.textContent=t;e.className='stat'+(c?' '+c:'')}
function vis(i){var e=$(i);return e&&e.style.display!=='none'&&getComputedStyle(e).display!=='none'}
function upd(){try{
var n=document.querySelectorAll('#fileList .file').length;set('1',n?n+(n==1?' file added':' files added'):'No files yet',n?'ok':'');
var bad=vis('pkgErr')||($('pkg')&&$('pkg').classList.contains('bad'));
set('2',bad?'Check package ID':vis('pkgTest')?'Change com.example':'Looks good',bad||vis('pkgTest')?'warn':'ok');
var kc=$('keyChip');if(kc)set('3',kc.textContent.trim(),/ok/.test(kc.className)?'ok':/warn/.test(kc.className)?'warn':'');
var b=$('buildBtn');if(b)set('4',b.disabled?(n?'Working…':'Add files first'):'Ready to build',b.disabled?(n?'':'warn'):'ok')}catch(e){}}
var q=0;function soon(){if(!q)q=requestAnimationFrame(function(){q=0;upd()})}
['fileList','keyChip','buildBtn','pkgTest','pkgErr'].forEach(function(i){var e=$(i);if(e&&window.MutationObserver)new MutationObserver(soon).observe(e,{childList:true,subtree:true,attributes:true,characterData:true})});
upd();h2aTick(upd);document.addEventListener('input',upd);document.addEventListener('change',upd)})();
;
/* === source lines 2738-2740 === */
(function(){var r=document.getElementById('result'),w=document.getElementById('progWrap'),b=document.getElementById('buildBtn');
if(!r||!w||!b)return;var row=b.closest('.row');if(row&&row.parentNode){row.parentNode.insertBefore(w,row.nextSibling);row.parentNode.insertBefore(r,w.nextSibling)}
var was=r.classList.contains('show');new MutationObserver(function(){var on=r.classList.contains('show');if(on&&!was)setTimeout(function(){r.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'center'})},150);was=on}).observe(r,{attributes:true,attributeFilter:['class']})})();
;
/* === source lines 2741-2747 === */
(function(){var $=function(i){return document.getElementById(i)},log=$('log'),pv=$('pv'),r=$('result'),w=$('progWrap');if(!log||!pv||!r)return;
if(r.parentNode&&pv.parentNode!==r.parentNode||true){r.parentNode.insertBefore(pv,r.nextSibling)}
var m=document.createElement('div');m.id='lastMsg';m.hidden=true;m.setAttribute('role','status');var row=$('buildBtn').closest('.row');row.parentNode.insertBefore(m,row.nextSibling);
var until=0,t;function mirror(){if(Date.now()>until)return;var l=log.lastElementChild,tx=((l||log).innerText||'').trim().split('\n').filter(Boolean).pop();if(!tx)return;m.textContent=tx;m.className=l&&l.classList.contains('e')?'e':l&&l.classList.contains('w')?'w':l&&l.classList.contains('ok')?'ok':'';m.hidden=false;clearTimeout(t);t=setTimeout(function(){m.hidden=true},15000)}
new MutationObserver(mirror).observe(log,{childList:true,characterData:true,subtree:true});
['checkBtn','fixBtn'].forEach(function(i){var b=$(i);if(b)b.addEventListener('click',function(){m.hidden=true;until=Date.now()+4000;setTimeout(mirror,300)})});
var pb=$('pvBtn');if(pb)pb.addEventListener('click',function(){setTimeout(function(){if(!pv.hidden)pv.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'})},250)})})();
;
/* === source lines 2748-2749 === */
(function(){var p=document.getElementById('promo');if(!p)return;var f=p.querySelector('.feat'),c=p.querySelector('.cta'),t=p.querySelector('.top');if(!f||!c||!t)return;
var d=document.createElement('details');d.className='featd';d.innerHTML='<summary>See what it can do</summary>';t.parentNode.insertBefore(c,t.nextSibling);c.parentNode.insertBefore(d,c.nextSibling);d.appendChild(f)})();
;
/* === source lines 2750-2750 === */
(function(){if(!matchMedia('(pointer:coarse)').matches)return;var d=document.getElementById('drop');if(!d)return;var n=d.firstChild;while(n&&!(n.nodeType==3&&n.textContent.trim()))n=n.nextSibling;if(n)n.textContent='Add your web app files'})();
;
/* === source lines 2780-2782 === */
(function(){var t=document.getElementById('toast'),h;function say(m){t.textContent=m;t.classList.add('show');clearTimeout(h);h=setTimeout(function(){t.classList.remove('show')},2600)}
var M={logSave:'Log saved to your Downloads',logCopy:'Log copied',keyCopy:'Fingerprint copied',zipBtn:'Saving your files as a .zip',dl:'Downloading your APK',keyExport:'Key export started. Keep the file safe'};
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#logSave,#logCopy,#keyCopy,#zipBtn,#dl,#keyExport');if(!b||b.disabled)return;if(b.id==='dl'&&(!b.getAttribute('href')||b.getAttribute('href')==='#'))return;if(/Copy|copy/.test(b.id)&&!navigator.clipboard)return;say(M[b.id])},true)})();
;
/* === source lines 2895-2937 === */
(function(){var $=function(i){return document.getElementById(i)},dlg=$('guideDlg'),gb=$('guideBtn');if(!dlg||!gb)return;
var tabs=[].slice.call(dlg.querySelectorAll('.gtabs [data-g]')),body=dlg.querySelector('.gbody');
function show(k){tabs.forEach(function(t){t.setAttribute('aria-selected',t.dataset.g===k?'true':'false')});[].slice.call(dlg.querySelectorAll('article')).forEach(function(a){a.hidden=a.id!=='g-'+k});body.scrollTop=0;if(k==='pol')gen();if(k==='chk')prog()}
tabs.forEach(function(t){t.addEventListener('click',function(){show(t.dataset.g)})});
function open(k){try{if(!dlg.open)dlg.showModal()}catch(e){dlg.setAttribute('open','')}show(k||'over');var a=$('gpApp'),n=$('appName');if(a&&!a.dataset.t&&n)a.value=n.value}
gb.addEventListener('click',function(){open('over')});$('gClose').addEventListener('click',function(){dlg.close()});
dlg.addEventListener('click',function(e){if(e.target===dlg)dlg.close()});
/* policy generator */
function opt(k){var c=dlg.querySelector('[data-o='+k+']');return c&&c.checked}
function gen(){var type=$('gpType').value,app=($('gpApp').value||'My App').trim(),dev=($('gpDev').value||'[Your name or company]').trim(),mail=($('gpMail').value||'[your email address]').trim(),d=new Date().toISOString().slice(0,10),o='',L=[];
$('gpOpts').hidden=type!=='priv';
if(type==='sec'){L=['Security Policy for '+app,'Last updated: '+d,'','We take the security of '+app+' seriously. This page explains how to report a problem and what to expect.','','1. Supported versions','Security fixes go into the latest version of the app. Please update to the newest version before you report.','','2. How to report a vulnerability','Email '+mail+' with:','- what you found and where','- steps to repeat it','- the app version and your device or system','Please do not post the problem in public until we have had a chance to fix it.','','3. What we will do','- Reply to confirm we received your report','- Look into it and tell you what we find','- Fix confirmed problems and release an update, and thank you if you wish','','4. What we do to keep the app safe','- Everything is loaded over HTTPS','- The app contains no private passwords or keys','- Updates are signed with the same key as the original release','','5. Contact',dev+', '+mail]}
else{var any=opt('pi')||opt('acct')||opt('an')||opt('ads')||opt('loc')||opt('cam')||opt('pay');L=['Privacy Policy for '+app,'Last updated: '+d,'',dev+' ("we") made '+app+' (the "App"). This policy explains what information the App handles and what choices you have.','','1. Information we collect'];
if(!any){L.push('The App does not collect personal information and does not send your data to our servers. Anything you enter stays on your device.')}else{
if(opt('pi'))L.push('- Details you give us, such as your name or email address');if(opt('acct'))L.push('- Account information used to sign you in');if(opt('loc'))L.push('- Your device location, only when you allow it');if(opt('cam'))L.push('- Photos, camera or microphone input, only when you allow it');if(opt('pay'))L.push('- Payment details, handled by the payment provider. We do not store card numbers');if(opt('an'))L.push('- Usage and crash information, such as which features are used and device type');if(opt('ads'))L.push('- Advertising identifiers collected by our advertising partners')}
L.push('','2. How we use information');L.push(any?'We use this information only to run and improve the App, to give you the features you ask for, and to answer your messages.':'Because we collect nothing, we do not use personal information.');
if(opt('an')||opt('ads')||opt('pay')){L.push('','3. Other companies','The App uses services from other companies'+(opt('an')?' (analytics)':'')+(opt('ads')?' (advertising)':'')+(opt('pay')?' (payments)':'')+'. They may collect information under their own privacy policies. We do not sell your personal information.')}
L.push('','4. Storage and security','Data created in the App is stored on your device. We use reasonable steps to protect information, but no method of storage or transfer is completely secure.','','5. Children');
L.push(opt('kids')?'The App is made for children. We follow the children\'s privacy laws that apply, and we collect only what the App needs to work. Parents can contact us to ask about or delete their child\'s information.':'The App is not aimed at children under 13, and we do not knowingly collect their personal information. If you think a child has given us information, contact us and we will delete it.');
L.push('','6. Your choices','You can delete the App\'s data by clearing its storage or uninstalling the App.'+(any?' You can also ask us to show or delete the information we hold about you.':''),'','7. Changes','We may update this policy. The date at the top shows the latest version.','','8. Contact',dev+', '+mail)}
var k=0;L=L.map(function(x){return /^\d+\. /.test(x)?(++k)+'. '+x.replace(/^\d+\. /,''):x});/* sections that are left out must not leave a gap in the numbers */
$('gpOut').value=L.join('\n')}
['gpApp','gpDev','gpMail'].forEach(function(i){$(i).addEventListener('input',function(){if(i==='gpApp')this.dataset.t='1';gen()})});$('gpType').addEventListener('change',gen);dlg.querySelectorAll('[data-o]').forEach(function(c){c.addEventListener('change',gen)});
$('gpCopy').addEventListener('click',function(){var b=this,t=$('gpOut').value,ok=function(){b.textContent='Copied';setTimeout(function(){b.textContent='Copy text'},1500)};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(ok,function(){$('gpOut').select();document.execCommand('copy');ok()});else{$('gpOut').select();document.execCommand('copy');ok()}});
// v6.47.0: the same text as a small web page you can upload and link to
document.getElementById('gpPage').onclick = function () {
  var text = document.getElementById('gpOut').value.trim(); if (!text) return;
  var esc = function (t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var sec = document.getElementById('gpType').value === 'sec', app = document.getElementById('gpApp').value.trim();
  var title = (sec ? 'Security policy' : 'Privacy policy') + (app ? ' – ' + app : '');
  var page = '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(title) + '</title>\n<style>body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:24px;white-space:pre-wrap;overflow-wrap:anywhere}</style>\n</head>\n<body>' + esc(text) + '</body>\n</html>\n';
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([page], { type: 'text/html' })); a.download = sec ? 'security-policy.html' : 'privacy-policy.html';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
};
$('gpSave').addEventListener('click',function(){var t=$('gpType').value==='sec'?'security-policy':'privacy-policy',a=document.createElement('a'),u=URL.createObjectURL(new Blob([$('gpOut').value],{type:'text/plain'}));a.href=u;a.download=t+'.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},2000)});
/* checklist */
var K='h2a-guide-check',st={};try{st=JSON.parse(localStorage.getItem(K)||'{}')||{}}catch(e){}
var cs=[].slice.call(dlg.querySelectorAll('[data-c]'));cs.forEach(function(c){c.checked=!!st[c.dataset.c];c.addEventListener('change',function(){st[c.dataset.c]=c.checked;try{localStorage.setItem(K,JSON.stringify(st))}catch(e){}prog()})});
function prog(){var n=cs.filter(function(c){return c.checked}).length;$('gProg').textContent=n+' of '+cs.length+' done'}
$('gReset').addEventListener('click',function(){cs.forEach(function(c){c.checked=false});st={};try{localStorage.removeItem(K)}catch(e){}prog()});prog();gen();
/* open from elsewhere: #guide-play etc. */
window.h2aGuide=open;
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-guide]');if(a){e.preventDefault();open(a.dataset.guide)}})})();
;
