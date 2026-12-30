"""Builds the Tiziu with materials and writes content/vehicles/tiziu.glb. Usage: export.py [FILE]"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import livery  # noqa: E402
import tiziu  # noqa: E402

OUTPUT = Path(__file__).parents[2] / 'content/vehicles/tiziu.glb'

# Everything that is neither paint, glass nor lamp shares one material: a texture with one texel for
# each kind. sRGB colour, roughness, metallic.
PALETTE = {
    'black': ((0.045, 0.045, 0.05), 0.85, 0), 'plastic': ((0.13, 0.13, 0.14), 0.62, 0),
    'metal': ((0.80, 0.80, 0.80), 0.28, 1), 'rubber': ((0.085, 0.083, 0.08), 0.92, 0),
    'rim': ((0.88, 0.86, 0.80), 0.38, 0), 'caliper': ((0.62, 0.16, 0.09), 0.5, 0),
    'amber': ((0.85, 0.36, 0.04), 0.22, 0),
}
SOLID = {'paint': 'paint', 'plate': 'paint', 'badge': 'paint', 'glass': 'glass', 'lens': 'lens',
         'red': 'brake', 'reverse': 'reverse'}


def image(name, pixels, linear=False):
    """Image from rows that start at the bottom."""
    h, w = pixels.shape[:2]
    result = bpy.data.images.new(name, w, h)
    if linear:
        result.colorspace_settings.name = 'Non-Color'
    rgba = np.concatenate([np.clip(pixels, 0, 1), np.ones((h, w, 1))], axis=2)
    result.pixels.foreach_set(rgba.astype(np.float32).ravel())
    result.pack()
    return result


def linear(color):
    c = np.array(color, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def material(name, color=(1, 1, 1), roughness=0.5, metallic=0.0, texture=None, surface=None, coat=0.0, alpha=1.0):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    result.use_backface_culling = True
    tree = result.node_tree
    shader = tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*linear(color), 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Alpha'].default_value = alpha
    if coat:
        shader.inputs['Coat Weight'].default_value = coat
        shader.inputs['Coat Roughness'].default_value = 0.06
    if texture:
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = texture
        tree.links.new(node.outputs['Color'], shader.inputs['Base Color'])
    if surface:
        node.interpolation = 'Closest'
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image, node.interpolation = surface, 'Closest'
        split = tree.nodes.new('ShaderNodeSeparateColor')
        tree.links.new(node.outputs['Color'], split.inputs['Color'])
        tree.links.new(split.outputs['Green'], shader.inputs['Roughness'])
        tree.links.new(split.outputs['Blue'], shader.inputs['Metallic'])
    return result


def materials(body):
    colors = np.array([[c for c, _, _ in PALETTE.values()]])
    surface = np.array([[(1, r, m) for _, r, m in PALETTE.values()]], float)
    return {
        'paint': material('paint', roughness=0.42, texture=image('livery', livery.paint(body)), coat=1.0),
        'trim': material('trim', texture=image('palette', colors), surface=image('surface', surface, True)),
        'glass': material('glass', (0.07, 0.085, 0.095), 0.05),
        'lens': material('lens', (0.9, 0.93, 0.95), 0.05, alpha=0.1),
        'brake': material('brake', (0.42, 0.02, 0.02), 0.2),
        'reverse': material('reverse', (0.62, 0.62, 0.60), 0.2),
    }


def coordinates(body, part, kind, points):
    """Place of each vertex in the textures."""
    if kind in PALETTE:
        x = (list(PALETTE).index(kind) + 0.5) / len(PALETTE)
        return np.tile([x, 0.5], (len(points), 1))
    if kind == 'plate':
        return livery.label_uv(points, livery.PLATE, 0.3925, (0.31, 0.096), -1)
    if kind == 'badge':
        return livery.label_uv(points, livery.BADGE, 0.612, (0.10, 0.06), -1)
    if kind == 'paint':
        return livery.top_uv(body, points) if part == 'center' else livery.side_uv(points)
    return np.zeros((len(points), 2))


def add(name, body, pieces, looks):
    """
    One Blender object from (part, meshes, mirrored) pieces. Blender looks along -y at the front of
    a car, so x stays and l becomes -y.
    """
    points, normals, uvs, faces, slots, base = [], [], [], [], [], 0
    used = []
    for part, meshes, mirrored in pieces:
        for kind, mesh in meshes.items():
            if not mesh.count:
                continue
            p, n, f = mesh.arrays()
            if mirrored:
                p, n, f = p * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
            look = SOLID.get(kind, 'trim')
            if look not in used:
                used.append(look)
            points.append(p)
            normals.append(n)
            uvs.append(coordinates(body, part, kind, p))
            faces.append(f + base)
            slots += [used.index(look)] * len(f)
            base += len(p)
    p, n, uv, f = (np.concatenate(a) for a in (points, normals, uvs, faces))
    f = f[:, ::-1]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((p * [1, -1, 1]).tolist(), [], f.tolist())
    for look in used:
        mesh.materials.append(looks[look])
    mesh.polygons.foreach_set('material_index', slots)
    mesh.polygons.foreach_set('use_smooth', [True] * len(f))
    mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', uv[f.ravel()].ravel())
    mesh.normals_split_custom_set_from_vertices((n * [1, -1, 1]).tolist())
    result = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(result)
    return result


def simplify(source, name, ratio):
    """Copy with fewer triangles, for a car that is only a few pixels high."""
    result = source.copy()
    result.data = source.data.copy()
    result.name = result.data.name = name
    bpy.context.scene.collection.objects.link(result)
    modifier = result.modifiers.new('simplify', 'DECIMATE')
    modifier.ratio = ratio
    bpy.context.view_layer.update()
    evaluated = result.evaluated_get(bpy.context.evaluated_depsgraph_get())
    result.data = bpy.data.meshes.new_from_object(evaluated)
    result.modifiers.clear()
    return result


def scene():
    """The car as objects named after their part and level of detail."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    objects, looks = {}, None
    for level in (0, 1):
        body, parts = tiziu.build(level)
        looks = looks or materials(body)
        pieces = [('center', parts['center'], False), ('left', parts['left'], False),
                  ('left', parts['left'], True), ('trim', parts['trim'], False)]
        objects[f'body_{level}'] = add(f'body_{level}', body, pieces, looks)
        objects[f'wheel_{level}'] = add(f'wheel_{level}', body, [('wheel', parts['wheel'], False)], looks)
        for name in tiziu.MOVING if level == 0 else ():
            objects[name] = add(name, body, [(name, parts[name], False)], looks)
    objects['body_2'] = simplify(objects['body_1'], 'body_2', 0.35)
    wheel = {kind: tiziu.Mesh() for kind in tiziu.MATERIALS}
    tiziu.build_far_wheel(wheel)
    objects['wheel_2'] = add('wheel_2', body, [('wheel', wheel, False)], looks)
    return objects


def triangles(objects):
    """Triangles of the whole car at each level."""
    count = {name: len(o.data.polygons) for name, o in objects.items()}
    gear = 2 * (count['hub_front'] + count['hub_rear'] + count['shaft']) + 4 * (count['spring'] + count['arm'])
    return [count[f'body_{i}'] + 4 * count[f'wheel_{i}'] + (gear if i == 0 else 0) for i in range(3)]


if __name__ == '__main__':
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else OUTPUT
    made = scene()
    print('triangles per level:', triangles(made))
    bpy.ops.export_scene.gltf(filepath=str(output), export_format='GLB', export_yup=True, export_tangents=False)
    print(f'{output.name}: {output.stat().st_size / 1e6:.2f} MB')
