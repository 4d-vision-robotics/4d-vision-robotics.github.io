/* Coordinate the two projections of a single camera sample. */
(function (M,frames) {
  "use strict";
  if (!M||!frames) return;
  const $=id=>document.getElementById(id);
  const text=(id,value)=>{$(id).textContent=value;};
  const fmt=(v,n=4)=>v.toFixed(n);
  const mm=v=>fmt(v)+" mm";
  const degrees=v=>fmt(v/M.rad,5)+"°";
  const interval=b=>b?degrees(b[0])+" – "+degrees(b[1]):"—";
  const nameOf=m=>m[0].toUpperCase()+m.slice(1);
  const at=(p)=>[M.origin[1]-p[1],p[2]-M.origin[2]];
  function svg(parent,tag,attrs,content) {
    const s=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,v] of Object.entries(attrs)) s.setAttribute(key,v);
    if(content!==undefined) s.textContent=content;
    parent.append(s);
    return s;
  }
  function line(parent,a,b,css) {
    svg(parent,"line",{x1:a[0],y1:a[1],x2:b[0],y2:b[1],class:css});
  }
  function drawCamera(rows,k,slot) {
    const j=k%9,src="rgb/case-"+Math.floor(k/9)+".webp";
    const photo=$("photo");
    if(photo.getAttribute("href")!==src) photo.setAttribute("href",src);
    $("crop").setAttribute("viewBox",[4+648*(j%3),4+440*Math.floor(j/3),640,432].join(" "));
    const rings=$("rings");
    rings.replaceChildren();
    for(const row of [...rows.filter(r=>r.slot!==slot),rows[slot]]) {
      const active=row.slot===slot;
      const g=svg(rings,"g",{transform:"translate("+(row.u+.5)+" "+(row.v+.5)+")",fill:"none"});
      for(const outline of [true,false]) {
        const pen={stroke:outline?"#071d2e":active?"#fff478":"#ffffff","stroke-width":outline?3:1.4};
        svg(g,"circle",{cx:0,cy:0,r:active?7:4,...pen});
        if(active) svg(g,"path",{d:"M-11 0H-3M3 0H11M0 -11V-3M0 3V11",...pen});
      }
    }
    text("countDots","k "+k+" · slot "+slot+" · "+rows.length+(rows.length===1?" dot":" dots"));
  }
  function diagram(p,f) {
    const g=$("drawing");
    g.replaceChildren();
    const q=at(p.point), nearest=at(M.location(f.name,f.theta));
    const distance=Math.hypot(q[0]-nearest[0],q[1]-nearest[1]);
    const center=q.map((v,i)=>(v+nearest[i])/2);
    const factor=50/Math.max(4,distance/2+(f.disk||0)+1);
    const label=(x,y,value,anchor="start")=>svg(g,"text",{x,y,"text-anchor":anchor},value);
    function plane(parent,s,x,y,offset,zoom) {
      const pos=v=>[x+(v[0]-offset[0])*s,y-(v[1]-offset[1])*s];
      const pivot=pos([0,0]), measured=pos(q), best=pos(nearest);
      const path=t=>pos(at(M.location(f.name,t)));
      const a=path(0),b=path(M.limit);
      if(!zoom){
        line(parent,[7,y],[184,y],"guide");
        line(parent,[x,24],[x,193],"guide");
        line(parent,pivot,a,"leg");
        line(parent,pivot,b,"leg");
        svg(parent,"circle",{cx:x,cy:y,r:2.5,fill:"#435765"});
      }
      const R=f.r*s;
      svg(parent,"circle",{cx:pivot[0],cy:pivot[1],r:R,fill:"none",class:"full"});
      svg(parent,"path",{d:"M"+a.join(" ")+" A"+R+" "+R+" 0 0 0 "+b.join(" "),fill:"none",class:"good"});
      if(f.disk!==null) svg(parent,"circle",{cx:measured[0],cy:measured[1],r:s*f.disk,class:"cell"});
      line(parent,measured,best,"dash");
      const width=zoom?3.2:2.6;
      svg(parent,"rect",{x:best[0]-width,y:best[1]-width,width:width*2,height:width*2,class:"nearest"});
      const [u,v]=measured;
      const n=zoom?5:3.5;
      line(parent,[u-n,v-n],[u+n,v+n],"cross");
      line(parent,[u-n,v+n],[u+n,v-n],"cross");
    }
    plane(g,.58,95,108,[0,0],false);
    label(8,16,"Side view");
    label(102,28,"+z");
    label(184,121,"−y","end");
    label(8,207,"0° to 100°");
    label(194,16,"Detail");
    svg(g,"rect",{x:194,y:47,width:120,height:120,fill:"#fffdf8",stroke:"#bbaa92"});
    plane(svg(g,"g",{"clip-path":"url(#window)"}),factor,254,107,center,true);
    const bar=[.1,.2,.5,1,2,5,10,20,50,100].filter(v=>v*factor<57).pop();
    line(g,[194,181],[194+bar*factor,181],"good");
    label(314,184,bar+" mm","end");
    label(194,207,f.disk===null?"No slice":"Ball slice");
    text("planeTag","x = "+M.mobile[f.name][0]+" mm");
    text("plotDesc","The observed point projects to "+mm(q[0])+" along negative y and "+mm(q[1])+
         " along positive z relative to the pivot. The nearest allowed opening for "+f.name+" is "+degrees(f.theta)+
         ". "+(f.disk===null?"The uncertainty ball misses the plane.":"The disk radius is "+mm(f.disk)+"."));
  }
  const time=$("time"),mode=$("mode"),slot=$("slot"),mark=$("mark");
  const presets=[...document.querySelectorAll("[data-pick]")];
  let rows=[];
  function render(preferred=Number(slot.value)) {
    const k=Number(time.value);
    rows=M.inspect(frames[k],mode.value);
    if(slot.options.length!==rows.length) {
      slot.replaceChildren(...rows.map(r=>new Option(String(r.slot),String(r.slot))));
    }
    const i=Math.min(preferred,rows.length-1);
    slot.value=String(i);
    const name=mark.value, row=rows[i], f=row.fits.find(z=>z.name===name);
    text("tick",k+" · "+fmt(k/20,2)+" s");
    time.setAttribute("aria-valuetext","Capture "+k+" of 80 at "+fmt(k/20,2)+" seconds");
    for(const b of presets) b.setAttribute("aria-pressed",String(b.dataset.pick===[k,i,name].join(",")));
    drawCamera(rows,k,i);
    diagram(row,f);
    text("radius",mm(row.radius));
    text("circle",mm(f.circle));
    text("arc",mm(f.arc));
    text("dx",mm(f.gap));
    const compatible=f.band!==null;
    const reason=compatible?"The arc fits.":f.circle<=row.radius?
      "The circle fits, but the allowed arc misses.":"Even the full circle misses.";
    text("verdict","Capture "+k+", slot "+i+" as "+name+". "+reason+" "+
      (compatible?"Compatible openings "+interval(f.band)+".":"No compatible opening.")+
      (row.stationary.length?" Fixed fit at the "+row.stationary.join(" and ")+".":""));
    text("section",(f.disk===null?"The ball misses the candidate plane.":"The plane cuts a disk of radius "+mm(f.disk)+".")+
      " The nearest allowed opening is "+degrees(f.theta)+". Distances above include Δx.");
    text("pixel","Slot "+i+" is at pixel ("+fmt(row.u,2)+", "+fmt(row.v,2)+"). Optical depth "+mm(row.depth)+" ± "+M.bounds[mode.value]+" mm.");
    text("position","Carrier position ("+row.point.map(x=>fmt(x)).join(", ")+") mm.");
    const fits=row.fits.filter(z=>z.band);
    text("fit","Fixed candidates "+(row.stationary.join(", ")||"none")+". Moving candidates "+
      (fits.map(z=>z.name).join(", ")||"none")+".");
    const panel=M.decide(rows,"panel");
    for(const rule of ["circle","stud","panel"]) {
      const answer=M.decide(rows,rule);
      text("rule"+nameOf(rule),answer?degrees(answer.angle):"No reading");
    }
    text("sources",panel?"Whole-lid interval "+interval(panel.band)+" from "+
      panel.support.map(([j,n])=>n+" in slot "+j).join(" and ")+".":"No unambiguous lid observations.");
    text("caption","Capture "+k+" · "+(mode.value==="fine"?"fine":"coarse")+" depth");
    const body=$("catalog");
    body.replaceChildren();
    for(const r of rows) {
      const tr=body.insertRow();
      tr.setAttribute("aria-current",String(r.slot===i));
      const th=document.createElement("th");
      th.scope="row";th.textContent=String(r.slot);
      tr.append(th);
      const possible=r.fits.filter(z=>z.band);
      tr.insertCell().textContent=r.stationary.join(", ")||"—";
      tr.insertCell().textContent=possible.map(z=>z.name).join(", ")||"—";
      tr.insertCell().textContent=possible.map(z=>z.band.map(v=>fmt(v/M.rad,3)).join(" – ")).join(", ")||"—";
    }
  }
  for(const control of [time,mode,slot,mark]) control.addEventListener("input",()=>render());
  for(const button of presets) button.addEventListener("click",()=>{
    const [k,i,name]=button.dataset.pick.split(",");
    time.value=k; mark.value=name; render(Number(i));
  });
  $("camera").addEventListener("click",e=>{
    if(e.detail===0) {render((Number(slot.value)+1)%rows.length);return;}
    const rect=$("camera").getBoundingClientRect();
    const u=320*(e.clientX-rect.left)/rect.width-.5;
    const v=216*(e.clientY-rect.top)/rect.height-.5;
    const d=r=>Math.hypot(r.u-u,r.v-v);
    render(rows.reduce((a,b)=>d(a)<=d(b)?a:b).slot);
  });
  time.value="40";mark.value="stud";mode.value="fine";
  render(2);
  $("measure").hidden=false;
  $("fallback").hidden=true;
})(globalThis.LidMeasure,globalThis.LidPackets);
