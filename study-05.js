(() => {
  "use strict";
  const mm=x=>x===null?"Open":(x/10).toFixed(1);
  function table(labels,rows){
    return '<table><thead><tr>'+labels.map(s=>'<th scope="col">'+s+'</th>').join("")+'</tr></thead><tbody>'+
      rows.map(([label,...vals])=>'<tr><th scope="row">'+label+'</th>'+vals.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  }
  function calculate(n,target,period,shift){
    const rank=m=>Math.ceil((m+1)*target/100);
    const errors=(i,delta)=>{
      const survey=i*11%29-14,speed=(7*i+3)%9-4+delta,out=[];
      let fix=0;
      for(let k=0;k<=100;k++){
        if(k%period===0)fix=k;
        if(k<40||k>=50)out.push(Math.abs(20*(k-fix)+10*survey-speed*fix));
      }
      return out;
    };
    const N=n+1,base=Array.from({length:N},(_,i)=>errors(i,0));
    const peaks=base.map(e=>Math.max(...e));
    const bins=new Int32Array(1+Math.max(...peaks));
    for(const e of base)for(const x of e)bins[x]++;
    const held=base.map((e,i)=>{
      const other=peaks.filter((_,j)=>j!==i).sort((a,b)=>a-b);
      const q=other[rank(n)-1]??null;
      for(const x of e)bins[x]--;
      let p=null,left=rank(91*n);
      for(let x=0;x<bins.length;x++){
        left-=bins[x];
        if(left<=0){p=x;break;}
      }
      for(const x of e)bins[x]++;
      const test=errors(i,shift);
      return {i,q,p,peak:Math.max(...test),hits:test.filter(x=>p===null||x<=p).length};
    });
    const valid=held.filter(r=>r.q===null||r.peak<=r.q).length;
    const pooled=held.filter(r=>r.p===null||r.peak<=r.p).length;
    const frames=held.reduce((a,r)=>a+r.hits,0);
    const rate=(h,m)=>[h+"/"+m,(100*h/m).toFixed(2)+"%"];
    const grid=table(["Band / unit","Covered","Rate"],[
      ["Run / runs",...rate(valid,N)],["Pooled / runs",...rate(pooled,N)],["Pooled / frames",...rate(frames,91*N)]]);
    const report="Run rank "+rank(n)+" with "+n+" calibration runs. "+
      (rank(n)>n?"No finite run limit. An open band covers every error. ":"Run band covers "+valid+" of "+N+" visible trajectories. ")+
      (shift?"Only the test marker speed changes. The rank guarantee no longer applies.":"Every test ID is equally likely in this experiment.");
    const more=table(["ID","Peak","Run","Pool","Hits"],held.map(r=>[r.i,mm(r.peak),mm(r.q),mm(r.p),r.hits]))+
      "<p>Peak and both limits are in mm. Open means unbounded. Hits count individual positions inside the pooled band, out of 91 visible. Compare peak with each limit in its own row. Equality counts as covered.</p>";
    const command="python3 audit.py --band --calibration "+n+" --target "+target+" --spacing "+period+" --shift "+shift;
    const navy="#153549",blue="#095982",rust="#a63b0e";
    const label=(x,y,t,a="start",fill=navy)=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="${a}">${t}</text>`;
    const line=(x,y,u,v,color="#a0b6bd",width=1,dash="none")=>`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
    const dot=(x,y)=>`<circle cx="${x}" cy="${y}" r="3.8" fill="${navy}" stroke="#f0f6f6" stroke-width="1"/>`;
    const limit=200*Math.ceil(Math.max(...held.flatMap(r=>[r.peak,r.p||0,r.q||0]))/200);
    const X=i=>52+344*i/n,Y=v=>218-169*v/limit;
    let svg=label(2,18,"mm")+dot(56,12)+label(68,18,"Peak")+line(135,12,166,12,blue,3)+
      label(173,18,rank(n)>n?"Open":"Run","start",blue)+line(255,12,289,12,rust,3,"6 4")+label(297,18,"Pool","start",rust);
    for(const v of [0,limit/2,limit])svg+=line(48,Y(v),401,Y(v))+label(40,Y(v)+5,v/10,"end");
    for(const i of [0,Math.round(n/4),Math.round(n/2),Math.round(3*n/4),n])
      svg+=label(X(i),242,i,"middle")+line(X(i),43,X(i),222,"#abc3c9",1,"3 4");
    for(const [key,color,dash] of [["q",blue,"none"],["p",rust,"6 4"]]){
      if(held[0][key]!==null){
        svg+=`<polyline points="${held.map(r=>X(r.i)+","+Y(r[key])).join(" ")}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`;
      }
    }
    for(const r of held)svg+=dot(X(r.i),Y(r.peak));
    svg+=label(225,269,"Held-out run ID","middle");
    return {svg,grid,report,more,command};
  }
  studyPanel({
    title:"What does the band cover?",
    variables:[["calibration","Calibration runs",4,39,1,19],["target","Target",70,99,1,90,v=>v+"%"],
      ["spacing","Marker period",1,50,1,10,v=>v+" frames"],["shift","Test speed shift",-10,10,1,0,v=>v+" mm/s"]],
    presets:[["Five runs",[4,80,10,0]],["Too few runs",[8,90,10,0]],["Dense fixes",[19,90,1,0]],
      ["Faster marker",[19,90,10,6]],["Reverse shift",[19,90,10,-6]]],
    caption:"Each dot is a test run’s largest visible error. Compare it to the solid run limit and dashed pooled limit at that ID. An open limit has no line. Lines guide the eye across separate tests. Only visible frames count.",
    chartName:"Peak position error and two limits by held-out installation. The table reports coverage for both runs and frames.",
    viewBox:"0 0 420 282",tableTitle:"Inspect each held-out run",calculate
  });
})();