import {backdrop} from './backdrop.js'
import {playback} from './playback.js'
import {screening,projectorSound} from './screening.js'
import still from './umbra.png'
import {audience,details} from './cinema-details.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

import {seats} from './seats.js'
const screenY=3.78
function artwork(){
 const c=document.createElement('canvas')
 c.width=1800;c.height=800
 const g=c.getContext('2d')
 let seed=459
 const random=()=> (seed=seed*16807%2147483647)/2147483647
 const sky=g.createLinearGradient(0,0,0,800)
 ;['#161930','#7f3545','#ef6744','#ffb75c','#692533'].forEach((v,i)=>sky.addColorStop(i/4,v))
 g.fillStyle=sky;g.fillRect(0,0,1800,800)
 for(let i=0;i<450;i++){
  g.fillStyle='rgba(255,238,207,'+random()*.65+')'
  g.fillRect(random()*1800,random()*335,random()*3,1.6)
 }
 const halo=g.createRadialGradient(900,342,200,900,342,500)
 halo.addColorStop(0,'#ffe086');halo.addColorStop(.04,'#ff913f');halo.addColorStop(.34,'#fe6e2299');halo.addColorStop(1,'#ff421100')
 g.fillStyle=halo;g.fillRect(0,0,1800,800)
 g.fillStyle='#ffeec3';g.beginPath();g.arc(900,342,207,0,Math.PI*2);g.fill()
 g.fillStyle='#321727';g.beginPath();g.arc(900,336,201,0,Math.PI*2);g.fill()
 for(let j=0;j<6;j++){
  const shade=['#db6151','#b84438','#87303a','#521b2c','#2d1525','#160f1e'][j]
  g.beginPath();g.moveTo(0,800)
  let h=0
  for(let x=0;x<=1800;x+=3){
   h=h*.975+(random()-.5)*14
   const y=515+j*51-Math.pow(Math.abs(x-900)/900,1.36)*(226+j*30)+h+32*Math.sin(x/67+j*5)+15*Math.sin(x/24)
   g.lineTo(x,y)
  }
  g.lineTo(1800,800);g.fillStyle=shade;g.fill()
 }
 g.fillStyle='#130d18';g.beginPath();g.moveTo(760,800);g.lineTo(847,716);g.lineTo(955,699);g.lineTo(1060,800);g.fill()
 g.beginPath();g.arc(900,622,9,0,7);g.fill()
 g.beginPath();g.moveTo(889,633);g.lineTo(912,631);g.lineTo(921,689);g.lineTo(877,688);g.fill()
 g.fillRect(889,677,7,38);g.fillRect(904,677,7,38)
 g.fillStyle='#fff2d9';g.textAlign='center';g.font='500 78px Georgia';g.fillText('U M B R A',900,360)
 g.font='16px Arial';g.fillText('A   F I L M   I N   7 0 m m',900,410)
 for(let i=0;i<65000;i++){g.fillStyle=random()>.5?'#ffdfaf10':'#190a1415';g.fillRect(random()*1800,random()*800,2,2)}
 return c
}

