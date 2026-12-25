(()=>{
const NUM=/-?\d{1,3}(?: \d{3})+\.\d+|-?\d+\.\d+/g,n=v=>Number(String(v).replace(/ /g,""));
const DT=/(20\d\d)[.\/-](\d\d)[.\/-](\d\d)\D{1,3}(\d\d:\d\d(?::\d\d)?)/;
const iso=m=>m?`${m[1]}-${m[2]}-${m[3]}T${m[4].slice(0,5)}`:"";
function check(r){
  r.warn="";if(!/^XAUUSD/.test(r.symbol)||!(r.entry>0&&r.exit>0))return r;
  const c=Math.round((r.exit-r.entry)*(r.side==="buy"?1:-1)*r.lots*100*100)/100,tol=Math.max(.5,Math.abs(c)*.02);
  if(r.pnl!==""&&Math.abs(Math.abs(r.pnl)-Math.abs(c))<=tol){if(r.pnl*c<0)r.pnl=-r.pnl}else r.warn="Check: prices give "+c.toFixed(2);
  return r;
}
function parse(text){
  const L=text.replace(/[−—–]/g,"-").split("\n").map(x=>x.trim()).filter(Boolean),out=[];
  const head=/\b([A-Z][A-Z0-9]{2,}[A-Za-z0-9.#_]*)[\s,._]*\s(buy|se[l1I|!]{2})\s+(\d+(?:[.,]\d+)?)/i;
  L.forEach((l,i)=>{const h=l.match(head);if(!h)return;
    const B=[l.slice(h.index+h[0].length)];for(let k=i+1;k<L.length&&!head.test(L[k]);k++)B.push(L[k]);
    const all=B.join("\n"),cut=all.search(/#\s?\d{5,}|Open|S\s*\/?\s*L/i),top=cut<0?all:all.slice(0,cut);
    const v=top.replace(new RegExp(DT,"g")," ").match(NUM)||[];
    const get=re=>{const m=all.match(re);return m?n(m[1]):null};
    const price=x=>x===null?null:Math.abs(x);
    const P="\\s*:?\\s*(-?\\d{1,3}(?: \\d{3})+\\.\\d+|-?\\d+\\.\\d+)";
    const open=all.match(new RegExp("Open\\s*:?\\s*"+DT.source,"i")),tk=all.match(/#\s?(\d{5,})/);
    out.push(check({date:iso(top.match(DT)),open:open?iso(open.slice(0,5)):"",ticket:tk?tk[1]:"",symbol:h[1].toUpperCase().replace(/^(XAUUSD|XAGUSD|BTCUSD|[A-Z]{6}).*/,"$1"),side:/^b/i.test(h[2])?"buy":"sell",lots:n(h[3].replace(",",".")),
      entry:v.length>2?Math.abs(n(v[0])):"",exit:v.length>2?Math.abs(n(v[1])):"",pnl:v.length>2?n(v[v.length-1]):"",
      sl:price(get(new RegExp("S\\s*[\\/|l]\\s*L"+P,"i"))),tp:price(get(new RegExp("T\\s*[\\/|l]\\s*P"+P,"i"))),
      swap:get(new RegExp("Swap"+P,"i"))||0,commission:get(new RegExp("Commission"+P,"i"))||0}));
  });
  return out;
}
if(typeof module!=="undefined"){module.exports=parse;return}
const el=(t,a={},...c)=>{const e=Object.assign(document.createElement(t),a);e.append(...c);return e};
const load=()=>window.Tesseract?Promise.resolve():new Promise((ok,no)=>document.head.append(el("script",{src:"https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js",onload:ok,onerror:no})));
async function prep(f){
  const b=await createImageBitmap(f),k=Math.min(3,2200/b.width),c=el("canvas",{width:b.width*k,height:b.height*k}),x=c.getContext("2d");
  x.drawImage(b,0,0,c.width,c.height);const im=x.getImageData(0,0,c.width,c.height),p=im.data;let sum=0;
  for(let i=0;i<p.length;i+=4){p[i]=.3*p[i]+.59*p[i+1]+.11*p[i+2];sum+=p[i]}
  const dark=sum/(p.length/4)<110;
  for(let i=0;i<p.length;i+=4)p[i]=p[i+1]=p[i+2]=dark?255-p[i]:p[i];
  x.putImageData(im,0,0);return c;
}
async function ai(f,key){
  const b=await createImageBitmap(f),k=Math.min(1,1568/Math.max(b.width,b.height)),c=el("canvas",{width:b.width*k,height:b.height*k});
  c.getContext("2d").drawImage(b,0,0,c.width,c.height);
  const r=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"content-type":"application/json","x-api-key":key,"anthropic-version":"2023-06-01","anthropic-dangerous-direct-browser-access":"true"},
    body:JSON.stringify({model:"claude-sonnet-5-6",max_tokens:8000,messages:[{role:"user",content:[{type:"image",source:{type:"base64",media_type:"image/jpeg",data:c.toDataURL("image/jpeg",.92).split(",")[1]}},{type:"text",text:'This is an MT5 history screenshot. Return only a JSON array, one object per fully visible closed position: {"ticket":"","symbol":"","side":"buy|sell","lots":0,"entry":0,"exit":0,"pnl":0,"date":"YYYY-MM-DDTHH:MM (close time)","open":"YYYY-MM-DDTHH:MM","sl":null,"tp":null,"swap":0,"commission":0}. Copy numbers exactly, keep minus signs, never guess. Skip balance rows.'}]}]})});
  const j=await r.json();if(!r.ok)throw Error((j.error&&j.error.message)||("AI error "+r.status));
  const t=j.content.map(x=>x.text||"").join("");
  return JSON.parse(t.slice(t.indexOf("["),t.lastIndexOf("]")+1)).map(o=>check(Object.assign(o,{symbol:String(o.symbol).toUpperCase().replace(/[_.#].*$/,""),ticket:String(o.ticket||"").replace(/\D/g,"")})));
}
const dup=r=>(r.ticket&&all.some(t=>t.id==="t_mt5_"+r.ticket))||trades.some(t=>t.symbol===r.symbol&&t.side===r.side&&t.lots===r.lots&&Math.abs(t.pnl-r.pnl)<.005&&t.date.slice(0,10)===r.date.slice(0,10)&&t.entry===r.entry);
function keyBox(){
  const has=!!localStorage.getItem("bm_ai_key"),i=el("input",{type:"password",placeholder:has?"AI key saved on this device":"Anthropic API key (optional)"}),d=el("details",{className:"card",style:"margin-top:10px"});
  const set=v=>{v?localStorage.setItem("bm_ai_key",v):localStorage.removeItem("bm_ai_key");d.replaceWith(keyBox())};
  d.append(el("summary",{textContent:has?"AI reader: on":"AI reader: off (free reader in use)"}),el("p",{className:"sub",textContent:"With a key, screenshots are sent to Anthropic and billed to your account. Set a spend limit. Never enter it on a shared device."}),i,
    el("button",{className:"btn s",textContent:"Save key",onclick:()=>i.value.trim()&&set(i.value.trim())}),el("button",{className:"btn s",textContent:"Remove key",onclick:()=>set("")}));
  return d;
}
function open(){
  const box=el("div"),msg=el("p",{textContent:"Choose screenshots of MT5 > History > Positions. Show the full rows."});
  const wrap=el("div",{style:"position:fixed;inset:0;z-index:40;background:#F3F5F9;color:#1F2937;overflow:auto;padding:20px 14px 60px"},
    el("div",{style:"max-width:620px;margin:auto"},el("button",{className:"btn s sm",textContent:"Close",onclick:()=>wrap.remove()}),el("h2",{textContent:"Import from MT5"}),msg,
    el("input",{type:"file",accept:"image/*",multiple:true,onchange:e=>read([...e.target.files])}),keyBox(),box));
  document.body.append(wrap);
  async function read(files){
    box.textContent="";let rows=[],failed=[],w=null;const key=localStorage.getItem("bm_ai_key");
    for(const [i,f] of files.entries()){
      msg.textContent=`Reading screenshot ${i+1} of ${files.length}…`;
      try{
        if(key)rows=rows.concat(await ai(f,key));
        else{if(!w){await load();w=await Tesseract.createWorker("eng");await w.setParameters({preserve_interword_spaces:"1"})}
          rows=rows.concat(parse((await w.recognize(await prep(f))).data.text))}
      }catch(e){failed.push(`#${i+1}: ${(e&&e.message)||"could not read"}`)}
    }
    if(w)await w.terminate();
    const seen=new Set;rows=rows.filter(r=>{const k=r.ticket||[r.date,r.side,r.lots,r.entry,r.exit].join();return !seen.has(k)&&seen.add(k)});
    if(!rows.length){msg.textContent="No trades found. "+failed.join("; ");return}
    msg.textContent=`Found ${rows.length}. Compare each with your screenshot, fix anything wrong, then save.`+(failed.length?" Not read: "+failed.join("; "):"");
    const items=rows.map(r=>{
      const inp={},old=r.date&&dup(r),tick=el("input",{type:"checkbox",checked:!old,style:"width:auto"});
      const card=el("div",{className:"card"},el("label",{},tick,old?" Already logged":" Include"));if(r.warn)card.append(el("div",{className:"err",textContent:r.warn}));
      const g=el("div",{className:"row2"});
      for(const [k,t] of [["date","datetime-local"],["symbol","text"],["side","text"],["lots","number"],["entry","number"],["exit","number"],["pnl","number"],["open","datetime-local"],["sl","number"],["tp","number"],["swap","number"],["commission","number"]]){
        inp[k]=el("input",{type:t,value:r[k]??"",step:"any"});g.append(el("div",{},el("label",{textContent:k==="pnl"?"Profit / loss":k}),inp[k]))}
      card.append(g);box.append(card);return{inp,tick,r};
    });
    const rest=el("input",{type:"checkbox",style:"width:auto"});
    box.append(el("label",{},rest," Mark weekdays with no trades (between the first and last date) as “No trade”"),
      el("button",{className:"btn",textContent:"Save selected trades",onclick:async e=>{
        const list=[];
        for(const {inp,tick,r} of items){if(!tick.checked)continue;const v=k=>inp[k].value.trim();
          const t={acct:active,date:v("date"),symbol:v("symbol").toUpperCase(),side:v("side").toLowerCase(),lots:+v("lots"),entry:+v("entry"),exit:+v("exit"),pnl:+v("pnl"),fees:Math.round(-((+v("swap")||0)+(+v("commission")||0))*100)/100,sl:+v("sl")||null,tp:+v("tp")||null,open:v("open"),ticket:r.ticket||"",risk:/^XAU/.test(v("symbol").toUpperCase())&&+v("sl")>0&&(+v("entry")-+v("sl"))*(v("side").toLowerCase()==="buy"?1:-1)>0?Math.round(Math.abs(+v("entry")-+v("sl"))*+v("lots")*10000)/100:null,setup:"",mood:"",notes:"Imported from MT5"+(r.ticket?" #"+r.ticket:"")+(v("open")?". Opened "+v("open").replace("T"," "):""),shot:"",link:""};
          if(!t.date||!t.symbol||!/^(buy|sell)$/.test(t.side)||!(t.lots>0)||!(t.entry>0)||!(t.exit>0)||v("pnl")===""){msg.textContent="A selected trade has a missing or wrong field. Fix it or untick it.";wrap.scrollTop=0;return}
          list.push(t)}
        if(!list.length)return;e.target.disabled=true;
        try{
          for(const [i,t] of list.entries())await store.put(t.ticket?"t_mt5_"+t.ticket:"t_"+Date.now().toString(36)+i+Math.random().toString(36).slice(2,6),t);
          if(rest.checked){const have=new Set(trades.map(t=>t.date.slice(0,10))),ds=list.map(t=>t.date.slice(0,10)).sort();
            for(let d=new Date(ds[0]+"T12:00Z"),end=ds[ds.length-1];d.toISOString().slice(0,10)<=end;d.setUTCDate(d.getUTCDate()+1)){
              const k=d.toISOString().slice(0,10);if(d.getUTCDay()%6&&!have.has(k)&&!reviews[k])await store.put("d_"+k,{date:k,text:"No trade taken."})}}
          wrap.remove();render();toast(list.length+" trade(s) imported");
        }catch(x){msg.textContent="Saving stopped. Check your connection, then re-import: saved trades will show as already logged.";wrap.scrollTop=0;e.target.disabled=false}
      }}));
  }
}
const base=render;
render=function(){base();const top=document.querySelector("#app .top");
  if(top&&(tab==="dash"||tab==="trades")&&document.getElementById("nav").innerHTML)top.after(el("button",{className:"btn",style:"margin:0 0 14px",textContent:"Import MT5 screenshot",onclick:open}))};
if(document.getElementById("nav").innerHTML)render();
})();
