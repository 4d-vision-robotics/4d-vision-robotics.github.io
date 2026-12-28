/* The scene is analytical. Display images are never read back as data.
   One button holds the canvas and SVG. Keyboard and pointer picks always
   select integer sensor rays. Consumers supply textual updates and a second
   path to enter pixel coordinates. */
(function (root,H) {
  "use strict";
  const clamp = (x,n) => Math.max(0,Math.min(n-1,x));
  const point = p => (p.u+.5)+","+(p.v+.5);
  const NS = "http://www.w3.org/2000/svg";
  function svg(tag,attributes={}) {
    const el = document.createElementNS(NS,tag);
    for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,value);
    return el;
  }
  function shape(parent,pixel,type) {
    if (!pixel?.inside) return;
    const g = svg("g",{"class":"hc-"+type,transform:"translate("+point(pixel)+")"});
    const path = {
      visible:"M-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0z",
      hidden:"M0 -7L7 0L0 7L-7 0Z",
      base:"M-9 -9H9V9H-9Z",
      stationary:"M-8 -8L8 8M-8 8L8 -8",
      cursor:"M-11 0H-3M11 0H3M0 -11V-3M0 11V3"
    }[type];
    g.append(svg("path",{d:path,"class":"hc-keyline"}),svg("path",{d:path}));
    parent.append(g);
  }
  function trail(parent,rows,k) {
    // Only draw rays observed at adjacent frames. Never bridge an occlusion.
    let drawing = false, d = "";
    for (let i=0; i<=k; i++) {
      const {pixel,state} = rows[i].obs;
      if (state!=="visible") { drawing=false; continue; }
      d+=(drawing ? "L":"M")+point(pixel);
      drawing=true;
    }
    if (d) parent.append(svg("path",{d,"class":"hc-track-border"}),svg("path",{d,"class":"hc-track"}));
  }
  class CaseView {
    constructor(button,{folder="rgb/",onPick,onCursor}) {
      if (!button.matches("button[type=button]")) throw new Error("Expected a pixel picker button");
      this.button=button;
      this.onPick=onPick;
      this.onCursor=onCursor;
      this.folder=folder;
      this.cache=new Map();
      this.generation=0;
      this.cursor=null;
      this.canvas=document.createElement("canvas");
      this.canvas.width=640;
      this.canvas.height=432;
      this.canvas.setAttribute("aria-hidden","true");
      this.graphics=svg("svg",{viewBox:"0 0 320 216","aria-hidden":"true"});
      this.notice=document.createElement("span");
      this.notice.className="hc-notice";
      button.replaceChildren(this.canvas,this.graphics,this.notice);
      button.classList.add("hc-stage");
      // Chrome rounds click coordinates to CSS pixels. Retain the pointer
      // release coordinates so nonintegral display scales keep the edge ray.
      let release=null;
      button.addEventListener("pointerdown",()=>{ release=null; });
      button.addEventListener("pointercancel",()=>{ release=null; });
      button.addEventListener("pointerup",event=>{
        if (event.isPrimary && event.button===0)
          release={x:event.clientX,y:event.clientY,time:event.timeStamp,gen:this.generation};
      });
      button.addEventListener("click",event=>{
        if (!this.ready) return;
        if (event.detail>0) {
          const rect=button.getBoundingClientRect();
          const exact=release && release.gen===this.generation && Math.abs(event.timeStamp-release.time)<500;
          const x=exact ? release.x : event.clientX, y=exact ? release.y : event.clientY;
          release=null;
          const u=clamp(Math.floor((x-rect.left)*H.width/rect.width),H.width);
          const v=clamp(Math.floor((y-rect.top)*H.height/rect.height),H.height);
          this.move(u,v);
        }
        this.onPick(...(this.cursor||this.start()));
      });
      button.addEventListener("keydown",event=>{
        if (event.altKey || event.metaKey || event.ctrlKey || !this.ready) return;
        const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
        if (!dir) return;
        event.preventDefault();
        const [u,v]=this.cursor||this.start(), step=event.shiftKey?10:1;
        this.move(clamp(u+step*dir[0],H.width),clamp(v+step*dir[1],H.height));
      });
      button.addEventListener("focus",()=>{
        if (this.ready && !this.cursor) this.move(...this.start());
      });
      button.addEventListener("blur",()=>{
        this.cursor=null;
        if (this.ready) this.overlay();
      });
    }
    start() {
      const p=this.series.rows[this.k].obs.pixel;
      return p.inside ? H.nearest(p.u,p.v) : [160,108];
    }
    move(u,v) {
      this.cursor=[u,v];
      this.overlay();
      this.onCursor?.(u,v);
    }
    sheet(i) {
      if (this.cache.has(i)) return this.cache.get(i);
      const img=new Image();
      const task=new Promise((resolve,reject)=>{
        img.onload=()=>{
          if (img.naturalWidth===1944 && img.naturalHeight===1320) resolve(img);
          else reject(new Error("Invalid image size"));
        };
        img.onerror=()=>reject(new Error("Missing case sheet"));
        img.src=this.folder+"case-"+i+".webp";
      });
      this.cache.set(i,task);
      for (const key of this.cache.keys()) if (Math.abs(i-key)>1) this.cache.delete(key);
      return task;
    }
    overlay() {
      const row=this.series.rows[this.k];
      const layer=document.createDocumentFragment();
      if (this.showTrail) trail(layer,this.series.rows,this.k);
      if (this.prediction) shape(layer,row[this.prediction].pixel,this.prediction);
      shape(layer,row.obs.pixel,row.obs.state==="visible" ? "visible" : "hidden");
      if (this.cursor) shape(layer,{u:this.cursor[0],v:this.cursor[1],inside:true},"cursor");
      this.graphics.replaceChildren(layer);
    }
    async render(series,k,{prediction=null,showTrail=false}={}) {
      H.frame(k);
      if (prediction && !["base","stationary"].includes(prediction)) throw new Error("Unknown overlay");
      const gen=++this.generation;
      this.series=series;
      this.k=k;
      this.prediction=prediction;
      this.showTrail=showTrail;
      this.ready=false;
      this.button.dataset.frame="";
      this.button.setAttribute("aria-disabled","true");
      this.notice.hidden=false;
      this.notice.textContent="Loading view "+k+"…";
      this.graphics.replaceChildren();
      const ctx=this.canvas.getContext("2d");
      ctx.clearRect(0,0,640,432);
      this.cursor=null;
      const sheet=Math.floor(k/9), j=k%9;
      let image;
      try { image=await this.sheet(sheet); }
      catch {
        if (gen===this.generation) {
          this.cache.delete(sheet);
          this.notice.textContent="View unavailable. Use the coordinates below.";
          this.button.dataset.frame="unavailable";
        }
        return false;
      }
      if (gen!==this.generation) return false;
      ctx.drawImage(image,4+648*(j%3),4+440*Math.floor(j/3),640,432,0,0,640,432);
      this.notice.hidden=true;
      this.ready=true;
      this.button.dataset.frame=String(k);
      this.button.removeAttribute("aria-disabled");
      if (document.activeElement===this.button) this.move(...this.start());
      else this.overlay();
      return true;
    }
  }
  root.CaseView=CaseView;
})(globalThis,globalThis.Hinge);
