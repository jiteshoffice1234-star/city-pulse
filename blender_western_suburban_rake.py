# Blender 4.x generator for a detailed Mumbai-style 12-coach suburban EMU rake.
# Run: blender -b --python blender_western_suburban_rake.py
# Output: assets/living_city/western_suburban_rake.glb
import bpy, math, os
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "living_city", "western_suburban_rake.glb")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
    for block in list(datablocks):
        if block.users == 0:
            datablocks.remove(block)

def mat(name, color, metallic=0.0, rough=0.55, alpha=1.0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,alpha)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(*color,alpha)
    bs.inputs["Metallic"].default_value=metallic
    bs.inputs["Roughness"].default_value=rough
    if alpha < 1:
        bs.inputs["Alpha"].default_value=alpha
        try: m.surface_render_method="DITHERED"
        except Exception: pass
    return m

SILVER=mat("Commuter enamel silver",(.72,.76,.78),.55,.32)
BLUE=mat("Western suburban blue band",(.025,.16,.34),.25,.38)
DARK=mat("Underframe graphite",(.055,.065,.075),.45,.5)
GLASS=mat("Smoked safety glass",(.035,.11,.17),.1,.16,.34)
INTERIOR=mat("Warm interior lining",(.76,.72,.62),0,.72)
SEAT=mat("Blue vinyl seats",(.035,.19,.39),.05,.72)
METAL=mat("Brushed stainless steel",(.62,.67,.7),.75,.3)
RUBBER=mat("Tyre rubber",(.018,.02,.022),0,.9)
LIGHT=mat("Warm LED",(.95,.78,.43),.1,.2)
RED=mat("Door warning red",(.55,.045,.035),.15,.4)

def empty(name, parent=None, loc=(0,0,0)):
    o=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(o)
    if parent: o.parent=parent
    o.location=loc
    return o

def cube(name, parent, loc, dims, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,0))
    o=bpy.context.object; o.name=name; o.parent=parent; o.location=loc; o.dimensions=dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if material: o.data.materials.append(material)
    if bevel:
        mod=o.modifiers.new("Soft manufactured edges","BEVEL"); mod.width=bevel; mod.segments=2
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    return o

def cyl(name,parent,loc,radius,depth,material,axis="Y"):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=radius, depth=depth, location=(0,0,0))
    o=bpy.context.object; o.name=name; o.parent=parent; o.location=loc
    if axis=="X": o.rotation_euler[1]=math.pi/2
    if axis=="Y": o.rotation_euler[0]=math.pi/2
    if material: o.data.materials.append(material)
    return o

