import * as T from 'three'
import projector from './projector.wav'

// The ship is the same physical model seen first from the summit, then in orbit.
function spacecraft(){
 const craft=new T.Group()
 const panel=document.createElement('canvas')
 panel.width=512;panel.height=512
 const g=panel.getContext('2d')
 g.fillStyle='#33373e';g.fillRect(0,0,512,512)
 for(let i=0;i<16;i++)for(let j=0;j<12;j++){
  const x=i*32,y=j*43,tone=138+Math.floor(55*Math.sin(i*31+j*7)**2)
  g.fillStyle='rgb('+tone+','+tone+','+(tone+4)+')'
  g.fillRect(x,y,31,42)
  g.fillStyle='#34323c';g.fillRect(x+3,y+5,2,2)
  if((i*17+j)%7===0)g.fillRect(x+7,y+8,16,5)
  if(j===8||j===2){g.fillStyle='#b66a37';g.fillRect(x,y,31,12)}
 }
 const panels=new T.CanvasTexture(panel)
 panels.colorSpace=T.SRGBColorSpace
 const hull=new T.MeshStandardMaterial({map:panels,bumpMap:panels,bumpScale:.016,metalness:.32,roughness:.48})
 const carbon=new T.MeshStandardMaterial({color:0x434b59,metalness:.4})
 const gold=new T.MeshStandardMaterial({color:0xc27b38})
 const plasma=new T.MeshBasicMaterial({color:0x9efbff})
 function part(geo,mat,x,y,z){
  const m=new T.Mesh(geo,mat)
  m.position.set(x,y,z);craft.add(m)
  return m
 }
 const box=(mat,x,y,z,a,b,c)=>part(new T.BoxGeometry(a,b,c),mat,x,y,z)
 const tube=(mat,x,y,z,a,b,l)=>{
  const m=part(new T.CylinderGeometry(a,b,l,16),mat,x,y,z)
  m.rotation.x=-Math.PI/2
 }
 tube(hull,0,0,0,.28,.51,3.4)
 tube(carbon,0,0,-1.98,.05,.29,.56)
 tube(carbon,0,0,1.81,.46,.39,.26)
 tube(plasma,0,0,1.95,.32,.32,.02)
 box(carbon,0,.36,-.66,.36,.19,.91)
 for(const s of [-1,1]){
  box(hull,s*.88,0,.56,1.47,.123,.75).rotation.y=-s*.42
  tube(carbon,s*1.46,0,1,.18,.255,1.99)
  tube(gold,s*1.46,0,1.58,.264,.264,.23)
  tube(plasma,s*1.46,0,2,.19,.19,.025)
  box(hull,s*.36,.47,1.14,.06,.84,.63).rotation.z=-s*.34
  for(let j=0;j<6;j++)box(j===2?gold:carbon,s*.413,.04,-.4+j*.24,.135,.31,.13)
 }
 const flare=document.createElement('canvas')
 flare.width=flare.height=64
 const ctx=flare.getContext('2d')
 const glow=ctx.createRadialGradient(32,32,0,32,32,32)
 glow.addColorStop(0,'#e4ffff');glow.addColorStop(.24,'#72deffc2');glow.addColorStop(1,'#428fff00')
 ctx.fillStyle=glow;ctx.fillRect(0,0,64,64)
 const light=new T.SpriteMaterial({map:new T.CanvasTexture(flare),blending:T.AdditiveBlending,depthWrite:false})
 for(const x of [-1.46,0,1.46]){
  const engine=new T.Sprite(light)
  engine.position.set(x,0,2.04)
  engine.scale.setScalar(x?.83:1.43)
  craft.add(engine)
 }
 return craft
}

