import {Frustum,Matrix4,Sphere} from 'three'

// All venue batches are in world coordinates. Keep the full transforms for
// the next camera. Only upload the visible prefix to the instanced draw.
export function visibility(padding=0){
 const sources=new WeakMap()
 const frustum=new Frustum(),matrix=new Matrix4(),sphere=new Sphere()
 function capture(mesh){
  const {instanceMatrix,instanceColor,geometry,count}=mesh
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const bounds=new Float32Array(count*4)
  for(let i=0;i<count;i++){
   mesh.getMatrixAt(i,matrix)
   sphere.copy(geometry.boundingSphere).applyMatrix4(matrix)
   sphere.center.toArray(bounds,i*4)
   bounds[i*4+3]=sphere.radius+padding+.001
  }
  return {bounds,count,matrices:instanceMatrix.array.slice(0,count*16),
   colors:instanceColor?.array.slice(0,count*3)}
 }
 function upload(attribute,count){
  attribute.clearUpdateRanges()
  if(count)attribute.addUpdateRange(0,count*attribute.itemSize)
  attribute.needsUpdate=true
 }
 return (scene,camera)=>{
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const mesh of scene.children){
   if(!mesh.visible||!mesh.isInstancedMesh||mesh.instanceMatrix.count<64)continue
   const {instanceMatrix,instanceColor}=mesh
   let source=sources.get(mesh)
   // The stadium rebuilds local seating when the seat or crowd changes.
   if(!source||source.version!==instanceMatrix.version){
    source=capture(mesh)
    sources.set(mesh,source)
    mesh.frustumCulled=false
   }
   const {count,bounds,matrices,colors}=source
   let n=0
   for(let i=0;i<count;i++){
    sphere.center.fromArray(bounds,i*4)
    sphere.radius=bounds[i*4+3]
    if(!frustum.intersectsSphere(sphere))continue
    for(let j=0;j<16;j++)instanceMatrix.array[n*16+j]=matrices[i*16+j]
    if(colors)for(let j=0;j<3;j++)instanceColor.array[n*3+j]=colors[i*3+j]
    n++
   }
   mesh.count=n
   upload(instanceMatrix,n)
   if(colors)upload(instanceColor,n)
   source.version=instanceMatrix.version
  }
 }
}
