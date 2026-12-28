(() => {
"use strict"
const make=(tag,txt,cls)=>{
 const el=document.createElement(tag)
 if(txt!==undefined)el.textContent=txt
 if(cls)el.className=cls
 return el
}
document.querySelectorAll(".case").forEach(section=>{
 const target=section.querySelector(".try")
 const rows=Array.from(section.querySelectorAll("tbody tr"),r=>Array.from(r.cells,c=>c.textContent))
 const get=key=>target.dataset[key]
 const select=make("select")
 const id=section.id
 select.id="direction-"+id
 const label=make("label","Comparison direction")
 label.htmlFor=select.id
 select.add(new Option(get("start")+" → "+get("end"),"forward"))
 select.add(new Option(get("end")+" → "+get("start"),"reverse"))
 const instructions=make("p","Enter the signed percentage change for each row. Round to two decimals. A decrease needs a minus sign. Inputs stay on this page.")
 const form=make("form")
 const submit=make("button","Check changes")
 submit.type="submit"
 const status=make("div",undefined,"results")
 status.setAttribute("role","status")
 const fields=rows.map(([name],i)=>{
    const group=make("div",undefined,"pair")
    const input=make("input")
    input.type="text"
    input.id=id+"-answer-"+i
    input.autocomplete="off"
    input.spellcheck=false
    const label=make("label",name+" (%)")
    label.htmlFor=input.id
    const hint=make("span",undefined,"direction")
    hint.id=id+"-read-"+i
    const feedback=make("p",undefined,"explain")
    feedback.id=id+"-response-"+i
    input.setAttribute("aria-describedby",hint.id+" "+feedback.id)
    group.append(label,hint,input,feedback)
    form.append(group)
    return {input,hint,feedback}
 })
 function ordered(i){
    const [,a,b]=rows[i]
    return select.value==="reverse"?[b,a]:[a,b]
 }
 function clear(){
    status.textContent=""
    for(const {input,feedback} of fields){
        feedback.textContent=""
        input.removeAttribute("aria-invalid")
    }
 }
 function reset(){
    clear()
    fields.forEach(({input,hint},i)=>{
       const [a,b]=ordered(i)
       input.value=""
       hint.textContent="Start "+a+" · End "+b
    })
 }
 function check(e){
    e.preventDefault()
    clear()
    let score=0
    const messages=[]
    fields.forEach(({input,feedback},i)=>{
       const [a,b]=ordered(i).map(Number)
       const expected=100*(b-a)/a
       const raw=input.value.replaceAll("−","-").trim().replace(/%$/,"").trim()
       const n=Number(raw)
       const close=v=>Math.abs(n-v)<=.005000001
       let error=""
       if(!/^[+-]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)$/.test(raw)||!Number.isFinite(n)){
          error="Enter a signed decimal percentage."
       }else if(close(expected)){
          score++
       }else if(close(-expected)){
          error="Check the sign. Subtract the start value from the end value."
       }else if(close(100*(b-a)/b)){
          error="Use the starting value as the denominator."
       }else if(close(100*(a-b)/b)){
          error="That is the reverse comparison. Check the selected direction."
       }else if(close(expected/100)){
          error="Convert the ratio to a percentage by multiplying by 100."
       }else if(close(b-a)){
          error="That is close to the absolute change. Divide by the start, then multiply by 100."
       }else{
          error="Compute 100 × (end − start) / start using unrounded values."
       }
       input.setAttribute("aria-invalid",String(!!error))
       feedback.textContent=error||"Correct. The error "+(b<a?"decreases":"increases")+" by "+Math.abs(expected).toFixed(2)+"%."
       if(error)messages.push(rows[i][0]+" · "+error)
    })
    status.textContent=score+" of 2 correct. "+(score===2?"Switch the direction. What changes besides the sign?":"Review the feedback beside each response.")
    if(messages.length){
       const sr=make("span"," "+messages.join(" "),"screen-only")
       status.append(sr)
    }
 }
 form.addEventListener("submit",check)
 form.addEventListener("input",clear)
 select.addEventListener("change",reset)
 form.append(submit)
 target.append(label,select,instructions,form,status)
 reset()
})
})()