export function cinema(world){
 const art=artwork()
 document.querySelector('#poster').style.backgroundImage='url('+art.toDataURL('image/jpeg',.9)+')'
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(62,1,.045,60)
 const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'low-power'})
 world.append(renderer.domElement)
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.8))
 scene.background=new T.Color(0x160e16)
 const light=new T.HemisphereLight(0xffe5de,0x543d5e,.54)
 scene.add(light)
 const key=new T.DirectionalLight(0xffbf90,1.04)
 key.position.set(-3,8,-7);scene.add(key)
 const rim=new T.DirectionalLight(0x939be6,.25)
 rim.position.set(2,6,8);scene.add(rim)
 function bulb(x,y,z,tint,power,range){
  const l=new T.PointLight(tint,power,range,1.7)
  l.position.set(x,y,z);scene.add(l)
 }
 bulb(0,4,1,0xffc399,36,15)
 for(const x of [-7,7])for(const z of [4,11,17])bulb(x,4,z,0xff873a,4,5)
 const fabric=details(scene,seats)
 const batches=new Map()
 function piece(w,h,d,color,x,y,z,r=0,lit=false,rx=0,ry=0){
  const k=[w,h,d,color,r,lit].join()
  if(!batches.has(k))batches.set(k,{geo:r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),mat:lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.86,map:r>.045?fabric:null}),items:[]})
  const transform=new T.Object3D()
  transform.position.set(x,y,z)
  transform.rotation.set(rx,ry,0);transform.updateMatrix()
  batches.get(k).items.push(transform.matrix)
 }
 piece(17,9,.25,0x161119,0,4.4,-.42)
 piece(17,.3,20,0x201b23,0,8.9,9)
 piece(17,.28,20,0x241a22,0,-.18,9)
 piece(17,9,.3,0x1f1b26,0,4.4,18)
 piece(13.48,6.14,.2,0x08080a,0,screenY,-.12)
 let loaded=0
 function ready(){
  if(++loaded===2){world.dataset.loaded='true';render()}
 }
 const action=new T.Scene()
 const draw=backdrop(renderer,scene,action,camera)
 const viewers=audience(action,seats,ready)
 const image=new T.TextureLoader().load(still,ready)
 image.colorSpace=T.SRGBColorSpace
 image.anisotropy=4
 const film=screening(renderer,image)
 let seconds=2,turn=0,settle
 const screen=new T.Mesh(new T.PlaneGeometry(13,13*8/18),film.material)
 screen.position.set(0,screenY,0);action.add(screen)
 const screenBounds=new T.Box3().setFromObject(screen)
 const frustum=new T.Frustum(),projection=new T.Matrix4()
 // Diffuse spill around the black screen masking.
 const halo=new T.Mesh(new T.PlaneGeometry(16.7,8.8),new T.ShaderMaterial({
  uniforms:{intensity:{value:1}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`uniform float intensity;varying vec2 v;void main(){
   vec2 p=(v-.5)*vec2(16.7,8.8);
   float d=length(max(abs(p)-vec2(6.65,2.97),vec2(0.)));
   vec3 tint=mix(vec3(.22,.31,.51),vec3(.82,.42,.17),smoothstep(-1.,1.,p.y));
   gl_FragColor=vec4(tint,intensity*.31*exp(-2.35*d));
  }`
 }))
 halo.position.set(0,screenY,-.23);action.add(halo)
 for(let j=0;j<9;j++){
  piece(16,.12,.1,0x0d0d13,0,8.68,1+j*2)
  for(const x of [-4,-2,0,2,4])piece(.032,.12,1.93,0x100e17,x,8.7,2+j*2)
 }
 for(let j=0;j<5;j++)piece(1.05,.13,.19,0x14131a,(j-2)*2.45,.42,.02)
 piece(2.2,.52,.1,0x070611,0,6.24,17.7)
 piece(.3,.18,.12,0xf8eddc,0,6.24,17.6,0,true)
 for(const side of [-1,1]){
  piece(.2,9,19,0x1e1720,side*8.3,4.4,9)
  for(let i=0;i<23;i++){
   const x=side*(6.83+i*.063)
   piece(.09,8,.19,0x42151f,x,4,.06+Math.cos(i*.8)*.075,.038)
  }
  for(let i=0;i<12;i++){
   const z=i*1.5+.75
   piece(.19,7.7,1.45,i%2?0x32212a:0x271d29,side*8.11,4.25,z,.08)
   piece(.12,5.2,.13,0x100d12,side*7.95,5.5,z)
   if(i%2){
    piece(.04,1.32,.036,0xe89b59,side*7.87,4.25,z,0,true)
    piece(.37,.72,.5,0x100f14,side*7.75,6.2,z,.05,false,0,side*.1)
    piece(.07,.035,1.44,0x8c4b24,side*7.91,2.9,z,0,true)
   }
   piece(.06,.07,1.5,0x603324,side*7.9,8.15,z,0,true)
   piece(.5,.1,1.4,0x271b20,side*6.15,8.65,z)
   if(i%2)piece(.19,.035,.19,0x8d6b58,side*6.15,8.575,z,.01,true)
  }
  for(let i=0;i<10;i++){
   const {y,z}=seats[i*16]
   for(const x of [3.65,7.55]){
    piece(.88,.155,.56,0x2b1d24,x*side,y-.185,z-.85)
    piece(.83,.025,.034,0xffad58,x*side,y-.115,z-1.11,0,true)
    piece(.83,.025,.034,0xe99d53,x*side,y+.01,z-.55,0,true)
   }
  }
 }
 for(let i=0;i<10;i++){
  const {y,z}=seats[i*16]
  piece(16.5,.3,1.16,0x211820,0,y-.15,z)
 }
 for(const s of seats){
  const {x,y,z}=s
  piece(.57,.39,.51,0x0c0a10,x,y+.21,z+.05,.05)
  piece(.635,.155,.58,0x7b1322,x,y+.445,z-.055,.069)
  piece(.702,.876,.172,0x34131d,x,y+.766,z+.305,.083,false,.108)
  piece(.68,.84,.205,0x861d30,x,y+.79,z+.261,.094,false,.108)
  piece(.649,.338,.215,0x962338,x,y+1.045,z+.298,.1,false,.105)
  piece(.554,.011,.019,0x581224,x,y+.95,z+.403,.004)
  for(const side of [-1,1]){
   piece(.092,.32,.52,0x181419,x+side*.348,y+.47,z-.02,.032)
   piece(.104,.065,.597,0x331922,x+side*.348,y+.649,z-.03,.03)
  }
 }
 for(const {geo,mat,items} of batches.values()){
  const mesh=new T.InstancedMesh(geo,mat,items.length)
  items.forEach((m,i)=>mesh.setMatrixAt(i,m));scene.add(mesh)
 }
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
 let active=seats[87],reference=null,yaw=0,pitch=0,zoom=1
 function view(seat,y,w,h){
  camera.aspect=w/h
  camera.fov=clamp(2*Math.atan(1.04/camera.aspect)*180/Math.PI,42,87)
  camera.zoom=zoom
  camera.updateProjectionMatrix()
  const angle=Math.atan2(screenY-seat.y-1.17,Math.hypot(seat.x,seat.z))-.032
  camera.position.set(seat.x,seat.y+1.17,seat.z)
  camera.rotation.set(clamp(angle+pitch,-1.36,1.36),Math.atan2(seat.x,seat.z)+yaw,0,'YXZ')
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  film.project(seconds,frustum.intersectsBox(screenBounds))
  // Setting a render target floors fractional viewport dimensions. Restore
  // the pane after projecting so film frames use the same rounding throughout.
  renderer.setViewport(0,y,w,h)
  renderer.setScissor(0,y,w,h)
  halo.material.uniforms.intensity.value=film.material.color.r*(seconds%18<9?1:.48)
  viewers(camera,seconds,film.material.color.r)
  const key=[seat.x,seat.y,seat.z,zoom,w,h,Boolean(turn)].join('/')
  draw(y===0?0:1,key,w,h,turn)
 }
 function render(){
  const {clientWidth:w,clientHeight:h}=world
  if(!w||!h||loaded<2)return
  renderer.setScissorTest(true)
  if(reference&&active!==reference){
   const half=Math.floor(h/2)
   view(reference,half,w,h-half)
   view(active,0,w,half)
  }else view(travel??active,0,w,h)
  const label=document.querySelector('#factor'),text=+zoom.toFixed(2)+'×'
  if(label.textContent!==text)label.textContent=text
 }
 document.querySelector('#audience').onchange=render
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let frame=0,travel=null
 function cancel(){cancelAnimationFrame(frame);travel=null}
 function home(){
  cancel()
  yaw=0;pitch=0;zoom=1;render()
 }
 function change(dx,dy){
  cancel()
  turn=dx||turn||1
  clearTimeout(settle)
  settle=setTimeout(()=>{turn=0;if(!playing())render()},180)
  yaw+=dx/zoom;pitch=clamp(pitch+dy/zoom,-1.2,1.25)
  if(!playing())render()
 }
 function magnify(n){cancel();zoom=clamp(zoom+n,.75,2);render()}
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
 const playing=playback(renderer,world,dt=>{
  if(loaded<2||travel)return
  seconds+=dt
  render()
 },projectorSound())
 new ResizeObserver(()=>{renderer.setSize(world.clientWidth,world.clientHeight,false);render()}).observe(world)
 return (seat,pinned)=>{
  const start=travel??active
  cancel()
  active=seat;reference=pinned
  if(pinned||start===seat||reduced.matches||Math.abs(start.z-seat.z)>1.17||Math.abs(start.x-seat.x)>2)return home()
  const begin=performance.now()
  yaw=pitch=0;zoom=1
  function move(now){
   const k=clamp((now-begin)/320,0,1),u=k*k*(3-2*k)
   travel={x:start.x+(seat.x-start.x)*u,y:start.y+(seat.y-start.y)*u+.28*Math.sin(Math.PI*u),z:start.z+(seat.z-start.z)*u}
   if(k===1)travel=null
   render()
   if(travel)frame=requestAnimationFrame(move)
  }
  frame=requestAnimationFrame(move)
 }
}
