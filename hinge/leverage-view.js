/* Geometry shared by both camera panels. All scales isotropic in XY. */
(function(root){
  "use strict";
  const L=typeof module!=="undefined" && module.exports?require("./leverage-model.js"):root.Leverage;
  const R=typeof module!=="undefined" && module.exports?require("./registration.js"):root.HingeRegistration;
  const {plus,minus}=R;
  const {polar,scale}=L;
  function frame(w,h,middle,xRadius,yRadius) {
    const k=Math.min((w-38)/2/xRadius,(h-38)/2/yRadius);
    const pt=([x,y])=>[w/2+(x-middle[0])*k,h/2-(y-middle[1])*k];
    const approx=w*.23/k;
    const mag=10**Math.floor(Math.log10(approx));
    const unit=mag*(approx>=mag*5?5:approx>=mag*2?2:1);
    return {w,h,k,pt,unit};
  }
  function view(span,noise,r,t,turn){
    const pair=L.compare(span,noise,r,t,turn);
    const surveyed=[[-span/2,0],[span/2,0]];
    const measured=pair?[pair.a.left,pair.a.right]:[[0,0],[0,0]];
    const midpoint=R.average(measured);
    const delta=pair?pair.terms.d:span/2;
    const m=pair?pair.terms.m:0;
    const base=minus(measured[1],measured[0]);
    const anchor=[span,0];
    const corners=[];
    if(pair && delta>0){
      const u=polar(1,pair.terms.alpha);
      const v=[u[1],-u[0]];
      const size=Math.min(span*.06,delta*.5,L.norm(base)*.25);
      const a=scale(-size,u),b=scale(size,v);
      corners.push(plus(base,a),plus(plus(base,a),b),plus(base,b));
    }
    const endpointBox=frame(400,212,[0,0],span/2+noise,Math.max(noise,.1));
    const tangentBox=frame(400,212,[(span+2*delta)/2,0],(span+2*delta)/2,Math.max(2*delta,.1));
    const cameraBox=frame(320,235,[0,0],Math.max(r+noise,.1),Math.max(r,.1));
    const balance=L.balance(span,noise,r);
    const panels=pair?[pair.a,pair.b].map(p=>{
      const arc=Array.from({length:49},(_,j)=>polar(r,p.bearing-p.alpha*j/48));
      return {q:p.query,rotated:p.rotated,z:p.corrected,arc,error:p.error};
    }):[];
    return {span,noise,r,t,turn,pair,surveyed,measured,midpoint,delta,m,base,anchor,corners,
      balance,endpointBox,tangentBox,cameraBox,panels};
  }
  const api={view};
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  else root.LeverageView=api;
})(globalThis);