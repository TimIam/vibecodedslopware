# The Endgame is 3D, real look, Level 3 (the Farms): the four rigid animal poses that live in env_farms.glb:
# corpse_cow, corpse_pig, corpse_chicken (the death clip's last pose) and chicken_rigid (the hen standing: the engine
# instances it for the flocks, and the portrait stage reads it too).
#
# The animals themselves are another script's (critter_cow.glb, critter_pig.glb, critter_chicken.glb). So that the
# corpse on the ground is the animal that died, the poses are baked here FROM those files: the real-look one in
# assets-real/ if it is there, else the toon one in assets/. Rebuild env_farms.glb after the critters change.

import bpy
import os
from mathutils import Matrix

import common_real as CR
import env_util as U

KINDS = ('cow', 'pig', 'chicken')


def source(kind):
    """(path, 'real' | 'toon') of the animal's rigged file."""
    f = 'critter_%s.glb' % kind
    p = os.path.join(CR.ASSETS_REAL, f)
    if os.path.exists(p):
        return p, 'real'
    return os.path.join(CR.ASSETS_TOON, f), 'toon'


def _import(path):
    before = set(bpy.data.objects)
    acts = set(bpy.data.actions)
    try:
        bpy.ops.import_scene.gltf(filepath=path, disable_bone_shape=True)
    except TypeError:
        bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before], [a for a in bpy.data.actions if a not in acts]


def _pose(arm, acts, clip):
    """Puts the armature in the last frame of `clip` (None: the rest pose)."""
    ad = arm.animation_data
    if ad:
        for tr in ad.nla_tracks:
            tr.mute = True
        ad.action = None
    for pb in arm.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    if clip:
        act = next((a for a in acts if a.name == clip), None) or next((a for a in acts if a.name.split('.')[0].split('_')[0] == clip), None) \
            or next((a for a in acts if clip in a.name.lower()), None)
        if act is None:
            raise RuntimeError('no clip %s in %s' % (clip, [a.name for a in acts]))
        if ad is None:
            ad = arm.animation_data_create()
        ad.action = act
        try:
            if getattr(ad, 'action_slot', None) is None and len(act.slots):
                ad.action_slot = act.slots[0]
        except Exception:
            pass
        bpy.context.scene.frame_set(int(round(act.frame_range[1])))
    else:
        bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()


def _plain_materials(path):
    """{role: a plain material} for every material in the animal's file, read from its JSON: the role name, the base
    colour, the emission. (The importer's own materials do not come back out of the exporter with their colours:
    they are wired to the vertex colours, and the exporter then writes a default grey.)"""
    import re
    j, _ = U.read_glb(path)
    out = {}
    for m in j.get('materials', []):
        role = re.sub(r'\.\d{3}$', '', m.get('name', 'material'))
        c = m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1.0, 1.0, 1.0, 1.0])
        bm = bpy.data.materials.new(role)          # (Blender numbers a repeated name; env_farms.py takes the number off again)
        bm.use_nodes = True
        b = bm.node_tree.nodes.get('Principled BSDF')
        rough, metal = CR.SURF_PBR[CR.surface_of(role)]
        b.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1.0)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        e = m.get('emissiveFactor')
        if e and max(e) > 0:
            b.inputs['Emission Color'].default_value = (e[0], e[1], e[2], 1.0)
            b.inputs['Emission Strength'].default_value = m.get('extensions', {}).get('KHR_materials_emissive_strength', {}).get('emissiveStrength', 1.0)
        bm.diffuse_color = (c[0], c[1], c[2], 1.0)
        # (a sheet modelled with both faces on the same vertices comes through Blender with one: draw these two-sided)
        bm.use_backface_culling = False
        for k_, v_ in (m.get('extras') or {}).items():
            try:
                bm[k_] = v_
            except Exception:
                pass
        out[role] = bm
    return out


def _bake(objs, name, plain):
    """The posed meshes of objs as one plain object in world space, on the plain materials."""
    dg = bpy.context.evaluated_depsgraph_get()
    made = []
    for o in objs:
        if o.type != 'MESH':
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        n = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(n)
        ca = me.color_attributes
        if len(ca):
            ca.active_color = ca[0]
            ca.render_color_index = 0
        made.append(n)
    ob = U.join(made, name)
    ob.vertex_groups.clear()
    import re
    me = ob.data
    for i, m in enumerate(me.materials):
        role = re.sub(r'\.\d{3}$', '', m.name) if m else None
        if role not in plain:
            raise RuntimeError('%s: material %s is not in the animal\'s file' % (name, role))
        me.materials[i] = plain[role]
    return ob


def static_poses():
    """[corpse_cow, corpse_pig, corpse_chicken, chicken_rigid] and {kind: 'real' | 'toon'}. Leaves no rigs behind."""
    out, src = {}, {}
    for kind in KINDS:
        path, which = source(kind)
        src[kind] = which
        objs, acts = _import(path)
        arm = next((o for o in objs if o.type == 'ARMATURE'), None)
        # (the skinned meshes only: the importer may also leave a little sphere it draws bones with)
        meshes = [o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
        if arm is None or not meshes:
            raise RuntimeError('no rig in ' + path)
        plain = _plain_materials(path)
        _pose(arm, acts, 'death')
        out['corpse_' + kind] = _bake(meshes, 'corpse_' + kind, plain)
        if kind == 'chicken':
            _pose(arm, acts, None)
            out['chicken_rigid'] = _bake(meshes, 'chicken_rigid', plain)
        for o in objs:
            bpy.data.objects.remove(o)
        for a in acts:
            bpy.data.actions.remove(a)
    return out, src
