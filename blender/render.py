"""
Cycles stills of the wheel: hero poster, social image and service pictures.

  blender -b <wheel.blend> -P blender/render.py -- <outdir> <shot,shot|all> [samples] [scale%]
"""
import bpy, sys, math, os
from mathutils import Vector, Matrix, Euler

A = sys.argv[sys.argv.index("--") + 1:]
OUT, SHOTS = A[0], A[1].split(",")
SAMPLES = int(A[2]) if len(A) > 2 else 64
PCT = int(A[3]) if len(A) > 3 else 100
sc = bpy.context.scene
PITCHES = 68

# ---------------------------------------------------------------- device
sc.render.engine = "CYCLES"
pr = bpy.context.preferences.addons["cycles"].preferences
for t in ("HIP", "NONE"):
    try:
        pr.compute_device_type = t
        pr.get_devices()
        if t != "NONE" and any(d.type == t for d in pr.devices):
            for d in pr.devices:
                d.use = d.type == t and "Graphics" not in d.name.replace("Radeon(TM) Graphics", "Graphics") or d.type == t and "RX" in d.name
            sc.cycles.device = "GPU"
            break
    except Exception as e:
        print("device", t, e)
print("DEVICE", sc.cycles.device, pr.compute_device_type, [(d.name, d.use) for d in pr.devices])
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True
sc.cycles.denoiser = "OPENIMAGEDENOISE"
sc.cycles.max_bounces = 8
sc.render.film_transparent = True
sc.render.resolution_percentage = PCT
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - High Contrast"

# ---------------------------------------------------------------- assembly
root = bpy.data.objects.new("root", None); sc.collection.objects.link(root)
spin = bpy.data.objects.new("spin", None); sc.collection.objects.link(spin); spin.parent = root
fixed = bpy.data.objects.new("fixed", None); sc.collection.objects.link(fixed); fixed.parent = root
tireg = bpy.data.objects.new("tireg", None); sc.collection.objects.link(tireg); tireg.parent = spin
wedge = bpy.data.objects["tire_wedge"]
for o in list(sc.objects):
    if o.type != "MESH" or o is wedge:
        continue
    o.parent = fixed if o.name in ("caliper",) else tireg if o.name == "lettering" else spin
wedge.parent = tireg
for i in range(1, PITCHES):
    c = bpy.data.objects.new("w%d" % i, wedge.data)
    c.rotation_euler = (0, -math.tau * i / PITCHES, 0)
    c.parent = tireg
    sc.collection.objects.link(c)

# ---------------------------------------------------------------- shader detail
def nodes(m):
    nt = bpy.data.materials[m].node_tree
    return nt, nt.nodes["Principled BSDF"]


def add_noise_bump(m, scale, strength, dist=.002):
    nt, b = nodes(m)
    tc = nt.nodes.new("ShaderNodeTexCoord"); n = nt.nodes.new("ShaderNodeTexNoise"); bp = nt.nodes.new("ShaderNodeBump")
    n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = 6
    bp.inputs["Strength"].default_value = strength; bp.inputs["Distance"].default_value = dist
    nt.links.new(tc.outputs["Object"], n.inputs["Vector"]); nt.links.new(n.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    rr = nt.nodes.new("ShaderNodeMapRange")
    base = b.inputs["Roughness"].default_value
    rr.inputs["To Min"].default_value = base - .07; rr.inputs["To Max"].default_value = base + .09
    nt.links.new(n.outputs["Fac"], rr.inputs["Value"]); nt.links.new(rr.outputs["Result"], b.inputs["Roughness"])


add_noise_bump("rubber", 34, .25)
add_noise_bump("sidewall", 26, .12)
add_noise_bump("caliper", 60, .05)

# moulded lettering from the shared artwork
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), "lettering.png")
if os.path.exists(art):
    m = bpy.data.materials.new("lettering"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    im = nt.nodes.new("ShaderNodeTexImage"); im.image = bpy.data.images.load(art); im.image.colorspace_settings.name = "Non-Color"
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 1; bp.inputs["Distance"].default_value = .012
    nt.links.new(im.outputs["Color"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"
    mx.inputs[6].default_value = (.016, .016, .017, 1); mx.inputs[7].default_value = (.15, .15, .152, 1)
    nt.links.new(im.outputs["Color"], mx.inputs[0]); nt.links.new(mx.outputs[2], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .5
    bpy.data.objects["lettering"].data.materials.clear(); bpy.data.objects["lettering"].data.materials.append(m)

# ---------------------------------------------------------------- light rig
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.004, .0042, .005, 1)
lights = []


def area(loc, size, power, target=(0, 0, 0), color=(1, 1, 1)):
    l = bpy.data.lights.new("a", "AREA"); l.shape = "RECTANGLE"; l.size, l.size_y = size; l.energy = power; l.color = color
    o = bpy.data.objects.new("a", l); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    lights.append(o); return o


def rig():
    area((-4, -9, 9), (12, 3.2), 1500)           # long overhead softbox, the main shape light
    area((9, -2, 4), (1.4, 9), 900)              # right vertical strip rakes the tread
    area((-13, -8, 1), (3.2, 10), 900)           # big left card fills the machined face
    area((-2, -14, -8), (10, 3), 160)            # low front fill
    area((5, 8, 6), (8, 3), 1100)                # back rim light
    area((8, 1, -6), (1.0, 4), 34, color=(1, .08, .08))  # red kicker, low right edge only


def shadow_floor(z, alpha=True):
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, z))
    f = bpy.context.object; f.is_shadow_catcher = alpha
    return f


def cam(loc, target, lens, shift=(0, 0)):
    c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); sc.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    c.lens = lens; c.shift_x, c.shift_y = shift; sc.camera = o
    return o


def go(name, w_, h_):
    sc.render.resolution_x, sc.render.resolution_y = w_, h_
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("DONE", name)


def pose(yaw, pitch=0, roll=0):
    root.rotation_euler = Euler((math.radians(pitch), 0, math.radians(yaw)), "XYZ")
    spin.rotation_euler = (0, math.radians(roll), 0)


def spread(tire=0, rim=0, brake=0):
    """pull the assembly apart along the axle, in scene units towards the viewer"""
    tireg.location = (0, -tire, 0)
    for o in sc.objects:
        if o.type != "MESH" or o.parent not in (spin, fixed):
            continue
        o.location = (0, -(brake if o.name in ("disc", "hat", "caliper") else rim), 0)


rig()
for shot in SHOTS:
    spread()
    if shot in ("hero", "all"):
        pose(36, 0, 8); cam((0, -17, 1.1), (0, 0, 0), 72); go("hero", 1600, 1600)
    if shot in ("heroL", "all"):
        pose(-36, 0, 8); cam((0, -17, 1.1), (0, 0, 0), 72); go("heroL", 1600, 1600)
    if shot in ("face", "all"):
        pose(0, 0, 8); cam((0, -17, 0), (0, 0, 0), 76); go("face", 1400, 1400)
    if shot in ("tread", "all"):
        pose(74, 0, 4); cam((1.2, -8.2, 2.6), (.5, -1.6, 1.15), 78); go("tread", 1800, 1350)
    if shot in ("exploded", "all"):
        spread(tire=6.4, rim=.7, brake=-4.2)
        pose(60, 0, 8); cam((0, -27, 3.8), (1.0, 0, -.1), 60); go("exploded", 2000, 1250)
    if shot in ("sidewall", "all"):
        pose(-24, 0, 96); cam((-1.2, -8.4, 2.4), (-1.3, -1, 2.1), 80); go("sidewall", 1800, 1200)
