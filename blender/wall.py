"""
Graphite painted brick, a stack of tires and one leaning wheel.
An original studio illustration. It is not a photo of the shop.

  blender -b <wheel.blend> -P blender/wall.py -- <outdir> [samples] [scale%] [wide,tall]
"""
import bpy, sys, math, os, random
from mathutils import Vector, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
A = sys.argv[sys.argv.index("--") + 1:]
SAM = A[1] if len(A) > 1 else "64"
PCT = A[2] if len(A) > 2 else "100"
WHICH = (A[3] if len(A) > 3 else "wide,tall").split(",")
# reuse the device, shader and lettering set-up
src = open(os.path.join(HERE, "render.py"), encoding="utf8").read().split("rig()\nfor shot")[0]
sys.argv = ["x", "--", A[0], "none", SAM, PCT]
exec(compile(src.replace("os.path.abspath(__file__)", repr(os.path.join(HERE, "render.py"))), "render.py", "exec"))
sc.render.film_transparent = False
sc.view_settings.view_transform = "Standard"; sc.view_settings.look = "None"; sc.view_settings.exposure = .25
random.seed(4)

full = bpy.data.collections.new("full"); rubber = bpy.data.collections.new("rubber_only")
for o in list(sc.objects):
    full.objects.link(o)
    if o is tireg or o.parent is tireg:
        rubber.objects.link(o)
    sc.collection.objects.unlink(o)
for o in (bpy.data.objects["caliper"], bpy.data.objects["disc"], bpy.data.objects["hat"]):
    full.objects.unlink(o)


def put(col, loc, rot):
    e = bpy.data.objects.new("i", None); e.instance_type = "COLLECTION"; e.instance_collection = col
    e.location = loc; e.rotation_mode = "YXZ"; e.rotation_euler = Euler(rot, "YXZ"); sc.collection.objects.link(e)


# ---- wall
def node_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


m, nt, b = node_mat("wall")
tc = nt.nodes.new("ShaderNodeTexCoord")
mp = nt.nodes.new("ShaderNodeMapping"); nt.links.new(tc.outputs["Object"], mp.inputs[0])
br = nt.nodes.new("ShaderNodeTexBrick")
br.inputs["Scale"].default_value = 1; br.inputs["Brick Width"].default_value = 2.1; br.inputs["Row Height"].default_value = .72
br.inputs["Mortar Size"].default_value = .055; br.inputs["Mortar Smooth"].default_value = .55
br.inputs["Color1"].default_value = (1, 1, 1, 1); br.inputs["Color2"].default_value = (.82, .82, .82, 1); br.inputs["Mortar"].default_value = (0, 0, 0, 1)
warp = nt.nodes.new("ShaderNodeTexNoise"); warp.inputs["Scale"].default_value = 1.6; warp.inputs["Detail"].default_value = 3
add = nt.nodes.new("ShaderNodeMixRGB"); add.blend_type = "ADD"; add.inputs[0].default_value = .05
nt.links.new(mp.outputs[0], warp.inputs["Vector"]); nt.links.new(mp.outputs[0], add.inputs[1]); nt.links.new(warp.outputs["Color"], add.inputs[2])
nt.links.new(add.outputs[0], br.inputs["Vector"])
fine = nt.nodes.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 7; fine.inputs["Detail"].default_value = 9; fine.inputs["Roughness"].default_value = .62
nt.links.new(mp.outputs[0], fine.inputs["Vector"])
h = nt.nodes.new("ShaderNodeMixRGB"); h.blend_type = "ADD"; h.inputs[0].default_value = .34
nt.links.new(br.outputs["Color"], h.inputs[1]); nt.links.new(fine.outputs["Fac"], h.inputs[2])
bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 1; bp.inputs["Distance"].default_value = .09
nt.links.new(h.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
big = nt.nodes.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = .22; big.inputs["Detail"].default_value = 7
nt.links.new(mp.outputs[0], big.inputs["Vector"])
cr = nt.nodes.new("ShaderNodeValToRGB")
cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[0].color = (.030, .030, .032, 1)
cr.color_ramp.elements[1].position = .68; cr.color_ramp.elements[1].color = (.052, .052, .056, 1)
nt.links.new(big.outputs["Fac"], cr.inputs[0])
mo = nt.nodes.new("ShaderNodeMixRGB"); mo.blend_type = "MULTIPLY"; mo.inputs[0].default_value = .3
nt.links.new(cr.outputs[0], mo.inputs[1]); nt.links.new(br.outputs["Color"], mo.inputs[2])
# street dirt rising from the pavement
sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
mr = nt.nodes.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -20; mr.inputs["From Max"].default_value = -16.5
mr.inputs["To Min"].default_value = .42; mr.inputs["To Max"].default_value = 0
nt.links.new(sep.outputs["Y"], mr.inputs["Value"])
dm = nt.nodes.new("ShaderNodeMath"); dm.operation = "MULTIPLY"; nt.links.new(mr.outputs[0], dm.inputs[0]); nt.links.new(fine.outputs["Fac"], dm.inputs[1])
dirt = nt.nodes.new("ShaderNodeMixRGB"); dirt.inputs[2].default_value = (.012, .012, .012, 1)
nt.links.new(dm.outputs[0], dirt.inputs[0]); nt.links.new(mo.outputs[0], dirt.inputs[1]); nt.links.new(dirt.outputs[0], b.inputs["Base Color"])
b.inputs["Roughness"].default_value = .4
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 20), rotation=(math.pi / 2, 0, 0))
w_ = bpy.context.object; w_.scale = (1, 1, 1); w_.data.materials.append(m)
for v in w_.data.vertices:
    v.co = Vector((v.co.x * 120, v.co.y * 40, 0))

