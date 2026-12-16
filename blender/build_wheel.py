"""
Original parametric tire and wheel for the Rob's Tires demo.

Every surface is generated here. No third party model, no manufacturer branding.
Cross-section follows a 225/45R17: 225 mm section width, 45 % aspect ratio, 17 in rim.

  blender -b -P blender/build_wheel.py -- <out.glb> <out.blend>

Working units: millimetres in the maths, 1 scene unit = 100 mm on output.
The wheel axis is Blender Y. The outboard face looks towards -Y (glTF +Z).
"""
import bpy, bmesh, sys, math
import numpy as np
from mathutils import Vector

ARGS = sys.argv[sys.argv.index("--") + 1:]
S = 0.01
PITCHES = 68
TAU = math.tau
PA = TAU / PITCHES
R0 = 317.0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def P(a, r, x):
    """angle, radius, axial (outboard positive) -> scene coordinates"""
    return Vector((r * math.cos(a) * S, -x * S, r * math.sin(a) * S))


# ------------------------------------------------------------------ materials
def mat(name, color, metallic, rough, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    for k, v in kw.items():
        b.inputs[k].default_value = v
    return m


M = {
    "rubber": mat("rubber", (0.018, 0.018, 0.019), 0, 0.62),
    "sidewall": mat("sidewall", (0.016, 0.016, 0.017), 0, 0.5),
    "face": mat("face", (0.74, 0.75, 0.77), 1, 0.2),
    "window": mat("window", (0.045, 0.047, 0.052), 0.85, 0.34),
    "barrel": mat("barrel", (0.16, 0.165, 0.175), 1, 0.38),
    "disc": mat("disc", (0.42, 0.42, 0.43), 1, 0.36),
    "hat": mat("hat", (0.05, 0.05, 0.055), 0.7, 0.5),
    "caliper": mat("caliper", (0.56, 0.012, 0.018), 0, 0.28),
    "nut": mat("nut", (0.55, 0.56, 0.58), 1, 0.22),
    "cap": mat("cap", (0.012, 0.012, 0.013), 0, 0.22),
    "mark": mat("mark", (0.56, 0.012, 0.018), 0, 0.35),
}


def finish(name, bm, mats, smooth=40, ao=None):
    """bmesh -> object, smooth by angle, optional vertex occlusion colour"""
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(M[m])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(smooth))
    if ao is not None:
        ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for i, v in enumerate(me.vertices):
            c = ao(v.co)
            ca.data[i].color = (c, c, c, 1)
        me.color_attributes.active_color = ca
    return ob


