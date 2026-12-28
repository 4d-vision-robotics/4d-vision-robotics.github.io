"use strict";
const D=360/Math.PI*Math.asin(24/480);
const presets=[
 [30,0,120,4,0,500],[30,10,60,3,0,500],[30,2,60,4,0,500],
 [64,6,60,6,-4,1000],[-15,4,180,3,0,250],[30,0,60,3,0,500]
];
const fields=["center","spread","speed","steps","offset","ms"];
function clip(lo,hi,a,b){
  const x=Math.max(lo,a),y=Math.min(hi,b);
  return x<=y?[x,y]:null;
}
function contact(c,w,d=D){
  if(d<0)return null;
  if(w===0)return Math.abs(c)<=d?[0,1]:null;
  const x=(c-d)/w,y=(c+d)/w;
  return clip(Math.min(x,y),Math.max(x,y),0,1);
}
const gap=angle=>480*Math.abs(Math.sin(angle*Math.PI/360))-24;
function solve(c,h,v,n,o,ms){
  const a=c-h,b=c+h,p=c+o,w=120-v,t=ms/1000;
  const phases=clip(a,b,Math.min(0,w)-D,Math.max(0,w)+D);
  const possible=contact(c,w,D+h),common=contact(c,w,D-h),trial=contact(p,w);
  const every=!!phases&&phases[0]===a&&phases[1]===b;
  const slice=clip(a,b,w*t-D,w*t+D);
  const grid=Array.from({length:n+1},(_,j)=>{
    const x=w*j/n;
    return {time:j/n,gap:gap(p-x),hit:Math.abs(p-x)<=D,span:clip(a,b,x-D,x+D)};
  });
  const samples=grid.map(row=>row.span).filter(Boolean).sort((u,v)=>u[0]-v[0]);
  let miss=null;
  if(phases){
    let covered=phases[0];
    for(const [l,r] of samples){
      if(l>covered){miss=(l+covered)/2;break}
      covered=Math.max(covered,r);
    }
    if(miss===null&&(!samples.length||covered<phases[1]))miss=(covered+phases[1])/2;
  }
  const tool=-60+120*t,fixture=-60+p+v*t;
  return {c,h,v,n,o,t,a,b,p,w,phases,possible,common,trial,every,slice,grid,miss,tool,fixture,
    clearance:gap(p-w*t),hits:grid.filter(row=>row.hit).length};
}
function coverage(c,h,v,n,jitter){
  const a=c-h,b=c+h,w=120-v;
  const phases=clip(a,b,Math.min(0,w)-D,Math.max(0,w)+D);
  if(!phases)return {label:"N/A",miss:null};
  const bands=Array.from({length:n+1},(_,i)=>{
    const x=w*i/n;
    const d=D-(i===0||i===n?0:Math.abs(w)*jitter/1000);
    return [x-d,x+d];
  }).sort((u,v)=>u[0]-v[0]);
  let covered=phases[0];
  for(const [l,r] of bands){
    if(r<covered)continue;
    if(l>covered){
      const miss=(covered+Math.min(l,phases[1]))/2;
      return {label:jitter&&coverage(c,h,v,n,0).miss===null?"Timing miss":"Nominal miss",miss};
    }
    covered=r;
    if(covered>=phases[1])return {label:"Covered",miss:null};
  }
  return {label:"Nominal miss",miss:(covered+phases[1])/2};
}
if(typeof module!=="undefined")module.exports={presets,solve,contact,D,coverage};
if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id),put=(id,value)=>$(id).textContent=value;
  const pretty=x=>String(x).replace("-","−");
  const fixed=(n,d=3)=>pretty(Number(n.toFixed(d)));
  const range=(span,time=false)=>{
    if(!span)return "None";
    const [a,b]=span.map(x=>fixed(x*(time?1000:1)));
    return (a===b?a:a+" to "+b)+(time?" ms":"°");
  };
  const yes=b=>b?"Yes":"No";
  const label=(x,y,text,anchor="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+text+'</text>';
  const line=(x,y,u,v,cls)=>'<line class="'+cls+'" x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'"/>';
  const disk=(x,y,r,cls)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="'+cls+'"/>';
  function orbit(s){
    const xy=angle=>[173+102*Math.cos(angle*Math.PI/180),126-102*Math.sin(angle*Math.PI/180)];
    const arc=(start,len,cls)=>{
      const coords=Array.from({length:97},(_,j)=>xy(start+len*j/96).join(",")).join(" ");
      return '<polyline points="'+coords+'" class="'+cls+'"/>';
    };
    const tool=xy(s.tool),fixture=xy(s.fixture);
    const legend=line(25,251,63,251,"one")+label(71,256,"Tool","start")+line(174,251,213,251,"two")+label(221,256,"Fixture","start");
    $("orbit").innerHTML=disk(173,126,102,"track")+line(59,126,302,126,"guide")+line(173,12,173,238,"guide")+
      label(315,131,"+x")+label(191,19,"+y")+arc(-60,120,"one")+arc(-60+s.p,s.v,"two")+
      line(173,126,...tool,"spoke")+line(173,126,...fixture,"other")+disk(173,126,3,"origin")+
      disk(...tool,5.1,"tool")+disk(...fixture,5.1,"fixture")+legend;
    $("orbit").setAttribute("aria-label",$("pose").textContent);
  }
  function chart(s){
    const radius=Math.max(12,s.h+4),lo=s.c-radius,hi=s.c+radius;
    const X=t=>58+266*t,Y=p=>210-180*(p-lo)/(hi-lo);
    const y1=Y(s.b),y2=Y(s.a);
    const base='<rect x="58" y="'+y1+'" width="266" height="'+(y2-y1)+'" class="prior"/>';
    let plot=label(191,17,"Initial phase p")+base;
    for(const p of [lo,s.c,hi])plot+=line(58,Y(p),324,Y(p),"guide")+label(50,Y(p)+5,pretty(p)+"°","end");
    for(const t of [0,.25,.5,.75,1])plot+=label(X(t),232,1000*t);
    plot+=label(191,258,"Time · ms");
    // Clip the prior rectangle against the two half planes of the contact strip.
    let poly=[[0,s.a],[1,s.a],[1,s.b],[0,s.b]];
    for(const sign of [-1,1]){
      const prev=poly;
      poly=[];
      const distance=([t,p])=>sign*(p-s.w*t)-D;
      for(let i=0;i<prev.length;i++){
        const u=prev[i],v=prev[(i+1)%prev.length],du=distance(u),dv=distance(v);
        if(du<=0)poly.push(u);
        if((du<=0)!==(dv<=0)){
          const f=du/(du-dv);
          poly.push([u[0]+f*(v[0]-u[0]),u[1]+f*(v[1]-u[1])]);
        }
      }
    }
    if(poly.length)plot+='<polygon class="contact" points="'+poly.map(([t,p])=>X(t)+","+Y(p)).join(" ")+'"/>';
    for(const y of [y1,y2])plot+=line(58,y,324,y,"edge");
    for(const row of s.grid)plot+=line(X(row.time),30,X(row.time),210,"sample");
    plot+=line(58,Y(s.p),324,Y(s.p),"cursor")+line(X(s.t),30,X(s.t),210,"cursor");
    if(s.trial)plot+=line(X(s.trial[0]),Y(s.p),X(s.trial[1]),Y(s.p),"trial-window");
    for(const row of s.grid)if(row.hit)plot+=disk(X(row.time),Y(s.p),3,"recorded");
    plot+=disk(X(s.t),Y(s.p),4.3,"now");
    $("band").innerHTML=plot;
    $("band").setAttribute("aria-label",[$("result"),$("slice"),$("trap")].map(e=>e.textContent).join(" "));
  }
  const buttons=Array.from({length:24},(_,i)=>{
    const b=document.createElement("button");b.type="button";
    b.addEventListener("click",()=>{$("steps").value=i+1;update()});
    $("grids").appendChild(b);
    return b;
  });
  function compare(s){
    const jitter=Number($("jitter").value);
    put("jitter-val","±"+jitter+" ms");$("jitter").setAttribute("aria-valuetext","±"+jitter+" ms");
    const checks=buttons.map((b,i)=>{
      const result=coverage(s.c,s.h,s.v,i+1,jitter);
      b.innerHTML="<b>"+(i+1)+"</b> "+result.label;
      b.setAttribute("aria-pressed",String(s.n===i+1));
      b.className=result.label==="Covered"?"covered":result.label==="Timing miss"?"timing":"";
      return result;
    });
    const first=checks.findIndex(row=>row.label==="Covered");
    const current=checks[s.n-1];
    let msg="No continuous contact. Sampling comparison does not apply.";
    if(s.phases){
      msg=(first<0?"No listed grid guarantees capture.":"Fewest intervals with full coverage · "+(first+1)+".")+" Selected n = "+s.n+" · "+current.label+".";
      if(current.miss!==null){
        const p=current.miss;
        const robust=s.grid.map((r,j)=>{
          const shift=(j===0||j===s.n)?0:jitter/1000;
          return Math.max(gap(p-s.w*(r.time-shift)),gap(p-s.w*(r.time+shift)));
        });
        msg+=" For phase "+fixed(p,6)+"°, choose the farther of the two timing extremes for each image. Smallest sampled gap then becomes "+fixed(Math.min(...robust),5)+" mm.";
      }
    }
    put("coverage",msg);
    put("scan","python3 phase.py --center "+s.c+" --spread "+s.h+" --speed "+s.v+" --scan --jitter "+jitter);
  }
  $("jitter").addEventListener("input",update);
  function update(){
    const h=Number($("spread").value),o=$("offset"),prev=Number(o.value);
    o.min=-h;o.max=h;o.value=Math.max(-h,Math.min(h,prev));
    o.disabled=h===0;
    const values=fields.map(id=>Number($(id).value));
    const s=solve(...values);
    fields.forEach((id,i)=>{
      const desc=pretty(values[i])+["°","°","°/s",values[i]===1?" interval":" intervals","°"," ms"][i];
      put(id+"-val",desc);$(id).setAttribute("aria-valuetext",desc);
    });
    put("any",yes(s.phases));put("every",yes(s.every));put("all",yes(s.common));
    put("result","Prior "+range([s.a,s.b])+". Contact phases · "+range(s.phases)+". Shared window · "+range(s.common,true)+".");
    put("pose","Trial "+pretty(s.p)+"° at "+values[5]+" ms. Tool "+fixed(s.tool)+"°, fixture "+fixed(s.fixture)+"°. Gap "+fixed(s.clearance)+" mm. "+(s.clearance<=0?"Contact.":"Separated."));
    put("slice","At the cursor, phases in contact · "+range(s.slice)+". Trial contact · "+range(s.trial,true)+". Sample hits · "+s.hits+" of "+(s.n+1)+".");
    put("trap",!s.phases?"No phase makes contact.":s.miss===null?"Every contacting phase is captured at least once.":
      "Missed by every sample · phase "+fixed(s.miss,6)+"° hits at "+range(contact(s.miss,s.w),true)+".");
    put("phases",range(s.phases));
    for(const name of ["possible","common","trial"])put(name,range(s[name],true));
    put("hits",s.hits+" of "+(s.n+1));
    $("grid").innerHTML=s.grid.map(r=>'<tr'+(r.hit?' class="active"':'')+'><th scope="row">'+fixed(1000*r.time)+'</th><td>'+fixed(r.gap)+'</td><td>'+range(r.span)+'</td></tr>').join("");
    put("command","python3 phase.py "+fields.map((id,i)=>"--"+id+" "+values[i]).join(" ")+" --grid");
    orbit(s);chart(s);compare(s);
  }
  for(const id of fields)$(id).addEventListener("input",update);
  for(const b of document.querySelectorAll("#presets button"))b.addEventListener("click",()=>{
    $("jitter").value=20;
    $("offset").min=-24;$("offset").max=24;
    fields.forEach((id,i)=>$(id).value=presets[Number(b.dataset.set)][i]);
    update();
  });
  update();$("live").hidden=false;$("options").hidden=false;
}
