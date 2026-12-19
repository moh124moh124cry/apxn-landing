(() => {
"use strict";
const VERIFIED_SNAPSHOT={"available":true,"updatedAt":"2026-12-19T15:33:15.800667+00:00","source":"Verified Solana RPC snapshot","snapshot":true,"slot":483453334,"curve":{"progress":5.6164,"complete":false,"remainingTokens":"748555775.387916","initialTokens":"793100000","address":"Ch52THcQb9sjWrHiqCHsgotReMKGhFMD4XDw9zjXJDpW","status":"bonding_curve","migrationPair":null},"transparency":{"supply":"1000000000","mintAuthorityRevoked":true,"freezeAuthorityRevoked":true,"creatorWallet":"EGpMVhBMc9vUU72Y191doFRRHo5bocQqLQKYWMfqMRqG","holderCount":5,"top10Pct":4.4544,"creatorPct":0.0617,"creatorTokens":"617522.923498","holderSlot":483453359,"holderSource":"Solana RPC"}};
// BCARROT public, read-only Solana analytics. No user inputs, keys or wallet connections.
const MINT="FG525W6XY48utkoXLx6FvdCsHfT8qv5yhgznzNxDpump";
const CURVE="Ch52THcQb9sjWrHiqCHsgotReMKGhFMD4XDw9zjXJDpW";
const GLOBAL="4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf";
const PUMP="6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
const TOKEN="TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const RPC_NODE="https://solana-rpc.publicnode.com";
const RPC_SOLANA="https://api.mainnet-beta.solana.com";
const B58="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const INITIAL_RESERVE=793100000000000n; // documented Pump launch reserve, confirmed against this mint's launch-era Global configuration
const CONF={commitment:"confirmed",encoding:"base64"};
const CURVE_DISC=[23,183,248,55,96,216,172,96],GLOBAL_DISC=[167,232,232,177,200,108,114,127];
function base58(bytes){let n=0n;for(const x of bytes)n=(n<<8n)+BigInt(x);let s="";while(n){s=B58[Number(n%58n)]+s;n/=58n;}for(const x of bytes){if(x!==0)break;s="1"+s;}return s;}
function data(account,owner,min){if(!account||account.owner!==owner||!Array.isArray(account.data)||account.data[1]!=="base64")throw Error("Invalid account");const b=Uint8Array.from(atob(account.data[0]),x=>x.charCodeAt(0));if(b.length<min)throw Error("Short account");return b;}
const u64=(b,offset)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getBigUint64(offset,true);
const u32=(b,offset)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(offset,true);
function disc(b,expected){if(!expected.every((x,i)=>x===b[i]))throw Error("Unexpected account type");}
function tokens(n,decimals){const div=10n**BigInt(decimals);const whole=n/div;const f=(n%div).toString().padStart(decimals,"0").replace(/0+$/,"");return whole.toString()+(f?"."+f:"");}
function pct(n,d){return d>0n?Number((n*1000000n)/d)/10000:null;}
async function boundedJson(response,max){if(!response.ok)throw Error("Upstream "+response.status);if(Number(response.headers.get("content-length"))>max)throw Error("Response too large");const rd=response.body.getReader();let size=0;const chunks=[];try{for(;;){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>max){await rd.cancel();throw Error("Response too large");}chunks.push(x.value);}}finally{rd.releaseLock();}const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return JSON.parse(new TextDecoder().decode(bytes));}
async function rpc(url,method,params,max=200000){const res=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:AbortSignal.timeout(6500)});const obj=await boundedJson(res,max);if(obj.error||obj.result===undefined)throw Error("RPC data unavailable");return obj.result;}
function decodeState(result){
 const values=result?.value;if(!Array.isArray(values)||values.length!==3)throw Error("Missing account data");
 const [ca,ga,ma]=values;const c=data(ca,PUMP,81),g=data(ga,PUMP,113),m=data(ma,TOKEN,82);disc(c,CURVE_DISC);disc(g,GLOBAL_DISC);
 if(m[45]!==1||g[8]!==1||c[48]>1||m[44]!==6)throw Error("Unsupported state");
 const decimals=m[44],supply=u64(m,36),curveSupply=u64(c,40),remaining=u64(c,24),complete=c[48]===1,creator=base58(c.subarray(49,81)),globalInitial=u64(g,89);
 if(curveSupply!==1000000000000000n||supply>curveSupply||(!complete&&remaining>INITIAL_RESERVE)||globalInitial===0n||creator==="11111111111111111111111111111111")throw Error("Unexpected token configuration");
 const progress=complete?100:pct(INITIAL_RESERVE-remaining,INITIAL_RESERVE);
 return {slot:result.context?.slot??null,decimals,supply,curve:{progress,complete,remainingTokens:tokens(remaining,decimals),initialTokens:tokens(INITIAL_RESERVE,decimals),address:CURVE,status:complete?"curve_complete":"bonding_curve",migrationPair:null},transparency:{supply:tokens(supply,decimals),mintAuthorityRevoked:u32(m,0)===0,freezeAuthorityRevoked:u32(m,46)===0,creatorWallet:creator,holderCount:null,top10Pct:null,creatorPct:null,creatorTokens:null,holderSlot:null,holderSource:null}};
}
function analyzeOwners(result,state){
 const list=result?.value;if(!Array.isArray(list)||list.length>4500||!list.length)throw Error("Holder scan incomplete");
 const owners=new Map();let total=0n;
 for(const x of list){const b=data(x.account,TOKEN,72);if(base58(b.subarray(0,32))!==MINT)throw Error("Wrong token");const owner=base58(b.subarray(32,64));const amount=u64(b,64);total+=amount;if(amount>0n)owners.set(owner,(owners.get(owner)||0n)+amount);}
 if(total!==state.supply)throw Error("Holder scan does not reconcile with minted supply");
 const creatorAmount=owners.get(state.transparency.creatorWallet)||0n;
 owners.delete(CURVE);
 const amounts=[...owners.values()].sort((a,b)=>a>b?-1:a<b?1:0);
 const top=amounts.slice(0,10).reduce((a,b)=>a+b,0n);
 return {holderCount:owners.size,top10Pct:pct(top,state.supply),creatorPct:pct(creatorAmount,state.supply),creatorTokens:tokens(creatorAmount,state.decimals),holderSlot:result.context?.slot??null,holderSource:"Solana RPC"};
}
async function scanCreator(state){
 const r=await rpc(RPC_NODE,"getTokenAccountsByOwner",[state.transparency.creatorWallet,{mint:MINT},{...CONF,dataSlice:{offset:0,length:72}}]);
 if(!Array.isArray(r.value))throw Error("Missing creator accounts");let amount=0n;
 for(const x of r.value){const b=data(x.account,TOKEN,72);if(base58(b.subarray(0,32))!==MINT||base58(b.subarray(32,64))!==state.transparency.creatorWallet)throw Error("Invalid creator account");amount+=u64(b,64);}
 if(amount>state.supply)throw Error("Invalid creator holdings");
 return {creatorPct:pct(amount,state.supply),creatorTokens:tokens(amount,state.decimals)};
}
async function checkMigration(curve){
 if(!curve.complete)return;try{
  const response=await fetch("https://api.dexscreener.com/token-pairs/v1/solana/"+MINT,{signal:AbortSignal.timeout(4500)});
  const pairs=await boundedJson(response,250000);
  if(!Array.isArray(pairs))return;
  const pair=pairs.find(p=>p?.chainId==="solana"&&String(p.dexId).toLowerCase().replace(/[^a-z]/g,"")==="pumpswap"&&p.baseToken?.address===MINT&&p.quoteToken?.address==="So11111111111111111111111111111111111111112"&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(p.pairAddress||""));
  if(pair){curve.status="pumpswap";curve.migrationPair=pair.pairAddress;}
 }catch{}
}
async function collect(){
 let state,source;
 // PublicNode is a free, shared RPC. Retry against Solana's public RPC only if necessary.
 try{state=decodeState(await rpc(RPC_NODE,"getMultipleAccounts",[[CURVE,GLOBAL,MINT],CONF]));source="PublicNode / Solana";}catch{state=decodeState(await rpc(RPC_SOLANA,"getMultipleAccounts",[[CURVE,GLOBAL,MINT],CONF]));source="Solana public RPC";}
 const holdersTask=(async()=>{try{
  const result=await rpc(RPC_SOLANA,"getProgramAccounts",[TOKEN,{...CONF,withContext:true,filters:[{memcmp:{offset:0,bytes:MINT}}],dataSlice:{offset:0,length:72}}],1800000);
  Object.assign(state.transparency,analyzeOwners(result,state));
 }catch{try{Object.assign(state.transparency,await scanCreator(state));}catch{}}})();
 await Promise.all([holdersTask,checkMigration(state.curve)]);
 return {available:true,updatedAt:new Date().toISOString(),slot:state.slot,source,curve:state.curve,transparency:state.transparency};
}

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
 const ts=new Date(d.updatedAt);const stamp=Number.isFinite(ts.getTime())?ts.toLocaleString():"Unknown time";set("curve-update",(d.snapshot?"Last verified snapshot · ":"Updated ")+stamp+" · Solana");const holderStamp=new Date(t.holderUpdatedAt||d.updatedAt).toLocaleString();set("holder-update",(d.snapshot||t.holderSnapshot?"Last verified holder snapshot · "+holderStamp:"Updated "+stamp)+(t.holderCount===null?" · Holder scan unavailable":" · Solana"));
 last=d;
}
function mergeSnapshot(d){
 if(d?.available&&d.transparency?.holderCount===null&&d.transparency.supply===VERIFIED_SNAPSHOT.transparency.supply&&d.transparency.creatorWallet===VERIFIED_SNAPSHOT.transparency.creatorWallet){
  const t=d.transparency,s=VERIFIED_SNAPSHOT.transparency;
  Object.assign(t,{holderCount:s.holderCount,top10Pct:s.top10Pct,holderSlot:s.holderSlot,holderSnapshot:true,holderUpdatedAt:VERIFIED_SNAPSHOT.updatedAt,holderSource:"Verified Solana RPC snapshot"});
  if(t.creatorPct===null){t.creatorPct=s.creatorPct;t.creatorTokens=s.creatorTokens;}
 }
 return d;
}
async function load(){
 if(refreshing)return;refreshing=true;refresh.forEach(b=>b.disabled=true);
 if(!last){render(VERIFIED_SNAPSHOT);}
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
 let data=null;
 try{const r=await fetch("/api/bcarrot-insights",{signal:ctl.signal});if(r.ok){const d=await r.json();if(d.available)data=d;}}catch{}finally{clearTimeout(timer);}
 try{
  if(data&&!data.snapshot&&data.transparency?.holderCount!==null){render(data);return;}
  if(data&&!data.snapshot)render(mergeSnapshot(data));
  // Use documented public RPC through the visitor's browser if the edge RPC fails.
  // No wallet connection or user identifiers are sent, only the public mint.
  try{const direct=await collect();render(mergeSnapshot(direct));}
  catch{
    if(data&&!data.snapshot){render(mergeSnapshot(data));}
    else if(!last||last.snapshot){render(VERIFIED_SNAPSHOT);}
    else {const stamp=new Date(last.updatedAt).toLocaleString();set("curve-update","Last available data · "+stamp+" · Live refresh unavailable");}
  }
 }finally{refreshing=false;refresh.forEach(b=>b.disabled=false);}
}
refresh.forEach(b=>b.addEventListener("click",load));setInterval(()=>{if(!document.hidden)load();},180000);document.addEventListener("visibilitychange",()=>{if(!document.hidden&&(!last||Date.now()-Date.parse(last.updatedAt)>=180000))load();});load();
})();