import * as T from 'three'
import rear from './rear.webp'
import angles from './angles.webp'


export function portraits(ready,failed){
 const loader=new T.TextureLoader()
 const sheets=[rear,angles].map(url=>loader.load(url,ready,undefined,failed))
 return sheets.map(map=>{
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map,alphaTest:.49})
 })
}

// Sample inside the photographed boundaries to avoid neighbouring sleeves and boots.
function figure(column,columns,top,bottom,mirror=false,depth=.065){
 const geo=new T.PlaneGeometry(1,1,6,4)
 const {position,uv}=geo.attributes
 for(let i=0;i<uv.count;i++){
  const x=position.getX(i),v=uv.getY(i)
  const u=mirror?1-uv.getX(i):uv.getX(i)
  // In the second row the crown sits between the previous row's shoes.
  const crown=top===.268 && v===1 ? .015*Math.max(0,1-14*x*x) : 0
  position.setY(i,position.getY(i)+crown/(bottom-top))
  uv.setXY(i,(column+.018+u*.964)/columns,1-bottom+v*(bottom-top)+crown)
  position.setZ(i,depth*(1-4*x*x))
 }
 return geo
}

export function spectators(slot,[back,face]){
 const legs=slot(new T.SphereGeometry(1,6,4))
 function tiles(material,bounds,mirror){
  return bounds.flatMap(([top,bottom])=>Array.from({length:4},(_,col)=>
   slot(figure(col,4,top,bottom,mirror),material,320)))
 }
 const rearViews=tiles(back,[[.005,.324],[.337,.653],[.666,.986]])
 const front=tiles(face,[[0,.259],[.268,.517]])
 const side=[[.526,.753],[.761,1]]
 const left=tiles(face,side,false),right=tiles(face,side,true)
 return (place,seat,x,y,z,a,h,seed)=>{
  const yaw=Math.atan2(seat.x-x,seat.z-z)
  const delta=Math.atan2(Math.sin(yaw-a),Math.cos(yaw-a))
  const behind=Math.abs(delta)<.99
  const views=behind?rearViews:Math.abs(delta)>2.21?front:delta>0?right:left
  const shade=seat.tier?0xd3d8df:0xfbf2e8
  const mesh=views[seed%views.length]
  if(!behind){
   const frontal=views===front
   const shift=frontal?.19:.17
   const height=h+.115
   place(mesh,x-shift*Math.sin(a),y+height/2,z-shift*Math.cos(a),0,yaw,frontal?.706:.91,height,1,shade)
   return
  }
  place(mesh,x,y+h-.2275,z,0,yaw,.51,.765,1,shade)
  if(Math.hypot(seat.x-x,seat.z-z)>3)return
  for(const sign of [-1,1]){
   const part=(v,H,w,l,d,color)=>{
    const u=.105*sign
    place(legs,x+u*Math.cos(a)+v*Math.sin(a),y+H,z-u*Math.sin(a)+v*Math.cos(a),0,a,w,l,d,color)
   }
   part(-.114,.54,.101,.097,.24,0x29313f)
   part(-.299,.302,.077,.232,.086,0x252936)
   part(-.352,.081,.076,.064,.136,0x171a1f)
  }
 }
}

// Rotate each rigid portrait around its own seated pivot. All fans share uniforms.
export function crowdMotion(sheets){
 const motion={value:new T.Vector4()}
 for(const mat of sheets){
  mat.onBeforeCompile=shader=>{
   shader.uniforms.motion=motion
   shader.vertexShader='uniform vec4 motion;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 seat=instanceMatrix[3].xyz;
    float seed=fract(sin(dot(seat.xz,vec2(12.31,71.43)))*4375.4);
    float t=motion.x*(.69+seed*.59)+seed*53.;
    float interest=motion.z*(.35+seed);
    // The saving end rises first. Neighbours move together, with varied timing.
    float age=mod(motion.x,16.);
    float side=mod(motion.x,32.)<16.?-1.:1.;
    float delay=.08+length(seat.xz-vec2(side*49.,0.))*.004+seed*.27;
    float elapsed=age-delay;
    float wave=smoothstep(0.,.31,elapsed)*(1.-smoothstep(.7,2.3,elapsed));
    float cheer=wave*(.36+.64*seed)*(.84+.16*sin(elapsed*10.+seed));
    float roll=.023*sin(t)+.013*sin(t*2.7)+motion.y*.036+.067*cheer*sin(seed*33.);
    float tilt=.018*sin(t*.82)+.095*interest-.11*cheer;
    vec3 scale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),1.);
    float pivot=scale.y<1.?-.34:-.13;
    vec3 p=position*scale;
    p.y-=pivot;
    p.xy=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p.xy;
    p.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.yz;
    p.y+=pivot+.006*sin(t*2.)+cheer*(scale.y<1.?.205:.048);
    transformed=p/scale;
   `)
  }
 }
 return (time,b)=>motion.value.set(time,b.x/52,b.anticipation,b.reaction)
}