def smoothstep(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------- profile
KEYS = np.array([
    (0, 317), (22, 316.8), (44, 316.1), (66, 314.6), (82, 312.4), (93, 309), (101, 303.4),
    (106, 296), (109, 287), (111.2, 276), (112.4, 264), (112.6, 254), (112.2, 246.5),
    (113.4, 241.5), (113.2, 237.5), (110, 233.4), (104, 229), (97, 225.5), (90, 224)], float)


def catmull(p, n=24):
    out = []
    q = np.vstack([p[0] * [-1, 1] + [0, 0] if p[0][0] else [-p[1][0], p[1][1]], p, 2 * p[-1] - p[-2]])
    for i in range(1, len(q) - 2):
        p0, p1, p2, p3 = q[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(q[-2])
    return np.array(out)


C = catmull(KEYS)
L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
TAN = np.gradient(C, axis=0)
TAN /= np.linalg.norm(TAN, axis=1)[:, None]
NRM = np.stack([-TAN[:, 1], TAN[:, 0]], 1)  # outward


def prof(s):
    """signed arc length from the crown -> axial, radius, normal(axial, radial)"""
    sg = 1 if s >= 0 else -1
    a = min(abs(s), L[-1])
    x = np.interp(a, L, C[:, 0]); r = np.interp(a, L, C[:, 1])
    nx = np.interp(a, L, NRM[:, 0]); nr = np.interp(a, L, NRM[:, 1])
    k = math.hypot(nx, nr)
    return sg * x, r, sg * nx / k, nr / k


S_SHOULDER = float(L[np.argmin(np.abs(C[:, 1] - 284) + (C[:, 0] < 100) * 999)])
DEPTH = 7.6


def depth(s):
    a = abs(s)
    return DEPTH * (1 - smoothstep(S_SHOULDER - 26, S_SHOULDER, a))


def sweep(s):
    """directional sweep of the lateral grooves, in mm of circumference"""
    a = abs(s) / 100
    return 46 * a ** 1.3 - 9 * a ** 3


PL = PA * R0  # pitch length in mm


def tread_point(s, y, z):
    x, r, nx, nr = prof(s)
    return P((y + sweep(s)) / R0, r + nr * z, x + nx * z)


# --------------------------------------------------------------- tread blocks
def block(bm, poly, bevel=0.9, zbot=-9.5):
    """2D polygon (s, y) -> chamfered block bent onto the profile"""
    b = bmesh.new()
    f = b.faces.new([b.verts.new((s, y, 0)) for s, y in poly])
    b.normal_update()
    if f.normal.z < 0:
        f.normal_flip()
    top = f
    res = bmesh.ops.extrude_face_region(b, geom=[top])
    newv = [g for g in res["geom"] if isinstance(g, bmesh.types.BMVert)]
    # the extruded copy becomes the visible top, the original drops to the base
    for v in b.verts:
        if v not in newv:
            v.co.z = zbot
    tops = [e for e in b.edges if all(v in newv for v in e.verts)]
    verts = [e for e in b.edges if (e.verts[0] in newv) != (e.verts[1] in newv)]
    bmesh.ops.bevel(b, geom=tops, offset=bevel, segments=1, affect="EDGES", profile=0.5)
    # remove the hidden bottom
    for fc in [fc for fc in b.faces if all(abs(v.co.z - zbot) < 1e-4 for v in fc.verts)]:
        b.faces.remove(fc)
    lo = min(v.co.x for v in b.verts); hi = max(v.co.x for v in b.verts)
    n = max(1, int((hi - lo) / (6.5 if max(abs(lo), abs(hi)) < 70 else 4.5)))
    for i in range(1, n):
        bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:],
                               plane_co=(lo + (hi - lo) * i / n, 0, 0), plane_no=(1, 0, 0))
    ao = {}
    for v in b.verts:
        s, y, z = v.co
        v.co = tread_point(s, y, z)
    b.normal_update()
    me = bpy.data.meshes.new("tmp")
    b.to_mesh(me); b.free()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)


