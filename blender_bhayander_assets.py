"""Generate reusable Bhayander/Mumbai building archetypes for City Pulse.
Run with Blender 4.x: blender -b -P blender_bhayander_assets.py
Output: ./blender_out/bhayander_archetypes.glb
These are visual archetypes, not reconstructions of specific surveyed buildings.
"""
import bpy, math, os
from mathutils import Vector

OUT=os.path.abspath("blender_out")
os.makedirs(OUT,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE_NEXT'

def material(name, color, rough=0.82, metallic=0.0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Roughness"].default_value=rough
    p.inputs["Metallic"].default_value=metallic
    return m

MAT={
 "plaster":material("Warm weathered plaster",(0.66,.59,.48)),
 "cream":material("Aged cream paint",(.78,.72,.6)),
 "concrete":material("Exposed concrete",(.48,.49,.47)),
 "blue":material("Faded blue paint",(.31,.43,.49)),
 "terracotta":material("Terracotta",(.49,.22,.14)),
 "glass":material("Smoky window glass",(.075,.13,.18),.22,.18),
 "dark":material("Shadow recess",(.045,.055,.06)),
 "metal":material("Painted steel",(.19,.22,.23),.38,.55),
 "white":material("Water tank polymer",(.78,.8,.78),.45),
 "sign":material("Shop sign backing",(.78,.38,.12)),
 "roof":material("Roof waterproofing",(.32,.31,.28)),
}
def cube(name, loc, scale, mat, bevel=.025):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o=bpy.context.object; o.name=name; o.dimensions=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mat)
    if bevel:
        mod=o.modifiers.new("Worn softened edges","BEVEL"); mod.width=bevel; mod.segments=2
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    return o
def cyl(name,loc,radius,depth,mat,verts=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=radius,depth=depth,location=loc)
    o=bpy.context.object; o.name=name; o.data.materials.append(mat); return o
def join_group(name, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join(); root=bpy.context.object; root.name=name
    return root

def apartment(origin=(0,0,0), floors=5, width=8, depth=7, balcony=True):
    ox,oy,oz=origin; h=floors*3.05; parts=[]
    parts.append(cube("Apartment shell",(ox,oy,oz+h/2),(width,depth,h),MAT["plaster"],.06))
    parts.append(cube("Roof slab",(ox,oy,oz+h+.12),(width+.25,depth+.25,.24),MAT["concrete"],.025))
    for f in range(floors):
        z=oz+1.0+f*3.05
        for col in range(3):
            x=ox-width/2+(col+.5)*width/3
            parts.append(cube("Recessed window",(x,oy-depth/2-.035,z),(1.25,.07,1.65),MAT["glass"],.015))
            parts.append(cube("Window sill",(x,oy-depth/2-.1,z-.88),(1.5,.18,.12),MAT["cream"],.015))
            if balcony and col!=1:
                parts.append(cube("Balcony deck",(x,oy-depth/2-.55,z-.85),(1.75,1.0,.14),MAT["concrete"],.025))
                parts.append(cube("Balcony rail top",(x,oy-depth/2-1.0,z-.15),(1.75,.06,.08),MAT["metal"],.01))
                for k in range(7):
                    parts.append(cube("Balcony baluster",(x-.82+k*.273,oy-depth/2-1.0,z-.5),(.035,.045,.65),MAT["metal"],.006))
    for x in (-width*.25,width*.25):
        parts.append(cube("Facade vertical pilaster",(ox+x,oy-depth/2-.07,oz+h/2),(.12,.12,h),MAT["cream"],.015))
    # Roof service room and overhead tank
    parts.append(cube("Stair head",(ox+width*.22,oy,oz+h+.95),(2.0,2.1,1.7),MAT["concrete"],.035))
    parts.append(cyl("Water tank",(ox-width*.22,oy,oz+h+.85),.72,1.25,MAT["white"]))
    parts.append(cyl("Tank lid",(ox-width*.22,oy,oz+h+1.5),.73,.12,MAT["white"]))
    return join_group("Mumbai suburban apartment archetype",parts)

def chawl(origin=(14,0,0), floors=3):
    ox,oy,oz=origin; w,d=11,5; h=floors*3.0; parts=[]
    parts.append(cube("Chawl shell",(ox,oy,oz+h/2),(w,d,h),MAT["cream"],.04))
    for f in range(floors):
        z=oz+1.25+f*3
        for col in range(5):
            x=ox-w/2+(col+.5)*w/5
            parts.append(cube("Small window",(x,oy-d/2-.05,z),(.9,.08,1.25),MAT["glass"],.01))
            parts.append(cube("Corridor slab",(x,oy-d/2-.55,z-.78),(2.1,1.0,.13),MAT["concrete"],.02))
            parts.append(cube("Corridor rail",(x,oy-d/2-1.05,z-.25),(2.0,.05,.07),MAT["metal"],.008))
            for k in range(5):
                parts.append(cube("Rail upright",(x-.8+k*.4,oy-d/2-1.05,z-.52),(.035,.04,.55),MAT["metal"],.005))
    parts.append(cube("Roof",(ox,oy,oz+h+.08),(w+.25,d+.25,.16),MAT["roof"],.02))
    return join_group("Mumbai chawl archetype",parts)

def shop_house(origin=(32,0,0), floors=3):
    ox,oy,oz=origin; w,d=5,6; h=floors*3.2; parts=[]
    parts.append(cube("Shop house shell",(ox,oy,oz+h/2),(w,d,h),MAT["terracotta"],.04))
    parts.append(cube("Shopfront recess",(ox,oy-d/2-.04,oz+1.3),(3.6,.08,2.35),MAT["dark"],.01))
    parts.append(cube("Roller shutter",(ox,oy-d/2-.1,oz+1.15),(3.4,.08,2.0),MAT["metal"],.01))
    parts.append(cube("Shop fascia sign",(ox,oy-d/2-.13,oz+2.75),(4.5,.12,.48),MAT["sign"],.015))
    for f in range(1,floors):
        z=oz+3.2*f+1.4
        parts.append(cube("Upper window",(ox,oy-d/2-.06,z),(2.0,.08,1.65),MAT["glass"],.015))
        parts.append(cube("Sunshade",(ox,oy-d/2-.35,z+.95),(2.5,.7,.12),MAT["concrete"],.02))
    parts.append(cube("Roof slab",(ox,oy,oz+h+.1),(w+.2,d+.2,.2),MAT["concrete"],.02))
    return join_group("Mumbai mixed-use shop house archetype",parts)

def industrial_shed(origin=(45,0,0)):
    ox,oy,oz=origin; parts=[]
    parts.append(cube("Industrial shed",(ox,oy,oz+2.5),(12,9,5),MAT["concrete"],.04))
    parts.append(cube("Long metal roof",(ox,oy,oz+5.1),(12.5,9.5,.25),MAT["metal"],.025))
    for x in (-4,-2,0,2,4):
        parts.append(cube("Clerestory panel",(ox+x,oy-4.55,oz+3.8),(1.3,.08,1.1),MAT["glass"],.01))
    parts.append(cube("Roll-up loading door",(ox,oy-4.62,oz+1.5),(4,.08,3),MAT["dark"],.015))
    return join_group("Industrial shed archetype",parts)

roots=[
 apartment((0,0,0),floors=6,width=9,depth=8),
 chawl((16,0,0),floors=3),
 shop_house((34,0,0),floors=3),
 industrial_shed((48,0,0)),
]
# Apply transforms and export named reusable meshes as a compact asset library.
bpy.ops.object.select_all(action='SELECT')
for o in bpy.context.selected_objects:
    for mod in list(o.modifiers):
        try:bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:pass
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,"bhayander_archetypes.glb"),export_format='GLB',export_apply=True)
print("Exported",len(roots),"procedural local architecture archetypes to",OUT)
