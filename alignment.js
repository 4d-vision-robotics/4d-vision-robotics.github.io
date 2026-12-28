// Planar similarity fit in real coordinates, independent of Python's complex implementation.
(() => {
"use strict"
const $=id=>document.getElementById(id)
const root=$("alignment")
const controls=Array.from(root.querySelectorAll("input"))
const fmt=(n,d=3)=>String(+n.toFixed(d))
const plus=([x,y],[a,b])=>[x+a,y+b]
const minus=([x,y],[a,b])=>[x-a,y-b]
const scale=([x,y],s)=>[x*s,y*s]
const mul=([a,b],[x,y])=>[a*x-b*y,a*y+b*x]
const square=([x,y])=>x*x+y*y
const forward=(T,p)=>plus(mul(T.a,p),T.b)
const inverse=(T,p)=>scale(mul([T.a[0],-T.a[1]],minus(p,T.b)),1/square(T.a))
const seq=n=>Array.from({length:n},(_,i)=>i)

function fit(rows){
  let w=0,p0=[0,0],q0=[0,0]
  for(const [p,q,s] of rows){
    w+=s
    p0=plus(p0,scale(p,s))
    q0=plus(q0,scale(q,s))
  }
  p0=scale(p0,1/w)
  q0=scale(q0,1/w)
  let d=0,u=0,v=0
  for(const [p,q,s] of rows){
    const [x,y]=minus(p,p0),[X,Y]=minus(q,q0)
    d+=s*(x*x+y*y)
    u+=s*(x*X+y*Y)
    v+=s*(x*Y-y*X)
  }
  const a=[u/d,v/d]
  return {a,b:minus(q0,mul(a,p0))}
}
function reference(k,n){
  const phi=2*Math.PI*k/n,theta=.35*Math.sin(phi)
  const a=scale([Math.cos(theta),Math.sin(theta)],1+.08*Math.sin(3*phi))
  return {a,b:[2*(Math.cos(phi)-1),1.4*Math.sin(phi)]}
}
function estimate(n,span,noise,period,weight,offset){
  const truth=seq(n+1).map(k=>reference(k,n))
  const pred=[reference(0,n)]
  const errors=[0],local=[0]
  for(let k=1;k<=n;k++){
    const mid=scale(plus(truth[k-1].b,truth[k].b),.5)
    const rows=[[-.5,-.1],[-.1,.4],[.15,-.35],[.5,.15]].map((delta,j)=>{
      const pos=plus(mid,scale(delta,span))
      const shift=scale([.4+Math.sin(2.7*k+1.1*j),Math.cos(.9*k+1.7*j)],noise)
      const target=forward(pred[k-1],plus(inverse(truth[k-1],pos),shift))
      return [inverse(truth[k],pos),target,1]
    })
    if(period&&k%period===0&&weight){
      for(const sign of [-1,1]){
        const landmark=plus(truth[k].b,scale([.46,.24],sign))
        rows.push([inverse(truth[k],landmark),plus(landmark,[offset,0]),weight])
      }
    }
    const T=fit(rows)
    pred.push(T)
    errors.push(Math.sqrt(square(minus(T.b,truth[k].b))))
    local.push(Math.sqrt(rows.slice(0,4).reduce((sum,[p,q])=>sum+square(minus(forward(T,p),q)),0)/4))
  }
  return {truth,pred,errors,local}
}
const blue="#83daff",amber="#ffac6b",green="#92e8c8",gray="#c8d9e5",grid="#395267"
const svg=(tag,attrs,children="")=>"<"+tag+" "+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(" ")+">"+children+"</"+tag+">"
const line=([x1,y1],[x2,y2],stroke=grid,width=1.4,dash="")=>svg("line",{x1,y1,x2,y2,stroke,"stroke-width":width,"stroke-dasharray":dash})
const text=(x,y,s,fill=gray,anchor="start")=>svg("text",{x,y,fill,"text-anchor":anchor},s)
const dot=([cx,cy],fill,r=3)=>svg("circle",{cx,cy,r,fill})
const poly=(points,stroke,dash="")=>svg("polyline",{points:points.map(p=>p.join(",")).join(" "),stroke,fill:"none","stroke-width":2.3,"stroke-dasharray":dash})
const rms=xs=>Math.sqrt(xs.reduce((sum,x)=>sum+x*x,0)/xs.length)
function draw(){
  const n=+controls[0].value
  controls[6].max=n
  const values=controls.map(el=>+el.value)
  const [,span,mm,period,w,offset,k]=values
  controls.forEach((el,i)=>{
    const val=i===3&&period===0?"Off":fmt(values[i])+[""," m"," mm","",""," mm",""][i]
    el.previousElementSibling.textContent=val
    el.setAttribute("aria-valuetext",val)
  })
  const opts=[n,span,mm/1000,period,w,offset/1000]
  const {truth,pred,errors,local}=estimate(...opts)
  const {pred:base,errors:raw,local:rawLocal}=estimate(n,span,mm/1000,0,0,0)
  const points=[...truth,...pred,...base].map(t=>t.b)
  const xMin=Math.min(...points.map(p=>p[0])),xMax=Math.max(...points.map(p=>p[0]))
  const yMin=Math.min(...points.map(p=>p[1])),yMax=Math.max(...points.map(p=>p[1]))
  const s=Math.min(350/(xMax-xMin),215/(yMax-yMin))
  const xy=p=>[221+s*(p[0]-(xMin+xMax)/2),145-s*(p[1]-(yMin+yMax)/2)]
  let g=text(13,19,"Top view · equal scale")
  for(let X=Math.ceil(xMin);X<=xMax;X++) g+=line(xy([X,yMin]),xy([X,yMax]))
  for(let Y=Math.ceil(yMin);Y<=yMax;Y++) g+=line(xy([xMin,Y]),xy([xMax,Y]))
  g+=poly(truth.map(t=>xy(t.b)),gray,"3 4")
  g+=poly(base.map(t=>xy(t.b)),amber,"7 4")
  g+=poly(pred.map(t=>xy(t.b)),blue)
  if(period&&w)for(let j=period;j<=n;j+=period){
    const [cx,cy]=xy(pred[j].b)
    g+=svg("rect",{x:cx-3,y:cy-3,width:6,height:6,fill:green})
  }
  const center=xy(pred[k].b)
  const direction=scale(pred[k].a,25/Math.sqrt(square(pred[k].a)))
  g+=line(center,[center[0]+direction[0],center[1]-direction[1]],blue,3)
  g+=dot(xy(truth[k].b),gray,6)+dot(xy(base[k].b),amber,4)+dot(center,blue,3)
  g+=text(12,282,"1 m",gray)+line([53,277],[53+s,277],gray,3)
  g+=text(413,282,"Chunk "+k,blue,"end")
  $("trajectory").innerHTML=g
  let e=text(12,20,"Position error (mm)")
  const max=Math.max(.001,...errors,...raw)
  const X=i=>65+335*i/n,Y=value=>157-112*value/max
  for(let j=0;j<=2;j++){
    const v=j*max/2
    e+=line([65,Y(v)],[400,Y(v)])+text(57,Y(v)+5,fmt(1000*v,1),gray,"end")
  }
  for(let j=0;j<=4;j++)e+=text(X(j*n/4),180,j*n/4,gray,"middle")
  e+=line([X(k),30],[X(k),157],gray,1,"3 3")
  e+=poly(raw.map((v,i)=>[X(i),Y(v)]),amber,"7 4")+poly(errors.map((v,i)=>[X(i),Y(v)]),blue)
  e+=dot([X(k),Y(raw[k])],amber)+dot([X(k),Y(errors[k])],blue)
  $("trace").innerHTML=e
  const stats=(err,adj)=>[rms(err),err[n],rms(adj.slice(1))].map(x=>fmt(x*1000))
  $("fit-table").innerHTML=[["Adjacent",...stats(raw,rawLocal)],["Selected",...stats(errors,local)]].map(([label,...v])=>"<tr><th scope='row'>"+label+"</th>"+v.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("")
  const ratio=Math.sqrt(square(pred[k].a)/square(truth[k].a))
  const [a,b]=pred[k].a,[c,d]=truth[k].a
  const deg=Math.atan2(b*c-a*d,a*c+b*d)*180/Math.PI
  $("fit-status").textContent="Chunk "+k+" · "+fmt(1000*errors[k])+" mm center error, "+fmt(100*(ratio-1))+"% scale error, "+fmt(deg)+"° angle error."
  $("fit-command").textContent="python3 alignment.py --n "+n+" --span "+span+" --noise-mm "+mm+" --period "+period+" --weight "+w+" --offset-mm "+offset
  $("fit-rows").innerHTML=errors.map((v,i)=>"<tr><td>"+i+"</td><td>"+fmt(1000*raw[i])+"</td><td>"+fmt(1000*v)+"</td><td>"+(i?fmt(1000*local[i]):"—")+"</td></tr>").join("")
}
const settings=[[24,.8,5,6,4,0,24],[24,.8,0,6,4,0,24],[24,.2,5,0,4,0,24],[24,.8,5,6,4,100,24],[48,.8,10,4,2,0,28]]
root.querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>{
  controls[6].max=settings[i][0]
  controls.forEach((el,j)=>el.value=settings[i][j])
  draw()
}))
root.addEventListener("input",draw)
draw()
// The corridor is a separate scoring problem. Values in millimeters throughout.
function corridorDemo(){
    const box=$("corridor")
    const vars=["stretch","axis","shift","step-jump","ripple","prefix-len","lag","pair-i"].map($)
    const cases=[
        [102,0,0,0,0,5,1,4,"global"],
        [100,0,0,0,10,5,1,4,"global"],
        [100,0,0,0,10,2,2,2,"prefix"],
        [100,0,0,80,0,5,1,4,"blocks"],
        [100,12,170,0,0,5,1,4,"rigid"],
        [98,-5,40,-35,17,10,7,6,"global"]
    ]
    const modes=["world","rigid","global","prefix","blocks"]
    const names=["World","Rigid","Global similarity","Prefix similarity","Five block fits"]
    const notes=[
      "No reference used to adjust the predictions. Score in the supplied world coordinates.",
      "All 25 reference centers set one translation and rotation. Metric scale is preserved.",
      "All 25 reference centers set one translation, rotation and scale. This is an in-sample shape score.",
      "Only the first p reference centers set the similarity. Samples 12–24 are held out.",
      "Each five-sample group gets its own similarity using all five labels. The fits can absorb jumps."
    ]
    const scenarioButtons=[...box.querySelectorAll(".presets button")]
    const rows=[...$("scores").rows]
    let chosen=2
    const length=p=>Math.hypot(...p)
    function compute(pairs,p){
        const s=fit(pairs)
        const a=scale(s.a,1/length(s.a))
        const b=scale(pairs.reduce((v,[x,y])=>plus(v,minus(y,mul(a,x))),[0,0]),1/25)
        const prefix=fit(pairs.slice(0,p))
        const chunks=seq(5).map(i=>fit(pairs.slice(i*5,i*5+5)))
        const T=rows.map((_,i)=>seq(25).map(k=>[{a:[1,0],b:[0,0]},{a,b},s,prefix,chunks[Math.floor(k/5)]][i]))
        return T.map(series=>{
            const errors=pairs.map(([x,y],i)=>length(minus(forward(series[i],x),y)))
            const scales=series.map(z=>length(z.a))
            return {positions:pairs.map(([x],i)=>forward(series[i],x)),errors,summary:[rms(errors),rms(errors.slice(12)),errors[24]],scales}
        })
    }
    function drawRail(pairs,positions,k){
        const truth=pairs.map(pair=>pair[1])
        const raw=pairs.map(pair=>pair[0])
        const combined=[...truth,...raw,...positions]
        const extent=j=>[Math.min(...combined.map(p=>p[j])),Math.max(...combined.map(p=>p[j]))]
        const [xa,xb]=extent(0),[ya,yb]=extent(1)
        const s=Math.min(333/(xb-xa),180/Math.max(1,yb-ya))
        const xy=([x,y])=>[198+s*(x-(xa+xb)/2),125-s*(y-(ya+yb)/2)]
        const mark=([x,y])=>svg("rect",{x:x-5,y:y-5,width:10,height:10,fill:"#10253a",stroke:amber,"stroke-width":2})
        const rule=(span,label)=>line([18,241],[18+span,241],gray,3)+text(18,263,label)
        let view=text(14,20,"Sample "+k+" · top view")
        view+=poly(truth.map(xy),gray)+poly(raw.map(xy),amber,"5 4")+poly(positions.map(xy),blue)
        view+=dot(xy(truth[k]),gray,7)+mark(xy(raw[k]))+dot(xy(positions[k]),blue,3.4)
        view+=rule(1000*s,"1 m")
        const focus=truth[k],r=minus(raw[k],focus),z=minus(positions[k],focus)
        const peak=Math.max(length(r),length(z),1)
        const pxPerMm=92/peak
        const origin=[198,125],local=([x,y])=>[origin[0]+pxPerMm*x,origin[1]-pxPerMm*y]
        let axes=line([54,125],[340,125])+line([198,22],[198,227])
        axes+=text(349,130,"x")+text(193,16,"y",gray,"middle")
        axes+=line(origin,local(r),amber,2.4,"5 4")+line(origin,local(z),blue,2.4)
        axes+=dot(origin,gray,7)+mark(local(r))+dot(local(z),blue,3.4)
        const bar=10**Math.floor(Math.log10(peak))
        axes+=rule(bar*pxPerMm,bar+" mm")
        const f=p=>"("+fmt(p[0])+", "+fmt(p[1])+")"
        const at="End sample "+k+" · positions in mm. Reference "+f(focus)+", raw "+f(raw[k])+", scored "+f(positions[k])+"."
        const vectors="Residuals (x, y) in mm · raw "+f(r)+", scored "+f(z)+"."
        $("rail-view").innerHTML=view
        $("residual-view").innerHTML=axes
        $("rail-view").setAttribute("aria-label",at)
        $("residual-view").setAttribute("aria-label",vectors)
        $("rail-status").textContent=at+" "+vectors
    }
    function show(){
        const h=+vars[6].value
        vars[7].max=24-h
        const values=vars.map(el=>+el.value)
        const [s,theta,b,j,r,p,lag,start]=values
        const end=start+lag
        for(const [i,el] of vars.entries()){
            const mark=values[i]+["%","°"," mm"," mm"," mm"," poses",lag===1?" step":" steps",""][i]
            el.previousElementSibling.textContent=mark
            el.setAttribute("aria-valuetext",mark)
        }
        scenarioButtons.forEach((btn,i)=>btn.setAttribute("aria-pressed",cases[i].slice(0,8).every((v,n)=>v===values[n])))
        const yaw=[Math.cos(theta*Math.PI/180),Math.sin(theta*Math.PI/180)]
        const side=k=>j*Math.floor(k/5)+r*(-1)**k
        const pairs=seq(25).map(i=>[plus([0,b],mul(yaw,[2*i*s,side(i)])),[200*i,0],1])
        const results=compute(pairs,p)
        const panel=results[chosen]
        drawRail(pairs,panel.positions,end)
        const showScale=v=>{
            const a=fmt(Math.min(...v),6),b=fmt(Math.max(...v),6)
            return a===b?a:a+"–"+b
        }
        rows.forEach((row,i)=>{
            const btn=row.querySelector("button")
            btn.setAttribute("aria-pressed",i===chosen)
            const {summary}=results[i]
            summary.forEach((v,k)=>row.cells[k+1].textContent=fmt(v))
        })
        $("scoring-note").textContent=names[chosen]+". "+notes[chosen]+" Fitted multiplier "+showScale(panel.scales)+"."
        const startX=57,endX=385,axisX=i=>startX+(endX-startX)*i/24
        const y=v=>172-122*v/max
        const ref=results[0].errors
        const max=Math.max(1,...ref,...panel.errors)
        let top=text(7,18,"Center error (mm)",gray)
        const shade=(left,right,col)=>svg("rect",{x:left,y:36,width:right-left,height:136,fill:col})
        top+=shade(axisX(11.5),endX,"#203d50")
        if(chosen===3)top+=shade(startX,axisX(p-.5),"#23514f")
        for(const q of [0,.5,1]){
            const v=q*max
            top+=line([startX,y(v)],[endX,y(v)])+text(51,y(v)+4,fmt(v,1),gray,"end")
        }
        for(const k of [0,4,8,12,16,20,24])top+=text(axisX(k),192,k,gray,"middle")
        for(let i=5;i<=20;i+=5)top+=line([axisX(i-.5),36],[axisX(i-.5),172],"#7b94a4",1,"3 4")
        const trace=data=>data.map((v,i)=>[axisX(i),y(v)])
        top+=poly(trace(ref),amber,"6 5")+poly(trace(panel.errors),blue)
        for(const i of [start,end])top+=dot([axisX(i),y(ref[i])],amber,5)+dot([axisX(i),y(panel.errors[i])],blue,3.5)
        top+=text(220,216,"Sample ID",gray,"middle")
        $("pose-curve").innerHTML=top
        $("pose-curve").setAttribute("aria-label",names[chosen]+" and raw errors at 25 poses. RMS "+fmt(panel.summary[0])+" and "+fmt(results[0].summary[0])+" mm. Exact rows follow.")
        $("pose-read").textContent="Samples "+start+" and "+end+" · raw "+fmt(ref[start])+" and "+fmt(ref[end])+" mm. "+names[chosen]+" · "+fmt(panel.errors[start])+" and "+fmt(panel.errors[end])+" mm."
        $("center-values").innerHTML=seq(25).map(i=>'<tr><th scope="row">'+i+'</th><td>'+fmt(ref[i])+'</td><td>'+fmt(panel.errors[i])+'</td><td>'+fmt(panel.scales[i],6)+'</td></tr>').join("")
        const displacements=pairs.slice(lag).map(([q],i)=>{
            const delta=mul([yaw[0],-yaw[1]],minus(q,pairs[i][0]))
            const err=minus(delta,[200*lag,0])
            return {i,j:i+lag,seam:Math.floor(i/5)!==Math.floor((i+lag)/5),err,e:length(err)}
        })
        const focus=displacements[start]
        const subset=[displacements,displacements.filter(d=>!d.seam),displacements.filter(d=>d.seam)]
        $("pair-values").innerHTML=subset.map((group,i)=>'<tr><th scope="row">'+["All pairs","Within","Across"][i]+'</th><td>'+group.length+'</td><td>'+(group.length?fmt(rms(group.map(d=>d.e))):"—")+'</td></tr>').join("")
        const bin=328/displacements.length
        const upper=Math.max(1,...displacements.map(d=>d.e))
        const height=v=>115*v/upper
        let chart=text(7,18,"Translation error (mm)",gray)
        for(const ratio of [0,.5,1]){
            const v=upper*ratio,t=164-height(v)
            chart+=line([startX,t],[endX,t])+text(51,t+5,fmt(v,1),gray,"end")
        }
        displacements.forEach(({i,seam,e})=>{
            const x=startX+bin*(i+.5)
            const y=164-height(e)
            const w=Math.min(28,bin*.72)
            const color=seam?amber:green
            if(i===start)chart+=svg("rect",{x:x-w/2-1,y:33,width:w+2,height:139,fill:"none",stroke:"white","stroke-width":1.5,rx:3})
            chart+=line([x,164],[x,y],color,w*.58)
            chart+=seam?svg("rect",{x:x-3,y:y-3,width:6,height:6,fill:color}):dot([x,y],color,3)
            if(i%Math.ceil(displacements.length/9)===0)chart+=text(x,191,i,gray,"middle")
        })
        chart+=text(218,216,"Pair start ID",gray,"middle")
        $("relative-plot").innerHTML=chart
        const words="Pair "+start+" → "+end+" · "+(focus.seam?"across":"within")+". Local error (forward, left) = ("+fmt(focus.err[0])+", "+fmt(focus.err[1])+") mm. Length "+fmt(focus.e)+" mm."
        $("pair-read").textContent=words
        $("relative-plot").setAttribute("aria-label",words+" All pairs listed in the table below.")
        $("all-pairs").innerHTML=displacements.map(d=>'<tr><th scope="row">'+d.i+" → "+d.j+'</th><td>'+(d.seam?"Across":"Within")+'</td><td>'+fmt(d.e)+'</td></tr>').join("")
        $("corridor-command").textContent="python3 alignment.py --protocol --scale-pct "+s+" --yaw-deg "+theta+" --shift-mm "+b+" --jump-mm "+j+" --ripple-mm "+r+" --prefix "+p+" --lag "+lag
    }
    function select(i){
        const row=cases[i]
        vars[7].max=24-row[6]
        vars.forEach((el,j)=>el.value=row[j])
        chosen=modes.indexOf(row[8])
        show()
    }
    rows.forEach((row,i)=>row.querySelector("button").addEventListener("click",()=>{chosen=i;show()}))
    scenarioButtons.forEach((button,i)=>button.addEventListener("click",()=>select(i)))
    vars.forEach(el=>el.addEventListener("input",show))
    select(0)
    $("protocol-active").hidden=false
}
corridorDemo()

})()
