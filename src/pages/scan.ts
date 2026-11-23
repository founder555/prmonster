/** Minimal private result view: token stays in the URL fragment (never sent to servers, logs or referrers). */
export const scanPage = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Your scan · PRmonster</title>
<style>body{margin:0;font-family:Georgia,serif;color:#111;max-width:720px;margin:0 auto;padding:2rem 1rem}h1{font-weight:400}li{margin:.4rem 0}.k{color:#E8201B}small{color:#666}</style></head>
<body><h1>Your scan<span class="k">.</span></h1><p id="st">Loading…</p><ol id="ev"></ol><div id="br"></div>
<script>
const id=location.pathname.split('/').pop();const t=new URLSearchParams(location.hash.slice(1)).get('t');
const st=document.getElementById('st'),ev=document.getElementById('ev'),br=document.getElementById('br');
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
async function load(){const r=await fetch('/api/scans/'+id,{headers:{'x-scan-token':t||''}});if(!r.ok){st.textContent='This scan link is not valid or has expired.';return null}return r.json()}
function render(d){st.textContent=d.scan.state_reason||d.scan.state;ev.innerHTML=d.events.map(e=>'<li><small>'+esc(e.stage)+'</small> '+esc(e.message)+'</li>').join('');
if(d.brief){const s=d.brief.content.sections;const sec=(n,a)=>a&&a.length?'<h2>'+n+'</h2><ul>'+a.map(x=>'<li>'+esc(x.claim||x.name)+(x.url?' <a rel="nofollow noopener" target="_blank" href="'+esc(x.url)+'">source</a>':'')+'</li>').join('')+'</ul>':'';
br.innerHTML=sec('Identity',s.identity)+sec('Coverage found',s.coverage)+sec('Your work',s.work)+sec('Candidate routes',s.routes)+'<h2>What we could not check</h2><ul>'+d.brief.content.gaps.map(g=>'<li>'+esc(g)+'</li>').join('')+'</ul><p><small>'+d.brief.content.disclaimers.map(esc).join(' ')+'</small></p>'}}
(async()=>{let d=await load();if(!d)return;render(d);const done=['succeeded','partial','failed','cancelled','expired'];
while(!done.includes(d.scan.state)){await new Promise(r=>setTimeout(r,2500));d=await load();if(!d)return;render(d)}})();
</script></body></html>`;
