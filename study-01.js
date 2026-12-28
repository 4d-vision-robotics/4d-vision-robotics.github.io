(() => {
  "use strict";
  const fmt=(v,d=3)=>v===null?"—":(Math.abs(v)<.5*10**(-d)?0:v).toFixed(d);
  const sum=a=>a.reduce((x,y)=>x+y,0);
  const mean=a=>sum(a)/a.length;
  const rms=a=>Math.sqrt(mean(a.map(x=>x*x)));
  const px=x=>x+" px", scalar=x=>x.toFixed(2);
  const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th scope="col">'+x+'</th>').join("")+
    '</tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r[0]+'</th>'+r.slice(1).map(v=>'<td>'+v+'</td>').join("")+"</tr>").join("")+"</tbody></table>";
  function calculate(mid,half,shift,sigma,radial){
    const signs=[-1,1,-1,-1,1];
    const slopes=signs.map((_,i)=>mid+(i-2)*half/2),probes=[-.5,0,.5];
    const truth=s=>320+shift+500*s*(1+radial*s*s);
    const obs=slopes.map((s,i)=>truth(s)+sigma*signs[i]);
    const ss=sum(slopes.map(s=>s*s)),spread=sum(slopes.map(s=>(s-mid)**2));
    function assess(f,c){
      const predict=s=>f*s+c;
      const error=s=>predict(s)-truth(s);
      const train=rms(slopes.map((s,i)=>predict(s)-obs[i]));
      const test=rms(probes.map(error));
      const dx=f>1e-8?2000*((truth(-.5)-c)/f+.5):null;
      return {predict,error,values:[f,c,train,test,dx]};
    }
    const fixed=ss>0?assess(sum(slopes.map((s,i)=>s*(obs[i]-320)))/ss,320):null;
    let joint=null,deviation=null;
    if(half>0){
      const f=sum(slopes.map((s,i)=>(s-mid)*(obs[i]-mean(obs))))/spread;
      joint=assess(f,mean(obs)-mid*f);
      deviation=sigma*Math.sqrt(.2+(-.5-mid)**2/spread);
    }
    const rows=["Focal length (px)","Principal point (px)","Board RMS (px)","Probe RMS (px)","Left X error (mm)"].map(
      (label,j)=>[label,...[fixed,joint].map(m=>m?fmt(m.values[j]):"—")]);
    const grid=table(["Estimate","Fixed c","Joint fit"],rows);
    let report=joint?"Predicted left pixel across all 32 noise patterns · SD "+fmt(deviation)+" px for the joint fit. "+(radial?"Distortion can also shift its mean.":"The sensor follows the linear model."):
      fixed?"Repeating one direction leaves focal length and principal point inseparable. Only the fixed-c fit can be computed.":
        "Every ray is central. Both fits lack enough information to recover focal length.";
    if([fixed,joint].some(model=>model&&model.values[0]<=1e-8)){
      report+=" A nonpositive or negligible focal estimate is invalid for reconstruction. Its metric result is omitted.";
    }
    const more=table(["Slope","Clean u","Seen u","Fixed u","Joint u"],slopes.map((s,i)=>[fmt(s),fmt(truth(s),2),fmt(obs[i],2),
      fixed?fmt(fixed.predict(s),2):"—",joint?fmt(joint.predict(s),2):"—"]))+
      "<p>Validation rays · signed prediction minus clean observation, in pixels</p>"+
      table(["Slope","Fixed error","Joint error"],probes.map(s=>[fmt(s,2),fixed?fmt(fixed.error(s)):"—",joint?fmt(joint.error(s)):"—"]));
    const command="python3 camera.py --design --mid "+mid+" --half "+half+" --shift "+shift+" --sigma "+sigma+" --radial "+radial;
    const domain=Array.from({length:111},(_,i)=>(i-55)/100);
    const extent=Math.max(1,sigma,...[fixed,joint].filter(Boolean).flatMap(m=>domain.map(s=>Math.abs(m.error(s)))));
    const lim=Math.ceil(extent*1.08);
    const X=s=>231+314*s, Y=v=>136-79*v/lim;
    const navy="#173c50",blue="#115b89",rust="#a23a10";
    const label=(x,y,t,a="start",c=navy)=>`<text x="${x}" y="${y}" fill="${c}" text-anchor="${a}">${t}</text>`;
    const line=(x,y,u,v,c="#b9cbd2",w=1,dash="none")=>`<path d="M${x} ${y} L${u} ${v}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash}" fill="none"/>`;
    let svg=label(4,18,"Error (px)") + line(143,13,171,13,blue,3)+label(179,18,"Fixed c","start",blue)+
      line(282,13,310,13,rust,3,"6 3")+label(318,18,"Joint","start",rust);
    svg+=`<rect x="${X(mid-half)-.5}" y="50" width="${Math.max(1,628*half)}" height="172" fill="#c5e2e1"/>`;
    for(const v of [-lim,0,lim])svg+=line(57,Y(v),405,Y(v),v?"#a5bfc9":"#6a8a9c")+label(50,Y(v)+5,v,"end");
    for(const s of probes)svg+=line(X(s),50,X(s),222,"#7895a5",1,"3 4")+label(X(s),243,s,"middle");
    for(const [model,color,pattern] of [[fixed,blue,"none"],[joint,rust,"8 5"]]){
      if(!model)continue;
      svg+=`<polyline fill="none" stroke="${color}" stroke-width="2.7" stroke-dasharray="${pattern}" points="${domain.map(s=>X(s)+","+Y(model.error(s))).join(" ")}"/>`;
    }
    signs.forEach((v,i)=>svg+=`<rect x="${X(slopes[i])-3.7}" y="${Y(sigma*v)-3.7}" width="7.4" height="7.4" fill="${navy}" stroke="white"/>`);
    svg+=label(231,269,"Ray slope X/Z","middle");
    return {svg,grid,report,more,command};
  }
  studyPanel({
    title:"Where does the fit generalize?",
    variables:[["mid","Board center",-.25,.25,.01,.25,scalar],["half","Half-span",0,.30,.01,.05,scalar],
      ["shift","Principal shift",-8,8,1,6,px],["sigma","Noise magnitude",0,2,.25,1,px],["radial","Radial term",-.12,.12,.01,0,scalar]],
    presets:[["No noise",[.25,.05,6,0,0]],["Wide board",[0,.3,6,1,0]],["Repeated ray",[.25,0,6,1,0]],
      ["All central",[0,0,6,1,0]],["Distortion",[0,.3,0,0,.12]]],
    caption:"Predicted u minus the clean sensor value. The shaded interval spans the board. Squares show the five measurement errors and may overlap. Vertical guides mark validation slopes. The solid curve holds c at 320 px. Dashes fit both parameters. Coincident curves overlap. The vertical scale adapts to each trial.",
    chartName:"Signed prediction error across ray slopes for the fixed and joint models, with the calibration region shaded and noise samples marked.",
    viewBox:"0 0 420 278",tableTitle:"Inspect measured and predicted pixels",calculate
  });
})();
