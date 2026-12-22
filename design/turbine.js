import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)];
const V=T.Vector3, pi=Math.PI, clamp=x=>Math.min(1,Math.max(0,x)), ease=t=>t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t, ramp=(v,a,b)=>ease(clamp((v-a)/(b-a)));
function put(parent,obj,x=0,y=0,z=0){parent.add(obj);obj.position.set(x,y,z);return obj}
const group=(p,...v)=>put(p,new T.Group(),...v);
const mat=(color,metalness=.1,roughness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness});
const paint=mat(0xe4e9e9,.15,.29),shadow=mat(0x263e48),zinc=mat(0x8c9ca2,.42),copper=mat(0xe88642,.28),gold=mat(0xffad23),steel=mat(0x526265,.4),stone=mat(0xb2b0a7,0,.9),lime=mat(0xc3ee69);
function mesh(p,g,m,...v){
 const o=put(p,new T.Mesh(g,m),...v);
 o.castShadow=o.receiveShadow=!m.transparent;
 return o
}
// Fine aggregate and steel mill grain, generated once and shared across views.
function grain(material,amplitude,repeat){
 let seed=127;
 const data=new Uint8Array(256*256);
 for(let i=0;i<data.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  data[i]=seed>>>24
 }
 const tex=new T.DataTexture(data,256,256,T.RedFormat);
 tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.repeat.set(repeat,repeat);tex.generateMipmaps=true;
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.needsUpdate=true;material.bumpMap=tex;material.bumpScale=amplitude;
 return material
}
grain(stone,.16,4);grain(steel,.045,2);grain(zinc,.022,2);
const iron=grain(mat(0x885034,.5,.58),.16,2);
function aggregate(base,grit){
 const surface=document.createElement('canvas');surface.width=surface.height=512;
 const ctx=surface.getContext('2d');
 ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
 let seed=127;
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 for(let i=0;i<58000;i++){
  const size=i<1500?rand()*11:rand()*1.7;
  ctx.fillStyle=rand()<.5?'#241905':'#fff6dd';ctx.globalAlpha=(i<1500?.08:.36)*rand();
  ctx.fillRect(rand()*512,rand()*512,size,size*.8)
 }
 const tex=new T.CanvasTexture(surface);tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.repeat.set(3,3);tex.colorSpace=T.SRGBColorSpace;
 const material=grain(mat(0xffffff,0,.96),grit,4);material.map=tex;
 return material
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
 const pos=[],idx=[],N=32;
 const stations=[[0,1.53,1.53,0],[4,1.6,1.55,0],[9,2,1.25,-.4],[16,2.95,.87,-1.2],[23,2.77,.67,-1.1],[38,2.05,.46,-.68],[59,1.27,.26,.06],[72,.76,.16,.62],[76,.38,.1,1.14],[77,.06,.05,1.52]];
 stations.forEach(([y,w,h,o],j)=>{
  for(let i=0;i<N;i++){
   const a=2*pi*i/N,t=.43*(1-y/77)**2, x=Math.cos(a)*w+o;
   const z=Math.sin(a)*h*(1+.62*Math.cos(a)*clamp(y/15));
   pos.push(x*Math.cos(t)-z*Math.sin(t),y,x*Math.sin(t)+z*Math.cos(t)+2.5*(y/77)**2);
   if(j){let b=(j-1)*N+i,c=(j-1)*N+(i+1)%N;idx.push(b,b+N,c,c,b+N,c+N)}
  }
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g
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
  for(const z of [-4.6,-1.2,1.3])box(shell,zinc,.04,2.75,.032,Math.sign(x)*2.75,.32,z);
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
 shaft(hub,zinc,.19,.06,3.64);
 for(let i=0;i<3;i++){
  const joint=group(hub);joint.rotation.z=2*pi*i/3;
  const g=group(joint,0,2.12,0);blades.push(g);
  cyl(g,steel,1.62,.42,0,.07,0);
  cyl(g,zinc,1.67,.17,0,.35,0);
  mesh(g,bladeShape,paint,0,.4,0);
 }
 return {root,sections,top,shell,drive,hub,blades}
}
function setup(canvas,warm=false){
 const r=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 r.outputColorSpace=T.SRGBColorSpace;
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,1200);
 scene.add(new T.HemisphereLight(0xc9e0ff,0x594431,warm?1.12:1.27));
 const sun=put(scene,new T.DirectionalLight(warm?0xffd498:0xffdfae,warm?5:3.85),8,4,warm?-3:5);
 put(scene,new T.DirectionalLight(0xb3dfff,warm?.55:1.27),-4,2,-2);
 if(!warm){
  r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  sun.shadow.normalBias=.023;sun.shadow.bias=-.00015;scene.add(sun.target)
 }
 // Use the site's coastal sky for indirect illumination and metallic reflections.
 const sky=getComputedStyle(document.documentElement).getPropertyValue('--hero').match(/data:image[^"')]+/);
 if(sky)new T.TextureLoader().load(sky[0],image=>{
  image.mapping=T.EquirectangularReflectionMapping;image.colorSpace=T.SRGBColorSpace;
  scene.environment=image;scene.environmentIntensity=warm?.48:.72;
  canvas.dispatchEvent(new Event('skyready'))
 });
 function view(size,x,y,z,angle,elevation){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const d=Math.min(1.7,devicePixelRatio,1400/Math.max(w,h));
  if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d))r.setSize(Math.floor(w*d),Math.floor(h*d),false);
  cam.right=size/2*Math.max(w/h,1);cam.top=size/2*Math.max(h/w,1);
  cam.left=-cam.right;cam.bottom=-cam.top;cam.updateProjectionMatrix();
  cam.position.set(x+420*Math.sin(angle)*Math.cos(elevation),y+420*Math.sin(elevation),z+420*Math.cos(angle)*Math.cos(elevation));
  if(!warm){
   const span=size*.78;
   sun.target.position.set(x,y,z);sun.position.set(x+148,y+149,z+83);
   Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:520});
   sun.shadow.camera.updateProjectionMatrix()
  }
  cam.lookAt(x,y,z);r.render(scene,cam)
 }
 return {scene,view}
}
function foundation(scene){
 const soil=group(scene),bars=group(scene),bolts=group(scene),pour=group(scene);
 const earth=aggregate('#6c5948',.6),gravel=aggregate('#97816a',.51),cement=aggregate('#aaa89d',.13);
 cyl(soil,earth,19.5,2,0,-5,0,18,96);
 cyl(soil,gravel,19.5,.44,0,-4,0,19.5,96);
 cyl(soil,cement,13,.28,0,-3.67,0,13,96);
 const apron=mesh(soil,new T.RingGeometry(13,19.5,96),earth,0,-3.75,0);
 apron.rotation.x=-pi/2;
 const rim=mesh(soil,new T.CylinderGeometry(15.7,13,3.8,96,1,true),earth,0,-1.92,0);
 rim.material.side=T.DoubleSide;
 const grade=mesh(soil,new T.RingGeometry(15.7,62,128),gravel,0,-.025,0);
 grade.rotation.x=-pi/2;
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
 for(let i=0;i<56;i++){
  let a=i*pi/28,x=Math.cos(a),z=Math.sin(a);
  rod(bars,steel,[x*2,-3.25,z*2],[x*12,-3.25,z*12],.067);
  rod(bars,iron,[x*3,-1.1,z*3],[x*12,-2.6,z*12],.068);
  rod(bars,steel,[x*12,-2.6,z*12],[x*12,-3.25,z*12],.065);
  cyl(bolts,zinc,.105,3.7,x*3.48,-1.37,z*3.48,.105,8);
  cyl(bolts,copper,.155,.19,x*3.48,.24,z*3.48,.155,6)
 }
 for(let i=0;i<32;i++){
  let r=3.1+i*.287;
  const ring=mesh(bars,new T.TorusGeometry(r,.055,6,80),i%4?iron:steel,0,-1.09-(r-3)*.167,0);ring.rotation.x=pi/2
 }
 mesh(bolts,new T.TorusGeometry(3.48,.18,8,64),steel,0,.05,0).rotation.x=pi/2;
 cyl(pour,cement,12.5,1.18,0,.59,0);
 cyl(pour,cement,4.65,1.64,0,2,0,12.5);
 cyl(pour,cement,4.65,.71,0,3.175,0);
 pour.position.y=-3.53;
 const fill=cyl(scene,gravel,16,.21,0,-.16,0,16,96);
 // Let the coastal plate take over as the camera moves out of the excavation.
 for(const m of [earth,gravel,cement])m.transparent=true;
 return {soil,bars,bolts,pour,fill}
}
function crane(scene){
 const c=group(scene);
 for(let x of [-4,4])box(c,shadow,3,3,14,x,1.5,0,.65);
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
 const cable=cyl(c,zinc,.25,1,34.8,0,0),hook=group(c);
 box(hook,gold,1.5,2,1.2,0,0,0,.22);
 for(const x of [-1,1])for(const z of [-1,1])
  rod(hook,gold,[0,-.8,0],[x*1.6,-4,z*2.15],.105);
 return {c,lift(h,x){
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
 ['Tower sections','Tramos de torre','The crane positions successive tower sections.','La grúa coloca los tramos de torre uno sobre otro.'],
 ['Nacelle lift','Izaje de góndola','The nacelle moves into position over the upper flange.','La góndola se sitúa sobre la brida superior.'],
 ['Rotor lift','Izaje del rotor','In this illustration the blades and hub rise together.','En este ejemplo las palas y el buje se elevan juntos.'],
 ['Assembly complete','Conjunto montado','The assembled turbine is shown before commissioning.','Así queda el aerogenerador montado antes de su puesta en marcha.']
];
let lang=()=>document.documentElement.lang==='es'?1:0;
function lab(){
 const canvas=$('#viewer'),range=$('#amount'),lab=$('#lab'),story=$('#story');
 let scene,view,t,f,lift;
 try{
  ({scene,view}=setup(canvas));t=turbine(scene);f=foundation(scene);lift=crane(scene);
  canvas.hidden=false
 }catch(e){lab.classList.add('flat');console.warn('Static preview',e)}
 let detail=true,angle=-1.05,tilt=.22,chosen=2,p=0,drag,scale=1,flight=0;
 let framing=[41,101.8,9.04],moving=false;
 const focus=()=>{
  const s=+range.value/100;
  return [[104,60,0],[34,98+s*5,0],[41,98+s*5,6+s*4],[38,98+s*5,6.1+15*s],[195,98+s*5,6.1+15*s]][chosen]
 };
 function cancelFlight(){cancelAnimationFrame(flight);moving=false}
 const buttons=all('#pieces button'),modes=all('#modes button');
 function draw(){
  let l=lang(),k=detail?chosen:Math.min(7,Math.floor(p*8)),entry=(detail?texts:steps)[k];
  if($('#partName').textContent!==entry[l]){
   lab.dataset.shot=detail?'hub':k===0?'road':k<4?'base':k<7?'lift':'coast';
   $('#partName').textContent=entry[l];$('#partText').textContent=entry[l+2];
   $('#counter').textContent='0'+(k+1)+' / 0'+(detail?5:8);
   $('#staticView').style.backgroundImage='var(--'+lab.dataset.shot+')'
  }
  lab.classList.toggle('building',!detail);
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',chosen===i));
  modes.forEach((b,i)=>b.setAttribute('aria-pressed',i===Number(!detail)));
  $('#readout').textContent=range.value+'%';
  range.style.setProperty('--value',range.value+'%');
  if(!view||!t||!f||!lift)return;
  const {sections,top,hub,drive,shell,blades}=t;
  const spread=detail?+range.value/100:0;
  Object.values(f).forEach(o=>o.visible=!detail);lift.c.visible=false;
  for(const g of [...sections,top,hub])g.visible=true;
  sections.forEach((o,i)=>o.position.y=i*32);
  shell.position.set(0,0,0);top.position.y=98+spread*5;
  drive.position.z=3.55+spread*7;hub.position.z=6.1+spread*15;hub.position.y=0;
  hub.rotation.z=-.42;blades.forEach(g=>g.position.y=2.12+spread*6);
  if(detail){
   if(!moving)framing=focus();
   view(framing[0]*scale,0,framing[1],framing[2],angle,tilt);return
  }
  const u=p*8;
  const opacity=1-ramp(u,4.12,4.85);
  f.soil.visible=opacity>0;
  f.fill.visible=opacity>0&&u>3.88;
  f.soil.children.forEach(o=>{if(o.material.transparent)o.material.opacity=opacity});
  f.pour.visible=u<4.85;
  f.bars.visible=u>.9&&u<4.12;
  f.bolts.visible=u>1.93&&u<4.85;
  f.bars.position.y=(1-ramp(u,.9,1.9))*7;
  f.bolts.position.y=(1-ramp(u,1.93,2.88))*9;
  f.pour.scale.y=Math.max(.001,ramp(u,2.97,3.8));
  const away=ramp(u,3.61,4.52),arrive=ramp(u,3.65,4.1),leave=ramp(u,6.99,7.65);
  lift.c.visible=u>=3.65&&u<7.65;
  lift.c.position.set(-34.8-55*(1-arrive+leave),0,-5);
  let hook=40,reach=0;
  sections.forEach((g,i)=>{
    const a=4+i/3, q=clamp((u-a)*3);
    g.visible=u>=a;g.position.x=17*(1-ramp(q,.12,.65));
    g.position.y=32*i*ramp(q,0,.48)+12*Math.sin(q*pi);
    if(u>=a&&u<a+1/3){hook=g.position.y+36;reach=g.position.x}
  });
  lift.c.position.z=0;
  top.visible=u>=5;
  top.position.x=20*(1-ramp(u,5.55,5.86));
  top.position.y=4+105*ramp(u,5,5.64)-11*ramp(u,5.83,6);
  if(u>=5&&u<6){hook=top.position.y+6.6;reach=top.position.x}
  hub.visible=u>=6;
  hub.rotation.z=-pi/3*ramp(u,6,6.8);
  hub.position.y=-53*(1-ramp(u,6,6.65))+5*Math.sin(pi*clamp(u-6));
  hub.position.z=6.1+27*(1-ramp(u,6.58,7));
  if(u>=6){hook=top.position.y+hub.position.y+6+22*leave;lift.c.position.z=hub.position.z}
  lift.lift(hook,reach);
  const wide=ramp(u,5.48,6.18);
  // Follow the load into the upper flange, then pull back for rotor rigging.
  const close=ramp(u,5.25,5.72)*(1-ramp(u,5.91,6.23));
  const macro=ramp(u,1.75,2.52)*(1-ramp(u,2.79,3.23));
  const size=mix(39+119*away+54*wide,43,close)-16*macro;
  const centerY=mix(-2+71*away+23*wide-6*ramp(u,6.9,7.85),top.position.y-3,close);
  view(size*scale,mix(-9*away*(1-leave),top.position.x-4,close),centerY,0,
    angle+1.05-.62+.59*p+.83*close,tilt+.55-.61*away-.21*close-.24*macro)
 }
 function mode(isDetail){
  cancelFlight();detail=isDetail;range.value=detail?76:Math.round(p*100);angle=-1.05;tilt=.22;scale=1;draw()
 }
 function scroll(){
  const b=story.getBoundingClientRect(),h=b.height-lab.offsetHeight;
  if(h<10||stop()||b.top>75||b.bottom<70)return;
  const ratio=(72-b.top)/h;
  if(ratio<.15){if(!detail&&p>0){p=0;mode(true)}return}
  const n=clamp((ratio-.15)/.85);
  if(Math.abs(n-p)<.0002)return;
  p=n;mode(false)
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
  cancelFlight();chosen=i;
  const from=[framing[0]*scale,...framing.slice(1)],to=focus(),start=performance.now();
  scale=1;
  function fly(now){
   const q=stop()?1:ramp(now-start,0,680);
   moving=q<1;framing=from.map((v,j)=>mix(v,to[j],q));draw();
   if(moving)flight=requestAnimationFrame(fly)
  }
  fly(start)
 });
 modes.forEach((b,i)=>b.onclick=()=>mode(i===0));
 range.oninput=()=>{cancelFlight();if(!detail)p=range.value/100;draw()};
 $('#reset').onclick=()=>{angle=-1.05;tilt=.22;scale=1;draw()};
 function zoom(n){scale=Math.max(.42,Math.min(2.4,scale*n));draw()}
 $('#closer').onclick=()=>zoom(.8);$('#farther').onclick=()=>zoom(1.25);
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,angle,tilt];canvas.setPointerCapture(e.pointerId)};
 canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointermove=e=>{if(!drag)return;angle=drag[2]+(drag[0]-e.clientX)*.009;tilt=Math.min(.91,Math.max(-.46,drag[3]+(e.clientY-drag[1])*.006));draw()};
 canvas.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();angle+=(e.key==='ArrowRight')*.15-(e.key==='ArrowLeft')*.15;tilt=Math.max(-.46,Math.min(.91,tilt+(e.key==='ArrowUp')*.1-(e.key==='ArrowDown')*.1));draw()};
 all('[data-mode]').forEach(a=>a.onclick=e=>{
  e.preventDefault();const n=Number(a.dataset.mode);p=[0,.34,.72,.99][n]||0;mode(n===0);
  const b=story.getBoundingClientRect();scrollTo({top:scrollY+b.top-72+(n&&!stop()?.15+.85*p:0)*Math.max(0,b.height-lab.offsetHeight),behavior:'instant'})
 });
 addEventListener('scroll',scroll,{passive:true});
 new ResizeObserver(draw).observe(lab);
 canvas.addEventListener('skyready',draw);
 new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['lang','class']});
 mode(true)
}
try{hero()}catch(e){console.warn('Vector preview',e)}
lab();
