import {works} from './operations.js';
import * as T from 'three';
import {makeSite,daylight} from './site.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const V=T.Vector3, pi=Math.PI, clamp=x=>Math.min(1,Math.max(0,x)), ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t, ramp=(v,a,b)=>ease(clamp((v-a)/(b-a)));
function put(parent,obj,x=0,y=0,z=0){parent.add(obj);obj.position.set(x,y,z);return obj}
const group=(p,...v)=>put(p,new T.Group(),...v);
const mat=(color,metalness=.1,roughness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness});
const paint=new T.MeshPhysicalMaterial({color:0xf1f1ea,metalness:.055,roughness:.36,clearcoat:.32,clearcoatRoughness:.22});
const shadow=mat(0x15232b,.32,.54),zinc=mat(0xb0b9bd,.78,.39),copper=mat(0xc9824d,.68,.39),gold=mat(0xfaa51d,.29,.46),steel=mat(0x747f86,.84,.35);
function mesh(p,g,m,...v){
 const o=put(p,new T.Mesh(g,m),...v);
 o.castShadow=o.receiveShadow=!m.transparent;
 return o
}
// Seamless, deterministic surface fields. R = height, G = roughness, B = oxidation.
let seed=30217;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const N=256,noise=Float32Array.from({length:N*N},random);
function field(x,y,period){
 const u=x*period/N,v=y*period/N,i=Math.floor(u),j=Math.floor(v);
 const a=ease(u-i),b=ease(v-j),k=(i+1)%period,l=(j+1)%period;
 return mix(mix(noise[i+N*j],noise[k+N*j],a),mix(noise[i+N*l],noise[k+N*l],a),b)
}
function surface(m,kind,contrast,height,rx,ry){
 const rgb=new Uint8Array(N*N*4),packed=new Uint8Array(rgb.length);
 const rust=kind==='rust',brushed=kind==='mill';
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  const i=y*N+x,k=i*4,f=noise[i],patch=field(x,y,8)*.48+field(x,y,32)*.32+field(x,y,128)*.2;
  const ridge=rust?Math.pow(.5+.5*Math.cos((y*16+x*2)*2*pi/N),6):0;
  const grit=brushed?noise[y*N]*.58+f*.42:f;
  const tone=clamp(1-contrast*(.94-patch*.72-grit*.27-.25*ridge));
  rgb[k]=255*tone;rgb[k+1]=255*tone*(rust?.65+.35*patch:1);
  rgb[k+2]=255*tone*(rust?.45+.55*patch:1);rgb[k+3]=255;
  packed[k]=255*clamp(grit*.34+patch*.47+ridge*.46);
  packed[k+1]=255*clamp(.22+.89*patch+.15*f);
  packed[k+2]=255*(rust?clamp(.25+patch):1);packed[k+3]=255
 }
 function tex(data){
  const t=new T.DataTexture(data,N,N);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);
  t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t
 }
 m.map=tex(rgb);m.bumpMap=m.roughnessMap=m.metalnessMap=tex(packed);
 m.bumpScale=height;return m
}
surface(paint,'enamel',.12,.0012,2,3);
surface(steel,'mill',.44,.012,3,2);
surface(zinc,'galvanized',.55,.021,2,3);
surface(gold,'enamel',.32,.006,2,4);
const iron=surface(mat(0x885d49,.66,.72),'rust',1.15,.048,1,6);
const aggregate=(base,grit)=>surface(mat(base,0,1),'rock',grit>.2?1.18:.57,grit,6,6);
// Batch rigid detail per material, leaving the moving assemblies independent.
function batch(parent){
 const buckets=new Map();
 for(const o of parent.children){
  if(!o.isMesh||o.children.length||o.isInstancedMesh||o.material.transparent)continue;
  if(!buckets.has(o.material))buckets.set(o.material,[]);
  buckets.get(o.material).push(o)
 }
 for(const [m,objects] of buckets){
  if(objects.length<3)continue;
  const parts=objects.map(o=>{
   o.updateMatrix();const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
   return g.applyMatrix4(o.matrix)
  });
  const all=mergeGeometries(parts,false);
  if(all){parent.remove(...objects);mesh(parent,all,m)}
  parts.forEach(g=>g.dispose())
 }
}
const cyl=(p,m,r,h,x,y,z,b=r,n=48)=>mesh(p,new T.CylinderGeometry(r,b,h,n),m,x,y,z);
const box=(p,m,w,h,d,x,y,z,r=0)=>mesh(p,r?new RoundedBoxGeometry(w,h,d,4,r):new T.BoxGeometry(w,h,d),m,x,y,z);
function shaft(p,m,r,h,z,b=r){let a=cyl(p,m,r,h,0,0,z,b);a.rotation.x=pi/2;return a}
function rod(p,m,a,b,r){
 const v=new V(...a),d=new V(...b).sub(v),c=cyl(p,m,r,d.length(),...v.addScaledVector(d,.5).toArray(),r,8);
 c.quaternion.setFromUnitVectors(new V(0,1,0),d.normalize());return c
}
// Loft twisted airfoil sections from a cylindrical root to a swept tip.
function foil(){
 const pos=[],uv=[],idx=[],N=40;
 const stations=[[0,1.53,1.53,0],[4,1.6,1.55,0],[9,2,1.25,-.4],[16,2.95,.87,-1.2],[23,2.77,.67,-1.1],[38,2.05,.46,-.68],[59,1.27,.26,.06],[72,.76,.16,.62],[76,.38,.1,1.14],[77,.06,.05,1.52]];
 stations.forEach(([y,w,h,o],j)=>{
  for(let i=0;i<N;i++){
   const a=2*pi*i/N,t=.43*(1-y/77)**2, x=Math.cos(a)*w+o;
   const z=Math.sin(a)*h*(1+.62*Math.cos(a)*clamp(y/15));
   pos.push(x*Math.cos(t)-z*Math.sin(t),y,x*Math.sin(t)+z*Math.cos(t)+2.5*(y/77)**2);
   uv.push(.5+.5*Math.cos(a),y/30);
   if(j){let b=(j-1)*N+i,c=(j-1)*N+(i+1)%N;idx.push(b,b+N,c,c,b+N,c+N)}
  }
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g
}
const bladeShape=foil();
function turbine(parent){
 const root=group(parent),sections=[];
 for(let i=0;i<3;i++){
  const g=group(root,0,i*32,0);sections.push(g);
  const r=3.45-.48*i;
  cyl(g,paint,r-.48,32,0,16,0,r);
  cyl(g,zinc,r+.025,.115,0,.06,0);
  cyl(g,paint,r+.05,.19,0,.23,0)
 }
 box(sections[0],shadow,1.46,3.55,.24,0,2.23,3.41,.1);
 box(sections[0],zinc,1.22,3.31,.27,0,2.21,3.44,.08);
 const top=group(root,0,98,0),shell=group(top);
 cyl(shell,zinc,2.32,.8,0,-1.98,0);
 box(shell,paint,5.5,4.7,12.4,0,.18,-2.62,.92);
 box(shell,zinc,4.8,.44,6,0,2.54,-4,.16);
 for(const x of [-2.16,2.16]){
  for(let i=0;i<5;i++)cyl(shell,zinc,.034,1.05,x,3.24,-6.7+i*1.35,.034,8);
  for(const y of [3.18,3.74])rod(shell,zinc,[x,y,-6.7],[x,y,-1.3],.038);
  const side=Math.sign(x)*2.75;
  for(const z of [-4.6,-1.2,1.3]){
   box(shell,steel,.025,3.04,.02,side,.24,z);
   for(let j=0;j<7;j++)rod(shell,zinc,[side,-1+j*.41,z+.067],[side*1.014,-1+j*.41,z+.067],.027)
  }
  for(const y of [-1.12,1.49])box(shell,steel,.018,.014,10.4,side,y,-2.62);
  box(shell,steel,.04,1.81,1.32,side,.1,.05);
  box(shell,paint,.051,1.74,1.26,side,.1,.05);
  box(shell,shadow,.082,.23,.055,side,.14,.53);
  for(const y of [-.54,.75])box(shell,zinc,.08,.19,.075,side,y,-.55);
  box(shell,shadow,.035,1.43,1.08,Math.sign(x)*2.75,.32,-3.4,.015);
  for(let i=0;i<8;i++)box(shell,zinc,.05,.06,1.1,Math.sign(x)*2.78,-.31+i*.18,-3.4)
 }
 for(let i=0;i<15;i++)box(shell,shadow,5.51,1.3,.105,0,.41,-7.2+i*.18);
 for(const x of [-1.6,1.6]){
  cyl(shell,zinc,.06,1.8,x,3.48,-6);
  cyl(shell,copper,.15,.25,x,4.4,-6)
 }
 const drive=group(top,0,0,3.55);
 shaft(drive,shadow,2.12,1.1,0);shaft(drive,zinc,2.27,.26,.65);
 shaft(drive,copper,1.94,.69,1.1);shaft(drive,zinc,1.41,.85,1.52);
 shaft(drive,steel,1,1.32,2.2);
 for(let i=0;i<24;i++){
  let a=pi*i/12;const bolt=shaft(drive,shadow,.095,.15,.82);bolt.position.set(2.07*Math.sin(a),2.07*Math.cos(a),.82)
 }
 const hub=group(top,0,0,6.1),blades=[];
 const cap=mesh(hub,new T.SphereGeometry(2.87,48,32),paint);cap.scale.z=1.27;
 for(const z of [.8,2.77]){
  const rad=2.87*Math.sqrt(1-(z/3.645)**2);
  mesh(hub,new T.TorusGeometry(rad,.015,6,80),zinc,0,0,z)
 }
 shaft(hub,zinc,.19,.06,3.64);
 for(let i=0;i<3;i++){
  const joint=group(hub);joint.rotation.z=2*pi*i/3;
  const g=group(joint,0,2.12,0);blades.push(g);
  cyl(g,steel,1.62,.42,0,.07,0);
  cyl(g,zinc,1.67,.17,0,.35,0);
  cyl(g,shadow,1.56,.078,0,.47,0);
  for(let j=0;j<32;j++)cyl(g,zinc,.044,.086,1.59*Math.sin(j*pi/16),.45,1.59*Math.cos(j*pi/16),.044,6);
  batch(g);
  mesh(g,bladeShape,paint,0,.4,0);
 }
 batch(shell);batch(drive);batch(hub);sections.forEach(batch);
 return {root,sections,top,shell,drive,hub,blades}
}
function setup(canvas,warm=false){
 const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 r.outputColorSpace=T.SRGBColorSpace;
 r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=warm?.94:1.02;
 const scene=new T.Scene(),cam=warm?new T.OrthographicCamera(-1,1,1,-1,.1,1200):new T.PerspectiveCamera(32,1,.1,2000);
 scene.add(new T.HemisphereLight(0xc9e0ff,0x665342,warm?.91:1.06));
 const sun=put(scene,new T.DirectionalLight(warm?0xffd498:0xffd09a,warm?5:4.15),8,4,warm?-3:5);
 put(scene,new T.DirectionalLight(0xb3dfff,warm?.55:.72),-4,2,-2);
 if(!warm)put(scene,new T.DirectionalLight(0xffe6bd,1.62),-2,3,-7);
 if(!warm){
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
  const res=innerWidth<851?1024:2048;
  sun.castShadow=true;sun.shadow.mapSize.set(res,res);
  sun.shadow.normalBias=.023;sun.shadow.bias=-.00015;scene.add(sun.target)
 }
 if(!warm&&!navigator.connection?.saveData){
  // Use the same photographed light field as the construction yard.
  let pending=false,attempts=0;
  function illuminate(){
   if(pending||scene.userData.day||attempts>=2)return;
   pending=true;attempts++;
   daylight().then(hdr=>{
    if(scene.environment&&scene.environment!==hdr)scene.environment.dispose();
    hdr.mapping=T.EquirectangularReflectionMapping;
    scene.userData.day=scene.environment=hdr;scene.environmentIntensity=.61;
    canvas.dispatchEvent(new Event('skyready'))
   }).catch(()=>{pending=false})
  }
  scene.userData.illuminate=illuminate;
  const near=new IntersectionObserver(([entry])=>{
   if(entry.isIntersecting){near.disconnect();illuminate()}
  },{rootMargin:'100% 0px'});
  near.observe(canvas)
 }
 // Use the site's coastal sky for indirect illumination and metallic reflections.
 const sky=getComputedStyle(document.documentElement).getPropertyValue('--hero').match(/data:image[^"')]+/);
 if(sky)new T.TextureLoader().load(sky[0],image=>{
  image.mapping=T.EquirectangularReflectionMapping;image.colorSpace=T.SRGBColorSpace;
  // Reconstruct a high intensity sun lobe over the photographic sky.
  const skyCanvas=document.createElement('canvas');skyCanvas.width=512;skyCanvas.height=256;
  const ctx=skyCanvas.getContext('2d');ctx.drawImage(image.image,0,0,512,256);
  const bytes=ctx.getImageData(0,0,512,256).data,hdr=new Uint16Array(bytes.length);
  for(let i=0;i<bytes.length;i+=4){
   const x=i/4%512,y=i>>11,sun=36*Math.exp(-((x-197)**2+(y-84)**2)/14);
   for(let c=0;c<3;c++)hdr[i+c]=T.DataUtils.toHalfFloat((bytes[i+c]/255)**2.2+sun*(1-c*.14));
   hdr[i+3]=15360
  }
  const skyMap=new T.DataTexture(hdr,512,256,T.RGBAFormat,T.HalfFloatType);
  skyMap.flipY=true;skyMap.mapping=image.mapping;skyMap.needsUpdate=true;
  if(!scene.environment){scene.environment=skyMap;scene.environmentIntensity=warm?.78:1.48}else skyMap.dispose();image.dispose();
  canvas.dispatchEvent(new Event('skyready'))
 });
 function view(size,x,y,z,angle,elevation,match=0){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const d=Math.min(navigator.connection?.saveData||navigator.deviceMemory<4?1:1.7,devicePixelRatio,(warm?1400:1850)/Math.max(w,h));
  if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d))r.setSize(Math.floor(w*d),Math.floor(h*d),false);
  let distance=420;
  if(warm){
   cam.right=size/2*Math.max(w/h,1);cam.top=size/2*Math.max(h/w,1);
   cam.left=-cam.right;cam.bottom=-cam.top
  }else{
   cam.aspect=w/h;
   const half=mix(.272*Math.max(h/w,1),.3375*Math.max(1,w/h*9/16),match);
   cam.fov=360/pi*Math.atan(half);distance=size/.544
  }
  if(!warm){
   cam.clearViewOffset();
   if(match&&w/h<16/9){
    const shift=(h*16/9-w)*.22*match;
    cam.setViewOffset(w,h,shift,0,w,h)
   }
  }
  cam.updateProjectionMatrix();
  cam.position.set(x+distance*Math.sin(angle)*Math.cos(elevation),y+distance*Math.sin(elevation),z+distance*Math.cos(angle)*Math.cos(elevation));
  if(!warm){
   const span=size*.78;
   sun.target.position.set(x,y,z);sun.position.set(x+175,y+103,z+72);
   Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:520});
   sun.shadow.camera.updateProjectionMatrix()
  }
  cam.lookAt(x,y,z);r.render(scene,cam)
 }
 return {scene,view,renderer:r}
}
function foundation(scene){
 const soil=group(scene),bars=group(scene),bolts=group(scene),pour=group(scene);
 const earth=aggregate('#6c5948',.6),gravel=aggregate('#97816a',.51),cement=aggregate('#aaa89d',.13);
 cyl(soil,earth,19.5,2,0,-5,0,18,96);
 cyl(soil,gravel,19.5,.44,0,-4,0,19.5,96);
 cyl(soil,cement,13,.28,0,-3.67,0,13,96);
 const apron=mesh(soil,new T.RingGeometry(13,19.5,96),earth,0,-3.75,0);
 apron.rotation.x=-pi/2;
 const bank=new T.CylinderGeometry(15.7,13,3.8,160,20,true),pos=bank.attributes.position;
 for(let i=0;i<pos.count;i++){
  const u=i%161,j=Math.floor(i/161),a=2*pi*u/160;
  const delta=(.18*Math.sin(a*7+j*.34)+.14*Math.sin(a*16)+.28*(random()-.5))*Math.sin(pi*j/20);
  pos.setXYZ(i,pos.getX(i)+Math.sin(a)*delta,pos.getY(i),pos.getZ(i)+Math.cos(a)*delta);
  bank.attributes.uv.setXY(i,u/32,j/70)
 }
 bank.computeVertexNormals();
 const rim=mesh(soil,bank,earth,0,-1.92,0);
 rim.material.side=T.DoubleSide;
 const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),gravel,1350),rock=new T.Object3D();
 for(let i=0;i<rocks.count;i++){
  const theta=random()*2*pi,h=random(),r=13.14+2.7*h,s=.045+.215*random();
  rock.position.set(Math.sin(theta)*r,-3.86+3.8*h,Math.cos(theta)*r);
  rock.rotation.set(random(),theta,random());rock.scale.set(s*1.52,s*.84,s);rock.updateMatrix();
  rocks.setMatrixAt(i,rock.matrix);rocks.setColorAt(i,new T.Color().setScalar(.28+.7*random()))
 }
 rocks.castShadow=rocks.receiveShadow=true;soil.add(rocks);
 const grade=mesh(soil,new T.RingGeometry(15.7,62,128),gravel,0,-.025,0);
 grade.rotation.x=-pi/2;
 const distance=mesh(soil,new T.RingGeometry(61.95,220,128,5),gravel,0,-.045,0);
 distance.rotation.x=-pi/2;
 const uv=distance.geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4,uv.getY(i)*4);
 const apronEdge=mesh(soil,new T.CylinderGeometry(62,60,5,128,1,true),earth,0,-2.53,0);
 for(let i=0;i<12;i++){
  const a=i*pi/6,x=16.5*Math.cos(a),z=16.5*Math.sin(a);
  cyl(soil,gold,.058,1,x,.5,z,.058,8);
  cyl(soil,paint,.06,.22,x,.72,z,.06,8);
 }
 for(let i=0;i<12;i++){
  const hoop=mesh(bolts,new T.TorusGeometry(3.63,.042,6,64),iron,0,-.17-i*.263,0);
  hoop.rotation.x=pi/2
 }
 for(let i=0;i<128;i++){
  let a=i*pi/64,x=Math.cos(a),z=Math.sin(a);
  rod(bars,steel,[x*3.84,-3.25,z*3.84],[x*12,-3.25,z*12],.067);
  rod(bars,iron,[x*3.84,-1.24,z*3.84],[x*12,-2.6,z*12],.044);
  rod(bars,steel,[x*12,-2.6,z*12],[x*12,-3.25,z*12],.065);
  if(i%2)continue;
  cyl(bolts,zinc,.09,3.78,x*3.48,-1.37,z*3.48,.09,16);
  for(const y of [.05,.31]){
   cyl(bolts,zinc,.164,.03,x*3.48,y-.078,z*3.48,.164,18)
  }
 }
 for(let i=0;i<48;i++){
  let r=3.86+i*.172;
  const ring=mesh(bars,new T.TorusGeometry(r,.036,6,112),i%7?iron:steel,0,-1.16-(r-3)*.167,0);ring.rotation.x=pi/2
 }
 mesh(bolts,new T.TorusGeometry(3.48,.11,8,96),steel,0,-.22,0).rotation.x=pi/2;
 batch(bars);batch(bolts);
 cyl(pour,cement,12.5,1.18,0,.59,0);
 cyl(pour,cement,4.65,1.64,0,2,0,12.5);
 cyl(pour,cement,4.65,.71,0,3.175,0);
 pour.position.y=-3.53;
 const fill=cyl(scene,gravel,16,.21,0,-.16,0,16,96);
 // Let the coastal plate take over as the camera moves out of the excavation.
 for(const m of [earth,gravel,cement])m.transparent=true;
 const cut=cyl(scene,earth,15.72,3.8,0,-1.92,0,13,128);
 // Section the actual three cast profiles. Each exposed radial face follows its slope.
 const core=group(scene,0,-3.53,0), jacket=cement.clone();
 jacket.transparent=false;
 const face=aggregate('#e0d8c5',.093);face.side=T.DoubleSide;
 const slices=pour.children.map(part=>{
  const {radiusTop:a,radiusBottom:b,height:h}=part.geometry.parameters;
  const wall=mesh(core,part.geometry.clone(),jacket,0,part.position.y,0);
  const border=new T.PlaneGeometry(1,h);
  const pos=border.attributes.position;
  for(let i=0;i<4;i++)pos.setX(i,(i%2)*(i<2?a:b));
  border.computeBoundingSphere();
  return {a,b,h,wall,ends:[0,1].map(()=>mesh(core,border,face,0,part.position.y,0))}
 });
 let extent=-1;
 function reveal(q){
  if(q===extent)return;extent=q;
  const hole=q*1.67*pi,start=-1.05+hole/2,arc=2*pi-hole;
  for(const {a,b,h,wall,ends} of slices){
   wall.geometry.dispose();wall.geometry=new T.CylinderGeometry(a,b,h,112,1,false,start,arc);
   ends.forEach((plane,i)=>{plane.visible=q>0;plane.rotation.y=start+i*arc-pi/2})
  }
 }
 return {soil,bars,bolts,pour,fill,cut,core,reveal,ground:[grade,distance]}
}
function crane(scene){
 const c=group(scene),tracks=group(c);
 for(let x of [-4,4])box(tracks,shadow,3,3,14,x,1.5,0,.65);
 box(c,gold,9,4,11,0,5,0,.4);
 box(c,shadow,7,3,7,-4,8,0);
 box(c,gold,3,3.8,4,3.6,8.6,3,.3);
 box(c,mat(0x174354,.42,.18),3.12,2.45,4.14,3.6,8.95,3,.22);
 for(let j=0;j<6;j++)box(c,zinc,6,.64,9,-4,10+j*.72,0,.1);
 const stays=[-1.6,1.6].map(z=>cyl(c,zinc,.085,1,0,0,z,.085,8));
 const boom=group(c,2,6,0);boom.rotation.z=-.255;
 for(let i=0;i<4;i++){
  const x=i%2?1.52:-1.52,z=i<2?1.52:-1.52;
  box(boom,gold,.34,130,.34,x,65,z);
  for(let j=0;j<26;j++){
   const s=j%2?1:-1;
   rod(boom,gold,[x*s,5*j,z],[x*-s,5*j+5,z],.13)
  }
 }
 box(boom,shadow,4,2.4,4,0,130,0);
 for(let i=0;i<26;i++){
  const y=5*i;
  for(const x of [-1.52,1.52]){
   rod(boom,gold,[x,y,-1.52],[x,y+5,1.52],.096);
   rod(boom,gold,[x,y,-1.52],[x,y,1.52],.105);
   cyl(boom,steel,.24,.26,x,y,1.52)
  }
 }
 const cable=group(c),hook=group(c);
 for(const x of [-.54,-.18,.18,.54])for(const z of [-.4,.4])cyl(cable,steel,.045,1,x,0,z,.045,8);
 box(hook,gold,1.5,2,1.2,0,0,0,.22);
 for(const x of [-.48,0,.48])for(const z of [-.6,.6])box(hook,shadow,.19,1.3,.03,x,0,z).rotation.z=-.29;
 mesh(hook,new T.TorusGeometry(.35,.11,8,32),zinc,0,-1.14,0);
 const sling=group(hook,0,-1.16,0);
 for(const x of [-1,1])for(const z of [-1,1]){
  rod(sling,shadow,[0,0,0],[x*1.6,-3,z*2.15],.081);
  rod(sling,zinc,[x*1.35,-2.53,z*1.82],[x*1.57,-2.95,z*2.11],.114);
  box(sling,gold,.42,.3,.38,x*1.6,-3,z*2.15,.048)
 }
 batch(boom);batch(hook);batch(sling);batch(cable);
 return {c,boom,hook,sling,tracks,lift(h,x,rig){
  sling.scale.y=1+rig*.78;
  const reach=32.8+x,high=6+Math.sqrt(130**2-reach**2);
  boom.rotation.z=-Math.asin(reach/130);
  for(const stay of stays){
   stay.position.x=(reach-4)/2;stay.position.y=(high+11)/2;
   stay.scale.y=Math.hypot(reach+8,high-11);
   stay.rotation.z=-Math.atan2(reach+8,high-11)
  }
  cable.scale.y=high-h;cable.position.set(2+reach,(high+h)/2,0);
  hook.position.set(2+reach,h,0)
 }}
}