def build_tire():
    bm = bmesh.new()
    sipe, lat = 1.0, 4.6
    # centre rib with alternating keyed edge
    block(bm, [(-11, sipe / 2), (11, sipe / 2), (11, PL * .42), (8.4, PL * .5), (8.4, PL * .64), (11, PL * .72),
               (11, PL - sipe / 2), (-11, PL - sipe / 2), (-11, PL * .92), (-8.4, PL * .84), (-8.4, PL * .7), (-11, PL * .62)], .7)
    for sg in (1, -1):
        sh = 0 if sg == 1 else PL * .5   # stagger the two halves
        def q(pts):
            pts = [(sg * a, y + sh) for a, y in pts]
            return pts if sg == 1 else pts[::-1]
        # intermediate block, split by one sipe
        m = PL * .52
        block(bm, q([(19.5, lat / 2 + 1.5), (21.5, lat / 2), (47.5, lat / 2), (47.5, m - .5), (19.5, m - .5)]))
        block(bm, q([(19.5, m + .5), (47.5, m + .5), (47.5, PL - lat / 2 - 3), (44.5, PL - lat / 2), (19.5, PL - lat / 2)]))
        # shoulder block wraps over the edge and fades into the sidewall
        e = S_SHOULDER - 3.5
        block(bm, q([(56, lat / 2 + 2.5), (58.5, lat / 2), (e, lat / 2 + .6), (e, m - .5), (56, m - .5)]), 1.1)
        block(bm, q([(56, m + .5), (e, m + .5), (e, PL - lat / 2 - .6), (56, PL - lat / 2)]), 1.1)
    for f in bm.faces:
        f.material_index = 0

    # carcass: groove floor, shoulders and both sidewalls in one strip
    smax = L[-1]
    ss = list(np.arange(0, 60, 3.9)) + list(np.arange(60, S_SHOULDER + 2, 4.2)) + list(np.linspace(S_SHOULDER + 5, smax, 34))
    ss = [-s for s in ss[:0:-1]] + ss
    seg = 5
    grid = []
    for s in ss:
        x, r, nx, nr = prof(s)
        row = []
        rr = r; extra = 0
        a = abs(s)
        # two fine decorative steps on the sidewall
        if 264 < r < 283: extra = .0
        if abs(r - 285.5) < 1.6 and a > S_SHOULDER - 4: extra = .55
        d = depth(s)
        for j in range(seg + 1):
            ang = PA * j / seg + (sweep(min(a, S_SHOULDER)) / R0) * 0
            row.append(bm.verts.new(P(ang, r - nr * (d - extra), x - nx * (d - extra))))
        grid.append(row)
    for i in range(len(ss) - 1):
        for j in range(seg):
            f = bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
            f.material_index = 1 if abs(ss[i]) > S_SHOULDER - 2 else 0
            c = f.calc_center_median()
            f.normal_update()
            s_mid = (ss[i] + ss[i + 1]) / 2
            x, r, nx, nr = prof(s_mid)
            a = PA * (j + .5) / seg
            want = Vector((nr * math.cos(a), -nx, nr * math.sin(a)))
            if f.normal.dot(want) < 0:
                f.normal_flip()

    def ao(co):
        r = math.hypot(co.x, co.z) / S
        x = -co.y / S
        # distance below the profile at this axial position, crown region only
        if r > 283:
            i = np.argmin((C[:, 0] - abs(x)) ** 2 + (C[:, 1] - r) ** 2)
            d = max(0, float(np.dot(C[i] - [abs(x), r], NRM[i])))
            return max(.05, 1 - .95 * min(1, d / 6.4) ** .8)
        return 1.0
    ob = finish("tire_wedge", bm, ["rubber", "sidewall"], 32, ao)
    return ob


tire = build_tire()


# ------------------------------------------------- lettering bands (UV strips)
def band(name, r0, r1, side, lift):
    """sidewall strip that carries the moulded lettering; u = angle, v = radius"""
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new("UVMap")
    rows = []
    n, seg = 8, 180
    idx = [i for i in range(len(C)) if C[i, 1] < 296 and C[i, 0] > 100]
    rs = C[idx, 1]; xs = C[idx, 0]; o = np.argsort(rs)
    for k in range(n + 1):
        r = r0 + (r1 - r0) * k / n
        x = float(np.interp(r, rs[o], xs[o])) + lift
        rows.append([(bm.verts.new(P(TAU * j / seg, r, side * x)), 1 - j / seg, k / n) for j in range(seg + 1)])
    for k in range(n):
        for j in range(seg):
            q = [rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]]
            f = bm.faces.new([v[0] for v in q])
            for lp, v in zip(f.loops, q):
                lp[uvl].uv = (v[1], v[2])
            f.normal_update()
            if f.normal.y * -side < 0:
                f.normal_flip()
    return finish(name, bm, ["sidewall"], 60)


band("lettering", 246, 282, 1, .35)


