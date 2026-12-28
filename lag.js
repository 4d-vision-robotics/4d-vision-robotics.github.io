// B is in mm. Use seconds for motion, px for the mean and half-difference.
"use strict";
function timing(B,ms,V,A,e,m,h){
  const t=ms/1000, x=V*t, y=A*t*t/2;
  const rows=[1600,1920].map(z=>{
    const k=500/z,c=k*B,p=k*x,a=k*y;
    const r=Math.max(0,Math.abs(m-c)-a),s=Math.max(0,Math.abs(h)-p);
    const intervals=[0,x+y,y].map(u=>[c-k*u-e,c+k*u+e]);
    // Project onto the noiseless rectangle and replay both raw disparities.
    const offset=Math.min(a,Math.max(-a,m-c));
    const difference=Math.min(p,Math.max(-p,h));
    const v=t?difference/(k*t):0;
    const acceleration=t?-2*offset/(k*t*t):0;
    const early=c+offset+difference,late=c+offset-difference;
    const explanation={v,acceleration,early,late,e1:m+h-early,e2:m-h-late};
    return {z,c,p,a,r,s,intervals,explanation,
      mean:r<=e+1e-9, joint:r+s<=e+1e-9,
      shape:[[c-a-e,p],[c-a,p+e],[c+a,p+e],[c+a+e,p],
             [c+a+e,-p],[c+a,-p-e],[c-a,-p-e],[c-a-e,-p]]};
  });
  const limits=[0,x+y,y].map(u=>38.4*e+11*u);
  const gaps=limits.map((v,j)=>rows[0].intervals[j][0]-rows[1].intervals[j][1]);
  const verdict=key=>rows[0][key]?(rows[1][key]?"Both":"Near"):(rows[1][key]?"Far":"Neither");
  return {rows,limits,gaps,x,y,average:verdict("mean"),pair:verdict("joint")};
}

