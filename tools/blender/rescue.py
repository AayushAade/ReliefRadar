"""A rescue boat crossing a flooded neighbourhood at dusk, built entirely from code and rendered with Blender.

    Blender --background --factory-startup --python tools/blender/rescue.py -- <wide|tall> <out.png> [scale] [samples]

wide is the closing scene of the landing page, tall the foot of the dashboard's sidebar. It is an illustration:
the houses, boat and people are invented, and stand for no real place, agency or event.
"""

import math
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

view, out, scale, samples = (sys.argv[sys.argv.index("--") + 1 :] + ["1", "160"][-(4 - len(sys.argv[sys.argv.index("--") + 1 :])) :])[:4]
scale, samples = float(scale), int(samples)
random.seed(11)
rng = np.random.default_rng(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
link = scene.collection.objects.link


# -- helpers ------------------------------------------------------------------


def hexa(code: str) -> tuple:
    """A web colour as the linear light Blender works in."""
    return (*(((c / 255) / 12.92 if c / 255 <= 0.04045 else ((c / 255 + 0.055) / 1.055) ** 2.4) for c in bytes.fromhex(code)), 1)


def material(name, color, rough=0.8, glow=0.0, stain=None, bump=0.0, size=2.0, **more):
    m = bpy.data.materials.new(name)
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = hexa(color)
    b.inputs["Roughness"].default_value = rough
    if glow:
        b.inputs["Emission Color"].default_value = hexa(color)
        b.inputs["Emission Strength"].default_value = glow
    for key, value in more.items():
        b.inputs[key.replace("_", " ")].default_value = value
    if stain or bump:
        at = t.nodes.new("ShaderNodeNewGeometry")
        noise = t.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = size
        noise.inputs["Detail"].default_value = 9
        noise.inputs["Roughness"].default_value = 0.62
        t.links.new(at.outputs["Position"], noise.inputs["Vector"])
        if stain:  # Weathered paint, and a wet, dirty band just above the water.
            ramp = t.nodes.new("ShaderNodeValToRGB")
            ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.36, 0.62
            ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = hexa(stain), hexa(color)
            t.links.new(noise.outputs["Fac"], ramp.inputs["Factor"])
            split = t.nodes.new("ShaderNodeSeparateXYZ")
            t.links.new(at.outputs["Position"], split.inputs["Vector"])
            wet = t.nodes.new("ShaderNodeMapRange")
            wet.inputs["From Min"].default_value, wet.inputs["From Max"].default_value = 0.15, 0.75
            wet.inputs["To Min"].default_value, wet.inputs["To Max"].default_value = 0.22, 1.0
            t.links.new(split.outputs["Z"], wet.inputs["Value"])
            dim = t.nodes.new("ShaderNodeVectorMath")
            dim.operation = "SCALE"
            t.links.new(ramp.outputs["Color"], dim.inputs["Vector"])
            t.links.new(wet.outputs["Result"], dim.inputs["Scale"])
            t.links.new(dim.outputs["Vector"], b.inputs["Base Color"])
        if bump:
            n = t.nodes.new("ShaderNodeBump")
            n.inputs["Strength"].default_value = bump
            n.inputs["Distance"].default_value = 0.05
            t.links.new(noise.outputs["Fac"], n.inputs["Height"])
            t.links.new(n.outputs["Normal"], b.inputs["Normal"])
    return m


def mesh(name, verts, faces, mat=None, smooth=False):
    d = bpy.data.meshes.new(name)
    d.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    if mat:
        d.materials.append(mat)
    if smooth:
        d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    o = bpy.data.objects.new(name, d)
    link(o)
    return o


def box(at, size, mat, turn=0.0, soft=0.03, parent=None):
    x, y, z = (s / 2 for s in size)
    v = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]
    o = mesh("box", v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat)
    o.location, o.rotation_euler.z = at, turn
    if soft:
        b = o.modifiers.new("b", "BEVEL")
        b.width, b.segments = soft, 2
    o.parent = parent
    return o


def tube(points, radius, mat, closed=False, parent=None, round_=6):
    c = bpy.data.curves.new("tube", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = "3D", radius, round_, True
    s = c.splines.new("POLY")
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points, strict=True):
        p.co = (*q, 1)
    s.use_cyclic_u, s.use_smooth = closed, True
    c.materials.append(mat)
    o = bpy.data.objects.new("tube", c)
    link(o)
    o.parent = parent
    return o


