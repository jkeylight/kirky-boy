# Frame measurement for the cut-free clips from verify/anim-cutfree.mjs.
# Decodes each clip to grayscale PNG frames, measures the change between consecutive frames, and reports
# the time windows where the picture changes. Frames 0-119 (0-3.97 s) are the motion window; the end card starts at 80 % (frame 120).
# The `none` clip is the control: static text, so any change there is noise or an end-card effect.
# Run: python3 verify/anim-cutfree-frames.py   (writes verify/results/anim-cutfree-frames.txt)
import subprocess, os, shutil
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
FF = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg'
MOTION_END = 120
clips = ['none', 'neon', 'shake']
lines = []
def log(s=''):
    print(s); lines.push(s) if False else lines.append(s)
stats = {}
for name in clips:
    path = os.path.join(HERE, 'results', f'anim-cutfree-{name}-5s-30fps-1x1.mp4')
    tmp = f'/tmp/kb/cf-{name}'
    shutil.rmtree(tmp, ignore_errors=True); os.makedirs(tmp)
    subprocess.run([FF, '-v', 'error', '-y', '-i', path, '-vf', 'format=gray', os.path.join(tmp, '%03d.png')], check=True)
    files = sorted(f for f in os.listdir(tmp) if f.endswith('.png'))
    frames = np.stack([np.asarray(Image.open(os.path.join(tmp, f)).convert('L'), dtype=np.int16) for f in files])
    d = np.abs(np.diff(frames, axis=0)).mean(axis=(1, 2))   # d[i] = change from frame i to i+1
    luma = frames.mean(axis=(1, 2))
    stats[name] = (frames.shape[0], d, luma)
    motion = d[:MOTION_END - 1]
    moving = np.where(motion > 0.01)[0]
    # group moving frames into runs (seconds)
    runs = []
    if moving.size:
        start = prev = moving[0]
        for x in moving[1:]:
            if x > prev + 2:
                runs.append((start, prev)); start = x
            prev = x
        runs.append((start, prev))
    run_txt = ', '.join(f'{a/30:.2f}-{(b+1)/30:.2f} s' for a, b in runs) or 'none'
    log(f'{name}: {frames.shape[0]} frames, size {frames.shape[2]}x{frames.shape[1]}')
    log(f'  frames 0-{MOTION_END-1} (0-3.97 s): max change {motion.max():.3f}, frames with change > 0.01: {moving.size}')
    log(f'  windows with change: {run_txt}')
    log(f'  mean luma: min {luma[:MOTION_END].min():.2f} max {luma[:MOTION_END].max():.2f} range {luma[:MOTION_END].max()-luma[:MOTION_END].min():.2f}')
    log(f'  end card (frames {MOTION_END}-{frames.shape[0]-1}): max change {d[MOTION_END-1:].max():.3f}')
    log('')
with open(os.path.join(HERE, 'results', 'anim-cutfree-frames.txt'), 'w') as f:
    f.write('\n'.join(lines) + '\n')
