import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';

const url=n=>'film/'+n+'?v=6';
const attribute=(geo,k,data,n=3)=>geo.setAttribute(k,new T.BufferAttribute(data,n));
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
async function unpack(){
 const response=await fetch(url('site.bin'));
 if(!response.ok)throw Error('Site mesh '+response.status);
 return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
let light;
export const daylight=()=>light??=new HDRLoader().loadAsync(url('sky.hdr')).catch(e=>{light=null;throw e});
export async function makeSite(renderer,canvas){
 const loader=new T.TextureLoader();
 async function soil(name){
  const [map,normalMap,roughnessMap]=await Promise.all(['diff','nor_gl','rough'].map(m=>loader.loadAsync(url(name+'-'+m+'.webp'))));
  for(const image of [map,normalMap,roughnessMap]){
   image.wrapS=image.wrapT=T.RepeatWrapping;image.anisotropy=4
  }
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,normalMap,roughnessMap,normalScale:new T.Vector2(.83,.83)})
 }
 const [data,sky,bed,lane]=await Promise.all([unpack(),daylight(),soil('rock'),soil('lane')]);
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(45,1,.2,600);
 sky.mapping=T.EquirectangularReflectionMapping;
 scene.background=scene.environment=sky;scene.environmentIntensity=.39;scene.backgroundIntensity=.74;
 const axis=new T.Group(),truck=new T.Group();scene.add(axis);axis.rotation.x=-Math.PI/2;axis.add(truck);
 const len=new Uint32Array(data,0,1)[0],header=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,len)));
 let offset=4+len;
 const wheelMeshes=[],matrix=new T.Object3D();
 for(const group of header.groups){
  const {kind,name,count,indices,origin,span,color,metal,rough}=group;
  const raw=new Uint16Array(data,offset,count*6),signed=new Int16Array(data,offset,count*6);
  const position=new Float32Array(count*3),normal=new Float32Array(count*3);
  for(let i=0;i<count;i++)for(let j=0;j<3;j++){
   position[i*3+j]=origin[j]+raw[i*6+j]*span[j]/65535;
   normal[i*3+j]=signed[i*6+3+j]/32767
  }
  const geo=new T.BufferGeometry();
  attribute(geo,'position',position);attribute(geo,'normal',normal);
  offset+=count*12;geo.setIndex(new T.BufferAttribute(new Uint32Array(data,offset,indices),1));offset+=indices*4;
  const material=new T.MeshStandardMaterial({color:new T.Color(...color),metalness:metal,roughness:rough});
  // Fine object-space breakup of powder coat and galvanized metal. Keep the pattern fixed on moving parts.
  if(metal>.18&&!name.includes('glass')&&name!=='Running light'){
   material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 localP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocalP=position;');
    shader.fragmentShader=`varying vec3 localP;
     float hashSite(vec3 p){
      p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
     }
     float mottling(vec3 p){
      vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      vec3 d=vec3(1.,0.,0.);
      return mix(mix(mix(hashSite(i),hashSite(i+d.xyy),f.x),mix(hashSite(i+d.yxy),hashSite(i+d.xxy),f.x),f.y),
        mix(mix(hashSite(i+d.yyx),hashSite(i+d.xyx),f.x),mix(hashSite(i+d.yxx),hashSite(i+d.xxx),f.x),f.y),f.z);
     }
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     float mill=.6*mottling(localP*9.)+.4*mottling(localP*24.);
     diffuseColor.rgb*=.49+.87*mill;
     roughnessFactor=clamp(roughnessFactor+(mill-.5)*.51,.12,.87);`)
   };
  }
  if(name==='Running light')material.emissive.setRGB(5,3.6,1.8);
  const o=kind==='wheel'?new T.InstancedMesh(geo,material,header.wheels.length):new T.Mesh(geo,material);
  if(kind==='wheel')wheelMeshes.push(o);
  o.castShadow=o.receiveShadow=true;
  (kind==='crane'?axis:truck).add(o)
 }
 // Same grid, millimetre elevations, UV scales and material assignment as in Blender.
 const heights=new Int16Array(data,offset,341*401),zones=new Uint8Array(data,offset+heights.byteLength);
 const xyz=new Float32Array(heights.length*3),faces=[[],[]];
 for(let i=0;i<heights.length;i++){
  const x=i%401,y=Math.floor(i/401);
  xyz.set([x*.4-80,y*.4-58,heights[i]/1000],3*i);
  if(x&&y)faces[zones[(y-1)*400+x-1]].push(i-402,i-401,i,i-402,i,i-1)
 }
 for(let k=0;k<2;k++){
  const geo=new T.BufferGeometry(),uv=new Float32Array(heights.length*2);
  for(let j=0;j<uv.length;j++)uv[j]=xyz[Math.floor(j/2)*3+j%2]/(k?2.48:90);
  attribute(geo,'position',xyz);attribute(geo,'uv',uv,2);geo.setIndex(faces[k]);geo.computeVertexNormals();
  const o=new T.Mesh(geo,k?lane:bed);o.receiveShadow=true;axis.add(o)
 }
 for(const cluster of header.rocks){
  const geo=new T.BufferGeometry();attribute(geo,'position',new Float32Array(cluster.vertices.flat()));geo.setIndex(cluster.indices);geo.computeVertexNormals();
  const o=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:0x665d4d,roughness:.88}),cluster.instances.length);
  cluster.instances.forEach(([x,y,z,a,b,c,r],i)=>{
   matrix.position.set(x,y,z);matrix.scale.set(a,b,c);matrix.rotation.set(0,0,r);matrix.updateMatrix();o.setMatrixAt(i,matrix.matrix)
  });
  o.receiveShadow=o.castShadow=true;axis.add(o)
 }
 matrix.scale.setScalar(1);
 const sun=new T.DirectionalLight(new T.Color(1,.63,.32),8.35);
 sun.position.set(80,38,-13);sun.castShadow=true;sun.shadow.mapSize.setScalar(innerWidth<760?1024:2048);
 Object.assign(sun.shadow.camera,{left:-36,right:36,top:36,bottom:-36,near:1,far:170});sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=.018;sun.shadow.bias=-.00015;scene.add(sun);
 const fill=new T.DirectionalLight(new T.Color(.62,.81,1),.82);fill.position.set(-4,6,5);scene.add(fill);
 // Reproject the paused exposure through the original 36 mm film gate for the first few degrees of orbit.
 const projection=new T.Matrix4(),textures=new Map();
 const coating=new T.ShaderMaterial({
  uniforms:{image:{value:null},gate:{value:projection},weight:{value:1}},
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:`uniform mat4 gate; varying vec4 clip;
   void main(){vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
     p=instanceMatrix*p;
    #endif
    clip=gate*modelMatrix*p;
    gl_Position=projectionMatrix*modelViewMatrix*p;}`,
  fragmentShader:`uniform sampler2D image;uniform float weight;varying vec4 clip;
   void main(){vec2 uv=clip.xy/clip.w*.5+.5;
    float edge=max(abs(uv.x-.5),abs(uv.y-.5));
    if(clip.w<=0.||edge>=.5)discard;
    gl_FragColor=vec4(texture2D(image,uv).rgb,weight*(1.-smoothstep(.46,.5,edge)));}`
 });
 const origin=new T.Vector3(),target=new T.Vector3(),orbit=new T.Spherical(),plateCam=new T.PerspectiveCamera();
 return (crane,t,yaw,pitch,scale,video)=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const travel=15*t;
  truck.visible=!crane;truck.position.x=-8+travel;
  if(!crane){
   header.wheels.forEach(([x,y,z],i)=>{
    matrix.position.set(x,y,z);matrix.rotation.set(0,-Math.sign(y)*travel/.66,y>0?Math.PI:0,'ZYX');matrix.updateMatrix();
    wheelMeshes.forEach(o=>o.setMatrixAt(i,matrix.matrix))
   });
   wheelMeshes.forEach(o=>o.instanceMatrix.needsUpdate=true)
  }
  if(crane){origin.set(11-6*t,2.4+1.9*t,4+5*t);target.set(-4+2*t,4.4+4.2*t,-14)}
  else{origin.set(32-11*t,4.2+6.4*t,37+9*t);target.set(-2+8*t,5.7,0)}
  const fov=360/Math.PI*Math.atan(9/16*18/(crane?38:30));
  plateCam.fov=fov;plateCam.aspect=16/9;plateCam.position.copy(origin);plateCam.lookAt(target);
  plateCam.updateProjectionMatrix();plateCam.updateMatrixWorld();projection.multiplyMatrices(plateCam.projectionMatrix,plateCam.matrixWorldInverse);
  const fullW=Math.max(w,h*16/9),fullH=fullW*9/16;
  camera.fov=fov;camera.setViewOffset(fullW,fullH,(fullW-w)*(crane?.5:.72),(fullH-h)/2,w,h);
  orbit.setFromVector3(origin.sub(target));orbit.theta+=yaw;orbit.phi=Math.min(Math.PI*.53,Math.max(.15,orbit.phi-pitch));orbit.radius*=scale;
  camera.position.setFromSpherical(orbit).add(target);camera.position.y=Math.max(.85,camera.position.y);camera.lookAt(target);
  const prev=renderer.toneMapping,exp=renderer.toneMappingExposure;
  renderer.toneMapping=T.AgXToneMapping;renderer.toneMappingExposure=.85;
  renderer.render(scene,camera);
  const change=Math.abs(yaw)+Math.abs(pitch)+Math.abs(1-scale);
  if(change<.14&&video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-t*(crane?71:95)/24)<.05){
   if(!textures.has(video))textures.set(video,new T.VideoTexture(video));
   const tex=textures.get(video);tex.needsUpdate=true;
   coating.uniforms.image.value=tex;coating.uniforms.weight.value=1-smooth(change/.14);
   const bg=scene.background;scene.background=null;scene.overrideMaterial=coating;
   renderer.autoClear=false;renderer.render(scene,camera);
   renderer.autoClear=true;scene.background=bg;scene.overrideMaterial=null
  }
  renderer.toneMapping=prev;renderer.toneMappingExposure=exp
 }
}
