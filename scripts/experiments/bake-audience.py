"""Blender --background --factory-startup -P bake-audience.py -- 원본.fbx 출력.glb 텍스처폴더"""
import math
import sys
import tempfile
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

source, destination, texture_dir = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=source, use_image_search=False, use_anim=False)
avatar = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")
rig = next(obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE")
mesh = avatar.data
points = [avatar.matrix_world @ v.co for v in mesh.vertices]
groups = [[(avatar.vertex_groups[g.group].name, g.weight) for g in v.groups] for v in mesh.vertices]
bones = {b.name: rig.matrix_world @ b.head_local for b in rig.data.bones}
skin = (0.63, 0.35, 0.23)
hair = (0.043, 0.027, 0.021)
denim = (0.063, 0.099, 0.151)
# 상의의 알파 채널을 염색 마스크로 쓴다.
created = []
texture_cache = tempfile.TemporaryDirectory()
# 피부와 셔츠의 원래 봉제선을 공유하는 한 메시. 두 UV 아일랜드는 한 아틀라스의 좌우에 둔다.
atlas = bpy.data.images.new("AudienceAtlas", width=1024, height=512, alpha=False)
pixels = np.empty((512, 1024, 4), dtype=np.float32)
for tile, part in enumerate(("body", "head")):
    image = bpy.data.images.load(str(Path(texture_dir) / f"f001_{part}_color.tga"))
    image.scale(512, 512)
    rgba = np.empty(512 * 512 * 4, dtype=np.float32)
    image.pixels.foreach_get(rgba)
    pixels[:, tile*512:(tile+1)*512, :] = rgba.reshape(512, 512, 4)
atlas.pixels.foreach_set(pixels.ravel())
atlas.filepath_raw = str(Path(texture_cache.name) / "audience.jpg")
atlas.file_format = "JPEG"
atlas.save()
atlas.pack()
material = bpy.data.materials.new("AudienceAtlas")
material.use_nodes = True
texture = material.node_tree.nodes.new("ShaderNodeTexImage")
texture.image = atlas
material.node_tree.links.new(texture.outputs["Color"], material.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])


def collar_rim(bm, height):
    edges = [edge for edge in bm.edges if edge.is_boundary
             and all(abs(vert.co.z-height) < 1.e-6 for vert in edge.verts)]
    adjacent = {}
    for edge in edges:
        for vert in edge.verts:
            adjacent.setdefault(vert, []).append(edge.other_vert(vert))
    # 각 절단면의 실제 모서리를 따라가야 UV 경계 근처에 작은 구멍이 생기지 않는다.
    first = min(adjacent, key=lambda v: abs(math.atan2(v.co.y, v.co.x)))
    ordered = [first, max(adjacent[first], key=lambda v: v.co.y)]
    while len(ordered) < len(adjacent):
        following = [v for v in adjacent[ordered[-1]] if v != ordered[-2]]
        if len(following) != 1 or following[0] == first:
            raise ValueError(f"목선 절단면이 닫히지 않음: {height}")
        ordered.append(following[0])
    if first not in adjacent[ordered[-1]]:
        raise ValueError(f"목선 절단면의 마지막 모서리가 없음: {height}")
    area = sum(a.co.x*b.co.y - b.co.x*a.co.y for a, b in zip(ordered, ordered[1:]+ordered[:1]))
    if area < 0:
        ordered = [first, *reversed(ordered[1:])]
    return ordered