# ---------------------------------------------------------------- lathe helper
def lathe(name, pts, material, seg=160, smooth=35, ao=None, closed=False, flip=False):
    bm = bmesh.new()
    rows = [[bm.verts.new(P(TAU * j / seg, r, x)) for j in range(seg)] for x, r in pts]
    nrow = len(rows)
    for i in range(nrow if closed else nrow - 1):
        a, b = rows[i], rows[(i + 1) % nrow]
        for j in range(seg):
            bm.faces.new((a[j], b[j], b[(j + 1) % seg], a[(j + 1) % seg]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if closed:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    else:
        bm.normal_update()
        if flip:
            for f in bm.faces:
                f.normal_flip()
    return finish(name, bm, [material], smooth, ao)


# ----------------------------------------------------------------------- rim
R_LIP = 233.5
# flange and stepped lip, then the barrel running inboard; profile closed so it is a solid
lathe("lip", [(101, 224), (106.5, 228.5), (108.6, 231.6), (108.2, 233.4), (106.6, 233.9), (101, 233), (97, 229), (92, 226),
              (92, 213), (99, 214.5), (100.8, 216), (101.2, 219)][::-1], "face", 220, 28, closed=True)


def ao_barrel(co):
    x = -co.y / S
    return .06 + .5 * smoothstep(-20, 98, x)


lathe("barrel", [(98, 215), (90, 212.5), (70, 208), (40, 203), (0, 200), (-40, 200), (-80, 204), (-104, 212), (-108, 226)],
      "barrel", 120, 30, ao_barrel, flip=False)

# spokes: ten arms in five pairs. Windows are rounded slots; the face is concave.
N = 5
SEC = TAU / N
R_IN, R_OUT = 34.0, 218.0


def slot(r, r0, r1, w0, w1, rnd0, rnd1):
    """half width in mm of a rounded window that opens between r0 and r1"""
    if r <= r0 or r >= r1:
        return 0.0
    w = w0 + (w1 - w0) * (r - r0) / (r1 - r0)
    k = 1.0
    if r < r0 + rnd0:
        k *= (1 - ((r0 + rnd0 - r) / rnd0) ** 2.2) ** .5
    if r > r1 - rnd1:
        k *= (1 - ((r - (r1 - rnd1)) / rnd1) ** 3) ** .5
    return w * k


gapA = lambda r: slot(r, 76, 211, 15, 66, 34, 13)     # between pairs
gapB = lambda r: slot(r, 98, 211, 5, 30, 22, 13)   # inside a pair


def face_x(r):
    """axial height of the machined face: concave from lip to hub"""
    t = (r - 60) / (214 - 60)
    t = max(0, min(1, t))
    return 40 + 53 * (t ** 1.7)


def build_spokes():
    bm = bmesh.new()
    near = lambda a, b, n: list(np.linspace(a, b, n, endpoint=False))
    # sample the rounded window ends by angle, so the corners come out smooth
    open_ = lambda r0, rnd: [r0 + rnd - rnd * math.sin(p) ** (2 / 2.2) for p in np.linspace(math.pi / 2, .12, 9)]
    shut = lambda r1, rnd: [r1 - rnd + rnd * math.sin(p) ** (2 / 3) for p in np.linspace(.1, math.pi / 2, 11)]
    rs = sorted(set(round(v, 4) for v in near(R_IN, 76, 6) + open_(76, 34) + open_(98, 22) + near(120, 198, 13)
                    + shut(211, 13) + [213, R_OUT]))
    rs = [r for i, r in enumerate(rs) if i == 0 or r - rs[i - 1] > .012]
    # across one arm: wall bottom, wall top, chamfer, face points..., mirrored
    nf = 6
    cols_per_arm = 2 + (nf + 1) + 2
    strips = []
    for sec in range(N):
        base = sec * SEC
        # arm 1 spans window A (at base) .. window B (at base + SEC/2); arm 2 the mirror
        for arm in range(2):
            grid = []
            for r in rs:
                ga, gb = gapA(r), gapB(r)
                aA = base + ga / r if arm == 0 else base + SEC - ga / r
                aB = base + SEC / 2 + (-gb / r if arm == 0 else gb / r)
                lo, hi = (aA, aB) if arm == 0 else (aB, aA)
                gl, gh = (ga, gb) if arm == 0 else (gb, ga)
                x = face_x(r)
                T = 30 - 7 * smoothstep(90, 200, r)
                bl = 3.0 * smoothstep(0, 9, gl); bh = 3.0 * smoothstep(0, 9, gh)
                width = (hi - lo) * r
                row = [(lo, x - T), (lo, x - bl * .9)]
                a0, a1 = lo + bl / r, hi - bh / r
                for k in range(nf + 1):
                    u = k / nf
                    crown = 1.1 * (1 - (2 * u - 1) ** 2) * smoothstep(95, 130, r)
                    row.append((a0 + (a1 - a0) * u, x + crown))
                row += [(hi, x - bh * .9), (hi, x - T)]
                grid.append(([bm.verts.new(P(a, r, xx)) for a, xx in row], gl, gh))
            for i in range(len(rs) - 1):
                A, gl0, gh0 = grid[i]; B, gl1, gh1 = grid[i + 1]
                for c in range(len(A) - 1):
                    wall_l = c == 0; wall_h = c == len(A) - 2
                    if wall_l and gl0 == 0 and gl1 == 0: continue
                    if wall_h and gh0 == 0 and gh1 == 0: continue
                    f = bm.faces.new((A[c], B[c], B[c + 1], A[c + 1]))
                    f.material_index = 1 if (wall_l or wall_h) else 0
                f = bm.faces.new((A[0], A[-1], B[-1], B[0]))  # back
                f.material_index = 1
            for g, rev in ((grid[0][0], 0), (grid[-1][0], 1)):  # end caps
                vs = g if rev else g[::-1]
                bm.faces.new(vs).material_index = 1
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    def ao(co):
        r = math.hypot(co.x, co.z) / S
        d = face_x(r) - (-co.y / S)
        return 1 - .8 * smoothstep(1.5, 28, d)
    ob = finish("spokes", bm, ["face", "window"], 24, None)
    # lug pockets and centre bore
    cut = bmesh.new()
    for i in range(N):
        a = SEC * i + SEC / 2
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=40, radius1=12.6 * S, radius2=14 * S, depth=34 * S)
        for v in tmp.verts:
            x, y, z = v.co
            c = P(a, 57, 46)
            v.co = Vector((c.x + x, c.y - z, c.z + y))
        me = bpy.data.meshes.new("t"); tmp.to_mesh(me); tmp.free(); cut.from_mesh(me)
    bmesh.ops.recalc_face_normals(cut, faces=cut.faces)
    cm = bpy.data.meshes.new("cut"); cut.to_mesh(cm); cut.free()
    cm.materials.append(M["window"])
    co = bpy.data.objects.new("cut", cm); scene.collection.objects.link(co)
    md = ob.modifiers.new("b", "BOOLEAN"); md.object = co; md.operation = "DIFFERENCE"; md.solver = "EXACT"
    md.material_mode = "TRANSFER"
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier="b")
    bpy.data.objects.remove(co)
    me = ob.data
    me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(24))
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(me.vertices):
        c = ao(v.co); ca.data[i].color = (c, c, c, 1)
    return ob


