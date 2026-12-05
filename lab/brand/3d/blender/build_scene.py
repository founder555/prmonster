"""PRmonster 3D (Blender/Cycles) - builds monster.blend from scratch.

  blender -b -P build_scene.py            -> writes monster.blend next to this file

Everything is procedural except tex/iris.png (made by make_iris.py from the approved
render's own iris). Matching target: ../renders/prmonster-3d-front-2048.png.
Rig: hop (z) > squash (scale at floor contact) > spin (z rot) > body/eye/rim.
Animation (24 fps, 108 frames = 4.5 s loop): a squash-and-stretch hop, then a smooth
360 turn while doing two small hops, then settle back to frame 1's pose.
Fur is generated hair curves (guides + clumped children, numpy), fixed seeds, no dynamics: no jitter.
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'tex', 'iris.png')
P = dict(                                  # knobs tuned against the render
    fur_count=3600, fur_children=36, fur_len=0.52, fur_radius=0.0068,
    tuft_count=7, tuft_children=220, tuft_len=0.80,
)

def srgb(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def rgb(r, g, b, a=1.0):
    return (srgb(r), srgb(g), srgb(b), a)

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.render.engine = 'CYCLES'
scn.cycles.device = 'CPU'

# ---------------------------------------------------------------- dimensions
R = 1.0                 # skin sphere radius
FLOOR = -1.10           # fur squashes a little onto the floor
EYE_R = 0.50
EYE_ELEV = math.radians(9.0)                 # eye sits a bit above centre (render)
EYE_DIR = Vector((0, -math.cos(EYE_ELEV), math.sin(EYE_ELEV)))
EYE_DIST = 0.90
EYE_C = EYE_DIR * EYE_DIST
GAZE_YAW = math.radians(17)                  # iris offset right (render: 0.37 R)
GAZE_PITCH = math.radians(2)

# ---------------------------------------------------------------- materials
def mat_nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out

m_skin, nt, out = mat_nodes('skin')          # deep red under the fur
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
b.inputs['Base Color'].default_value = rgb(150, 24, 14)
b.inputs['Roughness'].default_value = 0.9
nt.links.new(b.outputs[0], out.inputs[0])

m_fur, nt, out = mat_nodes('fur')            # Principled Hair, direct colouring
hb = nt.nodes.new('ShaderNodeBsdfHairPrincipled')
hb.parametrization = 'COLOR'
info = nt.nodes.new('ShaderNodeHairInfo')
ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.name = 'fur_ramp'
ramp.color_ramp.elements[0].color = rgb(204, 32, 18)
ramp.color_ramp.elements[1].color = rgb(230, 54, 34)
nt.links.new(info.outputs['Random'], ramp.inputs[0])
dark = nt.nodes.new('ShaderNodeMix'); dark.data_type = 'RGBA'; dark.blend_type = 'MULTIPLY'
icp = nt.nodes.new('ShaderNodeMapRange')                 # darker roots: depth in the coat
icp.inputs['From Max'].default_value = 0.55
icp.inputs['To Min'].default_value = 0.25; icp.inputs['To Max'].default_value = 0.0
nt.links.new(info.outputs['Intercept'], icp.inputs['Value'])
nt.links.new(icp.outputs[0], dark.inputs[0])
nt.links.new(ramp.outputs[0], dark.inputs[6])
dark.inputs[7].default_value = rgb(60, 8, 5)
fb = nt.nodes.new('ShaderNodeBsdfPrincipled')
nt.links.new(dark.outputs[2], fb.inputs['Base Color'])
fb.inputs['Roughness'].default_value = 0.45
fb.inputs['Sheen Weight'].default_value = 0.5
hb.inputs['Roughness'].default_value = 0.42
hb.inputs['Radial Roughness'].default_value = 0.55
hb.inputs['Coat'].default_value = 0.08
hb.inputs['IOR'].default_value = 1.55
hb.inputs['Random Roughness'].default_value = 0.25
nt.links.new(fb.outputs[0], out.inputs[0])   # (hair BSDF kept unlinked as an option)

m_rim, nt, out = mat_nodes('rim')            # velvety lip of the socket
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
b.inputs['Base Color'].default_value = rgb(100, 16, 10)
b.inputs['Roughness'].default_value = 0.75
b.inputs['Sheen Weight'].default_value = 0.8
b.inputs['Sheen Tint'].default_value = rgb(230, 90, 70)
nt.links.new(b.outputs[0], out.inputs[0])

# eye: sclera + iris planar-projected along the gaze axis (object -Y), glossy coat
m_eye, nt, out = mat_nodes('eye')
tc = nt.nodes.new('ShaderNodeTexCoord')
mp = nt.nodes.new('ShaderNodeMapping')
IRIS_TEX_HALF = 0.43 * EYE_R * 1.15          # iris edge = 0.43 R (render); tex margin 1.15
mp.inputs['Scale'].default_value = (1 / (2 * IRIS_TEX_HALF), 1 / (2 * IRIS_TEX_HALF), 1)
mp.inputs['Location'].default_value = (0.5, 0.5, 0)
sep = nt.nodes.new('ShaderNodeSeparateXYZ'); comb = nt.nodes.new('ShaderNodeCombineXYZ')
nt.links.new(tc.outputs['Object'], sep.inputs[0])
nt.links.new(sep.outputs['X'], comb.inputs['X'])
nt.links.new(sep.outputs['Z'], comb.inputs['Y'])
nt.links.new(comb.outputs[0], mp.inputs['Vector'])
img = nt.nodes.new('ShaderNodeTexImage')
img.image = bpy.data.images.load(TEX); img.extension = 'EXTEND'
nt.links.new(mp.outputs[0], img.inputs[0])
front = nt.nodes.new('ShaderNodeMath'); front.operation = 'LESS_THAN'
front.inputs[1].default_value = 0.0
nt.links.new(sep.outputs['Y'], front.inputs[0])
mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
mix.inputs[6].default_value = rgb(238, 236, 233)
nt.links.new(front.outputs[0], mix.inputs[0])
nt.links.new(img.outputs['Color'], mix.inputs[7])
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
nt.links.new(mix.outputs[2], b.inputs['Base Color'])
b.inputs['Roughness'].default_value = 0.35
b.inputs['Subsurface Weight'].default_value = 0.0
b.inputs['Subsurface Radius'].default_value = (0.05, 0.03, 0.03)
b.inputs['Coat Weight'].default_value = 1.0
b.inputs['Specular IOR Level'].default_value = 0.0
b.inputs['Coat Roughness'].default_value = 0.02
b.inputs['Coat IOR'].default_value = 1.45
nt.links.new(b.outputs[0], out.inputs[0])

m_bg, nt, out = mat_nodes('backdrop')        # light grey-cream seamless
b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.name = 'bg_bsdf'
b.inputs['Base Color'].default_value = rgb(196, 190, 180)
b.inputs['Roughness'].default_value = 0.85
nt.links.new(b.outputs[0], out.inputs[0])
btc = nt.nodes.new('ShaderNodeTexCoord'); bsep = nt.nodes.new('ShaderNodeSeparateXYZ')
nt.links.new(btc.outputs['Object'], bsep.inputs[0])
bmr = nt.nodes.new('ShaderNodeMapRange')
bmr.inputs['From Min'].default_value = -4.0; bmr.inputs['From Max'].default_value = 2.5
bmr.inputs['To Min'].default_value = 0.38; bmr.inputs['To Max'].default_value = 1.0
nt.links.new(bsep.outputs['Y'], bmr.inputs['Value'])
bmul = nt.nodes.new('ShaderNodeMix'); bmul.data_type = 'RGBA'; bmul.blend_type = 'MULTIPLY'
bmul.inputs[0].default_value = 1.0
bmul.inputs[6].default_value = rgb(178, 172, 162)
nt.links.new(bmr.outputs[0], bmul.inputs[7])
nt.links.new(bmul.outputs[2], b.inputs['Base Color'])

# ---------------------------------------------------------------- rig empties
def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None); scn.collection.objects.link(e)
    e.location = loc
    if parent: e.parent = parent
    return e

hop = empty('hop')
squash = empty('squash', (0, 0, FLOOR), hop)   # pivot at the floor contact point
spin = empty('spin', (0, 0, 0), squash)
def under_spin(ob):
    ob.parent = spin
    ob.matrix_parent_inverse = Matrix.Translation((0, 0, -FLOOR))

# ---------------------------------------------------------------- body + fur
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=160, v_segments=80, radius=R)
body_me = bpy.data.meshes.new('body'); bm.to_mesh(body_me); bm.free()
for p in body_me.polygons: p.use_smooth = True
body = bpy.data.objects.new('body', body_me); scn.collection.objects.link(body)
body.scale = (1.0, 1.0, 1.02)
body.data.materials.append(m_skin)
under_spin(body)

import numpy as np
rng = np.random.default_rng(20261205)                    # fixed seed: identical every frame

def fib_sphere(n, rng):
    u = rng.random(n); v = rng.random(n)
    z = 1 - 2 * u; t = 2 * np.pi * v; s = np.sqrt(1 - z * z)
    return np.stack([s * np.cos(t), s * np.sin(t), z], 1)

def ang_to(dirs, d):
    d = np.asarray(d, float); d = d / np.linalg.norm(d)
    return np.degrees(np.arccos(np.clip(dirs @ d, -1, 1)))

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def make_fur(name, n_guides, kids, L, dens_fn, len_fn, droop, bend, clump=(0.45, 0.9),
             spread=0.075, frizz=0.010, stray=0.10, up_bias=0.0, npts=8, cand_mult=4, dir_noise=0.10):
    # guide roots by rejection sampling on the skin sphere
    cand = fib_sphere(n_guides * cand_mult, rng)
    keep = rng.random(len(cand)) < dens_fn(cand)
    g = cand[keep][:n_guides]; G = len(g)
    gl = L * len_fn(g) * rng.uniform(0.85, 1.1, G)
    Z = np.array([0, 0, 1.0])
    dz = (1 + g[:, 2:3]) / 2                     # droop fades to 0 at the bottom: round, no skirt
    gd = g + droop * dz * (-Z) + up_bias * Z + rng.normal(0, dir_noise, (G, 3))
    gd /= np.linalg.norm(gd, axis=1, keepdims=True)
    t = np.linspace(0, 1, npts)
    # guide paths (G, npts, 3): straight out + gravity bend toward -Z
    gp = (g[:, None, :] * np.array([1, 1, 1.02]) + gl[:, None, None] * (
          t[None, :, None] * gd[:, None, :] + bend * dz[:, None, :] * (t ** 2)[None, :, None] * (-Z)))
    # children: roots scattered in the tangent disk around each guide root
    N = G * kids
    gi = np.repeat(np.arange(G), kids)
    off = rng.normal(0, spread, (N, 3))
    nrm = g[gi]
    off -= (off * nrm).sum(1, keepdims=True) * nrm
    cr = nrm + off; cr /= np.linalg.norm(cr, axis=1, keepdims=True)
    keep = rng.random(N) < dens_fn(cr)                    # no hair inside the eye socket
    gi, cr, off = gi[keep], cr[keep], off[keep]; N = len(gi)
    cl = rng.uniform(*clump, N)
    lf = rng.uniform(0.72, 1.06, N) * len_fn(cr) / np.maximum(len_fn(g[gi]), 1e-3)
    w = cl[:, None] * (t ** 1.4)[None, :]                    # clump toward the guide tip
    base = gp[gi] + ((cr * np.array([1, 1, 1.02]))[:, None, :] - gp[gi][:, :1, :])
    cp = base * (1 - w[..., None]) + gp[gi] * w[..., None]
    # scale child length about its root
    root = cp[:, :1, :]
    cp = root + (cp - root) * np.clip(lf, 0.2, 1.3)[:, None, None]
    # frizz: smooth random walk growing toward the tip; some strays frizz more
    amp = frizz * np.where(rng.random(N) < stray, 3.5, 1.0)
    walk = np.cumsum(rng.normal(0, 1, (N, npts, 3)), axis=1) / np.sqrt(npts)
    cp += walk * (amp[:, None] * (t ** 1.5)[None, :])[..., None]
    cp[..., 2] = np.maximum(cp[..., 2], FLOOR + 0.035)       # fur rests on the floor
    cv = bpy.data.hair_curves.new(name)
    cv.add_curves([npts] * N)
    cv.position_data.foreach_set('vector', cp.reshape(-1).astype(np.float32))
    rad = cv.attributes.new('radius', 'FLOAT', 'POINT')
    rr = P['fur_radius'] * (1 - 0.88 * t ** 1.2)
    rad.data.foreach_set('value', np.tile(rr, N).astype(np.float32))
    cv.materials.append(m_fur)
    ob = bpy.data.objects.new(name, cv); scn.collection.objects.link(ob)
    under_spin(ob)
    print(name, 'strands', N)
    return ob

eye_ang = math.degrees(math.atan2(EYE_R, EYE_DIST))
ED = np.array(EYE_DIR)
dens_main = lambda d: sstep(eye_ang + 1.0, eye_ang + 4.0, ang_to(d, ED))
len_main = lambda d: 0.30 + 0.70 * sstep(eye_ang + 1.0, eye_ang + 26.0, ang_to(d, ED))
make_fur('fur', P['fur_count'], P['fur_children'], P['fur_len'], dens_main, len_main,
         droop=0.14, bend=0.16, frizz=0.008, stray=0.10, dir_noise=0.17)
TD = np.array([0.0, 0.08, 1.0])
dens_tuft = lambda d: 1 - sstep(4.0, 10.0, ang_to(d, TD))
make_fur('tuft', P['tuft_count'], P['tuft_children'], P['tuft_len'], dens_tuft,
         lambda d: np.ones(len(d)), droop=-0.15, bend=0.06, clump=(0.85, 1.0),
         spread=0.035, frizz=0.02, stray=0.2, npts=10, cand_mult=4000, dir_noise=0.22)

# ---------------------------------------------------------------- eye + rim
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=EYE_R)
eye = bpy.context.active_object; eye.name = 'eye'
bpy.ops.object.shade_smooth()
eye.data.materials.append(m_eye)
eye.location = EYE_C
eye.rotation_euler = (-(EYE_ELEV + GAZE_PITCH), 0, GAZE_YAW)   # look up a touch, to the right
under_spin(eye)

bpy.ops.mesh.primitive_torus_add(major_radius=EYE_R + 0.012, minor_radius=0.026,
                                 major_segments=128, minor_segments=24)
rim = bpy.context.active_object; rim.name = 'socket_rim'
bpy.ops.object.shade_smooth()
rim.data.materials.append(m_rim)
rim.location = EYE_C + EYE_DIR * 0.02
rim.rotation_euler = (math.pi / 2 - EYE_ELEV, 0, 0)
under_spin(rim)

# ---------------------------------------------------------------- backdrop (seamless sweep)
bm = bmesh.new()
prof = [(-14 + i * 2.25, FLOOR) for i in range(9)]
RB = 5.0
for i in range(1, 17):
    a = (i / 16) * math.pi / 2
    prof.append((4.0 + RB * math.sin(a), FLOOR + RB * (1 - math.cos(a))))
prof.append((4.0 + RB, FLOOR + 20))
rows = [[bm.verts.new((x, y, z)) for (y, z) in prof] for x in (-20, 20)]
for i in range(len(prof) - 1):
    bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
bd_me = bpy.data.meshes.new('backdrop'); bm.to_mesh(bd_me); bm.free()
for p in bd_me.polygons: p.use_smooth = True
bd = bpy.data.objects.new('backdrop', bd_me); scn.collection.objects.link(bd)
bd.data.materials.append(m_bg)

# ---------------------------------------------------------------- lights + world
def area(name, loc, energy, size, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.size = size
    ld.color = color; ld.shape = 'DISK'
    ob = bpy.data.objects.new(name, ld); scn.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob

area('key', (-2.6, -6.6, 5.4), 1900, 4.0, (1.0, 0.97, 0.93))
fill = area('fill', (5.0, -4.5, 1.2), 520, 5.0, (0.95, 0.97, 1.0))
fill.visible_glossy = False          # its big disc reflection greyed the pupil
area('top', (0.5, 1.5, 6.0), 650, 3.0)
area('rim_back', (-2.5, 4.0, 2.5), 420, 3.0)
wall = area('wall', (0.0, 2.0, 4.0), 900, 6.0)    # lifts the backdrop wall only
wall.rotation_euler = (math.radians(50), 0, 0)
wall_only = bpy.data.collections.new('wall_only'); wall_only.objects.link(bd)
wall.light_linking.receiver_collection = wall_only
# eye glint: small hot disc linked to the eye only, placed so its reflection lands
# upper-right of the pupil like the render's highlight
# (light-linked glint lights did not show in this build) -> a small emitter seen only by
# glossy rays, mirror-solved so it lands upper-right of the pupil like the render
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.6,   # sized for a
                                     location=(3.7, -2.4, 3.1))                # 0.14R spot
gl = bpy.context.active_object; gl.name = 'eye_glint'
gm, gnt, gout = mat_nodes('glint')
em = gnt.nodes.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 150.0
gnt.links.new(em.outputs[0], gout.inputs[0])
gl.data.materials.append(gm)
gl.visible_camera = False; gl.visible_diffuse = False; gl.visible_shadow = False
gl.visible_transmission = False; gl.visible_volume_scatter = False
world = bpy.data.worlds.new('world'); scn.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = rgb(200, 196, 188)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.18

# ---------------------------------------------------------------- camera
cd = bpy.data.cameras.new('cam'); cd.lens = 66; cd.sensor_width = 36
cam = bpy.data.objects.new('cam', cd); scn.collection.objects.link(cam)
cam.location = (0, -6.9, 0.25)
tgt = empty('cam_target', (0, 0, 0.02))
c = cam.constraints.new('TRACK_TO'); c.target = tgt
c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
scn.camera = cam

# ---------------------------------------------------------------- render settings
r = scn.render
r.resolution_x = r.resolution_y = 1024; r.resolution_percentage = 100
r.fps = 24
scn.frame_start, scn.frame_end = 1, 108
cy = scn.cycles
cy.samples = 64; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03
cy.use_denoising = False      # Debian arm64 build has no OIDN; samples + light post instead
cy.max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 3
cy.transmission_bounces = 4; cy.transparent_max_bounces = 4
cy.caustics_reflective = False; cy.caustics_refractive = False
cy.sample_clamp_indirect = 8.0
cy.seed = 0; cy.use_animated_seed = False
scn.cycles_curves.shape = 'THICK'; scn.cycles_curves.subdivisions = 2
scn.view_settings.view_transform = 'Standard'
scn.view_settings.look = 'None'
scn.view_settings.exposure = -0.75
r.image_settings.file_format = 'PNG'
r.use_persistent_data = False

# ---------------------------------------------------------------- animation
def key(ob, path, frame, value):
    setattr(ob, path, value); ob.keyframe_insert(path, frame=frame)
def hop_key(f, z): key(hop, 'location', f, (0, 0, z))
def sq_key(f, s): key(squash, 'scale', f, (1 / math.sqrt(s), 1 / math.sqrt(s), s))
def spin_key(f, deg): key(spin, 'rotation_euler', f, (0, 0, math.radians(deg)))

# hop 1 (f1-45): anticipation, launch stretch, apex, land squash, recover
for f, z in ((1, 0), (9, 0), (14, 0.02), (24, 0.38), (34, 0.02), (36, 0)):
    hop_key(f, z)
for f, s in ((1, 1.0), (9, 0.86), (13, 1.12), (20, 1.03), (24, 1.0), (32, 1.06), (36, 0.84),
             (41, 1.04), (45, 0.99)):
    sq_key(f, s)
# 360 turn while doing two small hops (f44-100), eased; settle to frame-1 pose by 109
for f, z in ((48, 0), (52, 0.01), (60, 0.24), (68, 0.01), (70, 0), (74, 0.01), (82, 0.24),
             (90, 0.01), (92, 0), (109, 0)):
    hop_key(f, z)
for f, s in ((48, 0.93), (52, 1.06), (60, 1.0), (68, 1.03), (70, 0.92), (74, 1.06), (82, 1.0),
             (90, 1.03), (92, 0.9), (97, 1.03), (102, 0.995), (109, 1.0)):
    sq_key(f, s)
spin_key(1, 0); spin_key(44, 0); spin_key(100, 360); spin_key(109, 360)

for ob in (hop, squash, spin):
    for fc in ob.animation_data.action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
for fc in hop.animation_data.action.fcurves:   # sharper takeoff/landing
    for kp in fc.keyframe_points:
        if kp.co[1] < 0.03:
            kp.handle_left_type = kp.handle_right_type = 'VECTOR'

out = os.path.join(HERE, 'monster.blend')
bpy.ops.wm.save_as_mainfile(filepath=out, relative_remap=True)
print('SAVED', out)
