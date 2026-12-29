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
  fields:[["Assumed focal length","px",250,750,5,500],["Column error added","px",-20,20,1,0],
    ["Perturb slope","",0,4,1,0],["Hold out slope","",0,5,1,0]],
  marks:[-.4,-.2,0,.1,.3],
  display(i,value){
    if(i===2)return String(this.marks[value])
    if(i===3)return value===0?"None":String(this.marks[value-1])
    return value+" px"
  },
  task:"Pick one mark and add a column error. Hold that mark out of the fit, then try a different one. Which change affects the estimate?",
  legend:"Signed pixel errors against known X/Z, predicted minus measured. Solid stems show the assumed lens. Hollow squares show the fitted lens. A dashed box marks a held-out observation. Each RMS uses only the retained marks.",
  run([f,extra,bad,except]){
    const slopes=this.marks, actual=[119,221,321,370,469]
    actual[bad]+=extra
    const omit=except-1, keep=seq(5).filter(i=>i!==omit)
    const ss=keep.reduce((acc,i)=>acc+slopes[i]**2,0)
    const fit=keep.reduce((acc,i)=>acc+slopes[i]*(actual[i]-320),0)/ss
    const residuals=lens=>slopes.map((s,i)=>320+lens*s-actual[i])
    const e=residuals(f),b=residuals(fit)
    const rms=v=>Math.sqrt(keep.reduce((a,i)=>a+v[i]**2,0)/keep.length)
    const span=Math.max(2,...e.map(Math.abs),...b.map(Math.abs))
    const Y=v=>107-67*v/span
    let g=text(32,18,"px",muted,"start")+line(56,107,407,107)
    for(const i of [-1,1])g+=text(50,Y(i*span)+5,fmt(i*span,1),muted,"end")+line(56,Y(i*span),407,Y(i*span),grid,1,"4 4")
    slopes.forEach((s,i)=>{
      const x=252+s*420
      if(i===omit)g+=svg("rect",{x:x-17,y:27,width:34,height:161,fill:"none",stroke:muted,"stroke-dasharray":"4 3","stroke-width":1.6})
      g+=line(x-5,107,x-5,Y(e[i]),primary,3)+dot(x-5,Y(e[i]),primary,4.5)
      g+=svg("rect",{x:x+2,y:Y(b[i])-4,width:8,height:8,fill:"#fff",stroke:warm,"stroke-width":2})
      g+=text(x,208,s)
    })
    const note=omit>=0?" Held-out error "+fmt(b[omit],4)+" px.":""
    return {g,summary:"Assumed RMS = "+fmt(rms(e))+" px. Fitted f = "+fmt(fit,4)+" px with RMS = "+fmt(rms(b))+
      " px. Retained Σs² = "+fmt(ss,3)+"."+note,
      rows:slopes.map((s,i)=>[s,actual[i],fmt(e[i],2),fmt(b[i],4),i===omit?"Test":"Fit"]),
      heads:["X/Z","Pixel u","Given Δu","Fit Δu","Role"]}
  }
 },
 {
  title:"Threshold versus missed motion",
  fields:[["Depth estimate","m",1,4,.1,2],["Threshold","px",0,32,1,4],["Pixel perturbation","px",0,6,1,0]],
  task:"Keep the camera travel at 10 cm and block travel at 6 cm. Try to place the threshold between the largest static error and the smallest moving error.",
  legend:"Filled circles flag motion. Open circles accept the static prediction. A dash marks a hidden site. Numbers show signed residuals in pixels. Rust marks mistakes. Each square along the bottom tests one integer cutoff. Dark squares separate the visible classes. The triangle marks your cutoff.",
  run([depth,h,bias]){
    let g="",counts=[0,0,0,0,0],rows=[],sizes=[[],[]]
    for(let j=0;j<2;j++){
      const y=44+j*83
      g+=text(10,y-24,j?"Moving block":"Fixed table",primary,"start")
      for(let k=-4;k<=4;k++){
        const x=30+45*(k+4), r=(j?-10:-25)+bias*((k%3+3)%3-1)+50/depth
        if(k===-3){
          g+=line(x-7,y,x+7,y,muted,2)
          counts[4]++
          rows.push([j?"Block":"Table",k,"—","Ignored"])
          continue
        }
        sizes[j].push(Math.abs(r))
        const flag=Math.abs(r)>h+1e-9
        const match=flag===Boolean(j),color=match?primary:warm
        counts[flag?(j?0:1):(j?3:2)]++
        g+=svg("circle",{cx:x,cy:y,r:9,stroke:color,"stroke-width":2,fill:flag?color:"white"})
        g+=svg("text",{x,y:y+26,fill:color,"text-anchor":"middle","font-size":13},fmt(r,1))
        rows.push([j?"Block":"Table",k,fmt(r,3),flag?"Flag":"Accept"])
      }
    }
    const [tp,fp,tn,fn,ignored]=counts, A=Math.max(...sizes[0]), B=Math.min(...sizes[1])
    const good=t=>A<=t+1e-9&&B>t+1e-9
    const cutoffs=seq(33).filter(good)
    const X=t=>34+t*11
    for(let t=0;t<=32;t++){
      g+=svg("rect",{x:X(t)-4,y:182,width:8,height:12,fill:good(t)?primary:"#fff",stroke:good(t)?primary:muted})
      if(t%8===0)g+=text(X(t),213,t)
    }
    g+=svg("polygon",{points:(X(h)-6)+",166 "+(X(h)+6)+",166 "+X(h)+",177",fill:warm})+text(18,193,"h",muted,"middle")
    const note=A>=B-1e-9?"No threshold separates the two classes.":!cutoffs.length?"No integer cutoff on this slider works.":
      "Separating integer cutoffs on this slider: "+(cutoffs.length===1?"only "+cutoffs[0]:cutoffs[0]+" to "+cutoffs[cutoffs.length-1])+" px."
    const rate=(a,n)=>n?fmt(a/n):"not defined"
    return {g,summary:"TP "+tp+" · FP "+fp+" · TN "+tn+" · FN "+fn+" · ignored "+ignored+". Precision "+rate(tp,tp+fp)+" · recall "+rate(tp,tp+fn)+". Evaluated 16/18. Largest table magnitude A = "+fmt(A)+" px. Smallest block magnitude B = "+fmt(B)+" px. "+note,
      rows,heads:["Surface","Site","Residual (px)","Decision"]}
  }
 },
 {
  title:"Can two different worlds look identical?",
  fields:[["Hidden frames from index 4","",0,7,1,2],["Ground truth reverses","",0,1,1,0],["Pose drift","m/s",-.1,.1,.01,0],["Inspect frame","",0,10,1,6]],
  task:"Switch the identity story without changing the measurements. Inspect the first visible frame after the gap. Which prediction is closer to the left candidate?",
  legend:"Blue shows the selected truth. The dashed curve is the other possible truth. Crosses are nearest matches and orange rings are velocity matches. The shaded column shows the inspected time. Squares mark its available candidates.",
  run([gap,bounce,drift,focus]){
    let g="",rows=[],hist=[[],[]],errs=[[0,0],[0,0]],separation=0,detail=""
    const X=i=>52+33*i,Y=x=>107-66*x
    g+=rect(X(focus)-13,17,26,178,"#d4e7eb")
    for(let k=-1;k<=1;k++)g+=line(40,Y(k),395,Y(k))+text(24,Y(k)+5,k)
    g+=text(10,17,"m",muted,"start")+text(409,216,"s")
    const labelAt=(i,reversal)=>reversal?-Math.abs(i*.2-1):i*.2-1
    for(const story of [1-bounce,bounce]){
      for(let i=1;i<=10;i++)g+=line(X(i-1),Y(labelAt(i-1,story)),X(i),Y(labelAt(i,story)),story===bounce?primary:muted,story===bounce?3:2,story===bounce?"":"5 4")
    }
    for(let i=0;i<=10;i++){
      const t=i*.2, v=t-1, truth=labelAt(i,bounce), x=X(i)
      const candidates=[-Math.abs(v)+drift*t, Math.abs(v)+drift*t]
      const missing=i>=4&&i<4+gap
      if(i%2===0)g+=text(x,216,fmt(t,1))
      const row=[fmt(t,1),fmt(truth)]
      if(i===focus){
        detail="Frame "+i+" at "+fmt(t,1)+" s. "
        if(missing)detail+="No detections. Both histories stay unchanged."
        else{
          detail+="Candidates "+candidates.map(c=>fmt(c)).join(" and ")+" m."
          for(const c of candidates)g+=svg("rect",{x:x-9,y:Y(c)-9,width:18,height:18,fill:"none",stroke:primary,"stroke-width":1.3})
        }
      }
      if(!missing)separation+=Math.abs(v+Math.abs(v))
      for(let j=0;j<2;j++){
        if(missing){row.push("—");continue}
        const H=hist[j],n=H.length
        let q=n?H[n-1][1]:-1
        if(j&&n>=2)q+=(q-H[n-2][1])*(t-H[n-1][0])/(H[n-1][0]-H[n-2][0])
        const ds=candidates.map(c=>Math.round(Math.abs(q-c)*1e12))
        const chosen=candidates[ds[0]<=ds[1]?0:1]
        if(i===focus){
          if(n)detail+=(j?" Velocity":" Nearest")+" predicts "+fmt(q)+" m and selects "+fmt(chosen)+" m."+(ds[0]===ds[1]&&candidates[0]!==candidates[1]?" Tie goes left.":"")
          else if(j===0)detail+=" Initialize with the left detection."
        }
        H.push([t,chosen])
        for(let s=0;s<2;s++)errs[j][s]+=Math.abs(chosen-labelAt(i,s))
        const y=Y(chosen)
        if(j)g+=svg("circle",{cx:x,cy:y,r:7,stroke:warm,fill:"none","stroke-width":2.5})
        else g+=dot(x,y,"#fff",5.5)+line(x-4,y-4,x+4,y+4,muted,2)+line(x-4,y+4,x+4,y-4,muted,2)
        row.push(fmt(chosen))
      }
      rows.push(row)
    }
    const n=hist[0].length,score=(j,story)=>fmt(errs[j][story]/n)
    return {g,summary:(bounce?"Reversal. ":"Crossing. ")+"Nearest MAE "+score(0,bounce)+" m · Velocity MAE "+score(1,bounce)+" m · Coverage "+n+"/11.\nWith the other labels the errors are "+score(0,1-bounce)+" and "+score(1,1-bounce)+" m respectively. Each tracker’s larger MAE must be at least "+fmt(separation/(2*n))+" m (rounded).\n"+detail,
      rows,heads:["Time (s)","True x (m)","Nearest (m)","Velocity model (m)"]}
  }
 },
 {
  title:"Which inputs can reach a query?",
  fields:[["Tokens","",2,20,1,8],["Window width","",1,20,1,3],["Layers","",1,19,1,2]],
  task:"Set eight tokens and width three. Increase the layer count until input 1 has a path to output 8. Does the number of scores in a single layer change?",
  legend:"Rows are queries. Columns are inputs. Both start at 1. Blue squares show direct keys. Dots mark inputs reachable only through intermediate layers. Pale cells without dots are out of reach. Blank cells are future tokens.",
  run([n,w,layers]){
    const size=176/n
    let g=text(122,15,"Input →")+text(229,31,"Query ↓",muted,"start"),total=0,reachable=0,rows=[]
    const ticks=n<=8?seq(n):[0,Math.round((n-1)/3),Math.round(2*(n-1)/3),n-1]
    for(const k of ticks){
      g+=text(30,26+(k+.5)*size+4,k+1,muted,"end")
      g+=text(36+(k+.5)*size,220,k+1)
    }
    for(let i=0;i<n;i++){
      let direct=0,paths=0
      for(let j=0;j<=i;j++){
        const x=36+j*size,y=26+i*size
        const allowed=i-j<w,via=i-j<=layers*(w-1)
        g+=rect(x,y,size-1,size-1,allowed?primary:"#c9d9df")
        if(via&&!allowed)g+=dot(x+(size-1)/2,y+(size-1)/2,warm,Math.min(5,size*.29))
        direct+=Number(allowed)
        paths+=Number(via)
      }
      total+=direct;reachable+=paths
      rows.push([i+1,direct,paths-direct,paths])
    }
    const last=rows[n-1][3],first=n-last+1
    g+=text(229,64,"One layer",muted,"start")+text(229,85,total+" scores",primary,"start")
    g+=text(229,119,"All layers",muted,"start")+text(229,140,total*layers+" scores",primary,"start")
    g+=text(229,174,"Last query",muted,"start")+text(229,195,last+" inputs",primary,"start")
    const minimum=w===1?"No finite stack reaches input 1.":"It takes at least "+Math.ceil((n-1)/(w-1))+" layers to reach input 1."
    return {g,summary:total+" allowed scores out of "+n*(n+1)/2+" causal pairs per layer. Full bidirectional attention allows "+n*n+". The stack uses "+total*layers+" allowed scores per head across layers.\n"+
      reachable+" distinct input–output pairs are connected. Output "+n+" can use inputs "+first+" through "+n+". "+minimum,
      rows,heads:["Query","Direct","Via layers only","Total inputs"]}
  }
 },
 {
  title:"Pick a reference update interval",
  fields:[["Survey bias","cm",-5,5,1,0],["Marker velocity","cm/s",-2,2,.25,0],["Inspect interval","frames",1,50,1,15],["Hidden frames from 40","",0,61,1,10]],
  task:"Change one condition at a time. Test 10 and 11 missing frames. Return to 10 hidden frames and combine +2 cm survey bias with +0.5 cm/s marker motion. Does every shorter period pass?",
  legend:"Bars show peak absolute position error on reported frames. Blue with a dot passes all three tests. Rust fails at least one. The dashed horizontal line marks 30 mm. The vertical line selects an interval. A thin baseline represents zero.",
  run([bias,slip,selected,gap]){
    const rows=[],passing=[]
    const visible=seq(101).filter(k=>k<40||k>=40+gap),last=visible[visible.length-1]
    const coverage=visible.length/101
    let report=""
    for(let n=1;n<=50;n++){
      let peak=-1,at=0,end=0
      for(const k of visible){
        const update=k-k%n
        // 2 mm/frame pose drift, 10 frames/s and 10 mm/cm.
        end=2*(k-update)+10*bias-slip*update
        if(Math.abs(end)>peak){peak=Math.abs(end);at=k}
      }
      const v=(end-10*bias)*10/last
      const reasons=[]
      if(peak>=30)reasons.push("peak")
      if(Math.abs(v)>=5)reasons.push("velocity")
      if(coverage<.9)reasons.push("coverage")
      const pass=!reasons.length
      if(pass)passing.push(n)
      rows.push([n,peak,fmt(v),pass?"Pass":"Fail"])
      if(n===selected)report="Period "+n+" frames · first peak "+peak+" mm at frame "+at+". Signed velocity error "+fmt(v)+" mm/s. "+
        (pass?"Pass.":"Failed tests · "+reasons.join(", ")+".")
    }
    const ymax=Math.max(40,...rows.map(a=>a[1])), Y=v=>184-144*v/ymax
    let g=text(12,17,"mm",muted,"start")+text(54,44,fmt(ymax,1),muted,"end")
    for(const [n,peak,v,ok] of rows){
      const x=64+(n-1)*6.8
      g+=rect(x,Y(peak),5.4,Math.max(1,184-Y(peak)),ok==="Pass"?primary:warm)
      if(ok==="Pass")g+=dot(x+2.7,Y(peak)-5,primary,2.1)
      if(n===selected)g+=line(x+2.7,22,x+2.7,190,"#182a3e",1.8,"3 2")
      if(n===1||n%10===0)g+=text(x+2.7,210,n)
    }
    g+=line(61,Y(30),407,Y(30),muted,1.6,"5 3")+text(54,Y(30)+4,30,muted,"end")
    return {g,summary:(passing.length?"Largest passing interval · "+passing[passing.length-1]+" frames. "+passing.length+" of 50 pass.":"No interval passes.")+
        " Reports "+visible.length+"/101 ("+fmt(100*coverage,2)+"%). Last report at frame "+last+".\n"+report,
      rows,heads:["Period","Peak (mm)","Velocity error (mm/s)","Result"]}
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
    const val=spec.display?spec.display(i,vals[i]):index===3&&i===1?(vals[i]?"Yes":"No"):vals[i]+" "+spec.fields[i][1]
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
