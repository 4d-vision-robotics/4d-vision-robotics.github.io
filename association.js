// Independent min-cost partial assignment demo, using used-column states.
(() => {
 "use strict";
 const get=id=>document.getElementById(id),root=get("match-lab");
 const ids="ABC",tags="abc",colors=["#85efd2","#ffbb7c","#b4ccff"];
 const fields=["frame","bias","gate","miss","penalty","hide","clutter","flip","reverse"].map(get);
 const options=[
  [5,-8,45,625,0,0,0,0,0],[5,-8,45,625,0,0,0,0,1],
  [5,-8,45,625,100,0,0,1,0],[5,-8,45,625,101,0,0,1,0],
  [5,-8,45,625,0,1,1,0,0],[5,-8,45,25,0,1,1,0,0]
 ];
 const names=["Independent","Greedy","Joint"];
 const presets=[...root.querySelectorAll(".presets button")];
 const mark=(x,z,tag)=>({x,z,tag});
 const pathText=path=>path.map(j=>j<0?"–":j).join(" · ");
 const duplicates=path=>path.filter(j=>j>=0).length-new Set(path.filter(j=>j>=0)).size;
 const prefix=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];return 0};
 function exact(rows,miss){
   // For each used-column mask keep the best prefix, its multiplicity and first path.
   let active=new Map([[0,{cost:0,path:[],ties:1}]]);
   function relax(dest,key,entry){
     const old=dest.get(key);
     if(!old||old.cost>entry.cost)dest.set(key,entry);
     else if(old.cost===entry.cost){
       old.ties+=entry.ties;
       if(prefix(entry.path,old.path)<0)old.path=entry.path;
     }
   }
   for(const row of rows){
     const after=new Map();
     for(const [mask,state] of active){
       for(let j=-1;j<row.length;j++){
         const bit=j===-1?0:1<<j;
         const cost=j===-1?miss:row[j];
         if(cost===null||(mask&bit))continue;
         relax(after,mask|bit,{cost:cost+state.cost,path:[...state.path,j],ties:state.ties});
       }
     }
     active=after;
   }
   const answer=new Map();
   for(const item of active.values())relax(answer,0,item);
   return answer.get(0);
 }
 function greedy(rows,miss,unique,reverse){
   const path=[-1,-1,-1];
   let cost=0;
   for(const i of (reverse?[2,1,0]:[0,1,2])){
     let best=miss;
     rows[i].forEach((v,j)=>{
       if(v!==null&&v<best&&(!unique||!path.includes(j))){best=v;path[i]=j}
     });
     cost+=best;
   }
   return {cost,path};
 }
 function frame(k,args){
   const [,bias,gate,miss,penalty,hide,clutter,flip,reverse]=args;
   const tracks=[mark((k-5)*20,2000,"a"),mark((5-k)*20,2010,"b"),mark(10+5*k,2070,"c")];
   const crossing=k>=4&&k<=6;
   const observations=tracks.map(({x,z,tag},i)=>({x,z:z+bias,tag:crossing&&flip?"bac"[i]:tag,label:ids[i]}));
   if(crossing&&hide)observations.splice(1,1);
   if(crossing&&clutter)observations.push({x:0,z:2011+bias,tag:"?",label:"*"});
   observations.sort((a,b)=>a.x-b.x||a.z-b.z);
   // Only measured fields enter matrix construction and the solvers.
   const labels=observations.map(o=>o.label);
   const det=observations.map(({x,z,tag})=>mark(x,z,tag));
   const rows=tracks.map(t=>det.map(o=>{
     const d2=(t.x-o.x)**2+(t.z-o.z)**2;
     return d2>gate*gate?null:d2+(o.tag==="?"||o.tag===t.tag?0:penalty);
   }));
   const solves=[greedy(rows,miss,false,false),greedy(rows,miss,true,reverse),exact(rows,miss)];
   return {k,tracks,det,labels,rows,solves,miss};
 }
 const stroke=(x,y,a,b,c,w=1,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+a+'" y2="'+b+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>';
 const label=(x,y,s,c="#ddeafa",anchor="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+c+'">'+s+'</text>';
 const circle=(x,y,r,col,fill=col)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+col+'" stroke-width="1.6"/>';
 function space(trial,clip){
   const X=x=>184+x*1.15,Z=z=>184-(z-2000)*1.55;
   let drawing=label(11,17,"World Z (mm) ↑","#c9dfed","start");
   for(const z of [1980,2000,2040,2080]){
     drawing+=stroke(46,Z(z),317,Z(z),"#45627a")+label(41,Z(z)+5,z,"#c9dfed","end");
   }
   for(const x of [-100,-50,0,50,100]){
     drawing+=stroke(X(x),40,X(x),215,"#45627a")+label(X(x),237,x);
   }
   drawing+=label(174,262,"World X (mm) →");
   trial.tracks.forEach((p,i)=>{
     const first=clip[0].tracks[i],last=clip[10].tracks[i];
     drawing+=stroke(X(first.x),Z(first.z),X(last.x),Z(last.z),colors[i],1.6,"5 4");
   });
   trial.det.forEach(o=>drawing+=circle(X(o.x),Z(o.z),3,"white"));
   trial.tracks.forEach((p,i)=>{
     drawing+='<rect x="'+(X(p.x)-5)+'" y="'+(Z(p.z)-5)+'" width="10" height="10" stroke="'+colors[i]+'" stroke-width="2" fill="none"/>';
     const delta= i===0?14:i===1?-14:14;
     drawing+=label(X(p.x)+delta,Z(p.z)+4,ids[i],colors[i]).replace("<text ",'<text stroke="#10263b" stroke-width="3" paint-order="stroke" ');
   });
   get("plane").innerHTML=drawing;
   get("plane").setAttribute("aria-label","World positions in frame "+trial.k+". Predictions A, B and C and "+trial.det.length+" measurements. Coordinates listed above.");
 }
 function network(trial,path){
   const row=i=>60+i*75;
   const col=j=>140+(j-(trial.det.length-1)/2)*55;
   let g=label(12,17,"Queries","#d7eafa","start")+label(323,17,"Columns","#d7eafa","end");
   path.forEach((j,i)=>{
     const a=row(i);
     g+=label(12,a+5,ids[i],colors[i],"start")+circle(40,a,5,colors[i]);
     if(j<0)g+=stroke(45,a,91,a,colors[i],1.5,"4 4")+label(98,a+4,"skip",colors[i],"start");
     else{
       const dup=path.indexOf(j)!==path.lastIndexOf(j);
       g+=stroke(45,a,282,col(j),colors[i],2.7,dup?"6 4":"none");
     }
   });
   trial.det.forEach((o,j)=>{
      const times=path.filter(v=>v===j).length;
      g+=circle(287,col(j),6,"white",times?"white":"#233446")+label(305,col(j)+5,String(j),"white","start");
      if(times>1)g+=label(269,col(j)-12,"×"+times,"#ffb67f");
   });
   g+=label(172,260,duplicates(path)?"Column reused":"No column reused",duplicates(path)?"#ffbb7c":"#91ebce");
   get("links").innerHTML=g;
   get("links").setAttribute("aria-label","Your columns for A, B, C in order. "+path.map(v=>v<0?"skip":v).join(", ")+". Extra uses "+duplicates(path));
 }
 let current,attempt;
 function reflect(){
   const selected=attempt.map((j,i)=>j<0?current.miss:current.rows[i][j]);
   const sum=selected.reduce((a,b)=>a+b,0);
   const dup=duplicates(attempt),best=current.solves[2];
   for(const b of get("grid").querySelectorAll("button")){
     b.setAttribute("aria-pressed",attempt[Number(b.dataset.i)]===Number(b.dataset.j));
   }
   get("your-path").textContent=pathText(attempt);
   get("your-cost").textContent=sum+" mm²";
   get("your-status").textContent=dup?"Invalid · "+dup+" extra use"+(dup>1?"s":""):"One-to-one";
   get("feedback").textContent="";
   network(current,attempt);
 }
 function check(){
   const dup=duplicates(attempt);
   const gap=attempt.reduce((total,j,i)=>total+(j<0?current.miss:current.rows[i][j]),0)-current.solves[2].cost;
   const ties=current.solves[2].ties;
   let message;
   if(dup)message="Two or more queries claim the same column. Move one to an unused measurement or skip it.";
   else if(gap)message="Legal assignment. You can still reduce cost by "+gap+" mm². Try trading detections between rows or changing a skip.";
   else message=ties===1?"This is the unique minimum for this cost matrix. Check the identities separately.":"Optimal. There are "+ties+" equally cheap paths. A tie-break can change the reported identities.";
   get("feedback").textContent=message;
 }
 function pick(){
   attempt[Number(this.dataset.i)]=Number(this.dataset.j);
   reflect();
 }
 function grid(trial){
   const head=trial.det.map((o,j)=>'<th scope="col">'+j+'</th>').join("");
   let html='<thead><tr><th scope="col">ID</th>'+head+'<th scope="col">Skip</th></tr></thead><tbody>';
   trial.rows.forEach((row,i)=>{
     html+='<tr><th scope="row">'+ids[i]+'</th>';
     for(const j of [...row.keys(),-1]){
       const price=j<0?trial.miss:row[j];
       const aria=ids[i]+" "+(j<0?"skip":"column "+j)+", cost "+price+" square millimeters";
       html+=price===null?'<td aria-label="Outside gate">×</td>':'<td><button type="button" data-i="'+i+'" data-j="'+j+'" aria-label="'+aria+'">'+price+'</button></td>';
     }
     html+="</tr>";
   });
   get("grid").innerHTML=html+"</tbody>";
   get("grid").querySelectorAll("button").forEach(el=>el.addEventListener("click",pick));
 }
 function score(trial,solver){
    const path=trial.solves[solver].path;
    const answer=path.map(j=>j<0?"-":trial.labels[j]);
    const correct=answer.filter((s,i)=>s===ids[i]).length;
    const done=answer.filter(s=>s!=="-").length;
    return {answer,counts:[trial.labels.filter(s=>s!=="*").length,done,correct,done-correct,duplicates(path),answer.filter(s=>s==="*").length]};
 }
 function report(trial,clip){
   let rows="",totals=[],ribbons="";
   trial.solves.forEach((s,m)=>{
      const outcomes=clip.map(t=>score(t,m)),counts=outcomes[0].counts.map((_,j)=>outcomes.reduce((n,v)=>n+v.counts[j],0));
      rows+='<tr><th scope="row">'+names[m]+'</th><td>'+pathText(s.path)+'</td><td>'+s.cost+'</td><td>'+duplicates(s.path)+'</td></tr>';
      totals.push(counts);
      let cells="<thead><tr><th>ID</th>"+clip.map(t=>'<th scope="col">'+t.k+'</th>').join("")+"</tr></thead><tbody>";
      for(let i=0;i<3;i++){
         cells+='<tr><th scope="row">'+ids[i]+'</th>';
         for(const [k,v] of outcomes.entries()){
            const a=v.answer[i],good=a===ids[i],skip=a==="-",state=good?"correct":skip?"skipped":"wrong";
            cells+='<td class="'+state+(k===trial.k?" selected":"")+'" aria-label="Frame '+k+', query '+ids[i]+', '+state+(skip?"":a==="*"?", clutter":", observed "+a)+'">'+a+'</td>';
         }
         cells+="</tr>";
      }
      ribbons+='<table class="ribbon"><caption>'+names[m]+'</caption>'+cells+'</tbody></table>';
   });
   get("frame-rows").innerHTML=rows;
   get("joint-count").textContent=trial.solves[2].ties;
   get("results").innerHTML=["Visible","Answered","Correct","Wrong","Extra uses","Clutter calls"].map((name,j)=>'<tr><th scope="row">'+name+'</th>'+totals.map(row=>'<td>'+row[j]+'</td>').join("")+'</tr>').join("");
   get("ribbons").innerHTML=ribbons;
   get("truth").textContent="Frame "+trial.k+" · Column identities, in order · "+trial.labels.join(" · ");
 }
 function update(){
   const args=fields.map(el=>el.type==="checkbox"?Number(el.checked):Number(el.value));
   const units=[""," mm"," mm"," mm²"," mm²"];
   fields.slice(0,5).forEach((el,i)=>{
      const str=el.value+units[i];el.setAttribute("aria-valuetext",str);
      el.labels[0].querySelector("span").textContent=str;
   });
   presets.forEach((el,i)=>el.setAttribute("aria-pressed",options[i].every((n,j)=>n===args[j])));
   const clip=Array.from({length:11},(_,k)=>frame(k,args));
   current=clip[args[0]];
   space(current,clip);
   const format=(p,name)=>'<li><b>'+name+'</b> ('+p.x+', '+p.z+') · '+p.tag+'</li>';
   get("queries").innerHTML=current.tracks.map((p,i)=>format(p,ids[i])).join("");
   get("detections").innerHTML=current.det.map((p,j)=>format(p,j)).join("");
   get("order").textContent=args[8]?"C → B → A":"A → B → C";
   get("instant").textContent=current.k;
   attempt=current.solves[0].path.slice();
   grid(current);
   reflect();
   report(current,clip);
 }
 fields.forEach(el=>el.addEventListener("input",update));
 presets.forEach((b,i)=>b.addEventListener("click",()=>{
    fields.forEach((el,j)=>{if(el.type==="checkbox")el.checked=Boolean(options[i][j]);else el.value=options[i][j]});
    update();
 }));
 get("inspect").addEventListener("click",check);
 get("revert").addEventListener("click",()=>{attempt=current.solves[0].path.slice();reflect()});
 get("clear").addEventListener("click",()=>{attempt=[-1,-1,-1];reflect()});
 update();
 function feedbackLab(){
   const gain=get("gain"),price=get("price"),plot=get("cost-plot");
   const buttons=[...get("carry").querySelectorAll("button")];
   const cases=[[0,425],[0,449],[29,425],[100,425]];
   const x=t=>50+2.95*t,y=c=>182-1.6*(c-380);
   // Exact integer costs in 0.0001 mm² before graphing.
   const amount=t=>4000000+49*(100-t)**2;
   const whole=Array.from({length:101},(_,i)=>i);
   function draw(){
     const t=Number(gain.value),m=Number(price.value),d=amount(t),tie=d===10000*m;
     const z=(201000-7*t)/100,c=d/10000;
     for(const [el,units] of [[gain,"%"],[price," mm²"]]){
        const s=el.value+units;
        el.setAttribute("aria-valuetext",s);
        el.labels[0].querySelector("span").textContent=s;
     }
     buttons.forEach((b,i)=>b.setAttribute("aria-pressed",cases[i][0]===t&&cases[i][1]===m));
     let svg=label(8,17,"Cost (mm²)","#c9dfed","start")+label(198,229,"Feedback gain (%)");
     for(const value of [380,400,425,450,470]){
         svg+=stroke(50,y(value),345,y(value),"#3d5870")+label(42,y(value)+5,value,"#d4e2ef","end");
     }
     for(const i of [0,20,40,60,80,100]){
         svg+=stroke(x(i),38,x(i),182,"#3d5870")+label(x(i),204,i);
     }
     svg+='<polyline fill="none" stroke="#85efd2" stroke-width="3" points="'+whole.map(v=>x(v)+","+y(amount(v)/10000)).join(" ")+'"/>';
     svg+=stroke(50,y(m),345,y(m),"#ffbc89",2.5,"7 5");
     svg+=stroke(x(t),38,x(t),182,"white",1.3,"3 3")+circle(x(t),y(c),5,"#e7fff3","#13394a");
     plot.innerHTML=svg;
     const action=tie?"Tie · skip":d<m*10000?"Repeat false update":"Skip";
     const sentence=action+". At "+t+"% gain, predicted Z is "+z+" mm. Clutter costs "+c+" mm² and skipping costs "+m+" mm².";
     get("consequence").textContent=sentence;
     const first=whole.find(v=>amount(v)<10000*m);
     get("boundary").textContent=first===undefined?"The false point never wins outright at this price.":"First whole percentage that selects the false point · "+first+"%.";
     plot.setAttribute("aria-label","Clutter cost decreases from 449 to 400 mm². "+sentence);
   }
   buttons.forEach((b,i)=>b.addEventListener("click",()=>{
      gain.value=cases[i][0];price.value=cases[i][1];draw();
   }));
   for(const el of [gain,price])el.addEventListener("input",draw);
   draw();
   get("carry-live").hidden=false;
 }
 feedbackLab();
 get("enabled").hidden=false;
})();
