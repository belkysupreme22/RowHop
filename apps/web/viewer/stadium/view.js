import { position, first, blocks } from '../../../../packages/domain/src/stadium.ts'

const world = document.querySelector('#world')
const label = document.querySelector('#label')
const pinned = document.querySelector('#pinned')
let active = first
let reference
let render

function find(id) {
  if (typeof id !== 'string') return
  const [section,row,seat] = id.split('-').map(Number)
  const block = blocks.find(b => b.block === section)
  if (!block || !(seat >= 1 && seat <= block.counts[row-1])) return
  return position(block.s,block.tier,row-1,seat-1)
}

// Project the exact eye location onto a plan when WebGL is unavailable.
function plan() {
  world.innerHTML = `<svg viewBox="-105 -82 210 164" aria-label="Top view of the pitch">
  <g fill="none" stroke="#b5d9bc" stroke-width="1.2">
    <rect x="-52" y="-33" width="104" height="66" fill="#387149"/>
    <circle r="10"/><path d="M0 -33V33 M-52 -18h15v36h-15 M52 -18h-15v36h15"/>
    <path stroke="#ffd644" stroke-dasharray="3 3" d="M0 0L${active.x} ${active.z}"/>
  </g>
  <circle cx="${active.x}" cy="${active.z}" r="5" fill="#ffd644"/>
  ${reference?`<circle cx="${reference.x}" cy="${reference.z}" r="4" fill="white"/>`:''}</svg>
  <p>Seat diagram · 3D unavailable</p>`
}
function fallback() {
  if(world.dataset.fallback)return
  if(document.querySelector('#motion').getAttribute('aria-label')==='Pause match')document.querySelector('#motion').click()
  world.dataset.fallback='plan'
  document.querySelector('nav').hidden=true
  pinned.hidden=label.hidden=true
  render=plan
  plan()
}
function update(){
  label.textContent=active.id
  pinned.textContent=reference?.id??''
  pinned.hidden=!reference||Boolean(world.dataset.fallback)
  render?.(active,reference)
}
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='seat')return
  const seat=find(event.data.seat)
  if(!seat)return
  const next=event.data.reference!==seat.id?find(event.data.reference):undefined
  if(active.id===seat.id && reference?.id===next?.id)return
  active=seat
  reference=next
  update()
})
async function init(){
  if(navigator.connection?.saveData||!window.WebGL2RenderingContext)return fallback()
  try {
    const {stadium}=await import('./scene.js')
    render=stadium(world,fallback)
    world.querySelector("canvas").addEventListener("webglcontextlost",fallback)
    update()
  }catch{fallback()}
}
init()
