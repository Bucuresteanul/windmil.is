"""Batch the evaluated Cycles meshes by material. No untrusted scene scripts."""
import gzip, json, struct, array
from collections import defaultdict
def publish():
 sc.frame_set(1)
 dg=b.context.evaluated_depsgraph_get()
 batches=defaultdict(list); stones={}; wheels=[]
 proto=next(o for o in truck.children if o.name.startswith('Wheel'))
 for g in truck.children:
  if g.name.startswith('Wheel'):wheels.append([*g.location])
 for o in list(sc.objects):
  if o.type!='MESH':continue
  if o.data==geo:continue
  if o.name.startswith('Icosphere'):
   if o.location.z>-5:
    if o.data.name not in stones:
     stones[o.data.name]=dict(vertices=[list(v.co) for v in o.data.vertices],
        indices=[i for f in o.data.polygons for i in f.vertices],instances=[])
    stones[o.data.name]['instances'].append([*o.location,*o.scale,o.rotation_euler.z])
   continue
  if o.parent==wheel or (o.parent and o.parent.name.startswith('Wheel') and o.parent!=proto):continue
  root=proto if o.parent==proto else truck if o.parent==truck else None
  kind='wheel' if root==proto else 'truck' if root==truck else 'crane'
  obj=o.evaluated_get(dg);mesh=obj.data
  matname=mesh.materials[0].name
  transform=obj.matrix_world if not root else root.matrix_world.inverted() @ obj.matrix_world
  rot=transform.to_3x3().inverted().transposed()
  pos=[transform @ v.co for v in mesh.vertices]
  loops=[(*pos[l.vertex_index],*(rot @ mesh.corner_normals[l.index].vector).normalized()) for l in mesh.loops]
  batches[kind,matname].extend(loops[i] for tri in mesh.loop_triangles for i in tri.loops)
 desc=dict(wheels=wheels,rocks=list(stones.values()),groups=[])
 chunks=[]
 for (kind,name),rows in batches.items():
  origin=[min(v[i] for v in rows) for i in range(3)]
  span=[max(.001,max(v[i] for v in rows)-origin[i]) for i in range(3)]
  unique={};indices=array.array('I')
  for v in rows:
   key=struct.pack('<HHHhhh',*(round((v[i]-origin[i])*65535/span[i]) for i in range(3)),*(round(k*32767) for k in v[3:]))
   indices.append(unique.setdefault(key,len(unique)))
  s=b.data.materials[name].node_tree.nodes.get('Principled BSDF').inputs
  desc['groups'].append(dict(kind=kind,name=name,count=len(unique),indices=len(indices),
    origin=origin,span=span,color=list(s['Base Color'].default_value[:3]),
    metal=s['Metallic'].default_value,rough=s['Roughness'].default_value))
  chunks.extend([b''.join(unique),indices.tobytes()])
 chunks.append(array.array('h',(round(v.co.z*1000) for v in geo.vertices)).tobytes())
 chunks.append(bytes(f.material_index for f in geo.polygons))
 header=json.dumps(desc,separators=(',',':')).encode()
 header+=b' '*(-len(header)%4)
 with gzip.open(out/'site.bin','wb',compresslevel=6) as stream:
  stream.write(struct.pack('<I',len(header)));stream.write(header)
  for chunk in chunks:stream.write(chunk)
 print('Exported Cycles meshes',len(batches),flush=True)
publish()
