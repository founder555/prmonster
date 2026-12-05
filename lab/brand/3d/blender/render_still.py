"""blender -b monster.blend -P render_still.py -- OUT.png [spin_deg] [res] [samples] [children_pct]
Rest pose (frame 1) with the spin overridden; used for the stills and test passes."""
import bpy, sys, math
a = sys.argv[sys.argv.index('--') + 1:]
out = a[0]; deg = float(a[1]) if len(a) > 1 else 0.0
res = int(a[2]) if len(a) > 2 else 1024; spp = int(a[3]) if len(a) > 3 else 64
kids = float(a[4]) if len(a) > 4 else 100.0
shape = a[5] if len(a) > 5 else None
scn = bpy.context.scene
scn.frame_set(1)
sp = bpy.data.objects['spin']
if sp.animation_data: sp.animation_data_clear()
sp.rotation_euler[2] = math.radians(deg)
for ps in []:  # (fur is curves now; children fixed at build)
    ps.rendered_child_count = max(1, int(ps.rendered_child_count * kids / 100))
scn.render.resolution_x = scn.render.resolution_y = res
scn.cycles.samples = spp
if shape: scn.cycles_curves.shape = shape
scn.render.filepath = out
bpy.ops.render.render(write_still=True)
print('WROTE', out)