def ball(at, size, mat, parent=None, n=20):
    v = [(math.sin(math.pi * i / n) * math.cos(2 * math.pi * j / n), math.sin(math.pi * i / n) * math.sin(2 * math.pi * j / n), math.cos(math.pi * i / n)) for i in range(n + 1) for j in range(n)]
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(n) for j in range(n)]
    o = mesh("ball", v, f, mat, smooth=True)
    o.location, o.scale, o.parent = at, size, parent
    return o


def lamp(kind, at, energy, color, aim=None, **more):
    d = bpy.data.lights.new("lamp", kind)
    d.energy, d.color = energy, hexa(color)[:3]
    for k, v in more.items():
        setattr(d, k, v)
    o = bpy.data.objects.new("lamp", d)
    link(o)
    o.location = at
    if aim is not None:
        o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    return o


# -- materials ----------------------------------------------------------------

WALLS = [
    material("lime", "9fb0b8", stain="5d6b73", bump=0.35),
    material("ochre", "a8916c", stain="6b5a43", bump=0.35),
    material("blue", "6f93ab", stain="42596a", bump=0.35),
    material("rose", "a07f78", stain="63504c", bump=0.35),
    material("grey", "8a9196", stain="50575c", bump=0.35),
]
CONCRETE = material("concrete", "7c8489", stain="4a5156", bump=0.5, size=4)
TILE = material("tile", "7a4a3a", stain="40302b", bump=0.8, size=5)
FRAME = material("frame", "39454f", 0.6)
GLASS = material("glass", "0b1420", 0.08)
LIT = material("lit", "ffb765", glow=2.6)
TANK = material("tank", "0c0e12", 0.45)
WOOD = material("pole", "4d5257", stain="2c3034", bump=0.4)
WIRE = material("wire", "0a0c10", 0.6)
BARK = material("bark", "2d2722", bump=0.8, size=6)
LEAF = material("leaf", "2b4a33", 0.7)
RUBBER = material("rubber", "e2571a", 0.42)
DARK = material("dark", "14181f", 0.5)
VEST = material("vest", "ff6a1f", 0.6)
HELMET = material("helmet", "f2f4f7", 0.35)
SKIN = material("skin", "6b4430", 0.6)
CLOTHES = [material(f"cloth{i}", c, 0.85) for i, c in enumerate(("2d4a72", "7d2f3c", "c9b48a", "3f6150", "54406e"))]


# -- people -------------------------------------------------------------------


def limb(a, b, r, mat, parent):
    return tube([a, tuple((p + q) / 2 for p, q in zip(a, b, strict=True)), b], r, mat, parent=parent, round_=4)


def person(at, turn=0.0, tall=1.65, cloth=None, crew=False, sit=False, wave=False, parent=None):
    root = bpy.data.objects.new("person", None)
    link(root)
    root.location, root.rotation_euler.z, root.parent = at, turn, parent
    root.scale = (tall / 1.7,) * 3
    cloth = cloth or random.choice(CLOTHES)
    hip = 0.45 if sit else 0.88
    knee = (0.42, 0.45) if sit else (0.03, 0.46)
    for side in (-0.1, 0.1):
        limb((0, side, hip), (knee[0], side * 1.2, knee[1]), 0.085, DARK if crew else cloth, root)
        limb((knee[0], side * 1.2, knee[1]), (knee[0] + (0.02 if sit else -0.02), side * 1.2, 0.05), 0.065, DARK if crew else SKIN, root)
    ball((0, 0, hip + 0.3), (0.135, 0.19, 0.36), cloth, root)
    if crew:
        ball((0, 0, hip + 0.33), (0.18, 0.235, 0.29), VEST, root)
    ball((0.02, 0, hip + 0.8), (0.1, 0.09, 0.125), SKIN, root)
    ball((-0.005, 0, hip + 0.845), (0.125, 0.115, 0.115), HELMET if crew else DARK, root)
    limb((0, 0, hip + 0.55), (0.01, 0, hip + 0.75), 0.05, SKIN, root)
    for side in (-1, 1):
        shoulder = (0, 0.2 * side, hip + 0.52)
        if wave and side == 1:
            elbow, hand = (0.1, 0.36, hip + 0.76), (0.12, 0.26, hip + 1.1)
        else:
            elbow, hand = (0.08, 0.29 * side, hip + 0.26), (0.28, 0.2 * side, hip + (0.2 if sit else 0.1))
        limb(shoulder, elbow, 0.055, cloth, root)
        limb(elbow, hand, 0.042, SKIN, root)
    return root


