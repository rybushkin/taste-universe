import {build} from 'esbuild'
import * as lucide from 'lucide-react'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {mkdirSync,writeFileSync,copyFileSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('dist',{recursive:true})
for(const [dir,face] of [['sans','Geist'],['mono','GeistMono']]){
  copyFileSync('node_modules/geist/dist/fonts/geist-'+dir+'/'+face+'-Variable.woff2','dist/'+dir+'.woff2')
}
copyFileSync('taste.svg','dist/taste.svg')
copyFileSync('src/index.html','dist/index.html')
writeFileSync('dist/style.css',['style','intro','charts','chart-network'].map(name=>readFileSync('src/'+name+'.css','utf8')).join('\n'))
const icons={}
for(const key of 'play pause rotate-ccw chart-no-axes-column telescope search route waypoints circle-question-mark expand shrink disc-3 orbit locate-fixed chevrons-up chevron-down radar mouse mouse-pointer-2 x arrow-up-right arrow-left arrow-right check compass crosshair shuffle'.split(' ')){
  const name=key.split('-').map(x=>x[0].toUpperCase()+x.slice(1)).join('')
  icons[key]=renderToStaticMarkup(createElement(lucide[name],{'aria-hidden':'true'}))
}
await build({define:{ICONS:JSON.stringify(icons)},entryPoints:['src/app.mjs'],bundle:true,minify:true,format:'esm',target:'es2022',outfile:'dist/app.js'})
