/* One trajectory with a selectable packet removed. The estimator in
   registration.js sees only the packet stream. These routines compute
   diagnostics afterwards, using the evaluator's geometry. */
(function(root){
  "use strict";
  const R=typeof module!=="undefined" && module.exports ? require("./registration.js"):root.HingeRegistration;
  const hz=20;
  const initial={group:"case",noise:0,lag:4,clock:"fixed",rule:"fit",at:64,omit:null};
  const presets=[initial,
    {...initial,rule:"post"},
    {...initial,rule:"post",clock:"burst",at:52},
    {...initial,rule:"post",clock:"burst",at:232},
    {...initial,group:"wide",noise:1,clock:"burst",at:224}];
  const keys=["group","rule","noise","lag","clock","at"];
  function settings(params){
    const config=R.settings(params);
    if(!Number.isInteger(config.noise*2))throw new RangeError("Use half millimeters");
    if(config.group==="raw")config.rule="fit";
    const {at=64,omit=null}=params;
    R.tick(at);
    if(omit!==null){
      R.tick(omit);
      if(config.group==="raw"||omit%R.step!==0)throw new RangeError("Choose a scheduled packet");
    }
    return {...config,at,omit};
  }
  function parse(search){
    const data=new URLSearchParams(search);
    const valid=new Set([...keys,"omit"]);
    const raw={};
    for(const [key,v] of data){
      if(!valid.has(key)||key in raw)return {...initial};
      if(["lag","at","omit"].includes(key)){
        if(!/^(0|[1-9][0-9]{0,2})$/.test(v))return {...initial};
        raw[key]=Number(v);
      }else if(key==="noise"){
        if(!/^[0-5](?:\.[05])?$/.test(v))return {...initial};
        raw[key]=Number(v);
      }else raw[key]=v;
    }
    try{return settings({...initial,...raw});}
    catch{return {...initial};}
  }
  function command(params,save=false){
    const p=settings(params);
    const args=keys.flatMap(key=>["--"+key,p[key]]);
    if(p.omit!==null)args.push("--omit",p.omit);
    if(save)args.push("--save",filename(p));
    return "python3 replay.py "+args.join(" ");
  }
  function filename(params){
    const {group,rule,noise,clock,lag,omit}=settings(params);
    return ["route",group,rule,"e"+noise,clock,"lag"+lag,omit===null?"all":"omit"+omit].join("-")+".csv";
  }
  function url(params){
    const p=settings(params);
    const q=new URLSearchParams(keys.map(k=>[k,p[k]]));
    if(p.omit!==null)q.append("omit",p.omit);
    return "replay.html?"+q;
  }
  function run(params){
    const {at,omit,...config}=settings(params);
    const out=R.route(config,R.end,omit);
    let last=-1;
    const ledger=out.events.map(e=>{
      const {stamp,arrival,k,pairs}=e.packet;
      const {before,after,target,latest}=out.rows[arrival];
      const row={stamp,arrival,k,count:pairs.length,state:e.state,
        prior:e.latest,latest,delay:arrival-stamp,age:latest<0?null:arrival-latest,
        outOfOrder:stamp<last,rms:e.rms,control:e.control,before,after,target};
      last=Math.max(last,stamp);
      return row;
    });
    const scheduled=config.group==="raw"?0:1+R.end/R.step;
    const pending=scheduled-ledger.length-Number(omit!==null);
    const stats=R.summary(out);
    return {...out,ledger,stats,scheduled,pending};
  }
  function location(run,n){
    R.tick(n);
    const row=run.rows[n];
    const previous=n?run.rows[n-1].latest:-1;
    const age=row.latest<0?null:n-row.latest;
    const {camera,rawCamera}=R.diagnostic(n);
    const raw=R.distance(camera,rawCamera);
    const {ledger}=run;
    let i=0;
    while(i<ledger.length&&ledger[i].arrival<n)i++;
    const arrival=ledger[i]?.arrival===n?ledger[i]:null;
    const prev=ledger[i-1]??null,next=ledger[i+Number(!!arrival)]??null;
    // At issue n this extra evaluation asks what installing the packet
    // would have done now. It never enters the decision.
    const trial=row.event?.proposal;
    const proposal=trial?R.distance(camera,R.apply(trial,rawCamera)):null;
    let direct=null,link=null;
    if(arrival){
      const {camera:c,rawCamera:q}=R.diagnostic(arrival.stamp);
      if(trial)direct=R.distance(c,R.apply(trial,q));
      link="align.html?group="+run.config.group+"&tick="+arrival.stamp+"&noise="+run.config.noise;
    }
    return {row,arrival,previous,age,raw,prev,next,proposal,direct,link};
  }
  function compare(original,alternative) {
    const stamp=alternative.omit;
    if(original.omit!==null||stamp===null||Object.keys(original.config).some(k=>original.config[k]!==alternative.config[k]))
      throw new RangeError("Change only the omitted capture");
    const removed=original.ledger.find(e=>e.stamp===stamp)??null;
    const switches=[];
    let baselineSquared=0,omittedSquared=0;
    let first=null,last=null,changed=0,better=0,worse=0,delta=0,largest=0,peak=null;
    for(let i=0;i<original.rows.length;i++){
      const a=original.rows[i],b=alternative.rows[i];
      if(a.event&&b.event&&a.event.state!==b.event.state){
        switches.push({n:i,stamp:a.event.packet.stamp,from:a.event.state,to:b.event.state});
      }
      if(a.latest!==b.latest){
        if(first===null)first=i;
        last=i;changed++;
        baselineSquared+=a.after*a.after;omittedSquared+=b.after*b.after;
      }
      const d=b.after-a.after;
      if(d>1e-8)worse++;
      if(d< -1e-8)better++;
      if(Math.abs(d)>largest){largest=Math.abs(d);delta=d;peak=i;}
    }
    // Equal latest stamps imply equal installed maps in this model.
    // Once reunited, both runs process the same remaining packets.
    const rejoin=last===null||last===R.end?null:last+1;
    const conditional=changed?{baseline:Math.sqrt(baselineSquared/changed),omitted:Math.sqrt(omittedSquared/changed)}:null;
    return {removed,switches,first,last,rejoin,changed,better,worse,delta,peak,conditional};
  }
  const columns="group rule noise_mm lag_ticks clock issue clip capture n_marks fit_mm post_mm status latest age_ticks yaw_rad tx_mm ty_mm before_mm camera_mm stud_mm omit_capture".split(" ");
  function csv(data){
    const {group,rule,noise,lag,clock}=data.config;
    const lines=[columns.join(",")];
    for(const r of data.rows){
      const e=r.event;
      const age=r.latest<0?null:r.n-r.latest;
      const cells=[group,rule,noise,lag,clock,r.n,r.k,e?.packet.stamp,e?.packet.pairs.length,
        e?.rms,e?.control,e?.state,r.latest,age,r.correction.angle,...r.correction.shift,
        r.before,r.after,r.target,data.omit];
      lines.push(cells.join(","));
    }
    return lines.join("\r\n")+"\r\n";
  }
  const api={hz,initial,presets,settings,parse,command,filename,url,run,location,compare,columns,csv};
  if(typeof module!=="undefined" && module.exports)module.exports=api;
  else root.ReplayLab=api;
})(globalThis);
