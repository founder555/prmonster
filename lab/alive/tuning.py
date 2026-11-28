"""TUNING: the scan tunes across the media spectrum like a radio. A needle sweeps, locks on what it finds,
a live trace shows the signal, findings print onto a tape. Drag the needle to retune when done."""
def parts():
    css = '''
body{background:#F5F3EF;color:#111}
.app{height:calc(100vh - 56px);padding:6px 40px 26px;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 290px minmax(0,1fr);gap:18px;max-width:1360px;margin:0 auto}
.head{display:flex;justify-content:space-between;align-items:end;border-bottom:1px solid #111;padding-bottom:12px}
.head h1{font-family:'Newsreader',serif;font-weight:600;font-size:30px;letter-spacing:-.01em}
.head span{font-size:14px;color:#555}
.dial{position:relative;border:1px solid #111;background:#111;color:#F5F3EF;overflow:hidden;user-select:none;touch-action:none}
canvas{position:absolute;left:0;top:0}
.bands{position:absolute;left:0;right:0;bottom:0;height:56px;border-top:1px solid #3a3a3a}
.band{position:absolute;top:0;bottom:0;border-left:1px solid #3a3a3a;font-size:12px;color:#9b958c;padding:8px 10px;white-space:nowrap}
.st{position:absolute;bottom:56px;transform:translateX(-50%);font-size:12px;color:#6d6860;padding-bottom:6px;white-space:nowrap;transition:color .3s}
.st::after{content:'';display:block;width:1px;height:10px;background:currentColor;margin:5px auto 0}
.st.on{color:#F5F3EF} .st.place.on{color:#E8201B} .st.locked{filter:blur(3px)}
.needle{position:absolute;top:0;bottom:0;width:2px;background:#E8201B;cursor:ew-resize}
.needle::before{content:'';position:absolute;left:-14px;right:-14px;top:0;bottom:0}
.freq{position:absolute;top:12px;left:16px;font-size:12px;color:#9b958c}
.tape{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:44px;min-height:0}
.now{display:flex;flex-direction:column;min-width:0}
.now .lab{font-size:13px;font-weight:600;padding-bottom:8px;border-bottom:1px solid #111;display:flex;justify-content:space-between}
.now .lab em{font-style:normal;color:#E8201B;font-weight:500}
.now q{font-family:'Newsreader',serif;font-size:27px;line-height:1.32;quotes:none;margin-top:18px;max-width:820px;display:block;min-height:110px}
.now q .c{display:inline-block;width:2px;height:.9em;background:#E8201B;vertical-align:-2px;animation:bl .9s steps(1) infinite}
@keyframes bl{50%{opacity:0}}
.now small{font-size:13.5px;color:#555;margin-top:12px;display:block}
.strip{margin-top:auto;display:flex;gap:0;border-top:1px solid #111;overflow:hidden}
.clip{flex:0 0 auto;width:200px;padding:10px 16px 0 0;margin-right:16px;border-right:1px solid #d9d3c7;font-size:12.5px;line-height:1.4;color:#444;animation:in .5s ease both;cursor:pointer}
.clip b{display:block;color:#111;font-weight:600;margin-bottom:2px}
@keyframes in{from{opacity:0;transform:translateX(-20px)}}
.act{border-left:1px solid #111;padding-left:28px;display:flex;flex-direction:column}
.act .lab{font-size:13px;font-weight:600;padding-bottom:8px;border-bottom:1px solid #111}
.act .pl{display:flex;justify-content:space-between;font-size:15px;padding:9px 0;border-bottom:1px solid #d9d3c7}
.act .pl b{font-weight:600} .act .pl.locked{filter:blur(3.5px)}
.act .go{margin-top:auto;opacity:0;transition:opacity .5s} .act .go.on{opacity:1}
.act .go p{font-size:13px;color:#555;margin-top:10px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
'''
    body = '''<div class="bar"><span class="wm">PRmonster<span style="color:#E8201B">.</span></span>
<span class="mono" style="font-size:13px"><span id="phase">Tuning</span> &nbsp;aloya.cy &nbsp;<span id="clock">0:00</span> &nbsp;<button class="replay" onclick="location.reload()">Replay</button></span></div>
<div class="app"><div class="head"><h1>Tuning in to Aloya CY</h1><span id="sub">Sweeping your own pages, the press and the stages that could feature you.</span></div>
<div class="dial" id="dial"><canvas id="cv"></canvas><div class="freq mono" id="freq">SCAN</div><div class="bands" id="bands"></div><div class="needle" id="needle"></div></div>
<div class="tape"><div class="now"><div class="lab"><span id="nl">Listening\u2026</span><em id="ns"></em></div><q id="q"></q><small id="qs"></small><div class="strip" id="strip"></div></div>
<div class="act"><div class="lab">Could feature you</div><div id="places"></div>
<div class="go" id="go"><button class="cta">Approve the HackerNoon pitch</button><p>Drafted from your own words. Drag the needle to revisit any find.</p></div></div></div></div>'''
    js = r'''
const dial=$('#dial'), cv=$('#cv'), ctx=cv.getContext('2d'); let W=dial.clientWidth, H=dial.clientHeight-56; cv.width=W*2; cv.height=H*2; cv.style.width=W+'px'; cv.style.height=H+'px'; ctx.scale(2,2);
const BANDS=[['Your own pages',0,.36],['Guides and travel press',.36,.56],['Tech and startup press',.56,.80],['Stages and conferences',.80,1]];
BANDS.forEach(([n,a,b])=>{const e=el('div','band',n);e.style.left=a*100+'%';e.style.width=(b-a)*100+'%';$('#bands').appendChild(e)});
const S=DATA.sources, P=DATA.places;
const ST=[...S.slice(0,5).map((s,i)=>({...s,x:.05+i*.065,amp:.9,label:s.path.replace('aloya.cy','')||'aloya.cy'})),
  {...S[5],x:.41,amp:.55,label:'lumo.to'},{...S[6],x:.50,amp:.5,label:'tourism.com.de'},
  {...P[0],x:.63,amp:.85,label:'HackerNoon',place:1,q:P[0].why,path:P[0].d},{...P[1],x:.73,amp:.5,label:'Sifted',place:1,q:P[1].why,path:P[1].d},
  {...P[2],x:.84,amp:.15,label:P[2].name,place:1,locked:1},{...P[3],x:.905,amp:.15,label:P[3].name,place:1,locked:1},{...P[4],x:.965,amp:.15,label:'Smart Mobility',place:1,locked:1}];
ST.forEach(s=>{s.e=el('div','st'+(s.place?' place':'')+(s.locked?' locked':''),s.label);s.e.style.left=s.x*100+'%';dial.appendChild(s.e)});
let pos=0, target=0, amp=0, ampT=.05, t=0, free=false, found=new Set();
function draw(){ t+=.06; ctx.clearRect(0,0,W,H);
  ctx.strokeStyle='#3a3a3a';ctx.lineWidth=1; for(let i=0;i<=120;i++){const x=i/120*W;ctx.beginPath();ctx.moveTo(x,H);ctx.lineTo(x,H-(i%10==0?18:i%5==0?11:6));ctx.stroke()}
  const near=ST.reduce((b,s)=>Math.abs(s.x-pos)<Math.abs(b.x-pos)?s:b); const d=Math.abs(near.x-pos);
  ampT = d<.012 ? near.amp : .04; amp+=(ampT-amp)*.08;
  ctx.strokeStyle= d<.012 && near.place && !near.locked ? '#E8201B' : '#F5F3EF'; ctx.lineWidth=1.5; ctx.beginPath();
  const mid=H*.46;
  for(let x=0;x<=W;x+=2){ const k=x/W; const env=Math.exp(-Math.pow((k-pos)*7,2));
    const clean=Math.sin(x*.045+t*3)*amp*env; const noise=(Math.sin(x*1.7+t*13)*Math.sin(x*.31-t*7))*(.07+ (near.locked&&d<.012?.35:0))*env;
    const y=mid-(clean+noise)*H*.36 - Math.sin(x*.9+t*20)*1.2; x?ctx.lineTo(x,y):ctx.moveTo(x,y)}
  ctx.stroke();
  pos+=(target-pos)*(free?.25:.06); $('#needle').style.left=(pos*W-1)+'px'; $('#freq').textContent=(87.5+pos*20.5).toFixed(1)+'  '+(d<.012?near.label.toUpperCase():'SCAN');
  ST.forEach(s=>s.e.classList.toggle('on',found.has(s)&&Math.abs(s.x-pos)<.03));
  if(free && d<.012 && found.has(near) && cur!==near) show(near,false);
  requestAnimationFrame(draw)}
draw();
let cur=null;
async function show(s,typing=true){cur=s; $('#nl').textContent=s.place?(s.locked?'Locked place':'Place that could feature you'):(s.kind==='own'?'In your own words':'Already wrote about you');
  $('#ns').textContent=s.fit||''; const q=$('#q'); const text=s.locked?'Save this scan to open this place.':(s.place?s.q:'\u201c'+s.q+'\u201d');
  $('#qs').innerHTML=s.locked?'':`${fav(s.d)}${s.path||s.d}`;
  if(!typing||RM){q.textContent=text;return} q.innerHTML='<span></span><i class="c"></i>'; const sp=q.firstChild; await type(sp,text,13); q.querySelector('.c')?.remove()}
function clip(s){const c=el('div','clip',`<b>${fav(s.d)}${s.label}</b>${(s.q||'').slice(0,64)}\u2026`);c.onclick=()=>{target=s.x;show(s,false)};$('#strip').prepend(c)}
async function tune(s,hold){target=s.x; await sleep(RM?0:Math.abs(s.x-pos)*2600+500); const seen=found.has(s); found.add(s); await show(s); if(!s.locked&&!seen)clip(s); await sleep(hold)}
(async()=>{clock();
  for(let i=0;i<5;i++) await tune(ST[i],500);
  $('#phase').textContent='Searching'; for(let i=5;i<7;i++) await tune(ST[i],700);
  $('#phase').textContent='Matching';
  for(let i=7;i<ST.length;i++){const s=ST[i]; await tune(s,s.locked?150:500); $('#places').insertAdjacentHTML('beforeend',`<div class="pl${s.locked?' locked':''}"><span>${fav(s.d)}<b>${s.label}</b></span><span>${s.fit}</span></div>`)}
  await tune(ST[7],0); $('#nl').textContent='First move'; $('#ns').textContent='HackerNoon';
  const q=$('#q'); q.innerHTML='<span></span>'; await type(q.firstChild,DATA.pitch.split('. ').slice(0,2).join('. ')+'.',8); $('#qs').innerHTML=`${fav('hackernoon.com')}Pitch opening, drafted from your own pages`;
  clockOn=false; $('#phase').textContent='Ready'; $('#sub').textContent='Done. Drag the red needle to revisit any find.'; $('#go').classList.add('on'); free=true;
})();
let dn=false; dial.addEventListener('pointerdown',e=>{if(!free)return;dn=true;mv(e)}); addEventListener('pointermove',e=>dn&&mv(e)); addEventListener('pointerup',()=>dn=false);
function mv(e){const r=dial.getBoundingClientRect();target=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))}
'''
    return 'Tuning', css, body, js