build_spokes()

# lug nuts: hex with a domed, chamfered crown
bm = bmesh.new()
for i in range(N):
    a = SEC * i + SEC / 2
    c = P(a, 57, 0)
    rings = [(30, 9.6, 6), (43, 9.6, 6), (45.4, 8.2, 24), (46.6, 5.4, 24), (46.9, 0.01, 24)]
    prev = None
    for x, r, kind in rings:
        ring = []
        for j in range(24):
            t = TAU * j / 24 + .3 * i
            rr = r
            if kind == 6:
                k = (j % 4) / 4 * TAU / 6 - TAU / 12
                rr = r * math.cos(TAU / 12) / math.cos(k)
                rr = r * math.cos(math.pi / 6) / math.cos(((TAU * j / 24) % (TAU / 6)) - math.pi / 6)
            ring.append(bm.verts.new((c.x + rr * S * math.cos(t), -x * S, c.z + rr * S * math.sin(t))))
        if prev:
            for j in range(24):
                bm.faces.new((prev[j], ring[j], ring[(j + 1) % 24], prev[(j + 1) % 24]))
        prev = ring
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=3e-4)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces:
    pass
finish("nuts", bm, ["nut"], 25)

# centre cap
lathe("cap_ring", [(30, 36.5), (43.2, 36.5), (44.6, 35.6), (44.9, 34), (44.2, 32.4), (42.6, 31.8), (30, 31.8)][::-1], "nut", 72, 30, closed=True)
lathe("cap", [(42.4, 32), (43.4, 24), (43.9, 12), (44, .01)], "cap", 64, 40, flip=False)

