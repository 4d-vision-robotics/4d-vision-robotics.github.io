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
// Enhance the same static questions and scalar values shown to offline readers.
document.querySelectorAll("#controls .reading-contrast").forEach(card=>{
 const values=Array.from(card.querySelectorAll(".score-bars strong"),e=>e.textContent)
 const pairs=[[0,1],[2,1],[0,2],null]
 const labels=["A → B","C → B","A → C","Insufficient evidence"]
 const format=x=>(x>0?"+":"")+x.toFixed(2).replace("-","−")+"%"
 card.querySelectorAll(".prompt").forEach(prompt=>{
    const group=make("div",undefined,"picks")
    group.setAttribute("role","group")
    group.setAttribute("aria-labelledby",prompt.querySelector("p").id)
    const feedback=make("p",undefined,"judgment")
    feedback.setAttribute("role","status")
    const expected=Number(prompt.dataset.answer)
    const buttons=labels.map((label,i)=>{
        const b=make("button",label)
        b.type="button"
        b.setAttribute("aria-pressed","false")
        if(i<3)b.setAttribute("aria-label",label.replace("→","to"))
        b.addEventListener("click",()=>{
            buttons.forEach(el=>el.setAttribute("aria-pressed",String(el===b)))
            const result=i===expected?"Supported choice. ":"Try again. "
            if(!pairs[i]){
                feedback.textContent=result+(i===expected?
                    "Name a measurement or condition that would make the claim testable. ":
                    "A pair here matches the question. Identify the baseline first. ")
            }else{
                const [a,z]=pairs[i]
                const start=values[a],end=values[z]
                const change=100*(Number(end)-Number(start))/Number(start)
                const msg=i===expected?"Explain what changed and what stayed fixed.":
                    expected===3?"The arithmetic is valid. Does this column contain the requested evidence?":
                    "Check which row represents the starting condition and which change the question asks for."
                feedback.textContent=result+start+" → "+end+" gives "+format(change)+". "+msg
            }
        })
        group.append(b)
        return b
    })
    prompt.querySelector("details").before(group,feedback)
 })
})

const hypothetical=document.getElementById("run-d")
if(hypothetical){
    const numbers=Array.from(document.querySelectorAll("#controls-memory .score-bars strong"),v=>Math.round(1000*Number(v.textContent)))
    const [a,b,c]=numbers
    const fixed=n=>(n/1000).toFixed(3).replace("-","−")
    const signed=n=>(n>0?"+":"")+fixed(n)
    const point=id=>document.getElementById(id)
    function fourth(){
        const d=Number(hypothetical.value)
        const interaction=(b-c)-(a-d)
        const y=274-d
        point("no-ttt").setAttribute("d","M70 "+y+"L251 "+(274-a))
        point("d-dot").setAttribute("cy",y)
        point("d-label").setAttribute("y",y-9)
        point("d-label").textContent="D "+fixed(d)
        hypothetical.setAttribute("aria-valuetext",fixed(d)+" hypothetical ATE")
        point("interaction-report").textContent="D = "+fixed(d)+". Change without test-time training "+signed(a-d)+
           ". Change with it "+signed(b-c)+". Interaction "+signed(interaction)+". "+
           (interaction===0?"Parallel lines. Both changes are equal.":interaction<0?
             "A larger reduction with test-time training.":"A smaller reduction with test-time training.")
    }
    hypothetical.addEventListener("input",fourth)
    fourth()
    hypothetical.closest(".vary-d").hidden=false
}

const guide=document.getElementById("sources")
if(guide){
    const search=document.getElementById("source-query")
    const summary=document.getElementById("source-count")
    const clear=document.getElementById("clear-query")
    const normalize=s=>s.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()
    const groups=Array.from(guide.querySelectorAll("details"),group=>({
        group,count:group.querySelector("summary span"),
        items:Array.from(group.querySelectorAll("li"),row=>[row,normalize(row.textContent)])
    }))
    let previous=null
    function filter(){
        const query=normalize(search.value)
        const words=query?query.split(" "):[]
        if(query&&!previous)previous=groups.map(({group})=>group.open)
        let total=0
        groups.forEach(({group,count,items},i)=>{
            let matches=0
            items.forEach(([row,haystack])=>{
                row.hidden=!words.every(word=>haystack.includes(word))
                if(!row.hidden)matches++
            })
            count.textContent="("+matches+")"
            group.hidden=matches===0
            if(query)group.open=matches>0
            else if(previous)group.open=previous[i]
            total+=matches
        })
        if(!query)previous=null
        summary.textContent=total?total+(total===1?" source":" sources")+" shown in the guide.":
           "No matches. Try a shorter name, a topic or an article number."
    }
    search.addEventListener("input",filter)
    clear.addEventListener("click",()=>{search.value="";filter();search.focus()})
    guide.querySelector(".source-filter").hidden=false
    filter()
}

})()
