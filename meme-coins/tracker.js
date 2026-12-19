(() => {
"use strict";
const BCARROT="FG525W6XY48utkoXLx6FvdCsHfT8qv5yhgznzNxDpump";
const WSOL="So11111111111111111111111111111111111111112";
const PUMPS=new Map([["6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P","Pump.fun"],["pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA","PumpSwap"]]);
const RPC=["https://solana-rpc.publicnode.com","https://api.mainnet-beta.solana.com"];
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const PAGE=8, SIGNATURE_PAGE=10, MAX_TOKEN_ACCOUNTS=6;
const $=id=>document.getElementById(id);
function validBase58(s,bytes){
 if(typeof s!=="string"||s.length<bytes||s.length>Math.ceil(bytes*1.38)||![...s].every(c=>ALPHABET.includes(c)))return false;
 let n=0n;for(const c of s)n=n*58n+BigInt(ALPHABET.indexOf(c));
 let count=0;while(n){count++;n>>=8n;}return count+(s.match(/^1*/)||[""])[0].length===bytes;
}
const validAddress=s=>validBase58(s,32), validSignature=s=>validBase58(s,64);
const shorten=s=>s.length>16?s.slice(0,6)+"…"+s.slice(-6):s;
// Standard associated token accounts can be found locally even when RPC discovery is restricted.
const TOKEN_PROGRAM="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022="TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const ATA_PROGRAM="ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
function unbase58(s){let n=0n;for(const c of s)n=n*58n+BigInt(ALPHABET.indexOf(c));const a=new Uint8Array(32);for(let i=31;i>=0;i--){a[i]=Number(n&255n);n>>=8n;}return a;}
function base58(a){let n=0n;for(const x of a)n=n*256n+BigInt(x);let s="";while(n){s=ALPHABET[Number(n%58n)]+s;n/=58n;}for(const x of a){if(x)break;s="1"+s;}return s;}
const FIELD=(1n<<255n)-19n,mod=n=>(n%FIELD+FIELD)%FIELD;
function pow(n,k){let r=1n;n=mod(n);while(k){if(k&1n)r=mod(r*n);n=mod(n*n);k>>=1n;}return r;}
const D=mod(-121665n*pow(121666n,FIELD-2n));
function onCurve(bytes){
 let y=0n;for(let i=31;i>=0;i--)y=(y<<8n)+BigInt(i===31?bytes[i]&127:bytes[i]);
 if(y>=FIELD)return false;
 const ys=mod(y*y),den=mod(D*ys+1n);if(!den)return false;
 const x2=mod((ys-1n)*pow(den,FIELD-2n));
 return x2===0n||pow(x2,(FIELD-1n)/2n)===1n;
}
async function associatedAccount(wallet,mint,program){
 const seeds=[unbase58(wallet),unbase58(program),unbase58(mint)],pid=unbase58(ATA_PROGRAM),suffix=new TextEncoder().encode("ProgramDerivedAddress");
 const bytes=new Uint8Array(32*4+1+suffix.length);
 seeds.forEach((v,i)=>bytes.set(v,i*32));bytes.set(pid,97);bytes.set(suffix,129);
 for(let bump=255;bump>=0;bump--){bytes[96]=bump;const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));if(!onCurve(hash))return base58(hash);}
 throw Error("No associated account");
}