# RT monogram, the same polygons as the SVG logo
R_OUTER = [(0, 0), (0, 70), (41, 70), (51, 60), (51, 39), (43, 31), (53, 0), (35, 0), (26, 28), (17, 28), (17, 0)]
R_HOLE = [(17, 42), (17, 56), (34, 56), (34, 42)]
T_OUT = [(55, 70), (102, 70), (102, 54), (87, 54), (87, 0), (70, 0), (70, 54), (55, 54)]
cu = bpy.data.curves.new("mark", "CURVE")
cu.dimensions = "2D"; cu.fill_mode = "BOTH"; cu.extrude = .6; cu.bevel_depth = .25
for poly in (R_OUTER, R_HOLE, T_OUT):
    sp = cu.splines.new("POLY"); sp.points.add(len(poly) - 1); sp.use_cyclic_u = True
    for pt, (x, y) in zip(sp.points, poly):
        pt.co = (x + y * .2 - 58, y - 35, 0, 1)
cob = bpy.data.objects.new("markc", cu); scene.collection.objects.link(cob)
dg = bpy.context.evaluated_depsgraph_get()
me = bpy.data.meshes.new_from_object(cob.evaluated_get(dg))
bm = bmesh.new(); bm.from_mesh(me); bpy.data.objects.remove(cob)
for v in bm.verts:
    x, y, z = v.co
    k = .36
    v.co = Vector((x * k * S, -(44 + z * .6) * S, y * k * S))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
finish("cap_mark", bm, ["mark"], 30)

# valve stem
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=4.2 * S, radius2=3.3 * S, depth=30 * S)
bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=3.9 * S, radius2=3.4 * S, depth=10 * S,
                      matrix=__import__("mathutils").Matrix.Translation((0, 0, 19 * S)))
va = 0.0
from mathutils import Matrix
d = (P(va, 178, 92) - P(va, 204, 70)).normalized()
rot = Vector((0, 0, 1)).rotation_difference(d).to_matrix().to_4x4()
bmesh.ops.transform(bm, matrix=Matrix.Translation(P(va, 194, 76)) @ rot, verts=bm.verts)
finish("valve", bm, ["cap"], 40)

# -------------------------------------------------------------- brake assembly
bm = bmesh.new()
seg = 160; RD, RI, X0, TH = 164, 98, 4, 13
rows = []
for x, r in [(X0, RI), (X0, RD - .8), (X0 - .8, RD), (X0 - TH, RD), (X0 - TH, RI)]:
    rows.append([bm.verts.new(P(TAU * j / seg, r, x)) for j in range(seg)])
