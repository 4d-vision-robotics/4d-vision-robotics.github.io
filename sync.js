(() => {
"use strict"
const get=id=>document.getElementById(id)
const ids=["ms","turn","lever","delay","bend"],units=[" ms","°"," mm"," ms","°"]
const presets={reset:[100,90,100,0,0],late:[100,90,100,5,0],back:[100,-90,100,5,0],
              hiddenTurn:[100,90,100,9,4],lost:[190,60,100,20,0],short:[100,90,0,0,0]}
const methods=["wrist","chord","nearest"]
const ink="#d5e5f2",green="#77efd3",orange="#ffab72",blue="#a4c1ff",dim="#38566d"
const value=x=>(Math.abs(x)<.0005?0:x).toFixed(3)
const list=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const label=(p,t,align="middle",color=ink)=>'<text x="'+p[0]+'" y="'+p[1]+'" text-anchor="'+align+'" fill="'+color+'" font-size="19">'+t+'</text>'
const path=(pts,color,width=2,dash="")=>'<path d="M'+pts.map(p=>p.join(" ")).join(" L")+'" fill="none" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
function mark([x,y],color,r=7,kind="circle"){
 const style='stroke="'+color+'" fill="#0b1c2b" stroke-width="3"/>'
 if(kind==="square")return '<rect x="'+(x-r)+'" y="'+(y-r)+'" width="'+2*r+'" height="'+2*r+'" '+style
 if(kind==="cross")return path([[x-r,y-r],[x+r,y+r]],color,4)+path([[x+r,y-r],[x-r,y+r]],color,4)
 return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+style
}
function view(m){
 const xy=([x,z])=>[156+x*1.68,191-z*1.68]
 let g=""
 for(const z of [-100,-50,0,50,100]){
  g+=path([xy([-60,z]),xy([200,z])],dim)
  g+=label([49,xy([0,z])[1]+7],z,"end")
 }
 for(const x of [-50,0,50,100,150,200]){
  g+=path([xy([x,-100]),xy([x,100])],dim)
  g+=label([xy([x,0])[0],386],x)
 }
 g+=label([23,71],"z","middle",green)+label([505,354],"x","middle",green)
 g+=path([xy(m.origin(0)),xy(m.origin(1))],ink,4)
 g+=path([xy(m.origin(m.s)),xy(m.c)],blue,4,"5 4")
 g+=path(list(101,i=>xy(m.loc(i/100))),green,4)
 g+=path([xy(m.a),xy(m.b)],orange,3,"9 6")
 for(const p of [m.a,m.b])g+=mark(xy(p),ink,5)
 g+=mark(xy(m.origin(m.s)),blue,5)
 if(m.row){
  g+=mark(xy(m.row.l),orange,11,"square")
  g+=mark(xy(m.row.w),green,8)
 }
 g+=mark(xy(m.c),blue,6,"cross")
 get("centers").innerHTML=g
 const describe=p=>p.map(x=>value(x)).join(", ")
 get("centers").setAttribute("aria-label","Camera positions in millimeters, x then z. True "+describe(m.c)+
   (m.row?". Wrist "+describe(m.row.w)+". Chord "+describe(m.row.l):". Lookup unavailable"))
 get("centers-note").textContent="At exposure, x and z are ("+describe(m.c)+") mm. "+
   (m.row?"Wrist gives ("+describe(m.row.w)+"), chord ("+describe(m.row.l)+") mm.":"No center estimate at this lookup time.")
}
function plot(m,delay){
 const data=list(41,i=>[i-20,m.read(i-20)]).filter(([,r])=>r)
 const top=4*Math.ceil(Math.max(4,...data.flatMap(([,r])=>[r.wrist[2],r.chord[2]]))/4)
 const xy=(d,v)=>[278+d*10,333-v*286/top]
 let g=""
 for(let i=0;i<=4;i++){
  const v=i*top/4
  g+=path([xy(-20,v),xy(20,v)],dim)+label([63,xy(0,v)[1]+7],v,"end")
 }
 for(const v of [-20,-10,0,10,20]){
  g+=path([xy(v,0),xy(v,top)],dim)+label([xy(v,0)[0],367],v)
 }
 g+=label([78,28],"point error (mm)","start")+label([278,399],"lookup bias (ms)")
 g+=path([xy(delay,0),xy(delay,top)],ink,2,"3 5")
 const summary=[]
 for(const [k,col] of [["wrist",green],["chord",orange]]){
  g+=path(data.map(([d,r])=>xy(d,r[k][2])),col,4,k==="wrist"?"":"8 6")
  if(m.row)g+=mark(xy(delay,m.row[k][2]),col,k==="wrist"?7:10,k==="wrist"?"circle":"square")
  const [d,r]=data.reduce((a,b)=>b[1][k][2]<a[1][k][2]-1e-9?b:a)
  summary.push((k==="wrist"?"Wrist":"Chord")+" reaches "+value(r[k][2])+" mm at "+d+" ms.")
 }
 const text=summary.join(" ")+" Valid biases run from "+data[0][0]+" to "+data[data.length-1][0]+" ms."
 get("sweep").innerHTML=g
 get("sweep").setAttribute("aria-label","Integer delay sweep. "+text)
 get("minimum").textContent=text
 get("sweep-body").innerHTML=list(41,i=>{
  const r=m.read(i-20)
  return "<tr><th scope='row'>"+(i-20)+"</th>"+methods.map(k=>"<td>"+(r?value(r[k][2]):"—")+"</td>").join("")+"</tr>"
 }).join("")
}
function draw(){
 const values=ids.map((id,i)=>{
  const el=get(id),text=el.value+units[i]
  get(id+"-value").textContent=text
  el.setAttribute("aria-valuetext",text)
  return Number(el.value)
 })
 const [ms,,,delay]=values
 const m=window.syncModel(values)
 view(m)
 plot(m,delay)
 get("u").textContent=value(m.u)+" px"
 get("depth").textContent=value(m.d)+" mm"
 get("angle").textContent=value(m.phi)+"°"
 get("stamp").textContent=(ms+delay)+" ms"
 get("command").textContent="python3 sync.py "+ids.map((k,i)=>"--"+k+" "+values[i]).join(" ")
 const details=[]
 for(const name of methods){
  const result=m.row&&m.row[name]
  get(name).innerHTML="<th scope='row'>"+name[0].toUpperCase()+name.slice(1)+"</th>"+
    [0,1,2].map(i=>"<td>"+(result?value(result[i]):"—")+"</td>").join("")
  if(result)details.push(name+" "+value(result[2])+" mm")
 }
 get("screen").textContent=!m.row?"No bracket. No pose estimate. The exposure remains valid.":
   "Point error at "+(ms+delay)+" ms lookup. "+details.join(", ")+"."
}
for(const [id,values] of Object.entries(presets)){
 get(id).addEventListener("click",()=>{ids.forEach((k,i)=>get(k).value=values[i]);draw()})
}
for(const id of ids)get(id).addEventListener("input",draw)
draw()
get("live").hidden=false
})()