if(typeof module!=="undefined")module.exports={timing};
if(typeof document!=="undefined"){
  const $=id=>document.getElementById(id);
  const put=(id,s)=>{$(id).textContent=s;};
  const ids=["baseline","ms","speed","accel","error","mean","half"];
  const units=[" mm"," ms"," mm/s"," mm/s²"," px"," px"," px"];
  const fmt=(v,n=3)=>Number(v.toFixed(n)).toString().replace("-","−");
  const raw=v=>Number(v.toFixed(5)).toString();
  const interval=([l,r])=>"["+fmt(l)+", "+fmt(r)+"]";
  const names=["Sync","Late","Mean"];
  const relation=g=>g>1e-9?"Separate":g< -1e-9?"Overlap":"Touch";
  const text=(x,y,s,anchor="middle")=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+s+'</text>';
  const line=(x,y,u,v,k="guide")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" class="'+k+'"/>';
  const dot=(x,y,r,k)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="'+k+'"/>';
  function intervals(model){
    const L=model.rows.flatMap(r=>r.intervals.flat());
    const lo=Math.floor(Math.min(...L))-1,hi=Math.ceil(Math.max(...L))+1;
    const x=v=>32+282*(v-lo)/(hi-lo);
    let s=text(13,18,"Disparity intervals (px)","start");
    for(const t of [lo,(lo+hi)/2,hi]){
      for(let j=0;j<3;j++)s+=line(x(t),51+66*j,x(t),83+66*j);
      s+=text(x(t),241,fmt(t,1));
    }
    for(const [j,name] of names.entries()){
      const y=45+66*j;
      s+=text(14,y,name,"start")+text(330,y,relation(model.gaps[j]),"end");
      for(const [i,row] of model.rows.entries()){
        const [l,r]=row.intervals[j].map(x);
        const cy=y+14+i*14,k=i?"far":"near";
        s+=line(l,cy,r,cy,"interval "+k);
        s+=dot(l,cy,3.5,k)+dot(r,cy,3.5,k);
      }
    }
    $("span-plot").innerHTML=s;
    $("span-plot").setAttribute("aria-label",names.map((name,j)=>name+" "+relation(model.gaps[j])+". Near "+interval(model.rows[0].intervals[j])+". Far "+interval(model.rows[1].intervals[j])+" px.").join(" "));
  }
  function pair(model,m,h){
    const points=model.rows.flatMap(r=>r.shape);
    const X=[m,...points.map(p=>p[0])],Y=[Math.abs(h),...points.map(p=>Math.abs(p[1]))];
    const lo=Math.floor(Math.min(...X))-1,hi=Math.ceil(Math.max(...X))+1,T=Math.ceil(Math.max(...Y))+1;
    const x=v=>46+(v-lo)*266/(hi-lo),y=v=>117-v*78/T;
    let s=text(12,18,"Half-difference h (px)","start");
    for(const t of [-T,0,T])s+=line(46,y(t),312,y(t))+text(39,y(t)+5,fmt(t),"end");
    for(const t of [lo,(lo+hi)/2,hi])s+=line(x(t),39,x(t),195)+text(x(t),221,fmt(t));
    s+=text(180,245,"Mean m (px)");
    for(const [i,row] of model.rows.entries()){
      const k=i?"far":"near";
      const pts=row.shape.map(([v,w])=>x(v)+","+y(w)).join(" ");
      s+='<polygon class="'+k+'" points="'+pts+'"/>';
      s+=dot(x(row.c),y(0),2.4,k);
    }
    s+=dot(x(m),y(h),5.5,"observation");
    $("pair-plot").innerHTML=s;
    $("pair-plot").setAttribute("aria-label","Mean "+fmt(m)+", half-difference "+fmt(h)+" px. Compatible worlds · "+model.pair+". "+$("residuals").textContent);
  }
  function update(){
    const values=ids.map(id=>Number($(id).value));
    ids.forEach((id,j)=>{
      const s=fmt(values[j])+units[j];
      put(id+"-val",s);
      $(id).setAttribute("aria-valuetext",s);
    });
    const [B,ms,V,A,e,m,h]=values, model=timing(...values);
    put("early",fmt(m+h)+" px");
    put("late",fmt(m-h)+" px");
    put("outcome",model.pair);
    put("compare","Mean only · "+model.average+". Both readings · "+model.pair+".");
    put("residuals",model.rows.map((r,i)=>(i?"Far":"Near")+" needs "+fmt(r.r+r.s,5)+" px of error budget.").join(" ")+" The limit is "+fmt(e)+" px.");
    put("limits","One late exposure requires a baseline above "+fmt(model.limits[1],5)+" mm for separation. The mean requires more than "+fmt(model.limits[2],5)+" mm.");
    intervals(model);
    pair(model,m,h);
    $("bands").innerHTML=names.map((name,j)=>'<tr><th scope="row">'+name+'</th>'+model.rows.map(row=>'<td>'+interval(row.intervals[j])+'</td>').join("")+'<td>'+relation(model.gaps[j])+'</td></tr>').join("");
    $("breakdown").innerHTML=model.rows.map((r,i)=>'<tr><th scope="row">'+(i?"Far":"Near")+'</th><td>'+fmt(r.r,5)+'</td><td>'+fmt(r.s,5)+'</td><td>'+(r.joint?"Yes":"No")+'</td></tr>').join("");
    for(const body of [$("bands"),$("breakdown")]){
      const table=body.closest("table");
      table.setAttribute("role","table");
      body.setAttribute("role","rowgroup");
      table.tHead.setAttribute("role","rowgroup");
      const columns=Array.from(table.tHead.rows[0].cells,cell=>cell.textContent);
      for(const tr of body.rows){
        tr.setAttribute("role","row");
        tr.cells[0].setAttribute("role","rowheader");
        for(const cell of Array.from(tr.cells).slice(1)){
          cell.setAttribute("role","cell");
          const label=document.createElement("span");
          label.className="hint-label";
          label.setAttribute("aria-hidden","true");
          label.textContent=columns[cell.cellIndex];
          cell.prepend(label);
        }
      }
    }
    $("explanations").innerHTML=model.rows.map((r,i)=>{
      const w=r.explanation,label=i?"Far":"Near";
      const feasible=r.joint?"Feasible":"Rejected";
      const reason=r.joint?"Both errors are within the allowed limit.":"This best fit needs "+fmt(r.r+r.s-e,6)+" px more than the allowed error per reading.";
      const term=value=>value< -0.000005?" − "+fmt(-value,5):" + "+fmt(value,5);
      return '<div class="replay"><h4>'+label+" · "+feasible+'</h4><p>One closest motion has initial velocity '+fmt(w.v,4)+' mm/s and acceleration '+fmt(w.acceleration,4)+' mm/s².</p><pre>Early (px)\n'+fmt(w.early,5)+term(w.e1)+" = "+fmt(m+h)+'\nLate (px)\n'+fmt(w.late,5)+term(w.e2)+" = "+fmt(m-h)+'</pre><p>'+reason+'</p></div>';
    }).join("");
    put("command","python3 lagstudy.py "+ids.map((id,j)=>"--"+id+" "+raw(values[j])).join(" "));
  }
  for(const id of ids)$(id).addEventListener("input",update);
  for(const button of document.querySelectorAll("#presets button")){
    button.addEventListener("click",()=>{
      button.dataset.set.split(",").forEach((v,j)=>{$(ids[j]).value=v;});
      update();
    });
  }
  update();
  $("live").hidden=false;
}
