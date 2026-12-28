// Progressive enhancement. Without JavaScript, all prompts and explanations remain available.
(() => {
"use strict"
const root=document.querySelector(".practice")
if(!root)return
const exerciseList=Array.from(root.querySelectorAll(".exercise"))
const record=document.createElement("p")
record.className="progress"
root.insertBefore(record,exerciseList[0])
const solved=new Set()
function updateProgress(){
  record.textContent=solved.size+" of "+root.querySelectorAll(".variant").length+" examples checked correctly on this page."
}
function button(label,cls){
 const result=document.createElement("button")
 result.type="button"
 result.className=cls
 result.textContent=label
 return result
}
exerciseList.forEach((container,j)=>{
 const variants=Array.from(container.querySelectorAll(".variant"))
 let current=0
 const next=button("Try different values","switch")
 const position=document.createElement("span")
 const toolbar=document.createElement("div")
 toolbar.className="toolbar"
 toolbar.append(position,next)
 function activate(i,focus){
    current=i
    variants.forEach((v,k)=>{v.hidden=k!==current})
    position.textContent="Example "+(i+1)+" of "+variants.length
    if(focus)variants[i].querySelector("input").focus()
 }
 variants.forEach((variant,k)=>{
   const item=JSON.parse(variant.dataset.question)
   const key="exercise-"+j+"-"+k
   const form=document.createElement("form")
   const prompt=variant.querySelector("p")
   prompt.id=key+"-prompt"
   const label=document.createElement("label")
   label.textContent="Answer ("+item.unit+")"
   label.htmlFor=key
   const input=document.createElement("input")
   input.type="text"
   input.id=key
   input.autocomplete="off"
   input.spellcheck=false
   input.setAttribute("aria-describedby",prompt.id+" "+key+"-status")
   const check=button("Check","check")
   check.type="submit"
   const hint=button("Hint","hint")
   const result=document.createElement("div")
   result.id=key+"-status"
   result.setAttribute("role","status")
   function report(text,status){
     result.className="feedback "+status
     result.textContent=text
     input.setAttribute("aria-invalid",status==="retry"?"true":"false")
   }
   hint.addEventListener("click",()=>report(item.hint,"tip"))
   input.addEventListener("input",()=>report("",""))
   form.addEventListener("submit",event=>{
     event.preventDefault()
     let s=input.value.trim().replaceAll("−","-")
     if(item.unit==="%"&&s.endsWith("%"))s=s.slice(0,-1).trim()
     if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)||!Number.isFinite(Number(s))){
       report("Enter a number in "+item.unit+". Use a decimal point and keep any minus sign.","retry")
       return
     }
     const value=Number(s),match=x=>Math.abs(value-x)<=.0000500001
     if(match(item.value)){
       solved.add(key)
       updateProgress()
       report("Correct. Open the explanation to compare your steps, or try another example.","ok")
       return
     }
     const mistake=item.errors.find(([candidate])=>match(candidate))
     report(mistake?mistake[1]:"Check the value and units. "+item.hint,"retry")
   })
   form.append(label,input,check,hint)
   variant.insertBefore(form,variant.querySelector("details"))
   form.after(result)
 })
 next.addEventListener("click",()=>activate((current+1)%variants.length,true))
 container.append(toolbar)
 activate(0,false)
})
updateProgress()
})()
