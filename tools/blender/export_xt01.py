"""
Builds the XT-01. Usage: export_xt01.py [FOLDER] [--views FOLDER view ...]

Without options it writes to content/vehicles: xt-01.glb and xt-01-cabin.glb, which the game loads,
and source/xt-01.blend.
"""

import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import export  # noqa: E402
import preview  # noqa: E402
import sticker  # noqa: E402
import tiziu  # noqa: E402
import xt01  # noqa: E402

PALETTE = {
    **export.PALETTE,
    'rim': ((0.96, 0.74, 0.04), 0.4, 0.3), 'caliper': ((0.90, 0.30, 0.05), 0.45, 0), 'amber': ((0.97, 0.76, 0.05), 0.35, 0),
    'cloth': ((0.10, 0.11, 0.14), 0.95, 0), 'belt': ((0.03, 0.22, 0.62), 0.8, 0), 'metal': ((0.55, 0.56, 0.58), 0.35, 1),
    # The driver. New colours go at the end: the garage finds the others by their place.
    'suit': ((0.055, 0.058, 0.066), 0.8, 0), 'helmet': ((0.93, 0.94, 0.95), 0.25, 0), 'visor': ((0.03, 0.05, 0.09), 0.08, 0.4),
    'glove': ((0.05, 0.05, 0.06), 0.8, 0), 'boot': ((0.55, 0.51, 0.47), 0.6, 0), 'trim_orange': ((0.96, 0.36, 0.03), 0.5, 0),
}
# The chassis is painted in one blue, which the garage may replace.
BLUE = (0.075, 0.13, 0.46)
SOLID = {'paint': 'paint', 'glass': 'glass', 'lens': 'lens', 'led': 'led', 'red': 'brake', 'reverse': 'reverse',
         'sticker': 'sticker', 'screen': 'screen'}
CABIN = ('cabin', 'Cockpit', 'steering', 'screen')


def materials():
    image, material = export.image, export.material
    colors = np.array([[c for c, _, _ in PALETTE.values()]])
    surface = np.array([[(1, r, m) for _, r, m in PALETTE.values()]], float)
    return {
        'paint': material('paint', roughness=0.38, metallic=0.35, texture=image('xt01-paint', np.tile(np.array(BLUE), (8, 8, 1))), coat=1.0),
        'trim': material('trim', texture=image('xt01-palette', colors), surface=image('xt01-surface', surface, True)),
        'lens': material('lens', (0.9, 0.93, 0.95), 0.05, alpha=0.35),
        'led': material('led', (0.95, 0.97, 1.0), 0.3, glow=(0.95, 0.97, 1.0)),
        'brake': material('brake', (0.42, 0.02, 0.02), 0.2),
        'reverse': material('reverse', (0.62, 0.62, 0.60), 0.2),
        'sticker': material('sticker', roughness=0.45, texture=sticker.picture(tempfile.mkdtemp())),
        'screen': material('screen', (0.01, 0.012, 0.016), 0.25),
    }


def place(body, zone, kind, p):
    """Place of each vertex in the textures."""
    if kind in PALETTE:
        return np.tile([(list(PALETTE).index(kind) + 0.5) / len(PALETTE), 0.5], (len(p), 1))
    if kind == 'screen':
        w, h = xt01.SCREEN_SIZE
        return np.stack([0.5 - p[:, 0] / w, 0.5 + p[:, 2] / h], axis=1)
    if kind == 'sticker':
        middle = sum(xt01.BOARD[1]) / 2
        # Read from either side: what is in front is on the left of who looks from the left.
        along = middle - p[:, 2]
        across = np.sign(p[:, 0]) * p[:, 1]
        return sticker.coordinates(np.stack([along, across], axis=1), 0.0, xt01.STICKER_SCALE)
    return np.full((len(p), 2), 0.5)


def empty(name, parent=None):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.1
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    return o


