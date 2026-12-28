(function(A){
  "use strict";
  if(!A)return;
  const $=id=>document.getElementById(id),put=(id,s)=>$(id).textContent=s;
  const presets=[["rim","world-slope",57,58],["stud","base-hold",15,20],["stud","world-slope",20,1],
    ["stud","camera-hold",41,42],["deck","camera-hold",19,20]];
  const buttons=[...document.querySelectorAll("[data-pair]")];
  const fraction=(value,total)=>total?value+" / "+total:"NA";
  const n=x=>x===null?"NA":x.toFixed(3);
  const model=x=>x[0].toUpperCase()+x.slice(1).replace("-"," ");
  const format=(lo,hi)=>lo===hi?String(lo):lo+"–"+hi;
  const bound=x=>x===null?"∞":x===0?"0":x<.000001?x.toExponential(2):x.toFixed(6);
  function list(frames){
    const spans=[];
    for(const k of frames){
      const tail=spans[spans.length-1];
      if(tail&&tail[1]===k-1)tail[1]=k;
      else spans.push([k,k]);
    }
    return spans.length?spans.map(p=>format(...p)).join(", "):"none";
  }
  let target,key,a,b,bands,base,test,selected,mark;
  function graph(){
    const X=g=>58+(g-.5)*6.45;
    const rows=[["covered","Accepted while visible","#74dbdd"],["correct","Correct identity","#c2e0a5"],["false","False while hidden","#ffae85"]];
    let svg="";
    const totals=test.scores[key],max=totals.total;
    for(const [i,[field,label,color]] of rows.entries()){
      const top=i*107+35,Y=value=>top+61*(1-value/max);
      const tick=y=>'<text x="45" y="'+(Y(y)+6)+'" text-anchor="end">'+y+'</text>';
      svg+='<g fill="#dfecf1" font-size="18">'+tick(0)+tick(max)+
        '<text x="58" y="'+(top-12)+'" fill="'+color+'" font-weight="600">'+label+'</text></g>';
      for(const y of [0,max/2,max])svg+='<path d="M58 '+Y(y)+'H574" stroke="#476070" stroke-dasharray="'+(y===max/2?"3 5":"0")+'"/>';
      for(const [g,col] of [[a,"#f4faff"],[b,"#ffd083"]]){
        svg+='<path stroke="'+col+'" stroke-width="1.6" d="M'+X(g)+' '+(top-5)+'v71"/>';
      }
      const path=bands.map((c,j)=>(j===0?"M":"L")+X(c.lo-.5)+" "+Y(c[field])+"H"+X(c.hi+.5)).join("");
      const val=g=>bands.find(c=>g>=c.lo&&g<=c.hi)[field];
      svg+='<path d="'+path+'" stroke="'+color+'" fill="none" stroke-width="3.6" stroke-linejoin="round"/>'+
        '<circle cx="'+X(a)+'" cy="'+Y(val(a))+'" r="8" fill="#0c1928" stroke="white" stroke-width="3"/>'+
        '<rect x="'+(X(b)-4.5)+'" y="'+(Y(val(b))-4.5)+'" width="9" height="9" fill="#ffd083" stroke="#0c1928"/>';
    }
    for(const g of [1,10,20,30,40,50,60,70,80]){
      svg+='<text x="'+X(g)+'" y="344" font-size="19" text-anchor="middle" fill="#dfeaf2">'+g+'</text>';
    }
    $("sweep").innerHTML=svg;
    put("subject",$("target").selectedOptions[0].text+" · "+model(key));
    const peak=Math.max(...bands.map(c=>c.correct));
    const best=bands.filter(c=>c.correct===peak).map(c=>format(c.lo,c.hi)).join(", ");
    put("trend","Most correct at "+best+" mm · "+peak+" of "+totals.visible+" visible frames. Only integer gates are shown.");
  }

  function firstChange(){
    const left=base.traces[key],right=test.traces[key];
    const diff=left.filter((r,i)=>r.match!==right[i].match);
    mark=diff.length?diff[0].k:Math.max(...[selected.range.lowAt,selected.range.highAt,test.start+1].filter(Number.isInteger));
    const act=r=>r.match?"accepts the "+r.match:"skips";
    if(diff.length){
      const l=diff[0],r=right[l.k-test.start-1];
      const brief="At frame "+l.k+" the target is "+(l.visible?"visible":"hidden")+
        ". Both forecasts put the nearest detection at "+l.decision.nearest.distance.toFixed(6)+" mm. A "+act(l)+" and B "+act(r)+".";
      put("decision",brief+" Choices differ on "+diff.length+" of "+right.length+" frames.");
    }else{
      put("decision","Both gates produce identical choices at all "+right.length+" scored times. Try a different pattern below.");
    }
    const slot=mark-test.start-1;
    const stamps=r=>r.history.map(x=>x.k).join(", ");
    const vec=q=>"("+q.map(n).join(", ")+")";
    const now=left[slot];
    const rec=now.history.map(x=>"frame "+x.k+" → "+vec(x.xyz)).join(" and ");
    const text=diff.length?"The first different action is at frame "+mark+".":"Inspect a shared decision at "+mark+".";
    put("replay",text+" Both runs use "+rec+" mm in "+key.split("-")[0]+" axes. The "+key.split("-")[1]+" forecast is "+vec(now.decision.y)+" mm.");
    put("trace-caption","Records are the accepted frame numbers available before each action.");
    let table="";
    for(let i=slot;i<=slot+1&&i<left.length;i++){
      for(const [name,row] of [["A",left[i]],["B",right[i]]]){
        const nn=row.decision.nearest;
        const data=[row.k,stamps(row),row.ids[nn.index],n(nn.distance),row.match?"Accept":"Skip"];
        table+='<tr><th scope="row">'+name+'</th>'+data.map(v=>'<td>'+v+'</td>').join("")+'</tr>';
      }
    }
    $("trace").innerHTML=table;
    put("prompt",diff.length?"Can one skipped update restore the earlier choices? Give a test that could disprove your answer.":
      "Give one other gate that should preserve the choices. Justify both inequalities.");
    put("open-frame","Try B at frame "+mark+" →");
    $("open-frame").href="association.html?target="+target+"&model="+key+"&gate="+b+"&frame="+mark;
  }

  function result(){
    const L=base.scores[key],R=test.scores[key];
    const difference=R.covered-L.covered;
    put("headline",difference===0?"Same coverage":Math.abs(difference)+(difference>0?" more":" fewer")+" visible "+(Math.abs(difference)===1?"match":"matches"));
    put("denoms",R.visible+" visible · "+R.hidden+" hidden · seed "+test.start+" excluded");
    put("a-title","A · "+a+" mm");put("b-title","B · "+b+" mm");
    const lines=[["Accepted",s=>s.covered],["Correct",s=>s.counts.correct],["Wrong",s=>s.counts.wrong],["Missed",s=>s.counts.miss],["False on hidden",s=>s.counts.false]];
    $("two").innerHTML=lines.map(([title,f])=>'<tr><th scope="row">'+title+'</th><td>'+f(L)+'</td><td>'+f(R)+'</td></tr>').join("");
    firstChange();
    const z=selected.range;
    put("interval","["+bound(z.low)+", "+bound(z.high)+") mm");
    put("bounds",(z.lowAt===null?"No accepted row. Start at zero.":"Lower bound from acceptance at "+z.lowAt+".")+" "+
      (z.highAt===null?"No finite upper bound.":"Upper bound from rejection at "+z.highAt+"."));
    put("why","Every gate in this interval gives the same full sequence for "+model(key)+". Include the lower bound only. Displayed bounds are rounded. Use Python for full precision.");
    $("prior").disabled=selected.lo===1;
    $("next").disabled=selected.hi===80;
    put("sweep-label",model(key)+" · number of frames");
    $("groups").innerHTML=bands.map(c=>'<tr'+(c===selected?' aria-current="true"':'')+'><th scope="row">'+format(c.lo,c.hi)+'</th>'+
      [c.covered,c.correct,c.false,c.first??"—"].map(v=>'<td>'+v+'</td>').join("")+'</tr>').join("");
  }
  const narrow=window.matchMedia("(max-width:680px)");
  let printing=false;
  function bars(){
    const slim=narrow.matches&&!printing;
    $("bars").setAttribute("viewBox",slim?"0 0 420 460":"0 0 800 278");
    const categories=[["correct","✓","#87e0ce"],["wrong","×","#ffb47d"],["miss","–","#e0e9f0"],["false","!","#f3aacf"],["quiet","·","#aac5da"]];
    let html="";
    for(const [index,name] of A.keys.entries()){
      const s=test.scores[name],y=slim?index*76+33:index*43+10;
      html+='<text x="4" y="'+(slim?y-9:y+22)+'" font-weight="'+(name===key?700:450)+'" font-size="20" fill="'+(name===key?"#ffc987":"white")+'">'+model(name)+'</text>';
      let x=slim?4:180;
      for(const [field,symbol,color] of categories){
        const value=s.counts[field],size=(slim?412:600)*value/s.total;
        if(!value)continue;
        html+='<rect x="'+x+'" y="'+y+'" width="'+size+'" height="31" fill="'+color+'" stroke="#0c1928"/>';
        if(size>=19){
          html+='<text fill="#0c1928" x="'+(x+size/2)+'" y="'+(y+22)+'" text-anchor="middle" font-weight="650" font-size="18">'+symbol+(size>51?" "+value:"")+'</text>';
        }
        x+=size;
      }
    }
    $("bars").innerHTML=html;
    put("cohort","B · "+b+" mm · "+$("target").selectedOptions[0].text);
    put("span","Frames "+(test.start+1)+"–80");
    const s=test.scores[key];
    put("summary","For "+model(key)+", "+s.counts.correct+" correct + "+s.counts.wrong+" wrong + "+s.counts.miss+
      " missed = "+s.visible+" visible frames. The other "+s.hidden+" frames include "+s.counts.false+" false matches and "+s.counts.quiet+" quiet frames.");
    put("caption","Gate B · counts and mean Euclidean errors");
    let cards="";
    $("matrix").innerHTML=A.keys.map(name=>{
      const v=test.scores[name];
      const cells=[fraction(v.counts.correct,v.visible),fraction(v.covered,v.visible),fraction(v.counts.false,v.hidden),n(v.forecast),n(v.accepted),n(v.shared)];
      const tags=["Correct / visible","Selected / visible","False / hidden","Forecast mm","Accepted mm","Shared mm"];
      cards+='<div'+(name===key?' class="selected"':'')+'><h3>'+model(name)+'</h3><dl>'+
        cells.map((c,i)=>'<div><dt>'+tags[i]+'</dt><dd>'+c+'</dd></div>').join("")+'</dl></div>';
      return '<tr'+(name===key?' aria-current="true"':'')+'><th scope="row">'+model(name)+'</th>'+cells.map(c=>'<td>'+c+'</td>').join("")+'</tr>';
    }).join("");
    $("compact").innerHTML=cards;
    put("samples","Shared by all six at B · "+test.common.length+" of "+s.visible+" visible frames ("+list(test.common)+"). "+
      "At A · "+base.common.length+" ("+list(base.common)+").");
    const sets=[["Visible",test.traces[key].filter(r=>r.visible).map(r=>r.k)],["Shared at B",test.common]];
    let info=sets.map(([name,values])=>'<p><strong>'+name+'</strong> · '+list(values)+'</p>').join("");
    for(const name of A.keys){
      const rows=test.traces[name];
      const accepted=rows.filter(r=>r.visible&&r.match!==null).map(r=>r.k);
      info+='<h3>'+model(name)+'</h3><p>Selected while visible · '+list(accepted)+'</p>';
      for(const [i,word] of ["Correct","Wrong","Missed","False","Quiet"].entries()){
        info+='<p>'+word+' · '+list(rows.filter(r=>r.event===A.events[i]).map(r=>r.k))+'</p>';
      }
    }
    $("membership").innerHTML=info;
    put("commands",[...new Set([a,b])].map(g=>"python3 follow.py --compare --target "+target+" --gate "+g+" --at "+mark+" --explain "+key).join("\n"));
  }
  function show(){
    const t=$("target").value,m=$("model").value;
    if(!bands||target!==t||key!==m)bands=A.bands(t,m);
    target=t;key=m;
    a=$("a").valueAsNumber;b=$("b").valueAsNumber;
    for(const [id,v] of [["a",a],["b",b]]){
      put(id+"-read",v+" mm");
      $(id).setAttribute("aria-valuetext",v+" millimeters");
    }
    base=A.compare(target,a);test=a===b?base:A.compare(target,b);
    selected=bands.find(c=>c.lo<=b&&b<=c.hi);
    const current=[target,key,a,b];
    buttons.forEach((el,i)=>el.setAttribute("aria-pressed",String(presets[i].every((v,j)=>v===current[j]))));
    graph();result();bars();
  }
  function configure(values){
    ["target","model","a","b"].forEach((id,i)=>$(id).value=values[i]);
    show();
  }
  for(const id of ["a","b"])$(id).addEventListener("input",show);
  for(const id of ["target","model"])$(id).addEventListener("change",show);
  buttons.forEach((el,i)=>el.addEventListener("click",()=>configure(presets[i])));
  $("prior").addEventListener("click",()=>configure([target,key,a,selected.lo-1]));
  $("next").addEventListener("click",()=>configure([target,key,a,selected.hi+1]));
  $("swap").addEventListener("click",()=>configure([target,key,b,a]));
  $("sweep").addEventListener("click",e=>{
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform($("sweep").getScreenCTM().inverse());
    configure([target,key,a,Math.max(1,Math.min(80,Math.floor((p.x-58)/6.45)+1))]);
  });
  if(narrow.addEventListener)narrow.addEventListener("change",bars);
  window.addEventListener("beforeprint",()=>{printing=true;bars();});
  window.addEventListener("afterprint",()=>{printing=false;bars();});
  configure(presets[0]);
  $("compare").hidden=$("results").hidden=false;
  $("fallback").hidden=true;
})(globalThis.Association);
