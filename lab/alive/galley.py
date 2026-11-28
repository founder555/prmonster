"""GALLEY: the press brief typesets itself while an editor's red pen fact-checks it live."""
def parts():
    css = '''
body{background:#F5F3EF;color:#111}
.app{display:grid;grid-template-columns:250px 620px 250px;gap:44px;justify-content:center;height:calc(100vh - 56px);padding:8px 0 28px}
.rail h4,.marg h4{font-size:13px;font-weight:600;padding-bottom:10px;border-bottom:1px solid #111}
.src{padding:11px 0 10px;border-bottom:1px solid #d9d3c7;font-size:14px;position:relative;transition:color .3s;cursor:default}
.src .n{display:inline-block;width:20px;font-family:'IBM Plex Mono',monospace;font-size:12px;color:#8a857c}
.src .st{display:block;font-size:12.5px;color:#8a857c;margin:4px 0 0 20px}
.src .fill{position:absolute;left:0;bottom:-1px;height:1px;width:0;background:#111;transition:width 1.4s linear}
.src.wait{color:#b5afa4} .src.hot{background:#EDE9E1}
.src.reading .st{color:#E8201B}
.sheet{background:#fff;border:1px solid #111;padding:34px 40px 30px;position:relative;overflow:hidden;display:flex;flex-direction:column}
.kick{font-size:13px;color:#555;display:flex;justify-content:space-between;padding-bottom:16px}
h1{font-family:'Newsreader',serif;font-weight:600;font-size:34px;line-height:1.1;letter-spacing:-.01em;min-height:38px;position:relative}
.p{font-family:'Newsreader',serif;font-size:17.5px;line-height:1.5;margin-top:12px;position:relative}
.sec{font-size:13px;font-weight:600;margin-top:20px;padding-bottom:6px;border-bottom:1px solid #111;opacity:0;transition:opacity .4s}
.sec.on{opacity:1}
.li{font-size:15.5px;line-height:1.45;padding:7px 0;border-bottom:1px solid #eee;display:flex;justify-content:space-between;gap:16px}
.li b{font-weight:600}
sup{font-family:'IBM Plex Mono',monospace;font-size:10px;color:#E8201B;cursor:pointer;margin-left:2px}
.cut{position:relative;color:#8a857c}
.cut::after{content:'';position:absolute;left:0;top:52%;height:2px;background:#E8201B;width:0;transition:width .7s cubic-bezier(.6,0,.2,1)}
.cut.struck::after{width:100%}
.caret{display:inline-block;width:2px;height:1em;background:#E8201B;vertical-align:-2px;margin-left:1px;animation:bl .9s steps(1) infinite}
@keyframes bl{50%{opacity:0}}
.locked{filter:blur(4px);user-select:none}
.end{margin-top:auto;padding-top:16px;display:flex;align-items:center;gap:22px;opacity:0;transform:translateY(8px);transition:all .5s}
.end.on{opacity:1;transform:none}
.marg{position:relative}
.note{position:absolute;left:0;right:0;font-family:'Instrument Serif',serif;font-style:italic;font-size:19px;line-height:1.25;color:#E8201B;opacity:0;transform:translateX(-10px);transition:all .45s}
.note.on{opacity:1;transform:none}
.note::before{content:'';position:absolute;left:-44px;top:.65em;width:36px;height:1px;background:#E8201B}
.quote{position:absolute;left:0;right:0;bottom:0;font-family:'Newsreader',serif;font-size:16px;line-height:1.45;border-top:1px solid #111;padding-top:10px;opacity:0;transition:opacity .25s}
.quote.on{opacity:1} .quote small{display:block;font-family:'Instrument Sans';font-size:12.5px;color:#555;margin-top:6px}
.hint{font-size:12.5px;color:#8a857c;margin-top:8px}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
'''
    body = '''<div class="bar"><span class="wm">PRmonster<span style="color:#E8201B">.</span></span>
<span class="mono" style="font-size:13px"><span id="phase">Reading</span> &nbsp;aloya.cy &nbsp;<span id="clock">0:00</span> &nbsp;<button class="replay" onclick="location.reload()">Replay</button></span></div>
<div class="app"><div class="rail"><h4>Sources read</h4><div id="srcs"></div><p class="hint">Every line in the brief points back here.</p></div>
<div class="sheet" id="sheet"><div class="kick"><span>Press brief</span><span>Aloya CY, Nicosia</span></div>
<h1 id="h1"></h1><p class="p" id="stand"></p><p class="p cut" id="bad" style="display:none"></p>
<div class="sec" id="s-ang">Three angles</div><div id="ang"></div>
<div class="sec" id="s-pl">Send it first to</div><div id="pl"></div>
<div class="sec" id="s-pi">Opening of your first pitch</div><p class="p" id="pitch" style="font-size:16px;margin-top:8px"></p>
<div class="end" id="end"><button class="cta">Approve the HackerNoon pitch</button><button class="lnk">Save this brief</button></div></div>
<div class="marg" id="marg"><h4>Editor\u2019s notes</h4><div class="quote" id="quote"></div></div></div>'''
    js = r'''
const S=DATA.sources, srcBox=$('#srcs');
S.forEach(s=>{const r=el('div','src wait',`<span class="n">${s.id}</span>${fav(s.d)}${s.path}<span class="st">Queued</span><i class="fill"></i>`);r.id='s'+s.id;srcBox.appendChild(r)});
['hackernoon.com','sifted.eu'].forEach((d,i)=>{const r=el('div','src wait',`<span class="n">${8+i}</span>${fav(d)}${d}<span class="st">Queued</span><i class="fill"></i>`);r.id='s'+(8+i);srcBox.appendChild(r)});
async function read(id,status,ms=1400){const r=$('#s'+id);r.classList.remove('wait');r.classList.add('reading');r.querySelector('.st').textContent='Reading';
  r.querySelector('.fill').style.transitionDuration=(RM?0:ms)+'ms';r.querySelector('.fill').style.width='100%';await sleep(ms);r.classList.remove('reading');r.querySelector('.st').textContent=status}
const caret=el('span','caret');
async function write(node,text,sp){node.appendChild(caret);const t=el('span');node.insertBefore(t,caret);await type(t,text,sp);}
function noteAt(node,html,y){const n=el('div','note',html);const top=node.getBoundingClientRect().top-$('#marg').getBoundingClientRect().top+(y||0);n.style.top=top+'px';$('#marg').appendChild(n);requestAnimationFrame(()=>n.classList.add('on'));return n}
function sup(id){return `<sup data-s="${id}">${id}</sup>`}
document.addEventListener('mouseover',e=>{const s=e.target.closest('sup');document.querySelectorAll('.src').forEach(x=>x.classList.remove('hot'));const q=$('#quote');
  if(!s){q.classList.remove('on');return} const src=S.find(x=>x.id==s.dataset.s);$('#s'+src.id).classList.add('hot');
  q.innerHTML=`\u201c${src.q}\u201d<small>${fav(src.d)}${src.path}</small>`;q.classList.add('on')});
(async()=>{clock();
  const h1=$('#h1'); read(1,'Kept 1 line',1600); await sleep(700);
  await write(h1,'Aloya CY builds AI mobility software for Cyprus.',22);
  read(2,'Kept 2 lines',1500); await sleep(900);
  const st=$('#stand'); await write(st,'Cyprus has buses, coaches, scooters, bikes, shuttles and a traffic feed, but no one trustworthy way to use all of it.',14); st.insertAdjacentHTML('beforeend',sup(2));
  const bad=$('#bad'); bad.style.display='block'; await write(bad,'It is the leading transport app on the island.',18); caret.remove();
  await sleep(500); bad.classList.add('struck'); const cn=noteAt(bad,'No source says this. Cut.'); await sleep(1500); bad.style.display='none'; cn.remove();
  read(3,'Kept 1 line',1300); await sleep(1200);
  h1.classList.add('cut'); h1.classList.add('struck'); noteAt(h1,'Too general. Lead with the rider.'); await sleep(1100);
  h1.classList.remove('cut','struck'); h1.innerHTML=''; await write(h1,'Every bus in Cyprus, on one screen.',26); h1.insertAdjacentHTML('beforeend',sup(3)); caret.remove();
  $('#s-ang').classList.add('on'); read(4,'Kept 1 line',1100);
  const A=[['One bilingual map for every operator, bike and scooter.',3],['Honest live times: when it doesn\u2019t know, it says so.',3],['Free in the browser, with no account to set up.',5]];
  for(const [t,id] of A){const li=el('div','li');$('#ang').appendChild(li);const sp=el('span');li.appendChild(sp);await write(sp,t,12);caret.remove();sp.insertAdjacentHTML('beforeend',sup(id)); if(id==5)read(5,'Kept 1 line',900)}
  read(6,'1 mention kept',1200); await sleep(600); read(7,'1 mention kept',1200);
  const pr=el('div','li');$('#ang').appendChild(pr);const ps=el('span');pr.appendChild(ps);await write(ps,'Already in print: Lumo\u2019s Cyprus guide and a Spanish travel site.',12);caret.remove();ps.insertAdjacentHTML('beforeend',sup(6)+sup(7));
  noteAt(pr,'Proof people already trust it. Keep.'); await sleep(1100);
  $('#phase').textContent='Matching'; $('#s-pl').classList.add('on'); read(8,'Good fit',1300); read(9,'Stretch',1600);
  for(const p of DATA.places){const li=el('div','li'+(p.locked?' locked':''),`<span>${fav(p.d)}<b>${p.name}</b> \u2014 ${p.why}</span><span>${p.fit}</span>`);$('#pl').appendChild(li);await sleep(p.locked?250:700)}
  noteAt($('#pl'),'Three more open when you save this brief.',112);
  $('#phase').textContent='Drafting'; $('#s-pi').classList.add('on'); await sleep(400);
  await write($('#pitch'),DATA.pitch.split('. ').slice(0,2).join('. ')+'.',10); caret.remove();
  noteAt($('#pitch'),'Your words only. Nothing sends without you.');
  clockOn=false; $('#phase').textContent='Ready'; $('#end').classList.add('on');
})();
'''
    return 'Galley', css, body, js
