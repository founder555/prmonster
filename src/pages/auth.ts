const head = (t: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${t} · PRmonster</title>
<style>body{margin:0;font-family:Georgia,serif;color:#111;background:#fff;max-width:640px;margin:0 auto;padding:3rem 1.25rem}h1{font-weight:400;font-size:2rem}.k{color:#E8201B}a{color:#111}small,.m{color:#666}li{margin:.5rem 0}button{font:inherit;background:#111;color:#fff;border:0;padding:.6rem 1.1rem;cursor:pointer}</style></head><body>`;

/** Lands from the emailed link. Tokens arrive in the URL fragment (never sent to servers); we hand them to the Worker, which sets an HttpOnly session. */
export const callbackPage = head("Signing in") + `<h1>Signing you in<span class="k">.</span></h1><p id="m" class="m">One moment…</p>
<script>
(async()=>{const m=document.getElementById('m');const p=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname);
if(p.get('error')){m.textContent='That link has expired or was already used. Request a new one from your scan page.';return}
const r=await fetch('/api/auth/session',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({access_token:p.get('access_token'),refresh_token:p.get('refresh_token'),expires_in:p.get('expires_in')})});
if(!r.ok){m.textContent='Sign-in failed. Request a new link from your scan page.';return}
let c=null;try{c=JSON.parse(localStorage.getItem('pm_claim')||'null')}catch{}
if(c&&c.id&&c.t){await fetch('/api/scans/'+c.id+'/claim',{method:'POST',headers:{'x-scan-token':c.t}});localStorage.removeItem('pm_claim');location.replace('/scan/'+c.id+'#t='+c.t);return}
location.replace('/account')})();
</script></body></html>`;

export const accountPage = head("Your account") + `<h1>Your scans<span class="k">.</span></h1><p id="e" class="m">Loading…</p><ul id="l"></ul><p><button id="o" hidden>Sign out</button></p>
<p><small>Scan research is kept for 30 days, then deleted.</small></p>
<script>
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
(async()=>{const r=await fetch('/api/me');const e=document.getElementById('e');if(!r.ok){e.innerHTML='You are signed out. Run a scan on the <a href="/">homepage</a>, then save it.';return}
const d=await r.json();e.textContent='Signed in as '+d.email;const o=document.getElementById('o');o.hidden=false;o.onclick=async()=>{await fetch('/api/auth/signout',{method:'POST'});location.href='/'};
document.getElementById('l').innerHTML=d.scans.length?d.scans.map(s=>'<li>'+esc(s.input_raw)+' <small>'+esc(s.state)+' · '+esc(String(s.created_at).slice(0,10))+'</small></li>').join(''):'<li class="m">No saved scans yet.</li>'})();
</script></body></html>`;
