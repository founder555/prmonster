"""ORBIT: a living map of who already talks about you and where you could be featured. Spring physics, draggable."""
def parts():
    css = '''
body{background:#0E0E0E;color:#F5F3EF}
.bar .wm{color:#F5F3EF}
.app{display:grid;grid-template-columns:1fr 360px;height:calc(100vh - 56px)}
#stage{position:relative;overflow:hidden;cursor:grab;touch-action:none}
#stage.drag{cursor:grabbing}
svg{position:absolute;inset:0;width:100%;height:100%}
.ring{fill:none;stroke:#F5F3EF;stroke-opacity:.07;stroke-width:1}
.edge{stroke:#F5F3EF;stroke-opacity:.28;stroke-width:1;fill:none}
.edge.red{stroke:#E8201B;stroke-opacity:1;stroke-width:1.5}
.node{position:absolute;left:0;top:0;white-space:nowrap;display:flex;align-items:center;gap:7px;font-size:14px;transform-origin:0 50%;user-select:none;padding:4px 0}
.node.l{flex-direction:row-reverse} .node .dot{margin:0!important} .node .fav{margin:0!important}
.node .dot{display:inline-block;flex:none;width:7px;height:7px;border-radius:50%;background:#F5F3EF;margin-right:8px;vertical-align:1px}
.node.own .dot{background:#F5F3EF} .node.mention .dot{background:#F5F3EF;outline:1px solid #F5F3EF;outline-offset:2px}
.node.place{color:#F5F3EF} .node.place .dot{background:#E8201B}
.node.locked{filter:blur(3.5px);opacity:.7}
.node.sel{color:#E8201B}
.core{position:absolute;width:0;height:0;user-select:none} .core span{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);font-family:'Newsreader',serif;font-weight:600;font-size:30px;white-space:nowrap;background:#0E0E0E;padding:0 8px}
.core i{position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:50%;background:#E8201B}
.side{border-left:1px solid #2a2a2a;padding:26px 28px;display:flex;flex-direction:column}
.side h4{font-size:13px;font-weight:600;color:#9b958c;padding-bottom:10px;border-bottom:1px solid #2a2a2a}
.now{font-size:14px;color:#E8201B;padding:14px 0;border-bottom:1px solid #2a2a2a;min-height:48px}
.card{padding-top:18px}
.card q{display:block;font-family:'Newsreader',serif;font-size:21px;line-height:1.4;quotes:none}
.card small{display:block;font-size:13px;color:#9b958c;margin-top:12px}
.log{margin-top:auto;font-size:12.5px;color:#9b958c;line-height:1.9}
.log b{color:#F5F3EF;font-weight:500}
.final{display:none} .final.on{display:block}
.final h3{font-family:'Newsreader',serif;font-weight:600;font-size:24px;margin:16px 0 10px}
.final p{font-family:'Newsreader',serif;font-size:16.5px;line-height:1.5;color:#d9d3c7}
.final .row{display:flex;gap:20px;align-items:center;margin-top:20px}
.final .lnk{color:#F5F3EF}
.legend{position:absolute;left:28px;bottom:22px;font-size:12.5px;color:#9b958c;display:flex;gap:22px}
.legend span i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#F5F3EF;margin-right:7px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
'''
    body = '''<div class="bar"><span class="wm">PRmonster<span style="color:#E8201B">.</span></span>
<span class="mono" style="font-size:13px;color:#9b958c"><span id="phase">Reading</span> &nbsp;aloya.cy &nbsp;<span id="clock">0:00</span> &nbsp;<button class="replay" onclick="location.reload()">Replay</button></span></div>
<div class="app"><div id="stage"><svg id="svg"></svg><div class="core" id="core"><span>Aloya CY</span><i></i></div>
<div class="legend"><span><i></i>Your own pages</span><span><i style="outline:1px solid #F5F3EF;outline-offset:2px"></i>Already wrote about you</span><span><i style="background:#E8201B"></i>Could feature you</span><span>Drag anything</span></div></div>
<div class="side"><h4>Your PR team</h4><div class="now" id="now">Starting\u2026</div>
<div class="card" id="card"></div>
<div class="final" id="final"><h3>First move: HackerNoon</h3><p id="fp"></p><div class="row"><button class="cta">Approve this pitch</button><button class="lnk">Save this map</button></div></div>
<div class="log" id="log"></div></div></div>'''
    js = r'''
const stage=$('#stage'), svg=$('#svg'); let W=stage.clientWidth, H=stage.clientHeight, C={x:W/2,y:H/2};
const R={own:150,mention:245,place:345};
[R.own,R.mention,R.place].forEach(r=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('class','ring');c.setAttribute('cx',C.x);c.setAttribute('cy',C.y);c.setAttribute('r',r);svg.appendChild(c)});
const core=$('#core'); core.style.left=C.x+'px'; core.style.top=C.y+'px';
let coreS=1, coreV=0; const nodes=[];
function add(o){const e=el('div','node '+o.kind+(o.locked?' locked':''),`<span class="dot"></span>${o.d?fav(o.d):''}${o.label}`);stage.appendChild(e);
  const a=o.angle, tx=C.x+Math.cos(a)*R[o.kind], ty=C.y+Math.sin(a)*R[o.kind];
  const n={...o,e,x:C.x+Math.cos(a)*(W),y:C.y+Math.sin(a)*(H),vx:0,vy:0,tx,ty,s:.6,vs:0};
  if(RM){n.x=tx;n.y=ty}
  const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('class','edge');svg.appendChild(p);n.p=p;
  e.addEventListener('pointerdown',ev=>{drag=n;stage.classList.add('drag');ev.stopPropagation()});
  e.addEventListener('mouseenter',()=>show(n));
  nodes.push(n); coreV+=.06; return n}
let drag=null;
stage.addEventListener('pointermove',ev=>{if(!drag)return;const r=stage.getBoundingClientRect();drag.x=ev.clientX-r.left;drag.y=ev.clientY-r.top;drag.vx=drag.vy=0});
addEventListener('pointerup',()=>{if(drag){drag.vs=.25}drag=null;stage.classList.remove('drag')});
function show(n){document.querySelectorAll('.node').forEach(x=>x.classList.remove('sel'));n.e.classList.add('sel');
  if(n.locked){$('#card').innerHTML=`<q>Save this map to open this place.</q><small>Locked</small>`;return}
  $('#card').innerHTML=`<q>${n.q}</q><small>${fav(n.d)}${n.path||n.d}${n.fit?' \u00b7 '+n.fit:''}</small>`}
function step(){
  for(const n of nodes){ if(n===drag)continue;
    let fx=(n.tx-n.x)*.045, fy=(n.ty-n.y)*.045;
    for(const m of nodes){if(m===n)continue;const dx=n.x-m.x,dy=n.y-m.y,d2=dx*dx+dy*dy+1;if(d2<9000){fx+=dx/d2*60;fy+=dy/d2*60}}
    n.vx=(n.vx+fx)*.82; n.vy=(n.vy+fy)*.82; n.x+=n.vx; n.y+=n.vy;
    n.vs=(n.vs+(1-n.s)*.12)*.8; n.s+=n.vs; }
  coreV=(coreV+(1-coreS)*.1)*.82; coreS+=coreV; core.style.transform=`scale(${coreS})`;
  for(const n of nodes){ const left=n.x<C.x-4; n.e.classList.toggle('l',left); n.e.style.transformOrigin=left?'100% 50%':'0 50%'; n.e.style.transform=`translate(${n.x+(left?-n.e.offsetWidth+4:-4)}px,${n.y-13}px) scale(${n.s})`;
    const mx=(n.x+C.x)/2+(n.y-C.y)*.12, my=(n.y+C.y)/2-(n.x-C.x)*.12;
    n.p.setAttribute('d',`M${C.x},${C.y} Q${mx},${my} ${n.x},${n.y}`); }
  requestAnimationFrame(step)}
step();
function log(t){$('#log').insertAdjacentHTML('afterbegin',`<div>${t}</div>`)}
function now(t){$('#now').textContent=t}
(async()=>{clock();
  const S=DATA.sources, ang=[-2.3,-1.5,-.7,.1,.9];
  for(let i=0;i<5;i++){const s=S[i];now('Reading '+s.path+'\u2026');await sleep(1300);const n=add({...s,kind:'own',label:s.path.replace('aloya.cy','')||'aloya.cy',angle:ang[i]});show(n);log(`<b>${s.path}</b> kept in your words`)}
  $('#phase').textContent='Searching'; now('Looking for anyone who wrote about you\u2026'); await sleep(1600);
  for(const [i,a] of [[5,2.0],[6,2.7]]){const s=S[i];const n=add({...s,kind:'mention',label:s.d,angle:a});show(n);log(`<b>${s.d}</b> mentioned you`);await sleep(1600)}
  $('#phase').textContent='Matching'; const pa=[-.25,.45,1.35,3.4,4.2];
  for(let i=0;i<DATA.places.length;i++){const p=DATA.places[i];now(p.locked?'Matching more places\u2026':'Checking '+p.d+'\u2026');await sleep(p.locked?500:1500);
    const n=add({...p,kind:'place',label:p.name,angle:pa[i],q:p.why,path:p.d});if(!p.locked){show(n);log(`<b>${p.name}</b> ${p.fit.toLowerCase()}`)}}
  clockOn=false; $('#phase').textContent='Ready'; now('Done. Hover or drag anything on the map.');
  const hn=nodes.find(n=>n.name==='HackerNoon'); hn.p.classList.add('red'); show(hn);
  nodes.filter(n=>n.kind==='own'&&n.id<=3).forEach(n=>n.p.classList.add('red'));
  $('#fp').textContent=DATA.pitch.split('. ').slice(0,2).join('. ')+'.'; $('#final').classList.add('on');
})();
'''
    return 'Orbit', css, body, js
