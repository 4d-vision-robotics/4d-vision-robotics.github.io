// Standalone SVG experiments. The HTML lecture remains readable without scripts.
(() => {
"use strict"
const root = document.querySelector(".bench")
if (!root) return
const lesson = Number(root.dataset.lesson)
const gold = "#ffa56b", blue = "#80d7ff", mint = "#97e2be", gray = "#abc2d4"
const round = (n, places=2) => Number(n.toFixed(places)).toString()
const line = (x,y,X,Y,c=gray,dash="",width=2) =>
  '<line x1="'+x+'" y1="'+y+'" x2="'+X+'" y2="'+Y+'" stroke="'+c+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
const circle = (x,y,c,r=5) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const label = (x,y,s,c=gray,anchor="middle") =>
  '<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'">'+s+'</text>'
const path = (points,c,dash="") =>
  '<polyline points="'+points.map(p=>p.join(",")).join(" ")+'" fill="none" stroke="'+c+'" stroke-width="2.6" stroke-dasharray="'+dash+'"/>'
const seq = n => Array.from({length:n},(_,i)=>i)
const specs = [
  null,
  {
    title:"One pixel, many depths",
    fields:[["Pixel u","px",120,520,5,370],["Focal length","px",250,800,10,500],["Depth Z","m",0.5,4,0.1,2],["Camera x","m",-0.6,0.6,0.05,0.3]],
    presets:[["Same ray, farther",[370,500,4,.3]],["Wide lens",[370,250,2,.3]],["Center pixel",[320,500,2,.3]]],
    caption:"Top view in camera coordinates. The dotted line marks the optical axis. World x also includes the camera center offset. Vertical pixel v is fixed at 240.",
    render([u,f,z,tx]){
      const slope=(u-320)/f, x=slope*z, px=210+33*x, py=212-43*z
      let svg=line(210,212,210,22,gray,"4 5")+label(218,20,"Z",gray,"start")
      for(let k=1;k<=4;k++) svg+=line(60,212-43*k,360,212-43*k,"#33495c")+label(51,217-43*k,k+" m",gray,"end")
      svg+=line(210,212,210+33*slope*4,40,blue)+line(210,py,px,py,gold,"3 3")
      svg+=circle(px,py,gold,6)+circle(210,212,blue)+label(210,235,"camera",blue)
      svg+=label(px+10,py-9,"P",gold,"start")+label(400,211,"+X",gray,"end")+line(240,212,368,212)
      return [svg,[["Ray slope",round(slope,3)],["Camera X",round(x,3)+" m"],["World X",round(x+tx,3)+" m"]],
        "At Z = "+z+" m, the point is "+round(Math.abs(x),3)+" m "+(x<0?"left of":x>0?"right of":"from")+" the optical axis. Its range is "+round(Math.hypot(x,z),3)+" m."]
    }
  },
  {
    title:"Can the table look dynamic?",
    fields:[["Camera travel","cm",-12,12,1,10],["Block travel","cm",-8,8,1,6],["Estimated Z","m",1,4,.1,2],["Threshold","px",0,20,1,4]],
    presets:[["Depth error",[10,6,2.5,4]],["Move together",[8,8,2,4]],["Stationary view",[0,6,2,4]]],
    caption:"Image displacement in pixels. Both surfaces are 2 m away. Shared estimated depth drives the dashed static prediction. Orange segments show residuals.",
    render([c,b,z,h]){
      const pred=-5*c/z, table=-2.5*c, block=table+2.5*b
      const X=v=>210+2.7*v
      let svg=""
      for(let k=-60;k<=60;k+=20) svg+=line(X(k),38,X(k),210,k===0?gray:"#33495c")+label(X(k),230,k)
      svg+=label(20,22,"Δu (px)",gray,"start")+line(X(pred),30,X(pred),204,mint,"5 4",3)
      ;[table,block].forEach((v,i)=>{
        const y=85+i*93
        svg+=label(18,y-23,i?"Block":"Table",blue,"start")+line(X(0),y,X(v),y,blue,"",5)+circle(X(v),y,blue)
        svg+=line(X(pred),y+11,X(v),y+11,gold,"",4)+circle(X(v),y+11,gold,3)
      })
      const flagged=v=>Math.abs(v-pred)>h+1e-9?"flagged":"accepted"
      return [svg,[["Static flow",round(pred)+" px"],["Table residual",round(table-pred)+" px"],["Block residual",round(block-pred)+" px"]],
        "Table "+flagged(table)+" · Block "+flagged(block)+". The test flags a point only when the absolute residual exceeds "+h+" px."]
    }
  },
  {
    title:"An identity swap at a crossing",
    fields:[["Middle x of A","m",-0.8,.8,.1,.2],["Hide middle frame","",0,1,1,0],["Camera speed","m/s",0,1,.1,0]],
    presets:[["Cross later",[-.4,0,0]],["Missing frame",[.2,1,0]],["Moving camera",[.2,0,.7]]],
    caption:"Solid blue is the marked bead A. Dashed gray is B. Orange rings select the closest world position to the last observation. A dotted green line gives A in the moving camera. Hidden values appear only as ground truth.",
    render([m,hide,speed]){
      const truth=[-1,m,1], X=i=>74+140*i, Y=x=>113-64*x
      let svg=""
      for(let k=-1;k<=1;k++)svg+=line(48,Y(k),386,Y(k),"#405565")+label(38,Y(k)+5,k,gray,"end")
      svg+=label(18,21,"x (m)",gray,"start")+path(truth.map((a,i)=>[X(i),Y(a)]),blue)+path(truth.map((a,i)=>[X(i),Y(-a)]),gray,"7 6")
      svg+=path(truth.map((a,i)=>[X(i),Y(a-speed*i)]),mint,"2 5")
      let prev=-1, err=0, seen=0
      truth.forEach((a,i)=>{
        svg+=circle(X(i),Y(a),blue)+circle(X(i),Y(-a),gray)+label(X(i),230,i+" s")
        if(i===1&&hide){svg+=label(X(i),28,"hidden",gold);return}
        prev=Math.abs(a-prev)<=Math.abs(-a-prev)?a:-a
        err+=Math.abs(prev-a)
        seen++
        svg+='<circle cx="'+X(i)+'" cy="'+Y(prev)+'" r="11" fill="none" stroke="'+gold+'" stroke-width="3"/>'
      })
      return [svg,[["World MAE",round(err/seen,3)+" m"],["Coverage",seen+"/3"],["Estimated v",round((prev+1)/2)+" m/s"]],
        (prev===1?"A ends on the correct side.":"The tracker ends on B.")+" A’s true world speed averaged over the interval is 1 m/s. Its signed mean velocity in the camera is "+round(1-speed)+" m/s."+(m===0&&!hide?" Exact ties use A first here. Geometry alone cannot resolve them.":"")]
    }
  },
  {
    title:"When the last frame hides drift",
    fields:[["Bias per step","mm",-4,4,.25,2],["Fix interval","steps",1,100,1,20],["Reference error","mm",-40,40,2,0]],
    presets:[["Just below 3 cm",[2,14,0]],["Bad reference",[2,20,30]],["Negative drift",[-2,25,0]]],
    caption:"Blue accumulates every increment. Orange applies the same reference offset at each fix. Vertical orange jumps show the correction after measuring the pre-fix error. The vertical scale adjusts to fit.",
    render([b,n,r]){
      let e=0, peak=0, trace=[[0,0]]
      for(let k=1;k<=100;k++){
        e+=b;trace.push([k,e]);peak=Math.max(peak,Math.abs(e))
        if(k%n===0){e=r;trace.push([k,e]);peak=Math.max(peak,Math.abs(e))}
      }
      const plot=graph([[seq(101).map(i=>[i,b*i]),blue],[trace,gold]],"mm","step")
      return [plot,[["Uncorrected",round(b*100)+" mm"],["Peak |error|",round(peak)+" mm"],["Final error",round(e)+" mm"]],
        "There are "+Math.floor(100/n)+" fixes. Maximum absolute error includes the instants just before and just after each fix."]
    }
  },
  {
    title:"How often should a robot recheck its landmark?",
    fields:[["Update period","frames",1,50,1,20],["Survey error","cm",-10,10,1,0],["Gap length","frames",0,40,1,10]],
    presets:[["Every frame",[1,0,10]],["Survey bias",[1,5,10]],["No occlusion",[20,0,0]]],
    caption:"Block position error in centimeters. Blue uses estimated pose alone. Orange subtracts the last table discrepancy. A gap means no block observation. The table stays visible.",
    render([n,r,g]){
      const rows=seq(101).filter(i=>i<40||i>=40+g).map(i=>[i,.2*i,.2*(i%n)+r])
      const traces=[]
      for(const j of [1,2]){
        for(const subset of g?[rows.filter(a=>a[0]<40),rows.filter(a=>a[0]>=40+g)]:[rows])
          traces.push([subset.map(a=>[a[0],a[j]]),j===1?blue:gold])
      }
      const errs=rows.map(a=>Math.abs(a[2]))
      return [graph(traces,"cm","frame"),[["Corrected MAE",round(errs.reduce((a,b)=>a+b)/rows.length,3)+" cm"],["Peak",round(Math.max(...errs))+" cm"],["Coverage",rows.length+"/101"]],
        "Block velocity from corrected endpoints is "+round(6+.2*(100%n)/10,3)+" cm/s. A fixed survey bias cancels in this difference."]
    }
  }
]
function graph(traces,unit,axis){
  const values=traces.flatMap(t=>t[0].map(p=>p[1]))
  const lo=Math.min(0,...values),hi=Math.max(1,...values), X=i=>64+i*3.28,Y=y=>197-156*(y-lo)/(hi-lo)
  let svg=label(12,18,unit,gray,"start")+label(400,18,axis,gray,"end")
  for(let i=0;i<=4;i++){
    let val=lo+(hi-lo)*i/4
    svg+=line(64,Y(val),392,Y(val),"#385065")+label(55,Y(val)+5,round(val,1),gray,"end")+label(X(i*25),222,i*25)
  }
  for(const [pts,c] of traces)svg+=path(pts.map(([k,v])=>[X(k),Y(v)]),c)
  return svg
}
const spec=specs[lesson]
const fields=spec.fields.map(([name,unit,min,max,step,value],index)=>
  '<label for="p'+index+'">'+name+' <span aria-hidden="true" class="reading"></span><input id="p'+index+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>').join("")
root.innerHTML='<div class="bench-head"><strong>'+spec.title+'</strong><button type="button">Reset</button></div>'+
  '<svg role="img" aria-label="'+spec.caption+'" viewBox="0 0 420 248"></svg><div class="stats"></div><p class="status" aria-live="polite"></p>'+
  '<div class="params">'+fields+'</div><div class="presets">'+spec.presets.map(([n])=>'<button type="button">'+n+'</button>').join("")+'</div><figcaption>'+spec.caption+'</figcaption>'
const inputs=Array.from(root.querySelectorAll("input"))
function render(){
  const vals=inputs.map(input=>Number(input.value))
  inputs.forEach((el,i)=>{
    let value=vals[i]+" "+spec.fields[i][1]
    if(lesson===3&&i===1)value=vals[i]?"Yes":"No"
    el.previousElementSibling.textContent=value
    el.setAttribute("aria-valuetext",value)
  })
  const [svg,stats,status]=spec.render(vals)
  root.querySelector("svg").innerHTML=svg
  root.querySelector(".stats").innerHTML=stats.map(([n,v])=>'<div>'+n+'<strong>'+v+'</strong></div>').join("")
  root.querySelector(".status").textContent=status
}
root.addEventListener("input",render)
root.querySelectorAll("button").forEach((btn,i)=>btn.addEventListener("click",()=>{
  inputs.forEach((el,j)=>el.value=i?spec.presets[i-1][1][j]:el.defaultValue)
  render()
}))
render()
})()
