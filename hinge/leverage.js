/* Use the same gesture to turn two opposite queries. No network or storage. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id), put=(id,t)=>{$(id).textContent=t;};
  const L=Leverage, rad=L.rad;
  const presets=[[10,3,5,45,0],[10,3,5,45,90],[10,3,5,0,0],[10,3,5,90,0],[6,3,5,45,0]];
  const ids=["span","noise","radius","split","turn"];
  const n=(x,d=3)=>(Math.abs(x)<.5*10**-d?0:x).toFixed(d).replace("-","−");
  const mm=(x,d=3)=>n(x,d)+" mm";
  const xy=p=>p?"("+p.map(x=>n(x,3)).join(", ")+")":"—";
  const degree=x=>n(x/rad,3)+"°";
  const orig=[0,0];
  let exact=null,gridSteps=null;
  const svg=(tag,attrs)=>{
    const p=document.createElementNS("http://www.w3.org/2000/svg",tag);
    for(const [key,v] of Object.entries(attrs))p.setAttribute(key,v);
    return p;
  };
  function plot(id,box){
    const {pt,k,w,h,unit}=box;
    const layer=document.createDocumentFragment();
    function stroke(arr,cls){
      layer.append(svg("polyline",{points:arr.map(p=>pt(p).join(",")).join(" "),class:cls}));
    }
    function ring(at,r,cls){
      const [cx,cy]=pt(at);layer.append(svg("circle",{cx,cy,r,class:cls}));
    }
    function point(at,kind,cls){
      const [x,y]=pt(at);
      const shapes={cross:"M-10,0H10M0,-10V10",diamond:"M0,-5.5L5.5,0L0,5.5L-5.5,0Z",square:"M-4,-4H4V4H-4Z"};
      layer.append(svg("path",{class:cls,d:shapes[kind],transform:"translate("+x+","+y+")"}));
    }
    function basis(){
      const [x,y]=pt(orig);
      const step=unit*k;
      let d="";
      for(let a=(x%step+step)%step;a<w;a+=step)d+="M"+a+",0V"+h;
      for(let a=(y%step+step)%step;a<h;a+=step)d+="M0,"+a+"H"+w;
      layer.append(svg("path",{class:"mesh",d}));
      layer.append(svg("path",{class:"axis",d:"M0,"+y+"H"+w+" M"+x+",0V"+h}));
    }
    function note(t){
      const msg=svg("text",{x:w/2,y:h/2+5,class:"message","text-anchor":"middle"});
      msg.textContent=t;
      layer.append(msg);
    }
    basis();
    return {point,ring,stroke,note,show:()=>$(id).replaceChildren(layer)};
  }
  function cameras(v){
    const box=v.cameraBox;
    for(const [j,id] of ["a-map","b-map"].entries()){
      const p=plot(id,box);
      const q=v.panels[j];
      if(v.r>0)p.ring(orig,box.k*v.r,"orbit");
      if(q){
        p.stroke([orig,q.q],"ray");
        p.stroke([orig,q.rotated],"ray dashed");
        p.stroke(q.arc,"arc");
        p.stroke([q.rotated,q.z],"shift");
        p.point(q.q,"cross","exact");
        p.ring(q.rotated,7.3,"rotated");
        p.point(q.z,"diamond","mapped");
      }else p.note("No unique heading");
      p.show();
      put(j?"b-out":"a-out",q?mm(q.error,4):"—");
    }
    put("scale","Grid "+Number(box.unit.toPrecision(3))+" mm");
    $("cancel").disabled=v.balance===null;
    for(const id of ["turn","start","side","swap"])$(id).disabled=!v.pair||!v.r;
    $("split").disabled=!v.pair||!v.noise;
    $("terms").hidden=!v.pair;
    $("controls-note").hidden=!v.pair||!v.r;
    if(!v.pair){
      put("balance-note","The noise disks meet. Reduce the limit or increase spacing to guarantee a direction.");
      put("verdict","A permitted pair can collapse");
      put("result","Both marks can land on the true midpoint. A single measured location cannot constrain the rotation. No camera errors are reported for this example.");
      return;
    }
    const {a,b,terms:{m,chord:h},phi}=v.pair;
    const upper=Math.max(v.noise,2*v.r*Math.sin(Math.asin(2*v.noise/v.span)/2));
    put("mid",mm(m,4));put("chord-val",mm(h,4));
    $("midbar").style.width=(upper?100*m/upper:0)+"%";
    $("chordbar").style.width=(upper?100*h/upper:0)+"%";
    put("balance-note",!v.noise?"No endpoint noise. The fitted map leaves both cameras unchanged.":
      !v.r?"Both queries are at the midpoint. Rotation contributes zero displacement.":
      gridSteps!==null?"Best sampled split with N = "+gridSteps+". Turn the queries to keep the measured pair fixed.":
      exact!==null?"At this split m = h. Rotate the queries to test whether cancellation survives.":
      "At the cancellation split the two lengths agree. Try turning the queries afterward.");
    const equal=Math.abs(a.error-b.error)<1e-9;
    const opposite=phi<1e-9||phi>Math.PI-1e-9;
    const zero=Math.min(a.error,b.error)<1e-9;
    const verdict=equal?(zero?"Both positions are exact":"Equal error magnitudes"):
      zero?"One position is exact":opposite?"The same shift can help or hurt":"Different bearings, different errors";
    const hint=!v.noise?"There is no map error.":!v.r?"The two camera locations coincide.":
      m*h<1e-12?"Only one effect contributes.":equal?"The rotation chord and shift are perpendicular.":
      opposite?"One chord points along the shift. The other points against it.":
      "The two chords have opposite components along the common shift.";
    put("verdict",verdict);
    put("result","A misses by "+mm(a.error,4)+", B by "+mm(b.error,4)+". "+hint);
  }
  function construction(v){
    const {pair,surveyed,measured,midpoint,span,noise,delta,base,anchor,endpointBox,tangentBox}=v;
    const ends=plot("endpoints",endpointBox),tip=plot("tangent",tangentBox);
    for(const q of surveyed)ends.ring(q,noise*endpointBox.k,"disk");
    ends.stroke(surveyed,"survey");
    ends.stroke(measured,"measured");
    for(const i of [0,1]){
      ends.stroke([surveyed[i],measured[i]],"mistake");
      ends.point(surveyed[i],"cross","catalog");
      ends.ring(measured[i],5,"dot");
    }
    if(pair)ends.point(midpoint,"square","mean");
    ends.show();
    tip.ring(anchor,2*delta*tangentBox.k,"disk");
    tip.stroke([orig,anchor],"survey");
    tip.stroke([orig,base],"measured");
    tip.stroke([anchor,base],"mistake");
    if(v.corners.length)tip.stroke(v.corners,"corner");
    tip.point(anchor,"cross","catalog");
    tip.ring(orig,3.8,"origin");
    tip.ring(base,5,"dot");
    tip.show();
    const data=[["Left mark",surveyed[0],measured[0]],["Right mark",surveyed[1],measured[1]],
      ["Camera A",pair?.a.query,pair?.a.corrected],["Camera B",pair?.b.query,pair?.b.corrected]];
    $("numbers").replaceChildren(...data.map(([name,before,after])=>{
      const tr=document.createElement("tr");
      const th=document.createElement("th");th.scope="row";th.textContent=name;tr.append(th);
      for(const p of [before,after]){const cell=document.createElement("td");cell.textContent=xy(p);tr.append(cell);}
      return tr;
    }));
    if(!pair){
      put("end-note","The allowed error disks touch or overlap. The measured dots coincide at (0, 0), each "+mm(span/2)+" from its survey cross.");
      put("tangent-note","The measured baseline has zero length. The vector tip is at the origin, so there is no direction to read.");
      put("identity","Any rotation can map the common measured point to the surveyed midpoint.");
      put("prediction","The two surveyed marks remain distinct. Fitting their midpoint minimizes the sum of squares but cannot identify a heading.");
      put("heading","This failure is possible for the specified limit. Other allowed measurements can still give a usable pair.");
      return;
    }
    const {a,b,invariant,terms:{alpha,m,chord:h}}=pair;
    put("end-note","Each blue dot is "+mm(noise)+" from its survey cross. The square marks the new midpoint at "+xy(midpoint)+" mm. The measured span is "+mm(L.norm(base))+".");
    put("tangent-note","The original baseline points right from the black origin to the cross. "+(delta>1e-10?
      "The new baseline touches the circle of radius "+mm(2*delta)+" at the blue dot. The heading changes by "+degree(alpha)+".":"The difference vector vanishes. The original and measured baselines coincide."));
    put("identity","The two squared errors add to "+n(a.error**2+b.error**2,5)+" mm². The formula 2(m² + h²) gives "+n(invariant,5)+" mm².");
    put("prediction","With opposing chords on the x axis the errors would be "+mm(m+h,4)+" and "+mm(Math.abs(m-h),4)+". At a quarter turn both would be "+mm(Math.hypot(m,h),4)+".");
    put("heading","The actual fitted rotation is "+degree(-alpha)+". "+(v.balance===null?"No interior split is needed for this setting.":"At t ≈ "+degree(v.balance)+" the two contributions have equal length."));
  }
  function update(){
    const [span,noise,r,split,turn]=ids.map(id=>Number($(id).value));
    const t=exact??(split*rad);
    const v=LeverageView.view(span,noise,r,t,turn*rad);
    const labels=[span+" mm",noise+" mm",r+" mm",exact!==null?degree(t):split+"°",turn+"°"];
    ids.forEach((id,i)=>{put(id+"-val",labels[i]);$(id).setAttribute("aria-valuetext",labels[i]);});
    for(const b of document.querySelectorAll("[data-case]")){
      b.setAttribute("aria-pressed",String(exact===null&&presets[b.dataset.case].every((x,i)=>x===Number($(ids[i]).value))));
    }
    cameras(v);construction(v);
    put("setup","Spacing "+labels[0]+" · limit "+labels[1]+" · radius "+labels[2]+(v.pair?" · split "+labels[3]+" · turn "+labels[4]:" · collapsed pair"));
    const cmd="python3 leverage.py --span "+span+" --noise "+noise+" --radius "+r+
      " --angle "+Number((t/rad).toFixed(10))+" --turn "+turn;
    put("copy",cmd);put("cmd",cmd);
  }
  function preset(i){
    exact=null;gridSteps=null;
    ids.forEach((id,j)=>{$(id).value=presets[i][j];});update();
  }
  ids.forEach(id=>$(id).addEventListener("input",()=>{if(id!=="turn"){exact=null;gridSteps=null;}update();}));
  for(const b of document.querySelectorAll("[data-case]"))b.addEventListener("click",()=>preset(Number(b.dataset.case)));
  for(const [id,x] of [["start",0],["side",90],["swap",180]])$(id).onclick=()=>{$("turn").value=x;update();};
  $("cancel").onclick=()=>{
    gridSteps=null;
    exact=L.balance(...ids.slice(0,3).map(id=>Number($(id).value)));
    if(exact!==null){$("split").value=exact/rad;$("turn").value=0;update();}
  };
  preset(0);
  const requested=new URLSearchParams(location.search).get("steps");
  if(/^(?:1|2|4|8|16|32|64|128|256|512|1024)$/.test(requested)){
    gridSteps=Number(requested);
    const grid=L.grid(10,3,5,gridSteps);
    exact=grid.nodes[grid.best].t;
    $("split").value=exact/rad;
    update();
  }
  $("trial").hidden=$("construction").hidden=document.querySelector(".live-command").hidden=false;
  $("fallback").hidden=true;
})();