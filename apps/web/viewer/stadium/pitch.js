import * as T from 'three'
export function rng(seed){
 return ()=> (seed=seed*16807%2147483647)/2147483647
}
export function texture(w,h,paint){
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 paint(c.getContext('2d'),w,h)
 const map=new T.CanvasTexture(c)
 map.colorSpace=T.SRGBColorSpace
 map.anisotropy=8
 return map
}
export function pitch(){
 const rand=rng(108)
 return texture(3840,2688,(g,w,h)=>{
  // 120 x 84 metres including run-off. All paint marks use the pitch scale.
  g.translate(w/2,h/2);g.scale(32,32)
  g.fillStyle='#357943';g.fillRect(-60,-42,120,84)
  for(let i=0;i<20;i++){
   g.fillStyle=i%2?'#669b45':'#528f3a'
   g.fillRect(-55+i*5.5,-36,5.51,72)
  }
  for(let j=0;j<26;j++){
   g.fillStyle=j%2?'#132f1908':'#ffffbd0b'
   g.fillRect(-55,-36+j*2.8,110,2.8)
  }
  for(let i=0;i<56000;i++){
   g.fillStyle=rand()>.5?'#d5cc6320':'#1839211a'
   g.fillRect(rand()*120-60,rand()*84-42,.05+rand()*.33,.02+rand()*.22)
  }
  const data=g.getImageData(0,0,w,h),a=data.data
  for(let i=0;i<a.length;i+=4){
   const n=(rand()-.5)*31
   a[i]+=n;a[i+1]+=n;a[i+2]+=n*.8
  }
  g.putImageData(data,0,0)
  g.strokeStyle='#fbffeaba';g.fillStyle='#fcfff1';g.lineWidth=.14
  const arc=(x,y,r,a=0,b=Math.PI*2)=>{g.beginPath();g.arc(x,y,r,a,b);g.stroke()}
  const line=(x,y,X,Y)=>{g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()}
  g.strokeRect(-52.5,-34,105,68);line(0,-34,0,34);arc(0,0,9.15)
  for(const k of [-1,1]){
   g.save();g.scale(k,1)
   g.strokeRect(-52.5,-20.16,16.5,40.32)
   g.strokeRect(-52.5,-9.16,5.5,18.32)
   arc(-41.5,0,9.15,-.925,.925)
   arc(-52.5,-34,1,0,Math.PI/2);arc(-52.5,34,1,-Math.PI/2,0)
   for(const x of [-41.5,0]){g.beginPath();g.arc(x,0,.17,0,Math.PI*2);g.fill()}
   g.strokeStyle='#dbe9d89e';g.lineWidth=.09;g.strokeRect(-22,35,17,3.1)
   // goal frame shadows
   g.strokeStyle='#16253355';g.lineWidth=.13
   for(const z of [-3.66,3.66])line(-52.5,z,-52.5+k*2.9,z+2.3)
   line(-52.5+k*2.9,3.66+2.3,-52.5+k*2.9,-3.66+2.3)
   g.restore()
  }
  // Late sun under the west canopy
  const shade=g.createLinearGradient(-45,18,-36,40)
  shade.addColorStop(0,'#071d3300');shade.addColorStop(.51,'#091e3300')
  shade.addColorStop(.54,'#03183170');shade.addColorStop(1,'#02142b93')
  g.fillStyle=shade;g.fillRect(-60,-42,120,84)
  const boundary=g.createLinearGradient(0,34,0,42)
  boundary.addColorStop(0,'#0d181400');boundary.addColorStop(1,'#080d18a8')
  g.fillStyle=boundary;g.fillRect(-60,34,120,8)
 })
}
export function sky(){
 const rand=rng(931)
 const noise=Array.from({length:65536},()=>rand())
 function cloud(x,y,period){
  const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j
  const at=(a,b)=>noise[((a%period)&255)+256*(b&255)]
  return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
 }
 const map=texture(2048,1024,(g,w,h)=>{
  const data=g.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const altitude=Math.max(0,1-y/512),t=Math.pow(altitude,.56)
   const haze=1-Math.min(1,Math.abs(x-425)/420)
   let n=0
   for(let i=1;i<=64;i*=2)n+=cloud(x*i/128,y*i/37,16*i)*.52/Math.pow(i,.77)
   const fog=Math.min(1,Math.max(0,(n-.49)*6))*(1-altitude)
   const col=[235-209*t,226-124*t,202-33*t]
   for(let k=0;k<3;k++)data.data[(y*w+x)*4+k]=col[k]+(252-col[k])*fog*.83+haze*(1-t)*(k===0?78:14)
   data.data[(y*w+x)*4+3]=255
  }
  g.putImageData(data,0,0)
 })
 map.mapping=T.EquirectangularReflectionMapping
 return map
}
