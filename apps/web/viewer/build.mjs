import {build} from 'esbuild'
import {copyFile,writeFile} from 'node:fs/promises'
import {seats} from './seats.js'
const outdir='public/cinema'
await build({entryPoints:['viewer/view.js'],bundle:true,minify:true,target:'es2021',loader:{'.png':'file','.wav':'file'},outdir})
await copyFile('viewer/view.html',outdir+'/view.html')
await copyFile('../../node_modules/three/LICENSE',outdir+'/three-license.txt')
await writeFile(outdir+'/layout-v1.json',JSON.stringify({revision:1,aislesAfter:[4,12],seats:seats.map(({id,x,y,z})=>({label:id,eye:[x,y+1.17,z]}))}))
