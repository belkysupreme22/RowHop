import {spectators} from './spectators.js'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {edge,radius,floor,corner,capacity,position,sections,rows} from '../../../../packages/domain/src/stadium.ts'
import {rng,texture} from './pitch.js'

const palette=['#172130','#fcf5e4','#164239','#bc332b','#185c47','#f4b443','#2c3349','#28616f','#c5c6cb','#2b1b22','#215c46','#902e28']
const skins=['#794635','#9f6351','#5a362c','#613729','#b67955','#d69d78']
function crowdTexture(populated){
 const rnd=rng(106),pick=a=>a[Math.floor(rnd()*a.length)]
 return texture(2048,512,g=>{
  for(let r=0;r<8;r++)for(let j=0;j<64;j++){
   g.save()
   g.translate(j*32+16,r*64+64)
   g.fillStyle='#092425';g.fillRect(-15,-35,30,35)
   g.fillStyle=rnd()<.4?'#12746b':'#205857'
   g.beginPath();g.roundRect(-15,-39,30,31,5);g.fill()
   if(populated&&rnd()>.065){
    g.translate(rnd()*4-2,3+rnd()*6)
    const skin=pick(skins),shirt=pick(palette)
    g.fillStyle=shirt;g.beginPath();g.roundRect(-14,-44,28,39,8);g.fill()
    g.fillStyle='#0004';g.fillRect(-11,-24,22,24)
    g.fillStyle=skin;g.fillRect(-4,-46,8,6)
    g.beginPath();g.ellipse(0,-50,6.3,8,0,0,6.29);g.fill()
    g.fillStyle=rnd()<.93?'#1b1618':shirt;g.beginPath();g.ellipse(0,-54,7,5,0,0,6.29);g.fill()
    g.fillStyle='#f5efe060';g.fillRect(-7,-40,14,2)
   }
   g.restore()
  }
 })
}
function strip(text,bg,fg){
 return texture(1024,64,g=>{
  g.fillStyle=bg;g.fillRect(0,0,1024,64)
  g.font='bold 38px Arial';g.textAlign='center';g.fillStyle=fg;g.fillText(text,512,46)
  for(let i=0;i<64;i+=3){g.fillStyle='#0e0e121e';g.fillRect(0,i,1024,1)}
 })
}
export function buildStands(scene,beam,block,sheets,action){
 const fans=[],banks=[]
 const full=crowdTexture(true),empty=crowdTexture(false)
 const mats=[strip('◆    ADDIS    /    MATCHDAY     ◆     ADDIS    /    MATCHDAY','#12453f','#d9f4bd'),strip('A D D I S      •      A R E N A                     2 0 2 7','#172332','#f4f1e8'),strip('PLAY   TOGETHER     /     PLAY   TOGETHER','#e2e7d9','#142f35')]
 const V=(s,t,d,y)=>{const [x,z]=edge(s,t,d);return [x,y,z]}
 const signMat=mats.map(map=>new T.MeshBasicMaterial({map,side:T.DoubleSide}))
 const wall=new T.MeshLambertMaterial({color:0x493f41,side:T.DoubleSide})
 const concrete=new T.MeshLambertMaterial({color:0x70696a,side:T.DoubleSide})
 const roof=new T.MeshLambertMaterial({color:0x58616c,side:T.DoubleSide})
 const back=new T.MeshLambertMaterial({color:0x181e28,side:T.DoubleSide})
 function surface(mat){
  const pos=[],uv=[],idx=[]
  return {add(a,b,c,d,u=0,v=0,U=1,W=1){
   const j=pos.length/3
   pos.push(...a,...b,...c,...d);uv.push(u,v,U,v,U,W,u,W)
   idx.push(j,j+1,j+2,j,j+2,j+3)
  },finish(){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setIndex(idx);geo.computeVertexNormals()
   const m=new T.Mesh(geo,mat);scene.add(m);return m
  }}
 }
 const concreteFaces=surface(concrete),canopy=surface(roof),walls=surface(wall),backs=surface(back),ad=signMat.map(surface)
 for(let s=0;s<sections;s++){
  const bend=corner(s),steps=bend?12:4
  for(let i=0;i<steps;i++){
   const a=i/steps,b=(i+1)/steps
   const run=(t,d,y)=>V(s,t,d,y)
   const panel=(mesh,d,y,D,Y)=>mesh.add(run(a,d,y),run(b,d,y),run(b,D,Y),run(a,D,Y))
   panel(canopy,17.5,26.8,41.5,24.5);panel(backs,40,17.5,40,24.8)
   panel(walls,10,.02,10,.98)
   panel(backs,6.72,.05,6.72,1.12)
   panel(walls,6.6,1.12,6.72,1.12)
   panel(backs,23.54,7.13,23.54,10.4)
   panel(backs,23.54,10.1,28,9.8)
   for(const [d,y] of [[6.6,.08],[23.48,8.53]]){
    const segment=bend?6:4,u=(i%segment)/segment
    ad[(s+Math.floor(i/segment)+(d>10?1:0))%3].add(run(a,d,y),run(b,d,y),run(b,d,y+1.03),run(a,d,y+1.03),u,0,u+1/segment,1)
   }
   for(const [d,y] of [[17.5,26.9],[17.5,25.9],[23.6,24.7],[32,23.7],[40,24.5],[23.58,8],[23.6,9.9]]){
    beam(run(a,d,y),run(b,d,y),.15,0x343c48)
   }
   beam(run(a,17.6,25.3),run(b,17.6,25.3),.19,0x101923)
   beam(run(a,17.6,25.12),run(b,17.6,25.12),.09,0xd4e7df,true)
   for(let j=0;j<5;j++){
    const t=a+(b-a)*j/5,next=t+(b-a)/5
    beam(run(t,17.5,25.93),run(next,17.5,26.9),.065,0x454c57)
    beam(run(t,17.5,26.9),run(next,17.5,25.93),.055,0x454c57)
    if(i%3!==2){
     const [x,y,z]=run(t,17.5,25.52)
     block(x,y,z,bend?.45:.79,.43,.34,0xfff8d8,true)
    }
   }
   const truss=[17.5,21.5,25.5,29.5,33.5,37.5,41.5]
   for(let j=0;j<6;j++){
    const d=truss[j],top=26.77-.095*(d-17.5)
    beam(run(a,d,top-1.35),run(a,d+4,top-1.73),.13,0x252e3a)
    beam(run(a,d,top),run(a,d+4,top-1.73),.09,0x333c47)
    beam(run(a,d,top-1.35),run(a,d+4,top-.38),.09,0x333c47)
   }
  }
  for(let tier=0;tier<2;tier++){
   const fanMat=new T.MeshBasicMaterial({map:full,alphaTest:.37,side:T.DoubleSide,color:tier?0xa9b4c2:0xd3cac2})
   fans.push(fanMat)
   const faces=surface(fanMat)
   for(let r=0;r<rows;r++){
    const d=radius(tier,r),y=floor(tier,r)
    const n=capacity(s,tier,r)
    const gap=bend?1/(Math.PI/2*d):.047
    const v=((s+r*3)%8)/8
    for(let i=0;i<steps;i++){
     const a=i/steps,b=(i+1)/steps
     const wide=(mesh,D,Y,E,Z)=>mesh.add(V(s,a,D,Y),V(s,b,D,Y),V(s,b,E,Z),V(s,a,E,Z))
     wide(concreteFaces,d-.42,y,d+.42,y)
     wide(walls,d-.42,y-.51,d-.42,y)
     const A=gap+a*(1-2*gap),B=gap+b*(1-2*gap)
     for(let j=0;j<2;j++){
      const x=A+(B-A)*j/2,X=x+(B-A)/2,p=(i+j*.5)/steps*n/64
      faces.add(V(s,x,d,y),V(s,X,d,y),V(s,X,d,y+1.54),V(s,x,d,y+1.54),p%1,v,p%1+n/128/steps,v+1/8)
     }
    }
    const [x,,z]=V(s,0,d-.37,y)
    block(x,y+.01,z,s===6||s===16||s===7||s===17||s===8||s===18?.11:1.32,.025,s>=6&&s<=8||s>=16&&s<=18?1.32:.11,0xe6b34b)
   }
   banks.push(faces.finish())
   // A rail across the front of each tier, and radial handrails on the stairs.
   const d=radius(tier,0)-.41,y=floor(tier,0)
   for(let j=0;j<12;j++){
    const a=j/12,b=(j+1)/12
    for(const h of [.56,1.04])beam(V(s,a,d,y+h),V(s,b,d,y+h),.045,0x6a7377)
    beam(V(s,a,d,y),V(s,a,d,y+1.04),.048,0x475159)
   }
   beam(V(s,0,d,y+1),V(s,0,d+15.1,floor(tier,17)+1.15),.055,0x737e87)
   for(let r=0;r<18;r+=3)beam(V(s,0,d+.84*r,floor(tier,r)),V(s,0,d+.84*r,floor(tier,r)+1),.05,0x637080)
  }
 }
 for(const mesh of [concreteFaces,walls,canopy,backs,...ad])mesh.finish()
 function detailedSections(seat){
  const ids=[seat.s]
  const n=capacity(seat.s,seat.tier,seat.r)
  if(seat.i<14)ids.push((seat.s+19)%20)
  if(n-seat.i<=14)ids.push((seat.s+1)%20)
  return ids
 }
 function nearby(){
  const local=[]
  const slot=(geo,material,max=6500)=>{
   const m=new T.InstancedMesh(geo,material??new T.MeshLambertMaterial(),max)
   m.frustumCulled=false
   const layer=sheets.includes(material)?action:scene
   layer.add(m);local.push(m);return m
  }
  const backrest=slot(new RoundedBoxGeometry(.483,.48,.074,1,.036))
  const pad=slot(new RoundedBoxGeometry(.481,.082,.44,1,.035))
  const base=slot(new T.BoxGeometry(.11,.42,.135))
  const human=spectators(slot,sheets)
  const torso=slot(new T.SphereGeometry(1,5,3)),head=slot(new T.SphereGeometry(1,5,4)),hair=slot(new T.SphereGeometry(1,5,3))
  const distant=slot(new T.BoxGeometry(.48,.485,.09))
  const seatBase=slot(new T.BoxGeometry(.48,.09,.45))
  const dummy=new T.Object3D(),c=new T.Color()
  let dirty=true,previous
  const place=(m,x,y,z,rx,ry,sx,sy,sz,color)=>{
   dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,0,'YXZ');dummy.scale.set(sx,sy,sz);dummy.updateMatrix()
   m.setMatrixAt(m.count,dummy.matrix);m.setColorAt(m.count++,c.set(color))
  }
  function update(seat){
   if(!dirty&&seat===previous)return
   previous=seat;dirty=false
   for(const m of local)m.count=0
   for(const s of detailedSections(seat)){

   const rand=rng(32+s*2+seat.tier),pick=a=>a[Math.floor(rand()*a.length)]
   for(let r=0;r<rows;r++)for(let i=0;i<capacity(s,seat.tier,r);i++){
    const {x,y,z,heading:a}=position(s,seat.tier,r,i)
    const X=Math.sin(a),Z=Math.cos(a)
    const color=rand()<.8?0x18605c:0x29766b
    const distance=Math.hypot(seat.x-x,seat.z-z)
    if(distance>4){
     place(distant,x+.24*X,y+.685,z+.24*Z,.15,a,1,1,1,color)
     if(!filled)place(seatBase,x,y+.45,z,0,a,1,1,1,color)
    }else{
    place(base,x,y+.22,z,0,a,1,1,1,0x252e35)
    place(pad,x,y+.45,z,0,a,1,1,1,color)
    place(backrest,x+.24*X,y+.685,z+.24*Z,.15,a,1,1,1,color)
    }
    if(!filled||rand()<.095)continue
    const h=1.145+(rand()-.5)*.109,shirt=pick(palette),skin=pick(skins),cap=pick(['#151214','#241717','#251d1c','#0f1013','#443430'])
    if(s===seat.s&&i===seat.i&&r===seat.r)continue
    if(distance<10){
     human(place,seat,x,y,z,a,h,s*13+i*5+r*7+Math.floor(r*r/3))
     continue
    }
    place(torso,x,y+.817,z,-.08,a,.224,h-.77,.147,shirt)
    place(head,x-X*.047,y+h,z-Z*.047,0,a,.099,.139,.117,skin)
    place(hair,x-X*.038,y+h+.054,z-Z*.038,0,a,.111,.104,.122,cap)
   }
   }
   for(const m of local){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
  }
  return {local,update,invalidate(){dirty=true}}
  }
 let filled=true
 const views=[nearby()]
 return {
  update(seat,index){
   if(!views[index])views[index]=nearby()
   for(const bank of banks)bank.visible=true
   for(const s of detailedSections(seat))banks[s*2+seat.tier].visible=false
   views[index].update(seat)
   views.forEach(({local},i)=>{for(const m of local)m.visible=i===index&&m.count>0})
  },
  toggle(value){
   filled=value
   for(const view of views)view.invalidate()
   for(const m of fans)m.map=value?full:empty
  }
 }
}
