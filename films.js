// Derive all labels from the static transcript. Each clip uses 960 frames at 20 Hz.
(() => {
 "use strict"
 const fps=20,last=959
 const videos=Array.from(document.querySelectorAll(".clip video"))
 for(const v of videos){
  const panel=v.closest(".clip")
  const find=selector=>panel.querySelector(selector)
  const list=Array.from(panel.querySelectorAll(".transcript li"))
  const nav=find("select"),stop=find("[data-stop]"),now=find(".elapsed")
  const buttons=Array.from(panel.querySelectorAll("[data-step]"))
  let current=-1,wanted=null
  function update(){
   const f=wanted??Math.min(last,Math.floor((v.currentTime||0)*fps+.00001))
   const i=Math.floor(f/160)
   now.textContent=(f/fps).toFixed(2)+" s"
   buttons[0].disabled=f===0
   buttons[1].disabled=f===last
   if(current===i)return
   nav.selectedIndex=current=i
   find(".current h3").textContent=list[i].querySelector("span").textContent
   find(".visual").textContent=list[i].querySelector(".description").textContent
   find(".subtitle").textContent=list[i].querySelector(".on-screen").textContent
   for(const [k,node] of list.entries()) {
    if(i===k)node.setAttribute("aria-current","time")
    else node.removeAttribute("aria-current")
   }
  }
  function move(f){
   v.pause()
   seeks=0
   wanted=Math.max(0,Math.min(last,f))
   update()
   if(preparing)return
   if(v.readyState===0){
    v.preload="auto"
    if(v.networkState===v.NETWORK_EMPTY||v.networkState===v.NETWORK_IDLE)v.load()
   }else apply()
  }
  let cached=false,preparing=false,seeks=0
  const src=v.src
  function unavailable(){
   wanted=null
   find(".film-error").textContent="Precise stepping is unavailable here. Use the native player, download the clip or read the timed description."
   find(".seeker").hidden=stop.hidden=true
  }
  // Some simple static servers ignore Range headers. Load only this requested
  // clip into a local Blob so the user can seek before starting playback.
  async function cacheForSeeking(){
   if(preparing)return
   preparing=true
   try{
    const response=await fetch(src,{mode:"same-origin"})
    if(!response.ok)throw Error("Clip unavailable")
    const bytes=await response.blob()
    if(wanted===null)return
    cached=true
    seeks=0
    v.preload="auto"
    v.src=URL.createObjectURL(new Blob([bytes],{type:"video/mp4"}))
    v.load()
   }catch{unavailable()}finally{preparing=false}
  }
  function apply(){
   if(wanted===null||preparing)return
   const target=(wanted+.1)/fps
   if(!cached&&/^https?:$/.test(location.protocol)&&
       (seeks>=1||!v.seekable.length||v.seekable.end(v.seekable.length-1)<target)){
    cacheForSeeking()
    return
   }
   if(Math.abs(v.currentTime-target)<.00001&&!v.seeking){wanted=null;update();return}
   if(++seeks>2){unavailable();return}
   v.currentTime=target
  }
  v.addEventListener("loadedmetadata",apply)
  v.addEventListener("seeked",()=>{
   if(wanted!==null&&Math.abs(v.currentTime-(wanted+.1)/fps)>.02){apply();return}
   wanted=null
   update()
  })
  v.addEventListener("timeupdate",update)
  v.addEventListener("play",()=>{
   wanted=null
   for(const other of videos)if(other!==v&&!other.paused)other.pause()
  })
  v.addEventListener("error",()=>{
   wanted=null
   find(".film-error").textContent="Playback is unavailable here. Download the MP4 or read the complete description below."
   for(const selector of [".seeker","[data-stop]"])find(selector).hidden=true
  })
  v.addEventListener("pause",update)
  v.addEventListener("ended",update)
  nav.addEventListener("change",()=>move(+nav.value*160))
  for(const button of buttons)button.addEventListener("click",()=>{
   const f=wanted??Math.min(last,Math.floor((v.currentTime||0)*fps+.00001))
   move(f+Number(button.dataset.step))
  })
  stop.addEventListener("click",()=>{
   move(Number(stop.dataset.stop)*fps-1)
   find(".pause-card details").open=false
   nav.focus({preventScroll:true})
   v.scrollIntoView({block:"nearest"})
  })
  update()
  for(const selector of [".seeker",".current","[data-stop]"])find(selector).hidden=false
 }
})()
