/* The rule may be changed freely on development frames. Evaluation data
   is requested only by the reveal action. All state is local to this tab. */
(function(G){
  "use strict";
  if(!G) return;
  const $=id=>document.getElementById(id), put=(id,s)=>$(id).textContent=s;
  const dev=G.development();
  let reference=null,later=null,exploring=false,selected=[],fitted=false;
  const label={nearest:"Nearest pixel",inverse:"Inverse depth",adaptive:"Adaptive"};
  const result={FP:"Hidden point accepted",FN:"Visible point rejected",
                TP:"Visible point retained",TN:"Hidden point rejected"};
  const truth={visible:"visible",self:"self-occluded",external:"behind the post",
    covered:"covered by the case","other link":"hidden by another link"};
  const surfaces={table:"table",occluder:"post",panel:"lid",handle:"handle",carrier:"base"};
  const corner=["upper left","upper right","lower left","lower right"];
  const rate=(n,d)=>(100*n/d).toFixed(1)+"%";
  const fraction=(n,d)=>n+" / "+d+" · "+rate(n,d);
  const signed=z=>(z<0?"−":"+")+Math.abs(z).toFixed(3);
  const digits=k=>String(k).padStart(2,"0");
  function settings(){
    const family=$("family").value;
    return {family,rule:family==="adaptive"?Number($("limit").value):family,
      a:Number($("a").value),b:Number($("b").value),tau:Number($("threshold").value)};
  }

  // Plot the 60 samples, not a model of the unobserved thresholds between them.
  const X=tau=>54+484*(tau-.5)/29.5;
  function chart(rows,m){
    const fp=r=>r.fp/(r.tn+r.fp),fn=r=>r.fn/(r.tp+r.fn);
    const high=Math.max(.6,Math.ceil(10*Math.max(...rows.map(fp),...rows.map(fn)))/10);
    const Y=val=>199-179*val/high;
    const series=f=>rows.map(r=>X(r.tau)+","+Y(f(r))).join(" ");
    const x=X(m.tau),y=Y(fn(m));
    let html='<g font-size="17" fill="#d9e6eb">';
    for(let i=0;i<=3;i++){
      const level=high*i/3,pos=Y(level);
      html+='<path stroke="#465565" d="M54 '+pos+' H538"/><text x="45" text-anchor="end" y="'+(pos+6)+'">'+Math.round(100*level)+'%</text>';
    }
    for(const tau of [.5,5,10,15,20,25,30]){
      html+='<text text-anchor="middle" x="'+X(tau)+'" y="225">'+tau+'</text>';
    }
    html+='</g><g stroke-width="3.5" fill="none" stroke-linejoin="round">'+
      '<polyline stroke="#69e8d2" points="'+series(fp)+'"/>'+
      '<polyline stroke="#ffab73" stroke-dasharray="10 5" points="'+series(fn)+'"/></g>'+
      '<path d="M'+x+' 10 V204" stroke="white" stroke-width="1.4"/>'+
      '<circle cx="'+x+'" cy="'+Y(fp(m))+'" r="8" fill="#0c1928" stroke="#69e8d2" stroke-width="3"/>'+
      '<path transform="translate('+x+' '+y+')" d="M0 -6 L6 0 0 6 -6 0Z" fill="#ffab73" stroke="#0c1928"/>';
    $("trade").innerHTML=html;
    put("alt","As τ increases from 0.5 to 30 mm, hidden acceptance rises from "+
      rate(rows[0].fp,m.fp+m.tn)+" to "+rate(rows[59].fp,m.fp+m.tn)+
      " and visible rejection falls from "+rate(rows[0].fn,m.tp+m.fn)+" to "+rate(rows[59].fn,m.tp+m.fn)+
      ". At "+m.tau+" mm, "+$("accept").textContent+" hidden accepted, "+$("reject").textContent+
      " visible rejected. The table below lists all sampled thresholds.");
  }

  const title=({family,rule,tau})=>label[family]+(family==="adaptive"?" · "+rule+" mm span":"")+" · τ = "+tau+" mm";
  function compare(rows,plan,name){
    const {a,b}=plan;
    const r=G.audit(rows,reference.rule,reference.tau);
    const c=G.audit(rows,plan.rule,plan.tau);
    const loss=result=>result==="FP"?a:result==="FN"?b:0;
    let fixes=0,newErrors=0,first=0,second=0;
    for(let i=0;i<r.length;i++){
      const l=loss(r[i].result),m=loss(c[i].result);
      first+=l;second+=m;
      if(l>m) fixes++;
      if(l<m) newErrors++;
    }
    return name+" · "+(fixes+newErrors)+" disagreements out of "+rows.length+
      ". Fixes "+fixes+", new errors "+newErrors+". Total cost "+first+" → "+second+
      " (change "+(second>first?"+":"")+(second-first)+").";
  }
  function paired(){
    const plan=settings();
    $("pin").hidden=!!later;
    $("clear").hidden=!!later || !reference;
    $("pair").hidden=!!later && !reference;
    $("differences").hidden=$("changed").disabled=!reference;
    $("eval-diff").hidden=!later;
    $("comparison-jump").hidden=!later || !reference;
    $("paired-sheet").hidden=!reference;
    put("sheet-context",reference?"Reference · "+title(reference)+". Current · "+title(plan)+". FP cost "+plan.a+", FN cost "+plan.b+".":"");
    put("pin",reference?"Replace reference with current rule":"Keep current rule as reference");
    put("dev-diff","");put("eval-diff","");
    if(reference){
      put("reference","Reference · "+title(reference)+". Chosen at FP / FN costs "+reference.a+" / "+reference.b+
        ". Both rules scored at "+plan.a+" / "+plan.b+" below, reference first.");
      put("dev-diff",compare(dev,plan,"Development"));
      if(later) put("eval-diff",compare(later,plan,"Evaluation"));
    }else{
      put("reference","Optional. Keep one rule, then change settings to test a second. Both will be scored on the same points using the current costs.");
      if($("filter").value==="changed") $("filter").value="errors";
    }
  }
  $("pin").addEventListener("click",()=>{
    reference=settings();update();
    put("live","Reference saved. "+$("reference").textContent);
  });
  $("clear").addEventListener("click",()=>{
    reference=null;update();$("pin").focus();
    put("live","Reference removed.");
  });

  function trace(){
    const q=selected[Number($("example").value)];
    if(!q) return;
    const nearest=Number(q.x>=.5)+2*Number(q.y>=.5);
    const x=91+128*q.x,y=33+128*q.y;
    let html='<rect x="91" y="33" width="128" height="128" fill="#fff" stroke="#628386" stroke-width="1.5"/>'+
      '<path stroke="#b0c2c4" stroke-dasharray="4 3" d="M155 33V161 M91 97H219"/>';
    q.depths.forEach((z,i)=>{
      const hi=nearest===i,c=91+128*(i%2),r=i<2?33:161;
      html+='<circle cx="'+c+'" cy="'+r+'" r="'+(hi?7:4)+'" fill="'+(hi?"#067568":"#53697a")+'"/>'+
        '<text x="'+(i%2?232:78)+'" text-anchor="'+(i%2?"start":"end")+'" y="'+(r+5)+
        '" font-size="15" font-weight="'+(hi?720:460)+'" fill="'+(hi?"#06564b":"#263e50")+'">'+z.toFixed(2)+'</text>';
    });
    $("square").innerHTML=html+'<circle cx="'+x+'" cy="'+y+'" r="8" fill="none" stroke="#b04410" stroke-width="3"/>';
    put("query-name","Frame "+digits(q.k)+" · "+q.name+" · "+q.result);
    put("verdict",result[q.result]);
    put("truth","The exact ray at ("+q.u.toFixed(3)+", "+q.v.toFixed(3)+") px shows the point is "+truth[q.state]+
      ". Its predicted depth is "+q.z.toFixed(3)+" mm. The "+surfaces[q.front]+" is first, "+
      (q.visible?"at this depth.":q.gap.toFixed(3)+" mm closer along camera z."));
    $("locate").href="index.html?point="+encodeURIComponent(q.name)+"&frame="+q.k+"#lab";
    const {family,rule,tau}=settings();
    const mode=family==="adaptive"?(q.span<=rule?" ≤ ":" > ")+rule+" mm, so we use ":", using ";
    put("measure","Span "+q.span.toFixed(2)+" mm"+mode+label[q.method].toLowerCase()+
      ". Nearest gives "+q.nearest.toFixed(3)+" mm. Inverse gives "+q.inverse.toFixed(3)+" mm.");
    put("residual","Sample minus prediction is "+signed(q.residual)+" mm. The magnitude "+
      (Math.abs(q.residual)<=tau?"is at most ":"exceeds ")+tau+" mm, so the rule "+
      (q.result[1]==="P"?"accepts":"rejects")+" this point. Decisions use unrounded depths.");
    $("versus").hidden=!reference;
    if(reference){
      const alt=G.audit([q],reference.rule,reference.tau)[0];
      put("versus","Reference · "+alt.result+" using "+label[alt.method].toLowerCase()+
        ", residual "+signed(alt.residual)+" mm. "+
        (q.result===alt.result?"Same decision.":q.result[0]==="T"?"Current rule fixes an error.":"Current rule introduces an error."));
    }else put("versus","");
    put("tap-text","Offsets right and down are "+q.x.toFixed(4)+" and "+q.y.toFixed(4)+" px. "+
      q.depths.map((d,i)=>corner[i]+" "+d.toFixed(4)+" mm"+(i===nearest?" (nearest)":"")).join(", ")+".");
  }
  function examples(){
    const {rule,tau}=settings(),filter=$("filter").value;
    const source=$("split").value==="eval" && later?later:dev;
    const previous=selected[Number($("example").value)];
    const other=reference && filter==="changed"?G.audit(source,reference.rule,reference.tau):null;
    selected=G.audit(source,rule,tau).filter((q,i)=>filter==="all" || filter===q.result ||
      (other && q.result!==other[i].result) ||
      (filter==="errors" && q.result[0]==="F"));
    $("example").replaceChildren(...selected.map((q,i)=>new Option(digits(q.k)+" · "+q.name+" · "+q.result,i)));
    const keep=previous?selected.findIndex(q=>q.k===previous.k && q.name===previous.name):-1;
    if(keep>=0) $("example").selectedIndex=keep;
    $("trace").hidden=!selected.length;
    $("example").disabled=!selected.length;
    $("none").hidden=!!selected.length;
    put("none",selected.length?"":"No matches in this split. Choose All queries to inspect any decision.");
    if(selected.length) trace();
    else $("locate").removeAttribute("href");
    if(!selected.length) for(const id of ["square","query-name","verdict","truth","measure","residual","tap-text","versus"]) put(id,"");
  }
  function update(){
    const {family,rule,a,b,tau}=settings(),frozen=!!later;
    const rows=G.curve(dev,rule),m=rows.find(r=>r.tau===tau);
    const cost=r=>G.cost(r,a,b);
    const desc=family==="adaptive"?"Interpolate inverse depth if the four depths span at most "+rule+
      " mm. Otherwise choose the nearest pixel. Fitting tries all six limits.":
      family==="nearest"?"Use the closest pixel center. An exact half-pixel tie goes to the larger coordinate.":
      "Bilinearly interpolate the four reciprocals and invert the result. A boundary can mix different surfaces.";
    put("description",desc+" Accept when |sample − prediction| ≤ τ.");
    put("phase",exploring?"Exploratory replay":frozen?"Rule fixed":"Choose a rule");
    $("limit").disabled=family!=="adaptive";
    $("settings").disabled=$("threshold").disabled=frozen;
    $("trade").classList.toggle("locked",frozen);
    $("future").disabled=!frozen;
    $("later").hidden=$("revise").hidden=$("review-help").hidden=!frozen;
    $("prompt").hidden=$("reveal").hidden=frozen;
    $("reveal").setAttribute("aria-expanded",String(frozen));
    put("read-tau",tau.toFixed(1)+" mm");
    $("threshold").setAttribute("aria-valuetext",tau+" millimeters");
    put("rule",title(settings()));
    put("accept",fraction(m.fp,m.fp+m.tn));
    put("reject",fraction(m.fn,m.tp+m.fn));
    put("loss",a+" × "+m.fp+" + "+b+" × "+m.fn+" = "+cost(m));
    put("fit-info",fitted?"Lowest development cost among "+(family==="adaptive"?360:60)+" candidates in this family.":"");
    chart(rows,m);
    const row=(name,r)=>'<tr><th scope="row">'+name+'</th><td>'+r.tp+'</td><td>'+r.fp+'</td><td>'+r.tn+
      '</td><td>'+r.fn+'</td><td>'+(cost(r)/(r.tp+r.fp+r.tn+r.fn)).toFixed(5)+'</td></tr>';
    let totals=row("Development",m);
    put("outcome","");
    $("motion").href=later?"motion.html?gate="+rule+"&tau="+tau:"motion.html";
    if(later){
      const test=G.matrix(later,rule,tau);
      totals+=row("Evaluation",test);
      put("outcome",(exploring?"Exploratory comparison. ":"")+"Hidden accepted "+fraction(test.fp,test.fp+test.tn)+
        ". Visible rejected "+fraction(test.fn,test.tp+test.fn)+". Weighted cost "+cost(test)+
        ". Compare cost per query because the split sizes differ.");
    }
    $("totals").innerHTML=totals;
    put("sweep-label","Development · "+(m.fp+m.tn)+" hidden · "+(m.fn+m.tp)+" visible · FP cost "+a+" · FN cost "+b);
    $("sweep").innerHTML=rows.map(r=>'<tr'+(r.tau===tau?' class="active" aria-current="true"':'')+
      '><th scope="row">'+r.tau.toFixed(1)+'</th><td>'+r.fp+" ("+rate(r.fp,r.fp+r.tn)+
      ')</td><td>'+r.fn+" ("+rate(r.fn,r.tp+r.fn)+')</td><td>'+cost(r)+'</td></tr>').join("");
    paired();examples();
    put("live",$("rule").textContent+". "+m.fp+" false accepts, "+m.fn+" false rejects. Cost "+cost(m)+". "+
      $("fit-info").textContent+" "+$("outcome").textContent+" "+$("dev-diff").textContent+" "+$("eval-diff").textContent);
  }
  function change(){fitted=false;update();}
  $("settings").addEventListener("change",change);
  $("threshold").addEventListener("input",change);
  $("trade").addEventListener("click",e=>{
    if(later) return;
    const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform($("trade").getScreenCTM().inverse());
    $("threshold").value=Math.max(1,Math.min(60,Math.round(1+(pos.x-54)/484*59)))/2;
    change();
  });
  $("fit").addEventListener("click",()=>{
    const {family,a,b}=settings();
    const best=G.fit(dev,family,a,b);
    if(family==="adaptive") $("limit").value=best.rule;
    $("threshold").value=best.tau;
    fitted=true;update();
  });
  $("reveal").addEventListener("click",()=>{
    later=G.evaluation();
    $("future").disabled=false;
    $("split").value="eval";
    $("filter").value="errors";
    update();$("eval-title").focus();
  });
  $("revise").addEventListener("click",()=>{
    later=null;exploring=true;
    $("split").value="dev";
    put("prompt","Later outcomes have been seen. Use this replay to investigate sensitivity.");
    update();$("family").focus();
  });
  for(const id of ["split","filter","example"]){
    $(id).addEventListener("change",()=>{
      if(id==="example") trace();else examples();
      put("live",selected.length?selected.length+" matching queries. "+$("query-name").textContent+
        ". "+$("verdict").textContent+". "+$("residual").textContent:$("none").textContent);
    });
  }
  $("split").value="dev";
  update();
  $("fallback").hidden=true;
  $("calibration").hidden=false;
})(globalThis.GateLab);
