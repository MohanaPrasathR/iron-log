# python tools/make-qr.py [url] [out.svg]
# Makes the QR codes for the download page and checks each by reading it back:
#   icons/qr-get.svg for lastset.pages.dev, icons/qr-get-netlify.svg for the Netlify copy and icons/qr-get-vercel.svg for
#   the Vercel copy (get.js picks one)
# Needs opencv-python (pip install opencv-python). Run again if the site's address changes.
import sys
import cv2
import numpy as np

url = sys.argv[1] if len(sys.argv) > 1 else 'https://lastset.pages.dev/get'
out = sys.argv[2] if len(sys.argv) > 2 else 'icons/qr-get.svg'

params = cv2.QRCodeEncoder_Params()
params.correction_level = cv2.QRCodeEncoder_CORRECT_LEVEL_M
params.mode = cv2.QRCodeEncoder_MODE_BYTE
code = cv2.QRCodeEncoder_create(params).encode(url)
dark = code < 128
# trim any border the encoder added, then keep our own 4-module quiet zone
rows, cols = np.where(dark)
dark = dark[rows.min():rows.max() + 1, cols.min():cols.max() + 1]
n = dark.shape[0]
assert dark.shape[0] == dark.shape[1] and (n - 17) % 4 == 0, f'unexpected size {dark.shape}'

q = 4
runs = []
for y in range(n):
    x = 0
    while x < n:
        if dark[y, x]:
            start = x
            while x < n and dark[y, x]:
                x += 1
            runs.append(f'M{start + q} {y + q}h{x - start}v1h-{x - start}z')
        else:
            x += 1
size = n + 2 * q
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" shape-rendering="crispEdges" role="img" '
       f'aria-label="QR code for {url}"><path fill="#fff" d="M0 0h{size}v{size}H0z"/><path fill="#12131c" d="{"".join(runs)}"/></svg>\n')

# read it back from a rendered bitmap before writing the file
scale = 8
img = np.full((size * scale, size * scale), 255, np.uint8)
for y in range(n):
    for x in range(n):
        if dark[y, x]:
            img[(y + q) * scale:(y + q + 1) * scale, (x + q) * scale:(x + q + 1) * scale] = 18
text, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
assert text == url, f'QR check failed: read {text!r}'

with open(out, 'w', encoding='utf-8', newline='\n') as f:
    f.write(svg)
print(f'wrote {out}: {n}x{n} modules, reads back as {text}')
