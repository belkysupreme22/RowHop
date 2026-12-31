import stands from './stands.wav'
import save from './save.wav'

// Decode only on a user gesture. A single source pair serves both comparison views.
export function ambience(){
 const button=document.querySelector('#sound')
 const crowd=document.querySelector('#crowd')
 let ctx,clips,gain,source,applause,enabled=false,running=false,seconds=8
 function stop(){
  source?.stop()
  applause?.stop()
  source=applause=null
 }
 function cue(buffer,offset,volume,loop=false){
  const node=ctx.createBufferSource()
  const level=ctx.createGain()
  node.buffer=buffer
  node.loop=loop
  level.gain.value=volume
  node.connect(level).connect(gain)
  node.start(0,offset)
  return node
 }
 function sync(){
  stop()
  button.setAttribute('aria-pressed',String(enabled))
  button.title=enabled?'Mute stadium':'Enable stadium sound'
  if(!clips||!enabled||!running||!crowd.checked)return
  source=cue(clips[0],(seconds+1.5)%16,.39,true)
  if(seconds%16<clips[1].duration)applause=cue(clips[1],seconds%16,.48)
 }
 button.onclick=async()=>{
  enabled=!enabled
  if(!enabled){sync();return}
  try{
   ctx??=new AudioContext()
   await ctx.resume()
   if(!clips){
    button.disabled=true
    gain=ctx.createGain()
    gain.connect(ctx.destination)
    clips=await Promise.all([stands,save].map(async url=>{
     const response=await fetch(url)
     if(!response.ok)throw Error('Missing stadium audio')
     return ctx.decodeAudioData(await response.arrayBuffer())
    }))
    // Ease the loop boundary to avoid a click on repeat.
    const samples=clips[0].getChannelData(0)
    for(let i=0;i<512;i++){
     samples[i]*=i/512
     samples[samples.length-1-i]*=i/512
    }
    button.disabled=false
   }
   sync()
  }catch{
   enabled=false
   sync()
   button.disabled=true
   button.title='Sound unavailable'
  }
 }
 crowd.addEventListener('change',sync)
 return {
  running(value){running=value;sync()},
  tick(t,b){
   const saved=Math.floor(seconds/16)!==Math.floor(t/16)
   seconds=t
   if(!source)return
   gain.gain.setTargetAtTime(.8+.2*b.anticipation,ctx.currentTime,.09)
   if(saved)sync()
  }
 }
}
