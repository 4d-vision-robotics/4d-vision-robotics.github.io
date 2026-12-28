// Small analytical views alongside the Python experiments. No external runtime.
(() => {
"use strict"
const root=document.querySelector(".compare")
if (!root) return
const index=Number(root.dataset.lesson)
const primary="#115677", warm="#a43c12", muted="#536672", grid="#bbcdd3", light="#e3ebee"
const seq=n=>Array.from({length:n},(_,i)=>i)
const fmt=(x,p=3)=>Number(x.toFixed(p)).toString()
function svg(tag,attrs,content=""){
  return "<"+tag+" "+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(" ")+">"+content+"</"+tag+">"
}
const text=(x,y,s,fill=muted,anchor="middle")=>svg("text",{x,y,fill,"text-anchor":anchor},s)
const dot=(cx,cy,fill,r=4)=>svg("circle",{cx,cy,r,fill})
const rect=(x,y,w,h,fill)=>svg("rect",{x,y,width:w,height:h,fill,rx:1})
const line=(x1,y1,x2,y2,stroke=grid,width=1,dash="")=>svg("line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-dasharray":dash})
const charts=[
 null,
 {
  title:"Which board marks constrain the lens?",
  fields:[["Assumed focal length","px",250,750,5,500],["Leftmost measurement error added","px",-20,20,1,0]],
  task:"Compare a focal error with one bad board measurement. Inspect the signed residuals before trying the fitted value.",
  legend:"Camera lab · Each stem is predicted minus measured pixel position. The horizontal axis shows the known X/Z of each mark.",
  run([f,extra]){
    const slopes=[-.4,-.2,0,.1,.3], actual=[119+extra,221,321,370,469]
    const errors=slopes.map((s,i)=>320+f*s-actual[i])
    const mse=errors.reduce((a,b)=>a+b*b,0)/5
    const span=Math.max(2,...errors.map(Math.abs))
    let g=text(22,18,"px",muted,"start")+line(42,110,398,110)
    for(const i of [-1,1])g+=text(43,115-70*i,fmt(span*i,1),muted,"end")+line(48,110-70*i,398,110,grid,1,"4 4")
    slopes.forEach((s,i)=>{
      const x=232+s*420,y=110-70*errors[i]/span
      g+=line(x,110,x,y,primary,3)+dot(x,y,i===0?warm:primary,5)+text(x,205,s)
    })
    return {g,summary:"Residuals in pixels, left to right · "+errors.map(e=>fmt(e,1)).join(", ")+". RMS = "+fmt(Math.sqrt(mse))+" px.",
      rows:slopes.map((s,i)=>[s,actual[i],fmt(320+f*s,2),fmt(errors[i],2)]),heads:["X/Z","Measured u","Predicted u","Error (px)"]}
  }
 },
 {
  title:"Threshold versus missed motion",
  fields:[["Depth estimate","m",1,4,.1,2],["Threshold","px",0,20,1,4],["Pixel perturbation","px",0,6,1,0]],
  task:"Look for a threshold that accepts every static point while detecting every moving one. Repeat with a biased depth and pixel perturbations.",
  legend:"Motion lab · Each column is a source location. Filled circles are flagged, open circles are accepted, and a dash marks an occluded observation. The two rows have known truth labels.",
  run([depth,h,bias]){
    let g="",counts=[0,0,0,0,0],rows=[]
    for(let j=0;j<2;j++){
      const y=65+j*90
      g+=text(10,y-26,j?"Moving block":"Fixed table",primary,"start")
      for(let k=-4;k<=4;k++){
        const x=30+45*(k+4), r=(j?-10:-25)+bias*((k%3+3)%3-1)+50/depth
        if(k===-3){
          g+=line(x-7,y,x+7,y,muted,2)
          counts[4]++
          rows.push([j?"Block":"Table",k,"—","Ignored"])
          continue
        }
        const flag=Math.abs(r)>h+1e-9
        const match=flag===Boolean(j),color=match?primary:warm
        counts[flag?(j?0:1):(j?3:2)]++
        g+=svg("circle",{cx:x,cy:y,r:9,stroke:color,"stroke-width":2,fill:flag?color:"white"})+text(x,y+28,fmt(r,1),color)
        rows.push([j?"Block":"Table",k,fmt(r,2),flag?"Flag":"Accept"])
      }
    }
    const [tp,fp,tn,fn,ignored]=counts
    return {g,summary:"TP "+tp+" · FP "+fp+" · TN "+tn+" · FN "+fn+" · ignored "+ignored+". Numbers under each mark show signed residuals in px. Rust marks classification errors.",
      rows,heads:["Surface","Site","Residual (px)","Decision"]}
  }
 },
 {
  title:"Can two different worlds look identical?",
  fields:[["Hidden frames from index 4","",0,7,1,2],["Ground truth reverses","",0,1,1,0],["Pose drift","m/s",-.1,.1,.01,0]],
  task:"Flip only the identity story. Inspect the blue truth curve and ask whether the orange tracker ever sees that information.",
  legend:"Tracking lab · Solid blue is the labeled trajectory. Orange circles show constant-velocity matching. Gray crosses show nearest-position matching. Unreported frames have no symbols.",
  run([gap,bounce,drift]){
    let g="",rows=[],hist=[[],[]],errs=[0,0]
    const X=i=>45+34*i,Y=x=>108-70*x
    for(let k=-1;k<=1;k++)g+=line(40,Y(k),395,Y(k))+text(27,Y(k)+5,k)
    g+=text(10,17,"m",muted,"start")
    let last
    for(let i=0;i<=10;i++){
      const t=i*.2, v=t-1, truth=bounce?-Math.abs(v):v, x=X(i)
      const candidates=[-Math.abs(v)+drift*t, Math.abs(v)+drift*t]
      if(i)g+=line(X(i-1),Y(last),x,Y(truth),primary,3)
      last=truth
      if(i%2===0)g+=text(x,215,fmt(t,1))
      const row=[fmt(t,1),fmt(truth)]
      for(let j=0;j<2;j++){
        if(i>=4&&i<4+gap){row.push("—");continue}
        const H=hist[j],n=H.length
        let q=n?H[n-1][1]:-1
        if(j&&n>=2)q+=(q-H[n-2][1])*(t-H[n-1][0])/(H[n-1][0]-H[n-2][0])
        const chosen=Math.round(Math.abs(q-candidates[0])*1e12)<=Math.round(Math.abs(q-candidates[1])*1e12)?candidates[0]:candidates[1]
        H.push([t,chosen]);errs[j]+=Math.abs(chosen-truth)
        const y=Y(chosen)
        g+=j?svg("circle",{cx:x,cy:y,r:7,stroke:warm,fill:"none","stroke-width":2.5}):line(x-4,y-4,x+4,y+4,muted,2)+line(x-4,y+4,x+4,y-4,muted,2)
        row.push(fmt(chosen))
      }
      rows.push(row)
    }
    const n=hist[0].length
    return {g,summary:(bounce?"Reversal. ":"Crossing. ")+"Nearest MAE "+fmt(errs[0]/n)+" m · Velocity MAE "+fmt(errs[1]/n)+" m · Coverage "+n+"/11.",
      rows,heads:["Time (s)","True x (m)","Nearest (m)","Velocity model (m)"]}
  }
 },
 {
  title:"Count the visible keys",
  fields:[["Tokens","",2,20,1,8],["Window width","",1,20,1,3]],
  task:"Trace each row from left to right. A query can attend to itself and at most w − 1 earlier tokens. Compare the first and last row.",
  legend:"Drift lab · Blue cells are allowed. Pale cells are older than the window. Empty cells are future keys. The outlined diagonal marks each query’s own key.",
  run([n,w]){
    const size=184/n
    let g=text(113,16,"Key →")+text(231,51,"Query ↓",muted,"start"),total=0,rows=[]
    for(let i=0;i<n;i++){
      for(let j=0;j<=i;j++){
        const allowed=(i-j)<w
        g+=rect(21+j*size,25+i*size,size-1,size-1,allowed?primary:light)
        if(i===j)g+=svg("rect",{x:21+j*size,y:25+i*size,width:size-1,height:size-1,fill:"none",stroke:"#e77b36","stroke-width":1.7})
        total+=Number(allowed)
      }
      rows.push([i+1,i+1,Math.min(i+1,w),Math.max(0,i+1-w)])
    }
    g+=text(231,92,"Full causal",muted,"start")+text(231,114,n*(n+1)/2+" scores",primary,"start")
    g+=text(231,155,"Window",muted,"start")+text(231,177,total+" scores",primary,"start")
    return {g,summary:total+" allowed scores out of "+n*(n+1)/2+" causal pairs. Full bidirectional attention allows "+n*n+".",
      rows,heads:["Query","Causal keys","Window keys","Dropped"]}
  }
 },
 {
  title:"Pick a reference update interval",
  fields:[["Survey bias","cm",-5,5,1,0],["Marker velocity","cm/s",-2,2,.25,0],["Inspect interval","frames",1,50,1,15]],
  task:"A passing interval must satisfy every criterion. Sweep horizontal survey bias and marker motion separately. Inspect a failing interval and identify the limiting metric.",
  legend:"Audit lab · Each bar gives the peak visible position error for one interval. Blue passes all criteria, rust fails at least one. The dashed line is 30 mm. The missing block frames are 40–49.",
  run([bias,slip,selected]){
    const rows=[],passing=[]
    for(let n=1;n<=50;n++){
      let peak=0, end=0
      for(let k=0;k<=100;k++){
        if(k>=40&&k<50)continue
        const update=k-k%n
        end=2*(k-update)+10*bias-slip*update
        peak=Math.max(peak,Math.abs(end))
      }
      const v=(end-10*bias)/10
      const pass=peak<30&&Math.abs(v)<5
      if(pass)passing.push(n)
      rows.push([n,peak,fmt(v),pass?"Pass":"Fail"])
    }
    const ymax=Math.max(40,...rows.map(a=>a[1])), Y=v=>185-150*v/ymax
    let g=text(11,18,"mm",muted,"start")+text(25,40,ymax,muted,"start")
    for(const [n,peak,v,ok] of rows){
      const x=58+(n-1)*6.95
      g+=rect(x,Y(peak),5.7,Math.max(1,185-Y(peak)),ok==="Pass"?primary:warm)
      if(n===selected)g+=line(x+2.8,21,x+2.8,190,"#182a3e",2,"3 2")
      if(n===1||n%10===0)g+=text(x,209,n)
    }
    g+=line(55,Y(30),407,Y(30),muted,1.6,"5 3")+text(40,Y(30)+4,30)
    const r=rows[selected-1]
    return {g,summary:(passing.length?"Largest passing interval · "+passing[passing.length-1]+" frames.":"No interval passes.")+" At "+selected+" frames · "+r[1]+" mm peak, "+r[2]+" mm/s signed velocity error. "+r[3]+".",
      rows,heads:["Interval","Peak (mm)","Velocity error (mm/s)","Result"]}
  }
 }
]
const spec=charts[index]
const fields=spec.fields.map(([name,unit,min,max,step,val],j)=>
  '<label for="v'+j+'">'+name+'<span class="reading" aria-hidden="true"></span><input type="range" id="v'+j+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"></label>').join("")
root.innerHTML='<div class="bench-head"><strong>'+spec.title+'</strong><button type="button">Reset</button></div>'+
  '<p>'+spec.task+'</p><svg viewBox="0 0 420 225" role="img" aria-label="'+spec.legend+'"></svg>'+
  '<div class="params">'+fields+'</div><p class="report" aria-live="polite"></p>'+
  '<figcaption>'+spec.legend+'</figcaption><details><summary>Inspect data table</summary><table></table></details>'
const sliders=Array.from(root.querySelectorAll("input"))
function render(){
  const vals=sliders.map(el=>Number(el.value))
  sliders.forEach((el,i)=>{
    const val=index===3&&i===1?(vals[i]?"Yes":"No"):vals[i]+" "+spec.fields[i][1]
    el.previousElementSibling.textContent=val
    el.setAttribute("aria-valuetext",val)
  })
  const {g,summary,rows,heads}=spec.run(vals)
  root.querySelector("svg").innerHTML=g
  root.querySelector(".report").textContent=summary
  root.querySelector("table").innerHTML="<thead><tr>"+heads.map(h=>'<th scope="col">'+h+"</th>").join("")+"</tr></thead><tbody>"+rows.map(r=>"<tr>"+r.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("")+"</tbody>"
}
root.addEventListener("input",render)
root.querySelector("button").addEventListener("click",()=>{
  sliders.forEach(el=>el.value=el.defaultValue)
  render()
})
render()
})()
