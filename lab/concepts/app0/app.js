/* PRmonster app Phase 0 concepts (LAB ONLY). D = real Aloya data, C = concept letter, IC = icons. No network calls. */
(function(){
const $=s=>document.querySelector(s);
const E=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ic=(n,c)=>IC[n].replace('<svg','<svg class="i '+(c||'')+'" aria-hidden="true" focusable="false"');
const fav=d=>`<span class="fav" aria-hidden="true"><img alt="" src="https://www.google.com/s2/favicons?sz=64&domain=${E(d)}"></span>`;
const SIM='<span class="sim">Simulated</span>';
const wh=(a,w)=>w==='Simulated'?E(a):`${E(a)} · ${E(w)}`;
const NAMES={a:'One card',b:'Split view',c:'Side by side'};
const DEST=[['today','Today','house'],['review','Review','list-checks'],['out','Out the door','send'],['results','Results','badge-check'],['brief','Brief','file-text'],['you','You','circle-user-round']];
const qs=new URLSearchParams(location.search);
const S={dec:{},edits:{},skipWhy:{},open:{},step:+(qs.get('step')??3),tstep:+(qs.get('t')??7),tsel:null,ver:null};
const items=()=>D.items;
const pending=()=>items().filter(i=>!S.dec[i.id]);

/* ---------- shell ---------- */
function tabsFor(){
  if(C==='b')return [DEST[0],DEST[1],DEST[2],DEST[3],['more','More','ellipsis']];
  if(C==='c')return [DEST[0],DEST[1],DEST[2],DEST[3],DEST[4]];
  return DEST;
}
function route(){const h=(location.hash||'#review').slice(1).split('/');return {v:h[0]||'review',id:h[1]||null}}
function shell(){
  const r=route();
  const cur=v=>v===r.v?' aria-current="page"':'';
  const t=tabsFor();
  const youBtn=C==='c'?`<a class="iconbtn" href="#you" aria-label="You"${cur('you')}>${ic('circle-user-round')}</a>`:'';
  const back=(r.id&&(r.v==='review'||r.v==='out'))?`<a class="back" href="#${r.v}">${ic('chevron','sm')}${r.v==='review'?'Review':'Out the door'}</a>`:`<img src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster">`;
  return `<div class="app">
<aside class="side" aria-label="PRmonster"><img class="logo" src="/a/prmonster-logo-transparent-onlight-1200.webp" width="1200" height="198" alt="PRmonster">
<nav aria-label="Main">${DEST.map(([k,l,i])=>`<a href="#${k}"${cur(k)}>${ic(i,'sm')}<span>${l}</span></a>`).join('')}</nav>
<div class="who"><b>${E(D.subject.name)}</b>${E(D.subject.site)} · ${E(D.subject.plan)}</div></aside>
<header class="top"><div class="row">${back}${youBtn}</div></header>
<main id="view" tabindex="-1"></main>
<nav class="tabs" aria-label="Main" style="--n:${t.length}">${t.map(([k,l,i])=>k==='more'?`<button type="button" id="more"${(r.v==='brief'||r.v==='you')?' aria-current="page"':''}>${ic(i)}<span>${l}</span></button>`:`<a href="#${k}"${cur(k)}>${ic(i)}<span>${l}</span></a>`).join('')}</nav>
</div><dialog class="sheet" id="sheet" aria-labelledby="sh-t"></dialog>`;
}
function labbar(extra){return `<div class="labbar" role="note"><span><b>Lab</b> · Concept ${C.toUpperCase()}: ${NAMES[C]} · real Aloya data</span><span>Steps tagged Simulated did not happen.</span>${extra||''}</div>`}

/* ---------- sheet ---------- */
function sheet(title,body,onopen){
  const d=$('#sheet');
  d.innerHTML=`<div class="in"><div class="grab" aria-hidden="true"></div><div class="hd"><h2 id="sh-t">${title}</h2><button class="iconbtn" type="button" data-close aria-label="Close">${ic('x')}</button></div>${body}</div>`;
  d.querySelector('[data-close]').onclick=()=>d.close();
  d.onclick=e=>{if(e.target===d)d.close()};
  d.showModal(); if(onopen)onopen(d);
}

/* ---------- review: shared bits ---------- */
const src=(it,n)=>it.sources.find(s=>s.n===n);
const srcLabel=s=>s.own?`Your words · ${E(s.dom)}`:`${E(s.label)} · ${E(s.dom)}`;
const qbox=s=>`<div class="qbox"><span class="src">${srcLabel(s)} <a href="${E(s.url)}" target="_blank" rel="noopener" aria-label="Open source">${ic('arrow-up-right','sm')}</a></span><q>${E(s.quote)}</q></div>`;
function verb(it){return {directory_listing:'Approve listing',program_application:'Approve answers',journalist_email:'Approve email',submission:'Approve form'}[it.kind]}
function gapsLeft(it){const e=S.edits[it.id];if(!e)return it.gaps;return Object.values(e).join(' ').match(/\[[^\]]*\]/g)?.length||0}
function partText(p){return p.paras.map(para=>para.map(l=>l.k==='gap'?`[${l.t}]`:l.t).join(' ')).join('\n\n')}
function lineHTML(it,l,mode){
  if(l.k==='gap')return `<mark class="gap">Needs your words: ${E(l.t)}</mark>`;
  if(!l.refs.length)return E(l.t);
  const sup=`<sup>${l.refs.join(',')}</sup>`;
  return `<span class="ln" role="button" tabindex="0" data-it="${it.id}" data-refs="${l.refs.join(',')}" aria-label="${E(l.t)}. Show sources">${E(l.t)}</span>${sup}`;
}
function editedPart(it,p){
  const t=S.edits[it.id]&&S.edits[it.id][p.key];
  if(t==null)return null;
  return `<div class="part"><span class="lab-t">${E(p.label)} · your edit, checked again before it goes out</span>${t.split(/\n\n+/).map(x=>`<p>${E(x).replace(/\[([^\]]*)\]/g,'<mark class="gap">Needs your words: $1</mark>')}</p>`).join('')}</div>`;
}
function partsHTML(it,mode){
  let h='';
  if(it.subject)h+=`<div class="part"><span class="lab-t">Subject</span><p>${it.subject.map(l=>lineHTML(it,l,mode)).join(' ')}</p></div>`;
  if(it.fields){
    h+=`<ul class="fields" aria-label="Fields we fill">${it.fields.filter(f=>f.state==='fill').map(f=>`<li><span>${E(f.label)}</span><b>${E(f.value)}</b><em>from ${E(f.src.toLowerCase().replace(/^your /,'your '))}</em></li>`).join('')}</ul>`;
  }
  for(const p of it.parts){
    const ed=editedPart(it,p); if(ed){h+=ed;continue}
    h+=`<div class="part"><span class="lab-t">${E(p.label)}${p.sim?' · reused from the TechIsland draft '+SIM:''}</span>${p.paras.map(para=>`<p>${para.map(l=>lineHTML(it,l,mode)).join(' ')}</p>`).join('')}</div>`;
  }
  if(it.stop)h+=`<div class="stop"><b>${E(it.stop.title)}</b>${E(it.stop.text)}</div>`;
  if(it.optional_empty&&it.optional_empty.length)h+=`<p class="meta" style="margin-top:16px">Left empty because they are optional: ${it.optional_empty.map(E).join(', ')}.</p>`;
  return h;
}
function checksHTML(it){
  if(!it.checks.length)return '';
  return `<details class="chk"><summary>Fact check: ${it.checks.length} line${it.checks.length>1?'s':''} reworded to match the sources</summary><ul>${it.checks.map(c=>`<li><span class="was">${E(c.was)}</span>${E(c.why)}<br>Now: ${E(c.now)}</li>`).join('')}</ul></details>`;
}
function headHTML(it,tag){
  return `<header class="place">${fav(it.dom)}<div class="nm"><${tag||'h2'}>${E(it.place)}</${tag||'h2'}><a href="${E(it.url)}" target="_blank" rel="noopener">${E(it.dom)}</a></div><span class="pill">${E(it.type)}</span></header>`+(it.why?`<p class="why">${E(it.why)}</p>`:'')+(it.kind==='journalist_email'?`<p class="meta" style="margin-top:8px">Lab: whether we send cold pitches at launch is still open.</p>`:'')+(it.read_at?`<p class="why">We read this form on ${E(it.read_at)} and filled it in our test browser. Nothing was submitted.</p>`:'');
}
function actions(it,cls){
  const g=gapsLeft(it);
  const pri=g?`<button class="btn pri" type="button" data-act="edit" data-id="${it.id}">Add your words</button>`:`<button class="btn pri" type="button" data-act="approve" data-id="${it.id}">${verb(it)}</button>`;
  return `<div class="actrow ${cls||'actbar'}">${pri}${g?'':`<button class="btn sec" type="button" data-act="edit" data-id="${it.id}">Edit</button>`}<button class="btn ghost" type="button" data-act="skip" data-id="${it.id}">Skip</button></div>`;
}
function doneNote(){
  const last=Object.entries(S.dec).pop(); if(!last)return '';
  const it=items().find(i=>i.id===last[0]);
  return `<div class="done" role="status">${last[1]==='approved'?`Approved: ${E(it.place)}. Lab only, nothing was sent.`:`Skipped: ${E(it.place)}. We will not bring it back unless something changes.`}</div>`;
}
function emptyReview(){return `<div class="card empty"><h2>Nothing needs you right now.</h2><p class="meta" style="margin-top:8px">New drafts and plans show up here first.</p></div>`}

