#ifndef REMOTE_PAGE_H
#define REMOTE_PAGE_H

#include <Arduino.h>

// Page of the tree, served by the ESP32 itself (#52, style #87), at / and /remote:
// a simple remote that works even when the server (API + web interface) is off.
// When the server answers, a link opens the full remote.
// It is in the firmware (not in LittleFS) so it is updated with the firmware,
// by OTA, without "uploadfs" (that would erase the animations).
// The animation list is reloaded every 30 s (the server can send a new program).
// It only uses the firmware routes: /mode, /effect, /brightness, /anim/start|stop, /list
static const char REMOTE_PAGE[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b0f14">
<title>Le sapin</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0b0f14;color:#e6eaf0;font:14px system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding:18px 16px 32px;display:flex;flex-direction:column;gap:14px}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible,a:focus-visible{outline:2px solid #f2b544;outline-offset:2px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px}
h1{margin:0;font-size:18px}
.muted{font-size:12px;color:#9aa6b5}
#power,#pause{width:44px;height:44px;border-radius:50%;border:1px solid #253041;background:transparent;display:grid;place-items:center;flex:none}
#power.on{border-color:#f2b544;background:#f2b544;color:#1a1305}
.hb{display:flex;gap:8px}#pause{display:none}#pause.p{border-color:#e6eaf0}
#full{display:none;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:12px;background:#13202a;border:1px solid #22465a;color:#bfe3ff;text-decoration:none;font-size:13px}
#msg{display:none;padding:10px 12px;border-radius:12px;background:#2a2213;border:1px solid #5c4718;color:#ffd27a}
.modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:4px;border-radius:12px;background:#141a22;border:1px solid #1e2632}
.modes button{min-height:44px;border:0;border-radius:9px;background:transparent;color:#a9b4c2;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.2;padding:4px;min-width:0}
.modes button.on{background:#1b2330;color:#fff;font-weight:600}
.modes small{max-width:100%;font-size:11px;font-weight:400;color:#9aa6b5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.row{display:flex;align-items:center;gap:12px;height:48px;padding:0 14px;border-radius:12px;background:#141a22;border:1px solid #1e2632}
.row input{flex:1;min-width:0;accent-color:#f2b544}
.row span{width:46px;flex:none;text-align:right;white-space:nowrap;color:#9aa6b5}
.label{display:flex;justify-content:space-between;font-size:12px;font-weight:600;color:#9aa6b5;letter-spacing:.06em;text-transform:uppercase}
.label span{font-weight:400;letter-spacing:0}
section{display:flex;flex-direction:column;gap:8px}
.colors{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}
.colors button,.colors label{height:36px;border-radius:10px;border:1px solid #253041}
.colors label{position:relative;display:grid;place-items:center;border-style:dashed;border-color:#4a5a70;color:#9aa6b5;cursor:pointer}
.colors label input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer}
.tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.tiles button{min-height:44px;padding:4px 6px;border-radius:10px;border:1px solid #253041;background:#0f141b;font-size:13px}
.on-c{outline:2px solid #f2b544;outline-offset:2px}
.tiles button.sel,.anims button.sel{border-color:#f2b544}
.anims{display:flex;flex-direction:column;gap:6px}
.anims button{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #1e2632;background:#141a22;text-align:left}
.anims i{width:8px;height:8px;border-radius:50%;background:#4a5a70;flex:none}
.anims .sel i{background:#f2b544}
.anims b{flex:1;min-width:0;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.anims em{font-style:normal;font-size:12px;color:#9aa6b5}
#more{color:#9aa6b5;justify-content:center}
</style>
</head>
<body>
<main>
<header>
<div><h1>Le sapin</h1><div class="muted" id="host">Page du sapin</div></div>
<div class="hb"><button id="pause" aria-label="Pause" onclick="post('/anim/pause')"><svg id="pauseI" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg></button>
<button id="power" aria-label="Allumer le sapin" onclick="power()"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 3v9M6.4 6.4a8 8 0 1011.2 0"/></svg></button></div>
</header>
<a id="full" href="#"><span>Le serveur répond : ouvrir la télécommande complète</span><span aria-hidden="true">→</span></a>
<div id="msg" role="status"></div>
<div class="modes" role="radiogroup" aria-label="Mode">
<button role="radio" id="mProgram" onclick="post('/mode?m=program')">Auto<small id="sProgram"></small></button>
<button role="radio" id="mFile" onclick="playFile()">Animation<small id="sFile"></small></button>
<button role="radio" id="mEffect" onclick="post('/effect?name='+(st.effect||'rainbow'))">Ambiance<small id="sEffect"></small></button>
</div>
<div class="row"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9aa6b5" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg><input id="bright" type="range" min="5" max="255" aria-label="Luminosité" oninput="$('brightV').textContent=pct(this.value)" onchange="post('/brightness?v='+this.value)"><span id="brightV"></span></div>
<section><div class="label">Couleur</div><div class="colors" id="colors"></div></section>
<section><div class="label">Ambiances</div><div class="tiles" id="effects"></div>
<div class="row" id="speedRow"><span style="width:auto">Lent</span><input id="speed" type="range" min="1" max="100" aria-label="Vitesse" onchange="post('/effect?speed='+this.value)"><span style="width:auto">Rapide</span></div></section>
<section><div class="label">Animations du sapin <span id="count"></span></div><div class="anims" id="anims"></div></section>
</main>
<script>
var COLORS=[['rouge','FF4D4D'],['orange','FF8A3D'],['or','F2B544'],['vert','3FB97F'],['turquoise','2ED3C6'],['bleu ciel','4AA8FF'],['bleu','3B5BFF'],['violet','A779FF'],['rose','FF6FA8'],['blanc chaud','FFE3C2'],['blanc','FFFFFF']];
var EFFECTS=[['solid','Couleur fixe',1],['breathing','Respiration',1],['twinkle','Étoiles',1],['rainbow','Arc-en-ciel',0],['chase','Chenillard',1]];
var SHOWN=6,st={},anims=[],all=false,server='';
function $(i){return document.getElementById(i)}
function nice(n){return (n||'').replace(/_+/g,' ')}
function pct(v){return Math.round(100*v/255)+' %'}
function show(m){var e=$('msg');e.textContent=m||'';e.style.display=m?'block':'none'}
function req(url,method){
  return fetch(url,{method:method||'GET'}).then(function(r){return r.json().catch(function(){return {}}).then(function(j){
    if(!r.ok)throw new Error((j.error&&j.error.message)||r.statusText);return j})})
}
function post(url){return req(url,'POST').then(render).catch(function(e){show(e.message)})}
function refresh(){return req('/mode').then(render).catch(function(){show('Le sapin ne répond pas')})}
function on(){return st.on===true||st.on==='true'}
function effectOf(n){for(var i=0;i<EFFECTS.length;i++)if(EFFECTS[i][0]===n)return EFFECTS[i];return null}
function usesColor(){var e=effectOf(st.effect);return st.mode==='effect'&&e&&e[2]}
function power(){req(on()?'/anim/stop':'/anim/start').then(refresh).catch(function(e){show(e.message)})}
function playFile(){var a=st.file&&anims.indexOf(st.file)>=0?st.file:anims[0];if(a)post('/mode?m=file&name='+encodeURIComponent(a))}
function surprise(){
  var c=anims.filter(function(a){return a!==st.file});if(!c.length)c=anims;if(!c.length)return;
  post('/mode?m=file&name='+encodeURIComponent(c[Math.floor(Math.random()*c.length)]))
}
function color(c){c=c.replace('#','').toUpperCase();post('/effect?name='+(usesColor()?st.effect:'solid')+'&color='+c)}
// the full remote, when the server is known and answers (no-cors: only "it answers" is needed)
function checkServer(){
  if(!server){$('full').style.display='none';return}
  var ctl=window.AbortController?new AbortController():null;var t=setTimeout(function(){if(ctl)ctl.abort()},3000);
  fetch(server+'/favicon.ico?'+Date.now(),{mode:'no-cors',cache:'no-store',signal:ctl?ctl.signal:undefined})
    .then(function(){$('full').href=server+'/remote';$('full').style.display='flex'})
    .catch(function(){$('full').style.display='none'})
    .then(function(){clearTimeout(t)})
}
function render(s){
  if(!s||!s.mode)return;st=s;show('');
  if(s.server!==undefined&&s.server!==server){server=s.server;checkServer()}
  var o=on();
  $('power').className=o?'on':'';$('power').setAttribute('aria-label',o?'Éteindre le sapin':'Allumer le sapin');
  var p=s.paused===true;$('pause').style.display=o&&s.paused!==undefined?'grid':'none';$('pause').className=p?'p':'';
  $('pause').setAttribute('aria-label',p?'Reprendre':'Pause');$('pauseI').innerHTML=p?'<path d="M7 5l12 7-12 7z"/>':'<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>';
  [['program','mProgram'],['file','mFile'],['effect','mEffect']].forEach(function(m){var b=$(m[1]);var x=o&&s.mode===m[0];b.className=x?'on':'';b.setAttribute('aria-checked',x)});
  $('sProgram').textContent=o&&s.mode==='program'?nice(s.anim):'';
  $('sFile').textContent=o&&s.mode==='file'?nice(s.file):'';
  var e=effectOf(s.effect);$('sEffect').textContent=o&&s.mode==='effect'&&e?e[1]:'';
  if(document.activeElement!==$('bright')){$('bright').value=s.brightness;$('brightV').textContent=pct(s.brightness)}
  if(document.activeElement!==$('speed'))$('speed').value=s.speed;
  $('speedRow').style.display=o&&s.mode==='effect'&&s.effect!=='solid'?'flex':'none';
  var b=$('colors').querySelectorAll('button');
  for(var i=0;i<b.length;i++)b[i].className=o&&usesColor()&&s.color===COLORS[i][1]?'on-c':'';
  b=$('effects').querySelectorAll('button');
  for(i=0;i<EFFECTS.length;i++)b[i].className=o&&s.mode==='effect'&&s.effect===EFFECTS[i][0]?'sel':'';
  var cur=o?(s.mode==='file'?s.file:s.mode==='program'?s.anim:''):'';
  b=$('anims').querySelectorAll('button[data-a]');
  for(i=0;i<b.length;i++){var x=b[i].getAttribute('data-a')===cur;b[i].className=x?'sel':'';b[i].querySelector('em').textContent=x?'en cours':''}
}
function build(){
  $('host').textContent='Page de secours · '+location.host;
  COLORS.forEach(function(c){var b=document.createElement('button');b.style.background='#'+c[1];b.setAttribute('aria-label','Couleur '+c[0]);b.onclick=function(){color(c[1])};$('colors').appendChild(b)});
  var l=document.createElement('label');l.setAttribute('aria-label','Autre couleur');l.textContent='+';
  var i=document.createElement('input');i.type='color';i.onchange=function(){color(i.value)};l.appendChild(i);$('colors').appendChild(l);
  EFFECTS.forEach(function(e){var b=document.createElement('button');b.textContent=e[1];b.onclick=function(){post('/effect?name='+e[0]+'&speed='+$('speed').value)};$('effects').appendChild(b)});
  var s=document.createElement('button');s.textContent='Surprise';s.onclick=surprise;$('effects').appendChild(s);
}
function drawAnims(){
  var box=$('anims');box.innerHTML='';$('count').textContent=anims.length||'';
  var list=all?anims:anims.slice(0,SHOWN);
  list.forEach(function(a){var b=document.createElement('button');b.setAttribute('data-a',a);
    b.innerHTML='<i></i><b></b><em></em>';b.querySelector('b').textContent=nice(a);
    b.onclick=function(){post('/mode?m=file&name='+encodeURIComponent(a))};box.appendChild(b)});
  if(!all&&anims.length>SHOWN){var m=document.createElement('button');m.id='more';m.textContent='+ '+(anims.length-SHOWN)+' autres';m.onclick=function(){all=true;drawAnims()};box.appendChild(m)}
  if(!anims.length){var p=document.createElement('div');p.className='muted';p.textContent='Aucune animation sur le sapin : envoie le programme depuis le serveur.';box.appendChild(p)}
  render(st);
}
function loadAnims(){
  return req('/list?dir=/animations').then(function(files){
    var l=files.map(function(f){return f.name.replace(/^\/?animations\//,'')}).filter(function(n){return /\.bin$/.test(n)}).map(function(n){return n.slice(0,-4)}).sort();
    if(l.join('/')===anims.join('/')&&$('anims').childNodes.length)return;
    anims=l;drawAnims();
  }).catch(function(){})
}
// the list changes when the server sends the program (everything is deleted then sent again):
// reload it now and then, and when the page comes back on screen
build();loadAnims().then(refresh);setInterval(refresh,5000);setInterval(loadAnims,30000);setInterval(checkServer,30000);
document.addEventListener('visibilitychange',function(){if(!document.hidden){loadAnims();refresh();checkServer()}});
</script>
</body>
</html>
)rawliteral";

#endif
