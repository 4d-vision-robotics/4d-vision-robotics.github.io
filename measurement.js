// Check relationships inside a fixed-format observation log, never a student's code.
// Tables contain rounded decimals. Compare in the units of the displayed result.
((root)=>{
"use strict"
const close=(a,b,tol=.000003)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol
const ratio=(a,b,m)=>b>0?close(a/b,m):m===null
const integer=n=>Number.isInteger(n)&&n>=0
const listed=(x,a,b)=>close(x,a)||close(x,b)
function inspect(key,data){
 const groups=[]
 function group(name,note){
  const item={name,note,count:0,failed:[]}
  groups.push(item)
  return (id,test)=>{
   item.count++
   if(!test)item.failed.push(id)
  }
 }
 if(key==="camera"){
  const ray=group("Ray direction","Divide camera X and Y by optical depth. Multiplying by f must recover +50 and −25 px for this recorded pixel.")
  const frame=group("Distance from the camera","A rotation preserves length. Subtract the 0.3 m base offset first, then compare lengths in the x,z plane. Check the round trip independently.")
  const fit=group("Retained targets","An unconstrained least-squares focal fit cannot increase RMS on the same targets. The test column at slope −0.4 uses the fitted value and principal point 320.")
  const leverage=group("Change in leverage","A central target has zero slope. Moving only that pixel can change the RMS but cannot change the fitted focal length. Removing a slope of −0.4 subtracts 0.16 from the squared-slope sum.")
  for(const [id,r] of data){
   if(id.startsWith("R")){
    const [,f,z,,x,y,u,v,du]=r
    ray(id,close(x,50*z/f)&&close(y,-25*z/f))
    frame(id,close(Math.hypot(x,+z),Math.hypot(u-.3,v))&&close(du,0))
   }else{
    const [,,,,f,a,b,c,column]=r
    fit(id,f>0&&c>=0&&c<=Math.min(a,b)+.000003&&close(column,320-.4*f))
   }
  }
  leverage("B1 ↔ B4",close(data.get("B1")[4],data.get("B4")[4]))
  leverage("B1 ↔ B2",close(data.get("B1")[3]-data.get("B2")[3],.16))
 }else if(key==="motion"){
  const mass=group("Visible support","Account for all 18 sites. Two are missing. Eight visible examples belong to each true class.")
  const rate=group("Metric denominators","Precision divides by positive calls. Recall divides by true positives plus misses. An empty denominator stays undefined.")
  const trace=group("Signed residual","Subtract the static prediction from observed flow. The trace uses a strict 4 px cutoff on magnitude. A missing observation has no residual or motion label.")
  const sweep=group("Ordered thresholds","Raising the cutoff on the same sites cannot add positives of either true class. Compare only within a depth setting.")
  for(const [id,r] of data){
   if(id.includes("-i")){
    const [,,,,obs,pred,res,call]=r
    trace(id,obs===null?res===null&&call==="ignored":
      close(obs-pred,res)&&call===(Math.abs(res)>4?"moving":"static"))
   }else{
    const [,,,,,,tp,fp,tn,fn,ignored,precision,recall]=r
    mass(id,[tp,fp,tn,fn,ignored].every(integer)&&tp+fn===8&&fp+tn===8&&ignored===2)
    rate(id,ratio(tp,tp+fp,precision)&&ratio(tp,tp+fn,recall))
   }
  }
  for(const key of ["Z2","Z25"]){
   let prev=data.get(key+"-0")
   for(const v of [2,4,8,12]){
    const row=data.get(key+"-"+v)
    sweep(prev[0]+" → "+row[0],row[6]<=prev[6]&&row[7]<=prev[7])
    prev=row
   }
  }
 }else if(key==="tracks"){
  const count=group("Coverage and time","There are eleven opportunities. Subtract the gap before dividing by eleven. A disagreement index must map to its original timestamp, outside the outage.")
  const allowed=group("Candidate membership","Both tracking policies return a listed observation at each reported sample. The first two missing timestamps remain in the trace.")
  const mae=group("Recompute the mean","For the gap-two trace, compute absolute errors only on reported samples. Use each evaluation identity in turn, with the same predictions.")
  const valid=[]
  for(const [id,r] of data){
   if(id.startsWith("F")){
    const [,k,t,x,y,a,b]=r
    allowed(id,close(+t,+k/5)&&(x===null?[y,a,b].every(x=>x===null):
      x<=y&&listed(a,x,y)&&listed(b,x,y)))
    if(x!==null)valid.push(r)
   }else{
    const [,gap,,,n,frac,a,b,i,t]=r
    count(id,integer(n)&&n===11-gap&&ratio(n,11,frac)&&a>=0&&b>=0&&
      (i===null?t===null:integer(i)&&i<11&&(i<4||i>=4+(+gap))&&close(t,i/5)))
   }
  }
  for(const [id,j] of [["pass-2",7],["bounce-2",8]]){
   const row=data.get(id)
   for(const [name,c] of [["hold",5],["velocity",6]]){
    const sum=valid.reduce((s,p)=>s+Math.abs(p[c]-p[j]),0)
    mae(id+" · "+name,valid.length===row[4]&&ratio(sum,valid.length,row[c+1]))
   }
  }
 }else if(key==="drift"){
  const attention=group("Allowed attention pairs","A window is a subset of causal attention, which is a subset of all pairs. The logged fraction uses causal scores as its denominator.")
  const peak=group("Two sides of a reset","For the exact 2 mm increments in this table, an immediate reset drops the largest pre-update value by one increment in the post-update maximum. With no resets the two peaks coincide.")
  const moments=group("RMS decomposition","The hypotenuse formed by the mean and the centered population RMS equals raw RMS. Compare in mm before squaring rounded values.")
  const paired=group("Shared random draws","Adding 2 mm per step to the same realizations shifts both the mean and seed-zero endpoint by 2n mm. Centered RMS should stay unchanged.")
  for(const [id,r] of data){
   if(id.startsWith("N")){
    const [,n,w,local,causal,full,fraction]=r
    attention(id,[local,causal,full].every(integer)&&local>=+n&&local<=causal&&
     causal<=full&&full===n*n&&causal*2===+n*(+n+1)&&local<=n*w&&ratio(local,causal,fraction))
   }else if(id.startsWith("P")){
    const [,period,before,after,end,first]=r
    peak(id,integer(first)&&first>=1&&first<=100&&close(before,2*first)&&
      close(before-after,+period?2:0)&&Math.abs(end)<=after)
   }else{
    const [,n,b,mean,total,centered,seed]=r
    moments(id,centered>=0&&close(total,Math.hypot(mean,centered)))
    if(+b===2){
     const other=data.get("B0-N"+n)
     paired("B0-N"+n+" ↔ B2-N"+n,close(mean-other[3],2*n)&&close(centered,other[5])&&close(seed-other[6],2*n))
    }
   }
  }
 }else if(key==="audit"){
  const count=group("Independent observation schedules","A periodic marker is read from frame zero, even during a block outage. Count the visible block separately and divide its reports by 101.")
  const bound=group("Peak and mean","For the same support, peak absolute error cannot be smaller than mean absolute error. The frame of the peak must have a block observation.")
  const chart=group("Common camera frame","Use 4 mm per pixel in this two-meter slice. Rebuild the marker discrepancy and compare the corrected block with the latest sampled marker, including the update at frame 40.")
  const same=group("Repeated controls","Dense and P1 share the same settings. Anchor and P20 also match. Check all reported metrics on each pair before comparing interventions.")
  let correction=null
  for(const [id,r] of data){
   if(id.startsWith("F")){
    const [,k,center,u,v,e,x]=r
    if(u!==null)correction=e
    chart(id,(u===null||close(center+4*(u-320)-400,e))&&
      (v===null||correction!==null&&close(center+4*(v-320)-correction,x)))
   }else{
    const [,p,g,,,,reads,reports,coverage,mean,peak,i]=r
    count(id,reads===1+Math.floor(100/p)&&reports===101-g&&ratio(reports,101,coverage))
    bound(id,mean>=0&&peak>=mean-.000003&&integer(i)&&i<=100&&(i<40||i>=40+(+g)))
   }
  }
  for(const [left,right] of [["dense","P1"],["anchor","P20"]]){
   same(left+" ↔ "+right,data.get(left).slice(6).every((x,i)=>close(x,data.get(right)[i+6])))
  }
 }else throw new Error("Unknown log type")
 return groups
}
if(typeof module==="object")module.exports=inspect
else root.measurementReview=inspect
})(globalThis)
