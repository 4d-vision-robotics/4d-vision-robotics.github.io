/* A visible line always joins a packet's capture to its own arrival.
   All time labels denote ticks. Geometric quantities remain in mm. */
(function(root){
  "use strict";
  const $=id=>document.getElementById(id);
  const text=(id,t)=>{$(id).textContent=t;};
  const fixed=(n,d=3)=>n.toFixed(d);
  const signed=n=>(n<0?"−":"+")+fixed(Math.abs(n),5);
  const color="#075854",rust="#9a3e14",dark="#152e3d";
  function put(g,tag,params,caption){
    const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(params))el.setAttribute(k,v);
    if(caption!==undefined)el.textContent=caption;
    g.append(el);
    return el;
  }
  const label=(g,x,y,s,anchor="middle")=>put(g,"text",{x,y,"text-anchor":anchor},s);
  const line=(g,x1,y1,x2,y2,cls="line")=>put(g,"line",{x1,y1,x2,y2,class:cls});
  const dot=(g,cx,cy,fill)=>put(g,"circle",{cx,cy,r:4.5,fill,class:"point"});
  function route(plan){
    const g=$("routes"),log=plan.map.log;
    g.replaceChildren();
    const X=t=>75+t*3.34;
    label(g,2,34,"Capture","start");
    label(g,2,96,"Arrival","start");
    for(const y of [30,92])line(g,X(0),y,X(80),y);
    for(const m of log){
      const x=X(m.capture),y=X(m.received);
      const late=!m.applied;
      line(g,x,30,y,92,late?"old":"new");
      label(g,x,17,m.capture);
      label(g,y,112,m.received);
      dot(g,x,30,late?rust:color);
      dot(g,y,92,late?rust:color);
    }
    if(!log.length)label(g,202,65,"No deliveries yet");
    const info=log.map(m=>m.capture+" → "+m.received).join(", ");
    text("pack-desc",log.length?"Capture to arrival in ticks. "+info+".":"No correction received.");
    const current=plan.issue;
    const change=current<4?"The first correction has not arrived. Both policies use the uncorrected map.":
      current<44?"Only capture 0 has arrived. Its correction is the identity.":
      current<52?"Capture 40 arrived at 44. Capture 20 has not arrived.":
      current<64?"Capture 20 arrived at 52, after capture 40. Stamp ignores the dashed packet. Arrival applies it.":
      "Capture 60 arrived at 64. Both policies use it. The earlier disagreement has ended.";
    text("inboxText",change);
  }
  function travel(row){
    const g=$("meters");
    g.replaceChildren();
    const lo=38,hi=52;
    const X=t=>77+267*(t-lo)/(hi-lo);
    put(g,"rect",{x:X(40),width:X(50)-X(40),y:16,height:110,fill:"#d8e6d8"});
    for(const t of [40,45,50]){
      line(g,X(t),16,X(t),126);
      label(g,X(t),140,t);
    }
    const notes=[],margins=[];
    for(const [key,name,y] of [["burst","Stamp",46],["arrival","Arrival",100]]){
      const hit=row.results[key].hit;
      label(g,2,y+4,name,"start");
      line(g,X(lo),y,X(hi),y);
      if(!hit){label(g,201,y-10,"No forward ray");margins.push(name+" undefined");notes.push(name+" has no crossing.");continue;}
      const d=hit.travel,x=X(Math.min(hi,Math.max(lo,d)));
      const margin=5-hit.range;
      const fill=margin>=-1e-8?color:rust;
      if(d<lo||d>hi){
        const s=d<lo?1:-1;
        put(g,"path",{d:"M"+x+" "+y+"l"+s*9+" -6v12Z",fill});
      }else dot(g,x,y,fill);
      label(g,Math.max(110,Math.min(310,x)),y-11,fixed(d,5));
      margins.push(name+" "+signed(margin));
      notes.push(name+" travel "+fixed(d,5)+" mm.");
    }
    text("g-desc",notes.join(" ")+" Accept travel between 40 and 50 mm inclusive.");
    text("margin","Travel margin in mm · "+margins.join(" · ")+". Arrows mark values outside the displayed scale.");
  }
  function strip(rows,k){
    const svg=$("strip");
    svg.replaceChildren();
    const w=Math.max(260,Math.round($("pick").clientWidth));
    const start=5,end=w-5,unit=(end-start)/rows.length;
    svg.setAttribute("viewBox","0 0 "+w+" 78");
    const pattern=put(put(svg,"defs",{}),"pattern",{id:"hatch",width:5,height:5,patternUnits:"userSpaceOnUse"});
    put(pattern,"rect",{width:5,height:5,fill:"#f6dac3"});
    put(pattern,"path",{d:"M0 5L5 0M-1 1L1 -1M4 6L6 4",stroke:rust,"stroke-width":1.7});
    for(const r of rows){
      const x=start+r.forecast.k*unit;
      for(const [m,y] of [["burst",6],["arrival",30]]){
        put(svg,"rect",{x,y,width:Math.max(.5,unit-.45),height:20,
                        fill:r.results[m].pass?"#16695f":"url(#hatch)"});
      }
    }
    put(svg,"rect",{x:start+unit*k-1,y:3,width:unit+1.5,height:50,fill:"none",stroke:dark,"stroke-width":2});
    for(const i of [0,Math.floor(rows.length/2),rows.length-1]){
      label(svg,start+(i+.5)*unit,70,i,i===0?"start":i===rows.length-1?"end":"middle");
    }
  }
  function index(event,size){
    const rect=$("strip").getBoundingClientRect();
    return Math.max(0,Math.min(size-1,Math.floor((event.clientX-rect.left-5)*size/(rect.width-10))));
  }
  root.InspectionPlots={route,travel,strip,index};
})(globalThis);