const reduce=matchMedia('(prefers-reduced-motion: reduce)'),stop=()=>reduce.matches||document.documentElement.classList.contains('paused');
function hero(){
 const canvas=$('#mainRotor'),{scene,view}=setup(canvas,true),t=turbine(scene);
 t.root.rotation.y=.49;t.hub.rotation.z=.55;
 cyl(scene,mat(0x807d72),5,.45,0,0,0);
 const tex=document.createElement('canvas');tex.width=tex.height=128;
 const ctx=tex.getContext('2d'),g=ctx.createRadialGradient(64,64,3,64,64,64);
 g.addColorStop(0,'#000b');g.addColorStop(1,'#0000');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 mesh(scene,new T.PlaneGeometry(34,3),new T.MeshBasicMaterial({map:new T.CanvasTexture(tex),transparent:true,depthWrite:false}),-7,.1,1);
 let last=0,dirty=true;
 const resize=()=>dirty=true;
 canvas.addEventListener('skyready',resize);
 new ResizeObserver(resize).observe(canvas);
 function loop(now){
  requestAnimationFrame(loop);
  if(now-last<33||document.hidden||$('.hero').classList.contains('alt')||scrollY>$('.hero').offsetHeight)return;
  if(stop()&&!dirty){last=now;return}
  if(!stop())t.hub.rotation.z-=Math.min(65,now-last)*.0005;
  last=now;dirty=false;
  view(196,0,80,0,0,.052);
  $('.world').classList.add('rendered')
 }
 canvas.addEventListener('webglcontextlost',()=>$('.world').classList.remove('rendered'));
 requestAnimationFrame(loop)
}
const texts=[
 ['Tower','Torre','The steel shell supports the drivetrain and carries loads to the foundation.','La torre de acero sostiene el tren de potencia y transmite cargas a la cimentación.'],
 ['Nacelle','Góndola','The housing shelters the equipment at the top of the tower.','La carcasa protege los equipos situados sobre la torre.'],
 ['Drive shaft','Eje','The shaft transfers rotation from the hub to the drivetrain.','El eje transmite el giro del buje al tren de potencia.'],
 ['Rotor hub','Buje','The hub connects the three blade roots to the shaft.','El buje conecta las raíces de las tres palas con el eje.'],
 ['Blades','Palas','The airfoil twists along its length. Rotate the model to see the changing profile.','El perfil cambia a lo largo de la pala. Gira el modelo para ver su torsión.']
];
const steps=[
 ['Ground preparation','Preparación del terreno','The excavation exposes the bearing surface.','La excavación deja al descubierto la superficie de apoyo.'],
 ['Reinforcement','Armadura','Radial bars and steel rings form the reinforcement cage.','Las barras radiales y los anillos forman la armadura.'],
 ['Anchor cage','Anclajes','The bolt circle marks the connection to the tower.','Los pernos definen la unión con la torre.'],
 ['Concrete','Hormigonado','Concrete encloses the cage, leaving the anchor ends exposed.','El hormigón envuelve la armadura y deja los extremos de los pernos a la vista.'],
 ['Transport','Transporte','A long trailer carries a tubular section to the lifting area.','Un remolque lleva un tramo tubular a la zona de izado.'],
 ['Crawler crane','Grúa de orugas','The camera follows the tracks and counterweights up to the lattice boom.','La cámara recorre las orugas y los contrapesos hasta la pluma de celosía.'],
 ['Tower sections','Tramos de torre','The crane positions successive tower sections.','La grúa coloca los tramos de torre uno sobre otro.'],
 ['Nacelle lift','Izaje de góndola','The nacelle moves into position over the upper flange.','La góndola se sitúa sobre la brida superior.'],
 ['Hub lift','Montaje del buje','The hub aligns with the drive shaft.','El buje se alinea con el eje.'],
 ...[1,2,3].map(i=>['Blade '+i,'Pala '+i,'The crane aligns the blade root with the pitch bearing.','La grúa alinea la raíz de la pala con el rodamiento de paso.']),
 ['Assembly complete','Conjunto montado','The assembled turbine is shown before commissioning.','Así queda el aerogenerador montado antes de su puesta en marcha.']
];
let lang=()=>document.documentElement.lang==='es'?1:0;
function transport(scene){
 const truck=group(scene),glass=mat(0x163143,.55,.13),lamp=mat(0xffedc4);
 box(truck,steel,38,.44,2.7,0,1.31,0);
 box(truck,gold,3.8,3,2.85,18,2.48,0,.24);
 box(truck,glass,3.05,1.2,2.89,18.48,3,0,.15);
 box(truck,shadow,.13,1.14,2.21,19.93,1.61,0);
 for(const side of [-1,1]){
  box(truck,lamp,.14,.26,.45,19.95,1.28,side*1.14);
  box(truck,gold,34,.21,.12,-2,1.45,side*1.4);
  for(const x of [-18,-16.5,-15,-13.5,-12,12,13.5,18]){
   cyl(truck,shadow,.65,.49,x,.65,side*1.27).rotation.x=pi/2;
   cyl(truck,zinc,.36,.52,x,.65,side*1.28).rotation.x=pi/2;
  }
 }
 for(const x of [-14,10]){
  box(truck,gold,.64,.65,3.9,x,1.86,0);
  cyl(truck,steel,2.57,.21,x,4.35,0).rotation.z=pi/2
 }
 cyl(truck,paint,2.5,32,-2,4.35,0,2.28).rotation.z=pi/2;
 for(const x of [-18,14])cyl(truck,zinc,x<0?2.54:2.33,.16,x,4.35,0).rotation.z=pi/2;
 for(const x of [-14,10]){
   for(const z of [-1,1])rod(truck,steel,[x,1.53,1.48*z],[x,3.4,2.38*z],.085)
 }
 batch(truck);
 const shade=document.createElement('canvas');shade.width=256;shade.height=64;
 const ctx=shade.getContext('2d');ctx.filter='blur(6px)';ctx.fillStyle='#100c09b0';ctx.fillRect(12,14,232,36);
 mesh(truck,new T.PlaneGeometry(44,7),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false}),0,.01,0).rotation.x=-pi/2;
 return truck
}
function lab(){
 const canvas=$('#viewer'),range=$('#amount'),lab=$('#lab'),story=$('#story');
 let scene,view,t,f,lift,truck,ops,prepare,renderer,site,loading,prepared;
 try{
  ({scene,view,renderer}=setup(canvas));t=turbine(scene);f=foundation(scene);lift=crane(scene);truck=transport(scene);
  const init=()=>ops??=works(scene,f,lift,t.top,canvas,{group,cyl,mesh,rod,box,batch,steel,zinc,iron,gold,shadow,mat,surface,random});
  const ahead=new IntersectionObserver(([entry])=>{
   if(entry.isIntersecting){ahead.disconnect();init()}
  },{rootMargin:'115% 0px'});
  ahead.observe(canvas);
  prepare=init;
  canvas.hidden=false
 }catch(e){lab.classList.add('flat');console.warn('Static preview',e)}
 let detail=true,angle=-1.05,tilt=.22,chosen=2,p=0,drag,scale=1,flight=0;
 let transition=0,follow=0,target=0,lastTime=0,comparison=null;
 let framing=[41,101.8,9.04],moving=false;
 const focus=()=>{
  const s=+range.value/100;
  return [[104,60,0],[34,98+s*5,0],[41,98+s*5,6+s*4],[38,98+s*5,6.1+15*s],[195,98+s*5,6.1+15*s]][chosen]
 };
 function cancelFlight(){cancelAnimationFrame(flight);moving=false}
 const buttons=all('#pieces button'),modes=all('#modes button');
 let sliced=false,scrollRequested=false;
 const slice=$('#sectionMode'),picker=$('#chapters'), label=$('#lab h2');
const jobs=[
 ['Anchor cage','Jaula de anclajes','Lower the cage','Descenso de la jaula','Move the slider to align the bearing rings and lower the bolts into the reinforcement.','Alinea los anillos y baja los pernos entre las armaduras con el control.','Lowering','Descenso'],
 ['Concrete pour','Vertido de hormigón','Follow the hose','Sigue la manguera','Watch the mix cover the steel. Switch to close-up to track the point of discharge.','Observa cómo la mezcla cubre el acero. Acerca la cámara para seguir la descarga.','Pour','Vertido'],
 ['Nacelle lift','Izado de góndola','Seat the nacelle','Encaje de la góndola','Follow the hook as the crane lifts, moves over the tower and lowers the nacelle onto the flange.','Sigue el gancho durante la elevación, la aproximación y el descenso sobre la brida.','Lift','Izado']
];
const phases=[
 [['Align the rings','Alineación'],['Lower the cage','Descenso'],['Release the slings','Desenganche']],
 [['Fill the base','Losa inferior'],['Form the slope','Tramo inclinado'],['Finish the pedestal','Pedestal']],
 [['Raise the nacelle','Elevación'],['Move over the tower','Aproximación'],['Seat the nacelle','Encaje en la brida']]
];
const panels=all('#operations button'),lens=$('#lensBtn'),run=$('#runOp');
let job=-1,macroView=false,cycle=0,previous=0,zoomFlight=0,focusMix=0;
const progress=[43,56,60];
function freeze(){
 if(!cycle)return;
 cancelAnimationFrame(cycle);cycle=previous=0;
 run.textContent='▶';run.setAttribute('aria-pressed','false')
}
function advance(now){
 if(job<0||document.hidden){freeze();return}
 const q=Math.min(100,progress[job]+Math.min(100,now-(previous||now))/[105,220,165][job]);
 previous=now;
 range.value=q.toFixed(1);progress[job]=q;draw();
 if(+range.value>=100)freeze();else cycle=requestAnimationFrame(advance)
}
run.onclick=()=>{
 if(cycle)return freeze();
 if(+range.value>=100)range.value=progress[job]=0;
 run.textContent='Ⅱ';run.setAttribute('aria-pressed','true');
 cycle=requestAnimationFrame(advance)
};
lens.onclick=()=>{
 cancelAnimationFrame(zoomFlight);
 macroView=!macroView;
 const start=performance.now(),from=focusMix;
 function frame(now){
  const u=stop()?1:ramp(now-start,0,620);
  focusMix=mix(from,+macroView,u);draw();
  if(u<1)zoomFlight=requestAnimationFrame(frame)
 }
 frame(start)
};
panels.forEach((b,i)=>b.onclick=()=>{
 cancelFollow();
 lab.classList.remove('still');$('#compare').setAttribute('aria-pressed','false');
 mode(false,false,i);
 p=([2,3,7][i]+progress[i]*.0093)/13;
 const b=story.getBoundingClientRect(),h=b.height-lab.offsetHeight;
 if(!lab.classList.contains('expanded'))
  scrollTo({top:scrollY+b.top-72+(!stop()&&h>10?(.15+.85*p)*h:0),behavior:'instant'})
});
function openOperation(){
 const i=['#anchors','#pour','#hoist'].indexOf(location.hash);
 if(i>=0&&!lab.classList.contains('flat'))panels[i].click()
}
addEventListener('hashchange',openOperation);
all('[data-op]').forEach(a=>a.addEventListener('click',()=>{if(location.hash===a.hash)openOperation()}));
new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)freeze()}).observe(canvas);
 function menuLabels(){
  picker.replaceChildren(...steps.map((s,i)=>new Option(String(i+1).padStart(2,'0')+'   '+s[lang()],i)));
  picker.lang=lang()?'es':'en'
 }
 function jump(i){
  cancelFollow();cancelFlight();
  i=(i+steps.length)%steps.length;
  p=(i+(i===3?.79:i===7?.74:.55))/steps.length;
  lab.classList.remove('still');$('#compare').setAttribute('aria-pressed','false');
  mode(false);
  // Keep the scroll playhead aligned after a manual seek.
  const b=story.getBoundingClientRect(),h=b.height-lab.offsetHeight;
  if(!stop()&&h>10&&!lab.classList.contains('expanded'))
   scrollTo({top:scrollY+b.top-72+(.15+.85*p)*h,behavior:'instant'})
 }
 picker.onchange=()=>jump(picker.selectedIndex);
 $('#earlier').onclick=()=>jump(picker.selectedIndex-1);
 $('#later').onclick=()=>jump(picker.selectedIndex+1);
 slice.onclick=()=>{cancelFollow();mode(false,true)};

 // Limit decoder work to one pending seek. Keep the 3D view live under the plate.
 const arrival=$('#arrival'),crawler=$('#crawler');
 let craneTime=0,craneAlpha=0;
 function seekCrane(){
  if(!crawler.readyState||crawler.seeking)return;
  if(Math.abs(crawler.currentTime-craneTime)>.022){crawler.currentTime=craneTime;return}
  if(crawler.readyState>=2)crawler.style.opacity=craneAlpha
 }
 crawler.onloadeddata=crawler.onseeked=seekCrane;
 let desired=0,alpha=0;
 function syncArrival(){
  if(!arrival.readyState||arrival.seeking)return;
  if(Math.abs(arrival.currentTime-desired)>.022){arrival.currentTime=desired;return}
  if(arrival.readyState>=2)arrival.style.opacity=alpha
 }
 arrival.onloadeddata=arrival.onseeked=syncArrival;
 function draw(){
  const active=job>=0,amount=+range.value/100;
  const clock=active?[2+.96*amount,3+.93*amount,7+.991*amount][job]:sliced?3.8:p*13;
  if(!detail){prepare?.();scene?.userData.illuminate?.()}
  ops?.reset();
  if(lab.classList.contains('working')!==active)lab.classList.toggle('working',active);
  panels.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===job)));
  if(active){
   lens.textContent=(macroView?['Wide view','Plano general']:['Close-up','Primer plano'])[lang()];
   lens.setAttribute('aria-pressed',String(macroView));
   $('#opLabel').textContent=jobs[job][6+lang()]
  }
  if(picker.lang!==(lang()?'es':'en')){menuLabels();scrollRequested=false}
  const heading=active?jobs[job]:sliced?['Foundation section','Corte de la base']:detail?['Inside a turbine','Anatomía de una turbina']:['Building a turbine','Montaje de la turbina'];
  if(label.textContent!==heading[lang()])label.textContent=heading[lang()];
  if(lab.classList.contains('sliced')!==sliced)lab.classList.toggle('sliced',sliced);
  if(f)f.core.visible=sliced;
  if(detail||clock<4.115||clock>5.865){
   canvas.removeAttribute('data-site');prepared=null
  }
  if(!active&&!detail&&!sliced&&renderer&&!loading&&clock>1.8&&clock<6.4&&!navigator.connection?.saveData){
   loading=makeSite(renderer,canvas).then(fn=>{site=fn;draw()}).catch(e=>console.warn('Using lightweight construction view',e))
  }
  if(detail||clock<4.8||clock>6.2){craneAlpha=0;crawler.style.opacity=0}
  if(active||detail||sliced||clock<3.65||clock>5.33){alpha=0;arrival.style.opacity=0}
  const comparing=detail&&lab.classList.contains('still');
  if(comparing&&!comparison){
   comparison={value:range.value,angle,tilt,scale};
   range.value=0;angle=-.79;tilt=.21;scale=1
  }else if(!comparing&&comparison){
   if(detail){range.value=comparison.value;angle=comparison.angle;tilt=comparison.tilt;scale=comparison.scale}
   comparison=null
  }
  let l=lang(),k=detail?chosen:Math.min(12,Math.floor(clock)),entry=(detail?texts:steps)[k];
  if(sliced)entry=['Inside the concrete','Interior del hormigón','Move the slider to expose the steel cage and the tower anchor bolts. Drag to inspect the cut.','Abre el corte con el control para ver la armadura y los pernos de la torre. Arrastra para girar.'];
  if(active){
   const [first,second]=[[.24,.916],[.335,.80],[.46,.75]][job];
   entry=[...phases[job][amount<first?0:amount<second?1:2],...jobs[job].slice(4,6)]
  }
  picker.selectedIndex=k;
  range.setAttribute('aria-valuetext',entry[l]+' '+Math.round(range.value)+'%');
  if($('#partName').textContent!==entry[l]){
   const caption=$('#lab .part');
   caption.classList.remove('refresh');void caption.offsetWidth;caption.classList.add('refresh');
   lab.dataset.shot=detail?'hub':k===0?'road':k<4?'base':k===4?'arrival':k===5?'crawler':k<12?'lift':'coast';
   $('#partName').textContent=entry[l];$('#partText').textContent=entry[l+2];
   $('#counter').textContent=active?('0'+(job+1)+' / 03'):sliced?(l?'SECCIÓN 3D':'3D SECTION'):String(k+1).padStart(2,'0')+' / '+(detail?'05':'13');
   $('#staticView').style.backgroundImage='var(--'+lab.dataset.shot+')'
  }
  lab.classList.toggle('building',!detail);
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',chosen===i));
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',!active&&i===(sliced?2:Number(!detail))));
  $('#readout').textContent=Number(range.value).toFixed(0)+'%';
  range.style.setProperty('--value',range.value+'%');
  if(!view||!t||!f||!lift||(!detail&&!ops))return;
  f.bolts.rotation.y=0;f.bolts.position.x=0;
  const {sections,top,hub,drive,shell,blades}=t;
  const spread=detail?+range.value/100*(1-ramp(transition,0,.51)):0;
  for(const o of [f.cut,f.soil,f.pour,f.fill,f.bars,f.bolts])o.visible=!detail;
  lift.c.visible=false;
  for(const g of [...sections,top,hub])g.visible=true;
  sections.forEach((o,i)=>o.position.set(0,i*32,0));
  shell.position.set(0,0,0);top.position.set(0,98+spread*5,0);
  drive.position.z=3.55+spread*7;hub.position.z=6.1+spread*15;hub.position.y=0;
  hub.rotation.z=comparing?.49:-.42;truck.visible=false;blades.forEach(g=>{g.visible=true;g.position.set(0,2.12+spread*6,0)});
  if(detail){
   if(!moving)framing=focus();
   const away=ramp(transition,0,.7),down=ramp(transition,.28,.97);
   const [span,height,depth]=comparing?[30+16*spread,98+spread*5,1.3+6*spread]:framing;
   view(mix(span*scale,172,away),0,mix(height,10,down),
     depth*(1-away),angle+.47*away,tilt+.34*down);return
  }
  if(sliced){
   for(const g of [...sections,top,f.fill,f.cut,f.soil,f.pour])g.visible=false;
   f.bars.position.y=f.bolts.position.y=0;f.bars.visible=f.bolts.visible=true;
   f.reveal(+range.value/100);
   lab.style.setProperty('--coastal',0);
   view(30*scale,0,-1.7,0,angle,tilt+.24);
   return
  }
  const phase=clock-clamp(clock-5), transit=active?0:ramp(phase,3.95,4.03)*(1-ramp(phase,4.94,5.28));
  const take=clamp((phase-3.93)/1.1);
  if(!active&&phase>2.7&&phase<5.31&&!arrival.hasAttribute('src')&&!navigator.connection?.saveData){
   arrival.preload='auto';arrival.src='film/arrival.'+(arrival.canPlayType('video/mp4; codecs="avc1.42E01E"')?'mp4':'webm')+'?v=6';
  }
  desired=Math.round(95*take)/24;
  const lock=1-ramp(Math.abs(angle+1.05)+Math.abs(tilt-.22)+Math.abs(scale-1),0,site?.014:.085);
  if(clock>3.9&&clock<6.2&&!crawler.hasAttribute('src')&&!navigator.connection?.saveData){
   crawler.preload="auto";crawler.src=arrival.src.replace('arrival.','crawler.')
  }
  alpha=active?0:ramp(clock,3.94,4.13)*(1-ramp(clock,5.07,5.2))*lock;
  craneTime=Math.round(71*clamp(clock-5))/24;
  craneAlpha=ramp(clock,4.93,5.07)*(1-ramp(clock,5.85,6.09))*lock;
  if(!craneAlpha)crawler.style.opacity=0;else if(crawler.readyState>=2)crawler.style.opacity=craneAlpha;
  if(clock>4.8&&clock<6.2)seekCrane();
  if(!alpha)arrival.style.opacity=0;else if(arrival.readyState>=2)arrival.style.opacity=alpha;
  if(transit)syncArrival();
  if(site&&clock>=4.115&&clock<=5.865){
   const crane=clock>=5,video=crane?crawler:arrival;
   canvas.dataset.site=crane?'crawler':'arrival';
   if(lock<1||video.readyState<2||prepared!==video||Math.abs(clock-5)<.1){
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio,1.65,1650/Math.max(w,h));
    if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d))renderer.setSize(Math.floor(w*d),Math.floor(h*d),false);
    site(crane,crane?craneTime*24/71:desired*24/95,angle+1.05,tilt-.22,scale,video)
    prepared=video;
   }
   return
  }
  const u=phase<4?phase:phase<5?4:phase<8?phase-1:phase<11?7:phase-4;
  truck.visible=!active&&phase>3.94&&phase<5.2;
  truck.position.set(-8+15*take-55*(1-ramp(phase,3.75,3.94))+65*ramp(phase,5.01,5.2),0,13);
  lab.style.setProperty('--coastal',Math.max(transit,ramp(u,3.8,4.62)));
  const opacity=1-ramp(u,4.12,4.85);
  f.cut.visible=u<.92;
  f.cut.position.y=-1.92-3.8*ramp(u,0,.92);
  f.cut.scale.x=f.cut.scale.z=1-.18*ramp(u,0,.92);
  f.soil.visible=opacity>0;
  f.fill.visible=!active&&opacity>0&&u>3.94;
  f.fill.position.y=-3.6+3.44*ramp(u,3.94,4.1);
  f.soil.children.forEach(o=>{if(o.material.transparent)o.material.opacity=opacity});
  f.pour.visible=u<4.85;
  f.bars.visible=u>.9&&u<4.12;
  f.bolts.visible=u>1.93&&u<4.85;
  f.bars.position.y=(1-ramp(u,.9,1.9))*7;
  let nozzle;
  if(u<4.85)nozzle=ops.foundation(u);
  if(job===0||job===1){
   for(const g of [...sections,top])g.visible=false;
   lab.style.setProperty('--coastal',0);
   ops.sky();
   if(job===0){
    const y=f.bolts.position.y;
    view(mix(17,3.55,focusMix)*scale,(-2.94+f.bolts.position.x)*focusMix,mix(y*.8-.48,y-.24,focusMix),1.84*focusMix,angle,tilt+.27-.1*focusMix)
   }else{
    const sweep=Math.atan2(Math.sin(nozzle.theta+1.05),Math.cos(nozzle.theta+1.05));
    view(mix(31,4.65,focusMix)*scale,nozzle.x*focusMix,mix(-1.7,Math.max(nozzle.y+.45,-1.82),focusMix),nozzle.z*focusMix,angle+sweep*focusMix,tilt+.59-.25*focusMix)
   }
   return
  }
  const away=ramp(phase,4.72,5.42),leave=ramp(u,7,7.58);
  lift.c.visible=phase>=4.8&&u<7.65;
  lift.c.position.set(-34.8-55*(1-ramp(phase,4.8,5.19))+175*leave,0,-5);
  let hook=40,reach=0;
  lift.c.rotation.y=lift.hook.rotation.y=lift.tracks.rotation.y=0;
  lift.tracks.position.set(0,0,0);
  sections.forEach((g,i)=>{
    const a=4+i/3, q=clamp((u-a)*3);
    g.visible=u>=a&&phase>=5;g.position.x=17*(1-ramp(q,.12,.65));
    g.position.y=32*i*ramp(q,0,.48)+12*Math.sin(q*pi);
    if(u>=a&&u<a+1/3){hook=g.position.y+36;reach=g.position.x}
  });
  lift.c.position.z=0;
  top.visible=u>=5;
  const rig=ramp(u,4.94,5)*(1-ramp(u,6,6.08));
  top.position.x=20*(1-ramp(u,5.45,5.72))+.14*rig*Math.sin(10*u)*(1-ramp(u,5.72,5.96));
  top.position.y=4+98*ramp(u,5,5.51)-4*ramp(u,5.75,5.98);
  if(u>=5&&u<6){ops.lifting();hook=top.position.y+7.26+rig*2.34;reach=top.position.x;lift.c.position.z=-2.44}
  hub.visible=u>=6;
  hub.rotation.z=-pi/3*ramp(u,6,6.8);
  hub.position.y=-53*(1-ramp(u,6,6.65))+5*Math.sin(pi*clamp(u-6));
  hub.position.z=6.1+27*(1-ramp(u,6.58,7));
  if(u>=6){hook=top.position.y+hub.position.y+6+13*leave;lift.c.position.z=hub.position.z}
  const index=Math.min(2,Math.max(0,Math.floor(phase-8))),q=clamp(phase-8-index);
  hub.rotation.z=-pi/2*ramp(phase,7,8)-2*pi/3*(index+(index<2?ramp(q,.82,1):0))-pi*ramp(phase,11,12);
  blades.forEach((g,i)=>{
    g.visible=phase>=8+i;
    if(i!==index||phase<8||phase>=11)return;
    const rise=ramp(q,0,.52),seat=ramp(q,.53,.78);
    g.position.set(92*(1-rise)-.6*Math.sin(pi*rise),2.12+7*(1-seat),14*(1-ramp(q,.32,.6)));
    hook=98-g.position.x+5.7+10*ramp(q,.78,.97);
    reach=24+g.position.y;lift.c.position.z=6.1+g.position.z
  });
  const parked=active?0:ramp(phase,3.94,4)*(1-ramp(phase,5,5.24));
  lift.c.scale.setScalar(1-.63*parked);
  if(parked){
   lift.c.visible=true;
   lift.c.position.lerp(new V(-5,0,-1),parked);
   hook=mix(hook,24,parked);reach=mix(reach,34,parked)
  }
  if(u>=5&&u<6){
   // A stationary crawler undercarriage with slewing upperworks. Resolve boom reach
   // from the world-space hook target and keep the load aligned with the flange.
   const dx=32.8+top.position.x,dz=34-2.44,yaw=Math.atan2(dz,dx);
   lift.c.position.set(-32.8-2*Math.cos(yaw),0,-34-2*Math.sin(yaw));
   lift.c.rotation.y=-yaw;
   lift.hook.rotation.y=lift.tracks.rotation.y=yaw;
   lift.tracks.position.set(2-2*Math.cos(yaw),0,2*Math.sin(yaw));
   reach=Math.hypot(dx,dz)-32.8
  }
  lift.lift(hook,reach,rig);
  if(job===2){
   const {x,y}=top.position;
   const near=ramp(amount,.47,.86);
   view(mix(155,26-7*near,focusMix)*scale,mix(-7,x,focusMix),mix(65,y+3-2*near,focusMix),mix(-13,-2.44,focusMix),angle+.87+.91*focusMix,tilt-.12-.145*focusMix);
   return
  }
  const wide=ramp(u,5.48,6.18);
  // Follow the load into the upper flange, then pull back for rotor rigging.
  const close=ramp(u,5.26,5.7)*(1-ramp(u,5.98,6.27));
  const macro=ramp(u,1.75,2.52)*(1-ramp(u,2.79,3.23));
  const size=mix(39+119*away+54*wide,29,close)-21*macro;
  const centerY=mix(-2+71*away+23*wide-6*ramp(u,6.9,7.85),top.position.y-3,close);
  const alignment=ramp(phase,7.65,8.35)*(1-ramp(phase,10.8,11.6));
  // Match Blender's 30 mm lens, 36 mm gate and animated tracking target.
  const craneMix=ramp(clock,5.05,5.48)*(1-ramp(clock,5.64,6.22));
  if(craneMix){
   truck.visible=clock<5.24;
   lift.c.visible=true;
  }
  const dx=34-19*take,dz=37+9*take,dy=-1.5+6.4*take;
  view(mix(mix(size+18*transition-35*alignment,.544*Math.hypot(dx,dy,dz),transit),13,craneMix)*scale,mix(mix(mix(-9*away*(1-leave),top.position.x-4,close)+23*alignment,-2+8*take,transit),-3,craneMix),mix(mix(centerY,5.7,transit),7,craneMix),13*transit-14*craneMix,
    angle+1.05+mix(-.62+.59*p+1.28*close,Math.atan2(dx,dz),transit),
    tilt-.22+mix(.77-.61*away-.21*close-.31*macro,Math.atan2(dy,Math.hypot(dx,dz)),transit),transit)
 }
 function mode(isDetail,cut=false,operation=-1){
  freeze();cancelAnimationFrame(zoomFlight);focusMix=0;job=operation;macroView=false;
  sliced=cut;scrollRequested=false;
  cancelFlight();detail=isDetail;range.value=job>=0?progress[job]:cut?47:detail?76:Math.round(p*100);angle=-1.05;tilt=.22;scale=1;draw()
 }
 function handoff(value){
  transition=value;
  $('#viewport').style.setProperty('--bridge',ramp(value,.45,.96))
 }
 let tour=0;
 $('#pause').addEventListener('click',()=>pauseTour());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTour()});
 const play=$('#tour');
 function pauseTour(){freeze();cancelAnimationFrame(tour);tour=0;play.textContent='▶';play.setAttribute('aria-pressed','false')}
 play.onclick=()=>{
  if(tour){pauseTour();return}
  cancelFollow();if(detail||p>=.999)p=0;mode(false);
  let prev=performance.now();
  function frame(now){
   p=Math.min(1,p+Math.min(90,now-prev)/45500);prev=now;range.value=Math.round(p*100);draw();
   if(p===1)pauseTour();else tour=requestAnimationFrame(frame)
  }
  play.textContent='Ⅱ';play.setAttribute('aria-pressed','true');tour=requestAnimationFrame(frame)
 };
 function cancelFollow(){
  pauseTour();
  cancelAnimationFrame(follow);follow=0;lastTime=0;handoff(0)
 }
 function track(now){
  follow=0;
  if(stop()||lab.classList.contains('expanded')){cancelFollow();draw();return}
  const dt=lastTime?now-lastTime:17;lastTime=now;
  const delta=target-p;
  p=Math.abs(delta)<.0006?target:p+delta*(1-Math.exp(-dt/65));
  range.value=Math.round(p*100);draw();
  if(p!==target)follow=requestAnimationFrame(track);else lastTime=0
 }
 function scroll(){
  const b=story.getBoundingClientRect(),h=b.height-lab.offsetHeight;
  if(h<10||stop()||lab.classList.contains('expanded'))return;
  if(b.top>75||b.bottom<70){if(transition){cancelFollow();draw()}return}
  if(sliced||job>=0){if(!scrollRequested)return;mode(false)}
  pauseTour();
  const ratio=(72-b.top)/h;
  if(ratio<.15){
   cancelFollow();handoff(ramp(ratio,.025,.15));
   if(!detail){p=0;mode(true)}else draw();
   return
  }
  const n=clamp((ratio-.15)/.85);
  handoff(1-ramp(n,0,.073));
  if(detail){cancelFlight();p=n;mode(false)}
  target=n;
  if(!follow)follow=requestAnimationFrame(track)
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
  cancelFollow();cancelFlight();chosen=i;
  const from=[framing[0]*scale,...framing.slice(1)],to=focus(),start=performance.now();
  scale=1;
  function fly(now){
   const q=stop()?1:ramp(now-start,0,680);
   moving=q<1;framing=from.map((v,j)=>mix(v,to[j],q));draw();
   if(moving)flight=requestAnimationFrame(fly)
  }
  fly(start)
 });
 modes.slice(0,2).forEach((b,i)=>b.onclick=()=>{cancelFollow();mode(i===0)});
 range.oninput=()=>{cancelFollow();cancelFlight();if(job>=0)progress[job]=+range.value;else if(!detail&&!sliced)p=range.value/100;draw()};
 $('#reset').onclick=()=>{cancelFollow();angle=-1.05;tilt=.22;scale=1;draw()};
 function zoom(n){pauseTour();scale=Math.max(.42,Math.min(2.4,scale*n));draw()}
 $('#closer').onclick=()=>zoom(.8);$('#farther').onclick=()=>zoom(1.25);
 canvas.onpointerdown=e=>{pauseTour();drag=[e.clientX,e.clientY,angle,tilt];canvas.setPointerCapture(e.pointerId)};
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointermove=e=>{if(!drag)return;angle=drag[2]+(drag[0]-e.clientX)*.009;tilt=Math.min(.91,Math.max(-.46,drag[3]+(e.clientY-drag[1])*.006));draw()};
 canvas.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();angle+=(e.key==='ArrowRight')*.15-(e.key==='ArrowLeft')*.15;tilt=Math.max(-.46,Math.min(.91,tilt+(e.key==='ArrowUp')*.1-(e.key==='ArrowDown')*.1));draw()};
 all('[data-mode]').forEach(a=>a.onclick=e=>{
  e.preventDefault();cancelFollow();const n=Number(a.dataset.mode);p=[0,.25,.58,.99,.29][n]||0;mode(n===0,n===4);
  const b=story.getBoundingClientRect();scrollTo({top:scrollY+b.top-72+(n&&!stop()?.15+.85*p:0)*Math.max(0,b.height-lab.offsetHeight),behavior:'instant'})
 });
 const expand=$('#expand');
 function enlarge(open){
  cancelFollow();
  lab.classList.toggle('expanded',open);
  expand.setAttribute('aria-pressed',String(open));
  document.querySelectorAll('header,footer,main > :not(#story)').forEach(el=>el.inert=open);
  if(!open)expand.focus({preventScroll:true});
  draw()
 }
 expand.onclick=()=>enlarge(!lab.classList.contains('expanded'));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lab.classList.contains('expanded'))enlarge(false)});
 function resume(e){
  if((!sliced&&job<0)||scrollRequested||e.ctrlKey||e.defaultPrevented)return;
  // A passive wheel event can arrive after the compositor has changed scrollY.
  if(e.type==='wheel'){
   if(!e.deltaY)return;
   scrollRequested=true;
   requestAnimationFrame(()=>{if(sliced||job>=0)scroll()});
   return
  }
  if(e.type==='keydown'&&!['PageUp','PageDown','Space','ArrowUp','ArrowDown','Home','End'].includes(e.code))return;
  if(!e.target.closest('button,input,select,a,canvas'))scrollRequested=true
 }
 for(const event of ['wheel','touchstart','keydown','pointerdown'])addEventListener(event,resume,{passive:true});
 addEventListener('scroll',scroll,{passive:true});
 new ResizeObserver(draw).observe(canvas);
 new MutationObserver(draw).observe(lab,{attributes:true,attributeFilter:['class']});
 canvas.addEventListener('skyready',draw);
 new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang','class']});
 mode(true);
 if(location.hash)requestAnimationFrame(openOperation)
}
try{hero()}catch(e){console.warn('Vector preview',e)}
lab();
