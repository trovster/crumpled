"""CPU render of the exported title scene. Blender runs this via scripts/artwork.mjs."""
import bpy
import json
import numpy as np
import sys
from pathlib import Path
from mathutils import Matrix, Vector

work = Path(sys.argv[-1])
data = json.loads((work / 'scene.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 6
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.resolution_x, scene.render.resolution_y = 1200, 630
scene.render.resolution_percentage = 100
scene.render.filepath = str(work / 'frame.png')
scene.world = bpy.data.worlds.new('Daylight')
scene.world.use_nodes = True
scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value=(.52,.71,1.,1.)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .38
for rec in data['meshes']:
    if not rec['matrices']:
        continue
    geo = bpy.data.meshes.new('Mesh')
    coords = np.fromfile(rec['file']+'.xyz', dtype=np.float32).reshape((-1,3))
    faces = np.fromfile(rec['file']+'.idx', dtype=np.uint32).reshape((-1,3))
    geo.from_pydata(coords.tolist(), [], faces.tolist())
    mat = bpy.data.materials.new('Finish')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bs = nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*rec['rgb'], 1.)
    bs.inputs['Roughness'].default_value = rec['rough']
    bs.inputs['Metallic'].default_value = rec['metal']
    if rec['glass']:
        bs.inputs['Transmission Weight'].default_value = .32
    if rec['textured']:
        noise = nodes.new('ShaderNodeTexNoise')
        uv = nodes.new('ShaderNodeTexCoord')
        noise.inputs['Scale'].default_value = 98
        mat.node_tree.links.new(uv.outputs['Object'], noise.inputs['Vector'])
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .32
        bump.inputs['Distance'].default_value = .015
        mat.node_tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        mat.node_tree.links.new(bump.outputs['Normal'], bs.inputs['Normal'])
    geo.materials.append(mat)
    for transform in rec['matrices']:
        obj = bpy.data.objects.new('Pass', geo)
        scene.collection.objects.link(obj)
        obj.matrix_world = Matrix([transform[i:i+4] for i in range(0,16,4)]).transposed()

bpy.ops.object.light_add(type='SUN',location=(0,20,0))
light = bpy.context.object
light.rotation_euler = Vector((.32,-.65,.76)).to_track_quat('-Z','Y').to_euler()
light.data.energy,light.data.angle,light.data.color = 5.2,.045,(1.,.81,.59)
bpy.ops.object.camera_add(location=data['eye'])
cam = scene.camera = bpy.context.object
fwd = (Vector(data["target"])-cam.location).normalized()
right = fwd.cross(Vector((0.,1.,0.))).normalized()
up = right.cross(fwd)
cam.rotation_euler = Matrix([right,up,-fwd]).transposed().to_euler()
cam.data.lens = 28.2
cam.data.shift_x = -.196
cam.data.shift_y = .026
cam.data.clip_end = 1000
bpy.ops.render.render(write_still=True)
