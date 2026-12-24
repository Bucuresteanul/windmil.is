"""Blender 4.5 Cycles. Run with -b -P design/cycles.py -- OUTPUT SHOT WIDTH SAMPLES FRAMES."""
import bpy as b, sys, os, math, random, base64, re
from mathutils import Vector
from math import pi, sin, cos, radians
from pathlib import Path
out,shot,width,samples,frames=sys.argv[sys.argv.index('--')+1:]
out=Path(out); width=int(width); frames=int(frames); random.seed(53)
b.ops.wm.read_factory_settings(use_empty=True)
sc=b.context.scene
sc.render.engine='CYCLES'
pref=b.context.preferences.addons['cycles'].preferences
pref.compute_device_type='OPTIX'; pref.refresh_devices()
for d in pref.devices:d.use=d.type=='OPTIX'
sc.cycles.device='GPU' if any(d.use for d in pref.devices) else 'CPU'
sc.cycles.samples=int(samples);sc.cycles.max_bounces=4
sc.cycles.use_denoising=True
sc.cycles.denoiser='OPTIX' if sc.cycles.device=='GPU' else 'OPENIMAGEDENOISE'
sc.cycles.use_adaptive_sampling=True
sc.render.use_persistent_data=True
sc.render.use_motion_blur=True;sc.render.motion_blur_shutter=.5
sc.cycles.adaptive_threshold=.015
sc.cycles.sample_clamp_indirect=4
sc.render.resolution_x=width;sc.render.resolution_y=width*9//16
sc.render.resolution_percentage=100
sc.render.fps=24;sc.frame_start=1;sc.frame_end=frames
sc.render.image_settings.file_format='JPEG';sc.render.image_settings.quality=96
sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=.22
sc.render.filepath=str(out/shot/'f')
def add(name,data,loc=(0,0,0),parent=None):
 o=b.data.objects.new(name,data);sc.collection.objects.link(o);o.parent=parent;o.location=loc;return o
def finish(o,m,par=None,bevel=0):
 o.data.materials.append(m);o.parent=par
 if bevel:
  mod=o.modifiers.new('Machined edges','BEVEL');mod.width=bevel;mod.segments=3;mod.harden_normals=True
 return o
def mat(name,c,metal=0,rough=.4,grain=0):
 m=b.data.materials.new(name);m.use_nodes=True
 n=m.node_tree.nodes;s=n.get('Principled BSDF');L=m.node_tree.links.new
 s.inputs['Base Color'].default_value=(*c,1);s.inputs['Metallic'].default_value=metal;s.inputs['Roughness'].default_value=rough
 if grain:
  t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=grain;t.inputs['Detail'].default_value=5
  L(n.new('ShaderNodeTexCoord').outputs['Object'],t.inputs['Vector'])
  q=n.new('ShaderNodeValToRGB')
  for e,v in zip(q.color_ramp.elements,[.32,1.42]):e.color=(*(k*v for k in c),1)
  L(t.outputs['Fac'],q.inputs[0]);L(q.outputs[0],s.inputs['Base Color'])
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.32;bump.inputs['Distance'].default_value=.008
  L(t.outputs['Fac'],bump.inputs['Height']);L(bump.outputs[0],s.inputs['Normal'])
  variation=n.new('ShaderNodeMapRange')
  variation.inputs[3].default_value=max(.05,rough-.23)
  variation.inputs[4].default_value=min(1,rough+.21)
  L(t.outputs['Fac'],variation.inputs[0]);L(variation.outputs[0],s.inputs['Roughness'])
  q.color_ramp.elements[0].position=.24;q.color_ramp.elements[1].position=.76
 return m
def box(loc,size,m,p=None,r=.0):
 b.ops.mesh.primitive_cube_add(size=1,location=loc);o=b.context.object
 for v in o.data.vertices:
  for i in range(3):v.co[i]*=size[i]
 return finish(o,m,p,r)