/* concept A: one card at a time, sources open under the line */
function reviewA(){
  const p=pending(), it=p[0];
  let h=`<div class="col">${labbar()}<h1>Review</h1><p class="meta" style="margin-bottom:24px">${p.length?`${items().length-p.length+1} of ${items().length} · one at a time`:'All done'}</p>${doneNote()}`;
  if(!it)return h+emptyReview()+'</div>';
  h+=`<article class="card" aria-label="${E(it.place)}">${headHTML(it)}${partsHTML(it,'a')}${checksHTML(it)}<p class="meta" style="margin-top:16px">Tap a line to see where it comes from.</p></article>${actions(it)}</div>`;
  return h;
}
/* concept B: queue list + card with a sources margin */
function reviewB(){
  const r=route(), wide=matchMedia('(min-width:900px)').matches, p=pending();
  const list=`<ul class="rows" aria-label="Waiting for you">${items().map(i=>`<li><a class="r" href="#review/${i.id}"${(r.id||p[0]?.id)===i.id&&wide?' aria-current="true"':''}>${fav(i.dom)}<span class="tx"><b>${E(i.place)}</b><span>${E(i.type)} · ${S.dec[i.id]==='approved'?'Approved':S.dec[i.id]==='skipped'?'Skipped':'Waiting for you'}</span></span></a></li>`).join('')}</ul>`;
  const id=r.id||(wide?(p[0]?.id||items()[0].id):null);
  const it=items().find(i=>i.id===id);
  const card=it?`<article class="card" aria-label="${E(it.place)}">${headHTML(it)}<div class="bgrid"><div>${partsHTML(it,'b')}${checksHTML(it)}</div><aside class="margin" aria-label="Sources"><span class="lab-t">Sources</span><ol>${it.sources.map(s=>`<li data-n="${s.n}"><span class="n">${s.n}</span><div><span class="meta">${srcLabel(s)}</span><q>${E(s.quote)}</q></div></li>`).join('')}</ol></aside></div></article>${S.dec[it.id]?`<p class="done" style="margin-top:16px">${S.dec[it.id]==='approved'?'Approved. Lab only, nothing was sent.':'Skipped.'}</p>`:actions(it)}`:'';
  if(!wide&&!r.id)return `${labbar()}<h1>Review</h1><p class="meta" style="margin-bottom:16px">${p.length} waiting for your yes</p>${doneNote()}${list}`;
  if(!wide)return `${labbar()}${card}`;
  return `${labbar()}<h1>Review</h1><p class="meta" style="margin-bottom:24px">${p.length} waiting for your yes</p><div class="split"><div class="lcol">${list}</div><div class="rcol">${card}</div></div>`;
}
/* concept C: every line next to what its source says */
function pairRow(it,l){
  if(l.k==='gap')return `<div class="pair"><p class="mine"><mark class="gap">${E(l.t)}</mark></p><div class="theirs"><span class="meta">Needs your words. We do not guess here.</span></div></div>`;
  const chk=it.checks.find(c=>c.now===l.t);
  const right=l.refs.length?l.refs.map(n=>{const s=src(it,n);return `<div class="q1"><span class="meta">${srcLabel(s)}</span><q>${E(s.quote)}</q></div>`}).join(''):`<span class="meta">Joining words. No facts in this line.</span>`;
  return `<div class="pair"><p class="mine">${E(l.t)}${chk?`<span class="meta rw">Reworded to match the source. It said: ${E(chk.was)}</span>`:''}</p><div class="theirs">${right}</div></div>`;
}
function reviewC(){
  const p=pending(), it=p[0];
  let h=`${labbar()}<h1>Review</h1><p class="meta" style="margin-bottom:24px">${p.length?`${p.length} waiting for your yes. Next: ${E(it.place)}`:'All done'}</p>${doneNote()}`;
  if(!it)return h+emptyReview();
  let body=`<div class="phead" aria-hidden="true"><span class="lab-t">What we wrote</span><span class="lab-t">What your sources say</span></div>`;
  if(it.fields)body+=`<ul class="fields" aria-label="Fields we fill">${it.fields.filter(f=>f.state==='fill').map(f=>`<li><span>${E(f.label)}</span><b>${E(f.value)}</b><em>from ${E(f.src.toLowerCase())}</em></li>`).join('')}</ul>`;
  if(it.subject)body+=`<div class="pgroup"><span class="lab-t">Subject</span>${it.subject.map(l=>pairRow(it,l)).join('')}</div>`;
  for(const pt of it.parts){
    const ed=editedPart(it,pt); if(ed){body+=ed;continue}
    body+=`<div class="pgroup"><span class="lab-t">${E(pt.label)}${pt.sim?' · reused from the TechIsland draft '+SIM:''}</span>${pt.paras.flat().map(l=>pairRow(it,l)).join('')}</div>`;
  }
  if(it.stop)body+=`<div class="stop"><b>${E(it.stop.title)}</b>${E(it.stop.text)}</div>`;
  return h+`<article class="card wide" aria-label="${E(it.place)}">${headHTML(it)}${body}</article>${actions(it)}`;
}

