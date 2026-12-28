(function(F){
  "use strict";
  if(!F) return;
  const $=id=>document.getElementById(id),put=(id,value)=>$(id).textContent=value;
  const plan=F.read(location.search),pairs=F.pairs(plan);
  const presets=[...document.querySelectorAll("[data-pair]")];
  const key=p=>p.k+"-"+p.name;
  const names={inner:"Inside mark",stud:"Outer stud",rim:"Lid rim",base:"Base",deck:"Deck",post:"Post",anchor:"Table anchor"};
  const title=p=>(p.k-1)+" → "+p.k+" · "+names[p.name];
  const number=(v,n=3)=>Math.abs(v)<.5*10**(-n)?(0).toFixed(n):v.toFixed(n).replace("-","−");
  const length=v=>number(v)+" px";
  const vec=v=>"("+v.map(x=>number(x)).join(", ")+")";
  const sampler=plan && (typeof plan.rule==="number"?"adaptive with "+plan.rule+" mm span":plan.rule);
  const pairsBox=$("pair");
  pairsBox.replaceChildren(...pairs.map(p=>new Option(title(p),key(p))));
  function plot(m){
    const points=[[0,0],m.flow,m.camera];
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
    const fixed=$('fixed').checked,scale=fixed?37:Math.min(448/Math.max(.5,right-left),216/Math.max(.5,bottom-top),275);
    const unit=scale>=176?.25:scale>=88?.5:scale>=44?1:2;
    const X=u=>270+scale*(u-(fixed?0:(left+right)/2)),Y=v=>146+scale*(v-(fixed?0:(top+bottom)/2));
    const ox=X(0),oy=Y(0);
    let svg="";
    const spacing=unit*scale;
    for(let x=ox%spacing;x<540;x+=spacing)
      svg+='<path d="M'+x+' 0V292" stroke="#25374a"/>';
    for(let y=oy%spacing;y<292;y+=spacing)
      svg+='<path d="M0 '+y+'H540" stroke="#25374a"/>';
    svg+='<path d="M0 '+oy+'H540M'+ox+' 0V292" stroke="#547082" stroke-width="1.5"/>';
    const A="#6de8d0",B="#ffb274",R="#e3c1ff";
    function arrow(a,b,color,width,dash){
      const x=X(a[0]),y=Y(a[1]),dx=X(b[0])-x,dy=Y(b[1])-y;
      const long=Math.hypot(dx,dy);
      if(long<1e-5) return "";
      const head=Math.min(15,long*.36),angle=Math.atan2(dy,dx)*180/Math.PI;
      return '<g transform="translate('+x+' '+y+') rotate('+angle+')">'+
        '<path d="M0 0H'+(long-head*.6)+'" stroke="'+color+'" stroke-width="'+width+'"'+(dash?' stroke-dasharray="10 6"':'')+'/>'+
        '<path d="M'+long+' 0l-'+head+' '+(head*.5)+'v-'+head+'Z" fill="'+color+'"/></g>';
    }
    svg+=arrow(points[0],points[1],A,6,false)+arrow(points[0],points[2],B,3.4,true)+arrow(points[2],points[1],R,4,false);
    svg+='<circle cx="'+ox+'" cy="'+oy+'" r="5.8" fill="white" stroke="#0c1928" stroke-width="2"/>'+
      '<rect x="'+(X(m.camera[0])-6)+'" y="'+(Y(m.camera[1])-6)+'" width="12" height="12" fill="none" stroke="'+B+'" stroke-width="3"/>'+
      '<circle cx="'+X(m.flow[0])+'" cy="'+Y(m.flow[1])+'" r="11.5" fill="none" stroke="'+A+'" stroke-width="3"/>';
    $("plane").innerHTML=svg;
    put("spacing",unit+" px / square");
    put("pair-title",title(m));
    put("note","From the white dot, right is +u and down is +v. "+
        (m.error<1e-7?"The camera square and point ring coincide. The residual is zero.":
         "The residual goes from the camera square to the point ring.")+
        (!m.supported?" The ring is a hidden projection.":""));
    put("alt","Point "+vec(m.flow)+", camera "+vec(m.camera)+", residual "+vec(m.residual)+" px. "+$("note").textContent);
  }

  const row=(name,values)=>'<tr><th scope="row">'+name+'</th>'+values.map(x=>'<td>'+number(x)+'</td>').join("")+'</tr>';
  function display(m,cutoff,angle){
    plot(m);
    $("components").innerHTML=row("Point",[...m.flow,m.total])+row("Camera",[...m.camera,m.compensation])+
      row("Residual",[...m.residual,m.error]);
    const projection=(name,p)=>row(name,[p.u,p.v,p.depth??p.z]);
    $("positions").innerHTML=projection("Earlier P",m.origin)+projection("Later Q",m.end)+
      projection("Static P",m.predicted)+projection("Static P with error",m.estimate);
    put("coords","The last two rows project the earlier point in the later camera, first with the exact pose and then with "+
      number(angle,2)+"° rotation error. The camera coordinates before perturbation are "+vec(m.local)+" mm.");
    put("scalar","Difference of lengths "+length(m.difference)+". Length of the difference "+length(m.error)+".");
    put("world","World step "+number(m.step)+" mm · "+(m.moving?"Moving":"Stationary"));
    const positive=m.error>cutoff;
    const verdict=!m.supported?"Hidden endpoint":positive?(m.moving?"Motion detected":"False motion alarm"):
      (m.moving?"Motion missed":"Stationary point retained");
    put("verdict",verdict);
    put("why",m.supported?"Residual "+length(m.error)+(positive?" exceeds ":" is at most ")+cutoff+" px. "+
      (angle===0?"Both projections are visible.":"With the exact pose the residual is "+length(m.idealError)+"."):
      "The point is "+number(m.end.gap,2)+" mm behind the front surface in camera depth. The triangle uses its known 3D position. This pair cannot be scored as a visual match.");
    put("policy",!plan?"":(m.accepted?"The imported rule accepts":"The imported rule rejects")+" this endpoint ("+m.end.result+"). "+
      (!m.accepted?"The verdict above is before filtering.":!m.supported?"Accepted but excluded from scoring.":""));
    $("policy").hidden=!plan;
    const link="index.html?point="+m.name+"&frame=";
    $("source").href=link+(m.k-1)+"#lab";
    $("dest").href=link+m.k+"#lab";
    put("live",title(m)+". "+$("world").textContent+". "+verdict+". "+$("why").textContent+" "+$("policy").textContent);
  }
  function report(name,s){
    const rate=(n,d)=>d===0?"—":n+" / "+d;
    const counts=(label,a,b)=>'<tr><th scope="row">'+label+'</th><td>'+rate(a,s.moving)+'</td><td>'+rate(b,s.stationary)+'</td></tr>';
    return '<table><caption><strong>'+name+'</strong>'+s.kept+' kept · '+s.unsupported+' hidden · '+(s.moving+s.stationary)+' scored</caption>'+
      '<thead><tr><th scope="col">Signal</th><th scope="col">Missed<span>of moving</span></th><th scope="col">False alarm<span>of stationary</span></th></tr></thead>'+
      '<tbody>'+counts("Raw shift",s.rawMiss,s.rawAlarm)+counts("Residual",s.miss,s.alarm)+'</tbody></table>';
  }
  // Sweep the estimation error in 0.01 degree steps. All classifications
  // use unrounded residuals. Only report intervals on the sampled grid.
  function profile(p,cutoff,index){
    const rows=Array.from({length:101},(_,i)=>F.measure(p,(i-50)/100).error);
    const spans=[];
    let best=0;
    rows.forEach((v,i)=>{
      if(v<rows[best]) best=i;
      if(v<=cutoff){
        if(spans.length && spans.at(-1)[1]===i-1) spans.at(-1)[1]=i;
        else spans.push([i,i]);
      }
    });
    const high=Math.max(1,Math.ceil(Math.max(...rows,cutoff)));
    const X=i=>45+i*4.55,Y=y=>195-y*173/high;
    let svg='<g fill="#2c495a" font-size="18">';
    for(const y of [0,high/2,high]){
      svg+='<path stroke="#afc7c5" d="M45 '+Y(y)+'H500"/><text x="36" y="'+(Y(y)+6)+'" text-anchor="end">'+y+'</text>';
    }
    const degree=i=>number((i-50)/100,2)+"°";
    for(const i of [0,25,50,75,100])
      svg+='<text x="'+X(i)+'" y="227" text-anchor="middle">'+degree(i)+'</text>';
    svg+='</g><path d="M'+X(50)+' 14V195" stroke="#8ca3ab" stroke-width="1.5"/>'+
      '<path d="M45 '+Y(cutoff)+'H500" stroke="#a13e20" stroke-width="3" stroke-dasharray="9 5"/>'+
      '<polyline points="'+rows.map((v,i)=>X(i)+","+Y(v)).join(" ")+'" stroke="#06675e" stroke-width="4" fill="none"/>'+
      '<path d="M'+X(index)+' 14V195" stroke="#192f40" stroke-width="1.6"/>'+
      '<circle cx="'+X(index)+'" cy="'+Y(rows[index])+'" r="7" stroke="#122538" stroke-width="3" fill="white"/>';
    $("sweep").innerHTML=svg;
    put("sweep-pair",title(p)+" · cutoff "+cutoff+" px");
    put("bias-read",degree(index));
    $("bias").value=index-50;
    $("bias").setAttribute("aria-valuetext",degree(index)+", residual "+length(rows[index]));
    $("best").dataset.error=String(best-50);
    put("current",degree(index)+" gives "+length(rows[index]));
    const intervals=spans.map(([a,b])=>a===b?degree(a):degree(a)+" through "+degree(b)).join(" and ");
    put("range-read","Over 101 tested angles, the smallest residual is "+length(rows[best])+" at "+degree(best)+
      ". "+(spans.length?"At or below "+cutoff+" px on the sampled grid from "+intervals+".":"Every sample exceeds "+cutoff+" px."));
    const state=p.moving?(rows[index]<=cutoff?"Motion missed.":"Motion detected."):
      (rows[index]<=cutoff?"Correctly stationary.":"False motion alarm.");
    put("sweep-help",p.supported?state+" "+
      (p.moving?"A rotation error can shift the camera prediction toward the moving point. Minimizing one residual does not establish the camera pose.":
        "A stationary point can produce a large residual if the pose is wrong. Compare this angle on the moving lid."):
      "This endpoint is hidden. The curve is a geometric calculation only. There is no visual match to score.");
    const base="python3 motion.py --point "+p.name+" --frame "+p.k;
    put("command",base+" --angle "+((index-50)/100).toFixed(2)+"\n"+base+" --sweep");
    put("trial-info",title(p)+" · cutoff "+cutoff+" px");
    if($("profile").open){
      $("trials").innerHTML=rows.map((v,i)=>'<tr'+(i===index?' aria-current="true"':'')+
        '><th scope="row">'+degree(i)+'</th><td>'+number(v,5)+'</td><td>'+(v>cutoff?"Yes":"No")+'</td></tr>').join("");
    }
  }
  function setAngle(n){
    $("angle").value=String(n);
    update();
  }
  $("fixed").addEventListener("change",update);
  $("bias").addEventListener("input",()=>setAngle($("bias").valueAsNumber));
  $("best").addEventListener("click",()=>setAngle(Number($("best").dataset.error)));
  $("zero").addEventListener("click",()=>setAngle(0));
  $("profile").addEventListener("toggle",()=>{if($("profile").open) update();});
  $("sweep").addEventListener("click",event=>{
    const pos=new DOMPoint(event.clientX,event.clientY).matrixTransform($("sweep").getScreenCTM().inverse());
    setAngle(Math.round((pos.x-45)/4.55)-50);
  });
  function update(){
    const angle=$("angle").valueAsNumber/100,cutoff=$("cutoff").valueAsNumber;
    const trials=pairs.map(p=>F.measure(p,angle)),index=pairsBox.selectedIndex;
    const m=trials[index];
    $("prev").disabled=index===0;$("next").disabled=index===trials.length-1;
    put("angle-read",number(angle,2)+"°");put("cut-read",number(cutoff,1)+" px");
    $("angle").setAttribute("aria-valuetext",number(angle,2)+" degrees");
    $("cutoff").setAttribute("aria-valuetext",number(cutoff,1)+" pixels");
    for(const b of presets) b.setAttribute("aria-pressed",String(b.dataset.pair===key(m)));
    display(m,cutoff,angle);
    profile(m,cutoff,Math.round(angle*100)+50);
    const all=F.score(trials,cutoff,false);
    $("scores").innerHTML=report("Before visibility filtering",all)+
      (plan?report("With imported rule",F.score(trials,cutoff,true)):"");
    put("interpret","Apply the same "+number(cutoff,1)+" px cutoff to raw and compensated motion. "+
      "Both scores exclude hidden endpoints. The simulator counts a world step above 0.0000001 mm as moving. "+
      "Changing the estimated pose affects only the residual. A dash means the relevant class is empty.");
  }
  put("sampling","Frames 40–80 give 40 transitions at 20 Hz. Seven landmarks give 280 pairs. Requiring a visible starting point leaves "+pairs.length+
    ". A pair ending behind a surface is unsupported even if the visibility rule accepts it.");
  put("entry",plan?"Imported endpoint rule · "+sampler+" · τ = "+plan.tau+" mm. Its depth decisions stay fixed. The picker includes all source-visible pairs.":
      location.search?"The supplied rule is incomplete or invalid. Showing unfiltered pairs.":"To compare a fixed visibility rule, open this page from the evaluation section of the visibility lab.");
  for(const b of presets) b.addEventListener("click",()=>{pairsBox.value=b.dataset.pair;update();});
  $("prev").addEventListener("click",()=>{pairsBox.selectedIndex--;update();});
  $("next").addEventListener("click",()=>{pairsBox.selectedIndex++;update();});
  pairsBox.addEventListener("change",update);
  for(const id of ["angle","cutoff"]) $(id).addEventListener("input",update);
  $("reset").addEventListener("click",()=>{
    $("angle").value="0";$("cutoff").value="0.5";update();
  });
  pairsBox.value="41-post";update();
  $("fallback").hidden=true;$("work").hidden=false;
})(globalThis.FlowLab);
