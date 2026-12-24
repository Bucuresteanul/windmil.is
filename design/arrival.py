# Executed inside cycles.py. World units in metres; truck travels along X.
from mathutils import noise
sc.render.motion_blur_shutter=.46
sc.view_settings.exposure=-.24
noise.seed_set(53)
# CC0 Poly Haven. See design/ASSETS.md for the source and scales.
env=nodes.new('ShaderNodeTexEnvironment')
env.image=b.data.images.load(str(out/'kloppenheim_06_puresky_2k.hdr'))
link(env.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=.68
glass=mat('Smoked laminated glass',(.016,.039,.05),.56,.116)
rubber=mat('Tread',(.022,.019,.018),0,.76,42)
mud=mat('Damp basalt',(.105,.081,.061),0,.81,4)
dust=mat('Compacted lane',(.156,.133,.107),0,.78,11)
red=mat('Tail lamp',(.7,.012,.003),.26,.2)
lamp=mat('Running light',(1,.87,.54),.24,.17)
bs=lamp.node_tree.nodes.get('Principled BSDF')
bs.inputs['Emission Color'].default_value=(1,.72,.36,1);bs.inputs['Emission Strength'].default_value=5
def scatter(x,y,s):
 return noise.noise_vector(Vector((x*s,y*s,.91)))[0]
def height(x,y):
 return .023*scatter(x,y,2)+.066*scatter(x,y,.23)+max(0,min(1,(abs(y)-5)/3))*(.36*scatter(x,y,.65)+.72*scatter(x,y,.14))+max(0,y-21)*(.08+.18*scatter(x,y,.038))
verts=[];faces=[]
for j in range(341):
 y=j*.4-58
 for i in range(401):
  x=i*.4-80;verts.append((x,y,height(x,y)))
  k=len(verts)-1
  if i and j:faces.append((k-402,k-401,k,k-1))
geo=b.data.meshes.new('Rutted access track');geo.from_pydata(verts,[],faces)
geo.materials.append(mud);geo.materials.append(dust);add('Access road',geo)
def mapped_ground(m,name,scale):
 n=m.node_tree.nodes;L=m.node_tree.links.new;s=n.get('Principled BSDF')
 def tex(kind):
  t=n.new('ShaderNodeTexImage')
  t.image=b.data.images.load(str(out/(name+'_'+kind+'_2k.jpg')))
  if kind!='diff':t.image.colorspace_settings.name='Non-Color'
  return t.outputs[0]
 normal=n.new('ShaderNodeNormalMap')
 normal.inputs[0].default_value=.83
 L(tex('nor_gl'),normal.inputs[1]);L(normal.outputs[0],s.inputs['Normal'])
 L(tex('diff'),s.inputs['Base Color']);L(tex('rough'),s.inputs['Roughness'])
 m['scale']=scale
mapped_ground(dust,'gravelly_sand',2.48)
mapped_ground(mud,'rocky_terrain_02',90)
uv=geo.uv_layers.new()
for f in geo.polygons:
 f.use_smooth=True
 y=abs(f.center.y)
 f.material_index=int(y<4.4+random.random()*.6 and abs(y-1.23)>.28+random.random()*.19)
 for idx in f.loop_indices:
  pos=geo.vertices[geo.loops[idx].vertex_index].co
  uv.data[idx].uv=(pos.x/geo.materials[f.material_index]['scale'],pos.y/geo.materials[f.material_index]['scale'])
truck=add('Low loader',None)
key(truck,'location',(-8,0,0),(7,0,0))
box((0,0,1.26),(38,2.7,.45),steel,truck,.07)
for side in [-1,1]:
 box((-2,side*1.36,1.39),(34,.14,.27),yellow,truck,.025)
 for i in range(34):box((i-18,side*1.437,1.4),(.42,.02,.08),lamp if i%4==0 else white,truck)
wheel=add('Axle',None,parent=truck)
def axle(y,r,d,m):
 o=cyl((0,y,0),r,d,m,wheel,48,.018);o.rotation_euler.x=pi/2
axle(0,.655,.48,rubber)
for y in [-.16,-.06,.06,.16]:axle(y,.664,.072,black)
axle(-.23,.423,.075,zinc);axle(-.28,.29,.034,black);axle(-.31,.158,.15,steel)
for i in range(10):
 a=i*pi/5
 rod((.21*cos(a),-.32,.21*sin(a)),(.21*cos(a),-.29,.21*sin(a)),.03,zinc,wheel,6)
parts=list(wheel.children)
for side in [-1,1]:
 for x in [-18,-16.55,-15.1,-13.65,-12.2,-10.75,11.4,12.85,14.3,17.86]:
  g=add('Wheel',None,(x,side*1.18,.66),truck);g.rotation_euler.z=pi if side>0 else 0
  key(g,'rotation_euler',(0,0,g.rotation_euler.z),(0,-side*15/.66,g.rotation_euler.z))
  for src in parts:
   o=src.copy();o.parent=g;sc.collection.objects.link(o)
wheel.location.z=-5
box((17.39,0,2.65),(3.25,2.78,2.98),yellow,truck,.21)
box((17.72,0,3.04),(2.67,2.82,1.21),glass,truck,.14)
box((17.55,0,3.77),(3.13,2.93,.14),black,truck,.05)
box((19,0,1.61),(.27,2.88,.5),steel,truck,.07)
box((19.03,0,2.01),(.11,1.86,.89),black,truck,.04)
for j in range(7):box((19.1,0,1.7+j*.102),(.035,1.76,.024),zinc,truck)
for s in [-1,1]:
 box((19.1,s*1.14,1.71),(.13,.41,.19),lamp,truck,.03)
 box((18.87,s*1.34,3),(.11,.12,1.23),yellow,truck)
 box((18.5,s*1.68,3.07),(.22,.18,.69),black,truck,.075)
 rod((18.5,s*1.68,3.3),(18.5,s*1.31,3.42),.037,zinc,truck)
 box((16.66,s*1.4,2.32),(.34,.075,.08),black,truck)
 box((17.48,s*1.4,2.02),(1.72,.05,.17),yellow,truck)
 for j in range(3):box((16.3,s*1.34,.66+.24*j),(.7,.27,.1),steel,truck)
 cyl((16.35,s*.87,4.23),.108,.2,yellow,truck)
 for x in [-14,9]:
  box((x,s*1.25,1.92),(.5,1.18,1),yellow,truck,.04)
  rod((x,s*1.6,1.45),(x,s*2.03,2.84),.067,steel,truck)
for x in [-14,9]:
 ring((x,0,4.19),2.477,.059,black,truck).rotation_euler.y=pi/2
cyl((-2,0,4.19),2.46,32,white,truck,128,.026).rotation_euler.y=pi/2
for x in [-18,14]:
 cyl((x,0,4.19),2.51,.19,zinc,truck,128,.02).rotation_euler.y=pi/2
 cyl((x+.1,0,4.19),2.26,.02,black,truck,128).rotation_euler.y=pi/2
for i in range(72):
 a=i*pi/36;y=2.38*cos(a);z=4.19+2.38*sin(a)
 rod((14.09,y,z),(14.119,y,z),.045,black,truck,12)
# Crawler, ballast stack, paired rails, diagonal bracing and reeved hook
c=add('Crawler',None,(-5,14,.2))
for metal in [steel,yellow,zinc]:
 for node in metal.node_tree.nodes:
  if node.type=='BUMP':node.inputs['Distance'].default_value=.0007
  if node.type=='VALTORGB':
   lo,hi=node.color_ramp.elements
   lo.color=tuple(.55*v for v in hi.color[:3])+(1,)
for y in [-3,3]:
 box((0,y,1),(13,1.82,1.9),black,c,.67)
 for j in range(34):
  for z in [.02,1.98]:box((j*.38-6.3,y,z),(.34,2,.14),steel,c,.02)
 for x in range(-5,6,2):rod((x,y-.97,1),(x,y+.97,1),.78,steel,c,36)
box((0,0,2.35),(10,7,.82),steel,c,.13)
cyl((0,0,3),3.2,.72,black,c)
box((0,0,4.33),(12,5.9,2.23),yellow,c,.14)
for j in range(6):box((-5,0,3.6+j*.63),(3.8,7.3,.57),steel,c,.085)
box((5,-3.3,5),(3,2,3.7),yellow,c,.2)
box((5.19,-3.3,5.58),(2.78,2.03,1.94),glass,c,.16)
if shot in ('crawler','arrival'):
 # Track shoes wrap both idlers. Reuse linked hub fasteners and grilles.
 for x in range(-5,6,2):
  for r,d,m in [(.69,.04,black),(.52,.08,steel),(.32,.13,yellow),(.18,.18,steel)]:
   rod((x,-3.97,1),(x,-3.97-d,1),r,m,c,48)
  for i in range(12):
   a=i*pi/6;u=x+.42*cos(a);v=1+.42*sin(a)
   rod((u,-4.05,v),(u,-4.1,v),.054,zinc,c,6)
 for side in [-1,1]:
  for j in range(9):
   a=j*pi/8
   for y in [-3,3]:
    box((side*(5.83+sin(a)),y,1+cos(a)),(.35,2,.14),steel,c,.02).rotation_euler.y=side*a
 for j in range(33):
  x=-6.2+j*.38
  for z in [.13,1.87]:rod((x,-3.9,z),(x,-4.06,z),.075,zinc,c,12)
 box((5,-3.35,6.65),(3.36,2.4,.15),black,c,.04)
 for x in [3.89,4.14,5.65,6.5]:box((x,-4.323,5.6),(.07,.063,2),yellow,c)
 for z in [4.57,6.51]:box((5.2,-4.34,z),(2.81,.06,.09),yellow,c)
 for y in [-3.99,-2.61]:
  box((6.41,y,6.77),(.35,.38,.23),black,c,.05)
  box((6.59,y,6.77),(.03,.31,.16),lamp,c,.02)
 for x in [4.21,5.58]:rod((x,-4.39,3.54),(x,-4.39,4.43),.029,zinc,c)
 box((4.91,-4.32,3.98),(1.2,.04,.74),steel,c,.02)
 box((5.34,-4.38,4.22),(.26,.08,.063),black,c)
 rod((6.62,-4.09,4.65),(6.62,-3.04,5.91),.023,black,c)
 box((1,-3.39,3.31),(5.8,1.09,.18),steel,c,.036)
 for x in [-1.8,-.4,1,2.4,3.65]:rod((x,-3.9,3.4),(x,-3.9,4.53),.036,yellow,c)
 for z in [3.92,4.53]:rod((-1.8,-3.9,z),(3.65,-3.9,z),.039,yellow,c)
 for x in [1.73,2.36]:rod((x,-4.24,2.1),(x,-4.24,4.44),.045,zinc,c)
 for j in range(6):rod((1.73,-4.24,2.17+j*.29),(2.36,-4.24,2.17+j*.29),.032,steel,c)
 for j in range(15):
  box((j*.53-5.8,-3.54,2.4),(.48,.04,.45),yellow if j%2 else black,c,.01)
 for j in range(6):
  for x in [-6,-4]:
   box((x,-3.66,3.6+j*.63),(.64,.045,.22),black,c,.02)
   box((x,-3.697,3.6+j*.63),(.41,.036,.083),zinc,c)
 for x in [-1.5,2.4]:
  cyl((x,-2.4,5.88),.14,1.13,steel,c)
  cyl((x,-2.4,6.49),.17,.23,black,c)
for j in range(17):box((-2+j*.21,-2.97,4.35),(.088,.09,1.52),black,c)
boom=add('Lattice',None,(3,0,5),c);boom.rotation_euler.y=.49
for s in [-1,1]:
 for t in [-1,1]:rod((s*1.45,t*1.45,0),(s*1.45,t*1.45,48),.17,yellow,boom)
 for j in range(16):
  a=(-1)**j*1.45;z=j*3
  rod((a,s*1.45,z),(-a,s*1.45,z+3),.084,yellow,boom)
  rod((s*1.45,a,z),(s*1.45,-a,z+3),.084,yellow,boom)
  rod((-1.45,s*1.45,z),(1.45,s*1.45,z),.075,yellow,boom)
 rod((-4,s*2,5),(1,s*2,17),.18,yellow,c)
 rod((4,s*2,5),(1,s*2,17),.17,steel,c)
 rod((1,s*2,17),(25.6,s,47.3),.062,black,c)
 rod((-6,s*2,6),(1,s*2,17),.075,black,c)
for j in range(6):rod((25.6,j*.19-.5,47.3),(25.6,j*.19-.5,9),.041,black,c)
box((25.6,0,9),(1.13,1.6,1.84),yellow,c,.23)
ring((25.6,0,7.71),.54,.15,steel,c).rotation_euler.x=pi/2
if shot=='crawler':
 truck.animation_data_clear();truck.location.x=140
 camera((11,-4,2.4),(5,-9,4.3),(-4,14,4.4),38,4)
 key(b.data.objects['Focus'],'location',(-4,14,4.4),(-2,14,8.6))
else:
 camera((32,-37,4.2),(21,-46,10.6),(-2,0,5.7),30,5.6)
 key(b.data.objects['Focus'],'location',(-2,0,5.7),(6,0,5.7))
# Pin joints, safety rails, hydraulic cylinder bodies and suspended sheaves.
for s in [-1,1]:
 for j in range(0,16,3):
  for t in [-1,1]:
   cyl((s*1.45,t*1.45,j*3),.217,.27,steel,boom,24)
   rod((s*1.45,t*1.15,j*3),(s*1.45,t*1.81,j*3),.085,zinc,boom)
 rod((2,s*2.35,5),(5.5,s*2.35,10.3),.18,steel,c)
 rod((5.5,s*2.35,10.3),(7,s*1.35,12.7),.12,zinc,c)
 for x in [15.9,17.1,18.3]:
  box((x,s*1.415,3.04),(.05,.035,1.21),black,truck)
 for z in [1.71,2.1,2.47]:
  box((17.36,s*1.425,z),(2.93,.032,.04),steel,truck)
 box((17.32,s*1.42,3.98),(3.02,.08,.085),zinc,truck)
 for x in [-14,9]:
  rod((x-.3,s*1.25,1.66),(x,s*2.39,3.58),.07,black,truck)
for i in range(4):
 rod((25.6,-.6+i*.34,47.3),(25.6,-.33+i*.34,47.3),.72,steel,c,32)
for x in [-16,-8,0,8,12]:
 ring((x,0,4.19),2.461,.013,zinc,truck).rotation_euler.y=pi/2

for n in range(6):
 b.ops.mesh.primitive_ico_sphere_add(subdivisions=2)
 rock=b.context.object;rock.location.z=-12;rock.data.materials.append(mud if n%2 else dust)
 for v in rock.data.vertices:v.co*=random.uniform(.72,1.22)
 for _ in range(600):
  x=random.uniform(-38,42);y=random.uniform(-13,23);s=random.uniform(.012,.067)*(1 if abs(y)<5 else random.uniform(1,4))
  o=rock.copy();sc.collection.objects.link(o);o.scale=(s,s*.73,s*.56);o.rotation_euler.z=x;o.location=(x,y,height(x,y))
if shot=='arrival' and frames>1:
 exec(Path(__file__).with_name('export_site.py').read_text(encoding='utf8'))