/* ---------- brief ---------- */
function briefAt(step){
  const b=JSON.parse(JSON.stringify(D.brief)); b.changes=[];
  D.updates.slice(0,step).forEach((u,i)=>{
    const ch={...u,i,before:{}};
    if(u.add_place)b.places=[u.add_place,...b.places];
    if(u.next){ch.before.next=b.next.action;b.next=u.next}
    if(u.score){const d=b.dims.find(x=>x.key===u.score.dim),c=d.checks.find(x=>x.id===u.score.check);ch.before.total=b.total;d.score+=u.score.pts-c.pts;c.pts=u.score.pts;c.passed=true;b.total=u.score.total}
    if(u.holding_replace){ch.before.holding=b.holding[u.holding_replace.idx].issue;b.holding[u.holding_replace.idx]={...b.holding[u.holding_replace.idx],...u.holding_replace}}
    if(u.headline){ch.before.headline=b.headline;b.headline=u.headline}
    b.changes.push(ch);
  });
  b.version=6+b.changes.filter(c=>c.v).length;
  return b;
}
const chLine=(c,extra)=>`<p class="changed" role="status"><b>What changed:</b> ${E(c.line)}${extra||''}<span class="meta">${wh(c.cause,c.when)} ${c.sim?SIM:''}</span></p>`;
function bsecs(b,place){ // place(sectionKey) -> html inserted after the section
  const P=k=>place?place(k):'';
  const dims=b.dims.map(d=>`<li><details><summary><span>${E(d.name)}</span><span>${d.score} of ${d.max}</span></summary><ul class="chks">${d.checks.map(c=>`<li><span>${E(c.label)}</span><span>${c.pts} of ${c.max}</span></li>`).join('')}</ul></details><div class="bar" aria-hidden="true"><i style="width:${Math.round(d.score/d.max*100)}%"></i></div></li>`).join('');
  const openQ=b.questions.filter(q=>q.state==='open');
  return `<section class="bsec" data-sec="score" aria-labelledby="s-score"><h2 id="s-score">${E(b.headline)}</h2><p style="margin-top:8px;color:var(--body)">${E(b.summary)}</p><p class="score"><b>${b.total}</b><span class="meta">of 100</span></p><p class="meta">${E(b.note)}</p><ul class="dims">${dims}</ul>${P('score')}</section>
<section class="bsec" data-sec="next" aria-labelledby="s-next"><h3 id="s-next">Your next move</h3><p>${E(b.next.action)}</p><p class="meta" style="margin-top:4px">${E(b.next.why)}</p>${P('next')}</section>
<section class="bsec" data-sec="holding" aria-labelledby="s-hold"><h3 id="s-hold">What holds you back</h3><ul class="blist">${b.holding.map(h=>`<li><b>${E(h.issue)}</b><p class="meta">${E(h.why)}</p><p style="margin-top:4px">${E(h.fix)}</p></li>`).join('')}</ul>${P('holding')}</section>
<section class="bsec" data-sec="stories"><h3>Angles a reporter could take</h3><ul class="blist">${b.stories.map(s=>`<li><b>${E(s.title)}</b><p class="meta">${E(s.angle)}</p><p style="margin-top:4px">${E(s.now)}</p></li>`).join('')}</ul></section>
<section class="bsec" data-sec="places"><h3>Where you fit</h3><ul class="blist">${b.places.map(p=>`<li><b>${E(p.name)}</b><p class="meta">${E(p.why)}</p><p class="meta"><a href="${E(p.url)}" target="_blank" rel="noopener">${E(p.dom)}</a>${p.cost?' · '+E(p.cost):''}</p></li>`).join('')}</ul>${P('places')}</section>
<section class="bsec" data-sec="questions" id="questions"><h3>Questions for you</h3><ul class="blist">${openQ.map(q=>`<li><p>${E(q.q)}</p><p class="meta" style="margin-top:4px">${E(q.why)}</p></li>`).join('')}</ul></section>
<section class="bsec" data-sec="evidence"><h3>What we verified</h3><ul class="blist">${b.evidence.map(e=>`<li><p>${E(e.claim)}</p><p class="meta"><a href="${E(e.url)}" target="_blank" rel="noopener">${E(e.dom)}</a></p></li>`).join('')}</ul></section>
<section class="bsec" data-sec="coverage"><h3>Coverage</h3><p class="meta">Nothing verified yet. An empty section means nothing was verified in this pass, not that nothing exists.</p>${P('none')}</section>
<p class="meta" style="padding-top:16px">${E(b.disclaimers[0])}</p>`;
}
function replayBar(){return `<span>Update ${S.step} of ${D.updates.length}</span><button type="button" data-lab="next"${S.step>=D.updates.length?' disabled':''}>Play next update</button><button type="button" data-lab="reset">Start again</button>`}
function briefHead(b){const oq=b.questions.filter(q=>q.state==='open').length;return `<h1>Brief</h1><p class="meta" style="margin-bottom:16px">${E(D.subject.name)} · version ${b.version} · nothing hidden</p>`}
function briefCTA(b){const oq=b.questions.filter(q=>q.state==='open').length;return `<div class="actrow actbar"><button class="btn pri" type="button" data-act="answer">Answer a question</button><span class="meta">${oq} open</span></div>`}
function briefA(){ // latest change pinned at top, changed section flashes
  const b=briefAt(S.step), last=b.changes[b.changes.length-1];
  const earlier=b.changes.slice(0,-1).reverse();
  return `<div class="col">${labbar(replayBar())}${briefHead(b)}${last?chLine(last):`<p class="meta">No updates yet. Each update adds a line here.</p>`}${earlier.length?`<details class="chk"><summary>Earlier updates (${earlier.length})</summary><ul>${earlier.map(c=>`<li>${E(c.line)}<br><span class="meta">${wh(c.cause,c.when)}</span></li>`).join('')}</ul></details>`:''}<div class="brief" data-flash="${last?last.section||'':''}">${bsecs(b)}</div>${briefCTA(b)}</div>`;
}
function briefB(){ // each change line sits right after the section it changed, with what it replaced
  const b=briefAt(S.step);
  const place=k=>b.changes.filter(c=>(c.section||'none')===k).map(c=>{
    let ex='';
    if(c.before.next)ex+=`<span class="meta">Was: <span class="old">${E(c.before.next)}</span></span>`;
    if(c.before.total!=null)ex+=`<span class="meta">Was: <span class="old">${c.before.total} of 100</span></span>`;
    if(c.before.headline)ex+=`<span class="meta">Headline was: <span class="old">${E(c.before.headline)}</span></span>`;
    return chLine(c,ex);
  }).join('');
  return `<div class="bwrap">${labbar(replayBar())}<div class="col">${briefHead(b)}${b.changes.length?'':`<p class="meta">No updates yet.</p>`}<div class="brief">${bsecs(b,place)}</div>${briefCTA(b)}</div></div>`;
}
function briefC(){ // version log on top, pick a version to read it
  const sel=S.ver==null?S.step:S.ver; const b=briefAt(sel); const all=briefAt(S.step).changes;
  const log=all.slice().reverse().map(c=>`<li><button type="button" class="vrow${c.i+1===sel?' on':''}" data-ver="${c.i+1}" aria-pressed="${c.i+1===sel}"><span class="vn">${c.v?'Version '+c.v:'Check'}</span><span class="vl"><b>What changed:</b> ${E(c.line)}<span class="meta">${wh(c.cause,c.when)} ${c.sim?SIM:''}</span></span></button></li>`).join('');
  return `<div class="col">${labbar(replayBar())}${briefHead(b)}<ol class="vlog" aria-label="Updates, newest first">${log}<li><button type="button" class="vrow${sel===0?' on':''}" data-ver="0" aria-pressed="${sel===0}"><span class="vn">Version 6</span><span class="vl">Your brief as we wrote it after your scan.<span class="meta">Thu 26 Nov, 23:21</span></span></button></li></ol><div class="brief">${bsecs(b)}</div>${briefCTA(b)}</div>`;
}