def bridge_collar(bm):
    # 접혀 있는 셔츠 칼라가 좁은 가림체에 눌리면 뒷목에 면이 교차한다.
    # 가슴과 턱밑의 실제 절단면 사이만 다시 연결한다. 칼라·목·어깨가 한 표면이다.
    bottom, top = .925, 1.045
    def collar_slope(co):
        t = max(0., min(1., (math.hypot(co.x, co.y)-.043)/.095))
        return .095 * t*t*(3.-2.*t)
    # 목 둘레에서만 자르고 바깥 어깨와 소매의 원래 곡면은 보존한다.
    for v in bm.verts:
        v.co.z -= collar_slope(v.co)
    for height in (bottom, top):
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces],
                               plane_co=(0, 0, height), plane_no=(0, 0, 1), dist=1.e-7)
    middle = [f for f in bm.faces if bottom < f.calc_center_median().z < top]
    bmesh.ops.delete(bm, geom=middle, context='FACES')
    chest, jaw = collar_rim(bm, bottom), collar_rim(bm, top)
    for v in bm.verts:
        is_torso = v.co.z <= bottom + 1.e-6
        height = v.co.z + collar_slope(v.co)
        # 재단선 안의 가쪽 어깨가 폭이 좁은 목 판정체로 순간 이동하지 않게 한다.
        v.co.z = min(.997, height) if is_torso else height
    uv = bm.loops.layers.uv.active
    colors = bm.loops.layers.float_color.active
    # 턱밑의 UV를 보존하고 가슴 절단면에서는 원래 원단의 밝기를 이어받는다.
    chest_uv = {v: v.link_loops[0][uv].uv.copy() for v in chest}
    jaw_surface = {v: [(loop[uv].uv.copy(), tuple(loop[colors])) for loop in v.link_loops] for v in jaw}
    count = 28
    rings = [[] for _ in range(5)]
    for i in range(count):
        a = math.tau*i/count
        x, y = math.cos(a), math.sin(a)
        boundary = min(chest, key=lambda v: abs(math.atan2(v.co.y*x-v.co.x*y, v.co.x*x+v.co.y*y)))
        radius = math.hypot(boundary.co.x, boundary.co.y)
        rim = .977 - .016*y
        sections = [(.62*radius+.38*.058, .62*radius+.38*.050, .62*boundary.co.z+.38*rim),
                    (.058, .050, rim-.003), (.054, .047, rim),
                    (.037, .034, .995), (.031, .030, 1.014)]
        for ring, (rx, ry, z) in zip(rings, sections):
            ring.append(bm.verts.new((rx*x, ry*y, z)))
    for band, (lower, upper) in enumerate(zip([chest, *rings], [*rings, jaw])):
        # 누적 호 길이를 기준으로 양쪽 열린 모서리를 삼각형으로 잇는다.
        def progress(loop):
            lengths = [0.]
            for v, w in zip(loop, loop[1:]+loop[:1]):
                lengths.append(lengths[-1] + (v.co-w.co).length)
            return [size/lengths[-1] for size in lengths]
        low, high = progress(lower), progress(upper)
        i = j = 0
        while i < len(lower) or j < len(upper):
            a, c = lower[i % len(lower)], upper[j % len(upper)]
            if i < len(lower) and (j == len(upper) or low[i+1] <= high[j+1]):
                i += 1
                vertices = [a, lower[i % len(lower)], c]
            else:
                j += 1
                vertices = [a, upper[j % len(upper)], c]
            face = bm.faces.new(vertices)
            face.smooth = True
            face_side = sum(v.co.x for v in vertices)
            for corner in face.loops:
                v = corner.vert
                side = math.atan2(v.co.y, v.co.x)
                if band < 3:
                    corner[uv].uv = (.241+.003*math.cos(side), .785+.002*math.sin(side))
                    shade = .79 if band == 2 else .94
                    if v in chest_uv:
                        u, t = chest_uv[v]
                        rgb = pixels[min(511, int(t*512)), min(511, int(u*1024)), :3]
                        shade *= float(np.clip(np.dot(rgb, [.2126, .7152, .0722])*5.5, .40, 1.05))
                    corner[colors] = (shade, shade, shade, 0.)
                else:
                    # 턱밑 UV와 피부 명암을 그대로 연장한다. 뒷목에서 갈리는 UV는 면마다 같은 쪽을 택한다.
                    anchor = v if v in jaw_surface else min(jaw, key=lambda w: abs(math.atan2(
                        w.co.y*v.co.x-w.co.x*v.co.y, w.co.x*v.co.x+w.co.y*v.co.y)))
                    tiles = jaw_surface[anchor]
                    u_target = .5 if face_side > 0 else 1.
                    coords, tint = min(tiles, key=lambda item: abs(item[0].x-u_target))
                    u, t = coords
                    if v.co.y < 0 and abs(u_target-u) > .38:
                        u = .508 if face_side > 0 else .989
                    corner[uv].uv = (u, t)
                    corner[colors] = (*tint[:3], 1.)


