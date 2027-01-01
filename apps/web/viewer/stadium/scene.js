import {visibility} from '../visible.js'
import {ambience} from './ambience.js'
import {backdrop} from '../backdrop.js'
import * as T from 'three'
import {pitch as turf,sky,texture} from './pitch.js'
import {first} from '../../../../packages/domain/src/stadium.ts'
import {buildStands} from './stands.js'

import {portraits,crowdMotion} from './spectators.js'

import {athletes} from './athletes.js'
import {playback} from '../playback.js'

export function stadium(world,failed){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.065,340)
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'})

 world.append(renderer.domElement)
 scene.background=sky()
 scene.fog=new T.FogExp2(0xc2cddb,.00245)
 scene.add(new T.HemisphereLight(0xebf3ff,0xb5a599,1.64))
 const sun=new T.DirectionalLight(0xffe0b6,2.21)
 sun.position.set(-29,24,-23);scene.add(sun)
 const action=new T.Scene()
 action.fog=scene.fog
 action.add(scene.children[0].clone(),sun.clone())
 // Each comparison pane owns its own portrait batches. Allow room for
 // leaning and standing during the goal celebration between cache refreshes.
 const crowd=new T.Scene()
 crowd.fog=scene.fog
 const select=visibility(.55)
 const draw=backdrop(renderer,scene,action,camera,view=>select(crowd,view))
 action.add(crowd)
 const groups=new Map(),obj=new T.Object3D(),up=new T.Vector3(0,1,0)
 const shapes={box:new T.BoxGeometry(),rod:new T.CylinderGeometry(.5,.5,1,7)}
 function push(type,color,lit){
  obj.updateMatrix()
  const k=type+lit
  if(!groups.has(k))groups.set(k,{type,lit,layers:[]})
  groups.get(k).layers.push([obj.matrix.clone(),new T.Color(color)])
 }
 function block(x,y,z,w,h,d,color,lit=false){
  obj.rotation.set(0,0,0);obj.scale.set(w,h,d);obj.position.set(x,y,z)
  push('box',color,lit)
 }
 function beam(a,b,r,color,lit=false){
  const start=new T.Vector3(...a),v=new T.Vector3(...b).sub(start)
  obj.position.copy(start).addScaledVector(v,.5)
  obj.scale.set(r,v.length(),r);obj.quaternion.setFromUnitVectors(up,v.normalize())
  push('rod',color,lit)
 }
 const ground=new T.Mesh(new T.PlaneGeometry(120,84),new T.MeshBasicMaterial({map:turf()}))
 ground.rotation.x=-Math.PI/2;scene.add(ground)

 block(0,-.17,0,210,.24,166,0x28343b)
 let loaded=0
 const sheets=portraits(()=>{
  if(++loaded===sheets.length){
   render()
   world.dataset.loaded='true'
   document.querySelector('#loading')?.remove()
  }
 },failed)
 const stands=buildStands(scene,beam,block,sheets,crowd)
 const board=texture(1024,340,(g,w,h)=>{
  g.fillStyle='#121f2d';g.fillRect(0,0,w,h)
  g.fillStyle='#ee5644';g.fillRect(0,0,34,h)
  g.fillStyle='#e4ebf4';g.fillRect(w-34,0,34,h)
  g.textAlign='center';g.fillStyle='#fafaf5'
  g.font='bold 85px Arial';g.fillText('CITY',190,195);g.fillText('UNITED',814,195)
  g.font='bold 146px Arial';g.fillText('1  0',512,203)
  g.fillStyle='#c1fb80';g.font='bold 66px monospace';g.fillText('62:14',512,309)
  g.font='bold 39px Arial';g.fillText('A D D I S    A R E N A',512,54)
 })
 for(const k of [-1,1]){
  block(k*87,21.66,0,.54,5.07,14.8,0x161d21)
  const m=new T.Mesh(new T.PlaneGeometry(14.5,4.81),new T.MeshBasicMaterial({map:board}))
  m.rotation.y=-k*Math.PI/2;m.position.set(k*86.69,21.66,0);action.add(m)
  for(const z of [-5,5])beam([87*k,23.8,z],[87*k,25.3,z],.27,0x373943)
 }
 const net=texture(256,256,g=>{
  g.strokeStyle='#edf1f4';g.lineWidth=2.5
  for(let i=0;i<256;i+=16){g.strokeRect(0,i,256,1);g.strokeRect(i,0,1,256)}
 })
 function meshNet(x,y,z,w,h,rx,ry){
  const map=net.clone();map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(w/2,h/2)
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,side:T.DoubleSide,transparent:true,opacity:.64,depthWrite:false}))
  m.position.set(x,y,z);m.rotation.set(rx,ry,0);action.add(m)
 }
 for(const k of [-1,1]){
  const x=k*52.5
  for(const j of [-1,1]){
   beam([x,0,j*3.66],[x,2.44,j*3.66],.12,0xffffff,true)
   beam([x+2*k,0,j*3.66],[x+2*k,2.44,j*3.66],.052,0xc9cdd1)
   beam([x,2.44,j*3.66],[x+2*k,2.44,j*3.66],.035,0xeeeeee)
   meshNet(x+k,1.22,j*3.66,2,2.44,0,0)
   beam([x,0,j*34],[x,1.58,j*34],.043,0xffffde)
   block(x+.21,1.44,j*34,.4,.29,.036,0xffbc17,true)
  }
  beam([x,2.44,-3.66],[x,2.44,3.66],.12,0xffffff,true)
  meshNet(x+2*k,1.22,0,7.32,2.44,0,Math.PI/2)
  meshNet(x+k,2.44,0,2,7.32,Math.PI/2,0)
 }

 const shadowMap=texture(128,128,g=>{
  const l=g.createRadialGradient(64,64,9,64,64,64)
  l.addColorStop(0,'#081823ce');l.addColorStop(1,'#04081500')
  g.fillStyle=l;g.fillRect(0,0,128,128)
 })
 const shadow=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false})
 const sound=ambience()
 const match=athletes(action,shadow)
 const react=crowdMotion(sheets)
 let seconds=8,clock=-1
 function advance(dt){
  seconds+=dt
  const ball=match(seconds)
  react(seconds,ball)
  sound.tick(seconds,ball)
  const stamp=Math.floor(seconds)+3726
  if(stamp===clock)return
  clock=stamp
  const g=board.image.getContext('2d')
  g.fillStyle='#121f2d';g.fillRect(330,234,364,100)
  g.fillStyle='#c1fb80';g.font='bold 66px monospace'
  g.fillText(Math.floor(stamp/60)+':'+String(stamp%60).padStart(2,'0'),512,309)
  board.needsUpdate=true
  world.dataset.clock=stamp
 }
 advance(0)
 for(const {type,lit,layers} of groups.values()){
  const m=new T.InstancedMesh(shapes[type],lit?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),layers.length)
  layers.forEach(([matrix,col],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,col)})
  scene.add(m)
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 let active=first,reference=null,yaw=0,pitch=0,zoom=1
 const eye=1.17
 let turn=0,settle
 function view(seat,y,w,h){
  renderer.setViewport(0,y,w,h)
  renderer.setScissor(0,y,w,h)
  camera.aspect=w/h
  camera.fov=clamp(2*Math.atan(1.18/camera.aspect)*180/Math.PI,44,86)
  camera.zoom=zoom
  camera.updateProjectionMatrix()
  const angle=Math.atan2(-seat.y-eye,Math.hypot(seat.x,seat.z))+.035
  camera.position.set(seat.x,seat.y+eye,seat.z)
  camera.rotation.set(clamp(angle+pitch,-1.36,1.36),Math.atan2(seat.x,seat.z)+yaw,0,'YXZ')
  stands.update(seat,y===0?0:1)
  const key=[seat.id,Boolean(turn),zoom,eye,w,h,document.querySelector('#crowd').checked].join('/')
  draw(y===0?0:1,key,w,h,turn)
 }
 function render(){
  const {clientWidth:w,clientHeight:h}=world
  if(!w||!h)return
  renderer.setScissorTest(true)
  if(reference&&active!==reference){
   const half=Math.floor(h/2)
   view(reference,half,w,h-half)
   view(active,0,w,half)
  }else view(active,0,w,h)
  const factor=document.querySelector('#factor'),value=+zoom.toFixed(2)+'×'
  if(factor.textContent!==value)factor.textContent=value
 }
 function home(){
  clearTimeout(settle);turn=0
  yaw=0;pitch=0;zoom=1;render()
 }
 function change(dx,dy){
  turn=dx||turn||1
  clearTimeout(settle)
  settle=setTimeout(()=>{turn=0;refresh()},190)
  yaw+=dx/zoom;pitch=clamp(pitch+dy/zoom,-1.2,1.25);refresh()
 }
 function magnify(n){zoom=clamp(zoom+n,.75,3);render()}

 document.querySelector('#crowd').onchange=e=>{stands.toggle(e.target.checked);render()}
 let queued=false
 function refresh(){if(!playing()&&!queued){queued=true;requestAnimationFrame(()=>{queued=false;render()})}}
 const points=new Map()
 const span=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 world.onpointerdown=e=>{world.setPointerCapture(e.pointerId);points.set(e.pointerId,e)}
 world.onlostpointercapture=e=>points.delete(e.pointerId)
 world.onpointermove=e=>{
  const old=points.get(e.pointerId)
  if(!old)return
  const distance=points.size===2?span():0
  points.set(e.pointerId,e)
  if(distance)magnify((span()-distance)/220)
  else change((e.x-old.x)*2/world.clientWidth,(e.y-old.y)*1.5/world.clientHeight)
 }
 world.onkeydown=e=>{
  const d={ArrowLeft:[.13,0],ArrowRight:[-.13,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key]
  if(d){e.preventDefault();change(...d)}
 }
 document.querySelector('#center').onclick=home
 document.querySelector('#minus').onclick=()=>magnify(-.25)
 document.querySelector('#plus').onclick=()=>magnify(.25)
 const playing=playback(renderer,world,dt=>{advance(dt);render()},sound.running)
 new ResizeObserver(()=>{renderer.setSize(world.clientWidth,world.clientHeight,false);render()}).observe(world)
 return (seat,pinned)=>{
  active=seat;reference=pinned
  home()
 }
}
