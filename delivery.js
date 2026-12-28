// Use event order, then compare the two legal updates. The students' Python
// example instead filters all eligible readings independently at each frame.
((root)=>{
"use strict"
function replay(delay50=3,delay52=0,shift=0){
  const events=[[50,50+delay50,100],[52,52+delay52,104+shift]]
  const rows=[]
  let latest=[40,40,80],last=latest
  for(let frame=50;frame<=57;frame++){
    const arrivals=events.filter(e=>e[1]===frame)
    for(let next of arrivals){
      last=next
      if(next[0]>latest[0])latest=next
    }
    const decision=reading=>[frame,...reading,frame*2-reading[2]]
    rows.push({frame,arrivals:arrivals.map(v=>v[0]),newest:decision(latest),last:decision(last)})
  }
  const peaks=name=>[[0,3],[3,8],[0,8]].map(([a,b])=>Math.max(...rows.slice(a,b).map(r=>Math.abs(r[name][4]))))
  return {events,rows,newest:peaks("newest"),last:peaks("last")}
}
if(typeof module==="object"){module.exports=replay;return}
const by=id=>document.getElementById("dl-"+id)
const controls=["a","b","shift","k"],names=["Delay for report 50","Delay for report 52","Offset in report 52","Inspect frame"]
const inputs=controls.map((id,i)=>{
    const label=document.createElement("label")
    label.textContent=names[i]
    const output=document.createElement("span")
    output.id="dl-"+id+"-v";output.className="reading"
    output.setAttribute("aria-hidden","true")
    const input=document.createElement("input")
    input.id="dl-"+id;input.type="range";input.step="1"
    input.min=[0,0,-24,50][i];input.max=[5,5,24,57][i]
    label.htmlFor=input.id
    label.append(output,input);by("controls").append(label)
    input.addEventListener("input",draw)
    return input
})
const cases=[[0,0,0,52],[1,1,0,50],[2,0,0,52],[3,0,0,53],[3,0,20,53]]
const line=(x,y,u,v,c,w=1,dash="none")=>'<line x1="'+x+'" y1="'+y+'" x2="'+u+'" y2="'+v+'" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+dash+'"/>'
const text=(x,y,t,c="#1b3e50",anchor="middle")=>'<text x="'+x+'" y="'+y+'" fill="'+c+'" text-anchor="'+anchor+'">'+t+'</text>'
const circle=(x,y,c)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+c+'"/>'
const square=(x,y,c)=>'<rect x="'+(x-5)+'" y="'+(y-5)+'" width="10" height="10" fill="none" stroke="'+c+'" stroke-width="2"/>'
const teal="#056756",rust="#a34a17",ink="#1b3e50",grid="#bbd0d5"
function picture(r,k){
  const X=t=>58+39*(t-50)
  let s=text(180,20,"Capture and delivery by frame")
  s+='<rect x="'+(X(k)-13)+'" y="27" width="26" height="312" fill="#f9e2b5"/>'
  for(let i=50;i<=57;i++){
    const x=X(i)
    s+=line(x,54,x,339,grid,1,"2 3")+text(x,44,i)
  }
  for(let [start,arrive] of r.events){
    const y=start===50?73:105
    s+=text(34,y+5,start,ink,"end")+line(43,y,348,y,grid)
    s+=line(X(start),y,X(arrive),y,ink,2)+circle(X(start),y,ink)+square(X(arrive),y,ink)
  }
  s+=text(180,141,"Signed error (mm)")
  const low=Math.floor(Math.min(0,...r.rows.flatMap(u=>[u.newest[4],u.last[4]]))/10)*10
  const high=Math.max(10,Math.ceil(Math.max(...r.rows.flatMap(u=>[u.newest[4],u.last[4]]))/10)*10)
  const Y=v=>328-160*(v-low)/(high-low)
  for(let a=low;a<=high;a+=10)s+=line(43,Y(a),348,Y(a),a===0?ink:grid)+text(36,Y(a)+5,a,ink,"end")
  for(let row of r.rows){
    const x=X(row.frame),u=Y(row.newest[4]),v=Y(row.last[4])
    s+=line(x-6,Y(0),x-6,u,teal,2)+circle(x-6,u,teal)
    s+=line(x+6,Y(0),x+6,v,rust,2)+square(x+6,v,rust)
  }
  return s+circle(25,366,teal)+text(36,371,"Newest capture",teal,"start")+square(208,366,rust)+text(219,371,"Last arrival",rust,"start")
}
const rows=items=>items.map(row=>"<tr>"+row.map((value,i)=>i?"<td>"+value+"</td>":'<th scope="row">'+value+'</th>').join("")+"</tr>").join("")
function draw(){
 const [a,b,e,k]=inputs.map(input=>+input.value),r=replay(a,b,e),v=r.rows[k-50]
 inputs.forEach((input,i)=>{
    const part=input.value+(i<2?(input.value==="1"?" frame":" frames"):i===2?" mm":"")
    by(controls[i]+"-v").textContent=part
    input.setAttribute("aria-valuetext",i===3?"Frame "+part:part)
 })
 const difference=r.rows.filter(u=>u.newest[1]!==u.last[1]).map(u=>u.frame)
 const describe=row=>"uses "+row[1]+" and leaves "+row[4]+" mm"
 const event=v.arrivals.length?(v.arrivals.length===2?"Reports 50 and 52 arrive together.":"Report "+v.arrivals[0]+" arrives."):"No new report."
 const message="Frame "+k+". "+event+" Newest capture "+describe(v.newest)+". Last arrival "+describe(v.last)+"."
 by("chart").innerHTML=picture(r,k)
 by("chart").setAttribute("aria-label",message+" Exact values follow in the tables.")
 by("readout").textContent=message
 by("diverge").textContent=difference.length?"Different selections at frames "+difference.join(", ")+".":"Both rules select the same corrections throughout."
 by("peaks").innerHTML=rows(["50–52","53–57","50–57"].map((name,i)=>[name,r.newest[i],r.last[i]]))
 by("updates").innerHTML=rows([[40,40,80],...r.events])
 by("table").innerHTML=rows(r.rows.map(v=>[v.frame,v.arrivals.join(", ")||"—",v.newest[1],v.newest[4],v.last[1],v.last[4]]))
 by("table").rows[k-50].setAttribute("aria-current","true")
 by("cmd").textContent="python3 part.py --delay-50 "+a+" --delay-52 "+b+" --shift-52 "+e
}
function setup(i){
 inputs.forEach((input,j)=>input.value=cases[i][j])
 draw()
}
by("panel").querySelectorAll("button").forEach((button,i)=>button.addEventListener("click",()=>setup(i)))
setup(3)
by("panel").hidden=false
})(globalThis)
