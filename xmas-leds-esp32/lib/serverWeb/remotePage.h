#ifndef REMOTE_PAGE_H
#define REMOTE_PAGE_H

#include <Arduino.h>

// Minimal remote control served by the ESP32 itself (#52), at / and /remote:
// it works even when the server (API + web interface) is off.
// It is in the firmware (not in LittleFS) so it is updated with the firmware,
// by OTA, without "uploadfs" (that would erase the animations).
// The animation list is reloaded every 30 s (the server can send a new program).
// It only uses the firmware routes: /mode, /effect, /brightness, /anim/start|stop, /list
static const char REMOTE_PAGE[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#b91c1c">
<title>Sapin</title>
<style>
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,Roboto,sans-serif;background:#c8e6c9;color:#222}
header{background:#b91c1c;color:#fff;padding:12px 16px;font-size:1.3rem}
main{max-width:720px;margin:0 auto;padding:12px}
h2{font-size:1.1rem;color:#1b5e20;margin:18px 4px 8px}
button{font:inherit;border:0;cursor:pointer;border-radius:18px;box-shadow:0 2px 5px #0003}
button:active{transform:scale(.96)}
.top{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.top button{min-height:84px;font-size:1rem;font-weight:600;background:#fff}
.top .em{display:block;font-size:1.8rem}
#power{background:#616161;color:#fff}
#power.on{background:#c62828}
#surprise{background:#ffca28}
.active{outline:4px solid #1b5e20;outline-offset:2px}
.row{display:flex;align-items:center;gap:10px;background:#fff;border-radius:18px;padding:10px 14px;margin-top:12px;box-shadow:0 2px 5px #0002}
.row input{flex:1;accent-color:#c62828}
.colors{display:grid;grid-template-columns:repeat(auto-fill,minmax(48px,1fr));gap:10px}
.colors button{aspect-ratio:1;border-radius:50%;border:3px solid #fff}
.colors label{position:relative;aspect-ratio:1;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 5px #0003;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)}
.colors label input{position:absolute;inset:0;opacity:0;width:100%;height:100%}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px}
.tiles button{min-height:70px;padding:10px;background:#263238;color:#fff;font-weight:600}
.tiles button{overflow-wrap:anywhere}
.tiles button.active{outline:4px solid #ffd54f;outline-offset:-4px}
.sub{display:block;font-size:.75rem;font-weight:400;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#msg{display:none;background:#fff3cd;border-radius:12px;padding:10px;margin-bottom:10px}
</style>
</head>
<body>
<header>🎄 Sapin</header>
<main>
<div id="msg"></div>
<div class="top">
<button id="power" onclick="power()"><span class="em">⏻</span><span id="powerTxt">Allumer</span></button>
<button id="surprise" onclick="surprise()"><span class="em">🎲</span>Surprise !</button>
<button id="auto" onclick="post('/mode?m=program')"><span class="em">🔄</span>Automatique<span class="sub" id="autoAnim"></span></button>
</div>
<div class="row">🔅<input id="bright" type="range" min="5" max="255" onchange="post('/brightness?v='+this.value)">🔆</div>
<h2>Couleurs</h2>
<div class="colors" id="colors"></div>
<h2>Effets</h2>
<div class="tiles" id="effects"></div>
<div class="row" id="speedRow">🐢<input id="speed" type="range" min="1" max="100" onchange="post('/effect?speed='+this.value)">🐇</div>
<h2>Animations</h2>
<div class="tiles" id="anims"></div>
</main>
<script>
var COLORS=['FF0000','FF6000','FFC000','00FF00','00FFC0','0080FF','0000FF','8000FF','FF0080','FFB060','FFFFFF'];
var EFFECTS=[['solid','🎨 Couleur',1],['breathing','💓 Respiration',1],['twinkle','✨ Étoiles',1],['rainbow','🌈 Arc-en-ciel',0],['chase','🚂 Chenillard',1]];
var st={},anims=[];
function $(i){return document.getElementById(i)}
function show(m){var e=$('msg');e.textContent=m||'';e.style.display=m?'block':'none'}
function req(url,method){
  return fetch(url,{method:method||'GET'}).then(function(r){return r.json().catch(function(){return {}}).then(function(j){
    if(!r.ok)throw new Error((j.error&&j.error.message)||r.statusText);return j})})
}
function post(url){return req(url,'POST').then(render).catch(function(e){show(e.message)})}
function refresh(){return req('/mode').then(render).catch(function(){show('Le sapin ne répond pas')})}
function on(){return st.on===true||st.on==='true'}
function usesColor(){if(st.mode!=='effect')return false;for(var i=0;i<EFFECTS.length;i++)if(EFFECTS[i][0]===st.effect)return EFFECTS[i][2];return false}
function power(){req(on()?'/anim/stop':'/anim/start').then(refresh).catch(function(e){show(e.message)})}
function surprise(){
  var c=anims.filter(function(a){return a!==st.file});if(!c.length)c=anims;if(!c.length)return;
  post('/mode?m=file&name='+encodeURIComponent(c[Math.floor(Math.random()*c.length)]))
}
function color(c){c=c.replace('#','').toUpperCase();post('/effect?name='+(usesColor()?st.effect:'solid')+'&color='+c)}
function render(s){
  if(!s||!s.mode)return;st=s;show('');
  $('power').className=on()?'on':'';$('powerTxt').textContent=on()?'Éteindre':'Allumer';
  var prog=on()&&s.mode==='program'?(s.anim||''):'';
  $('auto').className=on()&&s.mode==='program'?'active':'';
  $('autoAnim').textContent=prog.replace(/_+/g,' ');
  if(document.activeElement!==$('bright'))$('bright').value=s.brightness;
  if(document.activeElement!==$('speed'))$('speed').value=s.speed;
  $('speedRow').style.display=s.mode==='effect'&&s.effect!=='solid'?'flex':'none';
  var b=$('colors').querySelectorAll('button');
  for(var i=0;i<b.length;i++)b[i].className=on()&&usesColor()&&s.color===COLORS[i]?'active':'';
  b=$('effects').querySelectorAll('button');
  for(i=0;i<b.length;i++)b[i].className=on()&&s.mode==='effect'&&s.effect===EFFECTS[i][0]?'active':'';
  b=$('anims').querySelectorAll('button');
  for(i=0;i<b.length;i++)b[i].className=on()&&s.mode==='file'&&s.file===anims[i]||prog&&prog===anims[i]?'active':'';
}
function build(){
  COLORS.forEach(function(c){var b=document.createElement('button');b.style.background='#'+c;b.setAttribute('aria-label','Couleur '+c);b.onclick=function(){color(c)};$('colors').appendChild(b)});
  var l=document.createElement('label');l.setAttribute('aria-label','Autre couleur');
  var i=document.createElement('input');i.type='color';i.onchange=function(){color(i.value)};l.appendChild(i);$('colors').appendChild(l);
  EFFECTS.forEach(function(e){var b=document.createElement('button');b.textContent=e[1];b.onclick=function(){post('/effect?name='+e[0]+'&speed='+$('speed').value)};$('effects').appendChild(b)});
}
function loadAnims(){
  return req('/list?dir=/animations').then(function(files){
    var l=files.map(function(f){return f.name.replace(/^\/?animations\//,'')}).filter(function(n){return /\.bin$/.test(n)}).map(function(n){return n.slice(0,-4)}).sort();
    if(l.join('/')===anims.join('/')&&$('anims').childNodes.length===l.length)return;
    anims=l;$('anims').innerHTML='';
    anims.forEach(function(a){var b=document.createElement('button');b.textContent=a.replace(/_+/g,' ');b.onclick=function(){post('/mode?m=file&name='+encodeURIComponent(a))};$('anims').appendChild(b)});
    render(st);
  }).catch(function(){})
}
// the list changes when the server sends the program (everything is deleted then sent again):
// reload it now and then, and when the page comes back on screen
build();loadAnims().then(refresh);setInterval(refresh,5000);setInterval(loadAnims,30000);
document.addEventListener('visibilitychange',function(){if(!document.hidden){loadAnims();refresh()}});
</script>
</body>
</html>
)rawliteral";

#endif
