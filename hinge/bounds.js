(function(){
  "use strict";
  const V=BoundsView, L=Leverage;
  const $=id=>document.getElementById(id);
  const put=(id,v)=>{$(id).textContent=v;};
  const n=(v,d=5)=>v.toFixed(d);
  const mm=(v,d=5)=>n(v,d)+" mm";
  const deg=(x,d=3)=>Number((x/L.rad).toFixed(d))+"°";
  const node=(name,text)=>{
    const el=document.createElement(name);el.textContent=text;return el;
  };
  const svg=(name,attrs,text)=>{
    const el=document.createElementNS("http://www.w3.org/2000/svg",name);
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
    if(text!==undefined)el.textContent=text;
    return el;
  };
  let g=V.bracket(8),selected=g.worst,scale=null;
  const narrow=matchMedia("(max-width:520px)");
  function draw(printing=false) {
    const compact=!printing&&narrow.matches;
    const c=V.chart(g,selected,$("zoom").checked,compact);
    scale=c;
    const {x0,x1,y0,y1,x,y,W,H,first,last,count,top,bottom}=c;
    const chart=$("chart");
    chart.setAttribute("viewBox","0 0 "+W+" "+H);
    const layer=document.createDocumentFragment();
    const path=(pts,cls)=>layer.append(svg("polyline",{points:pts.map(v=>v.join(",")).join(" "),class:cls}));
    const label=(a,b,t,anchor="middle")=>layer.append(svg("text",{x:a,y:b,"text-anchor":anchor},t));
    const left=x(selected),right=x(selected+1),cap=y(g.intervals[selected]);
    const band=Math.max(3,right-left);
    layer.append(svg("rect",{x:Math.min(x1-band,Math.max(x0,(left+right-band)/2)),y:y0,width:band,height:y1-y0,class:"band"}));
    const digits=top-bottom<.05?4:top-bottom<.5?3:top-bottom<3?2:1;
    for(let j=0;j<=5;j++){
      const value=bottom+(top-bottom)*j/5;
      path([[x0,y(value)],[x1,y(value)]],"grid");
      label(x0-9,y(value)+4,n(value,digits),"end");
    }
    const ticks=Math.min(compact?2:4,count);
    for(let j=0;j<=ticks;j++){
      const i=first+count*j/ticks;
      label(x(i),y1+20,deg(g.nodes[i].t),j===0?"start":j===ticks?"end":"middle");
    }
    label((x0+x1)/2,H-5,"Split angle");
    path(c.stairs,"caps");
    path(c.dense,"profile");
    path([[left,cap],[right,cap]],"cap");
    if(count<=64){
      for(const [a,b] of c.nodes)layer.append(svg("circle",{cx:a,cy:b,r:count<=16?3.8:2,class:"node"}));
    }
    for(const j of [selected,selected+1]){
      const cy=y(g.nodes[j].total);
      path([[x(j),cap],[x(j),cy]],"stem");
      layer.append(svg("circle",{cx:x(j),cy,r:4,class:"end"}));
    }
    if(g.best>=first&&g.best<=last){
      const u=x(g.best),v=y(g.lower);
      layer.append(svg("polygon",{points:[[u,v-7],[u+7,v],[u,v+7],[u-7,v]].map(p=>p.join(",")).join(" "),class:"best"}));
    }
    chart.replaceChildren(layer);
    put("nodes",count===g.steps?(g.steps+1)+" nodes":"Nodes "+first+"–"+last+" of 0–"+g.steps);
    put("annotation",count>64?"Small dots are hidden at this density. The diamond marks the best sample. Zoom to inspect individual nodes.":
      "Dots are samples. The curve uses extra angles for illustration only. "+(count<g.steps?"Zoom follows the inspected interval. ":"")+"Choose an interval on the plot or with the slider.");
  }
  function inspectInterval(i){
    selected=i;
    const a=g.nodes[i],b=g.nodes[i+1];
    const span=deg(a.t,4)+" to "+deg(b.t,4);
    $("index").value=i;
    $("index").setAttribute("aria-valuetext","Interval "+(i+1)+" of "+g.steps+", "+span);
    put("range",(i+1)+" / "+g.steps);
    put("caption",span+" · nodes "+i+" and "+(i+1));
    $("ends").replaceChildren(...[["Shift m","m"],["Chord h","chord"],["Sum F","total"]].map(([label,key],j)=>{
      const tr=document.createElement("tr"),th=node("th",label);th.scope="row";
      const cells=[a,b].map(p=>node("td",n(p[key])));
      if(j<2)cells[j].className="use";
      tr.append(th,...cells);return tr;
    }));
    put("formula",n(a.m)+" + "+n(b.chord)+" ≈ "+mm(g.intervals[i])+". "+(i===g.worst?
      "This interval sets the global upper bound.":"This cap is below the highest cap."));
    draw();
  }
  function route(){
    const stamp=Number($("stamp").value),eps=Number($("noise").value);
    const data=V.transfer(g.steps,stamp,eps);
    put("stamp-out",stamp+" · "+n(stamp/20,1)+" s");put("noise-out",eps+" mm");
    $("stamp").setAttribute("aria-valuetext","Tick "+stamp+", "+n(stamp/20,1)+" seconds");
    $("noise").setAttribute("aria-valuetext",eps+" millimeters");
    put("snapshot","Tick "+stamp+" · clip "+HingeRegistration.tick(stamp)+" · radius "+mm(data.records[0].p.lever,3)+
      " · limit "+eps+" mm · "+g.steps+" "+(g.steps===1?"interval":"intervals"));
    put("maximum",data.max+" mm");
    for(const {p,g:row,url} of data.records){
      const prefix=p.group;
      $(prefix+"-link").href=url;
      const stats=[["Observed error",p.error],["Peak lower bound",row.lower],["Peak upper bound",row.upper],["Separate maxima",row.simple]];
      $(prefix+"-measures").replaceChildren(...stats.map(([label,value])=>{
        const div=document.createElement("div");
        div.append(node("dt",label),node("dd",mm(value,5)));return div;
      }));
      const ruler=$(prefix+"-track");
      const stripe=(v,name)=>{
        const bar=node("i","");bar.className=name;bar.style.left=100*v/data.max+"%";return bar;
      };
      const band=stripe(row.lower,"interval");
      band.style.width=100*row.gap/data.max+"%";
      ruler.replaceChildren(band,stripe(row.simple,"simple"),stripe(p.error,"observed"));
    }
    put("route-note",!eps?"With zero detector error, both pairs recover the map at capture to numerical precision. A delay can change that result.":
      "An observed miss can be smaller than the lower bound on the maximum. It uses one particular bearing and one realized pair of detector errors. Thin intervals may look like a single line. Compare the numbers.");
    put("guarantee",(eps?"At this limit, "+data.plan.n+" equal intervals suffice for a gap below 0.02 mm.":"At zero noise, one interval already gives zero gap.")+" On the doubling schedule use "+
      data.plan.power+". The current theoretical gap limit is "+mm(data.guarantee)+".");
    put("plan","Set N to "+data.plan.power);
    $("plan").dataset.n=data.plan.power;
    put("scene-cli","python3 leverage.py --scene "+stamp+" --noise "+eps+" --steps "+g.steps);
  }
  function refine(steps){
    g=V.bracket(steps);
    $("steps").value=steps;
    $("coarser").disabled=steps===1;
    $("finer").disabled=steps===1024;
    $("index").max=steps-1;
    $("index").disabled=steps===1;
    put("print-setup","N = "+steps+" · L = 10 mm · ε = 3 mm · r = 5 mm · Approximate numerical bounds");
    put("bound",n(g.lower)+" to "+mm(g.upper));
    put("low","Node "+g.best+" · "+deg(g.nodes[g.best].t,4));
    put("high","Interval "+(g.worst+1)+" of "+steps);
    put("gap",mm(g.gap));
    put("summary","With "+(steps+1)+" nodes the gap is "+(g.gap<.02?"below":"above")+
      " 0.02 mm. The theoretical gap limit is "+mm(V.ceiling(3,steps))+". All numbers are rounded.");
    $("witness").href="leverage.html?steps="+steps;
    inspectInterval(g.worst);
    route();
  }
  $("steps").onchange=()=>refine(Number($("steps").value));
  $("coarser").onclick=()=>refine(Math.max(1,g.steps/2));
  $("finer").onclick=()=>refine(Math.min(1024,g.steps*2));
  $("index").oninput=()=>inspectInterval(Number($("index").value));
  $("highest").onclick=()=>inspectInterval(g.worst);
  $("zoom").onchange=()=>draw();
  $("chart").addEventListener("click",ev=>{
    const mat=$("chart").getScreenCTM();
    if(!mat)return;
    const q=new DOMPoint(ev.clientX,ev.clientY).matrixTransform(mat.inverse());
    if(q.y>=scale.y0-4 && q.y<=scale.y1+4)inspectInterval(scale.fromX(q.x));
  });
  $("stamp").oninput=route;$("noise").oninput=route;
  $("revisit").onclick=()=>{$("stamp").value=960;route();};
  $("reset").onclick=()=>{$("stamp").value=0;$("noise").value=1;route();};
  $("plan").onclick=()=>refine(Number($("plan").dataset.n));
  narrow.addEventListener("change",()=>draw());
  window.addEventListener("beforeprint",()=>draw(true));
  window.addEventListener("afterprint",()=>draw());
  $("stamp").value=0;$("noise").value=1;$("zoom").checked=false;
  refine(8);
  $("trial").hidden=$("transfer").hidden=false;
  $("fallback").hidden=true;
})();