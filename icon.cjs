const {PNG}=require('pngjs')
const img=new PNG({width:256,height:256})
for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const i=4*(256*y+x)
  if(Math.hypot(Math.max(0,Math.abs(x-128)-76),Math.max(0,Math.abs(y-128)-76))>52)continue
  img.data.set([19,22,47,255],i)
  ;[20,53,85,47,17].forEach((h,j)=>{
    if(Math.hypot(x-48-j*40,Math.max(0,Math.abs(y-128)-h))<=13)
      img.data.set([178-34*j,104+32*j,250,255],i)
  })
}
require('fs').writeFileSync('icon.png',PNG.sync.write(img))
