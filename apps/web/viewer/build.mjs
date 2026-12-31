import {build} from 'esbuild'
import {copyFile,writeFile} from 'node:fs/promises'
import {seats} from './seats.js'
const outdir='public/cinema'
await build({entryPoints:['viewer/view.js'],bundle:true,minify:true,target:'es2021',loader:{'.png':'file','.wav':'file'},outdir})
await copyFile('viewer/view.html',outdir+'/view.html')
await copyFile('../../node_modules/three/LICENSE',outdir+'/three-license.txt')
await writeFile(outdir+'/layout-v1.json',JSON.stringify({revision:1,aislesAfter:[4,12],seats:seats.map(({id,x,y,z})=>({label:id,eye:[x,y+1.17,z]}))}))

import {blocks} from '../../../packages/domain/src/stadium.ts'
const stadiumDir='public/stadium'
await build({entryPoints:['viewer/stadium/view.js'],bundle:true,minify:true,splitting:true,format:'esm',target:'es2021',loader:{'.webp':'file','.wav':'file'},outdir:stadiumDir})
await copyFile('viewer/stadium/view.html',stadiumDir+'/view.html')
await copyFile('../../node_modules/three/LICENSE',stadiumDir+'/three-license.txt')
await writeFile(stadiumDir+'/layout-v1.json',JSON.stringify({revision:1,blocks}))