root=empty("Western_Suburban_9_Coach_Rake")
root["asset_note"]="Generic Mumbai suburban EMU visual model; not a surveyed or official rolling-stock replica."
root["coach_count"]=12
for ci in range(12):
    coach=empty("Coach_%02d"%(ci+1),root,(0,(ci-5.5)*20.4,0))
    coach["coach_number"]=ci+1
    # Main floor, underframe and roof.
    cube("Floor",coach,(0,0,.78),(2.92,19.7,.22),DARK,.06)
    cube("Underframe",coach,(0,0,.48),(2.72,18.8,.48),DARK,.08)
    cube("Roof",coach,(0,0,3.55),(2.96,19.9,.26),SILVER,.12)
    cube("Roof_Blue_Stripe",coach,(0,0,3.39),(3.0,19.5,.08),BLUE,.02)
    # Lower and upper side panels leave a glazed middle band.
    for side,label in [(-1,"L"),(1,"R")]:
        x=side*1.43
        cube("Lower_Side_"+label,coach,(x,0,1.18),(.13,19.6,.72),SILVER,.035)
        cube("Upper_Side_"+label,coach,(x,0,3.12),(.13,19.6,.66),SILVER,.035)
        cube("Blue_Waist_Band_"+label,coach,(side*1.505,0,1.72),(.035,19.4,.13),BLUE,.01)
        # Window bays with dark glass and silver frames.
        for wi,y in enumerate([-8.0,-5.35,-2.7,2.7,5.35,8.0]):
            cube("Window_"+label+"_%02d"%wi,coach,(side*1.505,y,2.42),(.045,1.82,1.12),GLASS,.045)
            for edge in [-.94,.94]:
                cube("WindowFrame_"+label,coach,(side*1.54,y+edge,2.42),(.055,.055,1.18),METAL,.01)
        # Door recesses and independent sliding leaves for animation in the browser.
        for di,y in enumerate([-6.7,0,6.7]):
            cube("DoorFrame_"+label+"_%02d"%di,coach,(side*1.52,y,2.05),(.12,1.56,2.55),DARK,.04)
            door=cube("Door_"+label+"_%02d"%di,coach,(side*1.59,y,2.05),(.08,.68,2.32),BLUE,.025)
            door["door_side"]=side; door["door_index"]=di
            cube("DoorGlass_"+label+"_%02d"%di,coach,(side*1.64,y,2.45),(.025,.48,.92),GLASS,.02)
        # Interior bench seats and backs along each coach side.
        for bi,y in enumerate([-7.8,-3.9,0,3.9,7.8]):
            cube("SeatBase_"+label,coach,(side*.94,y,1.12),(.72,1.65,.2),SEAT,.08)
            cube("SeatBack_"+label,coach,(side*1.20,y,1.48),(.16,1.65,.72),SEAT,.08)
        # Vertical grab poles and door-side handrails.
        for y in [-8.7,-6.7,-4.8,-2.9,0,2.9,4.8,6.7,8.7]:
            cyl("GrabPole_"+label,coach,(side*.68,y,2.12),.035,2.5,METAL,"Z")
        for y in [-6.7,0,6.7]:
            cube("Step_"+label,coach,(side*1.52,y,.78),(.42,1.45,.12),METAL,.025)
    # Interior ceiling lights, fans and transverse poles.
    for y in [-7.5,-2.5,2.5,7.5]:
        cube("Ceiling_LED",coach,(0,y,3.23),(1.25,.16,.035),LIGHT,.015)
        cyl("Ceiling_Fan",coach,(0,y+1.0,3.18),.28,.07,METAL,"Z")
    for y in [-5.2,-1.7,1.7,5.2]:
        cyl("Cross_Handrail",coach,(0,y,2.92),.035,2.55,METAL,"X")
    # Bogies: two assemblies, four wheels per coach.
    for bogie_y in [-6.6,6.6]:
        cube("Bogie_Frame",coach,(0,bogie_y,.35),(2.45,2.35,.24),DARK,.08)
        for axle_y in [-.72,.72]:
            for side in [-1,1]:
                cyl("Wheel",coach,(side*1.12,bogie_y+axle_y,.34),.39,.2,RUBBER,"X")
                cyl("Wheel_Hub",coach,(side*1.235,bogie_y+axle_y,.34),.16,.025,METAL,"X")
    # Roof vents and AC/ventilation housings.
    for y in [-7.0,-2.3,2.3,7.0]:
        cube("Roof_Vent",coach,(0,y,3.77),(.9,1.1,.22),DARK,.08)
        for x in [-.25,.25]:
            cube("Vent_Slat",coach,(x,y,3.91),(.06,.82,.035),METAL,.01)
    # Destination boards, marker lights and end coupler.
    for end in [-1,1]:
        cube("Destination_Board",coach,(0,end*9.82,3.08),(1.4,.08,.34),DARK,.04)
        cube("Marker_Light",coach,(.95,end*9.91,2.95),(.18,.08,.18),LIGHT,.03)
        cube("Coupler",coach,(0,end*10.02,.58),(.55,.42,.28),METAL,.04)
        cube("Gangway",coach,(0,end*10.0,1.85),(1.9,.18,2.45),DARK,.08)
    # Pantograph bases and insulators on selected coaches.
    if ci in (3,8):
        cube("Pantograph_Base",coach,(0,0,3.78),(1.35,1.55,.16),DARK,.04)
        for x in [-.48,.48]:
            cyl("Pantograph_Insulator",coach,(x,0,4.0),.12,.34,INTERIOR,"Z")
        for y in [-.52,.52]:
            cyl("Pantograph_Arm",coach,(0,y,4.34),.045,1.2,METAL,"X")

# Export only the generated rake and all child objects.
bpy.ops.object.select_all(action="DESELECT")
root.select_set(True)
for obj in root.children_recursive:
    obj.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True)
print("Exported:",OUT)
