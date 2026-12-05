"""blender -b monster.blend -P render_anim.py -- OUTDIR START END [res] [samples] [step]
Renders frames START..END (every `step`) of the turn loop into OUTDIR/f####.png, skipping
frames that already exist, in one process (persistent data off: it segfaults with curves in this build).
The sandbox resets often, so frames are pushed to a scratch branch as they land (farm.sh)."""
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
outdir, s, e = a[0], int(a[1]), int(a[2])
res = int(a[3]) if len(a) > 3 else 768
spp = int(a[4]) if len(a) > 4 else 32
step = int(a[5]) if len(a) > 5 else 1
scn = bpy.context.scene
scn.render.resolution_x = scn.render.resolution_y = res
scn.cycles.samples = spp
bpy.data.objects['cam'].data.lens = 54          # wider than the stills: room for the hops
scn.render.use_persistent_data = False   # True segfaults on frame 2 with curves (Debian 4.3.2)
os.makedirs(outdir, exist_ok=True)
# interleaved order (every 4th frame, then the 2nds, then the rest): if time runs out, a
# full-length loop at a lower frame rate already exists
frames = list(range(s, e + 1, step))
order = frames[::4] + frames[2::4] + frames[1::2]
for f in order:
    path = os.path.join(outdir, 'f%04d.png' % f)
    if os.path.exists(path) or os.path.exists(path[:-4] + '.jpg'):
        continue
    scn.frame_set(f)
    scn.render.filepath = path + '.tmp.png'
    bpy.ops.render.render(write_still=True)
    os.replace(path + '.tmp.png', path)
    print('FRAME_DONE', f, flush=True)
