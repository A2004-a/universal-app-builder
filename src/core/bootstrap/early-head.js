/* === source lines 1335-1335 === */
try{if(top!==self){var fo=false;try{fo=!!top.location.href}catch(e){}if(!fo){addEventListener("DOMContentLoaded",function(){document.body.inert=true;var d=document.createElement("div");d.setAttribute("role","alert");d.style.cssText="position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#0f1412;color:#e6efe9;font:18px/1.5 system-ui,sans-serif;text-align:center";var p=document.createElement("p");p.textContent="This tool is shown inside another website. For your safety it is switched off here, because your signing key is handled on this page.";var a=document.createElement("a");a.textContent="Open it on its own";a.href=location.href;a.target="_blank";a.rel="noopener";a.style.cssText="display:inline-block;margin-top:12px;padding:12px 20px;min-height:44px;border-radius:10px;background:#3ddc84;color:#06210f;font-weight:700;text-decoration:none";var w=document.createElement("div");w.appendChild(p);w.appendChild(a);d.appendChild(w);document.documentElement.appendChild(d)})}}}catch(e){}
;
/* === source lines 1336-1344 === */
/* one shared refresh timer: fast (0.5 s) only just after you do something or while building, slow (4 s) when idle, none while hidden */
window.h2aTick=(function(){var L=[],t=0,until=0;
function building(){var b=document.getElementById('buildBtn');return !!(b&&b.disabled)}
function plan(){clearTimeout(t);if(!document.hidden)t=setTimeout(run,(Date.now()<until||building())?500:4000)}
function run(){L.forEach(function(f){try{f()}catch(e){console.error(e)}});plan()}
function wake(){var slow=Date.now()>=until;until=Date.now()+3000;if(slow)plan()}
['input','change','click','keyup','drop'].forEach(function(n){document.addEventListener(n,wake,true)});
document.addEventListener('visibilitychange',function(){if(!document.hidden){wake();run()}});
return function(f){L.push(f);if(!t)plan()}})();
;
/* === source lines 1345-1345 === */
try{var t=localStorage.getItem("h2a-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark");document.documentElement.dataset.theme=t}catch(e){}
;
