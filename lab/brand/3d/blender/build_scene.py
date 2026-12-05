"""PRmonster 3D (Blender/Cycles) - builds monster.blend from scratch.

  blender -b -P build_scene.py            -> writes monster.blend next to this file

Everything is procedural except tex/iris.png (made by make_iris.py from the approved
render's own iris). Matching target: ../renders/prmonster-3d-front-2048.png.
Rig: hop (z) > squash (scale at floor contact) > spin (z rot) > body/eye/rim.
Animation (24 fps, 108 frames = 4.5 s loop): a squash-and-stretch hop, then a smooth
360 turn while doing two small hops, then settle back to frame 1's pose.
Hair is particle hair with interpolated children, fixed seeds, no dynamics: no jitter.
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'tex', 'iris.png')
P = dict(                                  # knobs tuned against the render
    fur_count=6000, fur_children=30, fur_len=0.34, fur_radius=0.0045,
    tuft_count=220, tuft_children=24, tuft_len=0.62,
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
GAZE_YAW = math.radians(21)                  # iris offset right (render: 0.37 R)
GAZE_PITCH = math.radians(2)

# ---------------------------------------------------------------- materials
def mat_nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    return m, nt, out

m_skin, nt, out = mat_nodes('skin')          # deep red under the fur
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
b.inputs['Base Color'].default_value = rgb(110, 16, 10)
b.inputs['Roughness'].default_value = 0.9
nt.links.new(b.outputs[0], out.inputs[0])

m_fur, nt, out = mat_nodes('fur')            # Principled Hair, direct colouring
hb = nt.nodes.new('ShaderNodeBsdfHairPrincipled')
hb.parametrization = 'COLOR'
info = nt.nodes.new('ShaderNodeHairInfo')
ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.name = 'fur_ramp'
ramp.color_ramp.elements[0].color = rgb(200, 30, 20)
ramp.color_ramp.elements[1].color = rgb(236, 62, 44)
nt.links.new(info.outputs['Random'], ramp.inputs[0])
nt.links.new(ramp.outputs[0], hb.inputs['Color'])
hb.inputs['Roughness'].default_value = 0.42
hb.inputs['Radial Roughness'].default_value = 0.55
hb.inputs['Coat'].default_value = 0.25
hb.inputs['IOR'].default_value = 1.55
hb.inputs['Random Roughness'].default_value = 0.25
nt.links.new(hb.outputs[0], out.inputs[0])

m_rim, nt, out = mat_nodes('rim')            # velvety lip of the socket
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
b.inputs['Base Color'].default_value = rgb(150, 26, 18)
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
mix.inputs['A'].default_value = rgb(238, 236, 233)
nt.links.new(front.outputs[0], mix.inputs['Factor'])
nt.links.new(img.outputs['Color'], mix.inputs['B'])
b = nt.nodes.new('ShaderNodeBsdfPrincipled')
nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
b.inputs['Roughness'].default_value = 0.35
b.inputs['Subsurface Weight'].default_value = 0.15
b.inputs['Subsurface Radius'].default_value = (0.05, 0.03, 0.03)
b.inputs['Coat Weight'].default_value = 1.0
b.inputs['Coat Roughness'].default_value = 0.02
b.inputs['Coat IOR'].default_value = 1.45
nt.links.new(b.outputs[0], out.inputs[0])

m_bg, nt, out = mat_nodes('backdrop')        # light grey-cream seamless
b = nt.nodes.new('ShaderNodeBsdfPrincipled'); b.name = 'bg_bsdf'
b.inputs['Base Color'].default_value = rgb(205, 200, 190)
b.inputs['Roughness'].default_value = 0.85
nt.links.new(b.outputs[0], out.inputs[0])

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
body.data.materials.append(m_skin); body.data.materials.append(m_fur)
under_spin(body)

def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

vg_dens = body.vertex_groups.new(name='fur_density')
vg_len = body.vertex_groups.new(name='fur_length')
vg_tuft = body.vertex_groups.new(name='tuft')
eye_ang = math.degrees(math.atan2(EYE_R, EYE_DIST))      # ~29 deg
TUFT_DIR = Vector((0.0, 0.08, 1.0)).normalized()
for v in body_me.vertices:
    n = v.co.normalized()
    a = math.degrees(n.angle(EYE_DIR))
    vg_dens.add([v.index], smooth(eye_ang + 1.0, eye_ang + 4.0, a), 'REPLACE')
    vg_len.add([v.index], 0.30 + 0.70 * smooth(eye_ang + 1.0, eye_ang + 26.0, a), 'REPLACE')
    w = 1 - smooth(4.0, 11.0, math.degrees(n.angle(TUFT_DIR)))
    if w > 0: vg_tuft.add([v.index], w, 'REPLACE')

def hair_system(name, count, length, children, group_d, group_l=None, seed=7):
    mod = body.modifiers.new(name, 'PARTICLE_SYSTEM')
    ps = mod.particle_system; ps.seed = seed
    st = ps.settings; st.name = name
    st.type = 'HAIR'; st.use_advanced_hair = True
    st.count = count; st.hair_length = length
    st.emit_from = 'FACE'; st.use_emit_random = True; st.use_even_distribution = True
    st.distribution = 'JIT'
    st.hair_step = 5; st.display_step = 2; st.render_step = 3
    st.child_type = 'INTERPOLATED'
    st.child_percent = 3; st.rendered_child_count = children
    st.material_slot = 'fur'
    ps.vertex_group_density = group_d
    if group_l: ps.vertex_group_length = group_l
    return ps, st

ps, st = hair_system('fur', P['fur_count'], P['fur_len'], P['fur_children'],
                     'fur_density', 'fur_length', seed=11)
st.normal_factor = 1.0
st.object_align_factor = (0, 0, -0.22)        # gentle droop like the render
st.factor_random = 0.10
st.child_radius = 0.06; st.child_roundness = 0.2
st.clump_factor = 0.45; st.clump_shape = -0.25
st.child_length = 1.0; st.child_length_threshold = 0.35
st.roughness_1 = 0.012; st.roughness_1_size = 1.0
st.roughness_2 = 0.035; st.roughness_2_size = 1.0; st.roughness_2_threshold = 0.25
st.roughness_endpoint = 0.035; st.roughness_end_shape = 1.2
st.kink = 'WAVE'; st.kink_amplitude = 0.008; st.kink_frequency = 2.0; st.kink_shape = 0.0
st.radius_scale = P['fur_radius']; st.root_radius = 1.0; st.tip_radius = 0.0
st.shape = -0.15; st.use_close_tip = True

ps2, st2 = hair_system('tuft', P['tuft_count'], P['tuft_len'], P['tuft_children'],
                       'tuft', None, seed=3)
st2.normal_factor = 1.0; st2.factor_random = 0.22
st2.object_align_factor = (0, 0, 0.35)
st2.child_radius = 0.05
st2.clump_factor = 0.75; st2.clump_shape = -0.4
st2.child_length = 0.8; st2.child_length_threshold = 0.5
st2.roughness_2 = 0.05; st2.roughness_2_threshold = 0.3
st2.roughness_endpoint = 0.04
st2.kink = 'CURL'; st2.kink_amplitude = 0.03; st2.kink_frequency = 0.8
st2.radius_scale = P['fur_radius']; st2.root_radius = 1.0; st2.tip_radius = 0.0
st2.use_close_tip = True

# ---------------------------------------------------------------- eye + rim
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=EYE_R)
eye = bpy.context.active_object; eye.name = 'eye'
bpy.ops.object.shade_smooth()
eye.data.materials.append(m_eye)
eye.location = EYE_C
eye.rotation_euler = (-(EYE_ELEV + GAZE_PITCH), 0, GAZE_YAW)   # look up a touch, to the right
under_spin(eye)

bpy.ops.mesh.primitive_torus_add(major_radius=EYE_R + 0.012, minor_radius=0.034,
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

area('key', (-3.5, -5.5, 4.5), 1600, 4.0, (1.0, 0.97, 0.93))
area('fill', (5.0, -4.5, 1.2), 520, 5.0, (0.95, 0.97, 1.0))
area('top', (0.5, 1.5, 6.0), 650, 3.0)
area('rim_back', (-2.5, 4.0, 2.5), 420, 3.0)
world = bpy.data.worlds.new('world'); scn.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = rgb(200, 196, 188)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.35

# ---------------------------------------------------------------- camera
cd = bpy.data.cameras.new('cam'); cd.lens = 62; cd.sensor_width = 36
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
scn.view_settings.view_transform = 'AgX'
scn.view_settings.look = 'AgX - Medium High Contrast'
r.image_settings.file_format = 'PNG'
r.use_persistent_data = True

# ---------------------------------------------------------------- animation
def key(ob, path, frame, value):
    setattr(ob, path, value); ob.keyframe_insert(path, frame=frame)
def hop_key(f, z): key(hop, 'location', f, (0, 0, z))
def sq_key(f, s): key(squash, 'scale', f, (1 / math.sqrt(s), 1 / math.sqrt(s), s))
def spin_key(f, deg): key(spin, 'rotation_euler', f, (0, 0, math.radians(deg)))

# hop 1 (f1-45): anticipation, launch stretch, apex, land squash, recover
for f, z in ((1, 0), (9, 0), (14, 0.02), (24, 0.48), (34, 0.02), (36, 0)):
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
