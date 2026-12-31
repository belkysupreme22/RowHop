import * as T from 'three'
import people from './viewers.png'

export function audience(scene,seats,ready){
 const texture=new T.TextureLoader().load(people,ready)
 texture.colorSpace=T.SRGBColorSpace
 const material=new T.MeshBasicMaterial({map:texture,color:0x9995aa,alphaTest:.52})
 const portraits=[]
 for(let i=0;i<9;i++){
  const geo=new T.PlaneGeometry(.49,.49,8,4)
  const [top,bottom]=[[.001,.321],[.33,.642],[.655,.99]][Math.floor(i/3)]
  const {position,uv}=geo.attributes
  for(let v=0;v<uv.count;v++){
   const u=uv.getX(v)
   uv.setXY(v,(i%3+.017+.966*u)/3,1-bottom+(bottom-top)*uv.getY(v))
   position.setZ(v,.065*(1-(u*2-1)**2))
  }
  portraits.push(geo)
 }
 const silhouettes=seats.map((s,i)=>{
  const mesh=new T.Mesh(portraits[0],material)
  const h=1.34+.062*Math.sin(i*31.78)
  mesh.position.set(s.x,s.y+h-.245,s.z+.035)
  scene.add(mesh)
  return mesh
 })
 const control=document.querySelector('#audience')
 return (camera,time,spill)=>{
  material.color.setRGB(.18+.15*spill,.18+.12*spill,.26+.13*spill)
  silhouettes.forEach((mesh,i)=>{
   const s=seats[i]
   mesh.visible=control.checked&&s.occupied
   if(!mesh.visible)return
   const dx=camera.position.x-s.x,dz=camera.position.z-s.z
   const yaw=Math.atan2(dx,dz)
   const row=Math.abs(yaw)<.95?0:Math.abs(yaw)<2.2?1:2
   mesh.geometry=portraits[row*3+(s.col+2*s.row+Math.floor(i/7))%3]
   // Pivot the entire upper body at the seat. Offset each breath and posture shift.
   const phase=time*(.85+.07*(i%8))+i*3.41
   const lean=Math.pow(Math.max(0,Math.sin(phase*.37)),6)
   mesh.rotation.set(.016*Math.sin(phase)-.055*lean,yaw+.035*Math.sin(.49*phase),.02*Math.sin(.63*phase),'YXZ')
   mesh.position.x=s.x+.013*Math.sin(phase*.58)
   mesh.position.y=s.y+1.095+.062*Math.sin(i*31.78)+.004*Math.sin(phase*1.65)-.012*lean
   mesh.position.z=s.z+.035-.037*lean
   mesh.scale.x=row===1&&dx>0?-1:1
  })
 }
}

export function details(scene,seats){
 const cloth=document.createElement('canvas')
 cloth.width=cloth.height=256
 const g=cloth.getContext('2d')
 const data=g.createImageData(256,256)
 let seed=632
 for(let i=0;i<data.data.length;i+=4){
  seed=seed*16807%2147483647
  const tone=178+68*seed/2147483647+9*Math.sin(i/14)
  data.data.set([tone,tone,tone,255],i)
 }
 g.putImageData(data,0,0)
 const fabric=new T.CanvasTexture(cloth)
 fabric.wrapS=fabric.wrapT=T.RepeatWrapping
 fabric.repeat.set(2,2)
 const canvas=document.createElement('canvas')
 canvas.width=1024;canvas.height=400
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#17151a';ctx.fillRect(0,0,1024,400)
 ctx.font='bold 21px Arial';ctx.textAlign='center';ctx.fillStyle='#e2c291'
 const vertices=[],uv=[],indices=[]
 const rings=new T.InstancedMesh(new T.TorusGeometry(.043,.006,6,16),new T.MeshStandardMaterial({color:0x423c41,metalness:.3}),seats.length)
 const recess=new T.InstancedMesh(new T.CircleGeometry(.044,16),new T.MeshBasicMaterial({color:0x070609}),seats.length)
 const object=new T.Object3D()
 seats.forEach(({id,row,col,x,y,z},i)=>{
  ctx.fillText(id,col*64+32,row*40+28)
  const u=col/16,v=1-row/10
  uv.push(u,v-.1,u+.0625,v-.1,u+.0625,v,u,v)
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]])vertices.push(x+a*.048,y+1.025+b*.029,z+.424+b*.003)
  const n=i*4
  indices.push(n,n+1,n+2,n,n+2,n+3)
  object.rotation.x=-Math.PI/2
  object.position.set(x+.348,y+.684,z-.225)
  object.updateMatrix()
  rings.setMatrixAt(i,object.matrix);recess.setMatrixAt(i,object.matrix)
 })
 const labels=new T.BufferGeometry()
 labels.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 labels.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 labels.setIndex(indices)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 scene.add(rings,recess,new T.Mesh(labels,new T.MeshBasicMaterial({map,color:0x968686})))
 return fabric
}
