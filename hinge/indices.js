(function(H,M,CaseView){
  "use strict";
  if(!H || !M || !CaseView) return;
  const $=id=>document.getElementById(id),put=(id,v)=>$(id).textContent=v;
  const fixed=(x,n=3)=>Math.abs(x)<.5*10**(-n)?(0).toFixed(n):x.toFixed(n).replace("-","−");
  const mm=x=>fixed(x)+" mm";
  const xyz=p=>"("+p.map(n=>fixed(n)).join(", ")+")";
  const uv=p=>"("+fixed(p.u)+", "+fixed(p.v)+")";
  const two=k=>String(k).padStart(2,"0");
  const stamp=k=>two(k)+" · "+(k/H.hz).toFixed(2)+" s";
  const mark={table:"table",panel:"lid panel",handle:"handle",occluder:"post",carrier:"base"};
  const hiddenBy={self:"Self-occlusion",external:"External occlusion",covered:"Static point covered","other link":"Occluded by another link"};
  const visible=s=>s==="visible"?"Visible":s==="outside"?"Outside":"Hidden";
  let a,b,t,u,v,history,active,stampLeft,stampRight;
  const presets=Array.from(document.querySelectorAll("[data-test]"));
  const status={origin:"",later:""};
  let summary="";
  function announce(){
    put("live",[summary,status.origin,status.later].filter(Boolean).join(" "));
  }
  function framePanel(id){
    const view=new CaseView($(id),{onPick:pick,onCursor:(x,y)=>{
      const k=id==="origin"?b:t;
      put("cursor","Frame "+two(k)+" · cursor ("+x+", "+y+") hits the "+mark[H.frame(k).measure(x,y).name]+". Enter applies p to both frames.");
    }});
    $(id).addEventListener("blur",()=>put("cursor",""));
    return view;
  }
  const left=framePanel("origin"),right=framePanel("later");
  function draw(view,k,observation,square){
    // CaseView accepts sparse rows because trails are disabled for this view.
    const rows=[];
    rows[k]={obs:observation,base:{pixel:{inside:true,u,v}}};
    status[view.button.id]="";
    if(document.activeElement===view.button) put("cursor","");
    view.render({rows},k,{prediction:square?"base":null,showTrail:false}).then(ok=>{
      if(!ok && view.button.dataset.frame!=="unavailable") return;
      status[view.button.id]=ok?"":"Frame "+two(k)+" image unavailable. Use the coordinates.";
      if(!ok) announce();
    });
  }
  function frames(r){
    const L=[b,u,v].join("/"),R=[L,t].join("/");
    if(L!==stampLeft){
      draw(left,b,{pixel:{u,v,inside:true},state:"visible"},false);
      stampLeft=L;
    }
    if(R!==stampRight){
      draw(right,t,r.tracked,true);
      stampRight=R;
    }
    const p=r.tracked.pixel,s=r.tracked.state;
    put("first","Ring at p = "+uv(r)+" px · "+mark[r.first.name]+".");
    const l=s==="visible"?"Ring":s==="outside"?"Outside image":"Diamond";
    put("second",l+" at "+uv(p)+" px. The square at p sees the "+mark[r.fixed.name]+".");
    put("identity","Source · "+mark[r.first.name]+" on the "+r.first.material.link+" frame, m = "+xyz(r.first.material.xyz)+" mm.");
    for(const [id,k] of [["a",a],["b",b],["t",t],["time",t]]){
      $(id).value=k;
      put(id+"-read",stamp(k));
      $(id).setAttribute("aria-valuetext","Frame "+k+", "+(k/H.hz).toFixed(2)+" seconds");
    }
    presets.forEach((p,i)=>p.setAttribute("aria-pressed",String(M.presets[i].every((n,j)=>n===[a,b,t,u,v][j]))));
  }
  function answer(r){
    function row(name,j,k,vector){
      return '<tr><th scope="row">'+name+' <span>M('+[a,j,k].join(",")+')</span></th>'+
        vector.map(n=>'<td>'+fixed(n)+'</td>').join("")+'</tr>';
    }
    put("caption","Coordinates in camera "+a+" · mm · p = "+uv(r)+" px");
    $("xyz").innerHTML=row("Source",b,b,r.sourceXYZ)+row("Material",b,t,r.trackXYZ)+row("Same pixel",t,t,r.sampleXYZ);
    put("travel",mm(r.displacement));put("error-fixed",mm(r.replacement));put("error-base",mm(r.baseError));
    const o=r.tracked;
    const why=o.state==="visible"?"The tracked point is visible.":o.state==="outside"?
      "The point projects outside the evaluation image. Only simulation supplies this position.":
      "The tracked point is hidden. "+hiddenBy[o.state]+". The "+mark[o.front]+" is "+mm(o.gap)+" closer along camera z at its projection.";
    const reason=b===t?"With b = t both queries select the very same point.":
      r.replacement<1e-7?"The two queries coincide to numerical precision.":
      r.first.name===r.fixed.name?"Both original-pixel rays hit the "+mark[r.fixed.name]+", but they hit different material coordinates.":
      "Pixel p now sees the "+mark[r.fixed.name]+" instead of the "+mark[r.first.name]+".";
    put("outcome",why+" "+reason);
    put("locations","Source hit · "+r.first.material.link+" "+xyz(r.first.material.xyz)+" mm. Evaluation hit at p · "+
      r.fixed.material.link+" "+xyz(r.fixed.material.xyz)+" mm. Compare local triples directly only on the same link.");
    put("depths","Camera "+b+" measures "+mm(r.first.depth)+" at p. Camera "+t+" measures "+mm(r.fixed.depth)+
      " at p. The transported point has depth "+mm(o.pixel.depth)+" in camera "+t+". The table uses the axes of camera "+a+".");
    put("command","python3 pointmaps.py --source "+b+" --pixel "+u+" "+v+" --time "+t+" --axes "+a);
    summary="Source "+b+", time "+t+", reference "+a+". "+$("first").textContent+" "+$("second").textContent+
      " "+$("outcome").textContent+" Same-pixel error "+mm(r.replacement)+", base-only error "+mm(r.baseError)+".";
    announce();
  }
  function cycle(r){
    const c=M.cycle(r),q=r.tracked.pixel;
    const enabled=c && q.u>=0 && q.v>=0 && q.u<=319 && q.v<=215;
    $("reverse").disabled=!enabled;
    put("reverse-reason",!c?"The reverse query would start outside the sensor.":enabled?"":"The projection lies within half a pixel of the boundary, beyond the input fields’ center limits.");
    if(!c){
      put("cycle-query","The projected location q = "+uv(q)+" px is outside frame "+t+".");
      put("cycle-result","A first hit is unavailable, so there is no return error to score.");
      $("zoom").innerHTML='<text x="150" y="116" font-size="18" text-anchor="middle" fill="white">Out of view</text>';
      put("vector","No in-frame measurement at q.");
      return;
    }
    put("cycle-query","At q = "+uv(q)+" px in frame "+t+", the first hit is on the "+mark[r.tracked.front]+". Bring it back to frame "+b+".");
    put("cycle-result","Return to p′ = "+uv(c.back.pixel)+" px ("+visible(c.back.state).toLowerCase()+"). The offset from the original point is "+fixed(c.pixels)+" px in the image and "+mm(c.spatial)+" in 3D.");
    const range=Math.max(3,Math.ceil(Math.max(Math.abs(c.du),Math.abs(c.dv))*1.13));
    const d=81/range,x=150+d*c.du,y=102+d*c.dv;
    let svg='<g stroke="#526476" stroke-width="1" fill="none">';
    for(let i=-3;i<=3;i++){
      svg+='<path d="M69 '+(102+27*i)+'h162M'+(150+27*i)+' 21v162"/>';
    }
    svg+='</g><g font-size="15" fill="#f4faf9"><text x="243" y="107">+u</text><text x="150" y="206" text-anchor="middle">+v</text>'+
      '<text x="57" y="107" text-anchor="end">−'+range+'</text><text x="150" y="16" text-anchor="middle">−'+range+'</text></g>'+
      '<circle cx="150" cy="102" r="'+2*d+'" fill="#90f7ee" fill-opacity=".06" stroke="#c0ede7" stroke-dasharray="4 4"/>'+
      '<path d="M150 102L'+x+' '+y+'" stroke="white" stroke-width="2"/>'+
      '<circle cx="150" cy="102" r="8" fill="none" stroke="#70e5dc" stroke-width="3"/>'+
      '<rect x="'+(x-4)+'" y="'+(y-4)+'" width="8" height="8" fill="#ffb16b"/>';
    $("zoom").innerHTML=svg;
    put("vector","Ring p → square p′. Horizontal change "+fixed(c.du)+" px, vertical change "+fixed(c.dv)+
      " px. Each axis spans ±"+range+" px. Dashed circle marks a 2 px tolerance.");
  }
  function peak(field){
    return history.reduce((top,r)=>r[field]>top[field]+1e-7?r:top);
  }
  function graph(){
    const same=peak("replacement"),base=peak("baseError"),now=history[t];
    const high=Math.max(10,Math.ceil(Math.max(same.replacement,base.baseError)/20)*20);
    const X=k=>62+478*k/80,Y=z=>190-160*z/high;
    const line=key=>history.map(r=>X(r.t)+","+Y(r[key])).join(" ");
    let svg='<g fill="#d6e6ed" font-size="17">';
    for(const y of [0,high/2,high]){
      svg+='<path d="M62 '+Y(y)+'H540" stroke="#45596c"/><text x="54" y="'+(Y(y)+6)+'" text-anchor="end">'+y+'</text>';
    }
    svg+='<text x="15" y="16">mm</text>';
    for(const k of [0,20,40,60,80]) svg+='<text x="'+X(k)+'" y="219" text-anchor="middle">'+k+'</text>';
    svg+='</g><g fill="none" stroke-width="3.4" stroke-linejoin="round">'+
      '<polyline stroke="#6be4d1" points="'+line("replacement")+'"/>'+
      '<polyline stroke="#ffb27e" stroke-dasharray="9 5" points="'+line("baseError")+'"/></g>'+
      '<path d="M'+X(t)+' 17V197" stroke="white" stroke-width="1.5"/>'+
      '<circle cx="'+X(t)+'" cy="'+Y(now.replacement)+'" r="8" fill="#0c1928" stroke="#6be4d1" stroke-width="3"/>'+
      '<rect x="'+(X(t)-4.5)+'" y="'+(Y(now.baseError)-4.5)+'" width="9" height="9" fill="#ffb27e" stroke="#0c1928"/>';
    $("curve").innerHTML=svg;
    put("here","Frame "+two(t)+" · "+visible(now.state));
    put("description","Now "+mm(now.replacement)+" for the same pixel and "+mm(now.baseError)+" for the base. "+
      "Largest same-pixel error "+mm(same.replacement)+" at "+two(same.t)+". "+
      (base.baseError<1e-7?"Base-only error stays zero to numerical precision.":"Largest base-only error "+mm(base.baseError)+" at "+two(base.t)+".")+
      " The graph joins integer frames. The first frame is shown for tied maxima.");
    $("peak").disabled=base.baseError<1e-7;
    if($("records").open){
      $("ledger").innerHTML=history.map(r=>'<tr'+(r.t===t?' aria-current="true"':'')+'><th scope="row">'+two(r.t)+
        '</th><td>'+visible(r.state)+'</td><td>'+fixed(r.replacement)+'</td><td>'+fixed(r.baseError)+'</td></tr>').join("");
    }
  }
  function show(newSource){
    active=M.evaluate(a,b,t,u,v);
    if(newSource) history=M.series(b,u,v);
    frames(active);answer(active);cycle(active);graph();
  }
  function pick(x,y){
    u=x;v=y;
    $("u").value=u;$("v").value=v;
    show(true);
  }
  function load(i){
    const data=M.presets[i];
    [a,b,t]=data;
    pick(data[3],data[4]);
  }
  function move(k){t=k;show(false);}
  for(const [i,button] of presets.entries()) button.addEventListener("click",()=>load(i));
  $("grazing").addEventListener("click",()=>load(6));
  $("reverse").addEventListener("click",()=>{
    const q=active.tracked.pixel;
    [b,t]=[t,b];
    pick(q.u,q.v);
  });
  $("ray").addEventListener("submit",e=>{e.preventDefault();pick($("u").valueAsNumber,$("v").valueAsNumber);});
  $("a").addEventListener("input",()=>{a=$("a").valueAsNumber;show(false);});
  $("b").addEventListener("input",()=>{b=$("b").valueAsNumber;show(true);});
  for(const id of ["t","time"]) $(id).addEventListener("input",()=>move($(id).valueAsNumber));
  $("peak").addEventListener("click",()=>move(peak("baseError").t));
  $("end").addEventListener("click",()=>move(80));
  $("records").addEventListener("toggle",()=>{if($("records").open)graph();});
  $("curve").addEventListener("click",e=>{
    const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform($("curve").getScreenCTM().inverse());
    move(Math.max(0,Math.min(80,Math.round(80*(pos.x-62)/478))));
  });
  load(2);
  $("study").hidden=false;
  $("fallback").hidden=true;
})(globalThis.Hinge,globalThis.MapLab,globalThis.CaseView);
