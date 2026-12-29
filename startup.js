// Synthetic restart study. Never interact with the CSV reader or student input files.
(() => {
  "use strict";
  function run(period,phase,gap,carry){
    // At a negative index, wrap only when an actual earlier reading is available.
    const rows=Array.from({length:101},(_,k)=>{
      const last=phase+period*Math.floor((k-phase)/period);
      const known=carry||last>=0,visible=k<40||k>=40+gap;
      return {k,visible,fix:last===k,last:known?last:null,
        error:known&&visible?2*(k-last):null};
    });
    const reports=rows.filter(x=>x.error!==null);
    const peak=Math.max(...reports.map(x=>x.error));
    const a=reports[0],b=reports[reports.length-1];
    const numerator=10*Math.abs(b.error-a.error),span=b.k-a.k;
    const fails=[];
    if(peak>=30)fails.push("peak");
    if(10*reports.length<9*101)fails.push("coverage");
    if(numerator>=5*span)fails.push("speed");
    return {rows,peak,count:reports.length,speed:numerator/span,first:a.k,end:b.k,fails};
  }
  const get=id=>document.getElementById(id);
  const period=get("st-period"),phase=get("st-phase"),gap=get("st-gap");
  const carry=get("st-prior"),focus=get("st-index");
  const fg="#dcf1fc";
  const line=(x,y,u,v,c,width=1,dashes="")=>
    '<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+width+'" stroke-dasharray="'+dashes+'"/>';
  const text=(x,y,s,anchor="middle")=>
    '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fg+'">'+s+'</text>';
  function show(current){
    const active=focus.valueAsNumber,row=current.rows[active];
    const x=k=>55+4.26*k,max=Math.max(40,Math.ceil(current.peak/20)*20);
    const y=v=>205-v*155/max;
    const marks=[text(15,25,"Error (mm)","start"),text(489,25,"Frame "+active,"end")];
    if(gap.valueAsNumber)marks.push('<rect x="'+x(39.5)+'" y="39" width="'+(gap.valueAsNumber*4.26)+'" height="176" fill="#526174"/>');
    for(const tick of [0,30,max]){
      marks.push(line(48,y(tick),489,y(tick),tick===30?"#ffbc77":"#64849d",1.7,tick===30?"6 4":""),
        text(40,y(tick)+6,tick,"end"));
    }
    for(const t of [0,20,40,60,80,100])marks.push(text(x(t),254,t));
    marks.push(text(270,285,"Frame number"));
    for(const v of current.rows){
      const at=x(v.k);
      if(v.fix)marks.push('<path d="M'+at+' 217 l-2 10 h4 Z" fill="#ffda87"/>');
      if(v.error!==null)marks.push(line(at,206,at,v.error===0?204:y(v.error),"#72d8d2",2.7));
      else if(v.visible)marks.push(line(at-1.8,198,at+1.8,205,"#f1b5d4",1.4),
        line(at+1.8,198,at-1.8,205,"#f1b5d4",1.4));
    }
    marks.push(line(x(active),39,x(active),212,"#fff",1.8,"4 3"));
    if(row.error!==null)marks.push('<circle cx="'+x(active)+'" cy="'+y(row.error)+'" r="5" fill="#fff" stroke="#142739" stroke-width="2"/>');
    get("startup-marks").innerHTML=marks.join("");
    const state=row.last===null?"No reading yet.":(row.fix?"Fresh reading":"Last reading")+" at frame "+row.last+
      ". Age "+(active-row.last)+" frames.";
    const output=!row.visible?"Block hidden. No report.":row.error===null?"Visible block. No report until a marker arrives.":
      "Visible block. Error "+row.error+" mm.";
    get("startup-frame").textContent="Frame "+active+". "+state+" "+output;
  }
  function refresh(){
    const L=period.valueAsNumber;
    phase.max=L-1;
    phase.disabled=L===1;
    const r=phase.valueAsNumber,g=gap.valueAsNumber;
    for(const control of [period,phase,gap,focus]){
      control.previousElementSibling.textContent=control.value;
      const at=control===phase||control===focus;
      control.setAttribute("aria-valuetext",at?"Frame "+control.value:control.value+(control.value==="1"?" frame":" frames"));
    }
    const trials=Array.from({length:L},(_,offset)=>run(L,offset,g,carry.checked));
    const current=trials[r];
    show(current);
    const verdict=t=>t.fails.length?"Fail · "+t.fails.join(", "):"Pass";
    get("startup-score").textContent=verdict(current)+". Peak "+current.peak+" mm. Coverage "+current.count+
      "/101. Absolute speed error "+current.speed.toFixed(3)+" mm/s over frames "+current.first+"–"+current.end+".";
    const ok=trials.filter(t=>!t.fails.length).length;
    get("startup-phases").textContent=ok+" of "+L+" possible start phases pass all three tests. "+
      (carry.checked?"A prior marker is available at frame "+(r-L)+".":"The first usable reading is at frame "+r+".")+
      " Targets are peak below 30 mm, coverage at least 90% and speed error below 5 mm/s.";
    get("startup-rows").innerHTML=trials.map((t,i)=>'<tr'+(i===r?' aria-current="true"':'')+'><th scope="row">'+i+
      '</th><td>'+t.peak+'</td><td>'+t.count+'</td><td>'+t.speed.toFixed(3)+'</td><td>'+verdict(t)+'</td></tr>').join("");
  }
  for(const node of [period,phase,gap,focus,carry])node.addEventListener("input",refresh);
  get("startup-reset").addEventListener("click",()=>{
    period.value=15;phase.max=14;phase.value=1;gap.value=10;
    focus.value=50;carry.checked=false;
    refresh();
  });
  refresh();
  get("startup-run").hidden=false;
})();
