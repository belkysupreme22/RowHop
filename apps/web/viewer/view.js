import {cinema} from './auditorium.js'
import {seats} from './seats.js'
const world=document.querySelector('#world')
const label=document.querySelector('#label')
const pinned=document.querySelector('#pinned')
function fallback(){
 world.textContent='3D unavailable · You can still choose a seat.'
 document.querySelector('nav').hidden=true
}
try{
 const show=cinema(world)
 world.querySelector("canvas").addEventListener("webglcontextlost",fallback)
 function update({seat,reference,sold=[]}){
 const active=seats.find(s=>s.id===seat)
 if(!active)return
 const other=seats.find(s=>s.id===reference&&s!==active)
 for(const s of seats)s.occupied=sold.includes(s.id)
 label.textContent=active.id
 pinned.textContent=other?.id??''
 pinned.hidden=!other
 show(active,other)
 }
 window.addEventListener('message',event=>{
 if(event.origin===location.origin&&event.source===parent&&event.data?.type==="seat")update(event.data)
 })
 update({seat:"F8"})
}catch{fallback()}
