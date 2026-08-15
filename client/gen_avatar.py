import struct, zlib, math, os

W = H = 120
cx = cy = W / 2
r = 52
# RGBA buffer
buf = bytearray()
for y in range(H):
    buf.append(0)  # filter type 0
    for x in range(W):
        dx = x - cx + 0.5
        dy = y - cy + 0.5
        if math.sqrt(dx*dx + dy*dy) <= r:
            # blue avatar circle
            buf += bytes((0x5B, 0x8F, 0xF9, 0xFF))
        else:
            buf += bytes((0, 0, 0, 0))

def chunk(typ, data):
    c = typ + data
    return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)

png = b'\x89PNG\r\n\x1a\n'
png += chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 6, 0, 0, 0))
png += chunk(b'IDAT', zlib.compress(bytes(buf), 9))
png += chunk(b'IEND', b'')

out = os.path.join(os.path.dirname(__file__), 'client', 'src', 'static', 'default-avatar.png')
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'wb') as f:
    f.write(png)
print('written', out, len(png), 'bytes')
