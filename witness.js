// Coordinate readings in tenths of a millimeter, time index at ten samples per second.
// Retain integer numerator/denominator pairs until display or drawing.
(()=>{
"use strict";
const $=id=>document.getElementById(id);
const f=(x,n=3)=>String(+x.toFixed(n));
const ids=[0,25,50,75,100],checks=ids.map(k=>$("at-"+k));
const presets=[...$("trials").querySelectorAll("button")];
const fields=["speed","clock","bias","radius","bound","fault","probe"].map($);
const trials=[
  [10,100,6,4,60,0,10,0,[]],
  [10,100,6,4,60,0,10,0,[0,50,100]],
  [10,100,6,4,60,0,0,1,[0,50,100]],
  [10,100,6,4,30,0,8,0,[100]],
  [0,100,6,4,60,0,0,0,[0,100]],
  [10,50,6,4,60,20,10,0,[0,50,100]],
  [3,100,0,0,0,0,3,0,[0,100]]
];
const sky="#88dbff",teal="#88edcd",orange="#ffb879",ink="#e6f0ff",grid="#445e72",red="#ffb299";
const txt=(x,y,s,fill=ink,anchor="start")=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" text-anchor="'+anchor+'">'+s+'</text>';
const line=(x,y,X,Y,color=grid,width=1.2,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>';
const circle=(x,y,r,fill,stroke=fill)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8"/>';
const rect=(x,y,w,h,fill,stroke="none")=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.8"/>';
const cell=(values)=>"<tr>"+values.map((s,i)=>i?"<td>"+s+"</td>":'<th scope="row">'+s+"</th>").join("")+"</tr>";
function render(id,contents,label){
    $(id).innerHTML=contents;
    $(id).setAttribute("aria-label",label);
}
function world(g,k){
    const c=(40+g)*k,t=4000+g*k,x=1000+(60+g)*k;
    const measurements=[c+(20-g)*k,320+(t-c)/40,k>=40&&k<50?null:320+(x-c)/40];
    return {truth:[c/10,t/10,x/10],measurements};
}
function compare(g,k){
    const a=world(0,k),b=world(g,k);
    const identical=Array.from({length:101},(_,i)=>i).filter(i=>world(0,i).measurements.every((v,j)=>world(g,i).measurements[j]===v)).length;
    const X=x=>46+320*x/900;
    const labels=["Camera","Table mark","Block"];
    let graph=txt(12,20,"World x (mm) · "+f(k/10)+" s");
    for(let x=0;x<=900;x+=150){
        graph+=line(X(x),39,X(x),236)+txt(X(x),255,x,ink,"middle");
    }
    for(let i=0;i<3;i++){
        const y=80+i*69;
        const x1=X(a.truth[i]),x2=X(b.truth[i]);
        graph+=txt(10,y-24,labels[i],ink);
        graph+=line(46,y,366,y)+line(x1,y-5,x2,y+5,ink,2);
        graph+=circle(x1,y-5,4.5,sky)+rect(x2-4.5,y+.5,9,9,orange);
    }
    const list=labels.map((lab,i)=>lab+" A "+a.truth[i]+", B "+b.truth[i]+" mm").join(". ");
    render("positions",graph,list);
    let chart=txt(12,20,"Observed pixel u");
    const t=i=>47+320*i/100,Y=v=>235-(v-300)*1.45;
    chart+=rect(t(40),36,t(50)-t(40),199,"#2c4256");
    for(const u of [300,330,360,390,420])chart+=line(47,Y(u),367,Y(u))+txt(41,Y(u)+5,u,ink,"end");
    for(const i of [0,20,40,60,80,100])chart+=txt(t(i),255,i,ink,"middle");
    for(const j of [1,2]){
        const col=j===1?teal:orange;
        for(const [l,r] of (j===1?[[0,100]]:[[0,39],[50,100]])){
            chart+=line(t(l),Y(world(g,l).measurements[j]),t(r),Y(world(g,r).measurements[j]),col,2.8);
        }
        const ui=a.measurements[j];
        if(ui!==null)chart+=circle(t(k),Y(ui),4,col,ink);
    }
    chart+=line(t(k),36,t(k),235,ink,1.4,"4 3");
    const current=a.measurements[2]===null?"hidden":f(a.measurements[2])+" px";
    render("pixels",chart,"Both worlds have the same table and part readings. At frame "+k+" the table is at "+a.measurements[1]+" px and the part is "+current+".");
    const report=a.measurements[0]/10;
    const data=[...labels.map((label,i)=>[label+" x · mm",a.truth[i],b.truth[i]]),
        ["Reported x · mm",report,report],["Table u · px",a.measurements[1],b.measurements[1]],
        ["Block u · px",current,current]];
    $("twin-values").innerHTML=data.map(cell).join("");
    $("equal").textContent=identical+" of 101 records agree. At frame "+k+" the true block positions differ by "+f(Math.abs(g)*k/10)+" mm. "+(g===0?"The two physical worlds coincide.":"The signed endpoint velocity difference B − A is "+g+" mm/s.");
}
function strips(rows,bound,coupled){
    return [[0,0,10*bound],...rows.map(([k,y,e])=>[coupled?0:k,y-20*k,e])];
}
const value=([n,d])=>n/d;
const cmp=([n,d],[m,e])=>n*e-m*d;
function rational(n,d){
    if(d<0)return rational(-n,-d);
    let a=Math.abs(n),b=d;
    while(b){const r=a%b;a=b;b=r}
    return [n/a,d/a];
}
function limits(parts){
    let lo=[-20,1],hi=[20,1];
    for(const [s,c,e] of parts){
        for(const [m,d,r] of parts){
            const a=s-m,b=d+r-c+e;
            if(a===0){if(b<0)return null;continue}
            const cut=rational(b,a);
            if(a<0&&cmp(lo,cut)<0)lo=cut;
            if(a>0&&cmp(hi,cut)>0)hi=cut;
        }
    }
    return cmp(lo,hi)>0?null:[lo,hi];
}
function verdict(span){
    if(!span)return "Inconsistent";
    const [a,b]=span.map(value);
    if(a>-3&&b<3)return "All pass";
    return a>=3||b<=-3?"None pass":"Mixed";
}
const exact=([n,d])=>d===1?String(n):n+"/"+d;
const describe=span=>span?"["+span.map(exact).join(", ")+"]":"Empty";
function slice(parts,g){
    return [Math.max(...parts.map(([a,b,e])=>(a*g+b-e)/10)),Math.min(...parts.map(([a,b,e])=>(a*g+b+e)/10))];
}
function draw(parts,span,g,probe,rows){
   let xMin=-20,xMax=20,yMin=-60,yMax=60;
   const cuts=[];
   if(span){
      const [left,right]=span.map(value);
      cuts.push(left,right);
      for(const [s,b,e] of parts)for(const [m,d,r] of parts){
         if(s===m)continue;
         for(const sign of [-1,1]){
             const q=(d-b+sign*(r-e))/(s-m);
             if(left<q&&q<right)cuts.push(q);
         }
      }
      cuts.sort((a,b)=>a-b);
      if($("zoom").checked){
         const ordinates=cuts.flatMap(g=>slice(parts,g));
         xMin=Math.max(-20,Math.floor(left)-1);
         xMax=Math.min(20,Math.ceil(right)+1);
         yMin=Math.max(-60,2*Math.floor(Math.min(...ordinates)/2)-2);
         yMax=Math.min(60,2*Math.ceil(Math.max(...ordinates)/2)+2);
      }
   }
   const X=q=>51+320*(q-xMin)/(xMax-xMin),Y=b=>292-240*(b-yMin)/(yMax-yMin);
   let base=txt(8,20,"Survey offset β (mm)");
   for(let i=0;i<=4;i++){
      const z=yMin+i*(yMax-yMin)/4,q=xMin+i*(xMax-xMin)/4;
      base+=line(51,Y(z),371,Y(z))+txt(44,Y(z)+5,z,ink,"end");
      base+=line(X(q),52,X(q),292)+txt(X(q),314,q,ink,"middle");
   }
   base+=txt(211,339,"Candidate speed (mm/s)",ink,"middle");
   let content="";
   for(const [i,[s,b,e]] of parts.entries()){
      const colour=i===0?orange:sky;
      for(const c of [b-e,b+e]){
         content+=line(51,Y((s*xMin+c)/10),371,Y((s*xMax+c)/10),colour,1.3,i?"none":"5 4");
      }
   }
   if(span){
      const [left,right]=span.map(value);
      const low=cuts.map(t=>[X(t),Y(slice(parts,t)[0])]);
      const high=cuts.map(t=>[X(t),Y(slice(parts,t)[1])]).reverse();
      const shape=low.concat(high).map(t=>t.join(",")).join(" ");
      content+='<polygon points="'+shape+'" stroke="'+teal+'" fill="'+teal+'" fill-opacity=".4" stroke-width="2.5"/>';
      if(left===right)content+=circle(low[0][0],low[0][1],3,teal);
   }
   const [a,b]=slice(parts,probe);
   const ok=a<=b+1e-9;
   content+=line(X(probe),52,X(probe),292,ink,1.8,"3 3");
   if(ok)content+=line(X(probe),Y(a),X(probe),Y(b),ink,4)+circle(X(probe),Y(a),3,ink)+circle(X(probe),Y(b),3,ink);
   const probeText="Probe "+f(probe)+" mm/s · "+(ok?"compatible offsets ["+f(a)+", "+f(b)+"] mm.":"no shared offset. Lower limit "+f(a)+" mm exceeds upper limit "+f(b)+" mm.");
   const offsets=parts.map(([s,c,e],i)=>{
       const lo=(s*probe+c-e)/10,hi=(s*probe+c+e)/10;
       const active=[Math.abs(lo-a)<1e-9?"lower":"",Math.abs(hi-b)<1e-9?"upper":""].filter(Boolean);
       return cell([i?"Frame "+rows[i-1][0]:"Survey",f(lo),f(hi),active.join(" + ")||"—"]);
   });
   $("at-probe").innerHTML=offsets.join("");
   $("view-state").textContent=(!span?"No feasible set to enlarge. ":probe<xMin||probe>xMax?"The probe is outside this view. ":"")+"Displayed speed range ["+xMin+", "+xMax+"] mm/s.";
   $("probe-result").textContent=probeText;
   render("region",base+'<defs><clipPath id="feasible-clip"><rect x="48" y="49" width="326" height="246"/></clipPath></defs><g clip-path="url(#feasible-clip)">'+content+'</g>',"Compatible speeds "+describe(span)+" mm/s. "+probeText);
   let track=txt(8,20,"Speed (mm/s)");
   const bands=[["Prior",-20,20,sky],["Pass",-3,3,teal],["Fit",...(span?span.map(value):[0,0]),orange]];
   const x=v=>80+(v+20)*7.2;
   for(const v of [-20,-10,0,10,20])track+=line(x(v),37,x(v),184)+txt(x(v),204,v,ink,"middle");
   for(const [i,[name,l,r,color]] of bands.entries()){
       const y=55+i*43;
       track+=txt(9,y+5,name,color);
       if(i===2&&!span){track+=txt(212,y+5,"No solution",red,"middle");continue}
       track+=line(x(l),y,x(r),y,color,5);
       for(const v of [l,r])track+=circle(x(v),y,4.4,i===1?"#102539":color,color);
   }
   track+=txt(9,179,"Set",ink)+rect(x(g)-4,170,8,8,ink);
   render("range",track,"Prior minus 20 to 20. Strict passing interval minus 3 to 3. Feasible "+describe(span)+". Simulated speed "+g+".");
}
function update(){
   const v=fields.map(el=>Number(el.value));
   const [g,k,bias,tol,bound,fault,probe]=v;
   const moving=$("moving").checked;
   const at=ids.filter((n,i)=>checks[i].checked);
   fields.forEach((el,i)=>{
       const s=f(v[i])+(i===1?" · "+f(v[i]/10)+" s":i===0||i===6?" mm/s":" mm");
       el.setAttribute("aria-valuetext",s);
       el.previousElementSibling.textContent=s;
   });
   presets.forEach((b,i)=>b.setAttribute("aria-pressed",trials[i].slice(0,8).every((n,j)=>n===[...v,+moving][j])&&trials[i][8].join()===at.join()));
   compare(g,k);
   const rows=at.map(n=>{
       const camera=(40+g)*n,point=5000+10*bias+(moving?g*n:0);
       const offset=point-camera+10*(n===50?fault:0);
       return [n,60*n+offset-5000,tol*10,320+offset/40];
   });
   $("measurements").innerHTML=rows.map(([n,y,r,u])=>cell([n,f(u),f(y/10),f(r/10)])).join("")||'<tr><td colspan="4">No witness observations.</td></tr>';
   const parts=strips(rows,bound,moving);
   const span=limits(parts);
   $("span").textContent=describe(span);
   $("decision").textContent=verdict(span);
   $("span-mm").textContent=span?"≈ ["+span.map(t=>f(value(t))).join(", ")+"] mm/s":"No speed satisfies every reading.";
   const explanation={"All pass":"Every compatible speed meets the three exercise targets.","Mixed":"Some compatible speeds pass and some fail.","None pass":"Every compatible speed violates at least one exercise target.","Inconsistent":"The assumed error bounds, survey and mount cannot explain the log together."};
   $("claims").textContent=explanation[verdict(span)];
   draw(parts,span,g,probe,rows);
   $("omissions").innerHTML=rows.map(([n],i)=>{
       const other=limits(strips(rows.filter((_,j)=>j!==i),bound,moving));
       return cell([n,describe(other),verdict(other)]);
   }).join("")||'<tr><td colspan="3">Nothing to omit.</td></tr>';
   $("command").textContent="python3 audit.py --worlds --speed "+g+" --bias-mm "+bias+" --bound-mm "+bound+" --tol-mm "+tol+" --bad-mid-mm "+fault+(moving?" --co-moving":"")+" --at"+(at.length?" "+at.join(" "):"");
}
function apply(index){
    fields.forEach((el,i)=>el.value=trials[index][i]);
    $("moving").checked=Boolean(trials[index][7]);
    $("zoom").checked=true;
    checks.forEach((box,i)=>box.checked=trials[index][8].includes(ids[i]));
    update();
}
presets.forEach((btn,i)=>btn.addEventListener("click",()=>apply(i)));
[...fields,...checks,$("moving"),$("zoom")].forEach(el=>el.addEventListener("input",update));
apply(1);
$("experiment").hidden=false;
})();