def emit(name, coords, triangles, colors, budget, uvs=None, material=None, corners=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(coords, [], triangles)
    data.update()
    if uvs is not None:
        uv = data.uv_layers.new(name="UVMap")
        for loop, coord in zip(uv.data, uvs):
            loop.uv = coord
        data.materials.append(material)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    domain = "CORNER" if corners is not None else "POINT"
    color = data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain=domain)
    for v, rgb in zip(color.data, corners if corners is not None else colors):
        v.color = rgb if len(rgb) == 4 else (*rgb, 1)
    for f in data.polygons:
        f.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    if len(triangles) > budget:
        modifier = obj.modifiers.new("LOD", "DECIMATE")
        modifier.ratio = budget / len(triangles)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    if not name.startswith("Hair"):
        # 서로 다른 판정체 사이에 걸친 긴 삼각형도 목의 바깥을 가로지르지 않게 자른다.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        if name.endswith("Near"):
            bridge_collar(bm)
        neck_join = 1.155 - .115*math.sqrt(1-(.0355/.08)**2)
        for plane in (1., neck_join):
            bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces],
                                   plane_co=(0,0,plane), plane_no=(0,0,1), dist=1e-7)
        bm.to_mesh(obj.data)
        bm.free()
        if name.endswith("Near"):
            # 가까운 카메라에서 자세를 구별하는 얼굴·칼라·손을 보존하고 하체의 면 수만 줄인다.
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_mode(type='VERT')
            bpy.ops.mesh.select_all(action='DESELECT')
            editable = bmesh.from_edit_mesh(obj.data)
            for vert in editable.verts:
                vert.select = vert.co.z < .83
            editable.select_flush_mode()
            bmesh.update_edit_mesh(obj.data)
            bpy.ops.mesh.decimate(ratio=.43)
            bpy.ops.object.mode_set(mode='OBJECT')
    # 단순화 도중 이동한 꼭짓점까지 각 해부학적 판정체 안에 고정한다.
    for vert in obj.data.vertices:
        q = vert.co
        if name.startswith("Hair") and q.length > 1:
            q.normalize()
        elif name.startswith(("Sit", "Stand")):
            q.z = max(0, min(1.27, q.z))
            radius = .0355 if abs(q.z-1.) < 1e-6 else body_radius(q.z)
            q.x, q.y = bounded_disk(q.x, q.y, radius)
    obj.data.update()
    created.append(obj)


def bounded_disk(x, y, radius):
    scale = min(1, radius / max(0.000001, math.hypot(x, y)))
    return x * scale, y * scale


def body_radius(y):
    # 어깨가 1인 인코딩. 어깨 위의 높이와 반경은 m이며 머리의 깊이는 그릴 때 월드 Z축으로 복원한다.
    if y <= 1:
        return .196
    relative = y - 1
    h = (relative - .155) / .115
    head = .08 * math.sqrt(max(0, 1 - h*h))
    neck = .0355 if relative <= .155 else 0
    return max(neck, head)


def export_body(name, faces, vertex, budget):
    coords, triangles, uv_values, corners = [], [], [], []
    indices, posed = {}, {}
    near = name.endswith("Near")
    uv = mesh.uv_layers.active.data
    for face in faces:
        triangle = []
        for i, loop in zip(face.vertices, face.loop_indices):
            # 위치와 법선은 봉합하되 피부·옷의 UV와 염색 마스크는 면의 각 모서리에 둔다.
            cache_key = i, face.material_index
            if cache_key not in posed:
                posed[cache_key] = vertex(*cache_key)
            point, color = posed[cache_key]
            key = tuple(round(c, 5) for c in points[i])
            if key not in indices:
                indices[key] = len(coords)
                coords.append(point)
            triangle.append(indices[key])
            u, v = uv[loop].uv
            uv_values.append(((u + face.material_index) / 2, v))
            if near and color[3] == 1 and color[:3] != hair:
                color = (1., 1., 1., 1.)
            corners.append(color)
        if len(set(triangle)) == 3:
            triangles.append(triangle)
        else:
            del uv_values[-3:]
            del corners[-3:]
    emit(name, coords, triangles, [], budget, uv_values if near else None, material if near else None, corners)


