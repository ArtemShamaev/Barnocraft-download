"""Static single-player build for the Yandex Games iframe."""
import base64
import json
import math
import random
import re
import struct
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
def sound(name, variant):
    """Short original mono effects. No recorded PCM is used in this build."""
    rng = random.Random(name + str(variant))
    kind, _, material = name.partition('_')
    pitch = {'glass': 1300, 'stone': 270, 'dirt': 96, 'leaves': 560, 'wood': 190,
             'sand': 380, 'water': 620, 'wool': 110}.get(material, 180)
    pitch, duration, slide, hiss = {
        'sheep': (380,.45,-100,.06), 'zombie': (75,.55,-30,.17),
        'player': (260,.6,-210,.09), 'open': (146,.32,254,.09),
        'click': (660,.064,-195,.025), 'ui': (490,.092,245,.02),
        'pickup': (650,.17,530,.01), 'hurt': (184,.22,-85,.32),
        'arrow': (490,.13,-330,.36), 'bow': (220,.26,-158,.27),
        'explode': (100,.78,-80,.8), 'fuse': (270,.52,100,.88),
        'eat': (130,.19,80,.62), 'hit': (110,.16,-60,.5),
    }.get(kind,(pitch,{'step':.095,'place':.135,'dig':.10}.get(kind,.24),-pitch*.5,
                .65 if material in ('sand','dirt','leaves','water') else .24))
    pitch *= rng.uniform(.91,1.08)
    data = bytearray()
    phase = noise = 0
    for i in range(round(22050*duration)):
        t = i/22050
        u = t/duration
        phase += math.tau*(pitch+slide*u+pitch*.06*math.sin(48*t))/22050
        noise = .48*noise + .52*rng.uniform(-1,1)
        wave = (math.sin(phase)+.26*math.sin(phase*2.03))*(1-hiss)+hiss*noise
        env = min(1,i/64)*(1-u)**2
        data.extend(struct.pack('<h', int(18000*wave*env)))
    return base64.b64encode(data).decode()

html = (root/'play.html').read_text()
html = '\n'.join(line for line in html.splitlines() if not any(
    token in line for token in ('apple-', 'mobile-web-app', 'manifest.webmanifest','js/offline.js','js/mods.js')))
core = '<script src="js/core.js"></script>'
html = html.replace(core, core+'\n<script src="/sdk.js"></script>\n<script src="js/yandex.js"></script>')
files = re.findall(r'<script src="(js/[^"]+)"',html) + ['assets/icon-192.png','js/lib/three.LICENSE']
with ZipFile(root/'Barnocraft-Yandex.zip','w',compression=ZIP_DEFLATED) as archive:
    archive.writestr('index.html',html)
    for name in files:
        path = root/name
        if name == 'js/asm.js':
            texture, events = path.read_text().splitlines()[1:3]
            clips = {event:[sound(event,i) for i in range(2)]
                     for event in json.loads(events.removeprefix('BC.clips=').rstrip(';'))}
            archive.writestr(name, texture+'\nBC.clips='+json.dumps(clips)+';')
        elif name == 'js/assets.js':
            archive.writestr(name,path.read_text().split('BC.BUNDLED_MODS =')[0])
        else:
            archive.write(path,name)
    assert sum(f.file_size for f in archive.infolist()) < 100_000_000
