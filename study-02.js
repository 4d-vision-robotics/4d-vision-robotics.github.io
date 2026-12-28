(() => {
  "use strict";
  const format=(v,d=4)=>v===null?"—":(Math.abs(v)<.5*10**(-d)?0:v).toFixed(d);
  const sum=xs=>xs.reduce((a,b)=>a+b,0);
  const dot=(x,y)=>sum(x.map((v,i)=>v*y[i]));
  const T=[.25,.5,.75,1], bend=t=>4*t*(1-t);
  function calculate(depth,speedCM,arcCM,otherCM,jitter){
    const speed=speedCM/100, arc=arcCM/100, other=otherCM/100;
    const centers=T.map(t=>.10*t+arc*bend(t));
    const pixels=T.map((t,i)=>500*(speed*t+other*bend(t)-centers[i])/depth+jitter*[1,-1,-1,1][i]);
    const tt=dot(T,T),tc=dot(T,centers),cc=dot(centers,centers);
    const ty=dot(T,pixels)/500,cy=dot(centers,pixels)/500;
    const det=tt*cc-tc*tc;
    const rho=arc===0?null:(tc*ty-tt*cy)/det;
    const rate=rho===null?ty/tt:(cc*ty-tc*cy)/det;
    const prediction=t=>500*(rate*t-(rho??0)*(.10*t+arc*bend(t)));
    const reverse=500*(speed+.10)/depth;
    const valid=rho!==null&&rho>1e-9;
    const trial=valid?500*(rate+.10*rho):null;
    const rms=Math.sqrt(sum(T.map((t,i)=>(prediction(t)-pixels[i])**2))/4);
    const sd=rho===null?null:1/(500*Math.sqrt(det/tt));
    const rows=[
      ["Track RMS",format(rms),"px"],["Inverse depth",format(rho),"1/m"],
      ["Fitted depth",format(valid?1/rho:null),"m"],["Fitted speed",format(valid?rate/rho:null),"m/s"],
      ["Reverse error",format(valid?trial-reverse:null),"px"],["Inverse depth SD",format(sd),"1/m"]
    ];
    const table=(columns,data)=>'<table><thead><tr>'+columns.map(s=>'<th scope="col">'+s+'</th>').join("")+
      '</tr></thead><tbody>'+data.map(([k,...r])=>'<tr><th scope="row">'+k+'</th>'+r.map(s=>'<td>'+s+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
    const grid=table(["Quantity","Value","Unit"],rows);
    let report;
    if(rho===null)report="Rank loss. Only the image slope can be fitted. The reverse prediction is undetermined.";
    else if(!valid)report="No finite positive depth passes the inverse-depth check. The image fit is shown only as a diagnostic.";
    else report="Reverse pass at 1 s · predicted "+format(trial,2)+" px, measured "+format(reverse,2)+" px. "+(Math.abs(trial-reverse)>.001?"The fitted motion does not transfer exactly.":"The endpoint agrees to 0.001 px.");
    if(!valid)report+=" The measured reverse displacement is "+format(reverse,2)+" px.";
    const more=table(["Time (s)","C (m)","Seen (px)","Fit (px)"],
      T.map((t,i)=>[format(t,2),format(centers[i]),format(pixels[i],3),format(prediction(t),3)]));
    const command="python3 motion.py --sweep --depth "+depth+" --speed "+speed+" --arc "+arc+" --object-arc "+other+" --jitter "+jitter;
    const navy="#133847",blue="#0b5a83",rust="#a03b13";
    const X=t=>52+218*t;
    const curve=Array.from({length:41},(_,i)=>[i/40,prediction(i/40)]);
    const lim=Math.ceil(Math.max(40,Math.abs(reverse),...pixels.map(Math.abs),...curve.map(([t,u])=>Math.abs(u)))*1.1);
    const Y=u=>136-u*80/lim;
    const label=(x,y,s,a="start",color=navy)=>`<text x="${x}" y="${y}" fill="${color}" text-anchor="${a}">${s}</text>`;
    const line=(x,y,u,v,c="#b8cbd0",d="none")=>`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${c}" stroke-dasharray="${d}"/>`;
    const dotAt=(x,y)=>`<circle cx="${x}" cy="${y}" r="4.8" fill="${rust}" stroke="white"/>`;
    let svg=label(4,18,"Displacement (px)")+label(355,18,"Reverse","middle");
    svg+='<rect x="304" y="43" width="103" height="186" fill="#daeaec"/>';
    for(const y of [-lim,0,lim])svg+=line(48,Y(y),407,Y(y),y?"#9cb3bc":"#71909a")+label(42,Y(y)+5,y,"end");
    for(const t of [0,.5,1])svg+=line(X(t),45,X(t),223,"#8ba8b4","3 5")+label(X(t),246,t,"middle");
    svg+=label(161,269,"Training time (s)","middle")+label(355,246,"1 s","middle");
    svg+=`<polyline fill="none" stroke="${blue}" stroke-width="2.8" points="${curve.map(([t,u])=>X(t).toFixed(5)+","+Y(u).toFixed(5)).join(" ")}"/>`;
    T.forEach((t,i)=>svg+=dotAt(X(t),Y(pixels[i])));
    svg+=dotAt(355,Y(reverse));
    if(valid){
      svg+=line(355,Y(reverse),355,Y(trial),blue,"3 3");
      svg+=`<rect x="347" y="${Y(trial)-8}" width="16" height="16" stroke="${blue}" stroke-width="2.5" fill="none"/>`;
    }else svg+=label(355,269,"No fit","middle",rust);
    return {svg,grid,report,more,command};
  }
  const cm=v=>v+" cm";
  studyPanel({
    title:"One trajectory, two explanations",
    variables:[["depth","True depth",1,5,.25,2,v=>v+" m"],["speed","Mean object speed",-10,15,1,6,v=>v+" cm/s"],
      ["arc","Camera offset",-8,8,1,4,cm],["other","Object offset",-6,6,1,0,cm],["noise","Pixel jitter",0,2,.25,0,v=>v+" px"]],
    presets:[["Moving near",[2,6,0,0,0]],["Static far",[5,0,0,0,0]],["Wrong model",[2,6,4,2,0]],
      ["Invalid depth",[2,6,4,6,0]],["Weak signal",[2,6,1,0,1]]],
    caption:"Dots are measured pixel displacements. The solid line fits the four observations on the left. The shaded panel shows an independent reverse pass. Its square is the fitted prediction. A missing square means the fit cannot give a unique physical prediction. The vertical scale adapts to the trial. SD assumes independent one-pixel noise.",
    chartName:"A fitted image trajectory and a separate prediction check when the camera reverses travel.",
    viewBox:"0 0 420 278",tableTitle:"Inspect the four training samples",calculate
  });
})();
