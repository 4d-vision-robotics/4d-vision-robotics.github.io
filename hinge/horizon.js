/* Show a prefix only. The fan applies all retained measurements at each
   future integer tick. Shaded interpolation joins samples for readability. */
(function(T,M,packets){
  "use strict";
  if(!T||!M||!packets)return;
  const $=id=>document.getElementById(id);
  const text=(id,s)=>{$(id).textContent=s;};
  const angle=x=>(x/M.rad).toFixed(5);
  const deg=x=>angle(x)+"°";
  const band=b=>deg(b[0])+" – "+deg(b[1]);
  const ticks=(s)=>s+" tick"+(s===1?"":"s");
  const source=a=>a.length===0?"the mechanical stop":a.length===1?"speed from "+a[0]:"captures "+a.join(" and ");
  const issue=$("issue"),ahead=$("ahead"),mode=$("mode"),rule=$("rule"),gaps=$("gaps"),pair=$("pair");
  const presets={
    gap:[12,3,"panel","fine",true], recover:[15,3,"panel","fine",true],
    stop:[40,3,"panel","fine",true], hidden:[40,3,"stud","fine",false]
  };
  const buttons=[...document.querySelectorAll("[data-scene]")];
  let prefix=[],current=null,locked=null;
  const pin=$("pin");
  pin.setAttribute("aria-describedby","pinHint");

  function paint() {
    if(!current)return;
    const svg=$("chart"),g=$("curve");
    g.replaceChildren();
    const put=(tag,attrs,value)=>{
      const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
      for(const [key,v] of Object.entries(attrs))node.setAttribute(key,v);
      if(value!==undefined)node.textContent=value;
      g.append(node);
    };
    const line=(x1,y1,x2,y2,cls)=>put("line",{x1,y1,x2,y2,class:cls});
    const label=(x,y,s,anchor="middle")=>put("text",{x,y,"text-anchor":anchor},s);
    const w=Math.max(250,Math.round(svg.clientWidth)),h=w<440?238:270;
    svg.setAttribute("viewBox","0 0 "+w+" "+h);
    const {k,n,history,proposals}=current;
    const j=history[history.length-1].k;
    const first=Math.max(0,Math.min(history[0].k-1,n-12));
    const last=Math.min(80,Math.max(first+12,n));
    const left=34,right=w-14,top=18,bottom=h-54;
    const X=t=>left+(t-first)*(right-left)/(last-first);
    const Y=v=>bottom-(v/M.limit)*(bottom-top);
    text("domain","Ticks "+first+"–"+last);
    if(n>k)put("rect",{x:X(k),y:top,width:X(n)-X(k),height:bottom-top,fill:"#f8e4c9"});
    for(const a of [0,25,50,75,100]) {
      const y=Y(a*M.rad);line(left,y,right,y,"axis");label(left-7,y+4,a,"end");
    }
    const steps=Math.max(1,Math.ceil((last-first)*32/(right-left)));
    for(let t=first;t<=last;t+=steps){
      line(X(t),bottom,X(t),bottom+3,"axis");
      label(X(t),h-10,t);
    }
    const fan=[];
    for(let t=j;t<=n;t++)fan.push({t,...T.enclose(history,t)});
    for (const [name,css] of [["basic","speed"],["joint","bound"]]) {
      const pts=idx=>fan.map(row=>[X(row.t),Y(row[name].band[idx])].join(","));
      const points=pts(0).concat(pts(1).reverse()).join(" ");
      if(j!==n)put("polygon",{points,class:css});
      else line(X(n),Y(fan[0][name].band[0]),X(n),Y(fan[0][name].band[1]),css);
    }
    line(X(k),top-4,X(k),bottom+3,"limit");
    line(X(n),top-4,X(n),bottom+3,"stop");
    // Number labels are separated from the data, even for h=0.
    if(n===k)label(X(n),11,"k=n",X(n)>w-30?"end":X(n)<50?"start":"middle");
    else if(X(n)-X(k)<26)label(X(n),11,"k→n","end");
    else {label(X(k),11,"k");label(X(n),11,"n");}
    for(const r of history){
      const x=X(r.k),y=Y(r.angle);
      line(x,Y(r.band[0]),x,Y(r.band[1]),"span");
      put("circle",{cx:x,cy:y,r:3.5,class:"reading"});
    }
    for(const r of prefix){
      if(r.k<first||r.status==="accepted")continue;
      const x=X(r.k),y=bottom+14;
      const a=Math.min(3.6,(X(first+1)-X(first))*.35);
      if(r.status==="lost"){
        line(x-a,y-3,x+a,y+3,"empty");
        line(x-a,y+3,x+a,y-3,"empty");
      }else put("circle",{cx:x,cy:y,r:a,class:"empty"});
    }
    const x=X(n),y=Y(proposals.pair.angle);
    put("path",{d:"M"+x+" "+(y-6)+"l6 6 -6 6 -6 -6Z",class:"estimate"});
    const missing=kind=>prefix.filter(r=>r.k>=first&&r.status===kind).map(r=>r.k).join(", ")||"none";
    text("curve-desc","Lost packets at "+missing("lost")+". Unmatched at "+missing("unmatched")+
      ". Readings at "+history.map(r=>r.k).join(", ")+". Issue "+k+", target "+n+
      ". Final target interval "+band(current.limits.joint.band)+". Proposed midpoint "+deg(proposals.pair.angle)+".");
  }

  function describePair(){
    const entry=current.limits.pairs[Number(pair.value)];
    if(!entry) {
      text("cost","One accepted observation is available. No pair can be formed.");
      text("candidate","The speed bound and mechanical stops still apply.");
      return;
    }
    const [i,j]=entry.ticks;
    text("cost","Gap g = "+(j-i)+". Ahead d = "+(current.n-j)+". Measurement radius "+deg(entry.measurement)+
      " plus motion allowance "+deg(entry.curvature)+".");
    text("candidate","Captures "+i+" and "+j+" alone give "+band(entry.band)+".");
  }
  function outputRow(body,items) {
    const tr=body.insertRow(),th=document.createElement("th");
    th.scope="row";th.textContent=items[0];tr.append(th);
    for(const v of items.slice(1))tr.insertCell().textContent=v;
  }
  function render(){
    const h=Number(ahead.value);
    issue.min=locked===null?0:Math.max(0,locked-8);
    issue.max=locked===null?80-h:locked;
    ahead.disabled=locked!==null;
    const k=Number(issue.value);
    prefix=T.prefix(packets,k,{horizon:h,gaps:gaps.checked,mode:mode.value,rule:rule.value});
    current=prefix[prefix.length-1];
    const {n,history,age,exposure,limits,proposals}=current;
    const j=history[history.length-1].k;
    const tuple=[k,h,rule.value,mode.value,gaps.checked];
    for(const b of buttons)b.setAttribute("aria-pressed",String(presets[b.dataset.scene].every((v,i)=>v===tuple[i])));
    text("pinText","Fix target at "+n);
    text("issueOut",k+" / "+issue.max);
    text("aheadOut",h+" · "+h*50+" ms");
    issue.setAttribute("aria-valuetext","Issue "+k+" of "+issue.max);
    ahead.setAttribute("aria-valuetext",ticks(h)+", "+h*50+" milliseconds");
    for(const [id,t] of [["j",j],["k",k],["n",n]])text(id,t+" · "+(t/20).toFixed(2)+" s");
    const msg={lost:"Packet lost.",unmatched:"Packet received. No unambiguous match.",accepted:"New reading accepted."};
    text("receipt",msg[current.status]+" "+(rule.value==="panel"?"Whole lid":"Stud only")+
      ", ±"+M.bounds[mode.value]+" mm depth. Outages "+(gaps.checked?"on.":"off."));
    text("exposure","Age "+age+" + horizon "+h+" = "+ticks(exposure)+" of extrapolation ("+exposure*50+" ms).");
    text("memory","Retained captures · "+history.map(r=>r.k).join(", "));
    text("basic",band(limits.basic.band));
    text("joint",band(limits.joint.band));
    text("lower","Lower limit from "+source(limits.joint.low)+".");
    text("upper","Upper limit from "+source(limits.joint.high)+".");
    const {low,high}=limits.joint;
    const active=low.length===2?low:high.length===2?high:null;
    pair.replaceChildren();
    for(const [idx,r] of limits.pairs.entries()){
      pair.add(new Option(r.ticks.join(" and "),String(idx)));
    }
    pair.disabled=!limits.pairs.length;
    if(pair.disabled)pair.add(new Option("No pair",""));
    else if(active)pair.selectedIndex=limits.pairs.findIndex(r=>r.ticks===active);
    else pair.selectedIndex=limits.pairs.length-1;
    describePair();
    const names={hold:"Hold",slope:"Slope",speed:"Speed",pair:"Pairs"};
    $("forecasts").replaceChildren();
    for(const [method,p] of Object.entries(proposals))
      outputRow($("forecasts"),[names[method],angle(p.raw),angle(p.angle),angle(p.common)]);
    $("history").replaceChildren();
    for(const r of history)
      outputRow($("history"),[r.k,r.support.map(s=>s[1]).join(", "),angle(r.band[0]),angle(r.band[1])]);
    paint();
  }
  function preset(name) {
    const [k,h,r,m,g]=presets[name];
    locked=null;pin.checked=false;issue.min=0;
    ahead.value=h;issue.max=80-h;issue.value=k;
    rule.value=r;mode.value=m;gaps.checked=g;
    render();
  }
  for(const b of buttons)b.addEventListener("click",()=>preset(b.dataset.scene));
  for(const c of [ahead,rule,mode,gaps])c.addEventListener("input",render);
  pin.addEventListener("input",()=>{locked=pin.checked?current.n:null;render();});
  issue.addEventListener("input",()=>{
    if(locked!==null) ahead.value=locked-Number(issue.value);
    render();
  });
  pair.addEventListener("input",describePair);
  $("explore").hidden=false;
  preset("gap");
  $("fallback").hidden=true;
  if(typeof ResizeObserver!=="undefined"){
    const resize=new ResizeObserver(()=>paint());
    resize.observe($("chart").parentElement);
  }else window.addEventListener("resize",paint);
})(globalThis.LidForecast,globalThis.LidMeasure,globalThis.LidPackets);