function orbit(){
 const sky=new T.Group()
 let seed=371
 const random=()=> (seed=seed*16807%2147483647)/2147483647
 const points=[]
 for(let i=0;i<560;i++)points.push((random()-.5)*70,(random()-.5)*36,-55)
 const stars=new T.BufferGeometry()
 stars.setAttribute('position',new T.Float32BufferAttribute(points,3))
 sky.add(new T.Points(stars,new T.PointsMaterial({color:0xb9ceeb,size:.092,transparent:true,opacity:.42})))
 const planet=new T.Mesh(new T.SphereGeometry(30,72,48),new T.ShaderMaterial({
  vertexShader:`varying vec3 n,p;
   void main(){n=normalMatrix*normal;p=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 n,p;
   float hash(vec2 v){vec3 h=fract(v.xyx*.1031);h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);}
   float noise(vec2 v){
    vec2 a=floor(v),b=fract(v);b=b*b*(3.-2.*b);
    return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
   }
   void main(){
    vec3 N=normalize(n);
    float sun=smoothstep(.18,.95,dot(N,normalize(vec3(-.86,.59,-.25))));
    vec2 q=p.xz*vec2(28.,51.);
    float f=noise(q)+.54*noise(q*2.2)+.28*noise(q*5.1)+.14*noise(q*12.);
    vec3 base=mix(vec3(.008,.03,.075),vec3(.55,.64,.71),smoothstep(.82,1.5,f));
    float rim=pow(1.-abs(N.z),4.);
    gl_FragColor=vec4(base*(.09+sun)+rim*mix(vec3(.12,.42,.78),vec3(1.,.49,.14),sun),1.);
   }`
 }))
 sky.add(planet)
 return {sky,planet}
}

export function screening(renderer,image){
 const film=new T.Scene(),lens=new T.PerspectiveCamera(30,2.25,.1,90)
 const target=new T.WebGLRenderTarget(innerWidth<=900?720:1152,innerWidth<=900?320:512,{colorSpace:T.SRGBColorSpace})
 const material=new T.MeshBasicMaterial({map:target.texture})
 const ship=spacecraft(),{sky,planet}=orbit()
 const sun=new T.DirectionalLight(0xffc28b,3.6)
 sun.position.set(-8,5,-3)
 film.add(sky,ship,sun,new T.HemisphereLight(0x8eb3e2,0x253857,.82))
 const space=new T.Color(0x02050e)
 let last=-1
 return {material,project(time,visible){
  const stamp=Math.floor(time*24)
  if(stamp===last)return
  const t=(stamp/24)%18,wide=t<9
  // Short fades hide the two cuts. Both comparison cameras sample one render.
  const edge=Math.min(t%9,9-t%9)
  const gain=.09+.91*T.MathUtils.smoothstep(edge,0,.45)
  material.color.setScalar(gain)
  // Keep light spill current even when the projector is behind the viewer.
  if(!visible)return
  last=stamp
  film.background=wide?image:space
  sky.visible=!wide
  if(wide){
   ship.position.set(12-t*2.7,2.6+.65*Math.sin(t*.64),-15)
   ship.scale.setScalar(.32)
   ship.rotation.set(.08,1.36,-.26+.21*Math.sin(t*.76))
  }else{
   const u=(t-9)/9
   planet.position.set(-2+3*u,-32+1.75*u,-36)
   planet.rotation.y=u*.14
   ship.scale.setScalar(1)
   ship.position.set(4.25-13*u,.52-2.4*u,-8.7-22*u*u)
   ship.rotation.set(.05-.26*u,.98-.69*u,.72*Math.sin(u*5.1)-.28,'YXZ')
  }
  renderer.setRenderTarget(target)
  renderer.render(film,lens)
  renderer.setRenderTarget(null)
 }}
}

export function projectorSound(){
 const button=document.querySelector('#sound')
 let audio,running=false,enabled=false
 function sync(){
  const play=running&&enabled
  button.setAttribute('aria-pressed',String(enabled))
  button.title=enabled?'Mute projector':'Enable projector sound'
  if(play){
   audio.play().catch(e=>{
    if(e.name==='AbortError')return
    enabled=false;sync()
    button.title='Projector audio unavailable'
   })
  }else audio?.pause()
 }
 button.onclick=()=>{
  if(!audio){
   audio=new Audio(projector)
   audio.loop=true
   audio.volume=.33
  }
  enabled=!enabled
  sync()
 }
 return value=>{running=value;sync()}
}
