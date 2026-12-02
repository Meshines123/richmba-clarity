# Makes assets/img/wa-qr.svg: a QR code of the WhatsApp community link (config.json -> whatsappCommunity).
# Laptop/PC visitors scan it with their phone after signing up (WhatsApp Web often cannot open community
# invites). Run again whenever the community link changes:   python tools/make-wa-qr.py
# Needs Python with the "qrcode" package (pip install qrcode).
import json, os
import qrcode
import qrcode.image.svg

site = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
link = json.load(open(os.path.join(site, 'config.json'), encoding='utf-8'))['whatsappCommunity']
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, border=2,
                   image_factory=qrcode.image.svg.SvgPathFillImage)
qr.add_data(link)
qr.make(fit=True)
out = os.path.join(site, 'assets', 'img', 'wa-qr.svg')
qr.make_image().save(out)
svg = open(out, encoding='utf-8').read().replace('<svg ', '<svg shape-rendering="crispEdges" ', 1)
# remember which link the picture holds, so the build can warn if the link changes later
open(out, 'w', encoding='utf-8', newline='\n').write(svg.replace('?>', '?>\n<!-- ' + link + ' -->', 1) if '?>' in svg else '<!-- ' + link + ' -->\n' + svg)
print('Saved', out, 'for', link)
