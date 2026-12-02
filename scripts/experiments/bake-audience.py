"""Blender --background --factory-startup -P bake-audience.py -- 원본.fbx 출력.glb 텍스처폴더"""
import math
import sys
import tempfile
from pathlib import Path

import bpy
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
shirt = (1.0, 1.0, 1.0)
created = []
texture_cache = tempfile.TemporaryDirectory()
materials = {}
for part in ["body", "head"]:
    image = bpy.data.images.load(str(Path(texture_dir) / f"f001_{part}_color.tga"))
    image.scale(512, 512)
    image.filepath_raw = str(Path(texture_cache.name) / f"{part}.jpg")
    image.file_format = "JPEG"
    image.save()
    image.pack()
    material = bpy.data.materials.new(f"Audience{part.title()}")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    material.node_tree.links.new(texture.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"])
    materials[part] = material


def emit(name, coords, triangles, colors, budget, uvs=None, material=None):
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
    color = data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    for v, rgb in zip(color.data, colors):
        v.color = rgb if len(rgb) == 4 else (*rgb, 1)
    for f in data.polygons:
        f.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    if len(triangles) > budget:
        modifier = obj.modifiers.new("LOD", "DECIMATE")
        modifier.ratio = budget / len(triangles)
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    # 단순화 도중 이동한 꼭짓점까지 각 해부학적 판정체 안에 고정한다.
    for vert in obj.data.vertices:
        q = vert.co
        if name.startswith("Hair") and q.length > 1:
            q.normalize()
        elif name.startswith("Face") and q.length > .943:
            q.normalize()
            q *= .943
        elif name.startswith(("Sit", "Stand")):
            q.x, q.y = bounded_disk(q.x, q.y, .196)
            q.z = max(0, min(1, q.z))
    obj.data.update()
    created.append(obj)


def bounded_disk(x, y, radius):
    scale = min(1, radius / max(0.000001, math.hypot(x, y)))
    return x * scale, y * scale


def export_part(name, faces, vertex, budget):
    ids = sorted({i for f in faces for i in f.vertices})
    indices = {index: new for new, index in enumerate(ids)}
    values = [vertex(i) for i in ids]
    coords = None
    material = None
    colors = [v[1] for v in values]
    if name.endswith("Near"):
        uv = mesh.uv_layers.active.data
        coords = [tuple(uv[k].uv) for f in faces for k in f.loop_indices]
        face = name.startswith("Face")
        material = materials["head" if face else "body"]
        if face:
            colors = [(.20,.15,.13) if c == hair else (1.,1.,1.) for c in colors]
    emit(name, [v[0] for v in values], [[indices[i] for i in f.vertices] for f in faces], colors, budget, coords, material)


def head_vertex(i):
    x, y, z = points[i]
    # 타원체의 단위 구 공간에서 얼굴 윤곽을 보존한다. 장발 카드 대신 두피를 따로 만든다.
    q = Vector((-x / .091, -(y - .014) / .115, (z - 1.625) / .115))
    if q.y < 0:
        # 뒷머리를 묶은 스타일에서도 바탕 두피가 머리카락 표면을 뚫지 않게 한다.
        q /= max(1, math.sqrt((q.x / .87)**2 + (q.y / .70)**2 + (q.z / .93)**2))
    if q.length > .965:
        q.normalize()
        q *= .965
    tone = skin
    if y > .073 or z > 1.691:
        tone = hair
    elif y < -.039 and abs(x) < .023 and 1.549 < z < 1.56:
        tone = (.40, .14, .105)
    elif y < -.030 and .016 < abs(x) < .046 and 1.599 < z < 1.615:
        tone = (.11, .071, .048)
    return q, tone


face_mesh = [f for f in mesh.polygons if f.material_index == 1 and sum(points[i].z for i in f.vertices) / len(f.vertices) > 1.51 and min(points[i].y for i in f.vertices) < .14]
for lod, budget in [("Near", 555), ("Mid", 74)]:
    export_part("Face" + lod, face_mesh, head_vertex, budget)

# 다섯 가지 헤어 라인. 왕관점은 (0,0,1), 모든 점은 단위 구 안이다.
for style in range(5):
    for lod, steps, rings in [("Near", 32, 8), ("Mid", 12, 3)]:
        vertices, colors, triangles = [(0, 0, 1)], [hair], []
        for row in range(1, rings + 1):
            for j in range(steps):
                angle = 2 * math.pi * j / steps
                front = math.sin(angle)
                edge = [1.56, 1.91, 2.02, 1.62, 1.97][style] - [.43, .73, .78, .38, .57][style] * front
                edge += [.11, .15, .17, .20, .23][style] * math.sin(3*angle + style)
                edge += [.05, .10, .15, .10, .12][style] * math.cos(angle - .4)
                edge += .065 * math.sin((13+style)*angle + .4*math.sin(3*angle))
                polar = edge * row / rings
                sweep = angle + .17*math.sin(polar*2 + style) + .08*math.sin(angle*3 + polar)
                groove = .969 + .028*math.cos((9+style)*sweep + polar*(2+style))
                if style == 3:
                    groove *= .97 - .045*math.sin(polar*2)*math.cos(angle)
                if style == 4:
                    groove *= .98 - .075*math.sin(polar)*math.cos(angle+.8)
                radius = groove * math.sin(polar)
                # 묶은 머리의 뒤통수에는 둥글게 모은 머리카락이 들어갈 공간을 남긴다.
                depth = radius * front * (.81 if style == 2 and front < 0 else 1)
                vertices.append((radius * math.cos(angle), depth, groove * math.cos(polar)))
                colors.append(tuple(v * (.78 + .24*math.cos(11*sweep+polar) + .14*math.sin(3*angle))*[1.12,1.52,1.37,.98,2.08][style] for v in hair))
                a = 1 + (row - 1) * steps + j
                b = 1 + (row - 1) * steps + (j + 1) % steps
                if row == 1:
                    triangles.append((0, a, b))
                else:
                    triangles.extend([(a - steps, a, b), (a - steps, b, b - steps)])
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
    height = 1.10 if sit else 1.47  # 정규화 전 어깨 높이
    bindings = {}
    for side, sign in [("L", -1), ("R", 1)]:
        arm = [(sign * .153, 0, height - .039), (sign * .160, .018, height - .31), (sign * .111, .093, height - .50)]
        leg = [(sign * .076, -.005, .48 if sit else .89), (sign * .084, .105 if sit else .021, .46 if sit else .49), (sign * .081, .08 if sit else -.015, .079)]
        for names, targets in [(["UpperArm", "Forearm", "Hand"], arm), (["Thigh", "Calf", "Foot"], leg)]:
            keys = ["Bip01 " + side + " " + name for name in names]
            for j in [0, 1]:
                bindings[keys[j]] = (bones[keys[j]], bones[keys[j+1]], Vector(targets[j]), Vector(targets[j+1]))
            # 손끝과 발끝도 마지막 관절에 붙인다.
            k = keys[-1]
            ext = Vector((-.08 if sign == 1 else .08, -.04, -.06)) if names[-1] == "Hand" else Vector((0, -.11, -.045))
            end = Vector((sign * -.018, .035, -.085)) if names[-1] == "Hand" else Vector((0, .075, -.05))
            bindings[k] = (bones[k], bones[k]+ext, Vector(targets[-1]), Vector(targets[-1])+end)
    def vertex(i):
        x, y, z = points[i]
        hips = .48 if sit else .89
        core = Vector((-x, -(y - .022), hips + (z - .923) * (height - hips) / .555))
        value, total = Vector((0, 0, 0)), 0
        for key, w in groups[i]:
            if " Finger" in key:
                key = key.split(" Finger")[0] + " Hand"
            if " Toe" in key:
                key = key.split(" Toe")[0] + " Foot"
            q = core
            if key in bindings:
                a, b, c, d = bindings[key]
                # 양 좌표계는 수평 180도 회전 관계다.
                flip = lambda v: Vector((-v.x, -v.y, v.z))
                q = limb_transform(flip(points[i]), flip(a), flip(b), c, d)
            value += w * q
            total += w
        value = value / total if total else core
        vx, vy = bounded_disk(value.x, value.y, .196)
        if z < .14:
            color = (.38, .34, .30) if z < .036 else (.16, .14, .12)
        elif z < .89 and abs(x) < .30:
            color = denim
        elif abs(x) > .445:
            color = skin
        else:
            collar = max(0, 1 - abs(math.hypot(x, y - .035) - .072) / .035) if z > 1.39 else 0
            cuff = 0.22 if .404 < abs(x) < .424 else 0
            hem = .22 if .892 < z < .914 else 0
            shade = .95 - .32 * collar - max(cuff, hem)
            color = (shade, shade, shade, 0)
        return (vx, vy, min(1, max(0, value.z / height))), color
    faces = [f for f in mesh.polygons if f.material_index == 0 and (not raised or sum(arm_weight(i, raised) for i in f.vertices)/len(f.vertices) < .6)]
    for lod, budget in [("Near", 1010), ("Mid", 136)]:
        export_part(("Sit" if sit else "Stand") + (raised or "Watch") + lod, faces, vertex, budget)


for seated in [False, True]:
    for phone in ["", "L", "R"]:
        body_geometry(seated, phone)
bpy.ops.object.select_all(action="DESELECT")
for obj in created:
    obj.select_set(True)
Path(destination).parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=destination, export_format="GLB", use_selection=True, export_materials="EXPORT", export_image_format="JPEG", export_image_quality=84, export_vertex_color="ACTIVE", export_all_vertex_colors=True, export_animations=False, export_texcoords=True)

