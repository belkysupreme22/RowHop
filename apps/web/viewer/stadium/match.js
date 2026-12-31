// City and United trade attacks. Each possession ends in a save and distribution.
const formation=[[-49,0],[-27,-17],[-26,7],[-21,-5],[-12,23],[-6,-3],[-4,-21],[6,13],[12,-11],[21,1],[22,22]]
export const period=32
const pulse=(t,centre,width)=>Math.exp(-(((t-centre)/width)**2))
export function position(id,time){
 const t=(time%period+period)%period
 const dir=id<11?1:-1
 const phase=2*Math.PI*t/period
 if(id===22)return [15*Math.sin(phase-Math.PI/2),-5+5*Math.sin(phase*2)]
 const [x,z]=formation[id%11]
 const attack=dir===1?t:(t+16)%32
 if(id%11===0)return [dir*x,dir*(1.75*Math.cos(phase*2)+.6*Math.sin(phase*4)+.82*pulse(Math.min(attack,32-attack),0,.43))]
 const run=pulse(attack,13,3.8)
 // The nearest fullback follows the winger. A centre-back covers the cross.
 const defending=dir===1?(t+16)%32:t
 const mark=pulse(defending,13,2.6)
 const cover=id%11===1?mark:0
 const retreat=id%11===3?mark:0
 const push=-12*Math.cos(phase)
 return [dir*x+push+dir*(x>0?5:2)*run+2*Math.sin(2*phase+id)-dir*(9*cover+7*retreat),
  dir*(z+3*Math.sin(phase*2+id*.91)-(id%11===9?2*run:0)-5*cover+3*retreat)]
}

// Time, receiving player, arc of incoming ball in metres.
const touches=[[0,0,0],[2.5,2,.65],[5.6,5,.13],[8.4,7,.75],[11,10,.19],[14.95,9,2.9],[16,11,.36]]
export function play(time){
 const phase=time%16,side=Math.floor(time/16)%2
 const player=i=>side?(i+11)%22:i
 const next=touches.findIndex(([t])=>t>phase)
 const [start,a]=touches[next-1], [end,b,arc]=touches[next]
 const from=player(a),to=player(b)
 const release=end-Math.min(end-start-.38,[0,1.65,1.7,1.55,1.47,1.75,.72][next])
 const u=Math.max(0,(phase-release)/(end-release))
 const [x,z]=position(from,time-phase+Math.min(phase,release))
 const [X,Z]=position(to,time-phase+end)
 const kick=phase-release
 const height=a===0?1.14*Math.max(0,1-phase/.5):0
 const target=b===11?1.14:0
 return {x:x+(X-x)*u+(side?-1:1)*(.48-.96*(b===11?u:0)),
  z:z+(Z-z)*u,y:.115+height+target*u+4*u*(1-u)*arc+
   (u===0&&a!==0?.055*Math.abs(Math.sin(phase*8)):0),
  from,to,kick,aim:Math.atan2(X-x,Z-z),anticipation:pulse(phase<4?phase+16:phase,14.96,1.16),reaction:pulse(Math.min(phase,16-phase),0,.64)}
}
