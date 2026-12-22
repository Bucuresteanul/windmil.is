// Usage: node design/film.cjs <render-directory> <ffmpeg executable> [base|lift|rotor|reel]
// Input: three 132-frame 1920x1080 Cycles takes at 24 fps. Requires sharp.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp');
const {execFileSync}=require('node:child_process');
const [root,ff,only]=process.argv.slice(2);
const names=['base','lift','rotor'],length=132,fade=18,step=length-fade;
const shot=(name,i)=>path.join(root,name,'f'+String(i+1).padStart(4,'0')+'.jpg');
const target=path.resolve(__dirname,'../public/film');
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
async function dissolve(from,to,file,i,direction){
 // Feathered light sweep, with a brief focus pull across the cut.
 const t=i/(fade-1),sigma=1.55*Math.sin(Math.PI*t)**2;
 async function pixels(src){
  let image=sharp(src);
  if(sigma>.3)image=image.blur(sigma);
  return image.removeAlpha().raw().toBuffer()
 }
 const [a,b]=await Promise.all([pixels(from),pixels(to)]);
 const w=1920,h=1080;
 if(a.length!==w*h*3||a.length!==b.length)throw Error('Incorrect frame dimensions');
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const u=(x/w-.5)*direction+.1*(y/h-.5);
  const k=smooth((t-.5)*2.1-u+.5);
  let p=(y*w+x)*3;
  for(let j=p;j<p+3;j++)a[j]=Math.round(Math.sqrt((1-k)*a[j]**2+k*b[j]**2))
 }
 await sharp(a,{raw:{width:w,height:h,channels:3}}).jpeg({quality:97,chromaSubsampling:'4:4:4'}).toFile(file)
}
async function edit(){
 fs.mkdirSync(path.join(root,'reel'),{recursive:true});
 for(let n=0;n<3;n++)for(let i=0;i<length;i++){
  const file=shot('reel',n*step+i),src=shot(names[n],i);
  if(n>0&&i<fade)await dissolve(shot(names[n-1],step+i),src,file,i,n===1?1:-1);
  else if(i<step||n===2)fs.copyFileSync(src,file)
 }
}
function encode(name){
 const count=name==='reel'?360:length;
 for(let i=0;i<count;i++)if(!fs.statSync(shot(name,i)).size)throw Error('Missing frame '+i);
 const common=['-hide_banner','-loglevel','error','-y','-framerate','24','-start_number','1','-i',path.join(root,name,'f%04d.jpg'),'-frames:v',String(count),'-an','-g','24','-threads','7','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709'];
 for(const mobile of [false,true]){
  const file=path.join(target,name+(mobile?'.webm':'.mp4'));
  const vf='scale='+(mobile?'1280:720:':'')+'out_color_matrix=bt709:out_range=tv,format=yuv420p,eq=contrast=1.025:saturation=0.93,noise=alls=2:allf=t+u';
  const settings=mobile?['-c:v','libvpx-vp9','-b:v','3100k','-crf','32','-row-mt','1','-speed','4']:
   ['-c:v','libx264','-preset','medium','-crf','19','-maxrate','9800k','-bufsize','12000k','-movflags','+faststart'];
  execFileSync(ff,[...common,'-vf',vf,...settings,file],{stdio:'inherit',windowsHide:true});
  console.log(file,fs.statSync(file).size)
 }
}
(async()=>{
 for(const name of [...names,'reel']){
  if(only&&only!==name)continue;
  if(name==='reel')await edit();
  encode(name)
 }
})().catch(err=>{console.error(err);process.exitCode=1});