def cyl(loc,r,h,m,p=None,n=48,bevel=0,top=None):
 b.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if top is None else top,depth=h,location=loc)
 o=b.context.object
 if n>8:
  for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
 return finish(o,m,p,bevel)
def rod(a,z,r,m,p=None,n=12):
 a=Vector(a);z=Vector(z);d=z-a;o=cyl((a+z)/2,r,d.length,m,p,n)
 o.rotation_euler=d.to_track_quat('Z','Y').to_euler();return o
def ring(loc,r,t,m,p=None,n=96):
 b.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=n,minor_segments=8,location=loc)
 return finish(b.context.object,m,p)
def repeat(o,amount):
 for i in range(1,amount):
  a=2*pi*i/amount;x,y,z=o.location
  k=o.copy();sc.collection.objects.link(k);k.location=(x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z);k.rotation_euler.z+=a
def key(o,path,a,z):
 for f,val in [(1,a),(frames,z)]:
  setattr(o,path,val);o.keyframe_insert(data_path=path,frame=f)
 for curve in o.animation_data.action.fcurves:
  for k in curve.keyframe_points:k.interpolation='LINEAR'
def sun(pos,power,col,angle):
 d=b.data.lights.new('Sun','SUN');d.energy=power;d.color=col;d.angle=radians(angle)
 o=add('Sun',d,pos);o.rotation_euler=(-Vector(pos)).to_track_quat('-Z','Y').to_euler()
sun((8,1.3,3.8),8.35,(1,.63,.32),1.6);sun((-4,-5,6),.82,(.62,.81,1),24)
sc.world=b.data.worlds.new('Ocean sky');sc.world.use_nodes=True
bg=sc.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.24,.43,.69,1);bg.inputs[1].default_value=.52
# Cloudy skylight, bright horizon and dark earth reflected in machined parts.
nodes=sc.world.node_tree.nodes;link=sc.world.node_tree.links.new
sky=nodes.new('ShaderNodeValToRGB')
for k in [(0,(.046,.044,.037,1)),(.44,(.14,.105,.068,1)),(.51,(1.7,1.55,1.32,1)),(.62,(.51,.72,1.03,1)),(1,(.12,.28,.59,1))]:
 e=next((x for x in sky.color_ramp.elements if abs(x.position-k[0])<.001),None)
 if e is None:e=sky.color_ramp.elements.new(k[0])
 e.color=k[1]
xyz=nodes.new('ShaderNodeSeparateXYZ');link(nodes.new('ShaderNodeTexCoord').outputs['Generated'],xyz.inputs[0])
remap=nodes.new('ShaderNodeMapRange');remap.inputs[1].default_value=-1
link(xyz.outputs['Z'],remap.inputs[0]);link(remap.outputs[0],sky.inputs[0]);link(sky.outputs[0],bg.inputs[0])
cam=add('Camera',b.data.cameras.new('Cinema'));sc.camera=cam;cam.data.clip_end=1600
def camera(a,z,target,lens,aperture=5.6):
 look=add('Focus',None,target)
 key(cam,'location',a,z);c=cam.constraints.new('TRACK_TO');c.target=look;c.track_axis='TRACK_NEGATIVE_Z';c.up_axis='UP_Y'
 cam.data.lens=lens;cam.data.dof.use_dof=True;cam.data.dof.focus_object=look;cam.data.dof.aperture_fstop=aperture
def backdrop(center,w,angle):
 html=(Path(__file__).resolve().parents[1]/'public/index.html').read_text(encoding='utf8')
 file=out/'landscape.webp'
 if not file.exists():file.write_bytes(base64.b64decode(re.search(r'--hero:url\(data:image/webp;base64,([^)]+)',html)[1]))
 b.ops.mesh.primitive_plane_add(size=1,location=center,rotation=(pi/2,0,angle));o=b.context.object;o.scale=(w,w*9/16,1)
 m=mat('Coastal plate',(.1,.1,.1));nodes=m.node_tree.nodes;L=m.node_tree.links.new
 im=nodes.new('ShaderNodeTexImage');im.image=b.data.images.load(str(file))
 e=nodes.new('ShaderNodeEmission');e.inputs[1].default_value=1.38;L(im.outputs[0],e.inputs[0]);L(e.outputs[0],nodes.get('Material Output').inputs[0])
 o.visible_shadow=False;finish(o,m)
