"use strict";
const presets=[
  [180,4,1,150,5,false],[190,4,1,150,5,false],[240,4,1,150,5,false],
  [240,4,4,150,4,false],[330,4,1,150,5,false],[330,6,1,150,8,true]
];
const fields=["deadline","frames","camera","limit","trial"];
const rows=(n,c,copy,schedule)=>[
  ["T",110,6,10],["S",schedule==="survey"?190:275,-2,2],
  ["C",60*n,c-2,c+2],copy?["T",330,6,10]:["A",330,7,9]
];
function infer(data,time,naive=false){
  const ready=data.filter(r=>r[1]<=time);
  const distinct=naive?ready:Array.from(new Map(ready.map(r=>[r[0],r])).values());
  const tests=(distinct.length?distinct:[null]).map(drop=>{
    const keep=distinct.filter(r=>r!==drop);
    const a=Math.max(-12,...keep.map(r=>r[2]));
    const b=Math.min(12,...keep.map(r=>r[3]));
    return {drop:drop?drop[0]:"None",keep:keep.map(r=>r[0]),a,b};
  });
  const spans=[];
  for(const {a,b} of tests.slice().sort((u,v)=>u.a-v.a)){
    if(a>b)continue;
    const prev=spans[spans.length-1];
    if(prev&&a<=prev[1])prev[1]=Math.max(prev[1],b);
    else spans.push([a,b]);
  }
  const result={count:distinct.length,tests,spans};
  if(!spans.length)return result;
  const a=spans[0][0],b=spans[spans.length-1][1],mid=(a+b)/2;
  const choices=spans.map(([lo,hi])=>Math.max(lo,Math.min(mid,hi)));
  const gap=Math.min(...choices.map(x=>Math.abs(x-mid)));
  const closest=choices.filter(x=>Math.abs(x-mid)===gap);
  const error=x=>3000*Math.sin(Math.max(Math.abs(x-a),Math.abs(x-b))*Math.PI/360);
  return {...result,mid,closest,error,best:error(mid),restricted:error(closest[0])};
}
function admissible(r,limit){
  if(!r.error)return null;
  const d=360*Math.asin(limit/3000)/Math.PI;
  const lo=Math.max(-12,r.spans[r.spans.length-1][1]-d);
  const hi=Math.min(12,r.spans[0][0]+d);
  const ranges=lo<=hi?[[lo,hi]]:[];
  const feasible=r.spans.map(([l,h])=>[Math.max(l,lo),Math.min(h,hi)]).filter(([l,h])=>l<=h);
  return {ranges,feasible};
}
if(typeof module!=="undefined")module.exports={presets,rows,infer,admissible};
if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id);
  const put=(id,s)=>$(id).textContent=s;
  const show=n=>String(n).replace("-","−");
  const fmt=s=>s.map(([a,b])=>a===b?show(a)+"°":"["+show(a)+", "+show(b)+"]°").join(" ∪ ")||"None";
  const mm=x=>x.toFixed(3)+" mm";
  const label=(x,y,t,anchor="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+t+'</text>';
  const line=(x,y,u,v,style)=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" class="'+style+'"/>';
  const dot=(x,y,c,r=4.6)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="'+c+'"/>';
  const X=x=>184+x*11.5,Y=y=>203-y*.272;
  const scale=name=>[-12,-6,0,6,12].map(x=>line(X(x),23,X(x),209,"guide")+label(X(x),229,show(x)+"°")).join("")+label(184,248,name);
  function draw(data,res,time,limit,trial){
    let ruler=scale("Possible truth q"), cost=scale("Report r");
    const readable=[];
    [...data,["F",0]].forEach(([id,t,l,h],i)=>{
      const y=25+i*43;
      ruler+=label(20,y+5,id+(i===3&&id==="T"?"′":""));
      const spans=i===4?res.spans:[[l,h]];
      readable.push(id+" "+(t>time?"available at "+t+" ms":fmt(spans)));
      if(t>time||!spans.length)ruler+=label(184,y+5,t>time?"At "+t+" ms":"No solutions");
      else for(const [a,b] of spans){
        const kind=i===4?"feasible":"evidence";
        ruler+=line(X(a),y,X(b),y,kind)+dot(X(a),y,kind)+dot(X(b),y,kind);
      }
    });
    $("ruler").innerHTML=ruler;
    $("ruler").setAttribute("aria-label",readable.join(". "));
    for(const y of [0,200,400,600])cost+=line(46,Y(y),322,Y(y),"guide")+label(32,Y(y)+4,y,"end");
    cost+=label(184,16,"Worst corner error · mm");
    if(res.error){
      const trace=(a,b,cls)=>{
        const angles=Array.from({length:97},(_,i)=>a+(b-a)*i/96);
        if(a<res.mid&&res.mid<b)angles.push(res.mid);
        const pts=angles.sort((a,b)=>a-b).map(r=>X(r)+","+Y(res.error(r)));
        return '<polyline class="'+cls+'" points="'+pts.join(" ")+'"/>';
      };
      cost+=trace(-12,12,"envelope");
      for(const [a,b] of res.spans)cost+=a===b?dot(X(a),Y(res.error(a)),"feasible",6):trace(a,b,"segment");
      cost+=line(46,Y(limit),322,Y(limit),"two")+line(X(trial),Y(res.error(trial)),X(trial),203,"cursor")+dot(X(trial),Y(res.error(trial)),"report",5);
    }else cost+=label(184,119,"No valid bound");
    $("cost").innerHTML=cost;
    $("cost").setAttribute("aria-label",$("bounds").textContent);
  }
  function update(){
    const [time,n,c,limit,trial]=fields.map(k=>Number($(k).value));
    const schedule=$("schedule").value,copy=$("copy").checked;
    fields.forEach((id,i)=>{
      const s=show($(id).value)+[" ms"," frames","°"," mm","°"][i];
      put(id+"-val",s);$(id).setAttribute("aria-valuetext",s);
    });
    const data=rows(n,c,copy,schedule),r=infer(data,time);
    put("possible",r.count+" distinct source"+(r.count===1?"":"s")+". Possible q · "+fmt(r.spans));
    const verdict=x=>x<=limit?"passes":"exceeds the limit";
    for(const id of ["best","restricted","error"])put(id,!r.error?"—":mm(id==="error"?r.error(trial):r[id]));
    if(r.error){
      const angles=r.closest.map(x=>show(x)+"°").join(" or ");
      put("outcome","Unrestricted at "+show(r.mid)+"° "+verdict(r.best)+". Best feasible choice ("+angles+") "+verdict(r.restricted)+". Trial "+show(trial)+"° "+verdict(r.error(trial))+".");
      put("bounds","The curve falls to "+mm(r.best)+" at "+show(r.mid)+"° and rises away from it. Feasible reports reach "+mm(r.restricted)+" at "+angles+". Trial error "+mm(r.error(trial))+" against "+limit+" mm.");
    }else{
      put("outcome","Conflict. No angle explains all but one source. Recheck the fault model.");
      put("bounds","The feasible set is empty. No report has a valid bound here.");
    }
    put("replay",copy&&time>=330?"T′ repeats T. Counting it twice would give "+fmt(infer(data,time,true).spans)+".":"");
    const allowed=admissible(r,limit);
    const brief=xs=>fmt(xs.map(span=>span.map(x=>Number(x.toFixed(3)))));
    put("acceptable",allowed?"Reports within budget · "+brief(allowed.ranges)+". Also feasible · "+brief(allowed.feasible)+". Endpoints shown to 0.001°.":"");
    draw(data,r,time,limit,trial);
    const events=[0,...data.map(r=>r[1])].sort((a,b)=>a-b);
    const past=events.filter(t=>t<=time),next=events.find(t=>t>time);
    $("history").innerHTML=past.map(t=>{
      const entry=infer(data,t),source=t?data.find(v=>v[1]===t)[0]+(t===330&&copy?"′":""):"Prior";
      return '<tr'+(t===past[past.length-1]?' class="active"':'')+'><th scope="row">'+t+' ms</th><td>'+source+'</td><td>'+fmt(entry.spans).split(" ∪ ").map(part=>'<span class="angle">'+part+'</span>').join(" ∪ ")+'</td><td>'+(entry.error?mm(entry.best):"Conflict")+'</td></tr>';
    }).join("");
    put("next",next?"Next packet at "+next+" ms.":"All scheduled packets have arrived.");
    $("witnesses").innerHTML=r.tests.map(row=>'<tr><th scope="row">'+row.drop+'</th><td>'+(row.keep.join(", ")||"Prior only")+'</td><td>'+fmt(row.a<=row.b?[[row.a,row.b]]:[])+'</td></tr>').join("");
    put("command","python3 maptime.py "+fields.map(id=>"--"+id+" "+$(id).value).join(" ")+" --schedule "+schedule+(copy?" --copy":""));
  }
  fields.forEach(k=>$(k).addEventListener("input",update));
  for(const id of ["schedule","copy"])$(id).addEventListener("change",update);
  for(const b of document.querySelectorAll("#presets button"))b.addEventListener("click",()=>{
    const values=presets[Number(b.dataset.set)];
    fields.forEach((id,i)=>$(id).value=values[i]);
    $("schedule").value="survey";$("copy").checked=values[5];update();
  });
  update();$("live").hidden=false;
}
