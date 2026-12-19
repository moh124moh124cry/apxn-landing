(() => {
"use strict";
const all = [...document.querySelectorAll("[data-insights]")];
if(!all.length)return;
const field=(name)=>document.querySelectorAll('[data-insight="'+name+'"]');
const set=(name,value)=>field(name).forEach(e=>e.textContent=value);
const num=(v)=>v===null||v===undefined||v===""||!Number.isFinite(Number(v))?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(Number(v));
const percent=(v)=>v===null||v===undefined||!Number.isFinite(Number(v))?"—":num(v)+"%";
let refreshing=false,last=null;const refresh=[...document.querySelectorAll(".insights-refresh")];
function render(d){
 const curve=d.curve,t=d.transparency;if(!curve||!t||!Number.isFinite(curve.progress)||curve.progress<0||curve.progress>100)throw Error("Invalid insights");
 const val=curve.complete?100:Math.min(curve.progress,99.99);
 set("curve-value",percent(val));set("curve-remaining",num(curve.remainingTokens)+" BCARROT");
 document.querySelectorAll(".curve-meter").forEach(m=>{m.setAttribute("aria-valuenow",String(val));m.querySelector(".curve-fill").style.width=val+"%";});
 set("curve-state",curve.status==="pumpswap"?"PumpSwap indexed":curve.complete?"Curve completed":"On bonding curve");
 field("curve-state").forEach(e=>e.dataset.state=curve.status);
 document.querySelectorAll(".curve-pool-link").forEach(a=>{const ok=curve.status==="pumpswap"&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(curve.migrationPair||"");a.hidden=!ok;if(ok)a.href="https://dexscreener.com/solana/"+curve.migrationPair;else a.removeAttribute("href");});
 set("holders",num(t.holderCount));set("top10",percent(t.top10Pct));set("creator-pct",percent(t.creatorPct));set("creator-tokens",t.creatorTokens===null||t.creatorTokens===undefined?"—":num(t.creatorTokens)+" BCARROT");set("supply",num(t.supply));
 [["mint-authority",t.mintAuthorityRevoked],["freeze-authority",t.freezeAuthorityRevoked]].forEach(([k,v])=>{set(k,v===true?"Revoked":v===false?"Present":"—");field(k).forEach(e=>{if(typeof v==="boolean")e.dataset.revoked=String(v);else delete e.dataset.revoked;});});
 field("creator-link").forEach(a=>{if(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(t.creatorWallet||"")){a.href="https://solscan.io/account/"+t.creatorWallet;a.hidden=false;}});
 const ts=new Date(d.updatedAt);set("update-status",Number.isFinite(ts.getTime())?"Updated "+ts.toLocaleTimeString()+" · Solana"+(t.holderCount===null?" · Holder scan unavailable":""):"Solana data");
 last=d;
}
async function load(){
 if(refreshing)return;refreshing=true;refresh.forEach(b=>b.disabled=true);
 if(!last)set("update-status","Loading Solana data…");
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
 try{
  const r=await fetch("/api/bcarrot-insights",{signal:ctl.signal});if(!r.ok)throw Error("Request failed");
  const d=await r.json();if(!d.available)throw Error("Data unavailable");render(d);
 }catch{if(last){const ts=new Date(last.updatedAt);set("update-status","Last available data "+ts.toLocaleTimeString()+" · Refresh unavailable");}else{set("curve-state","Data unavailable");set("update-status","Solana data temporarily unavailable. Please retry later.");}}
 finally{clearTimeout(timer);refreshing=false;refresh.forEach(b=>b.disabled=false);}
}
refresh.forEach(b=>b.addEventListener("click",load));setInterval(()=>{if(!document.hidden)load();},180000);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&(!last||Date.now()-Date.parse(last.updatedAt)>=180000))load();});load();
})();