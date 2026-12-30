# Frame-level check for the motion kinds `shake` and `neon` (Phase 6 open item).
# Decodes each 1080x1080, 30 fps, 5 s MP4 to grayscale PNG frames (the bundled ffmpeg has no rawvideo
# or pgm encoder) and measures how much each frame changes.
# Expected: shake moves only in 0–0.6 s and 3.0–3.6 s; neon flickers only in 0–0.6 s and 4.0–4.6 s.
# Run: python3 verify/anim-frames.py   (writes verify/results/anim-frames.txt)
import subprocess, sys, json, os
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
FF = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg'
W = H = 1080
clips = {'compress': 'anim-compress-5s-30fps-1x1.mp4', 'shake': 'anim-shake-5s-30fps-1x1.mp4', 'neon': 'anim-neon-5s-30fps-1x1.mp4'}
out = {}
lines = []
def log(s=''):
    print(s); lines.append(s)
for name, file in clips.items():
    path = os.path.join(HERE, 'results', file)
    tmp = f'/tmp/kb/fr-{name}'
    os.makedirs(tmp, exist_ok=True)
    subprocess.run([FF, '-v', 'error', '-y', '-i', path, '-vf', 'format=gray', os.path.join(tmp, '%03d.png')], check=True)
    files = sorted(f for f in os.listdir(tmp) if f.endswith('.png'))
    frames = np.stack([np.asarray(Image.open(os.path.join(tmp, f)).convert('L'), dtype=np.int16) for f in files])
    n = frames.shape[0]
    # change vs previous frame, mean absolute grey difference
    d = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))
    # mass of bright pixels (text and glow), per frame
    bright = (frames > 200).mean(axis=(1, 2))
    out[name] = {'frames': int(n), 'diff': [round(float(x), 4) for x in d], 'bright': [round(float(x), 5) for x in bright]}
    log(f'{name}: {n} frames')
    log('  change vs previous frame, frames 0-30 : ' + ' '.join(f'{x:.2f}' for x in d[:30]))
    log('  change vs previous frame, frames 30-60: ' + ' '.join(f'{x:.2f}' for x in d[30:60]))
    log('  change vs previous frame, frames 60-90: ' + ' '.join(f'{x:.2f}' for x in d[60:90]))
    log('  change vs previous frame, frames 90-120: ' + ' '.join(f'{x:.2f}' for x in d[90:120]))
    log('  change vs previous frame, frames 120-149: ' + ' '.join(f'{x:.2f}' for x in d[120:149]))
    mid = d[20:85]
    tail = d[25:85]
    log(f'  mean change frames 0-17 (0-0.6 s): {d[0:17].mean():.3f} | frames 20-84 (rest): {mid.mean():.3f} | frames 25-84 max: {tail.max():.3f}')
    log(f'  bright-pixel share frames 0-17 std: {np.std(bright[0:17]):.5f} | frames 20-84 std: {np.std(bright[20:85]):.5f}')
with open(os.path.join(HERE, 'results', 'anim-frames.txt'), 'w') as f:
    f.write('\n'.join(lines) + '\n')
with open(os.path.join(HERE, 'results', 'anim-frames.json'), 'w') as f:
    json.dump(out, f)
