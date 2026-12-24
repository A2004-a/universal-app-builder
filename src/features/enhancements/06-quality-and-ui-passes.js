/* === source lines 14012-14017 === */
(function(){var d=document.getElementById('doneDlg'),c=document.getElementById('apkAutoSave'),k='h2a.apkAutoSave';
if(!d||!c)return;try{c.checked=localStorage.getItem(k)==='1'}catch(e){}
c.addEventListener('change',function(){try{localStorage.setItem(k,c.checked?'1':'0')}catch(e){}});
new MutationObserver(function(){if(d.open&&c.checked)setTimeout(function(){document.getElementById('doneDl').click()},100)}).observe(d,{attributes:true,attributeFilter:['open']});})();
;
/* === source lines 14018-14025 === */
(function(){var ids=[].map.call(document.querySelectorAll('.ocat input.sw'),function(e){return e.id}),
rows=ids.map(function(i){var e=document.getElementById(i);return e&&e.closest('label').parentElement}).filter(Boolean);if(!rows.length)return;
var q=document.createElement('input');q.type='search';q.id='appOptFind';q.placeholder='Find an option, for example camera';q.setAttribute('aria-label','Find an app option');q.style.cssText='width:100%;min-height:44px;margin:8px 0';
var n=document.createElement('p');n.setAttribute('role','status');
var h=[].find.call(document.querySelectorAll('h3'),function(x){return x.textContent.trim()==='Screen'}),a=h||rows[0];a.parentNode.insertBefore(q,a);a.parentNode.insertBefore(n,a);
q.addEventListener('input',function(){var t=q.value.trim().toLowerCase(),c=0;rows.forEach(function(r){var m=r.textContent.toLowerCase().indexOf(t)>-1;r.style.display=m?'':'none';if(m){c++;if(t){var d=r.closest('details');if(d)d.open=true}}});n.textContent=t?c+' matching option'+(c===1?'':'s'):''});})();
;
/* === source lines 14026-14033 id=run4-1 === */
(function(){function $(i){return document.getElementById(i)}
function btn(id,t){var a=document.querySelector('.targets'),b=document.createElement('button'),o=document.createElement('div');b.type='button';b.id=id;b.className='out';b.style.cssText='min-height:44px;width:100%;margin:6px 0';b.textContent=t;o.id=id+'Out';o.className='hint';o.setAttribute('role','status');o.style.whiteSpace='pre-line';a.parentNode.insertBefore(b,a);a.parentNode.insertBefore(o,a);return[b,o]}
var x=btn('optTest','Test every app option');x[0].onclick=async function(){var b=$('buildBtn'),o=x[1];if(b.disabled){o.textContent='Add your files first.';return}
var L=[].filter.call(document.querySelectorAll('input[type=checkbox][id]'),function(e){return !/^(all_|pv|autoDl|pwShow|remember|optOnly|apkAutoSave)/.test(e.id)&&!e.disabled}),bad=[],n=0;x[0].disabled=true;
async function build(){var d=$('dl'),was=d.__apk,c=window.__h2aCap=[];try{await b.onclick.call(b,new MouseEvent('click'));for(var t=0;t<40&&d.__apk===was&&!c.length;t++)await new Promise(function(r){setTimeout(r,250)});return d.__apk!==was||c.length>0}finally{window.__h2aCap=null}}
for(var e of L){var v=e.checked;o.textContent='Testing '+(++n)+' of '+L.length+': '+e.id;try{e.checked=!v;e.dispatchEvent(new Event('change',{bubbles:true}));if(!await build())bad.push(e.id)}catch(q){bad.push(e.id)}e.checked=v;e.dispatchEvent(new Event('change',{bubbles:true}))}
x[0].disabled=false;o.textContent=n+' options tested, '+bad.length+' failed'+(bad.length?': '+bad.join(', '):'.')};
})();
;
/* === source lines 14034-14039 id=run4-2 === */
(function(){function $(i){return document.getElementById(i)}
function btn(id,t){var a=document.querySelector('.targets'),b=document.createElement('button'),o=document.createElement('div');b.type='button';b.id=id;b.className='out';b.style.cssText='min-height:44px;width:100%;margin:6px 0';b.textContent=t;o.id=id+'Out';o.className='hint';o.setAttribute('role','status');o.style.whiteSpace='pre-line';a.parentNode.insertBefore(b,a);a.parentNode.insertBefore(o,a);return[b,o]}
var x=btn('playTodoBtn','What is still missing for Play?');x[0].onclick=async function(){var sh=window.h2aShotFiles?await window.h2aShotFiles():[],p=sh.filter(function(f){return f.kind==='phone'}).length,t=[];
if($('buildBtn').disabled)t.push('Add your app files.');if(/^com\.example(\.|$)/.test($('pkg').value.trim()))t.push('Set your own Package ID.');if(Array.from($('appName').value.trim()).length>30)t.push('Shorten the app name to 30 characters.');if(p<2)t.push('Take at least 2 phone screenshots ('+p+' now).');if($('stDev')&&!$('stDev').value.trim())t.push('Enter your developer name.');if($('stMail')&&!$('stMail').value.trim())t.push('Enter your contact email.');
x[1].textContent=t.length?t.map(function(v){return '• '+v}).join('\n'):'These basic items are done. Google still reviews every app.'};
})();
;
/* === source lines 14041-14058 id=run6step4 === */
(function(){var $=function(i){return document.getElementById(i)},nw=$('swNew'),use=$('swUse'),sv=$('swSave');if(!nw||!use||!sv)return;
var K='h2a-writer-new',len=function(t){return Array.from(t).length},v=function(i){return $(i).value.trim()};
try{nw.value=localStorage.getItem(K)||''}catch(e){}
nw.addEventListener('input',function(){try{localStorage.setItem(K,nw.value)}catch(e){}});nw.dispatchEvent(new Event('input',{bubbles:true}));
var feats=function(){return v('swFeat').split('\n').map(function(x){return x.replace(/^[\s\-*•]+/,'').trim()}).filter(Boolean).slice(0,20)};
var msKeys=function(){return v('swKeys').split(/[,\s]+/).filter(function(k){return k&&len(k)<=40}).slice(0,7)};
function over(){var L={swTitle:30,swShort:80,swSub:30,swFull:4000,swKeys:100,swNew:500};return Object.keys(L).some(function(i){return len($(i).value)>L[i]})}
var old=use.onclick;use.onclick=function(){if(over()){$('swMsg').textContent='Shorten the fields that are over their limit first.';return}old.call(use);var n=v('swNew')||undefined;
window.h2aSetListing({'play|Release notes':n,'apple|Promotional text':v('swShort')||undefined,'ms|Keywords (one per box: up to 7, each up to 40 characters, no more than 21 words in all)':msKeys().join('\n')||undefined});
$('swMsg').textContent='Saved for this Package ID: titles, descriptions, keywords'+(n?' and release notes':'')+'.'};
var z=document.createElement('button');z.type='button';z.id='swZip';z.className='out';z.style.minHeight='44px';z.textContent='Save text for all stores (.zip)';sv.after(' ',z);
z.onclick=async function(){var m=$('swMsg');if(!v('swTitle')||!v('swShort')||!v('swFull')){m.textContent='Write the title and descriptions first.';return}if(over()){m.textContent='Shorten the fields that are over their limit first.';return}
var code=String(parseInt($('verCode').value,10)||1),P='google-play/metadata/android/en-US/',A='apple/metadata/en-US/',M='microsoft/en-US/';
var list=[[P+'title.txt',v('swTitle')],[P+'short_description.txt',v('swShort')],[P+'full_description.txt',v('swFull')],[P+'changelogs/'+code+'.txt',v('swNew')],
[A+'name.txt',v('swTitle')],[A+'subtitle.txt',v('swSub')],[A+'description.txt',v('swFull')],[A+'keywords.txt',v('swKeys')],[A+'promotional_text.txt',v('swShort')],[A+'release_notes.txt',v('swNew')],
[M+'short_description.txt',v('swShort')],[M+'description.txt',v('swFull')],[M+'features.txt',feats().join('\n')],[M+'keywords.txt',msKeys().join('\n')]].filter(function(f){return f[1]});
try{var enc=new TextEncoder();await window.h2aSave(await ApkCore.makeZip(list.map(function(f){return{name:f[0],data:enc.encode(f[1])}})),'store-text.zip','application/zip');m.textContent='Saved store-text.zip with '+list.length+' files.'}catch(e){m.textContent='Could not save the ZIP: '+(e.message||e)}};
})();
;
/* === source lines 14059-14079 id=run6step5 === */
(function(){var $=function(i){return document.getElementById(i)},fp=$('fpBtn'),out=$('fpOut');if(!fp||!out)return;
var sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};
async function until(f,n){for(var i=0;i<n&&!f();i++)await sleep(200);return f()}
async function phones(){return window.h2aShotFiles?(await window.h2aShotFiles()).filter(function(f){return f.kind==='phone'}).length:0}
/* no screenshots yet: capture the start screen in all 3 sizes */
async function auto(){var d=$('asDlg'),o=$('asOpen');if(!d||!o||await phones())return false;
 try{var old=$('asFrame'),loaded=false;document.addEventListener('load',function h(e){if(e.target.id==='asFrame'){loaded=true;document.removeEventListener('load',h,true)}},true);
  o.click();if(!await until(function(){return loaded&&$('asFrame')!==old},100))return false;await sleep(1200);
  var a=$('asAll3');a.click();await sleep(300);await until(function(){return !a.disabled},200);return await phones()>0}
 catch(e){return false}finally{if(d.open)d.close()}}
var run=fp.onclick,busy=false;
fp.onclick=async function(){if(busy)return;busy=true;fp.disabled=true;var made=false;
 try{if(!$('buildBtn').disabled&&!window.__h2aCap){out.textContent='Checking screenshots\u2026';made=await auto()}fp.disabled=false;await run.call(fp);
  if(made&&/^Saved/.test(out.textContent))out.textContent+='\nScreenshots of your start screen were taken for you. Add at least one more screen before uploading.'}
 finally{busy=false;fp.disabled=false}};
/* put the per-store text files inside the pack too */
var make=ApkCore.makeZip;ApkCore.makeZip=function(files){if(files[0]&&files[0].name==='START-HERE.txt'){var v=function(i){return(($(i)||{}).value||'').trim()},enc=new TextEncoder(),code=parseInt(v('verCode'),10)||1,P='google-play/metadata/android/en-US/';
 [[P+'title.txt',v('swTitle')],[P+'short_description.txt',v('swShort')],[P+'full_description.txt',v('swFull')],[P+'changelogs/'+code+'.txt',v('swNew')]].forEach(function(f){var max=/title/.test(f[0])?30:/short/.test(f[0])?80:/full/.test(f[0])?4000:500;
  if(f[1]&&Array.from(f[1]).length<=max)files.push({name:f[0],data:enc.encode(f[1]),store:true})})}
 return make.apply(this,arguments)};
})();
;
/* === source lines 14080-14082 id=detailsStep52 === */
['verUp','verNext','xPid'].forEach(function(id){var e=document.getElementById(id);if(e)e.style.display='none'});
;
/* === source lines 14083-14083 === */
/* step 2 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}var n=note($('appName'));live(function(){var l=$('appName').value.length;n.textContent='App name: '+l+'/30'+(l>30?' – too long for a Google Play title':'')});}catch(e){console.error('step 2',e)}})();
;
/* === source lines 14084-14084 === */
/* step 3 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}document.querySelectorAll('.opt input[type=checkbox]').forEach(function(c){var b=c.closest('.opt').querySelector('b');if(b&&b.id)c.setAttribute('aria-labelledby',b.id)});}catch(e){console.error('step 3',e)}})();
;
/* === source lines 14085-14085 === */
/* step 4 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}var n=note($('internet').closest('.opt'));live(function(){var a=['internet','cleartext','vibrate','camera','mic','geo'].filter(function(i){return $(i)&&$(i).checked}).map(function(i){return $(i+'Lbl')?$(i+'Lbl').textContent:i});n.textContent='Switched on: '+(a.join(', ')||'none')});}catch(e){console.error('step 4',e)}})();
;
/* === source lines 14086-14086 === */
/* step 5 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}btn($('smoothScroll').closest('.opt'),'Reset page behaviour',function(){'keepAwake lockZoom noSelect noBounce hideScroll fastTap noTapFlash noImgDrag smoothScroll fixText noCopy showErrors calmMotion offlineBar'.split(' ').forEach(function(i){var c=$(i);if(c&&c.checked!==c.defaultChecked)c.click()})});}catch(e){console.error('step 5',e)}})();
;
/* === source lines 14087-14087 === */
/* step 9 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}var n=note($('projFull')),K='h2a_lastFull';function show(){var v;try{v=localStorage.getItem(K)}catch(e){}n.textContent='Last full backup started: '+(v||'none recorded')}$('projFull').addEventListener('click',function(){try{localStorage.setItem(K,new Date().toLocaleString())}catch(e){}show()});show();}catch(e){console.error('step 9',e)}})();
;
/* === source lines 14088-14088 === */
/* step 10 */(function(){try{var $=function(i){return document.getElementById(i)};function note(a){var d=document.createElement('div');d.style.cssText='font-size:13px;opacity:.8;margin:6px 0';a.insertAdjacentElement('afterend',d);return d}function btn(a,t,f){var b=document.createElement('button');b.type='button';b.textContent=t;b.className=$('checkBtn').className;b.style.margin='6px 0';b.onclick=f;a.insertAdjacentElement('afterend',b);return b}function live(f){['input','change','click'].forEach(function(e){document.addEventListener(e,function(){setTimeout(f,0)})});f()}btn($('setSave'),'Copy settings summary',function(){var t=['appName','pkg','verName','verCode'].map(function(i){return i+': '+$(i).value}).concat(['internet','cleartext','vibrate','camera','mic','geo'].map(function(i){return i+': '+($(i).checked?'on':'off')})).join('\n');window.__sum=t;copyIt(t)});function copyIt(t){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy')}catch(e){}a.remove()}}catch(e){console.error('step 10',e)}})();
;
/* === source lines 14089-14093 === */
/* step 12: self-test must not leave the finished-APK sheet open */(function(){var b=document.getElementById('selfTestBtn'),d=document.getElementById('doneDlg');if(!b||!d)return;var on=false,box=b.parentElement;
function shut(){if(on&&d.open)d.close()}
new MutationObserver(shut).observe(d,{attributes:true,attributeFilter:['open']});
b.addEventListener('click',function(){on=true;var t=setInterval(function(){if(/Result: \d+ of \d+/.test(box.textContent)){clearInterval(t);setTimeout(function(){shut();on=false},2000)}},500)},true);
document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('#buildBtn,#dockBuild'))on=false},true)})();
;
/* === source lines 14094-14095 === */
/* step 13: warn about non-square or small icon images */(function(){var inp=document.getElementById('inIcon');if(!inp)return;var n=document.createElement('div');n.id='iconWarn';n.setAttribute('role','status');n.style.cssText='font-size:13px;margin:6px 0';(inp.closest('label')||inp).insertAdjacentElement('afterend',n);
inp.addEventListener('change',function(){n.textContent='';var f=inp.files&&inp.files[0];if(!f)return;var u=URL.createObjectURL(f),im=new Image();im.onload=function(){var w=im.naturalWidth,h=im.naturalHeight,m=[];if(w!==h)m.push('not square, so check the icon preview for cut-off or empty edges');if(Math.min(w,h)<512)m.push('smaller than 512 px, so it may look blurry');if(m.length)n.textContent='Your image is '+w+' × '+h+': '+m.join('; ')+'.';URL.revokeObjectURL(u)};im.src=u},true);var rs=document.getElementById('iconReset');if(rs)rs.addEventListener('click',function(){n.textContent=''})})();
;
/* === source lines 14096-14118 id=s2-details === */
/* v0.0.54 (step 2): fill details from project files; check the ID on Google Play; trim the ID */
(function(){var $=function(i){return document.getElementById(i)},after=$('pasteDetails');if(!after)return;
var box=document.createElement('div');box.className='row';box.style.cssText='gap:8px;flex-wrap:wrap;margin:0 0 8px';
box.innerHTML='<button type="button" class="small" id="fillFiles" style="min-height:44px">Fill from my files</button><button type="button" class="small" id="playCheck" style="min-height:44px">Check ID on Google Play</button><div class="hint" id="s2Msg" role="status" style="flex-basis:100%"></div>';
$('pdMsg').parentNode.after(box);
function set(id,v){var e=$(id);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
$('fillFiles').onclick=async function(){var done=[],seen={};
 var list=window.H2A_files().slice().sort(function(a,b){return a.path.split('/').length-b.path.split('/').length});
 for(var f of list){var base=f.path.split('/').pop().toLowerCase();
  if(!/^(manifest\.json|manifest\.webmanifest|site\.webmanifest|package\.json)$/.test(base)||f.size>1e6)continue;
  var j;try{j=JSON.parse(new TextDecoder().decode(await f.get()).replace(/^\uFEFF/,''))}catch(e){continue}
  if(!j||typeof j!=='object')continue;
  var name=base==='package.json'?j.productName:(j.name||j.short_name);
  if(!seen.n&&typeof name==='string'&&name.trim()){set('appName',name.trim().slice(0,50));seen.n=1;done.push('app name from '+f.path)}
  var v=j.version_name||j.version;
  if(!seen.v&&typeof v==='string'&&v.trim()&&v.trim().length<=30){set('verName',v.trim());seen.v=1;done.push('version name from '+f.path)}}
 $('s2Msg').textContent=done.length?'Filled '+done.join(', ')+'.':'Nothing found. Add a manifest.json (name, version) or package.json (version) to your files.'};
$('playCheck').onclick=function(){var p=$('pkg').value.trim();
 if(!/^[a-z]\w*(\.[a-z]\w*)+$/i.test(p)){$('s2Msg').textContent='Fix the package ID first.';return}
 window.open('https://play.google.com/store/apps/details?id='+encodeURIComponent(p),'_blank','noopener');
 $('s2Msg').textContent='Opened Google Play. "Not found" means no public app uses this ID. Unpublished apps can still hold it.'};
$('pkg').addEventListener('change',function(){var t=this.value.trim();if(t!==this.value){this.value=t;this.dispatchEvent(new Event('input',{bubbles:true}))}});
})();
;
/* === source lines 14119-14149 id=s3-icon === */
/* v0.0.55 (step 3): colour behind a see-through icon; rounded corners; undo */
(function(){var $=function(i){return document.getElementById(i)},a=$('iconMirror');if(!a||!window.H2A_icon)return;
var box=document.createElement('div');box.className='row';box.style.cssText='gap:8px;flex-wrap:wrap;margin:8px 0';
box.innerHTML='<button type="button" class="small" id="iconFill" style="min-height:44px">Colour behind icon</button><button type="button" class="small" id="iconRound" style="min-height:44px">Round the corners</button><button type="button" class="small" id="iconUndo3" style="min-height:44px" hidden>Undo icon edit</button><div class="hint" id="s3Msg" role="status" style="flex-basis:100%"></div>';
a.parentNode.after(box);var prev=[];
function raw(){var im=window.H2A_icon(),c=document.createElement('canvas');c.width=im.naturalWidth||im.width||1024;c.height=im.naturalHeight||im.height||1024;c.getContext('2d').drawImage(im,0,0,c.width,c.height);return new Promise(function(r){c.toBlob(r,'image/png')})}
function use(blob){var dt=new DataTransfer();dt.items.add(new File([blob],'icon.png',{type:'image/png'}));$('inIcon').files=dt.files;$('inIcon').dispatchEvent(new Event('change'))}
function snap(fn){var im=window.H2A_icon(),c=document.createElement('canvas');c.width=c.height=1024;var x=c.getContext('2d');if(fn)fn(x);window.H2A_drawFit(x,im,1024);return new Promise(function(r){c.toBlob(r,'image/png')})}
async function edit(fn,done){if(!window.H2A_icon()){$('s3Msg').textContent='Choose your own image first. The automatic letter icon already has a background.';return}
 var old=await raw();prev.push(old);if(prev.length>10)prev.shift();noRedo();use(await snap(fn));$('iconUndo3').hidden=false;$('s3Msg').textContent=done}
$('iconFill').onclick=function(){var col=$('bgColor').value;edit(function(x){x.fillStyle=col;x.fillRect(0,0,1024,1024)},'Filled behind the icon with the background colour '+col.toUpperCase()+'.')};
$('iconRound').onclick=function(){edit(function(x){x.beginPath();x.roundRect?x.roundRect(0,0,1024,1024,224):x.rect(0,0,1024,1024);x.clip()},'Corners rounded.')};
var next=[],redo=document.createElement('button');redo.type='button';redo.id='iconRedo';redo.className='small';redo.style.minHeight='44px';redo.textContent='Redo icon edit';redo.hidden=true;$('iconUndo3').after(redo);
function noRedo(){next=[];redo.hidden=true}
redo.onclick=async function(){var b=next.pop();if(!b)return;prev.push(await raw());$('iconUndo3').hidden=false;use(b);redo.hidden=!next.length;$('s3Msg').textContent='Icon edit redone.'};
$('iconUndo3').onclick=async function(){var b=prev.pop();if(!b)return;next.push(await raw());redo.hidden=false;use(b);this.hidden=!prev.length;$('s3Msg').textContent='Icon edit undone.'};
function fresh(){prev=[];noRedo();$('iconUndo3').hidden=true;$('s3Msg').textContent=''}
// v0.0.89: Undo also covers turn, flip, black and white, margin and crop
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('#iconTurn,#iconMirror,#iconGrey,#iconPad,#iconCrop');if(!t||!window.H2A_icon())return;noRedo();var im=window.H2A_icon(),c=document.createElement('canvas');c.width=im.naturalWidth||im.width||1024;c.height=im.naturalHeight||im.height||1024;c.getContext('2d').drawImage(im,0,0,c.width,c.height);c.toBlob(function(b){prev.push(b);if(prev.length>10)prev.shift();$('iconUndo3').hidden=false},'image/png')},true);
$('inIcon').addEventListener('change',function(){var f=this.files[0];if(f&&!/^icon(-[\w-]+)?\.png$/.test(f.name))fresh()},true);
$('iconDrop').addEventListener('drop',fresh,true);['iconReset','iconPage','projNew','projDup','projDel'].forEach(function(i){$(i)&&$(i).addEventListener('click',fresh,true)});$('projSel')&&$('projSel').addEventListener('change',fresh,true);
var cut=document.createElement('button');cut.type='button';cut.id='iconCut';cut.className='small';cut.style.minHeight='44px';cut.textContent='Remove plain background';$('iconUndo3').before(cut);
cut.onclick=async function(){var say=function(m){$('s3Msg').textContent=m};if(!window.H2A_icon()){say('Choose your own image first.');return}
 var old=await raw(),im=window.H2A_icon(),w=im.naturalWidth||1024,h=im.naturalHeight||1024,k=Math.min(1,1024/Math.max(w,h));w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
 var c=document.createElement('canvas');c.width=w;c.height=h;var x=c.getContext('2d');x.drawImage(im,0,0,w,h);var id=x.getImageData(0,0,w,h),d=id.data;
 if(d[3]<250){say('The corner is already see-through, so there is nothing to remove.');return}
 var r=d[0],g=d[1],b=d[2],st=[],n=0;for(var i=0;i<w;i++)st.push(i,(h-1)*w+i);for(var j=0;j<h;j++)st.push(j*w,j*w+w-1);
 while(st.length){var p=st.pop(),o=p*4;if(!d[o+3]||Math.abs(d[o]-r)+Math.abs(d[o+1]-g)+Math.abs(d[o+2]-b)>48)continue;d[o+3]=0;n++;var px=p%w;if(px)st.push(p-1);if(px<w-1)st.push(p+1);if(p>=w)st.push(p-w);if(p<w*(h-1))st.push(p+w)}
 if(n>w*h*0.995){say('The whole picture is one colour, so it was left as it is.');return}
 x.putImageData(id,0,0);noRedo();prev.push(old);if(prev.length>10)prev.shift();c.toBlob(function(bl){use(bl);$('iconUndo3').hidden=false;say('Background removed from the edges inward. Check the preview, or press Undo icon edit.')},'image/png')};
})();
;
/* === source lines 14150-14180 id=s4-perm === */
/* v0.0.56 (step 4): Match switches also turns on Internet; read the permissions of any APK */
(function(){var $=function(i){return document.getElementById(i)},net=$('internet');if(!net)return;
document.addEventListener('click',async function(e){if(!e.target||e.target.id!=='permMatch')return;
 var re=/(?:\bsrc\s*=\s*["']|fetch\(\s*["'`]|url\(\s*["']?|<link[^>]+href\s*=\s*["']|new WebSocket\(\s*["'`])(?:https?|wss?):\/\//i;
 for(var f of window.H2A_files().slice()){if(!/\.(html?|css|m?js)$/i.test(f.path)||f.size>3e6)continue;
  if(re.test(new TextDecoder().decode(await f.get()))){if(!net.checked)net.click();return}}});
function manifest(d){var v=new DataView(d.buffer,d.byteOffset,d.byteLength),u32=function(o){return v.getUint32(o,true)},u16=function(o){return v.getUint16(o,true)},o=8,S=[],perms=[],feats=[],clear=false;
 while(o+8<=d.length){var t=u16(o),h=u16(o+2),n=u32(o+4);if(!n)break;
  if(t===1){var cnt=u32(o+8),utf8=u32(o+16)&256,start=u32(o+20);for(var i=0;i<cnt;i++){var p=o+start+u32(o+h+4*i),l;
    if(utf8){p+=d[p]&128?2:1;l=d[p];if(l&128){l=((l&127)<<8)|d[++p]}p++;S.push(new TextDecoder().decode(d.subarray(p,p+l)))}
    else{l=u16(p);S.push(new TextDecoder('utf-16le').decode(d.subarray(p+2,p+2+2*l)))}}}
  else if(t===0x102){var tag=S[u32(o+20)];for(var a=0;a<u16(o+28);a++){var q=o+36+20*a,an=S[u32(q+4)],val=u32(q+16);
    if(tag==='uses-feature'&&an==='name')feats.push(S[val].replace('android.hardware.',''));if(tag==='uses-permission'&&an==='name')perms.push(String(S[val]).split('.').pop());if(an==='usesCleartextTraffic')clear=val!==0}}
  o+=n}
 return{perms:perms.sort(),feats:feats,clear:clear}}
async function read(file){var b=new Uint8Array(await file.arrayBuffer()),v=new DataView(b.buffer),e=b.length-22;
 while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw 0;
 var o=v.getUint32(e+16,true),count=v.getUint16(e+10,true);
 for(var i=0;i<count;i++){var m=v.getUint16(o+10,true),size=v.getUint32(o+20,true),nl=v.getUint16(o+28,true),lo=v.getUint32(o+42,true);
  if(new TextDecoder().decode(b.subarray(o+46,o+46+nl))==='AndroidManifest.xml'){var s=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),d=b.slice(s,s+size);
   if(m===8)d=new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
   return manifest(d)}
  o+=46+nl+v.getUint16(o+30,true)+v.getUint16(o+32,true)}
 throw 0}
var box=document.createElement('div');box.className='opt';
box.innerHTML='<label class="f"><span>Check the permissions inside an APK</span><input type="file" id="apkPerm" accept=".apk"></label><div class="hint" id="apkPermOut" role="status" style="white-space:pre-line"></div>';
(net.closest('.ocat')||net.parentNode).parentNode.append(box);
$('apkPerm').onchange=async function(){var f=this.files[0];if(!f)return;var out=$('apkPermOut');
 try{var r=await read(f);out.textContent=f.name+'\nPermissions: '+(r.perms.join(', ')||'none')+'\nPlain http:// allowed: '+(r.clear?'yes':'no')+(r.feats.length?'\nHardware marked optional: '+r.feats.join(', '):'')}
 catch(x){out.textContent='Could not read "'+f.name+'". Choose a normal .apk file.'}this.value=''};
})();
;
/* === source lines 14181-14202 id=s6-check === */
/* v0.0.58 (step 6): placeholder pictures for missing images */
(function(){var $=function(i){return document.getElementById(i)},fix=$('fixBtn');if(!fix||!window.H2A_addFiles)return;
var b=document.createElement('button');b.type='button';b.id='phBtn';b.textContent='Add placeholder pictures';b.title='Makes a grey stand-in for every picture your pages ask for but that is not in your files';
var m=document.createElement('span');m.id='phMsg';m.className='hint';m.setAttribute('role','status');fix.after(b);b.parentNode.append(m);
b.onclick=async function(){var files=window.H2A_files().slice(),have={},want={};files.forEach(function(f){have[f.path.toLowerCase()]=1});
 for(var f of files){if(!/\.html?$/i.test(f.path)||f.size>3e6)continue;
  var doc=new DOMParser().parseFromString(new TextDecoder().decode(await f.get()),'text/html');
  doc.querySelectorAll('img[src]').forEach(function(i){var u=i.getAttribute('src').split(/[?#]/)[0];
   if(!u||/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u)||!/\.(png|jpe?g|webp|svg)$/i.test(u))return;
   try{u=decodeURIComponent(u)}catch(e){}
   var parts=u.charAt(0)==='/'?[]:f.path.split('/').slice(0,-1);
   u.split('/').forEach(function(p){if(p==='..')parts.pop();else if(p&&p!=='.')parts.push(p)});
   var path=parts.join('/');if(path&&!have[path.toLowerCase()])want[path]=1})}
 var list=[];for(var path in want){var data;
  if(/\.svg$/i.test(path))data=new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="100%" height="100%" fill="#ccc"/></svg>');
  else{var c=document.createElement('canvas');c.width=320;c.height=240;var x=c.getContext('2d');x.fillStyle='#ccc';x.fillRect(0,0,320,240);x.fillStyle='#555';x.font='20px sans-serif';x.textAlign='center';x.fillText('Missing picture',160,126);
   var type=/\.png$/i.test(path)?'image/png':/\.webp$/i.test(path)?'image/webp':'image/jpeg';
   data=new Uint8Array(await (await new Promise(function(r){c.toBlob(r,type)})).arrayBuffer())}
  list.push({path:path,size:data.length,get:(function(d){return async function(){return d}})(data)})}
 if(list.length)window.H2A_addFiles(list);
 m.textContent=list.length?'Added '+list.length+': '+list.map(function(f){return f.path}).join(', ')+'. Replace them with real pictures before you publish.':'No missing pictures found.'};
})();
;
/* === source lines 14203-14219 id=s7-picks === */
/* v0.0.59 (step 7): build only the targets you tick, one after another */
(function(){var $=function(i){return document.getElementById(i)},at=$('allZipBtn');if(!at)return;
var T=[['buildBtn','Android APK'],['aabBtn','.aab'],['exeBtn','Windows .exe'],['msixBtn','Microsoft .msix'],['linuxBtn','Linux'],['macBtn','Mac .app'],['dmgBtn','Mac .dmg'],['iosPwa','iOS web app']].filter(function(t){return $(t[0])});
var saved=['buildBtn'];try{saved=JSON.parse(localStorage.getItem('h2a-picks'))||saved}catch(e){}
var box=document.createElement('details');box.id='picks';box.innerHTML='<summary style="min-height:44px;cursor:pointer">Build only what I pick</summary><div class="row" style="flex-wrap:wrap;gap:4px 14px"></div><button type="button" class="small" id="pickGo2" style="min-height:44px">Build my picks</button> <span class="hint" id="pickMsg2" role="status"></span>';
var row=box.children[1];T.forEach(function(t){var l=document.createElement('label');l.style.cssText='min-height:44px;display:flex;align-items:center;gap:6px';l.innerHTML='<input type="checkbox" value="'+t[0]+'"> '+t[1];l.firstChild.checked=saved.indexOf(t[0])>=0;row.append(l)});
at.parentNode.after(box);
var got=null,orig=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){if(got&&this.download)got();return orig.apply(this,arguments)};
$('pickGo2').onclick=async function(){var go=this,ids=[].map.call(row.querySelectorAll('input:checked'),function(i){return i.value}),ok=[],no=[];
 if(!ids.length){$('pickMsg2').textContent='Tick at least one.';return}
 try{localStorage.setItem('h2a-picks',JSON.stringify(ids))}catch(e){}go.disabled=true;
 for(var id of ids){var name=T.find(function(t){return t[0]===id})[1];$('pickMsg2').textContent='Building '+name+' ('+(ok.length+no.length+1)+' of '+ids.length+')…';
  var done=await new Promise(function(res){var timer=setTimeout(function(){got=null;res(false)},30000);got=function(){clearTimeout(timer);got=null;res(true)};var b=$(id);if(b.disabled){clearTimeout(timer);got=null;res(false)}else{if(id==='buildBtn'){var poll=setInterval(function(){if(!got){clearInterval(poll);return}var x=[].find.call(document.querySelectorAll('dialog[open] button,dialog[open] a'),function(e){return /^download apk/i.test(e.textContent.trim())});if(x){clearInterval(poll);x.click()}},400)}b.click()}});
  (done?ok:no).push(name);await new Promise(function(r){setTimeout(r,1200)});document.querySelectorAll('dialog[open]').forEach(function(d){d.close()})}
 go.disabled=false;$('pickMsg2').textContent=(ok.length?'Built: '+ok.join(', ')+'.':'')+(no.length?' Not built: '+no.join(', ')+'. See the message in the Build log.':'')};
})();
;
/* === source lines 14220-14232 id=s8-shots === */
/* v0.0.60 (step 8): check my own screenshots against Google Play phone rules */
(function(){var at=document.getElementById('storeBtn');if(!at)return;
var d=document.createElement('details');d.id='shotBox';d.style.cssText='flex-basis:100%';
d.innerHTML='<summary style="min-height:44px;cursor:pointer">Check my screenshots (Google Play, phone)</summary><input type="file" id="shotCheckIn" accept="image/*" multiple aria-label="Screenshots to check"><div class="hint" id="shotOut" role="status" style="white-space:pre-line"></div>';
at.parentNode.append(d);
document.getElementById('shotCheckIn').onchange=async function(){var out=document.getElementById('shotOut'),list=[].slice.call(this.files),lines=[],good=0;
 for(var f of list){var bad=[];try{var b=new Uint8Array(await f.arrayBuffer()),png=b[0]===137&&b[1]===80,jpg=b[0]===255&&b[1]===216,img=await createImageBitmap(f),w=img.width,h=img.height;
   if(!png&&!jpg)bad.push('use PNG or JPEG');if(png&&(b[25]===4||b[25]===6))bad.push('PNG has transparency; save it without alpha');
   if(Math.min(w,h)<320||Math.max(w,h)>3840)bad.push('each side must be 320 to 3840 px');if(Math.max(w,h)>2*Math.min(w,h))bad.push('long side is over twice the short side, so Play may refuse it');
   if(f.size>8*1048576)bad.push('over 8 MB');if(!bad.length)good++;lines.push((bad.length?'✗ ':'✓ ')+f.name+' ('+w+' × '+h+')'+(bad.length?': '+bad.join('; '):''))}
  catch(e){lines.push('✗ '+f.name+': not a readable picture')}}
 if(list.length)lines.unshift(good+' of '+list.length+' pass.'+(good<2?' Google Play needs at least 2.':good>8?' Only 8 can be uploaded.':''));out.textContent=lines.join('\n');this.value=''};
})();
;
/* === source lines 14233-14249 id=setStep10 === */
/* step 10: show build-log messages inside Settings, and reset the display */
(function(){var set=document.getElementById('setCard'),log=document.getElementById('log');if(!set)return;
var say=document.createElement('div');say.id='setSay';say.className='hint';say.setAttribute('role','status');say.hidden=true;say.style.cssText='position:sticky;bottom:80px;margin:10px 0;padding:10px;border:1px solid currentColor;border-radius:10px;background:Canvas;color:CanvasText;overflow-wrap:anywhere';
var ab=set.querySelector('.setAbout');set.insertBefore(say,ab);var t;
function show(m){say.textContent=m;say.hidden=false;clearTimeout(t);t=setTimeout(function(){say.hidden=true},9000)}
if(log)new MutationObserver(function(list){if(document.body.getAttribute('data-tab')!=='settings')return;list.forEach(function(r){[].forEach.call(r.addedNodes,function(n){var m=(n.textContent||'').trim();if(m)show(m)})})}).observe(log,{childList:true});
var b=document.createElement('button');b.type='button';b.className='setRow';b.id='resetLook';b.innerHTML='<i>\u21BA</i><span><b>Reset display settings</b><small>Theme, text size and motion. Projects and key stay.</small></span>';
set.querySelector('.setBox').appendChild(b);
b.onclick=function(){var g=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
 for(var i=0;i<3&&+g('h2a-textsize');i++)document.getElementById('textSizeBtn').click();
 if(g('h2a-reducemotion')==='1')document.getElementById('motionBtn').click();
 var want=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark',now=document.documentElement.dataset.theme==='light'?'light':'dark';
 if(want!==now)document.getElementById('themeBtn').click();
 try{localStorage.removeItem('h2a-theme')}catch(e){}
 show('Display settings are back to default.')};
})();
;
/* === source lines 14250-14265 id=detStep2 === */
/* App details: explain a rejected version code; undo a button change */
(function(){var $=function(i){return document.getElementById(i)},ids=['appName','pkg','verName','verCode'],vc=$('verCode'),msg=$('verMsg');if(!vc||!msg)return;
var typed=null;vc.addEventListener('input',function(e){if(e.isTrusted)typed=vc.validity.badInput?'that text':vc.value});
vc.addEventListener('blur',function(){var t=typed;typed=null;if(t===null)return;setTimeout(function(){if(document.activeElement===vc)return;if(vc.value===t&&/^Version code “/.test(msg.textContent))msg.textContent='';if(t!==''&&vc.value!==t)msg.textContent='Version code “'+t+'” is not a whole number from 1 up, so '+vc.value+' was kept.'},300)});
var u=document.createElement('button');u.type='button';u.id='detUndo';u.className='small';u.style.minHeight='44px';u.textContent='Undo details change';u.hidden=true;msg.before(u);
var before=null,proj=null;
function read(){return ids.map(function(i){return $(i).value})}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('button');if(!t||!e.isTrusted)return;if(/^Version code “/.test(msg.textContent))msg.textContent='';
 if(/^proj/.test(t.id)){u.hidden=true;return}
 if(!/^(pdApply|fillFiles|pkgFromName|pkgPrefixBtn|nameCut|verBump|codeBump|bothBump|verDate)$/.test(t.id))return;
 var old=read(),p=($('projSel')||{}).value;
 setTimeout(function(){if(read().join('\n')!==old.join('\n')){before=old;proj=($('projSel')||{}).value;u.hidden=false}},700)},true);
document.addEventListener('change',function(e){if(e.target.id==='projSel')u.hidden=true});
u.onclick=function(){if(!before)return;ids.forEach(function(i,k){var el=$(i);if(el.value===before[k])return;el.value=before[k];el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))});u.hidden=true;msg.textContent='Details put back.'};
})();
;
/* === source lines 14266-14283 id=addMissing === */
/* step 6: add the files that Check files reports as missing, at the paths the code expects */
(function(){var $=function(i){return document.getElementById(i)},fix=$('fixBtn'),log=$('log');if(!fix||!log)return;
var b=document.createElement('button');b.type='button';b.id='missBtn';b.className=fix.className;b.style.minHeight='44px';b.hidden=true;
var inp=document.createElement('input');inp.type='file';inp.multiple=true;inp.id='missIn';inp.hidden=true;fix.after(b,inp);var want=[];
function resolve(from,ref){ref=ref.split(/[?#]/)[0];try{ref=decodeURIComponent(ref)}catch(e){}ref=ref.replace(/\\/g,'/');
 var parts=ref.charAt(0)==='/'?[]:from.split('/').slice(0,-1);ref.split('/').forEach(function(x){if(x==='..')parts.pop();else if(x&&x!=='.')parts.push(x)});return parts.join('/')}
function scan(){var have={},seen={};window.H2A_files().forEach(function(f){have[f.path]=1});want=[];
 [].forEach.call(log.children,function(n){var m=/^(.+?): (?:the code opens )?"(.+?)"(?: is not in your files|, but no such file)/.exec(n.textContent);if(!m)return;var p=resolve(/: the code opens /.test(n.textContent)?$('entry').value:m[1],m[2]);if(p&&!have[p]&&!seen[p]){seen[p]=1;want.push(p)}});
 b.hidden=!want.length;b.textContent='Add missing files ('+want.length+')'}
new MutationObserver(scan).observe(log,{childList:true});
b.onclick=function(){inp.click()};
inp.onchange=async function(){var picked=[].slice.call(inp.files);inp.value='';if(!picked.length)return;var add=[],left=[];
 picked.forEach(function(f){var hit=want.filter(function(p){return p.split('/').pop().toLowerCase()===f.name.toLowerCase()});
  if(!hit.length)left.push(f.name);hit.forEach(function(p){add.push({path:p,size:f.size,get:async function(){return new Uint8Array(await f.arrayBuffer())}})})});
 if(add.length){window.H2A_addFiles(add);await $('checkBtn').onclick()}
 var m=document.createElement('div');m.textContent=(add.length?'Added: '+add.map(function(a){return a.path}).join(', ')+'.':'Nothing added.')+(left.length?' Not on the missing list: '+left.join(', ')+'. Missing: '+(want.join(', ')||'none')+'.':'');log.prepend(m)};
})();
;
/* === source lines 14284-14301 id=sumAll === */
/* step 7: one SHA-256 list for every file downloaded in this session */
(function(){var at=document.getElementById('sumLast');if(!at||!window.crypto||!crypto.subtle)return;
var blobs=new Map(),got=new Map(),make=URL.createObjectURL,drop=URL.revokeObjectURL;
URL.createObjectURL=function(o){var u=make.apply(URL,arguments);if(o instanceof Blob)blobs.set(u,o);return u};
URL.revokeObjectURL=function(u){blobs.delete(u);return drop.apply(URL,arguments)};
var b=document.createElement('button');b.type='button';b.id='sumAllBtn';b.className=at.className;b.style.minHeight='44px';b.disabled=true;b.textContent='Save checksums of my downloads';
var note=document.createElement('div');note.className='hint';note.id='sumAllMsg';note.setAttribute('role','status');at.after(b,note);
function seen(a){var x=a&&a.download&&blobs.get(a.href);if(!x||a.download==='SHA256SUMS.txt')return;got.delete(a.download);got.set(a.download,x);if(got.size>30)got.delete(got.keys().next().value);b.disabled=false;b.textContent='Save checksums of my downloads ('+got.size+')';note.style.whiteSpace='pre-line';note.style.overflowWrap='anywhere';note.textContent='Built this session:\n'+Array.from(got,function(e){var n=e[1].size;return e[0]+' ('+(n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB')+')'}).join('\n');
// v0.0.93: get any file built this session again without rebuilding
for(const [name,blob] of got){const r=document.createElement('button');r.type='button';r.className='small dlAgain';r.style.cssText='min-height:44px;display:block;margin:4px 0;max-width:100%;overflow-wrap:anywhere';r.textContent='Download again: '+name;r.onclick=function(){const l=document.createElement('a'),u=URL.createObjectURL(blob);l.href=u;l.download=name;document.body.append(l);l.click();l.remove();setTimeout(function(){URL.revokeObjectURL(u)},60000)};note.append(r)}}
var click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.isConnected)seen(this);return click.apply(this,arguments)};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[download]');if(a)seen(a)},true);
b.onclick=async function(){b.disabled=true;note.textContent='Working out checksums…';var lines=[];
 try{for(var e of got){var h=await crypto.subtle.digest('SHA-256',await e[1].arrayBuffer());lines.push(Array.from(new Uint8Array(h),function(n){return n.toString(16).padStart(2,'0')}).join('')+'  '+e[0])}
  var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([lines.join('\n')+'\n'],{type:'text/plain'}));a.download='SHA256SUMS.txt';a.click();setTimeout(function(){URL.revokeObjectURL(a.href)},4000);note.textContent='Saved SHA256SUMS.txt for '+lines.length+' file'+(lines.length>1?'s':'')+'.'}
 catch(x){note.textContent='Could not read a file: '+(x.message||x)}b.disabled=false};
})();
;
/* === source lines 14303-14313 id=storeStep8 === */
/* step 8 */
(function(){var $=function(i){return document.getElementById(i)};
document.addEventListener('click',function(e){if(!e.target||e.target.id!=='xsAll')return;var m=$('xsAllMsg');if(!m){m=document.createElement('div');m.id='xsAllMsg';m.className='hint';m.setAttribute('role','status');e.target.after(m)}
 var n=$('xsOut').querySelectorAll('img').length;m.textContent=n?'Saving '+n+' screenshot'+(n>1?'s':'')+'…':'No screenshots yet. Choose your pictures, press Make store screenshots, then save.'},true);
var f=$('lwNew');if(!f)return;var b=document.createElement('button');b.type='button';b.id='lwDraft';b.className='small';b.style.minHeight='44px';b.textContent='Draft release notes';
var m=document.createElement('div');m.id='lwDraftMsg';m.className='hint';m.setAttribute('role','status');(f.closest('label')||f).after(b,m);
b.onclick=function(){if(f.value.trim()){m.textContent='You already have release notes, so they were left as they are.';return}
 var name=$('appName').value.trim()||'the app',v=$('verName').value.trim()||'1.0',first=/^1(\.0)*$/.test(v);
 f.value=first?'First release of '+name+'.':'Version '+v+' of '+name+': ';f.dispatchEvent(new Event('input',{bubbles:true}));f.focus();m.textContent=first?'Added. Edit it to say what people can do in your app.':'Added the start. Finish the sentence with what changed.'};
})();
;
/* === source lines 14314-14328 id=peekBackup === */
/* step 9: list what a backup holds; changes nothing */
(function(){var at=document.getElementById('projBackup'),row=at&&at.parentNode;if(!row)return;
var b=document.createElement('button');b.type='button';b.id='peekBtn';b.className='small';b.style.minHeight='44px';b.textContent='Look inside a backup';
var inp=document.createElement('input');inp.type='file';inp.id='peekIn';inp.accept='.json,.zip';inp.hidden=true;
var out=document.createElement('div');out.id='peekOut';out.className='hint';out.setAttribute('role','status');out.style.cssText='white-space:pre-line;overflow-wrap:anywhere';
row.after(out);(document.getElementById('projOne')||at).after(b,inp);
b.onclick=function(){inp.click()};
inp.onchange=async function(){var f=inp.files[0];inp.value='';if(!f)return;out.textContent='Reading…';
 try{var text,n=null;if(/\.zip$/i.test(f.name)){var es=await ApkCore.readZip(await f.arrayBuffer()),m=es.find(function(x){return x.path==='h2a-project.json'});if(!m)throw 0;text=new TextDecoder().decode(m.data);n=es.filter(function(x){return x.path.indexOf('files/')===0&&!x.path.endsWith('/')}).length}else text=await f.text();
  var j=JSON.parse(text);if(!j||j.type!=='html-to-apk-projects'||!j.projects)throw 0;
  var list=Object.values(j.projects).filter(function(o){return o&&typeof o==='object'});
  out.textContent=[f.name+': '+list.length+' project'+(list.length===1?'':'s')].concat(list.map(function(o){return '• '+(o.appName||'(no name)')+', '+(o.pkg||'no package ID')+', version '+(o.verName||'?')+' (code '+(o.verCode||'?')+')'}),[n===null?'Settings only: no code files inside.':n+' code file'+(n===1?'':'s')+' inside.','Your signing key is not in backups. Nothing was changed.']).join('\n')}
 catch(e){out.textContent='“'+f.name+'” is not a projects backup or full backup.'}};
})();
;
/* === source lines 14329-14344 id=v71-settings === */
(function(){
var set=document.getElementById('setCard');if(!set)return;
var ex=[].find.call(set.querySelectorAll('.setRow'),function(r){return r.textContent.indexOf('Export signing key')>-1}),kc=document.getElementById('keyExport');
if(ex&&kc)new MutationObserver(function(){if(!kc.disabled)ex.querySelector('small').textContent='Back up your key (keep it private)'}).observe(kc,{attributes:true,attributeFilter:['disabled']});
window.addEventListener('click',function(e){if(!e.target.closest('#setCard .setRow'))return;set.querySelectorAll('[role=status]').forEach(function(m){m.textContent='';m.hidden=true})},true);
var b=document.createElement('button');b.type='button';b.className='setRow';b.id='browserCheck';
b.innerHTML='<i>\u2316</i><span><b>Check this browser</b><small>Can it build, save and remember?</small></span>';
b.onclick=function(){var bad=[];
if(!(window.crypto&&crypto.subtle))bad.push('signing apps');
try{localStorage.setItem('h2a-probe','1');localStorage.removeItem('h2a-probe')}catch(e){bad.push('saving projects and your key')}
if(!window.CompressionStream||!window.DecompressionStream)bad.push('compression (some ZIP and package features)');
if(!('download' in document.createElement('a')))bad.push('downloading files');
b.querySelector('small').textContent=bad.length?'Problem with: '+bad.join(', ')+'. Try a current Chrome, Edge or Firefox.':'All good: this browser can sign, compress, save and download.';};
var h=[].find.call(set.querySelectorAll('.setH'),function(x){return x.textContent==='Help & checks'});
if(h)h.nextElementSibling.appendChild(b);
})();
;
/* === source lines 14345-14348 id=v72-homename === */
(function(){var n=document.getElementById('appName');if(!n)return;
var p=document.createElement('div');p.id='homeName';p.className='hint';n.after(p);var last;
function f(){var v=n.value.trim();if(v===last)return;last=v;var c=Array.from(v);p.textContent=c.length>12?'Under the icon it may show as: '+c.slice(0,11).join('').trim()+'\u2026':'';}
n.addEventListener('input',f);setInterval(f,400);f();})();
;
/* === source lines 14349-14354 id=v72-datebump === */
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('button');if(!b)return;
if(!(b.id==='verBump'||b.id==='bothBump'||/^(Bug fix|New feature|Big change) \+1$/.test(b.textContent.trim())))return;
var n=document.getElementById('verName'),m=/^(20\d\d\.\d\d?\.\d\d?)(?:\.(\d+))?$/.exec(n.value.trim());if(!m)return;
setTimeout(function(){var d=new Date(),t=d.getFullYear()+'.'+(d.getMonth()+1)+'.'+d.getDate(),norm=function(x){return x.split('.').map(Number).join('.')};
n.value=norm(m[1])===t?m[1]+'.'+((+m[2]||0)+1):t;if(norm(m[1])>t&&new Date(m[1].replace(/\./g,'/'))>d)n.value=m[1]+'.'+((+m[2]||0)+1);
n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));},0);},true);
;
/* === source lines 14355-14365 id=v73-grey === */
setTimeout(function(){var a=document.getElementById('iconMirror');if(!a)return;
var b=document.createElement('button');b.type='button';b.id='iconGrey';b.className='small';b.textContent='Black and white';b.style.minHeight='44px';
var old=null;function load(x){var t=new DataTransfer();t.items.add(new File([x],'icon.png',{type:'image/png'}));var f=document.getElementById('inIcon');f.files=t.files;f.dispatchEvent(new Event('change'))}
document.getElementById('inIcon').addEventListener('change',function(e){if(e.isTrusted){old=null;b.textContent='Black and white'}});
b.onclick=function(){if(old){load(old);old=null;b.textContent='Black and white';return}var im=window.H2A_icon&&window.H2A_icon();if(!im){var n=document.getElementById('iconHint');n.textContent='Add your own image first, then make it black and white.';n.hidden=false;return}
var w=im.naturalWidth||512,h=im.naturalHeight||512,k=Math.min(1,1024/Math.max(w,h));w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
var c=document.createElement('canvas');c.width=w;c.height=h;var g=c.getContext('2d');g.drawImage(im,0,0,w,h);var d=g.getImageData(0,0,w,h),p=d.data;
for(var i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=Math.round(.299*p[i]+.587*p[i+1]+.114*p[i+2]);
g.putImageData(d,0,0);var o=document.createElement('canvas');o.width=w;o.height=h;o.getContext('2d').drawImage(im,0,0,w,h);
o.toBlob(function(ob){c.toBlob(function(nb){if(ob&&nb){old=ob;b.textContent='Bring colours back';load(nb)}},'image/png')},'image/png')};
a.after(b);},100);
;
/* === source lines 14366-14373 id=v74-why === */
(function(){var a=document.getElementById('permOff');if(!a)return;
var L=[['internet','Internet: used to load online content.'],['vibrate','Vibration: used for touch and alert feedback.'],['camera','Camera: used to take photos or scan inside the app.'],['mic','Microphone: used to record sound inside the app.'],['geo','Location: used for features based on where you are.']];
var b=document.createElement('button');b.type='button';b.id='permWhy';b.className='btn';b.style.cssText='min-height:44px;margin:8px 8px 8px 0';b.textContent='Copy permission explanations';
var o=document.createElement('textarea');o.id='permWhyOut';o.readOnly=true;o.hidden=true;o.rows=6;o.style.width='100%';o.setAttribute('aria-label','Permission explanations');
b.onclick=function(){var t=L.filter(function(x){return document.getElementById(x[0]).checked}).map(function(x){return x[1]}).join('\n')||'This app asks for no permissions.';
o.value=t;o.hidden=false;var ok=function(){b.textContent='Copied. Edit to match your app'},no=function(){o.select();b.textContent='Select the text below and copy it'};
navigator.clipboard?navigator.clipboard.writeText(t).then(ok,no):no();setTimeout(function(){b.textContent='Copy permission explanations'},2500)};
a.after(b,o);})();
;
/* === source lines 14374-14381 id=v75-pb === */
(function(){var a=document.getElementById('pbOff');if(!a)return;
var L={keepAwake:'Keep screen awake',lockZoom:'Lock zoom',noSelect:'No text selection',noBounce:'No bounce',hideScroll:'Hide scrollbars',fastTap:'Fast tap',noTapFlash:'No tap flash',noImgDrag:'No image drag',smoothScroll:'Smooth scrolling',fixText:'Fixed text size',noCopy:'No copy',showErrors:'Show errors',keepScroll:'Remember scroll place',calmMotion:'No animations',offlineBar:'Offline bar'};
var p=document.createElement('p');p.id='pbNow';p.className='hint';p.setAttribute('role','status');a.before(p);var last;
function f(){var el=function(i){var e=document.getElementById(i);return e&&e.checked},on=Object.keys(L).filter(el).map(function(k){return L[k]});
var t=on.length?on.length+' page options on: '+on.join(', ')+'.':'No page options on.';
if(el('smoothScroll')&&el('calmMotion'))t+=' Note: No animations cancels Smooth scrolling.';
if(t!==last)p.textContent=last=t;}
document.addEventListener('change',f);setInterval(f,500);f();})();
;
/* === source lines 14382-14390 id=v76-pages === */
(function(){var f=document.getElementById('fixBtn'),m=document.getElementById('missIn');if(!f||!m)return;
var b=document.createElement('button');b.type='button';b.id='addPages';b.textContent='Add placeholder pages';b.style.minHeight='44px';
var o=document.createElement('span');o.className='hint';o.id='addPagesMsg';o.setAttribute('role','status');
b.onclick=function(){var c=document.getElementById('checkBtn');if(c.disabled){o.textContent='Add your files first.';return}c.click();o.textContent='Looking\u2026';
setTimeout(function(){var re=/"([^"\n]+\.html?)(?:[?#][^"\n]*)?" is not in your files/gi,t=document.getElementById('log').textContent,x,n={};while((x=re.exec(t)))n[x[1].split('/').pop()]=1;
var names=Object.keys(n);if(!names.length){o.textContent='No missing pages found.';return}
var d=new DataTransfer();names.forEach(function(p){d.items.add(new File(['<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Coming soon</title></head><body><h1>Coming soon</h1><p><a href="javascript:history.back()">Go back</a></p></body></html>'],p,{type:'text/html'}))});
m.files=d.files;m.dispatchEvent(new Event('change',{bubbles:true}));o.textContent='Added: '+names.join(', ')+'. Replace with your real pages before publishing.'},1500)};
f.after(b,o);})();
;
/* === source lines 14391-14397 id=v78-copycl === */
(function(){var a=document.getElementById('xsSafe');if(!a)return;
var b=document.createElement('button');b.type='button';b.id='xsSafeCopy';b.className=a.className;b.style.minHeight='44px';b.textContent='Copy checklist';
b.onclick=function(){var o=document.getElementById('xsSafeOut'),t=o?(o.value||o.textContent).trim():'';
function say(m){b.textContent=m;setTimeout(function(){b.textContent='Copy checklist'},2500)}
if(!t){say('Press Make checklist first');return}
navigator.clipboard?navigator.clipboard.writeText(t).then(function(){say('Copied')},function(){say('Copy blocked')}):say('Copy blocked')};
a.after(b);})();
;
/* === source lines 14398-14404 id=v79-list === */
(function(){var a=document.getElementById('projBackup'),sel=document.getElementById('projSel');if(!a||!sel)return;
var b=document.createElement('button');b.type='button';b.id='projList';b.className=a.className;b.style.minHeight='44px';b.textContent='Copy list of my apps';
b.onclick=function(){var t=Array.from(sel.options,function(o){return o.text}).join('\n');
function say(m){b.textContent=m;setTimeout(function(){b.textContent='Copy list of my apps'},2500)}
if(!t){say('No apps saved yet');return}
navigator.clipboard?navigator.clipboard.writeText(t).then(function(){say('Copied '+sel.options.length+' app'+(sel.options.length>1?'s':''))},function(){say('Copy blocked')}):say('Copy blocked')};
a.after(b);})();
;
/* === source lines 14405-14411 id=v080-details === */
(function(){var $=function(i){return document.getElementById(i)},p=$('pkg'),n=$('appName'),c=$('verCode'),m=$('verMsg'),MAX=2100000000;if(!p||!n||!c||!m)return;
// an empty or one-word "com" ID is rebuilt from the app name instead of becoming com / com.com
p.addEventListener('blur',function(){var t=p.value.trim().toLowerCase();if(t!==''&&t!=='com')return;if(!n.value.trim())return;$('pkgFromName').click();var a=$('pkgAdj');if(a){a.textContent='✓ Package ID was empty, so it was made again from the app name.';a.style.display='block'}},true);
var box=document.createElement('div');box.id='lastBuild';box.className='hint';box.setAttribute('role','status');var txt=document.createElement('span'),b=document.createElement('button');b.type='button';b.className='small';b.style.cssText='min-height:44px;margin-left:8px';box.append(txt,b);m.after(box);var next=0;
b.onclick=function(){c.value=next;c.dispatchEvent(new Event('input',{bubbles:true}));c.dispatchEvent(new Event('change',{bubbles:true}));paint()};
function paint(){var a=[];try{a=JSON.parse(localStorage.getItem('h2a-history')||'[]')}catch(e){}var h=(Array.isArray(a)?a:[]).filter(function(x){return x&&x.pkg===p.value.trim()&&+x.vc>0}),top=null;h.forEach(function(x){if(!top||+x.vc>+top.vc)top=x});box.hidden=!top;if(!top)return;var low=+c.value<=+top.vc;next=Math.min(+top.vc+1,MAX);var t='Last build of this ID: version '+top.vn+' (code '+top.vc+').'+(low?' Your code must be higher to update it.':'');if(txt.textContent!==t)txt.textContent=t;box.style.color=low?'var(--warn)':'';b.hidden=!low||+top.vc>=MAX;b.textContent='Use code '+next}
paint();setInterval(paint,700)})();
;
/* === source lines 14412-14418 id=v081-icon === */
(function(){var $=function(i){return document.getElementById(i)},hex=$('bgColorHex'),warn=$('bgWarn'),iw=$('iconWarn'),ih=$('iconHint');if(!hex||!warn)return;
var fix=document.createElement('button');fix.type='button';fix.id='bgFix';fix.className='small';fix.textContent='Fix background colour';fix.style.minHeight='44px';fix.hidden=true;warn.after(fix);
var shown=function(e){return !!(e&&e.offsetParent&&e.textContent.trim())};
fix.onclick=function(){var c=['#FFFFFF','#111111','#1E3A8A'],i=0;(function next(){hex.value=c[i++];hex.dispatchEvent(new Event('input',{bubbles:true}));hex.dispatchEvent(new Event('change',{bubbles:true}));setTimeout(function(){if(shown(warn)&&i<c.length)next()},250)})()};
// one warning about the picture is enough: the longer one below the icon already covers size and shape
function tidy(){fix.hidden=!(shown(warn)&&/disappear/.test(warn.textContent));if(iw&&ih){var dup=shown(ih)&&/blurry|square/.test(ih.textContent);iw.style.display=dup?'none':iw.dataset.hid?'':iw.style.display;if(dup)iw.dataset.hid='1';else delete iw.dataset.hid}}
tidy();setInterval(tidy,400)})();
;
/* === source lines 14419-14423 id=v082-unused === */
(function(){var $=function(i){return document.getElementById(i)},list=[['vibrate','vib','vibration'],['camera','cam','camera'],['mic','mic','microphone'],['geo','geo','location']],at=$('vibrate')&&$('vibrate').closest('.opt');if(!at)return;
var box=document.createElement('div'),txt=document.createElement('span'),b=document.createElement('button');box.id='unusedPerm';box.className='hint';box.setAttribute('role','status');box.style.color='var(--warn)';box.hidden=true;b.type='button';b.className='small';b.textContent='Turn off unused';b.style.cssText='min-height:44px;margin-left:8px';box.append(txt,b);at.before(box);var extra=[];
b.onclick=function(){extra.forEach(function(x){if($(x[0]).checked)$(x[0]).click()});paint()};
function paint(){var hw=window.__h2aHw,go=$('buildBtn');extra=!hw||go.disabled||$('manualPerm').checked?[]:list.filter(function(x){return $(x[0]).checked&&!hw[x[1]]});box.hidden=!extra.length;var t=extra.length?'Switched on, but no code using it was found: '+extra.map(function(x){return x[2]}).join(', ')+'.':'';if(txt.textContent!==t)txt.textContent=t}
paint();setInterval(paint,600)})();
;
/* === source lines 14424-14428 id=v083-applike === */
(function(){var off=document.getElementById('pbOff');if(!off)return;
var ids=['lockZoom','noSelect','noBounce','hideScroll','fastTap','noTapFlash','noImgDrag','fixText'],b=document.createElement('button');b.type='button';b.id='pbApp';b.className=off.className;b.style.cssText='min-height:44px;margin:0 8px 8px 0';b.textContent='Make it feel like an app';
var m=document.createElement('div');m.className='hint';m.setAttribute('role','status');off.before(b);off.after(m);
// only switches these on; anything else you chose stays as it is
b.onclick=function(){var n=0;ids.forEach(function(i){var e=document.getElementById(i);if(e&&!e.checked&&!e.disabled){e.click();n++}});m.textContent=n?'Turned on '+n+' switches. Zoom and text selection are now off, so keep them on for reading apps.':'Those switches are already on.'}})();
;
/* === source lines 14429-14436 id=v084-jump === */
(function(){var $=function(i){return document.getElementById(i)},ck=$('checkBtn'),log=$('log');if(!ck||!log)return;
var box=document.createElement('div');box.id='jumpBox';box.setAttribute('role','group');box.setAttribute('aria-label','Open a file that has a problem');box.style.cssText='display:flex;flex-wrap:wrap;gap:8px;margin:8px 0';ck.parentElement.after(box);
function row(p){return [...document.querySelectorAll('#fileList .file')].find(function(f){return f.dataset.path===p})}
function open(p,line){var f=row(p);if(!f){var q=$('fileFilter');if(q){q.value='';q.dispatchEvent(new Event('input',{bubbles:true}))}f=row(p)}if(!f)return;var t=f.closest('[data-tab]');if(t&&window.h2aShowTab)window.h2aShowTab(t.dataset.tab,false);f.querySelector('.p').click();
 setTimeout(function(){var a=$('feBody').querySelector('textarea');if(!a)return;a.scrollIntoView({block:'center'});a.focus();if(!line)return;var L=a.value.split('\n'),s=L.slice(0,line-1).join('\n').length+(line>1?1:0);a.setSelectionRange(s,s+(L[line-1]||'').length);a.scrollTop=Math.max(0,(line-3)*(parseFloat(getComputedStyle(a).lineHeight)||18))},250)}
ck.addEventListener('click',function(){var old=new Set(log.children),fresh=function(){return [...log.children].filter(function(e){return !old.has(e)})};box.textContent='';var tries=0,last=-1,iv=setInterval(function(){var n=fresh().length;if(n===last&&n>0||++tries>40){clearInterval(iv);var seen={};fresh().forEach(function(d){var x=d.textContent,paths=[...document.querySelectorAll('#fileList .file')].map(function(f){return f.dataset.path}),p=paths.find(function(p){return x.indexOf(p+': ')>=0&&x.indexOf(p+': ')<4});if(!p||seen[p]||Object.keys(seen).length>=6)return;seen[p]=1;var m=/\bline (\d+)/.exec(x),line=m?+m[1]:0,b=document.createElement('button');b.type='button';b.className='small';b.style.minHeight='44px';b.textContent='Open '+p+(line?' (line '+line+')':'');b.onclick=function(){open(p,line)};box.append(b)})}last=n},400)});
// after files change the old buttons could point at the wrong place
new MutationObserver(function(){[...box.children].length&&!document.querySelector('#fileList .file')&&(box.textContent='')}).observe($('fileList'),{childList:true})})();
;
/* === source lines 14437-14446 id=v085-pick === */
(function(){var $=function(i){return document.getElementById(i)},all=$('allBtn');if(!all)return;
var list=[['buildBtn','APK'],['exeBtn','Windows .exe'],['linuxBtn','Linux'],['macBtn','Mac app'],['dmgBtn','Mac .dmg']],K='h2a-pick',saved=[];try{saved=JSON.parse(localStorage.getItem(K))||[]}catch(e){}
var d=document.createElement('details');d.id='pickBox';d.innerHTML='<summary style="min-height:44px;display:flex;align-items:center">Build only the ones I pick</summary>';
list.forEach(function(x){var l=document.createElement('label'),c=document.createElement('input');l.style.cssText='display:inline-flex;align-items:center;gap:6px;min-height:44px;margin-right:14px';c.type='checkbox';c.value=x[0];c.checked=saved.indexOf(x[0])>=0;l.append(c,x[1]);d.append(l)});
var go=document.createElement('button'),m=document.createElement('div');go.type='button';go.id='pickGo';go.className='small';go.textContent='Build picked';go.style.cssText='display:block;min-height:44px';m.className='hint';m.id='pickMsg';m.setAttribute('role','status');d.append(go,m);all.parentElement.after(d);
d.addEventListener('change',function(){try{localStorage.setItem(K,JSON.stringify([...d.querySelectorAll('input:checked')].map(function(c){return c.value})))}catch(e){}});
var wait=function(ms){return new Promise(function(r){setTimeout(r,ms)})},busy=function(){return list.some(function(x){return $(x[0]).disabled})};
go.onclick=async function(){var picked=[...d.querySelectorAll('input:checked')].map(function(c){return c.value});if(!picked.length){m.textContent='Tick at least one first.';return}if(busy()){m.textContent='Add your files first, or wait for the current build to finish.';return}
 go.disabled=true;for(var i=0;i<picked.length;i++){var name=list.find(function(x){return x[0]===picked[i]})[1];m.textContent='Building '+(i+1)+' of '+picked.length+': '+name+'…';$(picked[i]).click();var calm=0,t=Date.now();await wait(800);while(calm<3&&Date.now()-t<120000){await wait(400);calm=busy()?0:calm+1}}
 go.disabled=false;m.textContent='Finished '+picked.length+'.'+(picked.indexOf('buildBtn')>=0&&$('dl').href.indexOf('blob:')===0?' For the APK, tap Download APK.':'')+' The log explains anything missing.'}})();
;
/* === source lines 14447-14449 id=v086-copyone === */
(function(){var c=document.getElementById('lwCopy'),m=document.getElementById('lwMsg');if(!c)return;
[['lwShort','Copy short description'],['lwTitle','Copy title']].forEach(function(x){var b=document.createElement('button');b.type='button';b.id=x[0]+'Copy';b.className=c.className;b.style.minHeight='44px';b.textContent=x[1];
b.onclick=function(){var e=document.getElementById(x[0]),t=e?e.value.trim():'';if(!t){m.textContent='Write something first.';return}navigator.clipboard.writeText(t).then(function(){m.textContent='Copied '+Array.from(t).length+' characters.'},function(){e.select();m.textContent='Copy blocked. The text is selected, so copy it by hand.'})};c.after(b)})})();
;
/* === source lines 14450-14454 === */
/* Copy self-test result */
(()=>{const o=document.getElementById('testOut'),r=document.getElementById('testRes'),b=document.createElement('button');if(!o||!r)return;b.type='button';b.id='testCopy';b.className='small';b.style.minHeight='44px';b.textContent='Copy self-test result';b.hidden=true;o.before(b);
const sync=()=>{b.hidden=!/passed|failed/i.test(r.textContent);b.textContent='Copy self-test result'};new MutationObserver(sync).observe(r,{childList:true,characterData:true,subtree:true});
b.onclick=()=>navigator.clipboard.writeText('Universal App Builder v'+window.H2A_VERSION+'\n'+r.textContent+'\n'+o.innerText).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser')})();
;
/* === source lines 14455-14460 === */
/* Use 1.0 for a version name that is not numbers */
(()=>{const v=document.getElementById('verName');if(!v)return;const b=document.createElement('button');b.type='button';b.id='verFix';b.className='small';b.style.minHeight='44px';b.textContent='Use 1.0';b.hidden=true;(v.closest('label')||v).after(b);
const sync=()=>{const t=v.value.trim();b.hidden=!t||/^\d+(\.\d+)*$/.test(t)};
b.onclick=()=>{v.value='1.0';v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}));sync()};
for(const e of['input','change','click'])document.addEventListener(e,()=>setTimeout(sync,50));setTimeout(sync,800)})();
;
/* === source lines 14461-14465 === */
/* Copy the permissions read from an APK */
(()=>{const o=document.getElementById('apkPermOut');if(!o)return;const b=document.createElement('button');b.type='button';b.id='apkPermCopy';b.className='small';b.style.minHeight='44px';b.textContent='Copy APK permissions';b.hidden=true;o.after(b);
new MutationObserver(()=>{b.hidden=!/Permissions:/.test(o.textContent);b.textContent='Copy APK permissions'}).observe(o,{childList:true,characterData:true,subtree:true});
b.onclick=()=>navigator.clipboard.writeText(o.textContent).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser')})();
;
/* === source lines 14466-14470 === */
/* Preview any page without changing the start page */
(()=>{const $=i=>document.getElementById(i),p=$('pvBtn'),c=$('pvClose'),en=$('entry');if(!p||!c||!en)return;const s=document.createElement('select');s.id='pvPage';s.style.width='auto';s.setAttribute('aria-label','Page to preview');s.hidden=true;$('pvSize').before(s);let inner=false;
p.addEventListener('click',()=>{if(inner)return;s.innerHTML='';for(const o of en.options)if(o.value)s.add(new Option(o.value,o.value));s.value=en.value;s.hidden=s.options.length<2});
s.onchange=async()=>{const old=en.value;en.value=s.value;inner=true;try{await p.onclick?.call(p)}finally{inner=false;en.value=old}}})();
;
/* === source lines 14471-14475 === */
/* Copy the Play readiness list as plain text */
(()=>{const o=document.getElementById('readyOut');if(!o)return;const b=document.createElement('button');b.type='button';b.id='readyCopy';b.className='out';b.style.minHeight='44px';b.textContent='Copy readiness list';b.hidden=true;o.after(b);
new MutationObserver(()=>{b.hidden=!o.textContent.trim();b.textContent='Copy readiness list'}).observe(o,{childList:true,subtree:true,characterData:true});
b.onclick=()=>navigator.clipboard.writeText([...o.children].map(e=>'- '+e.textContent).join('\n')).then(()=>b.textContent='Copied',()=>b.textContent='Copy blocked by browser')})();
;
/* === source lines 14476-14483 === */
/* v0.0.97: one button that runs both checks and reports together */
(function(){var $=function(i){return document.getElementById(i)},b=$('allCheckBtn'),o=$('allCheckOut');if(!b)return;
if(!o){o=document.createElement('div');o.id='allCheckOut';o.className='hint';o.setAttribute('role','status');o.style.cssText='white-space:pre-line;overflow-wrap:anywhere;flex-basis:100%';b.parentElement.appendChild(o);}
function run(id){var x=$(id);if(!x||x.disabled)return Promise.resolve(false);x.click();return new Promise(function(res){var t=0;(function w(){if(!x.disabled)return res(true);if((t+=300)>180000)return res(false);setTimeout(w,300)})()})}
b.onclick=async function(){b.disabled=true;o.textContent='Checking the builder\u2026';
try{var a=await run('testBtn'),r1=a?$('testRes').textContent:'did not finish';o.textContent='Checking every output\u2026';
var c=await run('selfTestBtn'),r2=c&&$('selfTestOut')?$('selfTestOut').textContent:'did not finish';
o.textContent='Builder: '+r1+'\nOutputs:\n'+r2;}finally{b.disabled=false}};})();
;
/* === source lines 14484-14490 === */
/* v0.0.1: App details: shorten a long name; clear the old version message */
(function(){var $=function(i){return document.getElementById(i)},n=$('appName'),v=$('verName'),h=$('nameLen'),m=$('verMsg');if(!n||!v||!h||!m)return;
var b=document.createElement('button');b.type='button';b.id='nameCut';b.className='small';b.style.minHeight='44px';b.textContent='Shorten to 30 (Play title limit)';h.after(b);
function show(){b.hidden=[...n.value.trim()].length<=30}
b.onclick=function(){var a=[...n.value.trim()],t=a.slice(0,30).join(''),k=t.lastIndexOf(' ');if(a[30]!==' '&&k>14)t=t.slice(0,k);n.value=t.trim();['input','change'].forEach(function(x){n.dispatchEvent(new Event(x,{bubbles:true}))});show()};
n.addEventListener('input',show);setInterval(show,700);show();
v.addEventListener('input',function(e){if(e.isTrusted&&/^Version name is now/.test(m.textContent))m.textContent=''});})();
;
/* === source lines 14491-14500 === */
/* v0.0.3: clear the old margin note; reset Screen and icon */
(function(){var $=function(i){return document.getElementById(i)},note=$('iconPadNote'),inp=$('inIcon'),body=document.querySelector('.grpLook .grpBody');
if(note&&inp){inp.addEventListener('change',function(){var f=inp.files&&inp.files[0];if(f&&f.name!=='icon-margin.png')note.textContent=''},true)}
if(!body)return;var b=document.createElement('button');b.type='button';b.id='lookReset';b.className='small';b.style.cssText='min-height:44px;margin-top:8px';var L='Reset screen and icon',armed=0;b.textContent=L;body.appendChild(b);
var m=document.createElement('div');m.className='hint';m.setAttribute('role','status');b.after(m);
function set(i,v){var e=$(i);if(!e)return;e.value=v;['input','change'].forEach(function(x){e.dispatchEvent(new Event(x,{bubbles:true}))})}
b.onclick=function(){if(!armed){m.textContent='';b.textContent='Tap again to reset';armed=setTimeout(function(){armed=0;b.textContent=L},4000);return}
clearTimeout(armed);armed=0;b.textContent=L;var r=document.querySelector('input[name=orientSeg][value=auto]');if(r)r.click();
set('bgColor','#ffffff');set('statusColor','#1e3a8a');set('navColor','#000000');var bar=$('barOn');if(bar&&bar.checked)bar.click();set('iconText','');$('iconReset').click();if(note)note.textContent='';
m.textContent='Screen and icon are back to the defaults. Your own image can be restored with Bring back my image.'}})();
;
/* === source lines 14501-14508 === */
/* v0.0.4: compare a chosen APK's permissions with this project */
(function(){var $=function(i){return document.getElementById(i)},o=$('apkPermOut');if(!o)return;var c=document.createElement('div');c.id='apkPermCmp';c.className='hint';c.setAttribute('role','status');c.style.cssText='white-space:pre-line';o.after(c);
async function mine(){var u={};if(!$('manualPerm').checked&&window.H2A_detectHardware&&window.H2A_files){var l=[];for(var f of window.H2A_files())l.push({path:f.path,data:f.data||(/\.(html?|js|mjs|cjs|jsx|tsx?|vue|svelte)$/i.test(f.path)&&f.size<5e7?await f.get():null)});u=window.H2A_detectHardware(l)}var p=[];
if($('internet').checked)p.push('INTERNET','ACCESS_NETWORK_STATE');if($('vibrate').checked||u.vib)p.push('VIBRATE');if($('camera').checked||u.cam)p.push('CAMERA');if($('mic').checked||u.mic)p.push('RECORD_AUDIO','MODIFY_AUDIO_SETTINGS');if($('geo').checked||u.geo)p.push('ACCESS_FINE_LOCATION','ACCESS_COARSE_LOCATION');return p}
new MutationObserver(async function(){var m=/Permissions: (.*)\nPlain http:\/\/ allowed: (yes|no)/.exec(o.textContent);if(!m){c.textContent='';return}
var a=m[1]==='none'?[]:m[1].split(', '),p=await mine(),extra=a.filter(function(x){return p.indexOf(x)<0}),miss=p.filter(function(x){return a.indexOf(x)<0}),http=$('internet').checked&&$('cleartext').checked,t=[];
if(extra.length)t.push('Only in this APK: '+extra.join(', '));if(miss.length)t.push('Only in your project now: '+miss.join(', '));if((m[2]==='yes')!==http)t.push('Plain http:// differs: APK '+m[2]+', project '+(http?'yes':'no'));
c.textContent=t.length?'Compared with your project:\n'+t.join('\n'):'Same permissions as your project now.'}).observe(o,{childList:true,characterData:true,subtree:true})})();
;
/* === source lines 14528-14534 === */
/* v0.0.1 interface pass */
(function(){var $=function(i){return document.getElementById(i)};
var b=$('buildBtn');if(b)b.parentElement.classList.add('ui-buildgrid');
var note=$('projNote'),vg=$('verName')&&$('verName').closest('.grid2'),box=$('orientBox');if(note&&box){var l=note.closest('label');var opt=document.querySelector('.optgrp');(opt||box).before(l)}
var h=$('homeName');if(h){for(var e=h.nextElementSibling;e&&e.id!=='nameLen';e=e.nextElementSibling){if(!e.id&&/^App name: \d/.test(e.textContent)){e.style.display='none';break}}}
var about=document.querySelector('.setAbout');if(about&&$('mcpBtn')){var d=document.createElement('div');d.id='devTools';d.setAttribute('role','group');d.setAttribute('aria-label','Developer tools');
[['mcpBtn','Get the MCP server'],['kitBtn','Get the agent kit']].forEach(function(x){if(!$(x[0]))return;var n=document.createElement('button');n.type='button';n.id=x[0]+'2';n.textContent=x[1];n.onclick=function(){$(x[0]).click()};d.appendChild(n)});about.before(d)}})();
;
/* === source lines 14546-14560 === */
/* v0.0.1 interface pass 2 */
(function(){var $=function(i){return document.getElementById(i)},name=$('appName');if(!name)return;var sec=name.closest('section');
function drawer(id,title,before){var d=document.createElement('details');d.id=id;d.className='ui-drawer';d.innerHTML='<summary></summary><div class="ui-tools"></div>';d.firstChild.textContent=title;before.before(d);return d.lastChild}
var vg=$('verName').closest('.grid2'),row=$('verBump').parentElement,lock=$('lockId')&&$('lockId').closest('label');
var t=drawer('verTools','Version and ID tools',lock?lock:row.nextSibling);
var list=[].slice.call(vg.querySelectorAll('button')).concat([].slice.call(row.querySelectorAll('button'))).filter(function(b){return b.id!=='verFix'&&b.id!=='detUndo'});
list.forEach(function(b){t.appendChild(b)});if(lock)t.appendChild(lock);
var ks=[$('apkCheck'),$('sumIn'),$('sumLast'),$('sumAllBtn'),$('sumAllMsg')].filter(Boolean).map(function(e){return e.closest('label')||e}),hint=$('keyHint');
if(ks.length&&hint){var k=drawer('keyTools','APK checks and checksums',hint);ks.forEach(function(e){k.appendChild(e)})}
var keySec=$('keyBox')&&$('keyBox').closest('section'),look=sec.querySelector('.grpLook'),opts=sec.querySelector('.grpOpts'),nav=document.createElement('nav');nav.id='uiJump';nav.setAttribute('aria-label','Jump to a part of App details');
[['Name',name.closest('label')],['Icon',look],['Options',opts],['Signing key',keySec]].forEach(function(x){if(!x[1])return;var b=document.createElement('button');b.type='button';b.textContent=x[0];
b.onclick=function(){if(x[1].tagName==='DETAILS')x[1].open=true;var h=document.querySelector('header').offsetHeight+nav.offsetHeight+8;scrollTo({top:x[1].getBoundingClientRect().top+scrollY-h,behavior:'instant'})};nav.appendChild(b)});
sec.before(nav);
function sync(){nav.hidden=!sec.offsetParent;nav.style.top=document.querySelector('header').offsetHeight+'px'}
document.addEventListener('click',function(){setTimeout(sync,0)});addEventListener('hashchange',sync);setInterval(sync,500);sync()})();
;
/* === source lines 14579-14579 === */
(function(){var t=document.getElementById('devTools');if(!t)return;var d=document.createElement('details');d.id='devDrawer';d.className='ui-drawer';d.innerHTML='<summary>Developer tools</summary><div class="ui-tools"></div>';t.before(d);d.lastChild.appendChild(t)})();
;
/* === source lines 14628-14628 === */
(function(){var x=document.getElementById('presetBox');if(!x)return;var d=document.createElement('details');d.id='presetDrawer';d.className='ui-drawer';var s=document.createElement('summary');s.textContent='Presets and saved sets';d.appendChild(s);x.before(d);d.appendChild(x)})();
;
/* === source lines 14643-14646 id=ui-opttest-restore === */
/* the option test builds many test APKs: keep the version code and do not leave a test APK to download */
(function(){var x=document.getElementById('optTest'),v=document.getElementById('verCode'),r=document.getElementById('result');if(!x||!v||!x.onclick)return;var f=x.onclick;
x.onclick=async function(e){var was=v.value,shown=r&&!r.hidden;try{await f.call(this,e)}finally{if(v.value!==was){v.value=was;v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}))}
setTimeout(function(){var d=document.getElementById('doneDlg');if(d&&d.open)d.close();if(r){r.hidden=true;var show=function(){r.hidden=false;m.disconnect();document.removeEventListener("click",go,true)},go=function(ev){if(ev.target.closest&&ev.target.closest("#buildBtn,#allBtn,#allZipBtn,#pickGo2,#dock"))show()},m=new MutationObserver(show);m.observe(r,{childList:true,subtree:true});document.addEventListener("click",go,true)}},600)}}})();
;
/* === source lines 14785-14805 id=interface-fixes-js === */
addEventListener('load',function(){
 var $=function(i){return document.getElementById(i)};
 function group(title,ids){
  var els=ids.map(function(x){return typeof x=='string'?$(x):x}).filter(Boolean);
  if(!els.length)return null;
  var d=document.createElement('details'),m=document.createElement('summary'),g=document.createElement('div');d.className='bsec';g.className='bgrp';m.textContent=title;d.append(m,g);
  return {box:g,wrap:d,els:els};
 }
 var test=$('selfTestBtn'),first=test&&test.parentElement;if(!first)return;
 var targets=document.querySelector('section.build > .targets');
 var list=[group('Test your app',[first,'optTest','optTestOut']),
  group('Get ready for Google Play',['asOpen','playTodoBtn','swBox','fpBtn','fpOut','playTodoBtnOut']),
  group('Other platforms and stores',[targets,'winHelp','msBox'])].filter(Boolean);
 var mark=document.createComment('groups');first.parentNode.insertBefore(mark,first);
 list.forEach(function(o){o.els.forEach(function(e){o.box.appendChild(e)});mark.parentNode.insertBefore(o.wrap,mark)});
 [first,$('optTest'),$('asOpen'),$('playTodoBtn')].forEach(function(e){if(e)e.classList.add('half')});
});
;
(function(){var f=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(){for(var d=this.closest('details.bsec');d;d=null)d.open=true;return f.apply(this,arguments)}})();
;