/* ---------- out the door ---------- */
const T=D.timeline;
function tStatus(){const n=S.tstep;return n>=7?'Live, verified':n>=6?'Seen live':n>=5?'Submitted':n>=4?'Approved':'Waiting for you'}
function outList(cur){
  return `<ul class="rows" aria-label="Everything going out">${D.outbound.map(o=>`<li><a class="r" href="#out/${o.id}"${cur===o.id?' aria-current="true"':''}>${fav(o.dom)}<span class="tx"><b>${E(o.place)}</b><span>${E(o.type)} · ${o.id==='pwa'?tStatus():S.dec[o.id]==='approved'?'Approved':S.dec[o.id]==='skipped'?'Skipped':'In Review'}</span></span></a></li>`).join('')}</ul>`;
}
function draftMini(){const it=items().find(i=>i.id==='pwa');const p=it.parts[0];return `<div class="qbox"><span class="src">Short description</span><p style="margin-top:4px">${p.paras.flat().map(l=>E(l.t)+(l.refs.length?`<sup>${l.refs.join(',')}</sup>`:'')).join(' ')}</p><ol class="mini">${it.sources.map(s=>`<li>${s.n}. ${srcLabel(s)}</li>`).join('')}</ol></div>`}
function proofBtn(pf){return `<button type="button" class="thumb" data-proof="${pf.img}" aria-label="Open screenshot: ${E(pf.alt)}"><img src="${D.shots[pf.img]}" alt="${E(pf.alt)}" loading="lazy"></button>`}
const shown=()=>T.steps.slice(0,S.tstep);
function tlA(){ // vertical stepper
  return `<ol class="steps sa">${T.steps.map((s,i)=>{const on=i<S.tstep;return `<li class="${on?'on':'todo'}"><span class="dot" aria-hidden="true">${on?ic('check','sm'):''}</span><div><h3>${E(s.title)} ${s.sim&&on?SIM:''}</h3><p class="meta">${on?wh(s.who,s.when):'Not yet'}</p>${on?`<p style="margin-top:4px">${E(s.text)}</p>${s.draft?draftMini():''}${s.proof?proofBtn(s.proof):''}`:''}</div></li>`}).join('')}</ol>`;
}
function tlB(){ // track + one stage in detail
  const sel=S.tsel==null?S.tstep-1:S.tsel, s=T.steps[sel], on=sel<S.tstep;
  return `<div class="track" role="tablist" aria-label="Stages">${T.steps.map((x,i)=>`<button type="button" role="tab" class="seg${i<S.tstep?' on':''}${i===sel?' sel':''}" data-tsel="${i}" aria-selected="${i===sel}"><span class="bar"><i></i></span><span class="tl">${E(x.title)}</span></button>`).join('')}</div>
<div class="card tdet" role="tabpanel"><h2>${E(s.title)} ${s.sim&&on?SIM:''}</h2><p class="meta">${on?wh(s.who,s.when):'Not yet'}</p>${on?`<p style="margin-top:8px">${E(s.text)}</p>${s.draft?draftMini():''}${s.proof?proofBtn(s.proof):''}`:'<p style="margin-top:8px">This step has not happened yet.</p>'}</div>`;
}
function tlC(){ // receipts, newest first
  const done=shown().slice().reverse();
  const top=S.tstep>=7?`<div class="card res"><h2>Live on pwa.directory ${SIM}</h2><p class="meta">Listing you submitted · checked every week</p></div>`:'';
  return `${top}<ol class="receipts">${done.map(s=>`<li class="card"><div class="rh"><h3>${E(s.title)}</h3>${s.sim?SIM:''}</div><dl>${s.when==='Simulated'?'':`<div><dt>When</dt><dd>${E(s.when)}</dd></div>`}<div><dt>Done by</dt><dd>${E(s.who)}</dd></div><div><dt>What happened</dt><dd>${E(s.text)}</dd></div>${s.proof?`<div><dt>Proof</dt><dd>${proofBtn(s.proof)}</dd></div>`:''}${s.draft?`<div><dt>Text</dt><dd>${draftMini()}</dd></div>`:''}</dl></li>`).join('')}</ol>${S.tstep<7?`<p class="meta">Next: ${E(T.steps[S.tstep].title)}.</p>`:''}`;
}
function outView(){
  const r=route(), wide=matchMedia('(min-width:900px)').matches, id=r.id||(wide?'pwa':null);
  const tbar=`<span>Step ${S.tstep} of 7</span><button type="button" data-lab="tnext"${S.tstep>=7?' disabled':''}>Next step</button><button type="button" data-lab="treset">Back to the real steps</button>`;
  const detail=id==='pwa'?`<header class="place">${fav(T.dom)}<div class="nm"><h2>${E(T.place)}</h2><a href="${E(T.url)}" target="_blank" rel="noopener">${E(T.dom)}</a></div><span class="pill">${E(tStatus())}</span></header>${C==='a'?tlA():C==='b'?tlB():tlC()}${(C!=='c'&&S.tstep>=7)?`<div class="actrow"><a class="btn pri" href="#results">See it in Results</a></div>`:''}${C==='c'&&S.tstep>=7?`<div class="actrow"><a class="btn pri" href="#results">See it in Results</a></div>`:''}`:id?`<div class="card"><h2>${E(items().find(i=>i.id===id).place)}</h2><p class="meta" style="margin-top:8px">Still in Review. Its timeline starts when you approve it.</p><div class="actrow"><a class="btn pri" href="#review${C==='b'?'/'+id:''}">Open in Review</a></div></div>`:'';
  if(!wide&&!r.id)return `${labbar(tbar)}<h1>Out the door</h1><p class="meta" style="margin-bottom:16px">Everything we prepare or send for you, start to finish</p>${outList()}`;
  if(!wide)return `${labbar(tbar)}${detail}`;
  return `${labbar(tbar)}<h1>Out the door</h1><p class="meta" style="margin-bottom:24px">Everything we prepare or send for you, start to finish</p><div class="split"><div class="lcol">${outList(id)}</div><div class="rcol">${detail}</div></div>`;
}

