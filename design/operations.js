import * as T from 'three';
const pi=Math.PI,sin=Math.sin,cos=Math.cos,clamp=x=>Math.min(1,Math.max(0,x));
const ramp=(x,a,b)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};

// Dimensions here belong only to the illustrative model. Y=0 is the tower seat.
export function works(scene,f,crane,top,canvas,kit){
 const {group,cyl,mesh,rod,box,batch,steel,zinc,iron,gold,mat,surface,random}=kit;
 const mill=surface(mat(0x9ca5ab,.78,.35),'mill',.64,.008,5,3);
 const dark=surface(mat(0x302d28,.2,.79),'rubber',.64,.02,3,7);
 const enamel=surface(mat(0xd05e18,.37,.45),'enamel',.5,.018,5,2);
 const wet=surface(mat(0x807d72,.04,.48),'wet',.67,.031,7,7);
 const cage=group(f.bolts),suspend=group(f.bolts),pump=group(scene),form=group(scene);
 function band(parent,m,r,w,h,y){
  const profile=[[0,0],[w,0],[w,h],[0,h],[0,0]].map(([x,v])=>new T.Vector2(r+x,v));
  return mesh(parent,new T.LatheGeometry(profile,144),m,0,y,0)
 }
 // Galvanised bearing rings, double nuts, centring blocks and temporary rigging.
 band(cage,mill,3.2,.56,.11,-3.19);
 band(cage,steel,3.21,.54,.093,-.064);
 // Form a continuous helical crest above each chamfered nut.
 const thread=new T.BufferGeometry(),points=[],indices=[],uvs=[];
 for(let i=0;i<=144;i++){
  const a=i*pi/12;
  for(let j=0;j<3;j++){
   const r=j===1?.101:.089;
   points.push(r*sin(a),.378+.021*i/24+j*.009,r*cos(a));uvs.push(i/24,j/2);
   const v=i*3+j;
   if(i&&j)indices.push(v-4,v-1,v,v,v-3,v-4)
  }
 }
 thread.setAttribute('position',new T.Float32BufferAttribute(points,3));
 thread.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));thread.setIndex(indices);thread.computeVertexNormals();
 const screws=new T.InstancedMesh(thread,zinc,64);
 screws.castShadow=screws.receiveShadow=true;cage.add(screws);
 const nut=new T.LatheGeometry([[0,-.066],[.131,-.066],[.155,-.046],[.155,.044],[.13,.066],[0,.066]].map(([r,y])=>new T.Vector2(r,y)),6);
 const fastener=mill.clone();fastener.flatShading=true;
 for(let i=0;i<64;i++){
  const a=i*pi/32,x=sin(a),z=cos(a);
  screws.setMatrixAt(i,new T.Matrix4().makeTranslation(x*3.48,0,z*3.48));
  for(const y of [.062,.31])mesh(cage,nut,fastener,x*3.48,y,z*3.48).rotation.y=a+.6*random();
  cyl(cage,zinc,.16,.12,x*3.48,-3.24,z*3.48,.16,6);
  cyl(cage,steel,.14,.12,x*3.48,-2.99,z*3.48,.14,6);
  cyl(cage,mill,.11,2.77,x*3.48,-1.55,z*3.48,.11,12);
  for(const y of [-.14,-2.91])cyl(cage,dark,.128,.045,x*3.48,y,z*3.48,.128,12);
  cyl(cage,zinc,.163,.03,x*3.48,.128,z*3.48,.163,24);
  if(i%8===0){
   box(cage,enamel,.08,.019,.51,3.48*sin(a+.048),.037,3.48*cos(a+.048)).rotation.y=a+.048;
   const b=a+pi/4;
   rod(cage,iron,[3.69*x,-3.1,3.69*z],[3.69*sin(b),-.14,3.69*cos(b)],.032)
  }
  if(i%16===0){
   const shoe=mesh(suspend,new T.TorusGeometry(.23,.061,8,24),gold,x*3.48,.41,z*3.48);
   shoe.rotation.y=a;
   box(suspend,gold,.52,.24,.31,x*3.48,.2,z*3.48,.035).rotation.y=a;
   rod(suspend,steel,[x*3.48,.57,z*3.48],[0,7.56,0],.041)
  }
 }
 cyl(suspend,gold,.43,1,0,7.94,0);
 for(const x of [-.19,.19])cyl(suspend,steel,.05,30,x,23,0);
 batch(cage);batch(suspend);
 // Reusable shutters and paired clamping rails around the footing.
 for(let i=0;i<80;i++){
  const a=i*pi/40,x=sin(a),z=cos(a);
  box(form,i%2?steel:mill,1,.985,.08,x*12.56,-3.03,z*12.56).rotation.y=a;
  box(form,gold,.074,1.14,.11,x*12.72,-2.96,z*12.72).rotation.y=a+.039;
  if(i%4===0)rod(form,steel,[x*12.64,-2.55,z*12.64],[x*13,-3.55,z*13],.044)
 }
 for(const y of [-3.32,-2.74])band(form,steel,12.61,.08,.085,y);
 batch(form);
 // A flexible end hose hanging from a rigid supply pipe. The tip follows the fresh surface.
 const hose=group(pump),flow=group(hose);
 cyl(hose,dark,.144,3.47,0,1.735,0);
 cyl(hose,enamel,.141,18,0,12.48,0);
 for(const y of [.09,.26,3.4,3.58,5.1,10.18]){
  cyl(hose,y<1?mill:gold,.176,.125,0,y,0);
  for(const x of [-.17,.17])box(hose,zinc,.065,.09,.13,x,y,0)
 }
 batch(hose);
 // Give the stream an irregular edge without changing the rigid hose.
 const stream=new T.CylinderGeometry(.131,.205,1,22,17,true);
 const sp=stream.attributes.position;
 for(let i=0;i<sp.count;i++){
  const k=.86+.27*random();sp.setXYZ(i,sp.getX(i)*k,sp.getY(i),sp.getZ(i)*k)
 }
 stream.computeVertexNormals();
 mesh(flow,stream,wet,0,-.5,0);
 const drops=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),wet,84),tmp=new T.Object3D();
 pump.add(drops);
 const seeds=Array.from({length:drops.count},()=>[random(),random()*pi*2,random(),random()]);
 const front=new T.PlaneGeometry(1.95,1.95,42,42);
 front.rotateX(-pi/2);
 const impact=mesh(pump,front,wet);
 impact.frustumCulled=false;
 const panels=f.pour.children.map(o=>{
  const {height,radiusTop,radiusBottom}=o.geometry.parameters;
  // Only the moving cap needs to change. Reuse its topology and the original UVs.
  o.geometry.dispose();
  o.geometry=new T.CylinderGeometry(radiusTop,radiusBottom,height,112);
  o.geometry.computeBoundingSphere();
  return {o,height,radiusTop,radiusBottom,source:o.geometry.attributes.position.array.slice()}
 });
 for(const {o} of panels){o.material=wet;o.receiveShadow=true}
 // Displace a small patch around the impact point. Keep the cast profile fixed below it.
 function concrete(t){
  const height=3.53*(.002+.998*t),y=height-3.53;
  let radius=12.5;
  for(const {o,radiusTop:a,radiusBottom:b,height:h,source} of panels){
   const base=o.position.y-h/2, q=clamp((height-base)/h);
   o.visible=q>0;
   if(q>0)radius=b+(a-b)*q;
   if(o.userData.fill===q||!q)continue;
   o.userData.fill=q;
   const attr=o.geometry.attributes.position;
   for(let i=0;i<attr.count;i++){
    if(source[i*3+1]>0)attr.setXYZ(i,source[i*3]*radius/a,h*(q-.5),source[i*3+2]*radius/a)
   }
   attr.needsUpdate=true
  }
  const theta=-1.05+5*pi*t,rad=4.16+Math.max(0,radius-5.3)*(.52+.38*sin(15*t));
  const x=rad*sin(theta),z=rad*cos(theta),fall=Math.max(.82+.13*cos(t*18),-.58-(rad-3)*.167-y);
  hose.position.set(x,y+fall+4*ramp(t,.96,1),z);
  flow.scale.y=fall+.033;
  const a0=stream.attributes.position;
  for(let i=0;i<a0.count;i++){
   const h=Math.floor(i/23)/17,phi=(i%23)*pi/11;
   const r=.121+.056*h*h+.014*sin(36*h-175*t+phi*2)+.012*cos(29*h+phi*6-71*t);
   a0.setXYZ(i,r*sin(phi),.5-h,r*cos(phi))
  }
  a0.needsUpdate=true;stream.computeVertexNormals();
  const power=1-ramp(t,.94,.96);
  flow.visible=power>0;flow.scale.x=flow.scale.z=power;
  const r=Math.min(.99,(radius-rad)*.87);
  impact.position.set(x,y,z);impact.scale.set(r,1,r);
  const a=front.attributes.position;
  for(let i=0;i<a.count;i++){
   const d=Math.hypot(a.getX(i),a.getZ(i)),f=clamp(1-d);
   a.setY(i,-.006+power*f*f*(.235-.145*cos(15*d+1.6)+.04*sin(34*d-171*t)+.06*sin(52*a.getZ(i)+54*t)))
  }
  a.needsUpdate=true;front.computeVertexNormals();
  for(let i=0;i<seeds.length;i++){
   const [start,angle,v,k]=seeds[i],u=(start+t*29)%1,d=.12+r*u*(.3+.38*v);
   tmp.position.set(x+d*sin(angle),y+.086*(1-u)+power*(.45+k*.92)*u*(1-u),z+d*cos(angle));
   tmp.scale.setScalar(.011+.028*v);tmp.scale.y*=1.6;tmp.rotation.set(angle,u*6,k);tmp.updateMatrix();
   drops.setMatrixAt(i,tmp.matrix)
  }
  drops.instanceMatrix.needsUpdate=true;drops.frustumCulled=false;
  drops.visible=power>.1;
  return {x,y,z,theta}
 }
 // Travelling hook block with guide sheaves, pendant plates, roof lugs and access walkway.
 const {hook,boom,c,sling}=crane;
 const detail=group(crane.tracks),block=group(hook),lugs=group(top);
 for(const side of [-1,1]){
  for(let i=0;i<17;i++){
   const z=i*.78-6.24;
   box(detail,steel,3.25,.25,.71,4*side,2.98,z);
   for(const y of [.21,2.95])box(detail,dark,3.48,.19,.25,4*side,y,z);
   if(i%2===0){
    const wheel=cyl(detail,mill,1.05,.26,5.47*side,1.49,z,1.05,24);wheel.rotation.z=pi/2;
    cyl(detail,gold,.38,.31,5.52*side,1.49,z,.38,16).rotation.z=pi/2
   }
  }
  for(const n of [-1,1]){
   const x=side*1.6,z=-2.44+n*2.15;
   box(lugs,steel,.73,.11,.68,x,2.8,z,.04);
   mesh(lugs,new T.TorusGeometry(.24,.074,10,26),gold,x,3.01,z).rotation.y=-side*n*.44;
   const lock=mesh(sling,new T.TorusGeometry(.18,.046,8,24),zinc,x,-3.03,n*2.15);
   lock.rotation.y=1.57
  }
  for(let j=0;j<7;j++){
   const z=-4+j*1.3;
   cyl(detail,gold,.048,1.26,side*4.65,7.58,z,.048,10)
  }
  for(const y of [7.6,8.18])rod(detail,gold,[side*4.65,y,-4],[side*4.65,y,3.8],.05);
  for(const z of [-.35,0,.35]){
   cyl(block,zinc,.37,.125,side*.54,.87,z,.37,26).rotation.x=pi/2;
   cyl(boom,steel,.81,.21,side*.87,130,z,.81,26).rotation.x=pi/2
  }
  box(block,mill,1.68,.22,.11,0,.85,side*.63,.04);
  for(const x of [-.61,.61])cyl(block,zinc,.097,.14,x,.86,side*.7,.097,6).rotation.x=pi/2
 }
 batch(block);batch(detail);batch(lugs);batch(boom);
 // The far ground slopes into a ridgeline so the horizon stays continuous as the camera orbits.
 const yard=group(scene),land=new T.PlaneGeometry(3400,3400,220,220);
 const lp=land.attributes.position,lu=land.attributes.uv,tint=[];
 for(let i=0;i<lp.count;i++){
  const x=lp.getX(i),z=lp.getY(i),r=Math.hypot(x,z);
  const a=sin(.013*x+.009*z)*cos(.006*z-.005*x),b=sin(.032*x+.031*z)*cos(.041*x-.025*z);
  const h=ramp(r,155,780)*(40+29*a+8*b+3*random()+11*sin(z*.006))+ramp(r,100,250)*3*b;
  const path=clamp(1-Math.abs(x-15)/9);
  const height=h*(1-path*ramp(-z,30,85));
  lp.setZ(i,height);lu.setXY(i,x/68,z/68);
  const v=.34+.29*random()+.21*b+.11*sin(.1*x)+.12*a;
  tint.push(v*.91,v,v*.91)
 }
 land.setAttribute('color',new T.Float32BufferAttribute(tint,3));
 land.computeVertexNormals();
 const earth=mat(0x655f51,0,.98);earth.vertexColors=true;
 const hillside=mesh(yard,land,earth,0,-.26,0);
 hillside.rotation.x=-pi/2;hillside.castShadow=false;
 const hardstand=mesh(yard,new T.PlaneGeometry(95,77),mill,-8,-.12,-11);
 hardstand.rotation.x=-pi/2;
 const lane=mesh(yard,new T.PlaneGeometry(11,1540),mill,15,-.17,-772);
 lane.rotation.x=-pi/2;
 const roadbed=group(yard);
 // Crane mats, a tower pedestal, temporary fencing and laid-down tubular sections.
 cyl(roadbed,mill,5.1,.35,0,0,0,5.45,72);
 for(let i=0;i<23;i++)box(roadbed,i%2?steel:dark,18,.13,.86,-32.8,-.045,-44+.88*i);
 for(let i=0;i<30;i++){
  const x=-50+2.9*i;
  box(roadbed,i%3?mill:enamel,2.7,.73,.52,x,.28,23);
  box(roadbed,mill,2.68,.37,.31,x,.77,23);
  if(i%2===0)box(roadbed,gold,.12,1.4,.15,x,.66,23)
 }
 for(let i=0;i<3;i++){
  const x=-45+7*i;
  for(const z of [-5,14])box(roadbed,dark,6.6,.68,1.44,x,.19,z);
  const tube=cyl(roadbed,mat(0xbcbeb5,.24,.46),2.72,24,x,3.15,4,2.4,32);
  tube.rotation.x=pi/2;
  for(const z of [-8,16]){
   const flange=cyl(roadbed,mill,z>0?2.77:2.48,.21,x,3.15,z);
   flange.rotation.x=pi/2;
   cyl(roadbed,dark,z>0?2.48:2.22,.24,x,3.15,z).rotation.x=pi/2
  }
 }
 batch(roadbed);
 const seats=group(yard);
 band(seats,steel,1.54,.56,.14,95.99);
 for(let i=0;i<48;i++)cyl(seats,zinc,.06,.24,1.89*sin(i*pi/24),96.17,1.89*cos(i*pi/24),.06,8);
 batch(seats);
 // Keep the procedural surface usable offline or when the visitor requests reduced data.
 let started=false;
 function terrain(){
  if(started||navigator.connection?.saveData)return;
  started=true;
  const load=new T.TextureLoader();
  Promise.all(['diff','nor_gl','rough'].map(k=>load.loadAsync('film/lane-'+k+'.webp?v=6'))).then(maps=>{
   const [map,normalMap,roughnessMap]=maps;
   map.colorSpace=T.SRGBColorSpace;
   for(const t of maps){t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4}
   const floor=[...f.ground,hardstand,lane];
   const m=new T.MeshStandardMaterial({map,normalMap,roughnessMap,normalScale:new T.Vector2(.84,.84),color:0xa0aaa7});
   for(const o of floor){
    const g=o.geometry,uv=g.attributes.uv,p=g.attributes.position;
    for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/5.8,p.getY(i)/5.8);
    uv.needsUpdate=true;o.material=m;o.receiveShadow=true
   }
   load.loadAsync('film/rock-diff.webp?v=6').then(tex=>{
    tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
    earth.map=tex;earth.color.setHex(0xb4bfac);earth.needsUpdate=true;
    canvas.dispatchEvent(new Event('skyready'))
   }).catch(()=>{});
   canvas.dispatchEvent(new Event('skyready'))
  }).catch(()=>{})
 }
 function reset(){
  suspend.visible=pump.visible=form.visible=yard.visible=lugs.visible=false;
  scene.background=null;scene.fog=null
 }
 const haze=new T.FogExp2(0xabbccb,.0019),overcast=new T.Color(0xcadbe7);
 function sky(){
  scene.background=scene.userData.day||overcast;scene.backgroundIntensity=.76;scene.backgroundBlurriness=.035
  scene.fog=haze
 }
 function foundation(u){
  const place=ramp(u,2,2.88),t=clamp((u-3)/.93);
  terrain();
  suspend.visible=u>=2&&u<2.96;
  suspend.position.y=3*ramp(u,2.88,2.96);
  f.bolts.position.y=7.6*(1-place);
  f.bolts.rotation.y=.17*(1-place);
  f.bolts.position.x=.58*(1-ramp(u,2,2.44));
  form.visible=u>=2.89&&u<4;
  f.pour.visible=u>=3;
  pump.visible=u>=3&&u<3.93;
  if(u>=3)return concrete(t)
 }
 function lifting(){
  terrain();yard.visible=lugs.visible=true;sky()
 }
 return {reset,foundation,lifting,sky}
}
