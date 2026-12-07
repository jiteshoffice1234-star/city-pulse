# Blender 4.x helper: bake matching-rig animation clips onto Quaternius humanoid base GLBs.
# Expected source folders:
#   assets/source/humans/human_regular_m.glb
#   assets/source/humans/human_regular_f.glb
#   assets/source/humans/human_teen_m.glb
#   assets/source/humans/human_teen_f.glb
#   assets/source/animations/*.fbx (or *.glb), with the same Universal Humanoid bone names
# Run: blender -b --python blender_build_living_city_npcs.py
# Outputs: assets/living_city/human_*.glb
import bpy, os, glob

ROOT=os.path.dirname(os.path.abspath(__file__))
HUMANS=os.path.join(ROOT,"assets","source","humans")
ANIMS=os.path.join(ROOT,"assets","source","animations")
OUT=os.path.join(ROOT,"assets","living_city")
os.makedirs(OUT,exist_ok=True)

def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

def import_asset(path):
    ext=os.path.splitext(path)[1].lower()
    before=set(bpy.context.scene.objects)
    if ext==".fbx": bpy.ops.import_scene.fbx(filepath=path)
    elif ext in (".glb",".gltf"): bpy.ops.import_scene.gltf(filepath=path)
    else: return []
    return list(set(bpy.context.scene.objects)-before)

def armature(objects):
    return next((o for o in objects if o.type=="ARMATURE"),None)

def make_action_strip(target_arm, action):
    if not target_arm.animation_data:
        target_arm.animation_data_create()
    copied=action.copy()
    copied.name=action.name.replace(" ","_")
    track=target_arm.animation_data.nla_tracks.new()
    track.name=copied.name
    track.strips.new(copied.name,1,copied)
    return copied.name

def export_character(name, source):
    clear_scene()
    base_objects=import_asset(source)
    target=armature(base_objects)
    if target is None:
        print("SKIP: no armature in",source); return
    found=[]
    for anim_path in sorted(glob.glob(os.path.join(ANIMS,"*"))):
        if os.path.splitext(anim_path)[1].lower() not in (".fbx",".glb",".gltf"):
            continue
        imported=import_asset(anim_path)
        source_arm=armature(imported)
        action=source_arm.animation_data.action if source_arm and source_arm.animation_data else None
        if action:
            # Direct action transfer requires identical Universal Humanoid bone names.
            # If the names differ, retarget the clip in Blender before running this script.
            found.append(make_action_strip(target,action))
        for obj in imported:
            bpy.data.objects.remove(obj,do_unlink=True)
    if not found:
        print("SKIP: no compatible animation actions found for",name); return
    bpy.ops.object.select_all(action="DESELECT")
    for obj in base_objects:
        if obj.name in bpy.context.scene.objects:
            obj.select_set(True)
    bpy.context.view_layer.objects.active=target
    target.animation_data.action=None
    output=os.path.join(OUT,name+".glb")
    bpy.ops.export_scene.gltf(filepath=output,export_format="GLB",use_selection=True,export_apply=True,export_animations=True,export_nla_strips=True)
    print("EXPORTED",output,"clips:",", ".join(found))

for name in ("human_regular_m","human_regular_f","human_teen_m","human_teen_f"):
    source=os.path.join(HUMANS,name+".glb")
    if os.path.exists(source):
        export_character(name,source)
    else:
        print("MISSING",source)

print("Done. The browser loader expects clips with names containing walk/run, idle/stand and sit/bench.")
