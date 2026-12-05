import bpy, math, sys
from mathutils import Vector
OUT='/downloads/bl/out/'
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=False
sc.render.resolution_x=128; sc.render.resolution_y=128; sc.render.film_transparent=False
sc.view_settings.view_transform='Standard'
W,H=3.2,3.3
def mat(name,col,rough=0.9,emit=None):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; n.clear()
    o=n.new('ShaderNodeOutputMaterial')
    if emit is not None:
        e=n.new('ShaderNodeEmission'); e.inputs[0].default_value=(*emit,1); e.inputs[1].default_value=1
        m.node_tree.links.new(e.outputs[0],o.inputs[0])
    else:
        b=n.new('ShaderNodeBsdfDiffuse'); b.inputs[0].default_value=(*col,1); b.inputs[1].default_value=rough
        m.node_tree.links.new(b.outputs[0],o.inputs[0])
    return m
WALL=mat('wall',(0.72,0.72,0.70)); TRIM=mat('trim',(0.82,0.82,0.80)); DARK=mat('dark',(0.18,0.18,0.2))
GLASS=mat('glass',(0.2,0.3,0.42),0.2); AC=mat('ac',(0.85,0.85,0.85)); RAIL=mat('rail',(0.25,0.25,0.27))
def box(x0,x1,y0,y1,z0,z1,m):
    # x across facade, z up, y depth (front face at y=0, wall extends to +y)
    bpy.ops.mesh.primitive_cube_add(); o=bpy.context.active_object
    o.scale=((x1-x0)/2,(y1-y0)/2,(z1-z0)/2); o.location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
    o.data.materials.append(m); return o
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
def opening(wx0,wx1,wz0,wz1,depth=0.25,frame=0.07,glassm=GLASS):
    # wall with a recessed opening: 4 wall boxes + frame + glass
    T=0.4
    box(-W/2,wx0,0,T,0,H,WALL); box(wx1,W/2,0,T,0,H,WALL)
    box(wx0,wx1,0,T,0,wz0,WALL); box(wx0,wx1,0,T,wz1,H,WALL)
    # reveal (inner sides) are the wall boxes themselves; glass set back
    box(wx0,wx1,depth,depth+0.02,wz0,wz1,glassm)
    # frame bars
    box(wx0,wx1,depth-0.04,depth,wz0,wz0+frame,TRIM); box(wx0,wx1,depth-0.04,depth,wz1-frame,wz1,TRIM)
    box(wx0,wx0+frame,depth-0.04,depth,wz0,wz1,TRIM); box(wx1-frame,wx1,depth-0.04,depth,wz0,wz1,TRIM)
    box((wx0+wx1)/2-0.025,(wx0+wx1)/2+0.025,depth-0.04,depth,wz0,wz1,TRIM)
def slab(proj=0.08):
    box(-W/2,W/2,-proj,0.4,0,0.2,TRIM)
def v0():  # plain punched window + slab band
    opening(-0.8,0.8,0.8,2.55); slab(); box(-0.9,0.9,-0.12,0.02,0.72,0.8,TRIM)  # sill
def v1():  # balcony with rail
    opening(-0.7,0.7,0.35,2.6,depth=0.3); box(-W/2,W/2,-0.9,0.4,0,0.14,TRIM)
    box(-W/2,W/2,-0.9,-0.86,0.14,1.1,RAIL) if False else None
    for i in range(17):
        x=-W/2+0.05+i*(W-0.1)/16; box(x-0.012,x+0.012,-0.88,-0.84,0.14,1.05,RAIL)
    box(-W/2,W/2,-0.9,-0.82,1.05,1.12,RAIL)
def v2():  # window with AC outdoor unit and sunshade
    opening(-1.0,0.2,0.85,2.5); slab()
    box(-1.1,0.3,-0.35,0.02,2.5,2.57,TRIM)
    box(0.5,1.4,-0.5,0.0,0.7,1.25,AC); box(0.55,1.35,-0.52,-0.5,0.75,1.2,DARK)
    for i in range(4): box(0.55,1.35,-0.53,-0.5,0.8+i*0.1,0.84+i*0.1,RAIL)
def v3():  # wide ribbon window with shutters
    opening(-1.45,1.45,0.9,2.45,depth=0.2); slab(0.12)
    for sx in (-1.45,1.45-0.5): box(sx,sx+0.5,-0.04,0.0,0.9,2.45,mat('shut',(0.3,0.4,0.32)) if False else DARK)
    box(-1.5,1.5,-0.2,0.05,2.45,2.52,TRIM)
VARS=[v0,v1,v2,v3]
def render(path,mask):
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=H
    co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
    co.location=(0,-10,H/2); co.rotation_euler=(math.radians(90),0,0)
    cam.shift_x=0
    if not mask:
        ld=bpy.data.lights.new('s','SUN'); ld.energy=3.2; ld.angle=math.radians(8)
        lo=bpy.data.objects.new('s',ld); sc.collection.objects.link(lo)
        lo.rotation_euler=(math.radians(50),math.radians(0),math.radians(-32))
        w=bpy.data.worlds.new('w'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0.62,0.7,0.8,1); w.node_tree.nodes['Background'].inputs[1].default_value=0.9; sc.world=w
    else:
        w=bpy.data.worlds.new('w2'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(0,0,0,1); sc.world=w
        for o in sc.objects:
            if o.type=='MESH':
                m=o.data.materials[0]
                o.data.materials.clear(); o.data.materials.append(mat('mg',None,emit=(1,1,1)) if m.name.startswith('glass') else mat('mk',None,emit=(0,0,0)))
    sc.render.filepath=path; bpy.ops.render.render(write_still=True)
    for o in list(sc.objects): bpy.data.objects.remove(o,do_unlink=True)
for i,f in enumerate(VARS):
    for mask in (False,True):
        clear(); f(); render(OUT+f'f{i}{"m" if mask else "c"}.png',mask)
print('done')
