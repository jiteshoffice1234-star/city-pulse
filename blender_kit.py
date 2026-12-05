import bpy, math, bmesh
bpy.ops.wm.read_factory_settings(use_empty=True)
M={}
def mat(n,c):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs[0].default_value=(*c,1); M[n]=m; return m
for n,c in dict(body=(0.82,0.82,0.82),steel=(0.22,0.23,0.25),dark=(0.07,0.07,0.08),concrete=(0.78,0.76,0.72),panel=(0.06,0.1,0.22),white=(0.92,0.92,0.9)).items(): mat(n,c)
parts={}
def prim(kind,name,m,loc,scale=(1,1,1),rot=(0,0,0),**kw):
    getattr(bpy.ops.mesh,'primitive_%s_add'%kind)(**kw); o=bpy.context.active_object
    o.location=loc; o.scale=scale; o.rotation_euler=rot; o.data.materials.append(M[m]); o.name=name
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); return o
def finish(name,objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]; bpy.ops.object.join(); o=bpy.context.active_object; o.name=name
    bpy.ops.object.shade_smooth() if name in('tank','dish') else None
    parts[name]=o
def cube(m,x,y,z,sx,sy,sz,rot=(0,0,0)): return prim('cube','c',m,(x,y,z),(sx/2,sy/2,sz/2),rot)
def cyl(m,x,y,z,r,h,v=16): return prim('cylinder','y',m,(x,y,z),(r,r,h/2),vertices=v)
# 1 water tank: stand + ribbed body + domed lid + lid knob, base at z=0 (blender z up)
o=[]
for sx in(-.7,.7):
    for sy in(-.7,.7): o.append(cube('steel',sx,sy,.25,.07,.07,.5))
o.append(cube('steel',0,0,.5,1.8,1.8,.06))
o.append(cyl('body',0,0,.5+.06+.65,.9,1.3,24))
for z in(.75,1.15,1.55): o.append(cyl('body',0,0,z,.94,.07,24))
d=prim('uv_sphere','d','body',(0,0,1.86),(.9,.9,.34),segments=24,ring_count=8); o.append(d)
o.append(cyl('dark',0,0,2.2,.16,.1,12))
finish('tank',o)
# 2 stair-head / mumty: block, slab roof overhang, door, small window, parapet-free
o=[cube('concrete',0,0,1.3,3,3,2.6), cube('white',0,0,2.65,3.5,3.5,.16), cube('dark',0,-1.51,.85,1.0,.06,1.7), cube('steel',1.0,-1.52,1.6,.0001+.5,.04,.5), cube('white',0,0,2.8,.6,.6,.18)]
finish('stair',o)
# 3 AC / utility cluster
o=[cube('white',-.9,0,.4,.9,.5,.8),cube('white',.1,0,.4,.9,.5,.8),cube('white',1.1,0,.4,.9,.5,.8)]
for x in(-.9,.1,1.1): o.append(prim('cylinder','f','dark',(x,-.26,.45),(.3,.3,.02),(math.pi/2,0,0),vertices=16))
o.append(cube('steel',.1,0,.85,3.2,.12,.07))
finish('ac',o)
# 4 solar array: two tilted panels on frame
o=[]
for y in(-.9,.9):
    p=cube('panel',0,y,.95,3.0,1.6,.06,(math.radians(-25),0,0)); o.append(p)
    o.append(cube('steel',-1.2,y,.4,.06,.06,.8)); o.append(cube('steel',1.2,y,.4,.06,.06,.8))
    o.append(cube('white',0,y,.93,3.06,.04,.04,(math.radians(-25),0,0)))
finish('solar',o)
# 5 satellite dish
o=[cyl('steel',0,0,.55,.04,1.1,8), prim('uv_sphere','dsh','white',(0,0,1.15),(.6,.6,.14),(math.radians(-40),0,0),segments=18,ring_count=6),cube('dark',0,.2,1.28,.04,.04,.3,(math.radians(-40),0,0))]
finish('dish',o)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath='/downloads/bl/out/roofkit.glb',export_format='GLB',export_apply=True,export_yup=True)
print('exported')
