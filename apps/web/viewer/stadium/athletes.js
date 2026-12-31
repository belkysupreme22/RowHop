import * as T from 'three'
import {position,play} from './match.js'

// One instanced batch for the articulated kits, limbs, heads and boots.
export function athletes(scene,shadow){
 const body=new T.InstancedMesh(new T.SphereGeometry(1,7,5),new T.MeshLambertMaterial(),23*32)
 const shades=new T.InstancedMesh(new T.PlaneGeometry(1,1),shadow,24)
 const ball=new T.Mesh(new T.SphereGeometry(.116,14,10),new T.MeshBasicMaterial({color:0xffffff}))
 scene.add(body,shades,ball)
 body.frustumCulled=shades.frustumCulled=false
 body.instanceMatrix.setUsage(T.DynamicDrawUsage)
 const dummy=new T.Object3D(),color=new T.Color(),up=new T.Vector3(0,1,0)
 const v=new T.Vector3()
 let n=0,initialized=false
 function part(a,b,w,d,c){
  v.subVectors(b,a)
  dummy.position.copy(a).addScaledVector(v,.5)
  dummy.scale.set(w,v.length()*.59,d)
  dummy.quaternion.setFromUnitVectors(up,v.normalize())
  dummy.updateMatrix()
  body.setMatrixAt(n,dummy.matrix)
  if(!initialized)body.setColorAt(n,color.set(c))
  n++
 }
 function shade(i,x,z,w,l){
  dummy.position.set(x,.018,z)
  dummy.rotation.set(-Math.PI/2,-.86,0,'YXZ')
  dummy.scale.set(w,l,1);dummy.updateMatrix()
  shades.setMatrixAt(i,dummy.matrix)
 }
 function player(i,t,b){
  const [x,z]=position(i,t),[X,Z]=position(i,t+.03)
  const speed=Math.hypot(X-x,Z-z)/.03
  const keeper=i%11===0,ref=i===22
  const effort=Math.min(1,speed/3)
  const step=t*(keeper?5:10)+i*2.3
  const reach=keeper&&Math.abs(x-b.x)<18?b.reaction:0
  const kick=i===b.from?Math.exp(-((b.kick-.045)**2)/.018):0
  const facing=Math.atan2(b.x-x,b.z-z)
  const travel=Math.atan2(X-x,Z-z)
  const base=keeper?(i===0?Math.PI/2:-Math.PI/2):travel+Math.atan2(Math.sin(facing-travel),Math.cos(facing-travel))*(1-.84*effort)
  const focus=i===b.from?Math.exp(-(b.kick**2)/.35):0
  const turn=base+focus*Math.atan2(Math.sin(b.aim-base),Math.cos(b.aim-base))
  const dx=Math.sin(turn),dz=Math.cos(turn)
  const point=(u,y,f)=>new T.Vector3(x+dx*f+dz*u,y,z+dz*f-dx*u)
  const skin=[0x713d29,0x56311e,0x965c3b,0x4c291d][i%4]
  const shirt=ref?0x21242c:keeper?0xffc31c:i<11?0xe21d22:0xf9f8ef
  const shorts=ref?0x101523:keeper?shirt:i<11?0xf6f2e4:0x16244a
  const hip=.945+.04*effort*Math.sin(step*2)-.12*reach
  const lean=.055+.105*effort+.08*reach
  part(point(0,hip-.135,0),point(0,hip+.048,0),.19,.14,shorts)
  part(point(0,hip-.04,0),point(0,hip+.54,lean),.216,.158,shirt)
  part(point(0,hip+.48,lean),point(0,hip+.66,lean+.04),.074,.078,skin)
  part(point(0,hip+.61,lean+.05),point(0,hip+.845,lean+.05),.098,.107,skin)
  part(point(0,hip+.78,lean+.04),point(0,hip+.89,lean+.04),.103,.114,0x211818)
  for(const s of [-1,1]){
   const stride=s*Math.sin(step)*effort
   const swing=s===1?kick:0
   const lift=Math.max(0,-s*Math.cos(step))*effort
   const knee=point(.13*s,.49+.14*lift+.16*swing,.09+.17*stride+.24*swing)
   const ankle=point(s*(.145+.16*reach),.105+.24*lift+.31*swing,.31*stride-.17*lift+.6*swing)
   const thigh=point(.1*s,hip,0)
   const hem=thigh.clone().lerp(knee,.69)
   part(thigh,hem,.115,.119,shorts)
   part(hem,knee,.085,.087,skin)
   part(knee,ankle,.066,.063,shirt)
   part(ankle,ankle.clone().add(point(0,-.036,.184).sub(point(0,0,0))),.065,.068,i%3?0x191d25:0xf9ad28)
   const shoulder=point(.18*s,hip+.48,lean)
   const elbow=point(s*(.285+.085*reach),hip+.205+.1*reach,lean-.165*stride)
   const hand=point(.25*s,hip+.07+.13*effort+.18*reach,lean+.14-.21*stride+.28*reach)
   part(shoulder,shoulder.clone().lerp(elbow,.69),.089,.09,shirt)
   part(shoulder.clone().lerp(elbow,.59),elbow,.062,.061,skin)
   part(elbow,hand,.053,.051,skin)
   part(hand,hand.clone().addScaledVector(up,-.095),keeper?.081:.048,.055,keeper?0xffffff:skin)
  }
  shade(i,x+.62,z+.51,1.05,3.45)
 }
 return time=>{
  const b=play(time)
  n=0
  for(let i=0;i<23;i++)player(i,time,b)
  body.count=n;initialized=true
  body.instanceMatrix.needsUpdate=true
  ball.position.set(b.x,b.y,b.z)
  shade(23,b.x+b.y*.6,b.z+b.y*.45,.33,.43)
  shades.instanceMatrix.needsUpdate=true
  return b
 }
}
