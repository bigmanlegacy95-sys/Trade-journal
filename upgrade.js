(()=>{
const pnl=t=>t.pnl-(t.fees||0);
function riskOf(t){
  if(t.risk>0)return t.risk;
  const d=(t.entry-t.sl)*(t.side==="buy"?1:-1);
  return /^XAU/.test(t.symbol)&&t.sl>0&&d>0?d*t.lots*100:null;
}
function audit(T,start,off){
  const eat=t=>{const d=new Date((t.open||t.date)+":00Z");if(t.ticket||/^t_mt5_/.test(t.id||""))d.setUTCHours(d.getUTCHours()+off);return d.toISOString()};
  const L=T.map(t=>({t,at:eat(t)})).sort((a,b)=>a.at<b.at?-1:1);
  const R=[["More than 2 trades in a day"],["Traded again after winning Trade 1"],["Entered 12:00–15:00 EAT"],["Risked more than 1%"],["No stop loss"],["Bigger size straight after a loss"]].map(([name])=>({name,n:0,p:0}));
  const day={};let bal=start,prev=null,clean={n:0,p:0};
  for(const {t,at} of L){
    const k=at.slice(0,10),h=+at.slice(11,13),D=day[k]=day[k]||{n:0,first:null},p=pnl(t),r=riskOf(t);D.n++;
    const hit=[D.n>2,D.n>1&&D.first>0,h>=12&&h<15,r!==null&&bal>0&&r>bal*.0105,!(t.sl>0),!!prev&&pnl(prev)<0&&t.lots>prev.lots*1.2];
    hit.forEach((x,i)=>{if(x){R[i].n++;R[i].p+=p}});
    if(!hit.some(Boolean)){clean.n++;clean.p+=p}
    if(D.n===1)D.first=p;bal+=p;prev=t;
  }
  return{rules:R,clean,total:L.length};
}
if(typeof module!=="undefined"){module.exports=audit;return}
const el=(t,a={},...c)=>{const e=Object.assign(document.createElement(t),a);e.append(...c);return e};
const offset=()=>Number(localStorage.getItem("bm_off"))||0;
const startBal=()=>Number((accts.find(a=>a.id===active)||{}).start)||0;
const sum=o=>o.n?`${o.n} trade${o.n>1?"s":""}, ${money(o.p)}`:"none";
function rulesCard(){
  const a=audit(trades,startBal(),offset()),bad=a.rules.filter(r=>r.n).sort((x,y)=>x.p-y.p);
  const c=el("div",{className:"card"},el("h2",{textContent:"Playbook rule check"}),
    el("div",{className:"v",textContent:Math.round(a.clean.n/a.total*100)+"% of trades followed every checked rule"}),
    el("div",{className:"sub",textContent:`Clean: ${sum(a.clean)}. Rule-breaking: ${a.total-a.clean.n} trades, ${money(trades.reduce((s,t)=>s+pnl(t),0)-a.clean.p)}.`}));
  for(const r of a.rules)c.append(el("div",{className:"kv"},el("span",{textContent:r.name}),el("b",{textContent:sum(r),className:r.n?(r.p<0?"r":""):"g"})));
  if(bad.length)c.append(el("p",{textContent:bad[0].p<0?`Fix first: “${bad[0].name}” cost you ${money(-bad[0].p)}.`:"Your rule breaks haven’t lost money yet. That is luck, not edge."}));
  const sel=el("select",{onchange:()=>{localStorage.setItem("bm_off",sel.value);render()}});
  for(let i=-8;i<=8;i++)sel.append(el("option",{value:i,textContent:(i>0?"+":"")+i+" hours",selected:i===offset()}));
  c.append(el("label",{textContent:"Add to MT5 times to get EAT (compare MT5 clock with your phone)"}),sel);
  const key=localStorage.getItem("bm_ai_key");
  if(key){const out=el("div",{style:"white-space:pre-wrap;margin-top:10px"}),btn=el("button",{className:"btn",textContent:"AI coach review",onclick:async()=>{
    btn.disabled=true;out.textContent="Reviewing…";
    try{const data={audit:a,recent:trades.slice(-30).map(t=>({date:t.date,side:t.side,lots:t.lots,net:pnl(t),setup:t.setup,mood:t.mood}))};
      const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},body:JSON.stringify({model:"claude-sonnet-5-6",max_tokens:3000,system:"You review a gold trader's journal for discipline. No market predictions or signals. Plain text, under 180 words: what is going well, the costliest habit, one rule for next week.",messages:[{role:"user",content:JSON.stringify(data)}]})});
      const j=await r.json();if(!r.ok)throw Error(j.error&&j.error.message);out.textContent=j.content.map(x=>x.text||"").join("")}
    catch(e){out.textContent="Review failed: "+((e&&e.message)||"check your connection")}btn.disabled=false}});c.append(btn,out)}
  return c;
}
function delAccount(){
  const acc=accts.find(a=>a.id===active);if(!acc)return;
  if(accts.length<2)return toast("Add another account first. You need at least one.","err");
  const first=accts[0].id,list=all.filter(t=>(t.acct||first)===acc.id);
  const inp=el("input",{placeholder:acc.name}),msg=el("p",{textContent:`This permanently deletes “${acc.name}” and its ${list.length} trade(s). Type the account name to confirm.`});
  const wrap=el("div",{style:"position:fixed;inset:0;z-index:40;background:#14213dcc;display:flex;align-items:center;padding:16px"},el("div",{className:"card",style:"max-width:420px;margin:auto"},el("h2",{textContent:"Delete account"}),msg,inp,
    el("button",{className:"btn s",textContent:"Download backup first",onclick:()=>window.backup()}),
    el("button",{className:"btn",style:"background:#B42318!important",textContent:"Delete permanently",onclick:async e=>{
      if(inp.value.trim()!==acc.name)return toast("The name doesn’t match.","err");
      e.target.disabled=true;
      try{
        // older trades have no account tag and belong to the first account: pin them before the order changes
        if(acc.id===first)for(const t of list)t.acct=acc.id;
        for(const t of list){await store.del(t.id);if(t.shot&&sb)await sb.storage.from("charts").remove([t.shot])}
        accts=accts.filter(a=>a.id!==acc.id);commitCfg(accts[0].id);wrap.remove();toast("Account deleted");
      }catch(x){msg.textContent="Deleting stopped. Check your connection and try again.";e.target.disabled=false}
    }}),el("button",{className:"btn s",textContent:"Cancel",onclick:()=>wrap.remove()})));
  document.body.append(wrap);
}
const base=render;
render=function(){base();
  const app=document.getElementById("app");if(!app||!document.getElementById("nav").innerHTML)return;
  const name=document.getElementById("f_an");
  if(name)name.after(el("button",{className:"btn s",style:"color:#B42318!important",textContent:"Delete this account",onclick:delAccount}));
  if((tab==="ins"||tab==="dash")&&trades.length){const v=app.querySelector(".view");if(v)tab==="ins"?v.prepend(rulesCard()):v.querySelector(".tiles")?.after(rulesCard())}
};
if(document.getElementById("nav").innerHTML)render();
})();