for i in range(5):
    a, b = rows[i], rows[(i + 1) % 5]
    for j in range(seg):
        bm.faces.new((a[j], b[j], b[(j + 1) % seg], a[(j + 1) % seg]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
disc = finish("disc", bm, ["disc"], 30)
cut = bmesh.new()
for k in range(24):
    for m, rr in enumerate((110, 124, 138, 152)):
        a = TAU * k / 24 + m * .075
        tmp = bmesh.new()
        bmesh.ops.create_cone(tmp, cap_ends=True, segments=12, radius1=3 * S, radius2=3 * S, depth=10 * S)
        c = P(a, rr, X0)
        for v in tmp.verts:
            x, y, z = v.co
            v.co = Vector((c.x + x, c.y - z, c.z + y))
        me = bpy.data.meshes.new("t"); tmp.to_mesh(me); tmp.free(); cut.from_mesh(me)
bmesh.ops.recalc_face_normals(cut, faces=cut.faces)
cm = bpy.data.meshes.new("cut"); cut.to_mesh(cm); cut.free(); cm.materials.append(M["hat"])
co = bpy.data.objects.new("cut", cm); scene.collection.objects.link(co)
disc.data.materials.append(M["hat"])
md = disc.modifiers.new("b", "BOOLEAN"); md.object = co; md.operation = "DIFFERENCE"; md.solver = "EXACT"; md.material_mode = "TRANSFER"
bpy.context.view_layer.objects.active = disc
bpy.ops.object.modifier_apply(modifier="b")
bpy.data.objects.remove(co)
disc.data.shade_smooth(); disc.data.set_sharp_from_angle(angle=math.radians(30))
lathe("hat", [(0, 99), (3, 97), (14, 92), (20, 88), (21.5, 80), (21.5, 20)], "hat", 72, 30, flip=False)

# caliper: rounded block following the disc, with a machined step and bolts
bm = bmesh.new()
A0, A1 = math.radians(152), math.radians(212)
na = 28
sect = [(-32, 112), (-32, 176), (-24, 183), (22, 183), (30, 178), (33, 166), (33, 122), (29, 112), (14, 112), (14, 170), (-18, 170), (-18, 112)]
rows = []
for j in range(na + 1):
    a = A0 + (A1 - A0) * j / na
    e = min(j, na - j) / 5
    taper = 1 - .28 * max(0, 1 - e) ** 2
    rows.append([bm.verts.new(P(a, 147 + (r - 147) * taper, x * (1 - .12 * max(0, 1 - e) ** 2))) for x, r in sect])
for j in range(na):
    for i in range(len(sect)):
        k = (i + 1) % len(sect)
        bm.faces.new((rows[j][i], rows[j + 1][i], rows[j + 1][k], rows[j][k]))
bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cal = finish("caliper", bm, ["caliper"], 30)
bv = cal.modifiers.new("bv", "BEVEL"); bv.width = 2.2 * S; bv.segments = 2; bv.limit_method = "ANGLE"; bv.angle_limit = math.radians(32)
bpy.context.view_layer.objects.active = cal
bpy.ops.object.modifier_apply(modifier="bv")
cal.data.shade_smooth(); cal.data.set_sharp_from_angle(angle=math.radians(35))

# ------------------------------------------------------------------ orientation check
for ob in scene.objects:
    if ob.type == "MESH" and ob.name in ("barrel", "cap", "hat"):
        me = ob.data
        p = me.polygons[len(me.polygons) // 2]
        c, n = p.center, p.normal
        want = Vector((-c.x, 0, -c.z)) if ob.name == "barrel" else Vector((0, -1, 0))
        if n.dot(want) < 0:
            me.flip_normals()

tri = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH"}
print("TRIS", tri, "full tire", tri["tire_wedge"] * PITCHES, "total", sum(tri.values()) + tri["tire_wedge"] * (PITCHES - 1))

bpy.ops.wm.save_as_mainfile(filepath=ARGS[1])
bpy.ops.export_scene.gltf(filepath=ARGS[0], export_format="GLB", export_yup=True, export_normals=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_apply=True)
print("EXPORTED")