white=mat('Weathered gelcoat',(.74,.765,.76),.06,.34,1.1)
for node in white.node_tree.nodes:
 if node.type=='VALTORGB':
  for el,k in zip(node.color_ramp.elements,[.85,1.04]):el.color=(.74*k,.765*k,.76*k,1)
 if node.type=='BUMP':node.inputs['Distance'].default_value=.0009
 if node.type=='BSDF_PRINCIPLED':
  node.inputs['Coat Weight'].default_value=.26;node.inputs['Coat Roughness'].default_value=.23
steel=mat('Brushed steel',(.37,.4,.42),.79,.31,19)
black=mat('Rubber',(.015,.021,.027),.15,.42,15)
yellow=mat('Safety ochre',(.94,.33,.014),.31,.31,8)
zinc=mat('Galvanized',(.48,.52,.56),.77,.27,12)
rust=mat('Weathered rebar',(.29,.105,.044),.67,.53,29)
def strand(points,r,m,parent=None):
 data=b.data.curves.new('Formed wire','CURVE');data.dimensions='3D';data.bevel_depth=r;data.bevel_resolution=1
 line=data.splines.new('POLY');line.points.add(len(points)-1)
 for v,pt in zip(line.points,points):v.co=(*pt,1)
 data.materials.append(m);return add('Formed wire',data,parent=parent)
if shot in ['arrival','crawler']:
 exec(Path(__file__).with_name('arrival.py').read_text(encoding='utf8'))
if shot=='base':
 soil=mat('Crushed stone',(.099,.077,.055),0,.95,4)
 concrete=mat('Blinding',(.38,.34,.29),0,.85,19)
 cyl((0,0,-.52),50,.45,soil)
 cyl((0,0,-.18),13,.34,concrete,n=128)
 # Irregular excavated bank, broken slope and gravel around the working area.
 verts=[];faces=[]
 for i,(r,h) in enumerate([(12.99,-.19),(13.6,.33),(14.6,1.6),(15.3,2.1),(16.7,2.36),(19,2.24),(35,2.4)]):
  for j in range(260):
   a=j*pi/130;d=r+random.uniform(-.31,.31)
   verts.append((cos(a)*d,sin(a)*d,h+random.uniform(-.18,.18)))
   if i:
    u=(i-1)*260+j;v=(i-1)*260+(j+1)%260;faces.append((u,u+260,v+260,v))
 geo=b.data.meshes.new('Rock bank');geo.from_pydata(verts,[],faces);geo.materials.append(soil);add('Earthworks',geo)
 for f in geo.polygons:f.use_smooth=True
 b.ops.mesh.primitive_ico_sphere_add(subdivisions=3,radius=1)
 rock=b.context.object;rock.data.materials.append(soil);rock.location.z=-10
 for v in rock.data.vertices:v.co*=random.uniform(.81,1.15)
 for f in rock.data.polygons:f.use_smooth=True
 for j in range(1800):
  a=random.uniform(-.2,pi+.5);r=random.uniform(13.1,15.8);s=random.uniform(.024,.19)
  obj=rock.copy();sc.collection.objects.link(obj)
  obj.location=(cos(a)*r,sin(a)*r,(r-13)*.95-.22);obj.scale=(s*1.6,s,s*.86);obj.rotation_euler.z=a*31
 for i in range(57):
  r=1.9+i*.19
  ring((0,0,.26),r,.031,steel if i%4==0 else rust,n=144)
  ring((0,0,1.21-.071*(r-1.9)),r,.034,rust if i%3 else steel,n=144)
 for a,z in [((1.85,0,1.27),(12.65,0,.51)),((1.85,0,.19),(12.65,0,.19)),((12.65,0,.19),(12.65,0,.51))]:
  repeat(rod(a,z,.031,rust),176)
 for i in range(12):ring((0,0,1.28+.112*i),2.76,.033,rust)
 # Actual raised deformations along the upper mat, visible at grazing angles.
 points=[]
 for j in range(1541):
  d=j*.006;phi=2*pi*j/11
  points.append((3.01+d,.031*cos(phi),1.188-.0704*d+.031*sin(phi)))
 repeat(strand(points,.0046,steel),176)
 for i in range(9):
  r=3.23+i*.76;h=1.21-.071*(r-1.9)
  repeat(strand([(r+.048*cos(t*.18),.049*sin(t*.18),h+.041*cos(t*.36)) for t in range(37)],.005,black),44)
 repeat(cyl((2.72,0,1.49),.034,2.44,rust,n=12),112)
 for i in range(3):
  ring((0,0,.45+i*1.1),2.5,.09,steel)
 repeat(cyl((2.5,0,1.62),.068,3.14,zinc,n=20),64)
 for z in [2.72,2.97]:
  repeat(cyl((2.5,0,z),.126,.13,steel,n=6,bevel=.009),64)
  repeat(cyl((2.5,0,z-.074),.136,.022,zinc,n=24),64)
 repeat(strand([(2.5+.068*cos(i*pi/12),.068*sin(i*pi/12),3.037+i*.014/24) for i in range(251)],.005,zinc),64)
 for i in range(16):
  a=i*pi/8;x=13.7*cos(a);y=13.7*sin(a);cyl((x,y,.46),.054,1.6,yellow);cyl((x,y,.95),.057,.23,white)
 camera((-6,-11.6,7.8),(1.2,-8.9,5.5),(-1.35,-.65,1.64),34,2.4)
 focus=add('Leading edge',None);key(focus,'location',(-2.2,-3.3,1.4),(.45,-2.46,2.91));cam.data.dof.focus_object=focus
