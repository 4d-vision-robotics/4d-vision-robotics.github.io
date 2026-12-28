(() => {
  "use strict";
  const fmt=(x,d=4)=>x.toFixed(d);
  const mm=x=>x+" mm";
  function table(labels,rows){
    return '<table><thead><tr>'+labels.map(s=>'<th scope="col">'+s+'</th>').join("")+'</tr></thead><tbody>'+
      rows.map(([label,...vals])=>'<tr><th scope="row">'+label+'</th>'+vals.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  }
  function calculate(n,interval,gain,odom,read,survey){
    const Q=odom*odom,R=read*read,S=survey*survey;
    function simulate(g){
      let v=0,w=0,b=0,peak=0,total=0;
      const rows=[];
      for(let k=1;k<=n;k++){
        v+=Q;
        w+=Q;
        const pre=Math.sqrt(v+b*b*S),naivePre=Math.sqrt(w);
        const update=interval>0&&k%interval===0;
        if(update){
          b=(1-g)*b+g;
          v=(1-g)**2*v+g*g*R;
          w=(1-g)**2*w+g*g*(R+S);
        }
        const post=Math.sqrt(v+b*b*S),naive=Math.sqrt(w);
        peak=Math.max(peak,pre,post);
        total+=post**2;
        rows.push({k,pre,post,naive,naivePre,b,update});
      }
      return {rows,peak,pooled:Math.sqrt(total/n),...rows[n-1]};
    }
    const output=simulate(gain),{rows,peak,post,naive,b,pooled}=output;
    const search=Array.from({length:101},(_,i)=>{
      const result=simulate(i/100);
      return [i/100,result.post,result.naive];
    });
    const best=i=>search.reduce((a,b)=>Math.round(b[i]*1e10)<Math.round(a[i]*1e10)?b:a);
    const oracle=best(1),naivePick=best(2);
    const grid=table(["After "+n+" steps","Value","Unit"],[
       ["Shared RMS",fmt(post),"mm"],["Fresh RMS",fmt(naive),"mm"],
       ["Peak RMS",fmt(peak),"mm"],["Pooled RMS",fmt(pooled),"mm"],["Survey weight",fmt(b),"ratio"]]);
    const report="Best tested gain for final RMS · shared "+fmt(oracle[0],2)+" vs fresh "+fmt(naivePick[0],2)+
      ". Using these gains on the shared route gives "+fmt(oracle[1],3)+" mm and "+fmt(naivePick[1],3)+" mm, respectively.";
    const more=table(["Step","Pre","Post","Fresh","Weight"],rows.map(row=>[
        row.k+(row.update?"*":""),fmt(row.pre,2),fmt(row.post,2),fmt(row.naive,2),fmt(row.b,3)]))+
      "<p>* Landmark update. Pre and post show shared-model RMS in mm. Fresh gives the alternative post-update RMS. Weight is the accumulated coefficient of the survey error.</p>";
    const command="python3 drift.py --fusion --length "+n+" --interval "+interval+" --gain "+gain+" --odom "+odom+" --read "+read+" --survey "+survey;
    const navy="#153549",blue="#095982",rust="#a63b0e";
    const label=(x,y,t,a="start",fill=navy)=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="${a}">${t}</text>`;
    const line=(x,y,u,v,color="#a0b6bd",width=1,dash="none")=>`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
    const limit=Math.max(2,2*Math.ceil(peak*.55));
    const X=k=>51+346*k/n,Y=v=>220-172*v/limit;
    let svg=label(1,18,"RMS (mm)")+line(135,13,163,13,blue,3)+label(170,18,"Shared","start",blue)+line(271,13,303,13,rust,3,"7 4")+label(310,18,"Fresh","start",rust);
    for(const y of [0,limit/2,limit])svg+=label(40,Y(y)+5,y,"end")+line(51,Y(y),397,Y(y));
    for(const k of [0,n/3,n*2/3,n])svg+=label(X(k),245,k,"middle")+line(X(k),41,X(k),220,"#abc3c9",1,"3 4");
    for(const row of rows)if(row.update)svg+=line(X(row.k),222,X(row.k),228,navy,1.4);
    for(const [before,after,color,dash] of [["pre","post",blue,"none"],["naivePre","naive",rust,"6 4"]]){
      const coords=[[0,0]];
      for(const row of rows){
        coords.push([row.k,row[before]]);
        if(row.update)coords.push([row.k,row[after]]);
      }
      svg+=`<polyline points="${coords.map(([x,y])=>fmt(X(x),3)+","+fmt(Y(y),3)).join(" ")}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash}"/>`;
    }
    svg+=label(225,270,"Route step","middle");
    return {svg,grid,report,more,command};
  }
  studyPanel({
    title:"How far can a repeated fix help?",
    variables:[["length","Route length",12,120,6,60,v=>v+" steps"],["interval","Fix interval",0,20,1,6,v=>v?v+" steps":"Off"],
      ["gain","Correction gain",0,1,.01,.5,v=>v.toFixed(2)],["odom","Odometry SD",0,5,.5,2,mm],
      ["read","Readout SD",0,10,.5,3,mm],["survey","Survey SD",0,30,1,10,mm]],
    presets:[["No fixes",[60,0,.5,2,3,10]],["Perfect survey",[60,6,.5,2,3,0]],["Survey only",[60,6,.5,0,0,10]],
      ["Hard reset",[60,6,1,2,3,10]],["Poor survey",[60,6,.21,2,3,20]]],
    caption:"The solid curve reuses the same survey. The dashed curve assumes an independent survey each time. Ticks mark corrections. Vertical jumps include the pre- and post-fix states. Coincident curves overlap. The vertical scale adjusts. Summary metrics use the shared model unless labeled fresh.",
    chartName:"Root mean square position error before and after periodic landmark observations under a shared survey and an independent survey.",
    viewBox:"0 0 420 282",tableTitle:"Inspect every route step",calculate
  });
})();
