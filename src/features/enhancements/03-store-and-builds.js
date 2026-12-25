/* === source lines 12885-12896 id=s3-home-preview === */
(function(){
var src=document.getElementById('iconCv'),h=document.getElementById('nameLen'),n=document.getElementById('appName'),v=document.getElementById('verName'),m=document.getElementById('verMsg');
if(src&&h&&n){
 var f=document.createElement('figure');f.id='homePv';f.style.cssText='margin:8px 0;width:88px;text-align:center';
 var c=document.createElement('canvas');c.width=c.height=112;c.style.cssText='width:56px;height:56px;border-radius:22%;display:block;margin:0 auto';c.setAttribute('aria-hidden','true');
 var t=document.createElement('figcaption');t.style.cssText='font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px';
 f.appendChild(c);f.appendChild(t);f.title='About how the app looks on a home screen';h.after(f);
 var draw=function(){t.textContent=n.value.trim()||'No name';var x=c.getContext('2d');x.clearRect(0,0,112,112);if(src.width)x.drawImage(src,0,0,112,112)};
 n.addEventListener('input',draw);setInterval(draw,700);draw();
}
if(v)v.addEventListener('change',function(){if(v.value.trim())return;v.value='1.0';v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}));if(m)m.textContent='The version name was empty, so it is back to 1.0.'});
})();
;
/* === source lines 12897-12909 id=s4-pass-help === */
(function(){
var d=document.getElementById('pwDlg'),a=document.getElementById('pw1'),b=document.getElementById('pw2'),er=document.getElementById('pwErr'),sh=document.getElementById('pwShow');if(!d||!a||!b||!er)return;
var box=document.createElement('div');box.id='pwHelp';box.style.cssText='margin:6px 0';
var m=document.createElement('small');m.id='pwStrength';m.setAttribute('role','status');m.style.cssText='display:block;margin-bottom:6px';
var g=document.createElement('button');g.type='button';g.id='pwSuggest';g.className='small';g.textContent='Suggest a strong passphrase';g.style.minHeight='44px';
box.appendChild(m);if(!document.getElementById('pwMake'))box.appendChild(g);er.before(box);
function rate(){var v=a.value,k=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(function(r){return r.test(v)}).length;
 m.textContent=!v?'':v.length<8?'Too short: use at least 8 characters.':(v.length<12||k<2||new Set(v).size<6)?'Fair. A longer passphrase is safer.':'Looks good. Write it down: it cannot be recovered.'}
a.addEventListener('input',rate);
g.onclick=function(){var A='abcdefghjkmnpqrstuvwxyz23456789_',r=crypto.getRandomValues(new Uint8Array(16)),v='';r.forEach(function(x,n){v+=(n&&n%4===0?'-':'')+A[x%A.length]});
 a.value=b.value=v;if(sh&&!sh.checked)sh.click();a.type=b.type='text';rate();m.textContent='Save this passphrase somewhere safe before you press OK.'};
new MutationObserver(function(){box.hidden=b.hidden;m.textContent=''}).observe(d,{attributes:true,attributeFilter:['open']});
})();
;
/* === source lines 12910-12915 id=s5-access-note === */
(function(){
var z=document.getElementById('lockZoom'),f=document.getElementById('fixText'),g=document.querySelector('.ocat[aria-label="Page behaviour"]');if(!z||!f||!g)return;
var p=document.createElement('p');p.id='a11yNote';p.setAttribute('role','status');p.style.cssText='margin:8px 0;font-weight:600';g.appendChild(p);
var last;function draw(){var t=z.checked&&f.checked?'People with weak eyesight cannot zoom or enlarge the text. Consider turning one of these off.':z.checked?'People cannot pinch to zoom. Make sure your text is large enough to read.':'';if(t===last)return;last=t;p.textContent=t;p.hidden=!t}
document.addEventListener('change',draw);setInterval(draw,800);draw();
})();
;
/* === source lines 12916-12934 id=s2-js === */
(function(){
var $=function(i){return document.getElementById(i)};
function btn(id,text,ref){var b=document.createElement('button');b.type='button';b.id=id;b.className='small';b.textContent=text;b.style.cssText='min-height:44px;margin:6px 0;width:100%';ref.after(b);return b}
var u=$('siteUrl');
if(u){var p=btn('sitePaste','Paste link',u);p.onclick=function(){
 function no(){$('siteMsg').textContent='Could not read the clipboard. Press and hold the box, then tap Paste.';u.focus()}
 if(!navigator.clipboard||!navigator.clipboard.readText)return no();
 navigator.clipboard.readText().then(function(t){t=(t||'').trim();if(!t){$('siteMsg').textContent='The clipboard is empty. Copy a link first.';return}
 var f=/https?:\/\/[^\s<>"']+/i.exec(t);if(f)t=f[0].replace(/[).,;!?\]]+$/,'');
 else if(/\s/.test(t)||t.indexOf('.')<1){$('siteMsg').textContent='The clipboard has no website link. Copy a link that starts with https://';return}
 if(t.length>2000){$('siteMsg').textContent='That link is too long (over 2000 characters). Use the short version of the link.';return}
 u.value=t;u.dispatchEvent(new Event('input'));
 $('siteMsg').textContent=$('siteOpen').hidden?'Pasted, but this does not look like a working https link yet. Check it, then tap Use this website.':'Link pasted. Now tap Use this website.'},no)}}
var s=$('entry');
if(s){var e=btn('entryEdit','Edit start page',s.closest('label')||s);
 function sync(){e.disabled=!s.value}
 e.onclick=function(){var r=[].find.call(document.querySelectorAll('#fileList .file'),function(f){return f.dataset.path===s.value});var n=r&&r.querySelector('.p[role=button]');if(n)n.click()};
 new MutationObserver(sync).observe(s,{childList:true});s.addEventListener('change',sync);sync()}
})();
;
/* === source lines 12935-12939 id=s3-js === */
(function(){
var $=function(i){return document.getElementById(i)},v=$('verName');
var b=document.createElement('button');b.type='button';b.id='verNext';b.className='small';b.textContent='Next version name';b.style.minHeight='44px';$('verBump').after(b);
b.onclick=function(){var t=v.value.trim()||'1.0',m=/^(.*?)(\d+)(\D*)$/.exec(t);var x=m?m[1]+String(+m[2]+1).padStart(m[2].length,'0')+m[3]:t+'.1';if(x.length>30)return;v.value=x;v.dispatchEvent(new Event('input',{bubbles:true}));v.dispatchEvent(new Event('change',{bubbles:true}))};
})();
;
/* === source lines 12940-12956 === */
/* v0.0.24: copy only the problems from the last check, worded as a request for help */
(() => {
  const at = document.getElementById('fixBtn'), lg = document.getElementById('log'); if (!at || !lg) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'helpBtn'; b.style.minHeight = '44px'; b.textContent = 'Copy problems';
  b.onclick = async () => {
    const bad = [...lg.children].filter(n => /(^|\s)(e|w|err|warn)(\s|$)/.test(n.className)).map(n => '- ' + n.textContent.trim());
    if (!bad.length) { b.textContent = 'No problems listed. Press Check files'; }
    else {
      const text = 'Please help me fix these problems in my HTML app:\n' + [...new Set(bad)].join('\n');
      try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch (e) { window.h2aHelpText = text; b.textContent = 'Copy was blocked. Use Copy log'; }
    }
    setTimeout(() => { b.textContent = 'Copy problems'; }, 2500);
  };
  at.after(b);
})();
;
/* === source lines 12957-12966 === */
/* v0.0.25: one line under Build APK saying what is about to be built */
(() => {
  const at = document.getElementById('buildBtn'); if (!at) return;
  const row = at.closest('.row') || at.parentNode, d = document.createElement('div'); d.id = 'buildSum'; d.className = 'hint'; d.style.overflowWrap = 'anywhere';
  const v = id => (document.getElementById(id) || {}).value || '';
  const paint = () => { const t = 'Will build: ' + v('appName') + ' · ' + v('pkg') + ' · version ' + v('verName') + ' (code ' + v('verCode') + ')' + (v('pkg').startsWith('com.example.') ? '. Change the com.example ID before Google Play.' : ''); if (d.textContent !== t) d.textContent = t; };
  row.after(d); paint(); setInterval(paint, 1000);
})();
;
/* === source lines 12967-12981 === */
/* v0.0.26: listing length checker for Google Play limits */
(() => {
  const at = document.getElementById('storeBtn'); if (!at) return;
  const box = document.createElement('details'); box.id = 'lenBox'; box.style.margin = '8px 0';
  box.innerHTML = '<summary style="min-height:44px">Check store listing lengths (Google Play)</summary>';
  [['lenName', 'App name', 30], ['lenShort', 'Short description', 80], ['lenFull', 'Full description', 4000]].forEach(([id, n, max]) => {
    const l = document.createElement('label'), t = document.createElement('textarea'), c = document.createElement('span');
    l.style.cssText = 'display:block;margin:6px 0'; t.id = id; t.rows = max > 80 ? 5 : 2; t.style.width = '100%'; c.className = 'hint';
    const paint = () => { const k = [...t.value].length; c.textContent = k + ' of ' + max + (k > max ? ' · ' + (k - max) + ' too many' : ''); c.style.fontWeight = k > max ? '700' : ''; };
    t.addEventListener('input', paint); paint(); l.append(n, t, c); box.append(l);
  });
  (at.closest('.row') || at).after(box);
})();
;
/* === source lines 12982-13001 id=v662 === */
(function(){
var sel=document.getElementById('entry'),list=document.getElementById('fileList'),u=document.getElementById('siteUrl'),go=document.getElementById('siteBtn'),msg=document.getElementById('siteMsg');
if(!sel||!list)return;
function mark(){[].forEach.call(list.querySelectorAll('.file[data-path]'),function(r){
 var p=r.dataset.path,on=p===sel.value,st=r.querySelector('.st'),b=r.querySelector('.setStart');
 if(on&&!st){st=document.createElement('span');st.className='st';st.textContent='★ start page';r.insertBefore(st,r.children[1]||null)}
 if(!on&&st)st.remove();
 var want=!on&&/\.html?$/i.test(p);
 if(want&&!b){b=document.createElement('button');b.type='button';b.className='small setStart';b.textContent='☆ Set as start';b.setAttribute('aria-label','Set '+p+' as start page');b.style.minHeight='44px';b.onclick=function(){sel.value=p;sel.dispatchEvent(new Event('change',{bubbles:true}))};r.appendChild(b)}
 if(!want&&b)b.remove()})}
sel.addEventListener('change',mark);new MutationObserver(mark).observe(list,{childList:true});mark();
if(!u||!go)return;
var K='h2a-links',box=document.createElement('div');box.id='recentLinks';box.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:6px 0';msg.after(box);
function get(){try{var a=JSON.parse(localStorage.getItem(K));return Array.isArray(a)?a:[]}catch(e){return[]}}
function save(a){try{localStorage.setItem(K,JSON.stringify(a))}catch(e){}draw()}
function chip(t,f){var b=document.createElement('button');b.type='button';b.className='small';b.textContent=t;b.style.cssText='min-height:44px;max-width:100%;overflow:hidden;text-overflow:ellipsis';b.onclick=f;box.appendChild(b)}
function draw(){box.textContent='';var a=get();a.forEach(function(v){chip(v.replace(/^https:\/\//,''),function(){u.value=v;u.dispatchEvent(new Event('input'))})});if(a.length)chip('Clear recent links',function(){save([])})}
go.addEventListener('click',function(){if(!/^Added/.test(msg.textContent))return;var v=u.value.trim();if(!/^https:/i.test(v))v='https://'+v;save([v].concat(get().filter(function(x){return x!==v})).slice(0,3))});
draw();
})();
;
/* === source lines 13002-13008 id=v663 === */
(function(){
var $=function(i){return document.getElementById(i)},n=$('appName'),v=$('verName'),bump=$('verBump');if(!n||!v||!bump)return;
var l=document.createElement('label');l.style.cssText='display:flex;gap:8px;align-items:center;min-height:44px';l.innerHTML='<input type="checkbox" id="lockId"> Lock app name and package ID';bump.parentNode.after(l);
var c=$('lockId'),k=$('pkg');
c.onchange=function(){n.readOnly=k.readOnly=c.checked;if(c.checked){userNamed=true;delete k.dataset.auto}['pkgFromName','pkgPrefixBtn'].forEach(function(i){if($(i))$(i).disabled=c.checked})};
['projNew','projSel'].forEach(function(i){if($(i))$(i).addEventListener(i==='projSel'?'change':'click',function(){c.checked=false;c.onchange()},true)});
})();
;
/* === source lines 13009-13020 id=r29-js === */
/* v0.0.29: paste app details, the reverse of Copy app details */
(function(){var c=document.getElementById('copyDetails');if(!c)return;
var w=document.createElement('div');w.innerHTML='<button type="button" class="btn" id="pasteDetails" style="min-height:44px;margin:8px 0">Paste app details</button><div id="pdBox" hidden><textarea id="pdText" rows="4" aria-label="App details to paste" placeholder="App name: ...&#10;Package ID: ...&#10;Version name: ...&#10;Version code: ..." style="width:100%;box-sizing:border-box"></textarea><button type="button" class="small" id="pdApply" style="min-height:44px">Fill the boxes</button></div><div class="hint" id="pdMsg" role="status"></div>';
c.after(w);var $=function(i){return document.getElementById(i)};
$('pasteDetails').onclick=function(){$('pdBox').hidden=!$('pdBox').hidden;if(!$('pdBox').hidden)$('pdText').focus()};
$('pdApply').onclick=function(){var t=$('pdText').value,done=[],bad=[];
[['appName','App name',function(v){return v.length<=50}],['pkg','Package ID',function(v){return v.length<=150&&/^[a-z]\w*(\.[a-z]\w*)+$/i.test(v)}],['verName','Version name',function(v){return v.length<=30}],['verCode','Version code',function(v){return /^\d+$/.test(v)&&+v>=1&&+v<=2100000000}]].forEach(function(f){
var al={appName:'app name|name|title',pkg:'package id|package name|package|app id|application id|bundle id',verName:'version name|version',verCode:'version code|build number|build'}[f[0]];
var m=t.match(new RegExp('^[ \\t]*(?:'+al+')[ \\t]*[:=][ \\t]*(.*)$','mi'));if(!m)return;var v=m[1].trim();if(!v||!f[2](v)){bad.push(f[1]);return}
var e=$(f[0]);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));done.push(f[1])});
$('pdMsg').textContent=(done.length?'Filled: '+done.join(', ')+'.':'Nothing filled.')+(bad.length?' Not valid, left as before: '+bad.join(', ')+'.':(done.length?'':' Each line should look like "App name: My Notes".'))};
})();
;
/* === source lines 13021-13038 === */
/* v0.0.33: Recent builds - download a finished file again without rebuilding (kept until the page is closed) */
(function(){var h=document.getElementById('tgHint');if(!h)return;
var box=document.createElement('div');box.id='recentBuilds';box.hidden=true;box.style.cssText='margin:10px 0';
box.innerHTML='<strong>Recent builds</strong> <small>(until you close this page)</small><div></div>';h.after(box);
var list=box.lastChild,items=[],orig=HTMLAnchorElement.prototype.click,again=false;
function keep(a){var name=a.getAttribute('download'),href=a.href;
if(again||!name||/-(full-backup|files)\.zip$/i.test(name)||href.indexOf('blob:')!==0||!/\.(apk|exe|zip|dmg|gz|aab|msix)$/i.test(name))return;
fetch(href).then(function(r){return r.blob()}).then(function(b){
items=items.filter(function(x){if(x.name!==name)return true;x.el.remove();return false});
var el=document.createElement('button');el.type='button';el.className='small';el.style.cssText='display:block;width:100%;min-height:44px;margin-top:6px;overflow-wrap:anywhere';
el.textContent=name+' \u00b7 '+(b.size<1048576?Math.ceil(b.size/1024)+' KB':(b.size/1048576).toFixed(1)+' MB');
el.onclick=function(){var l=document.createElement('a'),u=URL.createObjectURL(b);l.href=u;l.download=name;again=true;try{document.body.appendChild(l);l.click();l.remove()}finally{again=false}setTimeout(function(){URL.revokeObjectURL(u)},60000)};
list.prepend(el);items.unshift({name:name,el:el});while(items.length>6)items.pop().el.remove();box.hidden=false}).catch(function(){})}
HTMLAnchorElement.prototype.click=function(){keep(this);return orig.apply(this,arguments)};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[download]');if(a&&e.isTrusted)keep(a)},true);
})();
;
/* === source lines 13039-13046 === */
/* v0.0.34: a one-tap fix under the "Package ID is still com.example" refusal */
(function(){var log=document.getElementById('log');if(!log)return;
new MutationObserver(function(){if(document.getElementById('fixIdBtn')||log.textContent.indexOf('Package ID is still com.example')<0)return;
var b=document.createElement('button');b.type='button';b.id='fixIdBtn';b.textContent='Set my package ID now';b.style.cssText='display:block;min-height:44px;margin-top:8px';
b.onclick=function(){var f=document.getElementById('pkgPrefix')||document.getElementById('pkg');var t=f.closest('[data-tab]');if(t&&window.h2aShowTab)window.h2aShowTab(t.getAttribute('data-tab'),false);var d=f.closest('details');while(d){d.open=true;d=d.parentElement&&d.parentElement.closest('details')}setTimeout(function(){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})},80)};
log.appendChild(b)}).observe(log,{childList:true,subtree:true,characterData:true})})();
;
/* === source lines 13047-13052 === */
/* v0.0.35: show when this browser last saved a backup */
(function(){var f=document.getElementById('projFull');if(!f)return;var K='h2aLastBackup',n=document.createElement('small');n.id='lastBackup';n.style.cssText='display:block;width:100%;margin-top:4px';f.parentNode.appendChild(n);
function show(){var v=null;try{v=JSON.parse(localStorage.getItem(K))}catch(e){}n.textContent=v?'Last backup: '+new Date(v.t).toLocaleString()+' ('+v.name+')':'No backup saved from this browser yet.'}
var orig=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){var d=this.getAttribute('download')||'';if(/(^apk-projects.*\.json|-full-backup\.zip)$/i.test(d)){try{localStorage.setItem(K,JSON.stringify({t:Date.now(),name:d}))}catch(e){}show()}return orig.apply(this,arguments)};show()})();
;
/* === source lines 13053-13061 === */
/* v0.0.38: take the link out of pasted text; a new index.html becomes the start page */
(function(){var u=document.getElementById('siteUrl'),b=document.getElementById('siteBtn');
if(u&&b)b.addEventListener('click',function(){var m=u.value.trim().match(/\shttps:\/\/[^\s"'<>]+|^https:\/\/[^\s"'<>]+(?=\s)/i);if(m&&/\s/.test(u.value.trim()))u.value=m[0].trim().replace(/[.,;:!)]+$/,'')},true);
if(u)u.type='text';
var go=document.getElementById('nfGo'),n=document.getElementById('nfName'),en=document.getElementById('entry');
if(go&&n&&en)go.addEventListener('click',function(){var v=n.value.trim();if(!/^index\.html?$/i.test(v))return;var had=[].some.call(en.options,function(o){return o.value.toLowerCase()===v.toLowerCase()});if(had)return;
setTimeout(function(){var o=[].find.call(en.options,function(o){return o.value===v});if(o&&en.value!==v){en.value=v;en.dispatchEvent(new Event('change',{bubbles:true}));var l=document.getElementById('log');if(l){var d=document.createElement('div');d.textContent=v+' is now the start page.';l.appendChild(d)}}},300)},true)})();
;
/* === source lines 13062-13084 === */
/* v0.0.40: the colour code boxes also take colour names, rgb() and hsl(), and say why a code is refused */
(() => {
  ['statusColorHex', 'navColorHex', 'bgColorHex', 'iconColorHex'].forEach(id => {
    const box = document.getElementById(id), pick = document.getElementById(id.slice(0, -3)); if (!box || !pick) return;
    box.maxLength = 30; box.placeholder = '#1E3A8A or red';
    const note = document.createElement('small'); note.id = id + 'Note'; note.setAttribute('role', 'status'); note.hidden = true; note.style.cssText = 'flex:1 1 100%;color:var(--warn)'; box.after(note);
    const toHex = v => {
      if (/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) return v;
      if (!/^([a-z]+|(rgb|hsl)a?\([^)]*\))$/i.test(v) || /^(transparent|currentcolor|inherit|initial|unset|revert)$/i.test(v)) return null;
      const t = document.createElement('i'); t.style.color = v; if (!t.style.color) return null;
      document.body.appendChild(t); const m = getComputedStyle(t).color.match(/^rgb\((\d+), (\d+), (\d+)\)$/); t.remove();
      return m ? '#' + m.slice(1).map(n => (+n).toString(16).padStart(2, '0')).join('') : null;
    };
    document.addEventListener('change', e => {
      if (e.target !== box) return; const v = box.value.trim(), h = v && toHex(v);
      note.hidden = !v || !!h;
      if (h) box.value = h; else if (v) { note.textContent = '"' + v + '" is not a colour, so the colour was not changed. Try #1E3A8A, red or rgb(30,58,138).'; box.value = pick.value.toUpperCase(); }
    }, true);
    pick.addEventListener('input', () => { note.hidden = true; });
  });
})();
;
/* === source lines 13085-13094 === */
/* v0.0.41: copy the list found by "Show web addresses in my code" */
(() => {
  const scan = document.getElementById('netScan'); if (!scan) return;
  const c = document.createElement('button'); c.type = 'button'; c.className = 'small'; c.id = 'netCopy'; c.textContent = 'Copy address list'; c.style.minHeight = '44px'; c.hidden = true; scan.after(c);
  const list = () => [...scan.parentElement.querySelectorAll('*')].map(e => e.childElementCount ? '' : e.textContent).find(t => /address(es)? found/.test(t)) || '';
  new MutationObserver(() => { c.hidden = !list(); }).observe(scan.parentElement, { childList: true, subtree: true, characterData: true });
  c.onclick = async () => { try { await navigator.clipboard.writeText(list()); c.textContent = 'Copied'; } catch { c.textContent = 'Could not copy'; } setTimeout(() => { c.textContent = 'Copy address list'; }, 2000); };
})();
;
/* === source lines 13095-13106 === */
/* v0.0.44: Reduce animations also stops smooth scrolling, so say it when both are on */
(() => {
  const a = document.getElementById('smoothScroll'), c = document.getElementById('calmMotion'); if (!a || !c) return;
  const n = document.createElement('small'); n.id = 'motionClash'; n.setAttribute('role', 'status'); n.style.cssText = 'display:block;color:var(--warn);margin:4px 0';
  const t = document.createElement('span'), b = document.createElement('button'); t.textContent = 'Reduce animations is on, so smooth scrolling will not happen. ';
  b.type = 'button'; b.className = 'small'; b.textContent = 'Keep smooth scrolling'; b.style.minHeight = '44px';
  b.onclick = () => { c.click(); }; n.append(t, b); (c.closest('.opt') || c.parentElement).after(n);
  const sync = () => { const h = !(a.checked && c.checked); if (n.hidden !== h) n.hidden = h; };
  document.addEventListener('change', sync); document.addEventListener('click', () => setTimeout(sync, 0)); setInterval(sync, 800); sync();
})();
;
/* === source lines 13107-13120 === */
/* v0.0.46: the bundletool commands for checking and trying an .aab on a computer */
(() => {
  const at = document.getElementById('aabBtn'); if (!at) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'small'; b.id = 'aabCmd'; b.textContent = 'Copy .aab test commands'; b.style.minHeight = '44px'; at.after(b);
  b.onclick = async () => {
    const text = ['# Needs Java and bundletool.jar (github.com/google/bundletool/releases).', '# Replace app.aab with the name of your downloaded file.',
      'java -jar bundletool.jar validate --bundle=app.aab', 'java -jar bundletool.jar build-apks --bundle=app.aab --output=test.apks --mode=universal',
      '# To install: USB debugging on. If it says the APKs are unsigned, add --ks options to build-apks.', 'java -jar bundletool.jar install-apks --apks=test.apks'].join('\n');
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Could not copy'; }
    setTimeout(() => { b.textContent = 'Copy .aab test commands'; }, 2000);
  };
})();
;
/* === source lines 13121-13147 === */
/* v0.0.47 store check step 1: make all store files, one after another */
(function(){
  var all=document.getElementById('allStoreBtn'), ids=['playBtn','aabBtn','msixBtn','storeBtn'], busy=false;
  if(!all) return;
  function g(i){return document.getElementById(i)}
  function sync(){ all.disabled=busy||g('playBtn').disabled }
  new MutationObserver(sync).observe(g('playBtn'),{attributes:true,attributeFilter:['disabled']}); sync();
  all.onclick=async function(){
    busy=true; sync(); var label=all.textContent;
    var names={playBtn:'Google Play project',aabBtn:'.aab',msixBtn:'Microsoft .msix',storeBtn:'Store assets'}, made=[], skipped=[], got=0;
    function count(e){ var a=e.target.closest&&e.target.closest('a[download]'); if(a) got++ }
    var proto=HTMLAnchorElement.prototype, click=proto.click;
    proto.click=function(){ if(this.hasAttribute('download')&&!this.isConnected) got++; return click.apply(this,arguments) };
    document.addEventListener('click',count,true);
    var cap=window.__h2aCap=[];
    var out=g('allStoreSum'); if(!out){ out=document.createElement('p'); out.id='allStoreSum'; out.setAttribute('role','status'); out.className='hint'; out.style.cssText='flex-basis:100%;white-space:pre-line;margin:6px 0'; all.parentNode.appendChild(out) } out.textContent='';
    try{ for(var k=0;k<ids.length;k++){ var b=g(ids[k]); if(b.disabled||!b.onclick) continue;
      all.textContent='Making '+(k+1)+' of '+ids.length+'…'; var before=got+cap.length; await b.onclick.call(b,new MouseEvent('click'));
      await new Promise(function(r){setTimeout(r,1500)}); (got+cap.length>before?made:skipped).push(names[ids[k]]) }
      if(cap.length) await window.h2aSaveAll(cap);
      var ex=/^com\.example(\.|$)/.test(g('pkg').value.trim());
      out.textContent=(cap.length?'Saved as one ZIP. Extract it first.\n':'')+'Made: '+(made.join(', ')||'nothing')+(skipped.length?'\nNot made: '+skipped.join(', ')+(ex?'. Set your own Package ID in App details, then press this again.':'. Press that button alone to see why.'):'') }
    finally{ window.__h2aCap=null; proto.click=click; document.removeEventListener('click',count,true); busy=false; all.textContent=label; sync() }
  };
})();
;
/* === source lines 13148-13166 === */
/* v0.0.48 step 2: version name +1 buttons */
(function(){
  var v=document.getElementById('verName');
  if(!v) return;
  var row=document.createElement('div'); row.id='bumpRow'; row.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:6px';
  [['Bug fix +1',2],['New feature +1',1],['Big change +1',0]].forEach(function(x){
    var b=document.createElement('button'); b.type='button'; b.className='small out'; b.textContent=x[0]; b.style.minHeight='44px';
    b.onclick=function(){
      var t=v.value.trim()||'1.0.0'; if(!/^\d+(\.\d+){0,2}$/.test(t)) t='1.0.0';
      var p=t.split('.').map(Number); while(p.length<3)p.push(0);
      p[x[1]]++; for(var k=x[1]+1;k<3;k++)p[k]=0;
      v.value=p.join('.'); v.dispatchEvent(new Event('input',{bubbles:true})); v.dispatchEvent(new Event('change',{bubbles:true}));
    };
    row.appendChild(b);
  });
  v.insertAdjacentElement('afterend',row);
})();
;
/* === source lines 13167-13187 === */
/* v0.0.49 step 3: preview the loading screen */
(function(){
  var look=document.getElementById('splashLook'); if(!look) return;
  var btn=document.createElement('button'); btn.type='button'; btn.id='splashPreview'; btn.className='small out'; btn.textContent='Preview loading screen'; btn.style.cssText='min-height:44px;margin:8px 0';
  look.closest('.opt').insertAdjacentElement('afterend',btn);
  btn.onclick=function(){
    var bg=(document.getElementById('bgColor')||{}).value||'#ffffff', n=parseInt(bg.slice(1),16);
    var fg=((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>140?'#111111':'#ffffff';
    var o=document.createElement('div'); o.id='splashShow'; o.setAttribute('role','button'); o.setAttribute('aria-label','Close loading screen preview'); o.tabIndex=0;
    o.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;gap:20px;align-items:center;justify-content:center;font:600 24px sans-serif;text-align:center;padding:24px;background:'+bg+';color:'+fg;
    var t=document.createElement('div'); t.textContent=document.getElementById('appName').value.trim()||'My Web App'; o.appendChild(t);
    if(look.value==='bar'){var k=document.createElement('div'),f=document.createElement('div');k.style.cssText='width:160px;height:6px;border-radius:3px;overflow:hidden;border:1px solid currentColor';f.style.cssText='width:40%;height:100%;background:currentColor';k.appendChild(f);o.appendChild(k)}if(look.value==='spin'){ var r=document.createElement('div'); r.style.cssText='width:40px;height:40px;border-radius:50%;border:4px solid '+fg+';border-top-color:transparent'; o.appendChild(r);
      if(r.animate) r.animate([{transform:'rotate(0deg)'},{transform:'rotate(360deg)'}],{duration:900,iterations:Infinity}); }
    var close=function(){ clearTimeout(timer); o.remove(); btn.focus(); };
    var timer=setTimeout(close,Math.max(2,+document.getElementById('splashMin').value||0)*1000);
    o.onclick=close; o.onkeydown=function(e){ if(e.key==='Escape'||e.key==='Enter') close(); };
    document.body.appendChild(o); o.focus();
  };
})();
;
/* === source lines 13192-13208 id=v053 === */
(function(){var $=function(i){return document.getElementById(i)},pb=$('playBtn'),ab=$('aabBtn'),pkg=$('pkg'),log=$('log');if(!pb||!ab||!pkg||!log)return;
var box=document.createElement('div');box.id='playStat';box.setAttribute('role','status');var txt=document.createElement('span'),fix=document.createElement('button');fix.type='button';fix.className='out';fix.textContent='Enter my package ID';box.append(txt,fix);($('msixBtn')||pb).after(box);
var result='';
function state(){var v=pkg.value.trim();if(pb.disabled&&!result)return['',false];
if(/^com\.example(\.|$)/.test(v))return['Google Play project and .aab need your own package ID. It is still '+v+'.',true];
if(!/^[a-zA-Z]\w*(\.[a-zA-Z]\w*)+$/.test(v))return['This package ID is not valid: use a form like com.yourname.app.',true];
return['Ready for Google Play with package ID '+v+'. It cannot change after your first upload.',false]}
function show(){var s=state(),t=result||s[0];if(txt.textContent!==t)txt.textContent=t;fix.hidden=!s[1]||(waiting&&!/^(playBtn|aabBtn)$/.test(waiting.id));box.hidden=!t}
fix.onclick=function(){var f=$('stPkgIn');if(!f||!f.offsetParent)f=$('pkgPrefix')||pkg;var t=f.closest('[data-tab]');if(t&&window.h2aShowTab)window.h2aShowTab(t.getAttribute('data-tab'),false);for(var d=f.closest('details');d;d=d.parentElement&&d.parentElement.closest('details'))d.open=true;setTimeout(function(){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})},80)};
var waiting=null;
[pb,ab,$('msixBtn'),$('storeBtn')].forEach(function(b){b.addEventListener('click',function(){last=pkg.value;waiting=b;result='Working on it\u2026';show()},true)});
new MutationObserver(function(m){if(!waiting)return;m.forEach(function(r){r.addedNodes.forEach(function(n){if(n.nodeType!==1||!/(^| )(e|ok)( |$)/.test(n.className))return;if(/^(Play check|Self-check)/.test(n.textContent))return;var c=n.cloneNode(true);c.querySelectorAll('button').forEach(function(x){x.remove()});var bad=/(^| )e( |$)/.test(n.className);result=bad?'Not made. '+c.textContent.trim():waiting.id==='msixBtn'?'Done. Your .msix is saved to Downloads.':waiting.id==='storeBtn'?'Done. The Store assets .zip is saved to Downloads.':'Done. '+c.textContent.trim();show()})})}).observe(log,{childList:true,subtree:true});
function edited(){last=pkg.value;result='';waiting=null;show()}
['input','change'].forEach(function(n){pkg.addEventListener(n,edited);if($('stPkgIn'))document.addEventListener(n,function(e){if(e.target.id==='stPkgIn')show()})});
if($('stPkgUse'))$('stPkgUse').addEventListener('click',function(){setTimeout(edited,100)});
new MutationObserver(show).observe(pb,{attributes:true,attributeFilter:['disabled']});
var last=pkg.value;document.addEventListener('click',function(){setTimeout(function(){if(pkg.value!==last){last=pkg.value;edited()}else show()},300)});show()})();
;
/* === source lines 13210-13232 id=v054 === */
window.h2aAabInfo=async function(bytes,o){var at=document.getElementById('playStat');if(!at)return;var box=document.getElementById('aabInfo');if(!box){box=document.createElement('div');box.id='aabInfo';at.after(box)}
var lines=['File: '+o.file,'Package ID: '+o.pkg,'Version: '+o.ver+' (code '+o.code+')','Size: '+(bytes.length/1048576).toFixed(2)+' MB ('+bytes.length+' bytes)'];
try{var h=await crypto.subtle.digest('SHA-256',bytes);lines.push('SHA-256: '+Array.from(new Uint8Array(h),function(x){return x.toString(16).padStart(2,'0')}).join(''))}catch(e){}
try{var z=await ApkCore.readZip(bytes),d=z.find(function(e){return e.path==='META-INF/CERT.RSA'}).data;
var tlv=function(p){var l=d[p+1],h=2;if(l&128){var n=l&127;l=0;for(var i=0;i<n;i++)l=l*256+d[p+2+i];h=2+n}return{t:d[p],s:p,v:p+h,e:p+h+l}};
var kids=function(x){var a=[],p=x.v;while(p<x.e){var c=tlv(p);a.push(c);p=c.e}return a};
var sd=kids(kids(kids(tlv(0))[1])[0]),c=kids(sd.find(function(x){return x.t===160}))[0];
var f=await crypto.subtle.digest('SHA-256',d.slice(c.s,c.e));
lines.push('Upload key SHA-256: '+Array.from(new Uint8Array(f),function(x){return x.toString(16).padStart(2,'0').toUpperCase()}).join(':'));
lines.push('Keep using this key. After your first upload, Play refuses a bundle signed with another one (such as a new upload.jks for the Play project), unless you ask Google to reset the upload key.')}catch(e){}
var t=lines.join('\n'),b=document.createElement('button');b.type='button';b.className='out';b.textContent='Copy .aab details';
b.onclick=function(){function done(ok){b.textContent=ok?'Copied':'Copy failed: select the text above'}function old(){var a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();done(ok)}
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){done(true)},old);else old()};
var again=document.createElement('button');again.type='button';again.className='out';again.textContent='Download .aab again';
again.onclick=function(){window.h2aSave(bytes,o.file,'application/octet-stream')};
box.textContent=t;box.appendChild(again);box.appendChild(b);box.dataset.stale='';box.hidden=false};
(function(){var $=function(i){return document.getElementById(i)};
function stale(){var box=$('aabInfo');if(!box||box.hidden||box.dataset.stale)return;box.dataset.stale='1';var w=document.createElement('strong');w.style.display='block';w.textContent='You changed something after this .aab was made. Build it again before you upload.';box.prepend(w)}
function drop(){var box=$('aabInfo');if(box){box.hidden=true;box.textContent=''}}
['pkg','appName','verName','orient','fullscreen','internet','vibrate','cleartext','bgColor','inIcon'].forEach(function(i){var e=$(i);if(e){e.addEventListener('input',stale);e.addEventListener('change',stale)}});
$('clearBtn').addEventListener('click',function(){setTimeout(function(){if(!document.querySelector('#fileList .file'))drop()},300)});
$('aabBtn').addEventListener('click',drop,true);
new MutationObserver(stale).observe($('fileList'),{childList:true})})();
;
/* === source lines 13234-13252 id=v055 === */
window.h2aMsixInfo=function(o){var at=document.getElementById('playStat');if(!at)return;var box=document.getElementById('msixInfo');if(!box){box=document.createElement('div');box.id='msixInfo';at.after(box)}
var v=function(i){return document.getElementById(i).value.trim()},need=[];
if(!v('msName'))need.push('Package/Identity/Name (from Partner Center)');
if(!v('msPub'))need.push('Package/Identity/Publisher (from Partner Center)');
if(o.id.pubName==='Publisher')need.push('Publisher display name');
if(/^0\./.test(o.version))need.push('a Version name of 1.0 or higher');
var typed=v('verName'),vp=typed.split('.').map(Number);while(vp.length<3)vp.push(0);
if(typed&&(!/^\d+(\.\d+){0,2}$/.test(typed)||vp.join('.')+'.0'!==o.version))need.push('a Version name like 1.2.0, each number up to 65535 ("'+typed+'" could not be used, so this file says '+o.version+')');
box.textContent=['File: '+o.name,'Identity: '+o.id.name,'Publisher: '+o.id.publisher,'Shown as: '+o.id.pubName,'Version: '+o.version+' \u00B7 '+(o.size/1048576).toFixed(2)+' MB',need.length?'Test package only. Before uploading, add: '+need.join('; ')+'.':'Required details are filled in. Check they match Partner Center exactly.'].join('\n');
if(need.length){var b=document.createElement('button');b.type='button';b.className='out';b.textContent='Enter Microsoft details';b.onclick=function(){var d=document.getElementById('msBox');d.open=true;var f=document.getElementById(!v('msName')?'msName':!v('msPub')?'msPub':'msPubName');setTimeout(function(){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})},80)};box.appendChild(b)}
if(o.bytes){var a=document.createElement('button');a.type='button';a.className='out';a.textContent='Download .msix again';a.onclick=function(){window.h2aSave(o.bytes,o.name,'application/msix')};box.appendChild(a)}
box.dataset.stale='';box.hidden=false};
(function(){var $=function(i){return document.getElementById(i)};
function stale(){var box=$('msixInfo');if(!box||box.hidden||box.dataset.stale)return;box.dataset.stale='1';var w=document.createElement('strong');w.style.display='block';w.textContent='You changed something after this .msix was made. Build it again before you upload.';box.prepend(w)}
function drop(){var box=$('msixInfo');if(box){box.hidden=true;box.textContent=''}}
['pkg','appName','verName','msName','msPub','msPubName','inIcon','bgColor'].forEach(function(i){var e=$(i);if(e){e.addEventListener('input',stale);e.addEventListener('change',stale)}});
$('clearBtn').addEventListener('click',function(){setTimeout(function(){if(!document.querySelector('#fileList .file'))drop()},300)});
$('msixBtn').addEventListener('click',drop,true);
new MutationObserver(stale).observe($('fileList'),{childList:true})})();
;
/* === source lines 13254-13256 id=v062 === */
(function(){var e=document.getElementById('msPub');if(!e)return;
var fix=function(){var m=/^\s*\{?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\}?\s*$/i.exec(e.value);if(m){e.value='CN='+m[1];e.dispatchEvent(new Event('input',{bubbles:true}))}};
e.addEventListener('change',fix);e.addEventListener('blur',fix)})();
;
/* === source lines 13257-13266 id=v056 === */
(function(){var $=function(i){return document.getElementById(i)},who=document.querySelector('.stwho'),at=$('storePv');if(who&&at)at.before(who);
[['stDev','h2a_pubName'],['stMail','h2a_pubMail']].forEach(function(q){var e=$(q[0]);if(e)e.addEventListener('input',function(){try{localStorage.setItem(q[1],e.value)}catch(x){}})});
window.h2aAssetsInfo=function(){var st=$('playStat');if(!st)return;var box=$('assetsInfo');if(!box){box=document.createElement('div');box.id='assetsInfo';st.after(box)}
var v=function(i){return $(i).value.trim()},need=[],to=null,add=function(t,id){need.push(t);if(!to)to=id};
if(!v('stDev'))add('Your name or company is empty, so the privacy policy shows a blank to fill in.','stDev');
if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v('stMail')))add(v('stMail')?'The contact email "'+v('stMail')+'" looks wrong.':'Contact email is empty.','stMail');
var n=$('appName')?v('appName'):'';if([...n].length>30)add('App name is '+[...n].length+' characters; Google Play and the App Store allow 30.','appName');
if(/^com\.example(\.|$)/.test(v('pkg')))add('Package ID is still '+v('pkg')+'.','stPkgIn');
box.textContent=need.length?'Fix before pasting into a store, then make the assets again:\n\u2022 '+need.join('\n\u2022 '):'Name, email, app name length and package ID look ready. Still read each text before you paste it.';
if(to){var b=document.createElement('button');b.type='button';b.className='out';b.textContent='Fix the first one';b.onclick=function(){var f=$(to);if(to==='stPkgIn'&&(!f||!f.offsetParent))f=$('pkg');var t=f.closest('[data-tab]');if(t&&window.h2aShowTab)window.h2aShowTab(t.getAttribute('data-tab'),false);for(var d=f.closest('details');d;d=d.parentElement&&d.parentElement.closest('details'))d.open=true;setTimeout(function(){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})},80)};box.appendChild(b)}box.hidden=false}})();
;
/* === source lines 13268-13277 id=v057 === */
(function(){var d=document.getElementById('spDlg'),obs;
function btn(cls,text,fn){var b=document.createElement('button');b.type='button';b.className='small spExtra '+cls;b.textContent=text;b.onclick=fn;return b}
function add(){if(!d)return;
var head=[].find.call(d.querySelectorAll('h3'),function(h){return /^Fields to paste/.test(h.textContent)});
if(head&&!d.querySelector('.spAll'))head.after(btn('spAll','Copy all fields',function(){var b=this,t=[].map.call(d.querySelectorAll('.spF'),function(f){var n=f.querySelector('b'),a=f.querySelector('textarea');return n&&a?'['+n.textContent+']\n'+a.value:''}).filter(Boolean).join('\n\n');
function done(ok){b.textContent=ok?'Copied all fields':'Copy failed: copy each field'}function old(){var a=document.createElement('textarea');a.value=t;d.appendChild(a);a.select();var ok=false;try{ok=document.execCommand('copy')}catch(e){}a.remove();done(ok)}
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){done(true)},old);else old()}));
var w=[].find.call(d.querySelectorAll('*'),function(e){return !e.children.length&&/(name or email is still empty\. Fill|contact email .* looks wrong)/.test(e.textContent)});
if(w&&!d.querySelector('.spFill'))w.after(btn('spFill','Fill in name and email',function(){d.close?d.close():d.removeAttribute('open');var f=document.getElementById('stDev');if(f.value.trim())f=document.getElementById('stMail');for(var x=f.closest('details');x;x=x.parentElement&&x.parentElement.closest('details'))x.open=true;setTimeout(function(){f.scrollIntoView({block:'center'});f.focus({preventScroll:true})},120)}))}
new MutationObserver(function(){d=document.getElementById('spDlg');if(!d)return;add();if(!obs){obs=new MutationObserver(add);obs.observe(d,{childList:true,subtree:true})}}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']})})();
;
/* === source lines 13279-13282 id=v058 === */
(function(){var l=document.getElementById('shotLbl');if(!l)return;var s=document.createElement('select');s.id='shotMode';s.setAttribute('aria-label','How screenshots are fitted');
[['fit','Screenshots: keep all'],['crop','Screenshots: crop to fill']].forEach(function(o){var e=document.createElement('option');e.value=o[0];e.textContent=o[1];s.appendChild(e)});
try{if(localStorage.getItem('h2a-shot-mode')==='crop')s.value='crop'}catch(e){}s.onchange=function(){try{localStorage.setItem('h2a-shot-mode',s.value)}catch(e){}};
var box=document.createElement('div');box.id='shotInfo';box.setAttribute('role','status');box.hidden=true;l.after(s,box);window.h2aShotInfo=function(t){box.textContent=t;box.hidden=false}})();
;
/* === source lines 13284-13292 id=v064 === */
(function(){var $=function(i){return document.getElementById(i)},p=$('pkg'),err=$('pkgErr'),v=$('verName');if(!p||!err||!v)return;
var fire=function(e){e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};
var JAVA='abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null'.split(' ');
function suggest(x){var a=x.toLowerCase().replace(/-/g,'').replace(/[^a-z0-9_.]+/g,'').split('.').filter(Boolean).map(function(q){if(!/^[a-z]/.test(q))q='a'+q;return JAVA.indexOf(q)>=0?q+'app':q});if(!a.length)return '';if(a.length<2)a.unshift('com');return a.join('.').slice(0,150).replace(/\.+$/,'')}
var b=document.createElement('button');b.type='button';b.id='pkgFix';b.className='small out';b.style.cssText='min-height:44px;margin:6px 0;display:none;overflow-wrap:anywhere';err.after(b);
var next='';function sync(){next=suggest(p.value.trim());var on=err.style.display!=='none'&&next&&next!==p.value.trim();b.style.display=on?'':'none';if(on)b.textContent='Use '+next}
new MutationObserver(sync).observe(err,{attributes:true,childList:true,characterData:true,subtree:true});p.addEventListener('input',sync);
b.onclick=function(){p.value=next;fire(p);sync()};
v.addEventListener('change',function(){var m=/^\s*(?:version\s*|v\.?\s*)(\d+(\.\d+){0,3})\s*$/i.exec(v.value);if(m){v.value=m[1];fire(v)}})})();
;
/* === source lines 13293-13297 id=v065 === */
(function(){var inp=document.getElementById('inIcon'),at=document.getElementById('iconDrop');if(!inp||!at)return;
var b=document.createElement('button');b.type='button';b.id='iconCrop';b.className='small out';b.textContent='Crop icon to square (centre)';b.style.cssText='min-height:44px;margin:6px 0;display:none';at.after(b);var img=null,seq=0;
inp.addEventListener('change',function(){var f=inp.files&&inp.files[0];b.style.display='none';img=null;var t=++seq;if(!f)return;var u=URL.createObjectURL(f),m=new Image();m.onload=function(){URL.revokeObjectURL(u);if(t===seq&&Math.abs(m.naturalWidth-m.naturalHeight)>1){img=m;b.style.display=''}};m.onerror=function(){URL.revokeObjectURL(u)};m.src=u},true);
b.onclick=function(){if(!img)return;var n=Math.min(img.naturalWidth,img.naturalHeight),o=Math.min(n,1024),c=document.createElement('canvas');c.width=c.height=o;c.getContext('2d').drawImage(img,(img.naturalWidth-n)/2,(img.naturalHeight-n)/2,n,n,0,0,o,o);
c.toBlob(function(x){if(!x)return;var d=new DataTransfer();d.items.add(new File([x],'icon-square.png',{type:'image/png'}));inp.files=d.files;inp.dispatchEvent(new Event('change',{bubbles:true}))},'image/png')}})();
;
/* === source lines 13298-13304 id=v066 === */
(function(){var $=function(i){return document.getElementById(i)},at=$('permShow')||$('optCopy');if(!at)return;
var T={internet:'Open a screen that loads online data and check it appears.',vibrate:'Press something that vibrates and feel for it.',camera:'Use the camera, tap Allow, and check the picture. Then try again after tapping Deny.',mic:'Record something, tap Allow, and play it back. Then try Deny.',geo:'Ask for your location with GPS on, then with GPS off.',keepAwake:'Leave the phone untouched and check the screen stays on.',offlineBar:'Turn on airplane mode, then turn it off and watch the notice.',splash:'Close the app fully, open it, and watch the loading screen.',fullscreen:'Swipe from the edge and check the system bars hide again.',noCopy:'Long-press page text (should not copy) and a text box (should copy).',noSelect:'Long-press page text and a text box.',lockZoom:'Pinch and double-tap the page.'};
var b=document.createElement('button');b.type='button';b.id='testList';b.className='small out';b.textContent='Copy phone test list';b.style.cssText='min-height:44px;margin:6px 0';at.after(b);
var box=document.createElement('textarea');box.id='testListBox';box.readOnly=true;box.rows=8;box.setAttribute('aria-label','Phone test list');box.style.cssText='width:100%;display:none';b.after(box);
b.onclick=function(){var L=['Install the APK on a real phone and check:','- The app opens and the Back button works.','- Rotate the phone.'];Object.keys(T).forEach(function(k){var e=$(k);if(e&&e.checked)L.push('- '+T[k])});box.value=L.join('\n');box.style.display='block';
var done=function(ok){b.textContent=ok?'Copied':'Copy the text below';setTimeout(function(){b.textContent='Copy phone test list'},2000)};
if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(box.value).then(function(){done(true)},function(){box.select();done(false)});else{box.select();done(false)}}})();
;
/* === source lines 13305-13311 id=v067 === */
(function(){var $=function(i){return document.getElementById(i)},c=$('checkBtn'),lg=$('log');if(!c||!lg)return;var from=null;
c.addEventListener('click',function(){from=lg.innerText.length},true);
var b=document.createElement('button');b.type='button';b.id='checkCopy';b.className='out';b.textContent='Copy check results';b.style.cssText='min-height:44px;display:none';c.after(b);
c.addEventListener('click',function(){b.style.display=''});
b.onclick=function(){var t=lg.innerText.slice(from||0).trim();var done=function(m){b.textContent=m;setTimeout(function(){b.textContent='Copy check results'},2000)};
if(!t)return done('Run Check first');if(!navigator.clipboard||!navigator.clipboard.writeText)return done('Use Copy log instead');
navigator.clipboard.writeText('Please fix these problems in my app files:\n'+t).then(function(){done('Copied')},function(){done('Use Copy log instead')})}})();
;
/* === source lines 13312-13400 id=v081 === */
(function(){
var $=function(i){return document.getElementById(i)},row=$('playBtn').closest('.row');
var d=document.createElement('details');d.id='promoBox';d.className='stx';d.style.cssText='width:100%;margin:8px 0';
d.innerHTML='<summary style="min-height:44px;cursor:pointer;font-weight:700">Make store screenshots (headline + phone frame)</summary>'+
'<p class="hint">Pick 2 to 8 screenshots of your own app. Write one headline per line, in the same order.</p>'+
'<label class="btn small out" style="min-height:44px">Choose screenshots<input type="file" id="promoIn" accept="image/png,image/jpeg,image/webp" multiple hidden></label> <span class="hint" id="promoCount">None chosen</span>'+
'<label class="f" style="display:block;margin-top:8px"><span>Headlines</span><textarea id="promoText" rows="4" style="width:100%" placeholder="Your sales at a glance&#10;Manage orders on the go"></textarea></label>'+
'<label style="display:flex;gap:8px;align-items:center;min-height:44px">Background colour <input type="color" id="promoColor" value="#2457d6"></label>'+
'<label style="display:flex;gap:8px;align-items:center;min-height:44px">Quick colours <select id="promoTheme" style="flex:1"><option value="">My colour</option><option value="#2457d6">Blue</option><option value="#0f766e">Teal</option><option value="#0b5c45">Deep green</option><option value="#6d28d9">Purple</option><option value="#c2410c">Orange</option><option value="#111827">Night</option><option value="#eef2ff">Light</option></select></label>'+
'<label style="display:flex;gap:8px;align-items:center;min-height:44px">Phone style <select id="promoStyle" style="flex:1"><option value="full">Whole screen visible</option><option value="big">Big phone, runs off the bottom</option><option value="poster">Store poster: app name, 2-colour headline, tags</option><option value="game">Game banner: landscape, big outlined caption</option><option value="bottom">Phone on top, text below</option><option value="tilt">Tilted phone</option><option value="band">Full-width screen, text band below</option></select></label>'+
'<label style="display:flex;gap:8px;align-items:center;min-height:44px">Size <select id="promoSize" style="flex:1"><option value="1080x1920">Phone 1080 x 1920</option><option value="1200x1920">7 inch tablet 1200 x 1920</option><option value="1600x2560">10 inch tablet 1600 x 2560</option></select></label>'+
'<label style="display:flex;gap:8px;align-items:center;min-height:44px"><input type="checkbox" id="promoCaps"> CAPITAL headlines</label>'+
'<p class="hint">For a smaller second line, write: Headline | small text. Store poster: Headline | coloured line | tag, tag, tag. Game banner (1920 x 1080): BIG WORD | second line | left, center or right. Headline | #hashtag (app icon and name go on top)</p>'+
'<button type="button" id="promoView" class="out" style="min-height:44px">Preview</button> '+
'<button type="button" id="promoMake" class="out" style="min-height:44px">Make screenshots (.zip)</button><div class="hint" id="promoMsg" role="status"></div><div id="promoPrev" style="display:flex;gap:8px;overflow-x:auto"></div>';
row.after(d);
var picked=[];
$('promoIn').onchange=function(e){picked=[].slice.call(e.target.files,0,8);$('promoCount').textContent=picked.length+' chosen'+(e.target.files.length>8?' (only the first 8 are used)':'');e.target.value=''};
function wrap(g,text,max){var out=[],line='';text.split(/\s+/).forEach(function(w){var t=line?line+' '+w:w;if(line&&g.measureText(t).width>max){out.push(line);line=w}else line=t});if(line)out.push(line);return out}
function round(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
/* one store picture: gradient, headline, optional small line, phone frame */
window.h2aPromo=async function(blob,headline,color,opt){
opt=opt||{};var bmp=await createImageBitmap(blob),sz=/^(\d+)x(\d+)$/.exec(opt.size||'1080x1920'),OW=sz?+sz[1]:1080,OH=sz?+sz[2]:1920;
var k0=OW/1080,W=1080,H=Math.round(OH/k0),c=document.createElement('canvas');c.width=OW;c.height=OH;var g=c.getContext('2d');g.scale(k0,OH/H);
var rgb=[1,3,5].map(function(i){return parseInt(color.slice(i,i+2),16)});
var mix=function(t){return 'rgb('+rgb.map(function(x){return Math.round(x*(1-t))}).join(',')+')'};
var light=(.299*rgb[0]+.587*rgb[1]+.114*rgb[2])>150,gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,mix(0));gr.addColorStop(1,mix(light?.12:.55));g.fillStyle=gr;g.fillRect(0,0,W,H);
g.fillStyle=light?'#111111':'#ffffff';g.textAlign='center';g.textBaseline='top';
if(opt.style==='game'){c.width=1920;c.height=1080;g=c.getContext('2d');
var tall=bmp.height>bmp.width,gk=Math.max(1920/bmp.width,1080/bmp.height);g.drawImage(bmp,(1920-bmp.width*gk)/2,(1080-bmp.height*gk)/2,bmp.width*gk,bmp.height*gk);
if(tall){g.fillStyle='rgba(10,6,20,.6)';g.fillRect(0,0,1920,1080);var fk=1040/bmp.height,fw=bmp.width*fk;g.save();g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=50;g.drawImage(bmp,/\|\s*right\s*$/i.test(headline)?120:1800-fw,20,fw,1040);g.restore()}
var sh=g.createLinearGradient(0,620,0,1080);sh.addColorStop(0,'rgba(20,8,40,0)');sh.addColorStop(1,'rgba(20,8,40,.75)');g.fillStyle=sh;g.fillRect(0,620,1920,460);
var q=String(headline||'').split('|').map(function(t){return t.trim().toUpperCase()}),al=/^(LEFT|RIGHT)$/.test(q[2]||'')?q[2].toLowerCase():'center',tx=al==='left'?60:al==='right'?1860:960;
var mw=1800,y1=q[1]?890:1010,y2=1020;if(tall){mw=1920-fw-260;y1=q[1]?540:590;y2=680;if(al!=='right'){al='left';tx=60}}
g.textAlign=al;g.textBaseline='alphabetic';g.lineJoin='round';
var cap=function(t,size,y){if(!t)return;g.font='900 '+size+'px "Arial Black", Impact, system-ui, sans-serif';g.lineWidth=size*.2;g.strokeStyle='rgb('+[1,3,5].map(function(i){return Math.round(parseInt(color.slice(i,i+2),16)*.45)}).join(',')+')';g.strokeText(t,tx,y+size*.08,mw);g.strokeText(t,tx,y,mw);g.fillStyle='#fff';g.fillText(t,tx,y,mw)};
cap(q[0],150,y1);cap(q[1],105,y2);return window.h2aPng(c)}
if(opt.style==='poster'){var p=String(headline||'').split('|').map(function(t){return t.trim()});if(opt.caps)p[0]=p[0].toUpperCase();
var bg=g.createRadialGradient(W/2,0,0,W/2,0,H*.85);bg.addColorStop(0,mix(light?.45:0));bg.addColorStop(1,mix(.92));g.fillStyle=bg;g.fillRect(0,0,W,H);
g.textAlign='center';g.textBaseline='top';var py=80,nm=(document.getElementById('appName').value||'').trim(),ic=null;
try{ic=await createImageBitmap(new Blob([await window.h2aIcon()],{type:'image/png'}))}catch(e){}
if(nm){g.font='700 46px system-ui, sans-serif';var tw=Math.min(g.measureText(nm).width,760),iw=ic?92:0,bx=(W-tw-iw)/2;
if(ic){g.save();round(g,bx,56,72,72,18);g.clip();g.drawImage(ic,bx,56,72,72);g.restore()}
g.fillStyle='#ffffff';g.textAlign='left';g.fillText(nm,bx+iw,68,760);g.textAlign='center';py=172}
if(p[3]){g.font='700 30px system-ui, sans-serif';g.fillStyle='#ffb020';g.textAlign='right';g.fillText(p[3],W-40,20,400);g.textAlign='center'}
var put=function(t,size,weight,fill){if(!t)return;g.fillStyle=fill;for(;size>30;size-=2){g.font=weight+' '+size+'px system-ui, Segoe UI, Roboto, sans-serif';if(g.measureText(t).width<=960)break}g.fillText(t,W/2,py,960);py+=size*1.3};
put(p[0],86,'800','#ffffff');put(p[1],86,'800','#3ddc97');py+=10;
put((p[2]||'').split(',').map(function(t){return t.trim()}).filter(Boolean).slice(0,3).join('   |   '),34,'500','#dbe4e1');
var top2=py+70,k2=Math.min(860/bmp.width,(H-top2-60)/bmp.height),pw=Math.round(bmp.width*k2),ph=Math.round(bmp.height*k2),px=Math.round((W-pw)/2);
g.save();g.shadowColor='rgba(0,0,0,.6)';g.shadowBlur=80;round(g,px-22,top2-22,pw+44,ph+44,86);g.fillStyle='#111111';g.fill();g.restore();
g.save();round(g,px,top2,pw,ph,66);g.clip();g.fillStyle='#ffffff';g.fillRect(px,top2,pw,ph);g.drawImage(bmp,px,top2,pw,ph);g.restore();
return window.h2aPng(c)}
if(opt.style==='bottom'||opt.style==='tilt'||opt.style==='band'){var q2=String(headline||'').split('|'),h1=(q2[0]||'').trim(),h2=q2.slice(1).join('|').trim();if(opt.caps)h1=h1.toUpperCase();
var band=Math.round(H*.24),tt=opt.style==='tilt'?70:H-band+50,fit=function(t,size,weight,y){if(!t)return y;var z=size,l;for(;;z-=4){g.font=weight+' '+z+'px system-ui, Segoe UI, Roboto, sans-serif';l=wrap(g,t,940);if(z<=30||(l.length<=2&&l.every(function(x){return g.measureText(x).width<=940})))break}l.slice(0,2).forEach(function(x){g.fillText(x,W/2,y,940);y+=z*1.18});return y};
var area=opt.style==='tilt'?H:H-band,top3=opt.style==='tilt'?band+40:opt.style==='band'?0:60,k3=opt.style==='band'?Math.max(W/bmp.width,area/bmp.height):Math.min((opt.style==='tilt'?780:920)/bmp.width,(area-top3-(opt.style==='tilt'?80:0))/bmp.height),iw3=bmp.width*k3,ih3=bmp.height*k3;
g.save();if(opt.style==='band'){g.beginPath();g.rect(0,0,W,area);g.clip();g.drawImage(bmp,(W-iw3)/2,0,iw3,ih3)}else{g.translate(W/2,top3+ih3/2);if(opt.style==='tilt')g.rotate(-6*Math.PI/180);g.save();g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=50;round(g,-iw3/2-16,-ih3/2-16,iw3+32,ih3+32,60);g.fillStyle='#111111';g.fill();g.restore();round(g,-iw3/2,-ih3/2,iw3,ih3,46);g.clip();g.drawImage(bmp,-iw3/2,-ih3/2,iw3,ih3)}g.restore();
g.fillStyle=light?'#111111':'#ffffff';fit(h2,44,'500',fit(h1,80,'800',tt));return window.h2aPng(c)}
var part=String(headline||'').split('|'),head=part[0].trim(),sub=part.slice(1).join('|').trim();if(opt.caps)head=head.toUpperCase();
var y0=90,size=88,lines;
function block(text,weight,from,min,maxLines){var s=from,l;for(;;s-=4){g.font=weight+' '+s+'px system-ui, Segoe UI, Roboto, sans-serif';l=wrap(g,text,940);if(s<=min||(l.length<=maxLines&&l.every(function(x){return g.measureText(x).width<=940})))break}
l.slice(0,maxLines).forEach(function(x){g.fillText(x,W/2,y0,940);y0+=s*1.18})}
if(head)block(head,'800',88,40,3);
if(sub){y0+=14;g.globalAlpha=.85;block(sub,'500',46,30,2);g.globalAlpha=1}
var top=head||sub?y0+60:120,b=20,x,y,w,h;
if(opt.style==='big'){w=900;h=Math.round(bmp.height*w/bmp.width);x=(W-w)/2;y=top}
else{var k=Math.min(860/bmp.width,(H-top-80)/bmp.height);w=Math.round(bmp.width*k);h=Math.round(bmp.height*k);x=Math.round((W-w)/2);y=Math.round(top+(H-top-80-h)/2)}
g.save();g.shadowColor='rgba(0,0,0,.45)';g.shadowBlur=50;g.shadowOffsetY=20;round(g,x-b,y-b,w+2*b,h+2*b,64);g.fillStyle='#0b0b0f';g.fill();g.restore();
g.save();round(g,x,y,w,h,46);g.clip();g.fillStyle='#ffffff';g.fillRect(x,y,w,h);g.imageSmoothingQuality='high';g.drawImage(bmp,x,y,w,h);g.restore();
return window.h2aPng(c)};
var busy=false,urls=[];
async function run(save){
var msg=$('promoMsg'),prev=$('promoPrev');if(busy)return;if(!picked.length){msg.textContent='Choose your screenshots first.';return}
busy=true;$('promoMake').disabled=$('promoView').disabled=true;urls.forEach(function(u){URL.revokeObjectURL(u)});urls=[];prev.textContent='';
try{var heads=$('promoText').value.split('\n').map(function(t){return t.trim()}),out=[],opt={style:$('promoStyle').value,size:$('promoSize').value,caps:$('promoCaps').checked};
for(var i=0;i<picked.length;i++){msg.textContent='Making picture '+(i+1)+' of '+picked.length+'\u2026';
var png=await window.h2aPromo(picked[i],heads[i]||'',$('promoColor').value,opt);out.push({name:'screenshot-'+(i+1)+'.png',data:png,store:true});
var im=document.createElement('img');urls.push(URL.createObjectURL(new Blob([png],{type:'image/png'})));im.src=urls[i];im.alt='Store screenshot '+(i+1);im.style.height='260px';prev.appendChild(im)}
if(save)window.h2aSave(await ApkCore.makeZip(out),'store-screenshots.zip','application/zip');
msg.textContent=out.length+' picture'+(out.length>1?'s':'')+(save?' saved, ':' ready, ')+opt.size.replace('x',' x ')+'.'+(out.length<2?' Google Play needs at least 2 to publish.':'')}
catch(e){msg.textContent='Could not make the pictures: '+(e&&e.message||e)}
finally{busy=false;$('promoMake').disabled=$('promoView').disabled=false}}
$('promoMake').onclick=function(){run(true)};$('promoView').onclick=function(){run(false)};
var K='h2a-promo',ids=['promoText','promoColor','promoStyle','promoSize','promoCaps'];
try{var o=JSON.parse(localStorage.getItem(K)||'{}');ids.forEach(function(i){if(o[i]!==undefined){if($(i).type==='checkbox')$(i).checked=o[i];else $(i).value=o[i]}})}catch(e){}
function keep(){var o={};ids.forEach(function(i){o[i]=$(i).type==='checkbox'?$(i).checked:$(i).value});try{localStorage.setItem(K,JSON.stringify(o))}catch(e){}}
ids.forEach(function(i){$(i).addEventListener('input',keep);$(i).addEventListener('change',keep)});
$('promoTheme').onchange=function(){if(this.value){$('promoColor').value=this.value;keep()}};
$('promoColor').addEventListener('input',function(){$('promoTheme').value=''});
})();
;
