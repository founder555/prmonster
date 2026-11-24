/** Minimal private result view: token stays in the URL fragment (never sent to servers, logs or referrers). */
export const scanPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Your scan · PRmonster</title>
<style>body{margin:0;font-family:Georgia,serif;color:#111;max-width:720px;margin:0 auto;padding:2rem 1rem}h1{font-weight:400}li{margin:.4rem 0}.k{color:#E8201B}small{color:#666}.tag{font-size:.75rem;color:#666;border:1px solid #ddd;padding:0 .35rem;margin-left:.35rem}h3{font-size:1rem;margin:.2rem 0}.box{background:#F5F3EF;padding:1rem 1.25rem;margin:1rem 0}.alt{border-left:3px solid #E8201B;padding:.25rem 1rem;margin:1rem 0}.rt{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem}#cl{margin-top:2.5rem;padding:1.25rem;background:#F5F3EF}#cl input{font:inherit;padding:.55rem;border:1px solid #ccc;width:60%}#cl button{font:inherit;background:#111;color:#fff;border:0;padding:.6rem 1rem;cursor:pointer}</style></head>
<body><h1>Your scan<span class="k">.</span></h1><p id="st">Loading…</p><ol id="ev"></ol><div id="br"></div><div id="cl" hidden></div>
<script>
const id=location.pathname.split('/').pop();const t=new URLSearchParams(location.hash.slice(1)).get('t');
const st=document.getElementById('st'),ev=document.getElementById('ev'),br=document.getElementById('br');
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
async function load(){const r=await fetch('/api/scans/'+id,{headers:{'x-scan-token':t||''}});if(!r.ok){st.textContent='This scan link is not valid or has expired.';return null}return r.json()}
function render(d){st.textContent=d.scan.state_reason||d.scan.state;ev.innerHTML=d.events.map(e=>'<li><small>'+esc(e.stage)+'</small> '+esc(e.message)+'</li>').join('');
if(d.brief){const s=d.brief.content.sections;const sec=(n,a)=>a&&a.length?'<h2>'+n+'</h2><ul>'+a.map(x=>'<li>'+esc(x.claim||x.name)+(x.label?'<span class="tag">'+esc(x.label)+'</span>':'')+(x.url?' <a rel="nofollow noopener" target="_blank" href="'+esc(x.url)+'">source</a>':'')+'</li>').join('')+'</ul>':'';
const g=d.brief.content.strategy||{};const all=[].concat(s.identity||[],s.coverage||[],s.presence||[],s.work||[],s.route_evidence||[],s.comparables||[]);const U={};all.forEach(x=>{if(x.url)U[x.evidence_id]=x.url});
const cite=ids=>(ids||[]).filter(i=>U[i]).slice(0,3).map((i,n)=>' <a rel="nofollow noopener" target="_blank" href="'+esc(U[i])+'">['+(n+1)+']</a>').join('');
let h='';
if(g.state==='needs_identity')h+='<div class="box"><h2>Is this you?</h2><p>We found more than one possible match, so we have not drawn conclusions yet. Run the scan again with your own website or a profile link.</p></div>';
h+=sec('Your work, understood',s.identity)+sec('Coverage found',s.coverage)+sec('Your own channels',s.presence)+sec('Your work',s.work);
if(g.directions&&g.directions.length){h+='<h2>Your strongest direction</h2>'+g.directions.map((x,i)=>'<div class="'+(i?'alt':'box')+'"><b>'+esc(x.headline)+'</b><p>'+esc(x.why)+cite(x.evidence_ids)+'</p><p><small>In your own words: '+esc(x.question)+'</small></p></div>').join('')}
if(g.destinations&&g.destinations.length){h+='<h2>Where it could belong</h2><ul>'+g.destinations.map(x=>'<li><a rel="nofollow noopener" target="_blank" href="'+esc(x.url)+'">'+esc(x.name)+'</a><span class="tag">'+esc(x.output_class)+'</span><br>'+esc(x.fit_reason)+cite(x.evidence_ids)+'<br><small>Still needed: '+esc(x.missing_proof)+'</small><br><small>Access: '+esc(x.access)+'</small><br><small>'+esc(x.note)+'</small></li>').join('')+'</ul>'}
else if(s.routes&&s.routes.length)h+=sec('Candidate routes',s.routes);
if(g.next_move)h+='<div class="box"><h2>Your next move</h2><b>'+esc(g.next_move.action)+'</b><p>'+esc(g.next_move.why)+'</p></div>';
if(g.route){const col=(n,a)=>'<div><h3>'+n+'</h3><ul>'+(a||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>';h+='<h2>Your PR route</h2><div class="rt">'+col('Now',g.route.now)+col('Prepare next',g.route.prepare_next)+col('After your approval',g.route.after_approval)+col('Monitor later',g.route.monitor_later)+'</div>'}
h+='<h2>What we could not check</h2><ul>'+d.brief.content.gaps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
if(g.continuation){const c=g.continuation;h+='<div class="box"><h2>Want us to run it?</h2><ul>'+c.unlocks.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p>'+c.plans.map(p=>esc(p.name)+' $'+p.price_usd_month+'/month').join(' · ')+'</p><p><small>'+esc(c.terms)+'</small></p></div>'}
h+='<p><small>'+d.brief.content.disclaimers.map(esc).join(' ')+'</small></p>';br.innerHTML=h}}

const cl=document.getElementById('cl');
async function claimBox(){cl.hidden=false;const me=await fetch('/api/me');
if(me.ok){const d=await me.json();cl.innerHTML='<p>Save this scan to '+esc(d.email)+'.</p><button id="sv">Save to my account</button> <span id="cm" class="m"></span>';
document.getElementById('sv').onclick=async()=>{const r=await fetch('/api/scans/'+id+'/claim',{method:'POST',headers:{'x-scan-token':t||''}});const j=await r.json();
document.getElementById('cm').textContent=r.ok?(j.subject_owned?'Saved. Your email matches this site, so it is linked to you.':'Saved to your account.'):(j.error==='claimed_by_other'?'This scan is saved to another account.':'Could not save. Try again.')};return}
cl.innerHTML='<p>Save this scan and get updates. We will email you a sign-in link.</p><form id="f"><input id="em" type="email" required placeholder="you@yourdomain.com" autocomplete="email"> <button>Email me a link</button></form><p id="cm" class="m"></p>';
document.getElementById('f').onsubmit=async(e)=>{e.preventDefault();localStorage.setItem('pm_claim',JSON.stringify({id,t}));
const r=await fetch('/api/auth/start',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:document.getElementById('em').value})});
document.getElementById('cm').textContent=r.ok?'Check your inbox for the sign-in link.':(r.status===429?'Too many sign-in emails right now. Try again later.':'Could not send the email.')}}
(async()=>{let d=await load();if(!d)return;render(d);const done=['succeeded','partial','failed','cancelled','expired'];
while(!done.includes(d.scan.state)){await new Promise(r=>setTimeout(r,2500));d=await load();if(!d)return;render(d)}if(d.brief)claimBox()})();
</script></body></html>`;