# -- the flooded neighbourhood ------------------------------------------------


def window(x, z, wide, high, lit, parent, face):
    box((x, face, z), (wide + 0.16, 0.1, high + 0.16), FRAME, parent=parent, soft=0.01)
    box((x, face - 0.04, z), (wide, 0.06, high), LIT if lit else GLASS, parent=parent, soft=0)
    box((x, face - 0.08, z), (0.05, 0.05, high), FRAME, parent=parent, soft=0)
    box((x, face - 0.3, z + high / 2 + 0.2), (wide + 0.5, 0.6, 0.08), CONCRETE, parent=parent, soft=0.01)


def house(at, size=(7, 6), floors=1, turn=0.0, wall=None, lit=0.0, tiled=False, room=True):
    """A house standing in water up to its window sills. `floors` counts those still above it."""
    root = bpy.data.objects.new("house", None)
    link(root)
    root.location, root.rotation_euler.z = at, turn
    w, d = size
    top = 2.55 + 3.0 * (floors - 1)
    wall = wall or random.choice(WALLS)
    box((0, 0, top / 2 - 1), (w, d, top + 2), wall, parent=root)
    for f in range(floors):
        box((0, 0, 2.55 + 3 * f), (w + 0.5, d + 0.5, 0.16), CONCRETE, parent=root)
        for k in range(count := max(2, int(w // 2.4))):
            x = (k + 0.5) / count * w - w / 2
            window(x, 1.35 + 3 * f, 1.05, 1.15, random.random() < lit, root, -d / 2 - 0.02)
    if tiled:
        e, h = 0.55, 1.7
        x, y, z = w / 2 + e, d / 2 + e, top + 0.08
        roof = mesh("roof", [(-x, -y, z), (x, -y, z), (x, 0, z + h), (-x, 0, z + h), (-x, y, z), (x, y, z)], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 3, 4), (1, 5, 2)], TILE)
        roof.modifiers.new("s", "SOLIDIFY").thickness = 0.12
        roof.parent = root
        return root
    for x, y, a, b in ((0, -d / 2 - 0.15, w + 0.5, 0.14), (0, d / 2 + 0.15, w + 0.5, 0.14), (-w / 2 - 0.18, 0, 0.14, d + 0.4), (w / 2 + 0.18, 0, 0.14, d + 0.4)):
        box((x, y, top + 0.35), (a, b, 0.55), wall, parent=root)
    if room:
        side = random.choice((-1, 1))
        box((side * (w / 2 - 1.3), d / 4, top + 1.25), (2.3, 2.4, 2.35), wall, parent=root)
        box((side * (w / 2 - 1.3), d / 4, top + 2.48), (2.7, 2.8, 0.12), CONCRETE, parent=root)
        tank = tube([(0, 0, 0), (0, 0, 0.5), (0, 0, 1.0)], 0.52, TANK, parent=root, round_=8)
        tank.location = (side * (w / 2 - 1.3), d / 4, top + 2.56)
    return root


def tree(at, tall, spread, seed):
    r = np.random.default_rng(seed)
    blobs = [(r.normal(0, spread * 0.42), r.normal(0, spread * 0.42), tall * r.uniform(0.55, 0.95), spread * r.uniform(0.32, 0.55)) for _ in range(9)]
    verts, faces = [], []
    for x, y, z, s in blobs:
        n = int(3400 * s)
        d = r.normal(size=(n, 3))
        d /= np.linalg.norm(d, axis=1)[:, None]
        c = d * (s * r.uniform(0.55, 1.05, (n, 1))) * (1, 1, 0.72) + (x, y, z)
        a, b = r.normal(size=(2, n, 3)) * 0.075
        for p, q, o in zip(a, b, c, strict=True):
            k = len(verts)
            verts += [o - p, o + q, o + p, o - q]
            faces.append((k, k + 1, k + 2, k + 3))
    o = mesh("leaves", verts, faces, LEAF)
    o.location = at
    trunk = [(0, 0, -2), (0.1, 0.05, tall * 0.3), (0.0, 0.1, tall * 0.7)]
    tube(trunk, spread * 0.075, BARK).location = at
    for x, y, z, _ in blobs[:6]:
        tube([(0.08, 0.05, tall * 0.34), (x * 0.5, y * 0.5, (tall * 0.34 + z) / 2 + 0.2), (x, y, z)], spread * 0.03, BARK).location = at


def poles(points):
    tops = []
    for x, y, lean in points:
        tube([(x, y, -2), (x + lean * 0.5, y, 3), (x + lean, y, 7.2)], 0.12, WOOD)
        for z, w in ((6.9, 2.0), (6.3, 1.5)):
            box((x + lean * z / 7.2, y, z), (w, 0.1, 0.1), WOOD, soft=0.01)
        tops.append([(x + lean * z / 7.2 + s, y, z + 0.12) for z, s in ((6.9, -0.9), (6.9, 0.9), (6.3, -0.65), (6.3, 0.65))])
    for a, b in zip(tops, tops[1:], strict=False):
        for p, q in zip(a, b, strict=True):
            sag = math.dist(p, q) * 0.035
            tube([tuple(p[k] + (q[k] - p[k]) * i / 14 - (sag * 4 * (i / 14) * (1 - i / 14) if k == 2 else 0) for k in range(3)) for i in range(15)], 0.014, WIRE, round_=2)


HOME = Vector((-7.5, 5.5, 0))
house(HOME, (8.4, 6.4), 1, 0.16, WALLS[2], room=True)
for x, y, turn, tall, wave in ((-9.0, 3.3, -0.5, 1.62, False), (-8.1, 3.1, -0.35, 1.7, True), (-7.3, 3.4, -0.4, 1.18, False), (-6.3, 3.4, -0.5, 1.6, False)):
    person((x, y, 2.64), turn, tall, wave=wave)
LANTERN = HOME + Vector((-0.95, -3.18, 3.34))  # On the parapet.
lamp("POINT", LANTERN + Vector((0, -0.05, 0.25)), 110, "ffae58", shadow_soft_size=0.09)
ball(LANTERN, (0.09, 0.09, 0.14), material("lantern", "ffc27a", glow=22))

house((9.5, 17, 0), (7, 6), 2, -0.2, WALLS[1], 0.12)
house((-19.5, 15, 0), (7.5, 6), 1, 0.3, tiled=True)
house((-3.2, 27, 0), (8, 7), 1, -0.1, WALLS[0], tiled=True)
house((20, 25, 0), (8, 6), 1, -0.35, WALLS[3])
house((-14, 34, 0), (7, 6), 2, 0.2, WALLS[4], 0.1)
house((5, 46, 0), (9, 7), 2, 0.05, WALLS[2], 0.1)
house((30, 42, 0), (8, 7), 1, -0.3, tiled=True)
house((-29, 30, 0), (8, 6), 1, 0.35, WALLS[1])
for _ in range(20):
    house((rng.uniform(-75, 75), rng.uniform(62, 120), 0), (rng.uniform(6, 10), 6), int(rng.integers(1, 4)), rng.uniform(-0.4, 0.4), lit=0.05, tiled=rng.random() < 0.35)
for i, (x, y, tall, spread) in enumerate(((-15.5, 9.5, 7.6, 3.6), (15.4, 21, 8.4, 4.2), (1.8, 34, 8.8, 4.4), (-24, 24, 9.5, 4.8), (26, 33, 8.6, 4.2), (-8, 50, 10, 5), (40, 52, 11, 5.4), (-44, 50, 11, 5.4), (16, 64, 11, 5.5), (-26, 70, 11, 5.6))):
    tree((x, y, 0), tall, spread, i)
poles([(15.5, -3, 0.1), (13.6, 12, -0.25), (12.4, 29, 0.35), (11.5, 47, -0.1), (10.8, 66, 0.2), (10, 88, 0)])

# Low hills, lost in the haze.
for y, high, seed in ((170, 15, 1), (240, 30, 2)):
    r = np.random.default_rng(seed)
    xs = np.linspace(-260, 260, 160)
    h = sum(np.sin(xs / s + r.uniform(0, 6)) * s for s in (61, 33, 17, 7)) / 118 * high * 0.5 + high * 0.55
    v = [(x, y, -2) for x in xs] + [(x, y, max(0, z)) for x, z in zip(xs, h, strict=True)]
    mesh("hills", v, [(i, i + 1, 161 + i, 160 + i) for i in range(159)], material("hills", "26384a", 1))

# -- the boat -----------------------------------------------------------------

boat = bpy.data.objects.new("boat", None)
link(boat)
BOAT, HEADING = Vector((3.4, -5.2, 0.16)), math.radians(143)
boat.location, boat.rotation_euler = BOAT, (0.0, math.radians(-2.5), HEADING)
side = [(-2.2, 0.82, 0.12), (-1, 0.86, 0.13), (0.4, 0.84, 0.16), (1.2, 0.7, 0.22)]
bow = [(1.2 + 0.95 * math.sin(a), 0.7 * math.cos(a), 0.22 + 0.13 * math.sin(a)) for a in np.linspace(0, math.pi, 13)]
tube(side[:-1] + bow + [(x, -y, z) for x, y, z in reversed(side[:-1])], 0.27, RUBBER, parent=boat, round_=10)
box((-0.45, 0, 0.02), (3.3, 1.3, 0.08), DARK, parent=boat)
box((-2.02, 0, 0.28), (0.08, 1.3, 0.55), DARK, parent=boat)
box((-2.3, 0, 0.62), (0.4, 0.34, 0.5), DARK, parent=boat, soft=0.09)
box((-2.34, 0, 0.1), (0.16, 0.16, 0.9), DARK, parent=boat)
person((-1.55, 0.2, 0.1), 0, 1.72, crew=True, sit=True, parent=boat)
person((-0.45, -0.32, 0.1), 0.1, 1.68, crew=True, sit=True, parent=boat)
person((0.85, 0.0, 0.1), 0, 1.76, crew=True, parent=boat)

forward = Vector((math.cos(HEADING), math.sin(HEADING), 0))
beam = BOAT + forward * 1.42 + Vector((0, 0, 1.34))
ball(beam, (0.1, 0.1, 0.1), material("torch", "eaf4ff", glow=60))
lamp("SPOT", beam + forward * 0.12, 21000, "dcecff", aim=(-7.7, 3.2, 4.15), spot_size=math.radians(18), spot_blend=0.55, shadow_soft_size=0.04)

# -- water --------------------------------------------------------------------

n, reach = 620, 46.0
gx, gy = np.meshgrid(np.linspace(-reach, reach, n), np.linspace(-34, 58, n), indexing="ij")
z = np.zeros_like(gx)
for _ in range(46):
    a, long = rng.normal(0.6, 0.75), rng.uniform(0.7, 5.5)
    z += 0.0036 * long * np.sin((gx * math.cos(a) + gy * math.sin(a)) * 2 * math.pi / long + rng.uniform(0, 6.3))
u = (gx - BOAT.x) * forward.x + (gy - BOAT.y) * forward.y
v = -(gx - BOAT.x) * forward.y + (gy - BOAT.y) * forward.x
back = np.clip(-u - 0.6, 0, None)
arms = np.exp(-(((np.abs(v) - 0.8 - 0.3 * back) / (0.35 + 0.05 * back)) ** 2)) * np.exp(-back / 9) * (u < -0.6)
z += 0.13 * arms * np.sin(back * 3.1 + np.abs(v) * 1.8)
z += 0.07 * np.exp(-((v / 0.7) ** 2)) * np.exp(-back / 4) * (u < -1.6) * np.sin(back * 7 + rng.normal(size=gx.shape) * 0.7)
z *= np.clip(np.minimum(reach - np.abs(gx), np.minimum(gy + 34, 58 - gy)) / 6, 0, 1)
idx = np.arange(n * n).reshape(n, n)
WATER = material("water", "0c1a24", 0.045, IOR=1.33)
t = WATER.node_tree
bsdf = next(k for k in t.nodes if k.type == "BSDF_PRINCIPLED")
at = t.nodes.new("ShaderNodeNewGeometry")
normal = None
for size, strength in ((1.5, 0.22), (6.5, 0.16)):  # Wind ripples too fine to model.
    noise, bump_ = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeBump")
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value, noise.inputs["Distortion"].default_value = size, 6, 0.6
    bump_.inputs["Strength"].default_value, bump_.inputs["Distance"].default_value = strength, 0.06
    t.links.new(at.outputs["Position"], noise.inputs["Vector"])
    t.links.new(noise.outputs["Fac"], bump_.inputs["Height"])
    if normal:
        t.links.new(normal, bump_.inputs["Normal"])
    normal = bump_.outputs["Normal"]
t.links.new(normal, bsdf.inputs["Normal"])
mesh("water", np.stack([gx, gy, z], -1).reshape(-1, 3), np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4), WATER, smooth=True)
mesh("far water", [(-600, -80, -0.02), (600, -80, -0.02), (600, 700, -0.02), (-600, 700, -0.02)], [(0, 1, 2, 3)], WATER)