# 다섯 가지 헤어 라인. 왕관점은 (0,0,1), 모든 점은 단위 구 안이다.
for style in range(5):
    for lod, steps, rings in [("Near", 56, 6), ("Mid", 12, 3)]:
        vertices, colors, triangles = [(0, 0, 1)], [hair], []
        previous = [0]
        for row in range(1, rings + 1):
            # 밖에서 보이는 머리선의 해상도는 유지하고, 반경이 작은 정수리 고리는 성기게 잇는다.
            segments = [14, 20, 28, 36, 48, steps][row-1] if lod == "Near" else steps
            ring_start = len(vertices)
            for j in range(segments):
                angle = 2 * math.pi * j / segments
                front = math.sin(angle)
                side = math.cos(angle)
                # 짧은 커트, 옆가르마, 낮은 묶음, 웨이브 단발, 곱슬 윗머리.
                # 관자놀이·귀·목덜미에서 끝나는 위치가 서로 달라 같은 가발 윤곽이 반복되지 않는다.
                edge = [1.37, 1.88, 1.56, 2.16, 1.50][style] - [.44, .61, .52, .76, .48][style]*front
                edge += [.04, .25, .06, .14, .09][style]*side
                edge += (.035 + .03*(style==3))*math.sin(5*angle + style)
                edge -= [.32, .21, .32, .31, .30][style] * abs(side)**7
                # 귀는 옆면의 뒤쪽에 있다. 귀 뒤로 넘긴 쪽을 파내고 앞쪽 관자놀이에는 모발을 남긴다.
                temple = math.exp(-((front+.28)/.51)**2) * side*side
                edge -= [.10, .27, .23, .41, .15][style] * temple * (1. if side > 0 else .83)
                edge += .015 * math.sin(8*angle+style) + .009*math.sin(13*angle+.4)
                t = row / rings
                polar = edge * t
                sweep = angle + [.11,.63,.20,.31,.37][style]*math.sin(polar + .4*side)
                ridge = math.cos((12 + style*2)*sweep + (2+style)*polar)
                curl = math.sin(19*angle + 6*polar) * math.sin(19*polar - 2*angle)
                radius = 1. - (.018 + .014*(style==3))*(1-ridge)*math.sin(polar)**2
                if style == 4:
                    radius -= .12*(.5+.5*curl)*math.sin(polar)**2
                if style == 0:
                    radius -= .14 * abs(side)**3 * t**1.4
                # 밑단을 두피 쪽으로 말아 넣어 앞머리가 이마 위에 떠 있지 않게 한다.
                inset = [.14,.12,.14,.075,.16][style] * t**4
                flat = radius * math.sin(polar) * (1-inset)
                thickness = .86 if style == 2 and front < 0 else 1
                vertices.append((flat*side, flat*front*thickness, radius*math.cos(polar)))
                tone = (.84 + .11*ridge + .045*math.sin(3*angle + style)) * [1.40,1.34,1.05,1.69,1.14][style]
                colors.append(tuple(v*tone for v in hair))
            current = list(range(ring_start, len(vertices)))
            upper = lower = 0
            while upper < len(previous) or lower < segments:
                a, b = previous[upper % len(previous)], current[lower % segments]
                if lower < segments and (lower+1)*len(previous) <= (upper+1)*segments:
                    lower += 1
                    triangles.append((a, b, current[lower % segments]))
                else:
                    upper += 1
                    if len(previous) > 1:
                        triangles.append((a, b, previous[upper % len(previous)]))
            previous = current
        # 밑단의 짧은 모발 다발. 바깥 고리에서 시작해 두피 쪽 한 점으로 좁아진다.
        if lod == "Near":
            ring = previous[0]
            for j in range(steps):
                left = Vector(vertices[ring+j])
                right = Vector(vertices[ring+(j+1)%steps])
                angle = 2*math.pi*j/steps
                tip = left.lerp(right, .47+.29*math.sin(3*angle+style))
                tip.x *= .96
                tip.y *= .96
                tip.z -= (.018 if style in (0, 4) else .043) * (1+.35*math.sin(7*angle+style))
                if tip.length > .998:
                    tip.normalize()
                    tip *= .998
                triangles.append((ring+j, len(vertices), ring+(j+1)%steps))
                vertices.append(tuple(tip))
                colors.append(tuple(c*.76 for c in colors[ring+j]))
        if style == 2:
            start = len(vertices)
            sides = 14 if lod == "Near" else 6
            bands = 5 if lod == "Near" else 3
            for k in range(bands + 1):
                p = math.pi * k / bands
                for j in range(sides):
                    a = 2 * math.pi * j / sides
                    cord = .94 + .06 * math.cos(5*a + 1.8*p)
                    q = Vector((.38*math.sin(p)*math.cos(a)*cord,
                                -.69 + .29*math.sin(p)*math.sin(a)*cord,
                                -.15 + .38*math.cos(p)))
                    if q.length > .998:
                        q.normalize()
                        q *= .998
                    vertices.append(q)
                    colors.append((.078*cord, .04*cord, .022*cord))
                    if k < bands:
                        v = start + k*sides + j
                        w = start + k*sides + (j+1)%sides
                        triangles.extend([(v,v+sides,w),(w,v+sides,w+sides)])
        emit(f"Hair{style}{lod}", vertices, triangles, colors, len(triangles))


