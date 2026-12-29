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
    caption:"Equal scales in camera X and Z at v = 240. The dotted line is the optical axis. The green dashed line marks world X = 0. The disk uses optical depth. The ring treats the same number as range.",
    render([u,f,z,tx]){
      const slope=(u-320)/f, x=slope*z, scale=43, X=a=>212+scale*a, Z=b=>211-scale*b
      const px=X(x),py=Z(z),length=Math.hypot(1,slope)
      const z2=z/length,x2=slope*z2, ox=X(-tx)
      let svg=""
      for(let k=1;k<=4;k++)svg+=line(58,Z(k),373,Z(k),"#354c5d", "",1)+label(46,Z(k)+5,k+" m",gray,"end")
      for(let k=-3;k<=3;k++){
        svg+=line(X(k),Z(4),X(k),214,"#354c5d","",1)
        svg+=label(X(k),235,k,gray)
      }
      svg+=line(58,211,373,211,gray,"",1.4)+label(410,235,"X (m)",gray,"end")
      svg+=line(212,211,212,23,gray,"3 5",2)+label(43,19,"Z",gray,"end")
      svg+=line(ox,32,ox,213,mint,"8 5",2.3)
      svg+=line(212,211,X(4*slope),Z(4),blue,"",2.8)
      svg+=line(212,py,px,py,gold,"3 3")+circle(212,211,blue,5)
      svg+=circle(px,py,gold,5.5)
      svg+='<circle cx="'+X(x2)+'" cy="'+Z(z2)+'" r="9" fill="none" stroke="#fff" stroke-width="2"/>'
      const side=x>=0?1:-1
      svg+=label(px+16*side,py-7,"P",gold,side===1?"start":"end")
      const offset=Math.hypot(x-x2,z-z2)
      return [svg,[["Ray slope",round(slope,3)],["Camera X",round(x,3)+" m"],["World X",round(x+tx,3)+" m"]],
        "P is "+round(z*length,4)+" m from the camera. With "+z+" m of range instead, the ring lies at X = "+
        round(x2,4)+" m and Z = "+round(z2,4)+" m in camera coordinates. The two positions differ by "+
        round(1000*offset,2)+" mm and both project to column "+u+"."]
    }
  },
  {
    title:"Can the table look dynamic?",
    fields:[["Camera travel","cm",-12,12,1,10],["Block travel","cm",-8,8,1,6],["Estimated Z","m",1,4,.1,2],["Threshold","px",0,20,1,4]],
    presets:[["Depth error",[10,6,2.5,4]],["Move together",[8,8,2,4]],["Stationary view",[0,6,2,4]]],
    caption:"Horizontal flow at 2 m. The dashed line predicts a stationary point. The shaded band includes both threshold boundaries. Blue dots are observations and orange segments are signed residuals.",
    render([c,b,z,h]){
      const pred=-5*c/z, table=-2.5*c, block=table+2.5*b
      const X=v=>210+2.17*v
      let svg='<rect x="'+X(pred-h)+'" y="30" width="'+(4.34*h)+'" height="173" fill="'+mint+'" opacity=".18"/>'
      for(let k=-80;k<=80;k+=20) svg+=line(X(k),30,X(k),210,k===0?gray:"#33495c")+label(X(k),230,k)
      svg+=label(16,20,"Δu (px)",gray,"start")+line(X(pred),30,X(pred),203,mint,"5 4",3)
      if(h)for(const bound of [pred-h,pred+h])svg+=line(X(bound),30,X(bound),203,mint,"",1)
      const flagged=v=>Math.abs(v-pred)>h+1e-9
      ;[table,block].forEach((v,i)=>{
        const y=85+i*91
        const call=flagged(v)?"flag":"accept"
        svg+='<rect x="6" y="'+(y-39)+'" width="404" height="22" fill="#102439"/>'
        svg+=label(18,y-23,(i?"Block":"Table")+"  "+round(v)+" px",blue,"start")
        svg+=label(397,y-23,call,flagged(v)?gold:mint,"end")
        svg+=line(X(0),y,X(v),y,blue,"",5)+circle(X(v),y,blue)
        svg+=line(X(pred),y+11,X(v),y+11,gold,"",4)+circle(X(v),y+11,gold,3)
      })
      const call=(name,v,moving)=>name+" "+(flagged(v)?(moving?"flagged":"false alarm"):(moving?"missed":"accepted"))
      return [svg,[["Static flow",round(pred)+" px"],["Table residual",round(table-pred)+" px"],["Block residual",round(block-pred)+" px"]],
        call("Table",table,false)+" · "+call("Block",block,b!==0)+". Accept observed shifts from "+round(pred-h)+" to "+round(pred+h)+" px, inclusive (rounded for display)."+
        (b===0?" Both surfaces are stationary.":"")]
    }
  },
  {
    title:"An identity swap at a crossing",
    fields:[["Middle x of A","m",-.8,.8,.1,.2],["Hide middle frame","",0,1,1,0],["Camera speed","m/s",0,1,.1,0],["Equal costs","",0,2,1,0]],
    presets:[["Tie at the exit",[0,0,0,0]],["Missing frame",[.2,1,0,0]],["Moving camera",[.2,0,.7,0]]],
    caption:"Blue and dashed gray show A and B in world coordinates. Rings select the nearest available world x. Dotted green traces A in the moving camera. Hidden positions appear only as reference. At a tie, the first-entry setting uses the warm-up’s input order.",
    display(i,value){
      if(i===1)return value?"Yes":"No"
      if(i===3)return ["First entry","Left","Right"][value]
      return value+" "+this.fields[i][1]
    },
    render([m,hide,speed,tie]){
      const truth=[-1,m,1], X=i=>74+140*i, Y=x=>105-54*x
      let svg=""
      for(let k=-1;k<=1;k++)svg+=line(48,Y(k),386,Y(k),"#405565")+label(38,Y(k)+5,k,gray,"end")
      svg+=label(18,20,"x (m)",gray,"start")+path(truth.map((a,i)=>[X(i),Y(a)]),blue)+path(truth.map((a,i)=>[X(i),Y(-a)]),gray,"7 6")
      svg+=path(truth.map((a,i)=>[X(i),Y(a-speed*i)]),mint,"2 5")
      let prev=-1,err=0,seen=0,costs=""
      truth.forEach((a,i)=>{
        svg+=circle(X(i),Y(a),blue)+circle(X(i),Y(-a),gray)+label(X(i),230,i+" s")
        if(i===1&&hide){svg+=label(X(i),28,"hidden",gold);return}
        const left=-Math.abs(a),right=Math.abs(a)
        const dL=Math.abs(left-prev),dR=Math.abs(right-prev)
        if(i===2)costs="Exit distances from x = "+round(prev)+" m are "+round(dL)+" m left and "+round(dR)+" m right."
        prev=dL<dR?left:dR<dL?right:[a,left,right][tie]
        err+=Math.abs(prev-a)
        seen++
        svg+='<circle cx="'+X(i)+'" cy="'+Y(prev)+'" r="11" fill="none" stroke="'+gold+'" stroke-width="3"/>'
      })
      const reason=m===0&&!hide?(tie===0?" The first entry is A by construction. Reversing the array would reverse the choice.":" The tie rule decides the exit. Both costs are equal."):" Neither exit cost depends on camera speed."
      return [svg,[["World MAE",round(err/seen,3)+" m"],["Coverage",seen+"/3"],["Estimated v",round((prev+1)/2)+" m/s"]],
        costs+(prev===1?" The tracker ends on A.":" The tracker ends on B.")+reason+" A’s mean velocity is +1 m/s in the world and "+round(1-speed)+" m/s in the camera."]
    }
  },
  {
    title:"When the last frame hides drift",
    fields:[["Bias per step","mm",-4,4,.25,2],["Fix interval","steps",0,100,1,20],["Reference error","mm",-40,40,2,0],["Inspect step","",1,100,1,20]],
    presets:[["Just below 3 cm",[2,14,0,14]],["Bad reference",[2,20,30,40]],["Negative drift",[-2,25,0,25]]],
    caption:"Blue accumulates bias. Orange resets to the same reference at every fix. The disk is the state before the selected update, the white ring the state after it. They coincide without a change. The scale adjusts to fit.",
    display(i,value){
      if(i===1&&value===0)return "Off"
      return (value+" "+this.fields[i][1]).trim()
    },
    render([b,n,r,step]){
      let state=0,peak=-1,when="",afterPeak=0,trace=[[0,0]],selected=null
      for(let k=1;k<=100;k++){
        const before=state+b,fix=n>0&&k%n===0
        state=fix?r:before
        trace.push([k,before])
        if(fix)trace.push([k,state])
        if(Math.abs(before)>peak){peak=Math.abs(before);when="before the update at step "+k}
        if(Math.abs(state)>peak){peak=Math.abs(state);when="after the update at step "+k}
        afterPeak=Math.max(afterPeak,Math.abs(state))
        if(k===step)selected={k,before,after:state,fix}
      }
      const plot=graph([[seq(101).map(i=>[i,b*i]),blue],[trace,gold]],"mm","step",selected)
      const verdict=p=>p<30?"passes":"fails"
      return [plot,[["Uncorrected",round(b*100)+" mm"],["Peak |error|",round(peak)+" mm"],["Final error",round(state)+" mm"]],
        "Step "+step+(selected.fix?" (fix)":" (no fix)")+" · "+round(selected.before)+" mm before, "+round(selected.after)+" mm after. "+
        "First sampled peak "+when+". The route "+verdict(peak)+" the strict 30 mm test. Logging only after each step gives a peak of "+round(afterPeak)+" mm and "+verdict(afterPeak)+". "+
        (n?Math.floor(100/n)+" fixes.":"No reference updates.")]
    }
  },
  {
    title:"How often should a robot recheck its landmark?",
    fields:[["Update period","frames",1,50,1,20],["Survey error","cm",-10,10,1,0],["Gap length","frames",0,61,1,10],["Inspect frame","",0,100,1,50]],
    presets:[["Every frame",[1,0,10,50]],["Survey bias",[1,5,10,50]],["No occlusion",[20,0,0,40]]],
    caption:"Signed block error in centimeters. Blue uses the reported pose. Orange also uses a stationary marker sampled on schedule. Missing block observations leave a gap. The vertical guide marks the selected frame, even when only the marker can be measured.",
    render([n,r,g,k]){
      const rows=seq(101).filter(i=>i<40||i>=40+g).map(i=>[i,.2*i,.2*(i%n)+r])
      const traces=[]
      for(const j of [1,2]){
        for(const subset of g?[rows.filter(a=>a[0]<40),rows.filter(a=>a[0]>=40+g)]:[rows]){
          if(subset.length)traces.push([subset.map(a=>[a[0],a[j]]),j===1?blue:gold])
        }
      }
      const errs=rows.map(a=>Math.abs(a[2])),last=rows[rows.length-1][0]
      const velocity=6+2*(last%n)/last
      const picked=rows.find(a=>a[0]===k),update=k-k%n
      const detail="Frame "+k+" · last marker "+update+" · correction age "+(k-update)+" frames. "+
        (picked?"Pose error "+round(picked[1])+" cm. Corrected error "+round(picked[2])+" cm.":"Block hidden. No position reported."+(update===k?" Keep this marker update.":""))
      return [graph(traces,"cm","frame",{k,point:picked}),[["Corrected MAE",round(errs.reduce((a,b)=>a+b)/rows.length,3)+" cm"],["Peak",round(Math.max(...errs))+" cm"],["Coverage",rows.length+"/101"]],
        detail+" Corrected velocity over frames 0 to "+last+" is "+round(velocity,3)+" cm/s. A constant survey offset cancels in this difference."]
    }
  }
]
function graph(traces,unit,axis,inspect=null){
  const values=traces.flatMap(t=>t[0].map(p=>p[1]))
  const lo=Math.min(0,...values),hi=Math.max(1,...values), X=i=>76+i*3.14,Y=y=>197-156*(y-lo)/(hi-lo)
  let svg=label(12,18,unit,gray,"start")+label(400,18,axis,gray,"end")
  for(let i=0;i<=4;i++){
    let val=lo+(hi-lo)*i/4
    svg+=line(76,Y(val),390,Y(val),"#385065")+label(65,Y(val)+5,round(val,1),gray,"end")+label(X(i*25),222,i*25)
  }
  for(const [pts,c] of traces)svg+=pts.length===1?circle(X(pts[0][0]),Y(pts[0][1]),c,4):path(pts.map(([k,v])=>[X(k),Y(v)]),c)
  if(inspect){
    const x=X(inspect.k)
    svg+=line(x,30,x,204,mint,"3 5",1.5)
    if("point" in inspect){
      if(inspect.point)svg+=circle(x,Y(inspect.point[1]),blue,5)+circle(x,Y(inspect.point[2]),gold,4)
      return svg
    }
    svg+=circle(x,Y(inspect.before),gold,4.5)
    svg+='<circle cx="'+x+'" cy="'+Y(inspect.after)+'" r="8" fill="none" stroke="#fff" stroke-width="2"/>'
  }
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
    const value=spec.display?spec.display(i,vals[i]):vals[i]+" "+spec.fields[i][1]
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
