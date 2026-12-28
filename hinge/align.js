/* Local SVG display and measurement ledger. No remote dependencies. */
(function(){
  "use strict";
  const R=HingeRegistration, V=AlignmentView;
  const $=id=>document.getElementById(id);
  const put=(id,v)=>{$(id).textContent=v;};
  const presets=[["case",60,0],["case",40,0],["wide",60,0],["short",0,1],["back",0,0]];
  const names={wide:["Front L","Front R"],back:["Back L","Back R"],short:["Probe L","Probe R"],
    case:["Deck","Front face"],four:["Front L","Front R","Back L","Back R"]};
  const fixed=(v,n=3)=>v===null?"—":(Math.abs(v)<.5*10**-n?0:v).toFixed(n).replace("-","−");
  const coord=(p,n=2)=>p?"("+p.map(q=>fixed(q,n)).join(", ")+")":"—";
  const svg=(tag,attrs)=>{
    const el=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [k,v] of Object.entries(attrs)) el.setAttribute(k,v);
    return el;
  };
  const node=(tag,text)=>{
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    return el;
  };
  function row(cells) {
    const tr=node("tr"),h=node("th",cells[0]);
    h.scope="row";
    tr.append(h,...cells.slice(1).map(x=>node("td",x)));
    return tr;
  }
  function grid(box) {
    const {width:w,height:h,origin,gain,unit}=box;
    const step=unit*gain/2;
    let path="";
    const first=n=>((n%step)+step)%step;
    for(let x=first(origin[0]);x<w;x+=step)path+="M"+x+",0V"+h;
    for(let y=first(origin[1]);y<h;y+=step)path+="M0,"+y+"H"+w;
    return svg("path",{d:path,class:"mesh"});
  }
  function plot(id,box,points,links,map) {
    const {screen,unit,gain}=box;
    const view=document.createDocumentFragment();
    view.append(grid(box));
    if(id==="world"){
      const [x,y]=screen([-360,190]);
      view.append(svg("rect",{x,y,width:720*gain,height:450*gain,rx:8,class:"field"}));
      view.append(svg("path",{class:"axis",d:"M"+screen([-345,0])+" L"+screen([345,0])+" M"+screen([0,-245])+" L"+screen([0,175])}));
      for(const name of ["post","carrier","reference","estimate"]) {
        view.append(svg("polygon",{class:"context "+name,points:map[name].map(p=>screen(p).join(",")).join(" ")}));
      }
    }
    // The two bars join measured and reference versions of the same pair.
    if(links && points.length>=2) {
      for(const key of ["target","now"]){
        view.append(svg("path",{class:"bar "+key,d:"M"+screen(points[0][key])+"L"+screen(points[1][key])}));
      }
    }
    for(const p of points) {
      view.append(svg("polyline",{class:"trail",points:p.path.map(x=>screen(x).join(",")).join(" ")}));
      view.append(svg("path",{class:"gap "+p.type,d:"M"+screen(p.target)+"L"+screen(p.now)}));
    }
    for(const p of points) {
      const [x,y]=screen(p.target);
      view.append(svg("path",{class:"survey",d:"M"+(x-8)+","+y+"h16 M"+x+","+(y-8)+"v16"}));
    }
    for(const p of points) {
      const [x,y]=screen(p.now);
      const attrs={class:"pin "+p.type,transform:"translate("+x+","+y+")"};
      const marker=p.type==="mark"?svg("circle",{...attrs,r:4.4}):
        svg("path",{...attrs,d:p.type==="eye"?"M0,-7L6.5,5H-6.5Z":"M-5,-5h10v10h-10Z"});
      view.append(marker);
    }
    $(id).replaceChildren(view);
    const scale=node("i");
    scale.style.width=(unit*gain/box.width*100)+"%";
    $(id+"-scale").replaceChildren(scale," "+Number(unit.toPrecision(3))+" mm");
  }
  const sheets=new Map();
  let token=0;
  async function photo(packet) {
    const local=++token, k=packet.k, sheet=Math.floor(k/9), j=k%9;
    const canvas=$("rgb"), g=canvas.getContext("2d");
    if(canvas.dataset.frame!==String(k)){
      canvas.dataset.frame="";
      g.clearRect(0,0,640,432);
      $("overlay").replaceChildren();
      $("notice").hidden=false;
      put("notice","Loading frame "+k+"…");
      if(!sheets.has(sheet)) {
        sheets.set(sheet,new Promise((ok,fail)=>{
          const img=new Image();
          img.onload=()=>img.naturalWidth===1944 && img.naturalHeight===1320 ? ok(img):fail();
          img.onerror=fail;
          img.src="rgb/case-"+sheet+".webp";
        }));
        if(sheets.size>3)sheets.delete(sheets.keys().next().value);
      }
      let img;
      try {img=await sheets.get(sheet);}
      catch{
        if(local===token){
          sheets.delete(sheet);
          put("notice","Image unavailable. Read the measurements alongside.");
          canvas.dataset.frame="unavailable";
        }
        return;
      }
      if(local!==token)return;
      g.drawImage(img,4+648*(j%3),4+440*Math.floor(j/3),640,432,0,0,640,432);
      $("notice").hidden=true;
      canvas.dataset.frame=String(k);
    }
    const marks=packet.observed.filter(p=>p.visible).map(({obs:{pixel:p}})=>
      svg("circle",{cx:p.u+.5,cy:p.v+.5,r:4,class:"target"}));
    const post=packet.post.obs.pixel;
    marks.push(svg("rect",{x:post.u-4.5,y:post.v-4.5,width:10,height:10,class:"check"}));
    $("overlay").replaceChildren(...marks.map(m=>{const outline=m.cloneNode();outline.setAttribute("class","outline");return outline;}),...marks);
  }
  function details(v,group){
    const {packet,marks,post,eye,full}=v;
    const labels=names[group],visible=labels.filter((_,i)=>packet.observed[i].visible);
    put("image-note","Clip "+packet.k+" · Circles mark visible fit points. The square is the post. "+
      (group==="short"?"The two probes are virtual marks on the table. ":"")+
      "Noise enters the measured XY coordinates after the visibility test.");
    const hidden=packet.observed.map((p,i)=>p.visible?null:labels[i]+" blocked by "+p.obs.front).filter(Boolean);
    put("observation",(hidden.length?hidden.join(". ")+". ":"Every selected mark is visible. ")+
      "Catalog and measured XY coordinates in millimeters. Only the fit marks enter the solver.");
    const cards=document.createDocumentFragment();
    const addCard=(label,target,raw,current)=>{
      const block=node("div");
      block.append(node("strong",label));
      for(const [title,p] of [["Reference",target],["Raw",raw],["Shown",current]]){
        const line=node("span",title);
        line.append(node("b",coord(p)));
        block.append(line);
      }
      cards.append(block);
    };
    let j=0;
    packet.observed.forEach((p,i)=>addCard(labels[i]+(p.visible?"":" · hidden"),p.survey,p.raw,p.visible?marks[j++].now:null));
    addCard("Post · check",post.target,post.raw,post.now);
    addCard("Camera · truth",eye.target,eye.raw,eye.now);
    $("records").replaceChildren(cards);
    const spans=R.baselines(packet.pairs);
    if(spans.length) {
      $("spans").replaceChildren(...spans.map(b=>row([visible[b.i]+" / "+visible[b.j],fixed(b.length),fixed(b.span),fixed(Math.abs(b.length-b.span))])));
    } else {
      const t=node("tr"),d=node("td","No visible pair");
      d.colSpan=4;t.append(d);$("spans").replaceChildren(t);
    }
    const corr=key=>spans.reduce((s,b)=>s+b[key],0)/Math.max(1,marks.length);
    put("sums",full?"Sum the dot and signed cross products of all raw and survey baselines. Divide by the number of marks ("+marks.length+") to recover the centered sums A = "+fixed(corr("dot"))+" and B = "+fixed(corr("cross"))+" mm².":"There is no baseline with a known heading. A single translation could align one point for any chosen rotation.");
    put("solution",full?"At 100% the angle is "+fixed(full.angle/Hinge.rad,4)+"° and the translation is "+coord(full.shift,4)+" mm. The post is held out of this fit.":"No correction is defined. The display stays in raw coordinates.");
    put("interpret",!full?"Restore a second mark to constrain the angle.":v.test.state==="fit"?"The full fit exceeds the 2 mm RMS limit. Check measurement error before changing the rule.":v.test.state==="post"?"The full fit passes the 2 mm RMS limit but fails the 8 mm post check.":"The full fit passes both lab limits. Can a rotation about the post still fool a one-point check?");
  }
  function update(){
    const n=Number($("tick").value),noise=Number($("noise").value),group=$("group").value;
    const v=V.view(n,group,noise,Number($("mix").value));
    const {marks,packet,shown,full,values:[raw,now,fit]}=v;
    const amount=Math.round(v.s*100)+"%";
    put("stamp",n);put("epsilon",noise.toFixed(1)+" mm");put("percent",full?amount:"unavailable");
    put("setup",$("group").selectedOptions[0].text+" · tick "+n+" · noise ≤ "+noise+" mm · "+(full?amount+" correction":"raw only"));
    $("tick").setAttribute("aria-valuetext","Tick "+n+", clip "+packet.k);
    $("noise").setAttribute("aria-valuetext",noise+" millimeters");
    $("mix").setAttribute("aria-valuetext",full?amount:"Fit unavailable");
    for(const id of ["mix","raw","full"])$(id).disabled=!full;
    if(!full)$("mix").value=0;
    put("clock","Clip "+packet.k+" · "+fixed(n/Hinge.hz,2)+" s");
    put("pair-name",marks.length>1?"First two marks":marks.length?"One mark":"No marks");
    plot("world",v.world,v.points,false,v.map);plot("pair",v.pair,marks.slice(0,2),true);plot("camera",v.zoom,[v.eye],false);
    put("orientation","Shown camera heading error "+fixed((R.slip(n).angle+shown.angle)/Hinge.rad,3)+"° about the vertical.");
    put("amount",full?amount:"Shown");
    $("values").replaceChildren(...["Fit RMS","Post","Camera"].map((label,i)=>row([label,fixed(raw[i]),fixed(now[i]),fixed(fit[i])])));
    const delta=now[2]-raw[2];
    const title=!full?"No usable pair":v.s===0?"Before alignment":Math.abs(delta)<.0005?"Camera error unchanged":delta>0?"Camera error rises":"Camera error falls";
    put("headline",title);
    put("reason",!full?"Only raw estimates are available. A hidden mark supplies no measurement.":
      "At "+amount+" the fit RMS is "+fixed(now[0])+" mm. The post misses by "+fixed(now[1])+" mm and the camera by "+fixed(now[2])+" mm.");
    put("used",marks.length+" of "+packet.observed.length);
    put("angle",fixed(shown.angle/Hinge.rad)+"°");put("shift",coord(shown.shift));
    for(const b of document.querySelectorAll("[data-preset]")){
      const [g,t,e]=presets[b.dataset.preset];
      b.setAttribute("aria-pressed",String(group===g&&t===n&&e===noise));
    }
    details(v,group);
    photo(packet);
  }
  function select([group,n,e]) {
    $("tick").value=n;$("group").value=group;$("noise").value=e;$("mix").value=100;update();
  }
  for(const b of document.querySelectorAll("[data-preset]"))b.addEventListener("click",()=>select(presets[b.dataset.preset]));
  for(const id of ["tick","group","noise","mix"]){
    $(id).addEventListener(id==="group"?"change":"input",()=>{
      if(id!=="mix"&&$("mix").disabled)$("mix").value=100;
      update();
    });
  }
  $("raw").onclick=()=>{$("mix").value=0;update();};
  $("full").onclick=()=>{$("mix").value=100;update();};
  const q=new URLSearchParams(location.search);
  const valid=R.groups.includes(q.get("group")) && /^\d{1,3}$/.test(q.get("tick")) &&
    Number(q.get("tick"))<=960 && Number(q.get("tick"))%20===0 &&
    /^(?:[0-4](?:\.[05])?|5(?:\.0)?)$/.test(q.get("noise"));
  select(valid?[q.get("group"),Number(q.get("tick")),Number(q.get("noise"))]:presets[0]);
  $("trial").hidden=$("audit").hidden=false;
  $("fallback").hidden=true;
})();