const keyString=k=>typeof k==="string"?k:k?.pubkey;
function integer(v){if(typeof v==="string"&&/^\d+$/.test(v))return BigInt(v);if(Number.isSafeInteger(v)&&v>=0)return BigInt(v);throw Error("Invalid balance");}
function amount(n,decimals){
 const sign=n<0n?"−":n>0n?"+":"";const x=n<0n?-n:n;
 const div=10n**BigInt(decimals),whole=(x/div).toLocaleString("en-US");
 const remainder=(x%div).toString().padStart(decimals,"0").replace(/0+$/,"");
 return sign+whole+(remainder?"."+remainder:"");
}
let preferred=0;
async function parseBounded(response,max=900000){
 if(!response.ok)throw Error("Provider "+response.status);
 if(Number(response.headers.get("content-length"))>max)throw Error("Response too large");
 const reader=response.body?.getReader();if(!reader)throw Error("No response");
 let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error("Response too large");}chunks.push(value);}}finally{reader.releaseLock();}
 const b=new Uint8Array(size);let at=0;for(const c of chunks){b.set(c,at);at+=c.length;}
 return JSON.parse(new TextDecoder().decode(b));
}
async function rpc(method,params){
 const start=preferred;
 for(let i=0;i<RPC.length;i++){
  const j=(start+i)%RPC.length;
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8000);
  try{
   const res=await fetch(RPC[j],{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),signal:ctl.signal,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
   const json=await parseBounded(res);
   if(json.error||!("result" in json)||(method==="getTransaction"&&json.result===null))throw Error("RPC error");
   preferred=j;return json.result;
  }catch(e){if(i===RPC.length-1)throw Error("Public Solana RPC is temporarily unavailable. Please try again.");}
  finally{clearTimeout(timer);}
 }
}
function instructions(tx){
 const outer=tx.transaction?.message?.instructions||[];
 return [...outer,...(tx.meta?.innerInstructions||[]).flatMap(x=>x.instructions||[])];
}
function pumpActions(logs){
 const stack=[],actions=[];
 for(const line of logs||[]){
  let m=/^Program ([1-9A-HJ-NP-Za-km-z]+) invoke \[\d+\]$/.exec(line);
  if(m){stack.push(m[1]);continue;}
  m=/^Program ([1-9A-HJ-NP-Za-km-z]+) (?:success|failed:.*)$/.exec(line);
  if(m){const p=stack.lastIndexOf(m[1]);if(p>=0)stack.length=p;continue;}
  m=/^Program log: Instruction: (Buy|BuyV2|BuyExactSolIn|BuyExactSolInV2|BuyExactQuoteIn|BuyExactQuoteInV2|Sell|SellV2)$/.exec(line);
  if(m&&PUMPS.has(stack.at(-1)))actions.push({side:m[1].startsWith("Buy")?"buy":"sell",venue:PUMPS.get(stack.at(-1))});
 }
 return actions;
}
function analyze(tx,wallet,knownAccounts,hit){
 if(!tx||!tx.meta)return {hit,unavailable:true,changes:[]};
 const meta=tx.meta,msg=tx.transaction?.message||{},keys=(msg.accountKeys||[]).map(keyString);
 const ownerIndex=keys.indexOf(wallet),signed=ownerIndex>=0&&!!msg.accountKeys[ownerIndex]?.signer;
 const paired=new Map(),owners=new Set(knownAccounts);
 for(const [side,balances] of [["pre",meta.preTokenBalances||[]],["post",meta.postTokenBalances||[]]]){
  for(const b of balances){
   if(!Number.isInteger(b.accountIndex)||!validAddress(b.mint))continue;
   const decimals=b.uiTokenAmount?.decimals;if(!Number.isInteger(decimals)||decimals<0||decimals>30)continue;
   const key=b.accountIndex+":"+b.mint;let item=paired.get(key);
   if(!item){item={mint:b.mint,decimals,index:b.accountIndex};paired.set(key,item);}
   if(item.decimals!==decimals)continue;
   try{item[side]={value:integer(b.uiTokenAmount.amount),owner:b.owner};}catch{}
  }
 }
 const totals=new Map(),touched=new Set(),ownedMints=new Map();
 for(const item of paired.values()){
  const addr=keys[item.index],pre=item.pre,post=item.post;
  const preOwn=pre&&(pre.owner===wallet||(!pre.owner&&(post?.owner===wallet||owners.has(addr))));
  const postOwn=post&&(post.owner===wallet||(!post.owner&&(pre?.owner===wallet||owners.has(addr))));
  if(!preOwn&&!postOwn)continue;
  owners.add(addr);touched.add(item.mint);if(addr){if(!ownedMints.has(addr))ownedMints.set(addr,new Set());ownedMints.get(addr).add(item.mint);}
  const n=(postOwn?post.value:0n)-(preOwn?pre.value:0n);
  const t=totals.get(item.mint)||{mint:item.mint,decimals:item.decimals,n:0n};
  if(t.decimals===item.decimals){t.n+=n;totals.set(item.mint,t);}
 }
 const changes=[...totals.values()].filter(x=>x.n!==0n);
 let sol=0n;
 try{if(ownerIndex>=0)sol=integer(meta.postBalances[ownerIndex])-integer(meta.preBalances[ownerIndex])+(ownerIndex===0?integer(meta.fee):0n);}catch{}
 const actions=pumpActions(meta.logMessages);
 const tradeTokens=changes.filter(x=>x.mint!==WSOL),wsol=changes.find(x=>x.mint===WSOL)?.n||0n;
 const tradeSide=actions.length&&actions.every(a=>a.side===actions[0].side)?actions[0].side:null;
 const venue=actions.length&&actions.every(a=>a.venue===actions[0].venue)?actions[0].venue:null;
 let transfer=false;const transferMints=new Set();
 for(const ins of instructions(tx)){
  const p=ins.parsed,info=p?.info||{};
  if(!["transfer","transferChecked","transferCheckedWithFee"].includes(p?.type))continue;
  if(ins.program==="system"&&(info.source===wallet||info.destination===wallet))transfer=true;
  if(["spl-token","spl-token-2022"].includes(ins.program)&&(owners.has(info.source)||owners.has(info.destination))){
   transfer=true;for(const addr of [info.source,info.destination])for(const m of ownedMints.get(addr)||[])transferMints.add(m);
  }
 }
 // A fee-only loss, a transfer with an unrelated swap, or a mixed swap is not called a buy/sell.
 const trade=tradeTokens.length===1&&signed&&venue&&(
   tradeSide==="buy"&&tradeTokens[0].n>0n&&(sol<0n||wsol<0n)||
   tradeSide==="sell"&&tradeTokens[0].n<0n&&(sol>0n||wsol>0n)
 )?{side:tradeSide,venue,mint:tradeTokens[0].mint}:null;
 return {hit,changes,touched,sol,trade,transfer,transferMints,failed:!!meta.err,blockTime:tx.blockTime};
}
function selectedResult(result,mint){
 if(result.unavailable)return true;
 if(!mint)return true;
 return result.touched.has(mint);
}
function classification(result,mint){
 if(result.unavailable)return {label:"Details unavailable",style:"",kind:"unknown"};
 if(result.failed)return {label:"Failed transaction",style:"",kind:"failed"};
 if(result.trade&&(!mint||result.trade.mint===mint))return {label:(result.trade.side==="buy"?"Buy":"Sell")+" · "+result.trade.venue,style:result.trade.side,kind:result.trade.side};
 // If a token filter is used, don't classify a transfer in some other asset.
 if(result.transfer&&(!mint||result.transferMints?.has(mint)))return {label:"Transfer",style:"transfer",kind:"transfer"};
 const relevant=result.changes.filter(c=>!mint||c.mint===mint);
 if(relevant.length===1)return {label:relevant[0].n>0n?"Token received":"Token sent",style:relevant[0].n>0n?"buy":"sell",kind:"other"};
 return {label:"Other activity",style:"",kind:"other"};
}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function link(text,path,cls){const a=node("a",text,cls);a.href="https://solscan.io/"+path;a.target="_blank";a.rel="noopener noreferrer";return a;}
function renderRow(result,mint){
 const row=node("article",undefined,"tx"),title=node("div",undefined,"tx-top"),c=classification(result,mint);
 title.append(node("strong",c.label,c.style));
 const t=result.blockTime??result.hit.blockTime;
 title.append(node("time",Number.isFinite(t)?new Date(t*1000).toLocaleString():"Time unavailable"));row.append(title);
 if(result.unavailable)row.append(node("p","Transaction details could not be read from public RPC. Check its signature on Solscan.","tx-sub"));
 if(!result.unavailable&&!result.failed){
  for(const x of result.changes.filter(x=>!mint||x.mint===mint)){
   const b=node("div",undefined,"balance"),name=x.mint===BCARROT?"BCARROT":x.mint===WSOL?"WSOL":shorten(x.mint);
   const a=link(name,"token/"+x.mint,"asset-link");a.title=x.mint;
   b.append(a,node("strong",amount(x.n,x.decimals),x.n>0n?"buy":"sell"));row.append(b);
  }
  if(result.sol!==0n){const b=node("div",undefined,"balance");b.append(node("span","SOL net · excl. fee"),node("strong",amount(result.sol,9),result.sol>0n?"buy":"sell"));row.append(b);}
 }
 const footer=node("div",undefined,"tx-foot"),badge=node("span",result.unavailable?(result.hit.err?"Failed · details missing":"Details unverified"):result.failed?"Failed":"Confirmed","badge "+(result.failed||result.hit.err?"failed":result.unavailable?"":"confirmed"));
 footer.append(badge,link(shorten(result.hit.signature)+" ↗","tx/"+result.hit.signature));row.append(footer);
 return {row,kind:c.kind};
}
let session=null,busy=false;
function status(message,error=false){const e=$("status");e.hidden=!message;e.textContent=message;e.dataset.error=String(error);}
function setBusy(value){busy=value;$("search").disabled=value;$("more").disabled=value;$("wallet").disabled=value;$("scope").disabled=value;$("mint").disabled=value;}
function newSource(address){return {address,cursor:null,queue:[],done:false};}
async function fill(source){
 if(source.done||source.queue.length)return;
 const options={limit:SIGNATURE_PAGE,commitment:"confirmed"};if(source.cursor)options.before=source.cursor;
 const rows=await rpc("getSignaturesForAddress",[source.address,options]);
 if(!Array.isArray(rows))throw Error("Invalid signature list");
 const valid=rows.filter(x=>validSignature(x.signature)&&Number.isSafeInteger(x.slot));
 if(rows.length&&!valid.length)throw Error("Invalid signature list");
 source.queue=valid;if(valid.length)source.cursor=valid.at(-1).signature;
 source.done=rows.length<SIGNATURE_PAGE;
}
async function getDetails(hit,s){
 try{
  const tx=await rpc("getTransaction",[hit.signature,{encoding:"jsonParsed",commitment:"confirmed",maxSupportedTransactionVersion:0}]);
  return analyze(tx,s.wallet,s.accounts,hit);
 }catch{return {hit,unavailable:true,changes:[]};}
}
function progress(s,extra=""){
 $("counts").textContent=s.scanned+" checked · "+s.shown+" displayed"+(s.unavailable?" · "+s.unavailable+" details unavailable":"")+(extra?" · "+extra:"");
 $("buys").textContent=s.counts.buy;$("sells").textContent=s.counts.sell;$("transfers").textContent=s.counts.transfer;
 $("empty").hidden=s.shown>0;$("empty").textContent=s.shown?"":"No matching transactions loaded yet. Use Load older activity if available.";
 $("more").hidden=!s.sources.some(x=>x.queue.length||!x.done);
}
async function next(s){
 setBusy(true);status("Reading public Solana transaction history…");
 try{
  const reads=await Promise.allSettled(s.sources.map(fill));const failed=reads.filter(x=>x.status==="rejected").length;
  // Do not lose buffered entries when one source temporarily fails.
  const batch=[];
  while(batch.length<PAGE){
   const choices=s.sources.filter(x=>x.queue.length).sort((a,b)=>b.queue[0].slot-a.queue[0].slot||a.queue[0].signature.localeCompare(b.queue[0].signature));
   if(!choices.length)break;
   const current=choices[0],hit=current.queue.shift();
   if(!s.seen.has(hit.signature)){s.seen.add(hit.signature);batch.push(hit);}
   // Pause here if another page is needed to maintain chronological merging.
   if(!current.queue.length&&!current.done)break;
  }
  for(let i=0;i<batch.length;i+=2){
   const details=await Promise.all(batch.slice(i,i+2).map(h=>getDetails(h,s)));
   for(const result of details){s.scanned++;if(result.unavailable)s.unavailable++;
    if(!selectedResult(result,s.mint))continue;
    const {row,kind}=renderRow(result,s.mint);$("rows").append(row);s.shown++;
    if(kind in s.counts)s.counts[kind]++;
   }
   progress(s);
  }
  const more=s.sources.some(x=>x.queue.length||!x.done);
  progress(s);
  if(failed)status("Some address histories could not be loaded. Results may be incomplete; use Load older activity to retry.",true);
  else if(s.discoveryWarning)status(s.discoveryWarning,true);
  else if(!batch.length&&!more)status("No further public history was returned for these addresses.");
  else if(s.unavailable)status("Some transaction details are unavailable from public RPC. Open the individual Solscan links to verify.",true);
  else status(more?"Loaded a page of public activity. Load older activity to continue.":"End of the available history for the searched addresses.");
 }catch{status("Could not load transaction activity. Please try again.",true);}
 finally{setBusy(false);}
}
async function search(event){
 event.preventDefault();if(busy)return;
 const wallet=$("wallet").value.trim(),choice=$("scope").value,mint=choice==="bcarrot"?BCARROT:choice==="custom"?$("mint").value.trim():null;
 if(!validAddress(wallet)){status("Enter a valid public Solana wallet address (32-byte base58).",true);return;}
 if(choice==="custom"&&!validAddress(mint)){status("Enter a valid public Solana token mint address.",true);return;}
 setBusy(true);status("Finding public transaction history…");
 $("rows").replaceChildren();$("results").hidden=false;
 $("wallet-link").href="https://solscan.io/account/"+wallet;
 const s={wallet,mint,accounts:new Set(),sources:[newSource(wallet)],seen:new Set(),counts:{buy:0,sell:0,transfer:0},scanned:0,shown:0,unavailable:0,discoveryWarning:""};
 session=s;progress(s);$("more").hidden=true;
 if(mint){
  const addresses=new Set();
  try{
   const programs=mint===BCARROT?[TOKEN_2022]:[TOKEN_PROGRAM,TOKEN_2022];
   for(const program of programs)addresses.add(await associatedAccount(wallet,mint,program));
  }catch{}
  try{
   const response=await rpc("getTokenAccountsByOwner",[wallet,{mint},{encoding:"jsonParsed",commitment:"confirmed"}]);
   if(!Array.isArray(response?.value))throw Error("Missing token accounts");
   for(const x of response.value)if(validAddress(x.pubkey))addresses.add(x.pubkey);
  }catch{s.discoveryWarning=addresses.size?"Standard associated token account included; additional token-account discovery unavailable.":"Token-account discovery unavailable. Only direct wallet history is included.";}
  addresses.delete(wallet);
  if(addresses.size>MAX_TOKEN_ACCOUNTS)s.discoveryWarning="Token account scan is limited to six addresses. Results may be incomplete.";
  for(const address of [...addresses].slice(0,MAX_TOKEN_ACCOUNTS)){s.accounts.add(address);s.sources.push(newSource(address));}
 }
 await next(s);
}
function syncScope(){$("custom-wrap").hidden=$("scope").value!=="custom";}
if(typeof document==="undefined"){globalThis.__trackerTest={validAddress,validSignature,amount,analyze,classification,selectedResult,pumpActions,BCARROT,WSOL,associatedAccount,TOKEN_2022,TOKEN_PROGRAM};return;}
if(new URLSearchParams(location.search).get("token")==="bcarrot")$("scope").value="bcarrot";
syncScope();$("scope").addEventListener("change",syncScope);$("tracker-form").addEventListener("submit",search);$("more").addEventListener("click",()=>{if(session&&!busy)next(session);});$("search").disabled=false;
})();
