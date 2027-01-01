// Frame pacing uses delivered intervals, including GPU stalls and missed vsyncs.
export function playback(renderer,world,draw,onRunning){
 const button=document.querySelector('#motion')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const phone=matchMedia('(pointer: coarse)').matches||innerWidth<=900
 const maxRatio=Math.min(devicePixelRatio,phone?1.35:1.7)
 let enabled=!reduced.matches,visible=true,frame=0,last=0,due=0,samples=0,elapsed=0
 let stable=0,rate=30,ratio=maxRatio
 function quality(){
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio)
  world.dataset.targetFps=rate
 }
 quality()
 function tick(now){
  frame=requestAnimationFrame(tick)
  if(now<due-1)return
  const ms=last?now-last:0
  last=now
  // Keep the original cadence after a missed vsync. Rebase after a
  // longer stall so there is never a backlog of frames to reproduce.
  due=ms?Math.max(now,due+1000/rate):now+1000/rate
  if(ms>0){
   // Resizing two depth targets can stall a frame. Bound the effect of
   // isolated stalls on quality, while sustained slow frames still count.
   elapsed+=Math.min(ms,2000/rate)
   if(++samples>=24){
    if(elapsed/samples>1250/rate){
     stable=0
     if(ratio>.86)ratio=Math.max(.85,ratio*.78)
     else if(rate>20)rate=20
     quality()
    }else if(elapsed/samples<1100/rate&&++stable>=3){
     stable=0
     if(rate<30){rate=30;quality()}
     else if(ratio<maxRatio){ratio=Math.min(maxRatio,ratio/.78);quality()}
    }
    elapsed=samples=0
   }
  }
  draw(Math.min(.125,ms/1000))
 }
 function sync(){
  cancelAnimationFrame(frame)
  frame=0
  last=due=samples=elapsed=0
  button.classList.toggle('paused',!enabled)
  const action=enabled?'Pause':'Play'
  button.querySelector('span').textContent=action
  button.setAttribute('aria-label',action+' '+(button.dataset.subject||'match'))
  if(enabled&&visible&&!document.hidden)frame=requestAnimationFrame(tick)
  onRunning(Boolean(frame))
 }
 button.onclick=()=>{enabled=!enabled;sync()}
 reduced.onchange=()=>{enabled=!reduced.matches;sync()}
 document.addEventListener('visibilitychange',sync)
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()}).observe(world)
 sync()
 return ()=>Boolean(frame)
}
