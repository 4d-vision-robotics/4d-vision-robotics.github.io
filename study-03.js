(() => {
  "use strict";
  const fmt=v=>v===null?"—":v.toFixed(5);
  const percent=v=>v+"%";
  function table(labels,rows){
    return '<table><thead><tr>'+labels.map(s=>'<th scope="col">'+s+'</th>').join("")+'</tr></thead><tbody>'+
      rows.map(([label,...vals])=>'<tr><th scope="row">'+label+'</th>'+vals.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
  }
  function calculate(h,j,accuracy,flip,prior,cost){
    const n=h+j, p=prior/100,r=accuracy/100,q=flip/100,c=cost/100;
    const single=(1-q)*r+q*(1-r);
    const decide=x=>Math.min(x,1-x)>=c-1e-12?"Defer":x>.5?"Pass":"Bounce";
    function posterior(k,fresh){
      const s=fresh?single:r, f=fresh?0:q;
      // Four states: pass/normal, pass/inverted, bounce/normal, bounce/inverted.
      let w=[p*(1-f),p*f,(1-p)*(1-f),(1-p)*f];
      for(let i=0;i<n;i++){
        const match=i<k?s:1-s;
        w=[w[0]*match,w[1]*(1-match),w[2]*(1-match),w[3]*match];
      }
      const pos=w[0]+w[1],neg=w[2]+w[3];
      return {pos,neg,prob:pos/(pos+neg)};
    }
    const points=[];
    let ways=1;
    for(let k=0;k<=n;k++){
      const a=posterior(k,false), b=posterior(k,true);
      points.push({k,prob:[a.prob,b.prob],mass:[ways*a.pos,ways*a.neg]});
      ways=ways*(n-k)/(k+1);
    }
    function summary(idx){
      let covered=0,wrong=0,brier=0,loss=0;
      for(const {prob,mass:[pos,neg]} of points){
        const x=prob[idx],choice=decide(x);
        brier+=pos*(1-x)**2+neg*x*x;
        if(choice==="Defer")loss+=(pos+neg)*c;
        else{
          covered+=pos+neg;
          const error=choice==="Pass"?neg:pos;
          wrong+=error;loss+=error;
        }
      }
      const value=points[h].prob[idx];
      return [fmt(value),decide(value),fmt(covered),fmt(covered?wrong/covered:null),fmt(loss),fmt(brier)];
    }
    const results=[summary(0),summary(1)];
    const grid=table(["Quantity","Shared","Fresh"],["P(pass)","Choice","Coverage","Error if answered","Mean loss","Brier score"].map(
        (label,i)=>[label,results[0][i],results[1][i]]));
    const report=h+" pass and "+j+" bounce reads. Shared model · "+results[0][1]+" at P(pass) = "+results[0][0]+
      ". Fresh model · "+results[1][1]+" at P(pass) = "+results[1][0]+".";
    const more=table(["Pass reads","Mass","Shared P","Fresh P"],points.map(({k,prob,mass})=>[k,fmt(mass[0]+mass[1]),...prob.map(fmt)]))+
      "<p>Mass is the probability of each count under the shared model. P columns give the posterior probability of pass. The population metrics use all counts, including those where the tracker defers.</p>";
    const command='python3 tracks.py --cues "'+"P".repeat(h)+"B".repeat(j)+'" --accuracy '+r+' --flip '+q+' --prior '+p+' --cost '+c;
    const X=k=>n?52+350*k/n:227,Y=x=>219-166*x;
    const navy="#153549",blue="#095982",rust="#a63b0e";
    const label=(x,y,t,a="start",fill=navy)=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="${a}">${t}</text>`;
    const line=(x,y,u,v,color="#a0b6bd",width=1,dash="none")=>`<path d="M${x} ${y} L${u} ${v}" fill="none" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}"/>`;
    let svg=label(4,19,"P(pass)")+line(124,14,154,14,blue,3)+label(162,19,"Shared","start",blue)+line(262,14,292,14,rust,3,"6 3")+label(300,19,"Fresh","start",rust);
    svg+=`<rect x="42" y="${Y(1-c)}" width="369" height="${Y(c)-Y(1-c)}" fill="#cee4e4"/>`;
    for(const y of [0,.5,1])svg+=label(34,Y(y)+5,y,"end")+line(42,Y(y),411,Y(y));
    for(const y of [c,1-c])svg+=line(42,Y(y),411,Y(y),"#5a7d81",1,"2 3");
    svg+=line(X(h),39,X(h),226,navy,1.8);
    for(const i of [0,1]){
      const color=i?rust:blue;
      if(n)svg+=`<polyline points="${points.map(a=>X(a.k)+","+Y(a.prob[i])).join(" ")}" fill="none" stroke="${color}" stroke-width="2.7" stroke-dasharray="${i?"6 4":"none"}"/>`;
      for(const a of points){
        const x=X(a.k),y=Y(a.prob[i]);
        svg+=i?`<rect x="${x-5.4}" y="${y-5.4}" width="10.8" height="10.8" fill="none" stroke="${color}" stroke-width="2"/>`:
               `<circle cx="${x}" cy="${y}" r="3.6" fill="${color}" stroke="white"/>`;
      }
    }
    for(const {k} of points)if(n<10||k%2===0||k===n)svg+=label(X(k),245,k,"middle");
    svg+=label(227,272,"Pass reads out of "+n,"middle");
    return {grid,more,report,svg,command};
  }
  studyPanel({
    title:"One clip or independent frames?",
    variables:[["right","Pass reads",0,6,1,6],["left","Bounce reads",0,6,1,0],
      ["accuracy","Read accuracy",50,95,5,80,percent],["flip","Flip probability",0,50,5,15,percent],
      ["prior","Prior for pass",10,90,5,50,percent],["cost","Cost to defer",0,50,5,10,x=>(x/100).toFixed(2)]],
    presets:[["One read",[1,0,80,15,50,10]],["No flip",[6,0,80,0,50,10]],["Balanced",[3,3,80,15,50,10]],
      ["No reads",[0,0,80,15,70,10]],["Costly delay",[6,0,80,15,50,20]]],
    caption:"Circles share a single tag inversion across the clip. Squares assume a fresh inversion on each read. The cursor selects the observed count. Shading marks deferral. Only integer counts are possible. The top two rows describe this clip. The remaining rows average over all clips of the same length under the shared model. A dash means no answers.",
    chartName:"Probability of pass for each possible number of supporting cues. A vertical cursor marks the observations and a shaded band shows when to abstain.",
    viewBox:"0 0 420 283",tableTitle:"Inspect all cue counts",calculate
  });
})();
