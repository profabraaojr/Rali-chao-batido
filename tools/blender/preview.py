"""Builds the Tiziu and renders preview images. Usage: preview.py OUTPUT_FOLDER [view ...]"""

import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import tiziu  # noqa: E402

COLORS = {  # base colour, roughness, metallic
    'paint': ((0.62, 0.62, 0.60), 0.38, 0), 'black': ((0.015, 0.015, 0.015), 0.7, 0),
    'plastic': ((0.16, 0.16, 0.16), 0.55, 0), 'glass': ((0.02, 0.025, 0.03), 0.06, 0),
    'lens': ((0.75, 0.75, 0.75), 0.15, 0), 'red': ((0.30, 0.30, 0.30), 0.3, 0),
    'amber': ((0.42, 0.42, 0.42), 0.3, 0), 'metal': ((0.7, 0.7, 0.7), 0.25, 1),
    'rubber': ((0.05, 0.05, 0.05), 0.8, 0), 'rim': ((0.72, 0.72, 0.70), 0.35, 0),
}


def material(name):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes['Principled BSDF']
    color, roughness, metallic = COLORS[name]
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    if name == 'lens':
        shader.inputs['Transmission Weight'].default_value = 0.9
        shader.inputs['IOR'].default_value = 1.05
    return result


def to_object(name, meshes, materials, mirrored=False):
    points, normals, faces, slots, base = [], [], [], [], 0
    used = [m for m in meshes if meshes[m].count]
    for slot, m in enumerate(used):
        p, n, f = meshes[m].arrays()
        if mirrored:
            p, n, f = p * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
        points.append(p); normals.append(n); faces.append(f + base); slots += [slot] * len(f)
        base += len(p)
    p, n, f = np.concatenate(points), np.concatenate(normals), np.concatenate(faces)
    # Blender looks along -y at the front of a car: x stays, l becomes -y.
    turn = lambda v: v[:, [0, 1, 2]] * [1, -1, 1]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(turn(p).tolist(), [], f[:, ::-1].tolist())
    for m in used:
        mesh.materials.append(materials[m])
    mesh.polygons.foreach_set('material_index', slots)
    mesh.polygons.foreach_set('use_smooth', [True] * len(f))
    mesh.normals_split_custom_set_from_vertices(turn(n).tolist())
    result = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(result)
    return result, len(f)


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = {name: material(name) for name in tiziu.MATERIALS}
    started = time.time()
    make = lambda: {m: tiziu.Mesh() for m in tiziu.MATERIALS}
    center, left, trim, wheel, gear = (make() for _ in range(5))
    body, info = tiziu.build_body_parts(center, left)
    tiziu.build_trim(trim, body, info)
    tiziu.build_wheel(wheel)
    tiziu.build_running_gear(gear)
    total = 0
    for name, meshes, both in (('center', center, False), ('left', left, True), ('trim', trim, False), ('gear', gear, True)):
        total += to_object(name, meshes, materials)[1]
        if both:
            total += to_object(name + '_right', meshes, materials, mirrored=True)[1]
    first, count = to_object('wheel', wheel, materials)
    for i, (s, axle) in enumerate(((1, tiziu.FRONT), (-1, tiziu.FRONT), (1, tiziu.REAR), (-1, tiziu.REAR))):
        w = first if i == 0 else first.copy()
        if i:
            bpy.context.scene.collection.objects.link(w)
        w.location = (s * tiziu.TRACK / 2, -axle, tiziu.AXLE_HEIGHT)
        w.rotation_euler = (0.2 * i, 0, 0 if s > 0 else math.pi)
    corners = [o.matrix_world @ v.co for o in bpy.context.scene.objects if o.type == 'MESH' and o.name[:4] in ('cent', 'trim') for v in o.data.vertices]
    size = np.ptp(np.array(corners), axis=0)
    print(f'length {size[1]:.2f}, width with mirrors {size[0]:.2f}')
    print(f'triangles: {total + 4 * count} (wheel {count}); built in {time.time() - started:.1f} s')


def studio():
    world = bpy.data.worlds.new('studio')
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.8, 0.85, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.45
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('ground')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.33, 0.33, 0.33, 1)
    ground.materials.append(m)
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('ground', ground))
    # Long soft lamps draw the highlights that reveal the quality of a surface.
    for place, size, power in (((0, 0, 5), (2.2, 6), 260), ((5, -4, 3), (4, 1.5), 260), ((-5, 3, 2.5), (4, 1.2), 160)):
        lamp = bpy.data.lights.new('lamp', 'AREA')
        lamp.shape, lamp.size, lamp.size_y, lamp.energy = 'RECTANGLE', size[0], size[1], power
        o = bpy.data.objects.new('lamp', lamp)
        o.location = place
        o.rotation_euler = (Vector((0, 0, 0.5)) - Vector(place)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.collection.objects.link(o)


# Lower both for a quick look while modelling.
QUALITY = ((1600, 900), 32)

VIEWS = {  # camera, target, focal length; "side", "front" and "rear" are orthographic
    'front34': ((3.6, -4.6, 1.55), (0.0, -0.1, 0.62), 50), 'rear34': ((-3.7, 4.5, 1.75), (0, 0.15, 0.62), 50),
    'side': ((9, 0, 0.72), (0, 0, 0.72), None), 'front': ((0, -9, 0.72), (0, 0, 0.72), None),
    'rear': ((0, 9, 0.72), (0, 0, 0.72), None), 'top': ((0.001, 0, 9), (0, 0, 0), None),
    'nose': ((1.7, -3.2, 1.0), (0.25, -1.5, 0.55), 60), 'wheel': ((2.6, -2.3, 0.55), (0.75, -1.2, 0.42), 70),
    'tail': ((1.9, 3.0, 1.15), (0.3, 1.5, 0.75), 60),
    'chase': ((0, 5.2, 2.0), (0, 0, 0.8), 40),
}


def render(name, folder, size, samples):
    s = bpy.context.scene
    place, target, focal = VIEWS[name]
    camera = bpy.data.cameras.new(name)
    if focal:
        camera.lens = focal
    else:
        camera.type, camera.ortho_scale = 'ORTHO', 4.3
    o = bpy.data.objects.new(name, camera)
    o.location = place
    o.rotation_euler = (Vector(target) - Vector(place)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)
    s.camera = o
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising = samples, True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform = 'AgX'
    s.render.filepath = str(Path(folder) / f'{name}.png')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    folder, views = sys.argv[1], sys.argv[2:] or ['front34']
    scene()
    studio()
    for view in views:
        render(view, folder, *QUALITY)
