import {visibility} from './visible.js'
import * as T from 'three'

// A pure camera turn changes ray direction but leaves its origin fixed. Cache
// a wider view during drags, including depth for occlusion by seats and rails.
export function backdrop(renderer,scene,action,camera,onRefresh){
 const targets=[]
 const cull=visibility()
 const uniforms={
  image:{value:null},depth:{value:null},rays:{value:new T.Matrix3()},
  lens:{value:new T.Vector2()},farDepth:{value:camera.far/(camera.far-camera.near)}
 }
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
  uniforms,
  vertexShader:`uniform mat3 rays;
   varying vec3 ray;
   void main(){ray=rays*vec3(position.xy,-1.);gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`uniform sampler2D image,depth;
   uniform vec2 lens;
   uniform float farDepth;
   varying vec3 ray;
   void main(){
    vec2 coord=.5-.5*ray.xy*lens/ray.z;
    float d=texture2D(depth,coord).x;
    gl_FragDepth=d>=1.?1.:clamp(farDepth+(d-farDepth)*(-ray.z),0.,1.);
    gl_FragColor=texture2D(image,coord);
    #include <colorspace_fragment>
   }`
 }))
 quad.frustumCulled=false
 const corner=new T.Vector3()
 function project(saved){
  const m=uniforms.rays.value
  m.setFromMatrix4(saved.matrixWorldInverse).multiply(new T.Matrix3().setFromMatrix4(camera.matrixWorld))
  const lens=camera.projectionMatrix.elements
  m.multiply(new T.Matrix3().set(1/lens[0],0,0,0,1/lens[5],0,0,0,1))
  uniforms.lens.value.set(saved.projectionMatrix.elements[0],saved.projectionMatrix.elements[5])
  for(const x of [-1,1])for(const y of [-1,1]){
   corner.set(x,y,-1).applyMatrix3(m)
   if(Math.abs(corner.x)*uniforms.lens.value.x>-.99999*corner.z+1e-4||
      Math.abs(corner.y)*uniforms.lens.value.y>-.99999*corner.z+1e-4)return false
  }
  return true
 }
 return (index,key,w,h,turn)=>{
  camera.updateMatrixWorld()
  const scale=renderer.getPixelRatio()
  const width=Math.max(1,Math.floor(w*scale)),height=Math.max(1,Math.floor(h*scale))
  if(!targets[index]){
   targets[index]=new T.WebGLRenderTarget(width,height,{
    depthTexture:new T.DepthTexture(width,height),colorSpace:T.SRGBColorSpace
   })
   targets[index].view=camera.clone()
  }
  const target=targets[index],saved=target.view
  if(target.key!==key||target.width!==width||target.height!==height||!project(saved)){
   target.setSize(width,height)
   saved.copy(camera)
   if(turn){
    saved.zoom/=1.85
    saved.updateProjectionMatrix()
    saved.rotation.y+=Math.sign(turn)*Math.min(.16,.2/camera.aspect)*Math.min(1,camera.zoom)
    saved.updateMatrixWorld()
    if(!project(saved))saved.rotation.copy(camera.rotation)
   }
   saved.updateMatrixWorld()
   cull(scene,saved)
   onRefresh?.(saved)
   renderer.setRenderTarget(target)
   renderer.render(scene,saved)
   renderer.setRenderTarget(null)
   project(saved)
   target.key=key
  }
  uniforms.image.value=target.texture
  uniforms.depth.value=target.depthTexture
  renderer.render(quad,camera)
  renderer.autoClear=false
  renderer.render(action,camera)
  renderer.autoClear=true
 }
}