/* ---------- other destinations (not part of this round) ---------- */
function today(){
  const p=pending();
  return `<div class="col">${labbar('<span>Today is not part of this round.</span>')}<h1>Today</h1><p class="meta" style="margin-bottom:24px">${E(D.subject.name)}</p><div class="card"><h2>${p.length?`${p.length} thing${p.length>1?'s':''} wait${p.length>1?'':'s'} for your yes`:'Nothing needs you right now.'}</h2>${p.length?`<ul class="blist" style="margin-top:8px">${p.slice(0,3).map(i=>`<li>${E(i.place)} <span class="meta">· ${E(i.type)}</span></li>`).join('')}</ul><div class="actrow"><a class="btn pri" href="#review">Review them</a></div>`:''}</div></div>`;
}
function results(){
  const live=S.tstep>=7;
  return `<div class="col">${labbar('<span>Results is not part of this round.</span>')}<h1>Results</h1>${live?`<div class="card" style="margin-top:16px"><header class="place">${fav('pwa.directory')}<div class="nm"><h2>PWA Directory</h2><span class="meta">Listing you submitted · seen live</span></div>${SIM}</header><p class="why">Rechecked every week. If it goes down, it says so here.</p><div class="actrow"><a class="btn sec" href="#out/pwa">How it happened</a></div></div>`:`<p class="meta" style="margin-top:8px">No results yet. Listings and coverage show up here once we can see them live.</p>`}</div>`;
}
function you(){
  return `<div class="col">${labbar('<span>You is not part of this round.</span>')}<h1>You</h1><div class="card" style="margin-top:16px"><h2>${E(D.subject.name)}</h2><p class="meta">${E(D.subject.site)} · ${E(D.subject.plan)} plan</p><div class="part"><span class="lab-t">Your words, used in every draft</span><ul class="blist">${D.voice.map(v=>`<li><p>${E(v.q)}</p><p class="meta"><a href="${E(v.src)}" target="_blank" rel="noopener">${E(v.dom)}</a></p></li>`).join('')}</ul></div></div></div>`;
}

