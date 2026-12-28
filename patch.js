// Rectified, known-focal pinhole experiment. Keep size and depth out of the interval fit.
((root)=>{
"use strict"
const rad=Math.PI/180,limit=200*Math.sin(Math.PI/3)
const {min,max,cos,sin,sqrt}=Math
function interval(left,right,budget,rigid){
    const a=1e5/(left+budget),b=1e5/(left-budget)
    const c=1e5/(right+budget),d=1e5/(right-budget)
    const lo=max(a,c-limit),hi=min(b,d+limit)
    if(lo>hi+1e-8)return null
    const lower=(lo+max(c,lo-limit))/2
    const upper=(hi+min(d,hi+limit))/2
    const mid=(lower+upper)/2
    return [min(lower,mid)*(rigid?1:.8),max(upper,mid)*(rigid?1:1.2)]
}
function model(z=1500,angle=60,size=100,kick=0,budget=0,rigid=false){
 const D=z*100/size,t=angle*rad,H=100*sin(t)
 const left=100000/(D+H),ideal=100000/(D-H),right=ideal+kick
 const x0=-left*cos(t)/2,x1=ideal*cos(t)/2,width=x1-x0
 const ratio=width*(left+right)/5000
 const areaDepth=2000/sqrt(ratio)
 const scaled=50000*(1/left+1/right)
 const sy=500*(1/left-1/right),cy=2*width/(left+right)
 return {left,right,width,x0,x1,ideal,ratio,areaDepth,scaled,sy,cy,bounds:interval(left,right,budget,rigid)}
}
if(typeof module==="object"){module.exports={model,interval,strip};return}
const by=k=>document.getElementById("px-"+k)
const ids=["depth","yaw","size","kick","budget"],units=[" mm","°","%"," px"," px"]
const controls=ids.map(by)
const presets=[[1500,0,100,0,0,true],[1500,60,100,0,0,false],[1750,30,100,0,0,false],[2100,30,120,0,0,false],[2000,0,100,6,.5,false],[2000,0,100,6,1,false]]
const fmt=(v,n=3)=>String(+v.toFixed(n))
const ink="#183d5c",grid="#b5cbd1",teal="#03665d",rust="#aa390a"
const line=(x,y,X,Y,c=grid,s=1,d="")=>`<line x1="${x}" y1="${y}" x2="${X}" y2="${Y}" stroke="${c}" stroke-width="${s}" stroke-dasharray="${d}"/>`
const txt=(x,y,str,c=ink,a="middle")=>`<text x="${x}" y="${y}" text-anchor="${a}" font-size="14" fill="${c}">${str}</text>`
const dot=(x,y,c=teal)=>`<circle cx="${x}" cy="${y}" r="4" fill="${c}"/>`
function imageView(r){
 const m=1.88,c=172,y=142,L=c+m*r.x0,R=c+m*r.x1
 let s=txt(c,20,"Centered image crop (px)")
 for(let k=-50;k<=50;k+=25){
    s+=line(c+k*m,34,c+k*m,248)+line(62,y+k*m,282,y+k*m)
    s+=txt(c+k*m,265,k)
 }
 const a=m*r.left/2,b=m*r.ideal/2
 const p=[L,y-a,R,y-b,R,y+b,L,y+a]
 s+=`<polygon points="${p.join(" ")}" stroke="${teal}" stroke-width="2.2" fill="#ace3d9" fill-opacity=".62"/>`
 s+=`<rect x="${c-25*m}" y="${y-25*m}" width="${50*m}" height="${50*m}" fill="none" stroke="${ink}" stroke-dasharray="6 3" stroke-width="2"/>`
 s+=dot(c,y,ink)
 for(let k of [-1,1]){
    const v=y+k*m*r.right/2
    s+=line(R-6,v,R+6,v,rust,3)
 }
 return s+txt(92,292,"Dashed · initial",ink)+txt(251,292,"Solid · later",teal)
}
function depthView(r,z){
 const ends=r.bounds||[],values=[z,r.areaDepth,r.scaled,2000,...ends]
 const low=min(1000,Math.floor(min(...values)/500)*500)
 const high=max(3000,Math.ceil(max(...values)/500)*500)
 const X=x=>34+276*(x-low)/(high-low)
 let s=txt(172,20,"Depth along the optical axis (mm)")
 for(let y of [68,127,186,248])s+=line(X(2000),y-12,X(2000),y+14,ink,1.5,"4 3")
 for(const [i,[label,v,color]] of [["True Z",z,teal],["Area rule",r.areaDepth,rust],["Two heights · Z / s",r.scaled,ink]].entries()){
    const y=61+59*i
    s+=txt(34,y-9,label,color,"start")+txt(310,y-9,fmt(v,1),color,"end")+line(34,y+7,310,y+7)
    s+=dot(X(v),y+7,color)
 }
 s+=txt(34,228,"Allowed Z",teal,"start")+line(34,248,310,248)
 if(ends.length){
   s+=txt(310,228,ends.map(v=>fmt(v,1)).join(" – "),teal,"end")
   s+=line(X(ends[0]),248,X(ends[1]),248,teal,6)+dot(X(ends[0]),248)+dot(X(ends[1]),248)
 }else s+=txt(310,228,"Empty",rust,"end")
 for(const k of [low,2000,high])s+=txt(X(k),280,k)
 return s
}
// Clip by signed coordinate differences for the picture. The reported bounds
// above are computed separately by tightening the two reciprocal ranges.
function cutSquare(points,sign){
 const out=[]
 const slack=p=>limit-sign*(p[0]-p[1])
 for(let i=0;i<points.length;i++){
   const u=points[i],v=points[(i+1)%points.length],h=slack(u),g=slack(v)
   if(h>=-1e-8)out.push(u)
   if((h>=-1e-8)!==(g>=-1e-8)){
     const t=max(0,min(1,h/(h-g)))
     out.push(u.map((x,j)=>x+t*(v[j]-x)))
   }
 }
 return out
}
function strip(points){return cutSquare(cutSquare(points,1),-1)}
function boxView(r,b){
 const [a,A,c,C]=[r.left+b,r.left-b,r.right+b,r.right-b].map(x=>1e5/x)
 const D=(a+A)/2,E=(c+C)/2,span=max(65,(A-a)*.65,(C-c)*.65)
 const l=D-span,u=D+span,h=E+span,v=E-span
 const X=x=>186+(x-D)*97/span,Y=y=>132-(y-E)*97/span
 const box=(x,X,y,Y)=>[[x,y],[X,y],[X,Y],[x,Y]]
 const poly=(ps,fill,stroke,wd=1)=>ps.length?`<polygon points="${ps.map(([x,y])=>X(x)+","+Y(y)).join(" ")}" fill="${fill}" stroke="${stroke}" stroke-width="${wd}"/>`:""
 const selected=strip(box(a,A,c,C))
 let s=txt(172,17,"Allowed pairs (mm)")
 s+=poly(box(l,u,v,h),"#f5f6f7",grid)+poly(strip(box(l,u,v,h)),"#d8efed",teal)
 s+=poly(selected,"#12655d",teal)+poly(box(a,A,c,C),"none",rust,2)
 if(b===0)s+=dot(X(a),Y(c),selected.length?teal:rust)
 if(selected.length){
    const sorted=selected.sort((m,n)=>m[0]+m[1]-n[0]-n[1])
    for(const q of [sorted[0],sorted[sorted.length-1]]){
        s+=`<circle cx="${X(q[0])}" cy="${Y(q[1])}" r="4.5" fill="white" stroke="${ink}" stroke-width="2"/>`
    }
 }
 s+=txt(80,40,fmt(h,1),ink,"end")+txt(76,228,fmt(v,1),ink,"end")
 s+=txt(48,137,"V")+txt(89,248,fmt(l,1))+txt(283,248,fmt(u,1))+txt(186,248,"U")
 s+=txt(172,273,"U   "+fmt(a,2)+" to "+fmt(A,2),rust)
 s+=txt(172,294,"V   "+fmt(c,2)+" to "+fmt(C,2),rust)
 by("box").setAttribute("aria-label","U from "+fmt(a,3)+" to "+fmt(A,3)+" mm. V from "+fmt(c,3)+" to "+fmt(C,3)+" mm. "+(selected.length?"There are allowed pairs.":"No pair satisfies the yaw limit."))
 return s
}
function render(){
 const values=controls.map(el=>+el.value)
 const [z,a,size,k,b]=values,rigid=by("rigid").checked
 controls.forEach((el,i)=>{
   by(ids[i]+"-v").textContent=el.value+units[i]
   el.setAttribute("aria-valuetext",el.value+units[i])
 })
 const r=model(...values,rigid)
 const movement=v=>v<2000-1e-7?"closer":v>2000+1e-7?"farther":"unchanged"
 const limits=r.bounds
 const range=limits?limits.map(v=>fmt(v)).join(" to ")+" mm":"empty"
 let result=""
 if(!limits)result="No allowed yaw fits both height intervals."
 else if(limits[1]<2000-1e-7)result="All permitted depths are closer."
 else if(limits[0]>2000+1e-7)result="All permitted depths are farther."
 else result="A center depth of 2000 mm is possible."
 if(limits&&(z<limits[0]-1e-7||z>limits[1]+1e-7))result+=" This interval misses the simulated truth."
 if(rigid&&size!==100)result+=" The rigid-size assumption is false in this trial."
 if(Math.abs(k)>b)result+=" The injected height error exceeds the budget."
 const note="True center "+movement(z)+". Area rule says "+movement(r.areaDepth)+". "+result
 by("result").textContent=note
 by("shape").innerHTML=imageView(r)
 by("shape").setAttribute("aria-label","Initial image is 50 px square. Later left and right measurements are "+fmt(r.left)+" and "+fmt(r.right)+" px. Width "+fmt(r.width)+" px.")
 by("box").innerHTML=boxView(r,b)
 by("depths").innerHTML=depthView(r,z)
 by("depths").setAttribute("aria-label",note+" Height-only interval "+range+".")
 by("measures").innerHTML=[
   ["Left and right heights",fmt(r.left)+" and "+fmt(r.right)+" px"],
   ["Projected width",fmt(r.width)+" px"],
   ["Area ratio",fmt(r.ratio,6)],
   ["Area rule",fmt(r.areaDepth)+" mm"],
   ["Two heights · Z / s",fmt(r.scaled)+" mm"],
   ["Apparent sine and cosine",fmt(r.sy,5)+" and "+fmt(r.cy,5)],
   ["Sine² + cosine²",fmt(r.sy*r.sy+r.cy*r.cy,6)],
   ["Height-only Z interval",range]
 ].map(([name,v])=>"<tr><th scope='row'>"+name+"</th><td>"+v+"</td></tr>").join("")
 by("cmd").textContent="python3 epipolar.py --patch --depth-mm "+z+" --tilt "+a+" --size "+size+" --kick "+k+" --budget "+b+(rigid?" --rigid":"")
}
function setup(i){
 controls.forEach((el,j)=>el.value=presets[i][j])
 by("rigid").checked=presets[i][5]
 render()
}
by("presets").querySelectorAll("button").forEach((el,j)=>el.addEventListener("click",()=>setup(j)))
for(const el of [...controls,by("rigid")])el.addEventListener("input",render)
setup(1)
by("panel").hidden=false
})(globalThis)