# -- air and sky --------------------------------------------------------------

haze = box((0, 95, 20), (340, 300, 44), None, soft=0)
fog = bpy.data.materials.new("haze")
fog.node_tree.nodes.clear()
scatter, end = fog.node_tree.nodes.new("ShaderNodeVolumeScatter"), fog.node_tree.nodes.new("ShaderNodeOutputMaterial")
scatter.inputs["Color"].default_value, scatter.inputs["Density"].default_value, scatter.inputs["Anisotropy"].default_value = hexa("b9cfe8"), 0.011, 0.5
fog.node_tree.links.new(scatter.outputs["Volume"], end.inputs["Volume"])
haze.data.materials.clear()
haze.data.materials.append(fog)

world = bpy.data.worlds.new("dusk")
scene.world = world
t = world.node_tree
bg = next(k for k in t.nodes if k.type == "BACKGROUND")
where, split = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ")
t.links.new(where.outputs["Generated"], split.inputs["Vector"])
ramp = t.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.0, hexa("8fb0d6")
ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.62, hexa("0a1426")
for p, c in ((0.06, "6488b5"), (0.2, "2c4870")):
    ramp.color_ramp.elements.new(p).color = hexa(c)
t.links.new(split.outputs["Z"], ramp.inputs["Factor"])
stretch, cloud = t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeTexNoise")
stretch.inputs["Scale"].default_value = (1.3, 1.3, 6.5)
cloud.inputs["Scale"].default_value, cloud.inputs["Detail"].default_value, cloud.inputs["Roughness"].default_value = 1.9, 9, 0.58
t.links.new(where.outputs["Generated"], stretch.inputs["Vector"])
t.links.new(stretch.outputs["Vector"], cloud.inputs["Vector"])
shade = t.nodes.new("ShaderNodeMapRange")
for key, value in (("From Min", 0.34), ("From Max", 0.68), ("To Min", 1.15), ("To Max", 0.3)):
    shade.inputs[key].default_value = value
