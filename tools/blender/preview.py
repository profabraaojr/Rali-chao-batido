"""Builds the Tiziu and renders preview images. Usage: preview.py OUTPUT_FOLDER [view ...]"""

import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import export  # noqa: E402
import tiziu  # noqa: E402

def assemble(inside):
    """Leaves only the complete car, with four wheels, suspension and one of the two interiors."""
    shown = ('body_0', *(export.CABIN if inside else ['interior']))
    objects = export.scene()
    print('triangles:', export.triangles(objects))
    for name, o in objects.items():
        if name not in shown:
            bpy.context.scene.collection.objects.unlink(o)
    for side in (1, -1):
        for axle in (tiziu.FRONT, tiziu.REAR):
            front = axle == tiziu.FRONT
            hub = Vector((side * tiziu.TRACK / 2, -axle, tiziu.AXLE_HEIGHT))
            for name in ('wheel_0', 'hub_front' if front else 'hub_rear', 'spring', 'arm', *(['shaft'] if front else [])):
                o = objects[name].copy()
                bpy.context.scene.collection.objects.link(o)
                o.scale.x = side
                o.location = hub
                if name in tiziu.LINKS:
                    end, start = (Vector((side * x, -l, z)) for x, l, z in tiziu.LINKS[name])
                    o.location = hub + start
                    o.rotation_mode = 'QUATERNION'
                    o.rotation_quaternion = (end - start).to_track_quat('-Z', 'X')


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

# Views that need the detailed cabin.
INSIDE = ('eyes', 'dials', 'seats', 'passenger')

VIEWS = {  # camera, target, focal length; "side", "front" and "rear" are orthographic
    'front34': ((3.6, -4.6, 1.55), (0.0, -0.1, 0.62), 50), 'rear34': ((-3.7, 4.5, 1.75), (0, 0.15, 0.62), 50),
    'side': ((9, 0, 0.72), (0, 0, 0.72), None), 'front': ((0, -9, 0.72), (0, 0, 0.72), None),
    'rear': ((0, 9, 0.72), (0, 0, 0.72), None), 'top': ((0.001, 0, 9), (0, 0, 0), None),
    'nose': ((1.7, -3.2, 1.0), (0.25, -1.5, 0.55), 60), 'wheel': ((2.6, -2.3, 0.55), (0.75, -1.2, 0.42), 70),
    'tail': ((1.9, 3.0, 1.15), (0.3, 1.5, 0.75), 60),
    'eyes': ((0.36, 0.24, 1.10), (0.30, -0.7, 0.95), 17), 'dials': ((0.36, 0.12, 1.08), (0.36, -0.42, 0.90), 26),
    'seats': ((0.0, -0.33, 1.15), (0.0, 0.7, 0.72), 16), 'passenger': ((-0.45, 0.35, 1.18), (0.25, -0.45, 0.75), 17),
    'chase': ((0, 5.2, 2.0), (0, 0, 0.8), 40),
}


def render(name, folder, size, samples):
    s = bpy.context.scene
    place, target, focal = VIEWS[name]
    camera = bpy.data.cameras.new(name)
    camera.clip_start = 0.02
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
    assemble(any(view in INSIDE for view in views))
    studio()
    for view in views:
        render(view, folder, *QUALITY)