def scene():
    """The parts that the game loads, by name."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects, looks = {}, materials()
    make = lambda name, meshes, zone='car': export.add(name, None, [(zone, meshes, False)], looks, place, SOLID)
    for level in (0, 1):
        body, wheel = xt01.build(level)
        if level == 0:
            objects['body_0'] = empty('body_0')
            objects['Chassis'] = make('Chassis', body)
            objects['Chassis'].parent = objects['body_0']
            pilot = xt01.new_meshes()
            xt01.build_pilot(pilot)
            objects['Pilot'] = make('Pilot', pilot)
            objects['Pilot'].parent = objects['body_0']
            for name, meshes in xt01.extras().items():
                objects[name] = make(name, meshes)
                objects[name].parent = objects['body_0']
            meshes = xt01.new_meshes()
            xt01.build_interior(meshes)
            objects['interior'] = make('interior', meshes)
            objects['cabin'] = empty('cabin')
            for name, meshes in xt01.build_cabin().items():
                objects[name] = make(name, meshes)
                if name not in ('steering', 'screen'):
                    objects[name].parent = objects['cabin']
            for name, ((x, l, z), tilt) in (('steering', xt01.WHEEL), ('screen', xt01.SCREEN)):
                objects[name].location, objects[name].rotation_euler = (x, -l, z), (tilt, 0, 0)
            for name, meshes in xt01.moving_parts().items():
                objects[name] = make(name, meshes)
        else:
            objects['body_1'] = make('body_1', body)
        objects[f'wheel_{level}'] = make(f'wheel_{level}', wheel)
    objects['body_2'] = export.simplify(objects['body_1'], 'body_2', 0.33)
    far = {kind: tiziu.Mesh() for kind in tiziu.MATERIALS}
    tiziu.build_far_wheel(far)
    for mesh in far.values():
        mesh.points = [p * xt01.WHEEL_RADIUS / tiziu.WHEEL_RADIUS for p in mesh.points]
    objects['wheel_2'] = make('wheel_2', far)
    return objects


def triangles(objects):
    return {name: len(o.data.polygons) for name, o in objects.items() if o.data}


def assemble(objects):
    """The whole car, for the photo of the garage and for the source file."""
    root = empty('XT-01')
    keep = {'Chassis', 'interior', 'Pilot'}
    for name, o in objects.items():
        if name not in keep and name not in ('body_0',):
            o.hide_render = o.hide_viewport = True
    for name in keep:
        objects[name].parent = root
    for front, l in ((True, xt01.FRONT), (False, xt01.REAR)):
        for side in (1, -1):
            hub = np.array([side * xt01.TRACK / 2, -l, xt01.AXLE_HEIGHT])
            def copy(source, location, rotation=None):
                o = objects[source].copy()
                o.parent, o.location, o.scale.x = root, location, side
                o.hide_render = o.hide_viewport = False
                if rotation is not None:
                    o.rotation_mode = 'QUATERNION'
                    o.rotation_quaternion = rotation
                bpy.context.scene.collection.objects.link(o)
            copy('wheel_0', hub)
            copy('hub_front' if front else 'hub_rear', hub)
            for name, (at_hub, at_chassis) in xt01.LINKS.items():
                start = np.array([side * at_chassis[0], -at_chassis[1], at_chassis[2]])
                stop = np.array([side * at_hub[0], -at_hub[1], at_hub[2]])
                from mathutils import Vector
                copy(name, hub + start, Vector(stop - start).to_track_quat('-Z', 'X'))


preview.VIEWS.update({
    'xt_garage': ((3.9, -5.6, 2.3), (0.0, -0.05, 0.85), 50), 'xt_side': ((10, 0, 0.9), (0, 0, 0.9), None),
    'xt_rear': ((-3.8, 5.6, 2.5), (0, 0.1, 0.85), 50),
})

if __name__ == '__main__':
    options = sys.argv[1:]
    made = scene()
    print('triangles:', triangles(made))
    if options[:1] == ['--views']:
        assemble(made)
        preview.studio()
        for view in options[2:]:
            preview.render(view, options[1], *preview.QUALITY)
    else:
        folder = Path(options[0]) if options else export.OUTPUT
        export.write([name for name in made if name not in CABIN], folder / 'xt-01.glb')
        export.write(CABIN, folder / 'xt-01-cabin.glb')
        assemble(made)
        (folder / 'source').mkdir(exist_ok=True)
        file = folder / 'source/xt-01.blend'
        bpy.ops.file.pack_all()
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(file), compress=True)
        print(f'{file.name}: {file.stat().st_size / 1e6:.2f} MB')