if shot in ['lift','rotor']:
 lift=shot=='lift'
 nac=add('Nacelle',None)
 # Yaw bearing, flanged tower, nacelle shell and maintenance deck.
 cyl((0,0,-49),3.35,98,white,n=128,top=2.22)
 for z in [0,-.17,-14,-32,-53,-74]:
  cyl((0,0,z),2.245-z*.01155,.06,zinc,n=128)
 for i in range(72):
  a=i*pi/36;cyl((2.02*cos(a),2.02*sin(a),.12),.046,.23,steel,n=12)
 cyl((0,0,-.01),2.12,.035,black,n=96)
 cyl((0,0,.24),2.22,.42,steel,nac,96,.045)
 for h in [.08,.32]:ring((0,0,h),2.195,.044,black,nac)
 for i in range(72):
  a=pi*i/36
  cyl((2.12*cos(a),2.12*sin(a),.398),.061,.12,zinc,nac,6,.008)
 box((-2.08,0,2.77),(12.3,4.78,4.76),white,nac,.73)
 box((-2.55,0,5.21),(7.7,3.54,.23),zinc,nac,.11)
 for y in [-1.52,1.52]:
  for j in range(7):
   x=-6.1+j*1.11;rod((x,y,5.27),(x,y,6.12),.023,zinc,nac)
  for z in [5.66,6.1]:rod((-6.15,y,z),(.64,y,z),.026,zinc,nac)
 for y in [-2.39,2.39]:
  for x in [-6,-4.4,-2,1.9,3.1]:
   box((x,y,2.76),(.018,.014,3.4),steel,nac)
   for i in range(8):
    rod((x-.072,y-.034,.98+.49*i),(x-.072,y+.034,.98+.49*i),.024,zinc,nac,6)
  box((-6.7,y,2.78),(1.4,.044,2.24),black,nac)
  for j in range(16):box((-6.7,y*1.01,1.76+.135*j),(1.46,.06,.044),zinc,nac)
  box((.7,y,2.52),(1.21,.021,1.54),zinc,nac,.01)
  box((.7,y*1.006,2.52),(1.15,.016,1.48),white,nac)
  box((.3,y*1.015,2.5),(.05,.022,.23),black,nac)
  for z in [1.12,4.14]:
   box((-2.04,y,z),(10.82,.012,.012),steel,nac)
   for i in range(25):rod((-7.36+.44*i,y-.024,z+.062),(-7.36+.44*i,y+.024,z+.062),.021,zinc,nac,6)
  for z in [1.88,3.09]:box((1.32,y*1.014,z),(.078,.046,.16),steel,nac,.013)
  for i in range(4):box((-3.9+.52*i,y*1.004,1.71),(.43,.025,.08),black,nac,.01)
 for y in [-1,1]:
  rod((-6,y,5.3),(-6,y,6.96),.06,steel,nac)
  cyl((-6,y,7.05),.13,.21,yellow,nac)
 for x,r,m in [(4,2.04,white),(4.25,1.92,zinc),(4.39,1.76,black),(4.5,1.68,steel),(4.63,1.32,black)]:
  rod((x-.15,0,2.8),(x+.12,0,2.8),r,m,nac,96)
 for i in range(40):
  a=i*pi/20;y=1.53*cos(a);z=2.8+1.53*sin(a)
  rod((4.59,y,z),(4.68,y,z),.075,zinc,nac,6)
 if lift:
  # Slow controlled approach, residual lateral oscillation damping out before seating.
  for frame in range(1,frames+1):
   t=(frame-1)/max(1,frames-1);q=min(1,t/.95)
   descent=1-(q*q*(3-2*q))
   sway=(1-q)**2
   nac.location=(.115*sway*cos(t*7.9),.064*sway*sin(t*7.9),3.48*descent+.016)
   nac.rotation_euler.z=radians(1.13)*sway*sin(t*6.2+.65)
   for prop in ['location','rotation_euler']:nac.keyframe_insert(data_path=prop,frame=frame)
  # Fixed crane lattice, running wire rope and slings attached to the load.
  boom=add('Lattice',None,(9.8,6,-5));boom.rotation_euler.y=-.31
  for x in [-1.26,1.26]:
   for y in [-1.26,1.26]:
    rod((x,y,-35),(x,y,53),.154,yellow,boom)
    for j in range(-10,16):
     a=j*3.2
     if x>0:rod((x*(-1)**j,y,a),(-x*(-1)**j,y,a+3.2),.077,yellow,boom)
     if y>0:rod((x,y*(-1)**j,a),(x,-y*(-1)**j,a+3.2),.077,yellow,boom)
  for x in [-1.2,-.8]:rod((x,1.15,-29),(x,1.15,45),.048,steel,boom)
  for j in range(-4,11):
   z=3.2*j
   for x in [-1.26,1.26]:
    rod((x,-1.26,z),(x,1.26,z),.069,yellow,boom)
    for y in [-1.26,1.26]:cyl((x,y,z),.193,.165,steel,boom,24)
   for i in range(7):
    a=z+i*3.2/7
    rod((-.92,1.11,a),(-.28,1.11,a),.025,zinc,boom)
  for x in [-.92,-.28]:rod((x,1.11,-13),(x,1.11,36),.035,zinc,boom)
  for x in [-5.72,1.61]:
   for y in [-2.04,2.04]:
    end=(-2.04+(.33 if x>0 else -.33),y*.12,11.27)
    rod((x,y,5.04),end,.084,black,nac,16)
    for u in [.075,.89]:
     start=Vector((x,y,5.04))
     rod(start.lerp(Vector(end),u),start.lerp(Vector(end),u+.052),.109,zinc,nac,24)
    rod((x-.19,y,5.3),(x+.19,y,5.3),.084,steel,nac)
    rod((x,y,5),(x*.95-.1,y*.954,5.37),.14,yellow,nac)
    box((x,y,5.12),(.42,.41,.19),steel,nac,.04)
  box((-2,0,12.16),(1.71,1.24,1.82),yellow,nac,.18)
  for x in [-2.58,-2.14,-1.7,-1.26]:
   box((x,-.625,12.16),(.18,.02,1.32),black,nac).rotation_euler.y=.37
   for y in [-.41,.41]:rod((x,y,12.81),(x,y,63),.039,steel,nac)
  ring((-2,0,11.26),.45,.14,steel,nac).rotation_euler.x=pi/2
  for y in [-.641,.641]:
   for x in [-2.64,-1.36]:
    for h in [11.53,12.76]:rod((x,y-.05,h),(x,y+.05,h),.062,zinc,nac,6)
  camera((19,-36,4.35),(13,-30,2.15),(-4.1,0,6.78),38,3.8)
  backdrop((-106,175,40),310,.54)
 else:
  rotor=add('Rotor',None,(6.37,0,2.8))
  key(rotor,'rotation_euler',(.42,0,0),(.42+2*pi/3*(frames-1)/frames,0,0))
  b.ops.mesh.primitive_uv_sphere_add(segments=72,ring_count=48)
  o=finish(b.context.object,white,rotor);o.scale=(3.22,2.65,2.65)
  for f in o.data.polygons:f.use_smooth=True
  rod((3.21,0,0),(3.25,0,0),.11,steel,rotor)
  for x in [.8,2.64]:
   ring((x,0,0),2.65*math.sqrt(1-(x/3.22)**2)-.003,.014,zinc,rotor).rotation_euler.y=pi/2
  for i in range(3):
   root=add('Blade',None,parent=rotor);root.rotation_euler.x=i*2*pi/3
   cyl((0,0,2.32),1.49,.47,steel,root,72)
   cyl((0,0,2.47),1.51,.14,black,root,72)
   for h in [2.28,2.55]:ring((0,0,h),1.48,.026,zinc,root)
   for j in range(36):
    a=pi*j/18;cyl((1.512*cos(a),1.512*sin(a),2.36),.034,.105,steel,root,6)
   verts=[];faces=[];N=44
   stations=[(2.5,1.47,1.47,0),(4,1.47,1.47,0),(7,1.55,1.44,.05),(12,2.11,1.21,.47),(17,2.85,.88,1.24),(22,2.79,.67,1.3),(34,2.21,.46,.74),(51,1.69,.32,.32),(69,.85,.18,-.21),(78,.43,.09,-.86),(79,.01,.01,-1.1)]
   for j,(z,w,h,c) in enumerate(stations):
    for k in range(N):
     a=2*pi*k/N;t=.46*(1-z/79)**2;y=cos(a)*w+c;x=sin(a)*h*(1+.58*cos(a)*min(z/16,1))
     verts.append((x*cos(t)+y*sin(t)+3*(z/79)**2,y*cos(t)-x*sin(t),z))
     if j:
      v=(j-1)*N+k;u=(j-1)*N+(k+1)%N;faces.append((v,v+N,u+N,u))
   geo=b.data.meshes.new('Composite');geo.from_pydata(verts,[],faces);geo.materials.append(white)
   for face in geo.polygons:face.use_smooth=True
   add('Airfoil',geo,parent=root).modifiers.new('Smooth','SUBSURF').render_levels=2
  camera((55,-46,16),(55,-46,16),(-5,-10,1.35),49,5)
  for frame in range(1,frames+2):
   t=2*pi*(frame-1)/frames
   cam.location=(55+1.12*sin(t),-46+.62*sin(t),16+.49*cos(t))
   cam.keyframe_insert(data_path='location',frame=frame)
  backdrop((-161,84,-31),275,1.03)
print('RENDER',shot,sc.cycles.device,flush=True)
if frames==1:
 sc.render.filepath=str(out/(shot+'.jpg'));b.ops.render.render(write_still=True)
else:b.ops.render.render(animation=True)
