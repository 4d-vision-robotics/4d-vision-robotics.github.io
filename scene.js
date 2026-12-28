const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),slider=document.querySelector('input')
ctx.scale(2,2)
function draw(){
const t=slider.value/100
document.querySelector('output').value=(2*t).toFixed(2)+' s'
slider.setAttribute("aria-valuetext",(2*t).toFixed(2)+" seconds")
ctx.clearRect(0,0,640,430)
const project=([x,y,z])=>[320+x*.91-y*.55,320+x*.23+y*.32-z*.94]
function line(a,b,c,w=1){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b));ctx.stroke()}
for(let i=-200;i<=200;i+=25){line([i,-160,0],[i,160,0],'#22394c');line([-220,i,0],[220,i,0],'#22394c')}
let seed=13
function dot(p,c,r=1.1){seed=seed*16807%2147483647;let [x,y]=project(p);ctx.fillStyle=c;ctx.fillRect(x+seed%3*.32,y,r,r)}
function tube(a,b,r){
let u=Math.atan2(b[2]-a[2],b[0]-a[0]),L=Math.hypot(b[0]-a[0],b[2]-a[2])
for(let i=0;i<L;i+=2.4)for(let j=0;j<6.28;j+=2/r){
let h=Math.cos(j)*r
dot([a[0]+i*Math.cos(u)-h*Math.sin(u),Math.sin(j)*r,a[2]+i*Math.sin(u)+h*Math.cos(u)],Math.sin(j)>.25?'#ace5ff':'#487da8',1.45)}
}
let A=[-144,0,0],B=[-144,0,86],C=[-67,0,252],D=[94,0,206],E=[94,0,143]
tube(A,[-144,0,20],60);tube(A,B,37);tube(B,C,26);tube(C,D,21);tube(D,E,16)
for(let [x,,z] of [B,C,D])for(let r=0;r<=32;r+=2)for(let j=0;j<6.28;j+=2/(r+1))dot([x+r*Math.cos(j),35,z+r*Math.sin(j)],r>26||r<9?'#d8f6ff':'#39729a',1.7)
tube([55,0,140],[133,0,140],8)
for(let x of [57,131])tube([x,0,140],[x,0,90],6)
const pos=s=>[94,125*(1-s),27+68*s]
for(let k=0;k<=4;k++){
let [x,y,z]=pos(k/4)
for(let a of [-25,25])for(let b of [-25,25])for(let i=0;i<3;i++){
let p=[a,b];p.splice(i,0,-25);let q=[...p];q[i]=25
line(p.map((v,j)=>v+[x,y,z][j]),q.map((v,j)=>v+[x,y,z][j]),'#fc904a55')}}
let [x,y,z]=pos(t)
for(let i=-25;i<=25;i+=2)for(let j=-25;j<=25;j+=2){dot([x+i,y+j,z+25],'#ffcf87',2);dot([x+i,y+25,z+j],'#ff793c',2);dot([x+25,y+i,z+j],'#ffaa49',2)}
ctx.font='14px monospace';ctx.fillStyle='#ffae74';ctx.fillText('P(t)',x*.91-y*.55+369,320+x*.23+y*.32-z*.94)
}
slider.addEventListener("input",draw)
draw()
canvas.closest(".hero-scene")?.classList.add("interactive")
