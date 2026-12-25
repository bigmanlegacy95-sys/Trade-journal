(()=>{
const NUM=/-?\d{1,3}(?: \d{3})+\.\d+|-?\d+\.\d+/g,n=s=>Number(s.replace(/ /g,""));
function parse(text){
  const L=text.replace(/[−—–]/g,"-").split("\n").map(x=>x.trim()).filter(Boolean),out=[];
  const head=/\b([A-Z][A-Z0-9]{2,}[A-Za-z0-9.#]*)\s*,?\s+(buy|sell)\s+(\d+(?:[.,]\d+)?)/i,date=/(20\d\d)[.\/-](\d\d)[.\/-](\d\d)\D{1,3}(\d\d:\d\d)(:\d\d)?/;
  L.forEach((l,i)=>{const h=l.match(head);if(!h)return;
    let d="",nums=null;
    for(let k=i;k<i+4&&k<L.length;k++){
      if(k>i&&head.test(L[k]))break;
      const m=L[k].match(date);if(m&&!d)d=`${m[1]}-${m[2]}-${m[3]}T${m[4]}`;
      const rest=(k===i?L[k].slice(h.index+h[0].length):L[k]).replace(new RegExp(date,"g")," ");
      const v=rest.match(NUM);if(v&&v.length>=3&&!nums)nums=v;
    }
    const sym=h[1].toUpperCase().replace(/^(XAUUSD|XAGUSD|BTCUSD|[A-Z]{6}).*/,"$1");
    out.push({date:d,symbol:sym,side:h[2].toLowerCase(),lots:n(h[3].replace(",",".")),entry:nums?n(nums[0]):"",exit:nums?n(nums[1]):"",pnl:nums?n(nums[nums.length-1]):""});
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
const dup=r=>trades.some(t=>t.symbol===r.symbol&&t.side===r.side&&t.lots===r.lots&&Math.abs(t.pnl-r.pnl)<.005&&t.date.slice(0,10)===r.date.slice(0,10)&&t.entry===r.entry);
function open(){
  const box=el("div"),msg=el("p",{textContent:"Choose screenshots of MT5 > History > Positions. Show the full rows."});
  const wrap=el("div",{style:"position:fixed;inset:0;z-index:40;background:#F3F5F9;color:#1F2937;overflow:auto;padding:20px 14px 60px"},
    el("div",{style:"max-width:620px;margin:auto"},el("button",{className:"btn s sm",textContent:"Close",onclick:()=>wrap.remove()}),el("h2",{textContent:"Import from MT5"}),msg,
    el("input",{type:"file",accept:"image/*",multiple:true,onchange:e=>read([...e.target.files])}),box));
  document.body.append(wrap);
  async function read(files){
    box.textContent="";let rows=[];
    try{await load();const w=await Tesseract.createWorker("eng");await w.setParameters({preserve_interword_spaces:"1"});
      for(const [i,f] of files.entries()){msg.textContent=`Reading screenshot ${i+1} of ${files.length}…`;rows=rows.concat(parse((await w.recognize(await prep(f))).data.text))}
      await w.terminate();
    }catch(e){msg.textContent="Could not read the screenshot. Check your connection and try again.";return}
    if(!rows.length){msg.textContent="No trades found. Use a clear screenshot of the MT5 History > Positions list.";return}
    msg.textContent=`Found ${rows.length}. Compare each with your screenshot, fix anything wrong, then save.`;
    const items=rows.map(r=>{
      const inp={},old=r.date&&dup(r),tick=el("input",{type:"checkbox",checked:!old,style:"width:auto"});
      const card=el("div",{className:"card"},el("label",{},tick,old?" Already logged":" Include"));
      const g=el("div",{className:"row2"});
      for(const [k,t] of [["date","datetime-local"],["symbol","text"],["side","text"],["lots","number"],["entry","number"],["exit","number"],["pnl","number"]]){
        inp[k]=el("input",{type:t,value:r[k],step:"any"});g.append(el("div",{},el("label",{textContent:k==="pnl"?"Profit / loss":k}),inp[k]))}
      card.append(g);box.append(card);return{inp,tick};
    });
    const rest=el("input",{type:"checkbox",style:"width:auto"});
    box.append(el("label",{},rest," Mark weekdays with no trades (between the first and last date) as “No trade”"),
      el("button",{className:"btn",textContent:"Save selected trades",onclick:async e=>{
        const list=[];
        for(const {inp,tick} of items){if(!tick.checked)continue;const v=k=>inp[k].value.trim();
          const t={acct:active,date:v("date"),symbol:v("symbol").toUpperCase(),side:v("side").toLowerCase(),lots:+v("lots"),entry:+v("entry"),exit:+v("exit"),pnl:+v("pnl"),fees:0,sl:null,tp:null,risk:null,setup:"",mood:"",notes:"Imported from MT5",shot:"",link:""};
          if(!t.date||!t.symbol||!/^(buy|sell)$/.test(t.side)||!(t.lots>0)||!(t.entry>0)||!(t.exit>0)||v("pnl")===""){msg.textContent="A selected trade has a missing or wrong field. Fix it or untick it.";wrap.scrollTop=0;return}
          list.push(t)}
        if(!list.length)return;e.target.disabled=true;
        try{
          for(const [i,t] of list.entries())await store.put("t_"+Date.now().toString(36)+i+Math.random().toString(36).slice(2,6),t);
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
