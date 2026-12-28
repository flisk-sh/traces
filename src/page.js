// One page: sign in with GitHub (login.flisk.si), see what needs a repair first (docs/adr/0002), then every row, by app and kind.
export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Flisk Traces</title><meta name="description" content="See what went wrong in the backend of Flisk apps: errors, rerouted requests, slow or unexpected flows and hit caps. No prompts, no answers and no keys are stored."><link rel="canonical" href="https://traces.flisk.si/"><meta property="og:type" content="website"><meta property="og:title" content="Flisk Traces"><meta property="og:description" content="See what went wrong in the backend of Flisk apps: errors, rerouted requests, slow or unexpected flows and hit caps. No prompts, no answers and no keys are stored."><meta property="og:url" content="https://traces.flisk.si/"><meta property="og:image" content="https://traces.flisk.si/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="icon" href="/favicon.ico" sizes="any"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=1">
<style>
:root{--bg:#000;--card:#0a0a0b;--card2:#111113;--ink:#fff;--soft:#d6d3cc;--mute:#9a9690;--faint:#5f5c57;--line:rgba(255,255,255,.1);--line2:rgba(255,255,255,.18);--bad:#ff8a9a;--warn:#ffd27f;--ok:#4ade80;--violet:#b49cff;--holo:linear-gradient(120deg,#7fe3f5,#b49cff 50%,#ff9fd8);--mono:ui-monospace,"SF Mono","Geist Mono",Menlo,monospace;color-scheme:dark}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:400 15px/1.6 "Flisk Sans",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:-120px -20% auto;height:560px;pointer-events:none;background:radial-gradient(ellipse 50% 45% at 30% 30%,rgba(66,92,255,.22),transparent 70%),radial-gradient(ellipse 35% 35% at 78% 20%,rgba(255,159,216,.12),transparent 70%)}
main{position:relative;max-width:1060px;margin:0 auto;padding:40px 20px 64px}
.kicker{font:500 11px var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
h1{font:450 clamp(34px,6vw,56px)/1.05 "Flisk Sans",system-ui,sans-serif;letter-spacing:-.016em;margin:14px 0 12px}
h1 span{background:var(--holo);-webkit-background-clip:text;background-clip:text;color:transparent}
p{color:var(--soft);margin:0 0 28px;max-width:38em}
input,select,button,.btn{font:400 13px var(--mono);color:var(--soft);background:var(--card);border:1px solid var(--line);border-radius:999px;padding:8px 16px;text-decoration:none}
select{appearance:none;padding-right:16px}
button,.btn{background:var(--ink);color:#000;border-color:var(--ink);cursor:pointer;font-weight:500}
.btn.ghost{background:transparent;color:var(--ink);border-color:var(--line2)}
button:hover,.btn:hover{opacity:.88}select:hover{border-color:var(--line2)}
:focus-visible{outline:2px solid var(--violet);outline-offset:3px}
.bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:22px}
.tot{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px}.tot button{cursor:pointer}.tot button{font:400 12px var(--mono);color:var(--soft);background:var(--card);border:1px solid var(--line);border-radius:999px;padding:4px 12px}.tot button.on{border-color:var(--violet);color:var(--ink)}
.wrapt{border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--card)}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:12px 14px;border-top:1px solid var(--line);vertical-align:top}
th{border-top:0;font:500 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mute);background:var(--card2)}
tbody tr:hover td{background:rgba(255,255,255,.025)}
td:first-child,.dim{color:var(--mute)}td:first-child{font:400 12px var(--mono);white-space:nowrap}.dim{font-size:13px}
.kind{font:500 12px var(--mono);white-space:nowrap}.kind::before{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:8px;background:currentColor}
.k-error,.k-unexpected{color:var(--bad)}.k-rerouted,.k-slow{color:var(--warn)}.k-capped{color:var(--violet)}.kind.bad{color:var(--bad)}.kind.good{color:var(--ok)}.kind.calm{color:var(--mute)}.kind.warn{color:var(--warn)}
#msg{padding:18px 14px;color:var(--mute)}#msg:empty{display:none}
#builds{padding:0;overflow:hidden}#builds h2{padding:14px 14px 0}#builds th{background:var(--card2)}#builds td:first-child{font:inherit;color:var(--ink);white-space:normal}.up{color:var(--bad)}.down{color:var(--ok)}.narrow{display:none}
footer{margin-top:28px;font:400 12px var(--mono);color:var(--faint)}
.tabs{display:flex;gap:6px;margin-bottom:18px}.tabs button{background:var(--card);color:var(--soft);border:1px solid var(--line);font-weight:400}.tabs button.on{background:var(--ink);color:#000;border-color:var(--ink)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:18px}.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}.kpi small{display:block;font:500 11px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--mute)}.kpi b{display:block;font:450 26px/1.3 "Flisk Sans",system-ui,sans-serif;word-break:break-word}.kpi em{font:400 12px var(--mono);color:var(--mute);font-style:normal}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:14px}.card h2{font:500 12px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--mute);margin:0 0 10px}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}.lg{display:flex;flex-wrap:wrap;gap:12px;font:400 12px var(--mono);color:var(--soft);margin-bottom:8px}.lg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:5px}
#problems h2{font:450 20px/1.3 "Flisk Sans",system-ui,sans-serif;margin:26px 0 4px}#problems h2 small{font:400 13px var(--mono);color:var(--mute);margin-left:8px}#problems .say{color:var(--mute);font-size:13px;margin:0 0 10px}#sum{font:450 20px/1.4 "Flisk Sans",system-ui,sans-serif;color:var(--ink);margin:0}#pnote{color:var(--mute);font-size:13px;margin:4px 0 0}
details.p{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-bottom:8px}details.p>summary{padding:12px 14px;cursor:pointer;list-style:none}details.p>summary::-webkit-details-marker{display:none}details.p>summary:hover{background:rgba(255,255,255,.025)}.p .t{min-width:0;overflow-wrap:anywhere}
.tag{font:400 12px var(--mono);border:1px solid var(--line2);border-radius:999px;padding:2px 10px;color:var(--soft);white-space:nowrap}.tag.bad{color:var(--bad)}.tag.warn{color:var(--warn)}.tag.good{color:var(--ok)}.g .fix{margin-top:6px}a.tag{text-decoration:none;color:var(--violet)}a.tag:hover{border-color:var(--violet)}.fix{min-width:0}.fix .tag{display:inline-block;max-width:100%;white-space:normal;border-radius:14px}.fix a.tag.good{color:var(--ok);border-color:var(--ok)}.fix a.tag.warn{color:var(--warn)}.fix .plain{font:400 12px var(--mono);color:var(--soft)}.fix .why{display:block;font-size:12px;line-height:1.45;color:var(--mute);margin-top:3px}td.fix{width:190px}.cols{display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:14px}.cols.head{padding:0 15px 6px;font:500 11px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--mute)}.g{border-top:1px solid var(--line);padding:12px 14px;overflow-wrap:anywhere}.g select{margin-top:8px;padding:4px 12px}.g a:not(.tag){color:var(--violet)}details.more>summary{cursor:pointer;margin:26px 0 10px}details.more>summary h2{display:inline;margin:0}
svg text{font:400 11px var(--mono);fill:var(--soft)}svg .m{fill:var(--mute)}svg{width:100%;height:auto;display:block}
@media(max-width:640px){.cols{grid-template-columns:minmax(0,1fr) 118px;gap:10px}td.fix{width:118px}.fix .tag{padding:2px 8px}#wrapt td:first-child{white-space:normal;width:58px}#wrapt table{table-layout:fixed}#wrapt th:first-child{width:62px}#wrapt th:nth-child(2){width:122px}#wrapt th{letter-spacing:.04em}#wrapt td{overflow-wrap:anywhere}.narrow{display:inline}.hide{display:none}main{padding-top:24px}td,th{padding:10px}}
</style><script defer data-domain="traces.flisk.si" src="https://flisk.sh/a.js"></script><script src="https://flisk.si/assets/bar.js" data-product="Traces" data-icon="traces" data-accent="#b49cff" data-siblings="Cilytics,Ranker" data-text="Shows only the requests across Flisk that went wrong." defer></script></head><body><main>
<!--LOGIN--><div class="kicker">Flisk &middot; Traces</div><h1>Only what <span>went wrong.</span></h1><p>Errors, reroutes, slow or unexpected flows and hit caps. A normal request writes nothing. Kept 14 days.</p>
<div class="bar"><a class="btn" id="signin" href="/auth/start">Sign in with GitHub</a><select id="app"><option value="">All apps</option></select><select id="kind" hidden><option value="">All kinds</option><option>error</option><option>rerouted</option><option>slow</option><option>unexpected</option><option>capped</option><option>sampled</option></select><select id="days" hidden><option value="1">Last 1 day</option><option value="7" selected>Last 7 days</option><option value="14">Last 14 days</option></select><button id="go">Refresh</button><a class="btn ghost" id="switch" href="/auth/start?switch=1" hidden>Switch account</a></div>
<section class="card" id="builds" hidden><h2>Builds that failed</h2><table><thead><tr><th>Failure</th><th>Count</th><th>Trend</th><th>Computer</th><th class="hide" title="UTC">Last seen (UTC)</th></tr></thead><tbody id="buildrows"></tbody></table></section>
<div class="tabs"><button type="button" id="tabproblems" class="on">Problems</button><button type="button" id="tabrows">Rows</button><button type="button" id="tabgraph">Graph</button></div>
<div class="tot" id="tot" hidden></div>
<div id="problems"><p id="sum" role="status"></p><p id="pnote"></p><div id="plist"></div></div>
<div id="graph" hidden><div class="kpis" id="kpis"></div><div class="card"><h2>Asks that were rerouted: where they went</h2><div id="tree"></div></div><div class="card"><h2>Reroutes per day</h2><div class="lg" id="daylg"></div><div id="daily"></div></div><div class="grid2"><div class="card"><h2>Why wolf did not answer</h2><div id="reasons"></div></div><div class="card"><h2>Model that answered</h2><div id="models"></div></div></div><div class="card"><h2>Request language</h2><div id="langs"></div></div></div>
<div class="wrapt" id="wrapt" hidden><div id="msg"></div><table><thead><tr><th title="UTC">When (UTC)</th><th>Fixed by</th><th class="hide">App</th><th class="hide">Kind</th><th>What</th><th class="hide">Planned → happened</th><th class="hide">Took</th></tr></thead><tbody id="rows"></tbody></table></div><footer>No prompts, answers or keys are ever stored.</footer>
</main><script>
// Signed in: hide the sign-in button and ask for the Flisk side menu (flisk.si/assets/side.js), which is for the cabinet only.
function cabinet(){document.getElementById('signin').style.display='none';if(typeof window==='object'&&!window.fliskMenu)sideMenu()}
const $=id=>document.getElementById(id);
// The account this page was drawn for (src/old-tab.js).
const me=$('me')?.dataset?.id,ME=me?{'x-flisk-account':me}:{},SWITCHED='You switched to another account in another tab. Reload this page.';$('switch').hidden=!me;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let rowsRequest=0,problemsRequest=0,tab='problems',hasBuilds=false;
const BUILD={'build.no_link':'Publish step failed, no link','build.out_of_steps':'Ran out of steps, no link','build.offline_system':'System asked of a computer with no network','build.claimed_success':'Said it was built, but there is no link','build.missing_file':'Publish refused: a linked file was never written'};
const when=s=>s.slice(5,16).replace('T',' ');
// How an error stands now, with the pull request that repairs it. The same signs on a problem and on a row.
const tag=(t,c)=>'<span class="tag '+(c||'')+'">'+esc(t)+'</span>';
// tone, first line, second line. The first line gives way to the pull request where there is one.
const SIGN={fixed:['good','✓ fixed','no pull request known'],watching:['good','✓ fixed','being watched'],repairing:['warn','↻ being repaired',''],back:['bad','✕ came back',''],limit:['','no fix in code','free limit or busy service'],owner:['bad','✕ no fix yet','needs you'],answered:['','no fix needed','answered late or by another way'],stopped:['','no fix known','stopped by itself'],aside:['','set aside',''],open:['bad','✕ no fix yet','']};
const toneOf=k=>Object.hasOwn(SIGN,k)?SIGN[k][0]||'calm':'';
const prName=url=>url.replace('https://github.com/flisk-sh/','').replace('/pull/',' #');
const prLink=(url,mark,tone)=>'<a class="tag '+tone+'" href="'+esc(url)+'" target="_blank" rel="noopener">'+mark+esc(prName(url))+'</a>';
// The column "Fixed by": the pull request that fixed it, or in plain words why there is none.
function fixedBy(k,pr){
  if(!Object.hasOwn(SIGN,k))return '<span class="dim">–</span>';
  const [tone,first,second]=SIGN[k],small=t=>t?'<span class="why">'+t+'</span>':'';
  if(k==='back')return tag(first,tone)+(pr?small('after '+prLink(pr,'','')):'');
  if(pr&&(tone==='good'||tone==='warn'))return prLink(pr,tone==='good'?'✓ ':'↻ ',tone)+small(k==='fixed'?'fixed':k==='watching'?'fixed, being watched':'being repaired');
  return (tone?tag(first,tone):'<span class="plain">'+first+'</span>')+small(second)+(pr?small('see '+prLink(pr,'','')):'');
}
function trend(g){
  if(g.previous==null)return '<span class="dim" title="Only 14 days are kept, so the period before is gone">not kept</span>';
  if(g.count===g.previous)return '<span class="dim">same as before</span>';
  if(!g.previous)return '<span class="up">new</span>';
  return g.count>g.previous?'<span class="up">↑ up from '+g.previous+'</span>':'<span class="down">↓ down from '+g.previous+'</span>';
}
function showBuilds(b){
  hasBuilds=!!b;$('builds').hidden=!hasBuilds||tab!=='rows';
  if(!b){$('buildrows').innerHTML='';return}
  $('buildrows').innerHTML=b.groups.map(g=>'<tr><td>'+esc(Object.hasOwn(BUILD,g.code)?BUILD[g.code]:'Build failed')+'<div class="dim">'+esc(g.code)+'<span class="narrow"> · last '+esc(when(g.last))+'</span></div></td><td>'+Number(g.count)+'</td><td>'+trend(g)+'</td><td>'+esc(Object.entries(g.computers).map(c=>c[0]+' '+c[1]).join(' · '))+'</td><td class="hide dim">'+esc(when(g.last))+'</td></tr>').join('')||'<tr><td colspan="5" class="dim">No failed builds recorded in this time.</td></tr>';
}
function appList(apps){const cur=$('app').value;if(cur&&!apps.includes(cur))apps=[...apps,cur];$('app').innerHTML='<option value="">All apps</option>'+apps.map(a=>'<option'+(a===cur?' selected':'')+'>'+esc(a)+'</option>').join('')}
async function load(){
  const request=++rowsRequest;
  const q=new URLSearchParams({days:$('days').value});if($('app').value)q.set('app',$('app').value);if($('kind').value)q.set('kind',$('kind').value);
  $('msg').textContent='Loading…';
  const r=await fetch('/api/events?'+q,{credentials:'same-origin',headers:ME});
  if(request!==rowsRequest)return;
  if(r.status===409){$('msg').textContent=SWITCHED;return}
  if(!r.ok){$('msg').textContent='Sign in with a GitHub account that may read traces.';$('rows').innerHTML='';$('tot').innerHTML='';$('wrapt').querySelector('table').style.display='none';showBuilds(null);return}
  const d=await r.json();
  if(request!==rowsRequest)return;
  $('wrapt').querySelector('table').style.display='';
  cabinet();
  showBuilds(d.builds);
  appList([...new Set(d.totals.map(t=>t.app))]);
  $('tot').innerHTML=d.totals.map(t=>'<button type="button" class="'+(t.app===$('app').value&&t.kind===$('kind').value?'on':'')+'" data-app="'+esc(t.app)+'" data-kind="'+esc(t.kind)+'" title="Show only this">'+esc(t.app)+' · '+esc(t.kind)+' · '+t.events+'</button>').join('')||'';
  $('msg').textContent=d.events.length?'Every event as it happened, the newest 100. A row stays for 14 days, also after its error is fixed.':'Nothing went wrong in this time. That is the goal.';
  $('rows').innerHTML=d.events.map(e=>{
    const k=e.now?e.now.sign:'',kind='<span class="kind k-'+esc(e.kind)+' '+toneOf(k)+'">'+esc(e.kind)+(e.n>1?' ×'+Number(e.n):'')+'</span>';
    return '<tr><td class="dim">'+esc(when(e.created))+'</td><td class="fix">'+fixedBy(k,e.now&&e.now.pr)+'</td><td class="hide">'+esc(e.app)+'</td><td class="hide">'+kind+'</td><td><span class="narrow">'+esc(e.app)+' '+kind+'<br></span>'+esc(e.why)+'<div class="dim">'+esc(e.route)+(e.detail?' · '+esc(e.detail):'')+'</div></td><td class="hide">'+esc([e.expected,e.actual].filter(Boolean).join(' → '))+'</td><td class="hide">'+(e.ms!=null?Math.round(e.ms/100)/10+' s':'')+'</td></tr>'}).join('');
}
$('tot').onclick=e=>{const b=e.target.closest('button');if(!b)return;const on=b.classList.contains('on');$('app').value=on?'':b.dataset.app;$('kind').value=on?'':b.dataset.kind;load()};

const COL={'workers-ai':'#6ea8ff','openrouter':'#ff9a5c','pollinations':'#4fd6a2','vercel':'#ffd24d','none':'#ff6b7a'};
const colorOf=k=>COL[k]||'#b49cff';
const NS='http://www.w3.org/2000/svg';
const sv=(w,h,inner)=>'<svg viewBox="0 0 '+w+' '+h+'" role="img">'+inner+'</svg>';
const tx=(x,y,t,cls,anchor)=>'<text x="'+x+'" y="'+y+'"'+(cls?' class="'+cls+'"':'')+(anchor?' text-anchor="'+anchor+'"':'')+'>'+esc(t)+'</text>';
const sortObj=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]);
function hbars(id,o,colorFn,W0){W0=W0||460;
  const rows=sortObj(o).slice(0,10);const mx=Math.max(1,...rows.map(r=>r[1]));let out='';
  rows.forEach((r,i)=>{const y=i*28+4,w=Math.max(2,(r[1]/mx)*(W0-250));out+=tx(0,y+14,r[0].length>24?r[0].slice(0,23)+'…':r[0])+'<rect x="170" y="'+y+'" width="'+w+'" height="18" rx="4" fill="'+colorFn(r[0])+'"/>'+tx(170+w+6,y+14,String(r[1]),'m')});
  $(id).innerHTML=rows.length?sv(W0,rows.length*28+8,out):'<span class="dim">No data</span>';
}
function daily(d){
  const days=Object.keys(d.daily).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));const dests=sortObj(d.dests).map(e=>e[0]);
  $('daylg').innerHTML=dests.map(k=>'<span><i style="background:'+colorOf(k)+'"></i>'+esc(k)+' '+d.dests[k]+'</span>').join('');
  if(!days.length){$('daily').innerHTML='<span class="dim">No data</span>';return}
  const mx=Math.max(1,...days.map(x=>Object.values(d.daily[x]).reduce((a,b)=>a+b,0)));const W=900,H=220,L=36,B=26,bw=Math.min(36,(W-L)/days.length-8);let out='';
  [0,.5,1].forEach(f=>{const y=H-B-f*(H-B-14);out+='<line x1="'+L+'" x2="'+W+'" y1="'+y+'" y2="'+y+'" stroke="rgba(255,255,255,.08)"/>'+tx(L-6,y+4,String(Math.round(mx*f)),'m','end')});
  days.forEach((day,i)=>{const x=L+i*((W-L)/days.length)+4;let y=H-B;
    dests.forEach(k=>{const v=d.daily[day][k]||0;if(!v)return;const h=v/mx*(H-B-14);y-=h;out+='<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+Math.max(1,h-1)+'" fill="'+colorOf(k)+'"><title>'+esc(day+' · '+k+' · '+v)+'</title></rect>'});
    out+=tx(x+bw/2,H-8,day.slice(5),'m','middle')});
  $('daily').innerHTML=sv(W,H,out);
}
// Tree from the user's ask to the answer: ask -> request language -> why wolf did not answer -> who answered.
function tree(d){
  if(!d.flow.length){$('tree').innerHTML='<span class="dim">No reroutes in this time. That is the goal.</span>';return}
  const lv=f=>['Rerouted asks',f.lang,f.reason,f.dest],X=[0,235,470,705],NW=12,G=9,H=330;
  const cols=[0,1,2,3].map(c=>{const m={};d.flow.forEach(f=>{const k=lv(f)[c];m[k]=(m[k]||0)+f.n});return sortObj(m).map(e=>({k:e[0],v:e[1]}))});
  const sc=Math.min(...cols.map(c=>(H-G*(c.length-1))/d.total));
  cols.forEach(c=>{let y=0;c.forEach(n=>{n.y=y;n.h=Math.max(3,n.v*sc);y+=n.h+G;n.so=0;n.to=0})});
  const node=(c,k)=>cols[c].find(n=>n.k===k);let links='',nodes='';
  for(let c=0;c<3;c++){const m={};d.flow.forEach(f=>{const l=lv(f),k=l[c]+'\u0001'+l[c+1]+'\u0001'+f.dest;m[k]=(m[k]||0)+f.n});
    Object.entries(m).sort((a,b)=>cols[c].findIndex(n=>n.k===a[0].split('\u0001')[0])-cols[c].findIndex(n=>n.k===b[0].split('\u0001')[0])||cols[c+1].findIndex(n=>n.k===a[0].split('\u0001')[1])-cols[c+1].findIndex(n=>n.k===b[0].split('\u0001')[1])).forEach(([k,v])=>{
      const p=k.split('\u0001'),a=node(c,p[0]),b=node(c+1,p[1]),w=Math.max(1,v*sc);
      const y0=a.y+a.so+w/2,y1=b.y+b.to+w/2;a.so+=w;b.to+=w;const x0=X[c]+NW,x1=X[c+1],xm=(x0+x1)/2;
      links+='<path d="M'+x0+' '+y0+' C'+xm+' '+y0+' '+xm+' '+y1+' '+x1+' '+y1+'" fill="none" stroke="'+colorOf(p[2])+'" stroke-opacity=".4" stroke-width="'+w+'"><title>'+esc(p[0]+' → '+p[1]+' → '+p[2]+' · '+v)+'</title></path>'})}
  cols.forEach((c,ci)=>c.forEach(n=>{nodes+='<rect x="'+X[ci]+'" y="'+n.y+'" width="'+NW+'" height="'+n.h+'" rx="2" fill="'+(ci===3?colorOf(n.k):'#8a8680')+'"/>'+tx(X[ci]+NW+6,n.y+Math.min(n.h,16)/2+4,n.k+' · '+n.v)}));
  const heads=['Ask','Language','Why wolf did not answer','Answered by'];
  $('tree').innerHTML=sv(900,H+30,heads.map((h,i)=>tx(X[i],10,h,'m')).join('')+'<g transform="translate(0,24)">'+links+nodes+'</g>');
}
function graphView(d){
  const top=a=>sortObj(a)[0]||['none',0];const r=top(d.reasons),m=top(d.models);
  const k=(t,b,e)=>'<div class="kpi"><small>'+esc(t)+'</small><b>'+esc(b)+'</b><em>'+esc(e||'')+'</em></div>';
  $('kpis').innerHTML=k('Reroutes',d.total,'last '+d.days+' days')+k('All models failed',d.failed,d.total?Math.round(d.failed/d.total*100)+'% of reroutes':'')+k('Top reason',r[0],r[1]+' times')+k('Top model',m[0],m[1]+' times');
  tree(d);daily(d);hbars('reasons',d.reasons,()=>'#6ea8ff');const md={};d.flow.forEach(f=>{md[f.model]=f.dest});hbars('models',d.models,k2=>colorOf(md[k2]||k2));hbars('langs',d.langs,()=>'#b49cff',900);
}
async function loadGraph(){
  const q=new URLSearchParams({days:$('days').value});if($('app').value)q.set('app',$('app').value);
  const r=await fetch('/api/graph?'+q,{credentials:'same-origin',headers:ME});
  if(!r.ok){$('kpis').innerHTML='<div class="kpi"><small>Sign in</small><b>'+(r.status===409?SWITCHED:'Not allowed')+'</b></div>';return}
  graphView(await r.json());
}
// The first tab: one line for each cause, in the order in which it needs somebody.
const HEAD={broken:['Not fixed yet','A person did not get what they asked for, and no repair is known.'],fixing:['Being repaired','A pull request is open.'],fixed:['Fixed','The pull request on the right fixed it. While it is being watched, the error has to stay away for a day or more.'],limits:['Slow, rerouted or at a limit','A free limit, a detour or a long wait. Mostly nothing to repair in the code.'],quiet:['Stopped','Not seen for a day, or set aside by you. No repair is known, so it can come back.']};
const ago=s=>{const m=Math.max(0,Math.round((Date.now()-Date.parse(s))/60000));return m<60?m+' min ago':m<2880?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'};
const times=n=>Number(n)===1?'once':Number(n)+' times';
const full=(s,n)=>esc(s)+(String(s||'').length>=n?'…':'');
const titleOf=p=>p.cause?p.cause.title:(p.groups[0].sample?p.groups[0].sample.why:p.groups[0].why);
function groupHtml(g,many){
  const s=g.sample||{},st=Object.entries(g.statuses||{}),shas=g.commits.map(x=>x.sha).filter(Boolean);
  const commit=x=>g.repo?'<a href="https://github.com/'+esc(g.repo)+'/commit/'+esc(x)+'" target="_blank" rel="noopener">'+esc(x.slice(0,7))+'</a>':esc(x.slice(0,7));
  const sha=shas.length?'commit '+commit(shas[0])+(shas.length>1?' to '+commit(shas[shas.length-1]):''):'';
  return '<div class="g">'+esc(g.app)+' '+esc(s.route||g.route)+' · '+full(s.why||g.why,200)+(s.detail?'<div class="dim">'+full(s.detail,200)+'</div>':'')+'<div class="dim">'+esc(g.kind)+' · '+times(g.count)+(st.length>1?' ('+st.map(x=>esc(x[0])+': '+Number(x[1])).join(', ')+')':'')+' · first '+esc(when(g.first_seen))+' · last '+esc(when(g.last_seen))+' UTC'+(sha?' · '+sha:'')+' · '+esc(g.id)+'</div>'+(many?'<div class="fix">'+fixedBy(g.sign,g.pr)+'</div>':'')+'<select data-id="'+esc(g.id)+'" aria-label="State of this error">'+['open','fixing','fixed','ignored'].map(x=>'<option'+(x===g.state?' selected':'')+'>'+x+'</option>').join('')+'</select></div>';
}
function problemHtml(p){
  return '<details class="p"><summary class="cols"><span class="t">'+(p.is_new&&p.section==='broken'?tag('new','warn')+' ':'')+full(titleOf(p),200)+'<span class="dim" style="display:block">'+esc(p.apps.length>4?p.apps.length+' apps':p.apps.join(', '))+' · '+times(p.count)+(p.last_24h&&p.last_24h!==p.count?', '+Number(p.last_24h)+' in the last day':'')+' · last '+ago(p.last_seen)+'</span></span><span class="fix">'+fixedBy(p.sign,p.pr)+'</span></summary>'+p.groups.map(g=>groupHtml(g,p.groups.length>1)).join('')+'</details>';
}
function showProblems(d){
  const by=k=>d.problems.filter(p=>p.section===k),n=by('broken').length,f=by('fixing').length,x=by('fixed').length;
  $('sum').textContent=(n?n+(n===1?' problem is':' problems are')+' not fixed yet.':'Nothing is waiting for a repair.')+(f?' '+f+(f===1?' is':' are')+' being repaired.':'')+(x?' '+x+(x===1?' is':' are')+' fixed.':'');
  $('pnote').textContent='The last 14 days.'+(d.gel.state==='read'&&d.gel.at?" Gel's list is from "+ago(d.gel.at)+'.':d.gel.state==='failed'?" Gel's list could not be read, so repairs under way are missing here.":'')+(d.cloudflare.state==='failed'?" Cloudflare's own errors could not be read this time.":'');
  $('plist').innerHTML=Object.keys(HEAD).map(k=>{
    const list=by(k);if(!list.length)return '';
    const head='<h2>'+HEAD[k][0]+'<small>'+list.length+'</small></h2>',body='<p class="say">'+HEAD[k][1]+'</p>'+'<div class="cols head"><span>Problem</span><span>Fixed by</span></div>'+list.map(problemHtml).join('');
    return k==='broken'||k==='fixing'||k==='fixed'?'<section>'+head+body+'</section>':'<details class="more"><summary>'+head+'</summary>'+body+'</details>';
  }).join('');
}
async function loadProblems(){
  const request=++problemsRequest,q=new URLSearchParams();if($('app').value)q.set('app',$('app').value);
  $('sum').textContent='Loading…';
  const r=await fetch('/api/problems?'+q,{credentials:'same-origin',headers:ME});
  if(request!==problemsRequest)return;
  if(!r.ok){$('sum').textContent=r.status===409?SWITCHED:r.status===404?'Sign in with a GitHub account that may read traces.':'Traces could not read the problems. Try again.';$('pnote').textContent='';$('plist').innerHTML='';return}
  const d=await r.json();
  if(request!==problemsRequest)return;
  if(!$('app').value)unfixed=d.problems.filter(p=>p.section==='broken');
  cabinet();if(typeof window==='object')sideMenu();appList(d.apps);showProblems(d);
}
$('plist').onchange=async e=>{const s=e.target.closest('select');if(!s)return;
  const r=await fetch('/api/groups/state',{method:'POST',credentials:'same-origin',headers:{...ME,'content-type':'application/json'},body:JSON.stringify({id:s.dataset.id,state:s.value})});
  if(!r.ok)$('sum').textContent=r.status===409?SWITCHED:'The state was not saved.';else loadProblems()};
// The side menu shows the three views, and how many problems nobody has repaired yet. A new one is named on a card.
let unfixed=null;
function sideMenu(){if(typeof window!=='object')return;
  const row=(k,label,picture)=>({label,picture,href:'#'+k,current:k===tab}),fresh=unfixed?unfixed.filter(p=>p.is_new):[];
  window.fliskMenu={rows:[{...row('problems','Problems','checks'),...(unfixed?unfixed.length?{signal:unfixed.length+' not fixed',tone:'bad'}:{signal:'All fixed',tone:'good'}:{})},row('rows','Rows','traces'),row('graph','Graph','flisk-analytics')],
    ...(fresh.length?{alert:{title:fresh.length+(fresh.length===1?' new problem':' new problems'),about:String(titleOf(fresh[0])).slice(0,90),action:'See it',href:'#problems'}}:{})};
  dispatchEvent(new Event('flisk:menu'))}
const TABS={problems:loadProblems,rows:load,graph:loadGraph},VIEW={problems:'problems',rows:'wrapt',graph:'graph'};
function setTab(t){tab=t;for(const k in TABS){$(VIEW[k]).hidden=k!==t;$('tab'+k).className=k===t?'on':''}
  $('builds').hidden=!hasBuilds||t!=='rows';$('tot').hidden=t!=='rows';$('kind').hidden=t!=='rows';$('days').hidden=t==='problems';if(typeof window==='object'&&window.fliskMenu)sideMenu();return TABS[t]()}
if(typeof window==='object')addEventListener('hashchange',()=>{const t=location.hash.slice(1);if(TABS[t]&&t!==tab)setTab(t)});
for(const k in TABS)$('tab'+k).onclick=()=>setTab(k);
const again=()=>TABS[tab]();$('go').onclick=again;['app','kind','days'].forEach(i=>$(i).onchange=again);loadProblems();
</script></body></html>`;