def arm_weight(i, side):
    return sum(weight for name, weight in groups[i] if name.startswith("Bip01 " + side + " ") and any(k in name for k in ("UpperArm", "Forearm", "Hand", "Finger")))


def limb_transform(p, start, end, dest_start, dest_end):
    axis = end - start
    target = dest_end - dest_start
    t = (p - start).dot(axis) / axis.length_squared
    radial = p - start - axis * t
    return dest_start + target * t + axis.rotation_difference(target) @ radial


def body_geometry(sit, raised):
    height = 1.10 if sit else 1.47
    hips = .48 if sit else .89

    def core(point):
        x, y, z = point
        # 옷과 목·턱에 같은 변형을 적용한다. 원본 뒷목은 턱보다 뒤에 있고 목선은 앞에서 낮아진다.
        t = max(0, min(1, (z-1.47)/.13))
        center_y = .059 - .036*t
        dx, dy = -x, -(y-center_y)
        dz = z - 1.469
        if z < 1.315:
            return Vector((dx, dy, hips + (z-.923) * (height-.154-hips)/.392))
        # 원본 뒤 칼라의 접힌 가장자리가 목 원기둥에 납작하게 포개지지 않도록 승모근 쪽으로 내린다.
        rear = min(1., max(0., (y-.025)/.071))
        rear = rear*rear*(3.-2.*rear)
        jaw = min(1., max(0., (z-1.49)/.085))
        dz -= .052 * rear * (1. - jaw*jaw*(3.-2.*jaw))
        if z < 1.515:
            # 쇄골 가쪽은 엔진의 어깨 높이 바로 밑으로 이어진다. 촬영 팔의 시작점도 이 곡면에 닿는다.
            side = min(1., max(0., (abs(x)-.038)/.103))
            side = side*side*(3.-2.*side)
            up = min(1., max(0., (z-1.315)/.055))
            up = up*up*(3.-2.*up)
            shoulder = -.035 + .028 * math.tanh((dz+.10)/.075)
            phone_side = (raised == "L" and x > 0) or (raised == "R" and x < 0)
            dz += side * up * (1. if phone_side else .42) * (shoulder-dz)
        if -.07 < dz <= 0:
            # 어깨에서 목으로 좁아지는 단면. 겹겹의 피부와 천을 같은 반지름에 투영하지 않는다.
            r = math.hypot(dx, dy)
            bound = .0355 - 2.4*dz
            taper = (1 + (r/bound)**4) ** -.25
            dx *= taper
            dy *= taper
        if dz > 0:
            # 단위 구 공간을 돌리고 월드 축 타원체를 적용하는 머리카락과 같은 좌표.
            dx *= .87
            dy *= .77
            limit = body_radius(1+dz)
            if dz > .055:
                limit *= .945
            dx, dy = bounded_disk(dx, dy, limit)
        if z > 1.485:
            # 입술·턱을 수평 원판 위로 누르면 앞뒤 면이 포개진다. 얼굴 전체를 타원체 중심 쪽으로 맞춘다.
            head = Vector((-x/.091, -(y-.014)/.115, (z-1.625)/.115))
            if head.y < 0:
                head /= max(1., math.sqrt((head.x/.83)**2 + (head.y/.65)**2 + (head.z/.90)**2))
            limit = .92 if head.y > 0 and head.z < .43 else .85
            if head.length > limit:
                head *= limit / head.length
            target = Vector((.08*head.x, .08*head.y, height+.155+.115*head.z))
            weight = min(1., (z-1.485)/.039)
            weight *= weight*(3.-2.*weight)
            return Vector((dx, dy, height+dz)).lerp(target, weight)
        return Vector((dx, dy, height + dz))

    bindings = {}
    for side, sign in [("L", -1), ("R", 1)]:
        root = core(bones["Bip01 " + side + " UpperArm"])
        arm = [root, (sign*.165, .010, height-.30), (sign*.114, .091, height-.51)]
        if side == raised:
            arm = [root, (sign*.17, .004, height-.008), (sign*.17, .004, height-.008)]
        leg = [(sign*.076, -.005, hips), (sign*.084, .105 if sit else .021, .46 if sit else .49), (sign*.081, .08 if sit else -.015, .079)]
        for names, targets in [(("UpperArm", "Forearm", "Hand"), arm), (("Thigh", "Calf", "Foot"), leg)]:
            keys = ["Bip01 " + side + " " + name for name in names]
            for j in (0, 1):
                bindings[keys[j]] = (bones[keys[j]], bones[keys[j+1]], Vector(targets[j]), Vector(targets[j+1]))
            ext = Vector((-.08 if sign == 1 else .08, -.04, -.06)) if names[2] == "Hand" else Vector((0, -.11, -.045))
            end = Vector((sign*-.018, .035, -.085)) if names[2] == "Hand" else Vector((0, .075, -.05))
            bindings[keys[-1]] = (bones[keys[-1]], bones[keys[-1]]+ext, Vector(targets[-1]), Vector(targets[-1])+end)

    def vertex(i, part):
        x, y, z = points[i]
        trunk = core(points[i])
        value, total = Vector((0, 0, 0)), 0
        for key, weight in groups[i]:
            if " Finger" in key:
                key = key.split(" Finger")[0] + " Hand"
            if " Toe" in key:
                key = key.split(" Toe")[0] + " Foot"
            q = trunk
            if key in bindings:
                a, b, c, d = bindings[key]
                def flip(v):
                    return Vector((-v.x, -v.y, v.z))
                q = limb_transform(flip(points[i]), flip(a), flip(b), c, d)
                # 촬영 소매단의 열린 면은 동적 팔 안에 들어가도록 끝으로 갈수록 좁힌다.
                if raised and key == "Bip01 " + raised + " UpperArm":
                    factor = min(1, max(0, (abs(x)-.18)/.068))
                    q = q.lerp(Vector((.17 if raised=="R" else -.17, 0, height-.008)), factor*.86)
            value += weight*q
            total += weight
        value = value/total if total else trunk
        encoded_y = value.z / height if value.z <= height else 1 + value.z - height
        vx, vy = bounded_disk(value.x, value.y, body_radius(encoded_y))
        if part == 1 and (z > 1.677 or (y > .075 and z > 1.512 and abs(x) < .066)):
            color = (*hair, 1.)
        elif part == 1 or abs(x) > .445:
            color = (*skin, 1.)
        elif z < .89:
            color = (*denim, 1.)
        else:
            color = (.94, .94, .94, 0.)
        return (vx, vy, max(0, encoded_y)), color

    faces = []
    for f in mesh.polygons:
        if f.material_index == 1:
            if max(points[i].y for i in f.vertices) < .147:
                faces.append(f)
        elif f.material_index == 0:
            if raised and all(arm_weight(i, raised) > .55 for i in f.vertices) and sum(abs(points[i].x) for i in f.vertices)/3 > .246:
                continue
            faces.append(f)
    for lod, budget in [("Near", 1920), ("Mid", 240)]:
        export_body(("Sit" if sit else "Stand") + (raised or "Watch") + lod, faces, vertex, budget)


for seated in [False, True]:
    for phone in ["", "L", "R"]:
        body_geometry(seated, phone)
bpy.ops.object.select_all(action="DESELECT")
for obj in created:
    obj.select_set(True)
Path(destination).parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=destination, export_format="GLB", use_selection=True, export_materials="EXPORT", export_image_format="JPEG", export_image_quality=84, export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_animations=False, export_texcoords=True)
