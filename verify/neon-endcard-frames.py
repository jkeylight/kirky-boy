# Frame comparison for verify/neon-endcard.mjs: `neon` vs `none` (control), frame by frame.
# Text box = bright pixels of the control's end card (frame 135, 4.5 s). Reports, per window, how much the
# text box changes between the two clips, and the box's brightness over time.
# Run: python3 verify/neon-endcard-frames.py   (writes verify/results/neon-endcard-frames.txt)
import subprocess, os, shutil, glob
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
FF = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg'
def decode(name):
    d = f'/tmp/kb/nec-{name}'
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    subprocess.run([FF, '-v', 'error', '-y', '-i', os.path.join(HERE, 'results', f'neon-endcard-{name}-5s-30fps-1x1.mp4'), '-vf', 'format=gray', os.path.join(d, '%03d.png')], check=True)
    return sorted(glob.glob(d + '/*.png'))
fn, fe = decode('none'), decode('neon')
ref = np.asarray(Image.open(fn[134]).convert('L'), dtype=np.float32)
ys, xs = np.where(ref > 128)
y0, y1 = max(ys.min() - 20, 0), min(ys.max() + 21, ref.shape[0])
x0, x1 = max(xs.min() - 20, 0), min(xs.max() + 21, ref.shape[1])
lines = [f'frames {len(fn)} / {len(fe)}; text box rows {y0}-{y1}, cols {x0}-{x1} (from the control at 4.5 s)']
rows = []
for i, (a, b) in enumerate(zip(fn, fe)):
    n = np.asarray(Image.open(a).convert('L'), dtype=np.float32)
    e = np.asarray(Image.open(b).convert('L'), dtype=np.float32)
    d = np.abs(e - n)
    rows.append((i, d[y0:y1, x0:x1].mean(), d.mean(), n[y0:y1, x0:x1].mean(), e[y0:y1, x0:x1].mean(), int((n[y0:y1, x0:x1] > 128).sum()), int((e[y0:y1, x0:x1] > 128).sum())))
def window(a, b, label):
    r = [x for x in rows if a <= x[0] < b]
    lines.append(f'{label}: box diff max {max(x[1] for x in r):.3f} mean {np.mean([x[1] for x in r]):.3f} | box luma none {np.mean([x[3] for x in r]):.2f} neon {np.mean([x[4] for x in r]):.2f}')
window(0, 120, 'motion window 0.00-3.97 s')
window(120, 139, 'end card 4.00-4.60 s')
window(139, 150, 'end card 4.63-5.00 s')
lines.append('')
lines.append('frame  t(s)   box diff   box luma none  box luma neon   bright px none  neon')
for x in rows[116:140]:
    lines.append(f'{x[0]:5d}  {x[0]/30:.2f}   {x[1]:8.3f}   {x[3]:9.2f}      {x[4]:9.2f}     {x[5]:9d}  {x[6]:9d}')
out = '\n'.join(lines)
print(out)
open(os.path.join(HERE, 'results', 'neon-endcard-frames.txt'), 'w').write(out + '\n')