# ---- pavement
m, nt, b = node_mat("pave")
tc = nt.nodes.new("ShaderNodeTexCoord"); n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 1.3; n.inputs["Detail"].default_value = 12; n.inputs["Roughness"].default_value = .7
nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
cr = nt.nodes.new("ShaderNodeValToRGB"); cr.color_ramp.elements[0].color = (.018, .018, .019, 1); cr.color_ramp.elements[1].color = (.06, .06, .063, 1)
nt.links.new(n.outputs["Fac"], cr.inputs[0]); nt.links.new(cr.outputs[0], b.inputs["Base Color"])
bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Distance"].default_value = .05; bp.inputs["Strength"].default_value = .7
nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"]); b.inputs["Roughness"].default_value = .42
bpy.ops.mesh.primitive_plane_add(size=160, location=(0, -80, 0)); bpy.context.object.data.materials.append(m)

# ---- light: one large softbox high on the left, a strip on the right, darkness elsewhere
w.node_tree.nodes["Background"].inputs[0].default_value = (.010, .0102, .011, 1)


def studio(cx):
    area((cx - 13, -16, 25), (9, 5), 9500, target=(cx - 1, -1, 5))
    area((cx + 11, -9, 12), (1.6, 12), 2600, target=(cx - 1, -3, 5))
    area((cx - 4, -26, 3), (12, 2), 900, target=(cx - 3, -3, 4))

def props(cx):
    # stack of five
    for i in range(5):
        put(rubber, (cx + random.uniform(-.12, .12), -3.9 + random.uniform(-.1, .1), 1.14 + i * 2.27), (math.pi / 2, random.uniform(0, 6.28), 0))
    # wheel leaning on the wall
    lean = math.radians(17)
    put(full, (cx - 7.4, -2.2, 3.17 * math.cos(lean) + .3), (-lean, 0, math.radians(0)))
    # one loose tire in front
    put(rubber, (cx - 4.9, -8.2, 1.14), (math.pi / 2, 2.2, 0))


if "wide" in WHICH:
    props(13.2); studio(13.2)
    cam((0, -62, 8), (0, 0, 6.6), 62); go("wall-wide", 2400, 1200)
if "tall" in WHICH:
    for o in [o for o in sc.objects if o.instance_type == "COLLECTION"]:
        bpy.data.objects.remove(o)
    random.seed(4)
    props(4.6)
    for l in lights: l.location.x -= 8.6
    cam((0, -62, 9), (0, 0, 11.6), 70); go("wall-tall", 1200, 1500)
