// Dimensions in metres. Row A is closest to the screen, at the front wall.
export const seats=Array.from({length:160},(_,i)=>{
 const row=Math.floor(i/16),col=i%16
 const letter='ABCDEFGHIJ'[row],num=col+1
 const x=(col-7.5)*.79+(col<4?-.98:col>=12?.98:0)
 return {row,col,letter,num,id:letter+num,x,y:row*.285,z:4.9+row*1.16}
})