/* ---------- render + events ---------- */
function render(focus){
  const r=route();
  document.body.innerHTML=shell();
  const v=$('#view');
  const views={today,review:C==='a'?reviewA:C==='b'?reviewB:reviewC,out:outView,results,brief:C==='a'?briefA:C==='b'?briefB:briefC,you,more:today};
  const wide=r.v==='out'||(r.v==='review'&&C!=='a');
  v.innerHTML=`<div class="pg${wide?' w':''}">${(views[r.v]||views.review)()}</div>`;
  v.classList.toggle('has-act',!!v.querySelector('.actbar'));
  document.title=({today:'Today',review:'Review',out:'Out the door',results:'Results',brief:'Brief',you:'You'}[r.v]||'Review')+' · PRmonster lab '+C.toUpperCase();
  const fl=v.querySelector('[data-flash]'); if(fl&&fl.dataset.flash&&S.flash){const s=v.querySelector(`[data-sec="${fl.dataset.flash}"]`);if(s){s.classList.add('hl')}S.flash=false}
  if(focus)v.focus({preventScroll:true});
  bind();
}
function decide(id,how){S.dec[id]=how;render(true);window.scrollTo(0,0)}
function bind(){
  document.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>{
    const a=b.dataset.act,id=b.dataset.id,it=items().find(i=>i.id===id);
    if(a==='approve')decide(id,'approved');
    if(a==='skip')sheet('Skip '+E(it.place)+'?',`<form id="skf">${['Not a fit for me','Something in it is wrong','Not now','Other'].map((r,i)=>`<label class="opt"><input type="radio" name="w" value="${r}"${i===0?' checked':''}>${r}</label>`).join('')}<div class="actrow"><button class="btn pri" type="submit">Skip this one</button></div></form>`,d=>{d.querySelector('#skf').onsubmit=e=>{e.preventDefault();S.skipWhy[id]=new FormData(e.target).get('w');d.close();decide(id,'skipped')}});
    if(a==='edit'){
      const ps=it.parts.concat(it.subject?[{key:'subject_line',label:'Subject',paras:[it.subject]}]:[]);
      sheet('Edit '+E(it.place),`<form id="edf">${ps.map(p=>`<label class="lab-t" for="e-${p.key}">${E(p.label)}</label><textarea id="e-${p.key}" name="${p.key}">${E((S.edits[id]&&S.edits[id][p.key])??partText(p))}</textarea>`).join('')}<p class="meta" style="margin-bottom:16px">Text in [brackets] is a gap for your words. When you save, we check your edit against your sources again, then it comes back for your yes. Lab only: nothing is checked here.</p><div class="actrow" style="margin-top:0"><button class="btn pri" type="submit">Save edit</button></div></form>`,d=>{d.querySelector('#edf').onsubmit=e=>{e.preventDefault();S.edits[id]=Object.fromEntries(new FormData(e.target));d.close();render()}});
    }
    if(a==='answer'){const q=D.brief.questions.find(x=>x.state==='open');sheet('A question for you',`<p>${E(q.q)}</p><p class="meta" style="margin:8px 0 16px">${E(q.why)}</p><label class="lab-t" for="qa">Your answer</label><textarea id="qa"></textarea><div class="actrow" style="margin-top:0"><button class="btn pri" type="button" data-close2>Send answer</button></div><p class="meta" style="margin-top:8px">Lab only: answers are not saved.</p>`,d=>{d.querySelector('[data-close2]').onclick=()=>d.close()})}
  });
  document.querySelectorAll('.ln').forEach(el=>{
    const go=()=>{
      const it=items().find(i=>i.id===el.dataset.it), refs=el.dataset.refs.split(',').map(Number);
      if(C==='a'){
        const p=el.closest('p'); const nx=p.nextElementSibling; const key=el.dataset.refs+el.textContent.slice(0,20);
        if(nx&&nx.classList.contains('qwrap')&&nx.dataset.k===key){nx.remove();el.classList.remove('on');el.setAttribute('aria-expanded','false');return}
        document.querySelectorAll('.qwrap').forEach(x=>x.remove());document.querySelectorAll('.ln.on').forEach(x=>{x.classList.remove('on');x.setAttribute('aria-expanded','false')});
        const w=document.createElement('div');w.className='qwrap';w.dataset.k=key;w.innerHTML=refs.map(n=>qbox(src(it,n))).join('');p.after(w);el.classList.add('on');el.setAttribute('aria-expanded','true');
      } else if(C==='b'){
        if(matchMedia('(min-width:900px)').matches){document.querySelectorAll('.margin li').forEach(li=>li.classList.toggle('on',refs.includes(+li.dataset.n)));document.querySelectorAll('.ln.on').forEach(x=>x.classList.remove('on'));el.classList.add('on');const f=document.querySelector('.margin li.on');if(f)f.scrollIntoView({block:'nearest'})}
        else sheet('Where this line comes from',`<p style="margin-bottom:16px">${E(el.textContent)}</p>${refs.map(n=>qbox(src(it,n))).join('')}`);
      }
    };
    el.onclick=go; el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}};
    if(C==='b')el.onmouseenter=()=>{if(matchMedia('(min-width:900px)').matches)go()};
  });
  document.querySelectorAll('[data-lab]').forEach(b=>b.onclick=()=>{
    const a=b.dataset.lab;
    if(a==='next'){S.step=Math.min(D.updates.length,S.step+1);S.ver=null;S.flash=true}
    if(a==='reset'){S.step=0;S.ver=null}
    if(a==='tnext'){S.tstep=Math.min(7,S.tstep+1);S.tsel=null}
    if(a==='treset'){S.tstep=3;S.tsel=null}
    render();
  });
  document.querySelectorAll('[data-ver]').forEach(b=>b.onclick=()=>{S.ver=+b.dataset.ver;render()});
  document.querySelectorAll('[data-tsel]').forEach(b=>b.onclick=()=>{S.tsel=+b.dataset.tsel;render()});
  document.querySelectorAll('[data-proof]').forEach(b=>b.onclick=()=>{const s=T.steps.find(x=>x.proof&&x.proof.img===b.dataset.proof);sheet(E(s.proof.cap),`<img src="${D.shots[s.proof.img]}" alt="${E(s.proof.alt)}"><p class="meta" style="margin-top:8px">Screenshot from our test browser. ${E(s.when)}.</p>`)});
  const m=$('#more'); if(m)m.onclick=()=>sheet('More',`<ul class="rows">${[DEST[4],DEST[5]].map(([k,l,i])=>`<li><a class="r" href="#${k}" data-close>${ic(i)}<span class="tx"><b>${l}</b></span></a></li>`).join('')}</ul>`,d=>d.querySelectorAll('a').forEach(a=>a.onclick=()=>d.close()));
}
addEventListener('hashchange',()=>{render(true);window.scrollTo(0,0)});
let w0=innerWidth>=900; addEventListener('resize',()=>{const w=innerWidth>=900;if(w!==w0){w0=w;render()}});
render();
})();