t.links.new(cloud.outputs["Fac"], shade.inputs["Value"])
dim = t.nodes.new("ShaderNodeVectorMath")
dim.operation = "SCALE"
t.links.new(ramp.outputs["Color"], dim.inputs["Vector"])
t.links.new(shade.outputs["Result"], dim.inputs["Scale"])
t.links.new(dim.outputs["Vector"], bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.7
lamp("SUN", (0, 0, 50), 0.6, "9cc4ff", aim=(14, -30, 0), angle=0.12)  # The last light, from behind the houses.

# -- camera and render --------------------------------------------------------

cam = bpy.data.cameras.new("cam")
eye = bpy.data.objects.new("cam", cam)
link(eye)
if view == "wide":
    size, eye.location, aim, cam.lens = (2560, 1280), (1.2, -25.5, 2.9), (-0.9, 6, 4.4), 33
else:
    size, eye.location, aim, cam.lens = (980, 1200), (7.4, -17.5, 2.3), (-0.75, 2, 2.9), 34
eye.rotation_euler = (Vector(aim) - eye.location).to_track_quat("-Z", "Y").to_euler()
cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, (BOAT - eye.location).length * 1.25, 14
scene.camera = eye

prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
r = scene.render
r.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.cycles.samples, scene.cycles.use_denoising = samples, True
scene.cycles.max_bounces, scene.cycles.volume_bounces = 6, 0
scene.cycles.sample_clamp_indirect = 4
r.resolution_x, r.resolution_y, r.resolution_percentage = *size, round(100 * scale)
r.image_settings.file_format, r.filepath = "PNG", out
scene.view_settings.view_transform, scene.view_settings.look = "AgX", "AgX - Medium High Contrast"
scene.view_settings.exposure = 0.35
bpy.ops.render.render(write_still=True)
