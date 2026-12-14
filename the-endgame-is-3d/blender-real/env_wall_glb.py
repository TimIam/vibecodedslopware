# The Endgame is 3D, real look, Level 5: the last pass over env_wall.glb, after env_util.patch_glb.
#
# The file is 160 000 flat-shaded triangles, nearly all of it vertex data. quantize() rewrites two attributes smaller,
# which three.js reads natively (GLTFLoader, KHR_mesh_quantization):
#   NORMAL   float32 x 3 (12 bytes) -> int8 normalized x 3 + 1 pad (4 bytes)
#   COLOR_0  uint16 normalized x 4 (8 bytes) -> uint8 normalized x 4 (4 bytes)
# Positions, indices, UVs and the leaf atlas are copied as they are. 32 bytes a vertex become 20.

import json
import os
import struct

import env_util as U

_NP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
_NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def quantize(path):
    import numpy as np
    j, rest = U.read_glb(path)
    blen = struct.unpack_from('<I', rest, 0)[0]
    bin_ = rest[8:8 + blen]
    normals, colors = set(), set()
    for mesh in j.get('meshes', []):
        for p in mesh['primitives']:
            if 'NORMAL' in p['attributes']:
                normals.add(p['attributes']['NORMAL'])
            if 'COLOR_0' in p['attributes']:
                colors.add(p['attributes']['COLOR_0'])
    chunks, views = [], []
    size = 0

    def put(data, stride=None, target=None):
        nonlocal size
        pad = (4 - size % 4) % 4
        if pad:
            chunks.append(b'\0' * pad)
            size += pad
        v = {'buffer': 0, 'byteOffset': size, 'byteLength': len(data)}
        if stride:
            v['byteStride'] = stride
        if target:
            v['target'] = target
        views.append(v)
        chunks.append(data)
        size += len(data)
        return len(views) - 1

    old_views = j['bufferViews']
    for ai, a in enumerate(j['accessors']):
        bv = old_views[a['bufferView']]
        nc = _NC[a['type']]
        dt = np.dtype(_NP[a['componentType']])
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        arr = np.frombuffer(bin_, dt, a['count'] * nc, off).reshape(a['count'], nc)
        if ai in normals:
            q = np.zeros((a['count'], 4), np.int8)
            q[:, :3] = np.clip(np.round(arr.astype(np.float64) * 127.0), -127, 127).astype(np.int8)
            a['bufferView'] = put(q.tobytes(), stride=4, target=34962)
            a['componentType'] = 5120
            a['normalized'] = True
            a.pop('min', None)
            a.pop('max', None)
        elif ai in colors:
            f = arr.astype(np.float64)
            if a['componentType'] == 5123:
                f = f / 65535.0
            elif a['componentType'] == 5121:
                f = f / 255.0
            q = np.ones((a['count'], 4), np.float64)
            q[:, :f.shape[1]] = f
            a['bufferView'] = put(np.clip(np.round(q * 255.0), 0, 255).astype(np.uint8).tobytes(), target=34962)
            a['componentType'] = 5121
            a['normalized'] = True
            a['type'] = 'VEC4'
            a.pop('min', None)
            a.pop('max', None)
        else:
            a['bufferView'] = put(arr.tobytes(), target=bv.get('target'))
        a.pop('byteOffset', None)
    for im in j.get('images', []):
        bv = old_views[im['bufferView']]
        im['bufferView'] = put(bin_[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
    pad = (4 - size % 4) % 4
    chunks.append(b'\0' * pad)
    size += pad
    j['bufferViews'] = views
    j['buffers'] = [{'byteLength': size}]
    for key in ('extensionsUsed', 'extensionsRequired'):
        ext = j.setdefault(key, [])
        if 'KHR_mesh_quantization' not in ext:
            ext.append('KHR_mesh_quantization')
    js = json.dumps(j, separators=(',', ':')).encode('utf8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    body = b''.join(chunks)
    out = (struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(body)) + struct.pack('<II', len(js), 0x4E4F534A) + js
           + struct.pack('<II', len(body), 0x004E4942) + body)
    before = os.path.getsize(path)
    with open(path, 'wb') as f:
        f.write(out)
    print('GLB quantized', os.path.basename(path), before, '->', len(out), 'bytes')
    return j
