# Analysis for verify/gaps-renders.mjs. Reads verify/results/gaps-renders.json and the MP4s it wrote.
#  1. ffprobe every clip: codec, size, fps, duration, frame count, audio streams.
#  2. Layouts: frame at 2 s per layout; not blank; no two layouts identical; montage for review.
#  3. Ticker: magazine-cover clip, bottom band, horizontal shift between 1 s and 4 s (phase correlation).
# Writes verify/results/gaps-analysis.json and verify/results/gaps-layouts-montage.png.
import json, os, subprocess, shutil
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, 'results')
FF = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffmpeg'
FP = '/home/user/my-hook/node_modules/@remotion/compositor-linux-x64-gnu/ffprobe'
jobs = json.load(open(os.path.join(RES, 'gaps-renders.json')))
out = {'probe': {}, 'layouts': {}, 'ticker': None}

def probe(path):
    j = json.loads(subprocess.check_output([FP, '-v', 'error', '-count_frames', '-show_entries',
        'stream=codec_type,codec_name,width,height,r_frame_rate,nb_read_frames,pix_fmt:format=duration', '-of', 'json', path]))
    v = [s for s in j['streams'] if s['codec_type'] == 'video'][0]
    a = [s for s in j['streams'] if s['codec_type'] == 'audio']
    return {'codec': v['codec_name'], 'pix_fmt': v['pix_fmt'], 'width': v['width'], 'height': v['height'], 'fps': v['r_frame_rate'],
            'frames': int(v['nb_read_frames']), 'duration': float(j['format']['duration']), 'audio_streams': len(a)}

def frame(path, t, dst):
    subprocess.run([FF, '-v', 'error', '-y', '-ss', str(t), '-i', path, '-frames:v', '1', dst], check=True)
    return np.asarray(Image.open(dst).convert('L'), dtype=np.float32)

os.makedirs('/tmp/kb/gaps', exist_ok=True)
for j in jobs:
    if j['status'] != 200 or not j['file']:
        out['probe'][j['name']] = {'error': j['error']}; continue
    p = os.path.join(HERE, '..', j['file'])
    out['probe'][j['name']] = probe(p)

layout_names = [j['name'] for j in jobs if j['group'] == 'layout' and j['status'] == 200]
frames = {}
for n in layout_names:
    p = os.path.join(HERE, '..', f'verify/results/gaps-{n}.mp4')
    f = frame(p, 2.0, f'/tmp/kb/gaps/{n}.png')
    frames[n] = f
    out['layouts'][n] = {'mean_luma': round(float(f.mean()), 2), 'std': round(float(f.std()), 2), 'blank': bool(f.std() < 2.0)}
dup = []
names = list(frames)
for i in range(len(names)):
    for k in range(i + 1, len(names)):
        d = float(np.abs(frames[names[i]] - frames[names[k]]).mean())
        if d < 0.5: dup.append((names[i], names[k], round(d, 3)))
out['layout_identical_pairs'] = dup

tk = [j for j in jobs if j['name'] == 'layout-magazine-cover' and j['status'] == 200]
if tk:
    p = os.path.join(HERE, '..', 'verify/results/gaps-layout-magazine-cover.mp4')
    a = frame(p, 1.0, '/tmp/kb/gaps/tk-a.png'); b = frame(p, 4.0, '/tmp/kb/gaps/tk-b.png')
    H = a.shape[0]
    # ticker band: the rows of the bottom 12 % that change most between the two frames is the moving text
    band = slice(int(H * 0.88), H)
    A = a[band]; B = b[band]
    best = None
    for dx in range(-300, 301):
        s = np.roll(B, dx, axis=1)
        d = float(np.abs(A[:, 300:-300] - s[:, 300:-300]).mean())
        if best is None or d < best[1]: best = (dx, d)
    still = float(np.abs(a[:int(H * 0.6)] - b[:int(H * 0.6)]).mean())
    out['ticker'] = {'band_rows': [int(band.start), H], 'best_shift_px': best[0], 'best_residual': round(best[1], 3),
                     'band_change_no_shift': round(float(np.abs(A - B).mean()), 3), 'upper_area_change_1s_4s': round(still, 3)}

# montage of the 17 layouts for review (6 per row, each 270 px wide)
if frames:
    cols = 6; tile = 270
    rows = (len(names) + cols - 1) // cols
    M = Image.new('L', (cols * tile, rows * (tile + 22)), 0)
    dr = ImageDraw.Draw(M)
    for i, n in enumerate(names):
        im = Image.fromarray(frames[n].astype(np.uint8)).resize((tile, tile))
        x, y = (i % cols) * tile, (i // cols) * (tile + 22)
        M.paste(im, (x, y + 22))
        dr.text((x + 4, y + 5), n.replace('layout-', ''), fill=255)
    M.save(os.path.join(RES, 'gaps-layouts-montage.png'))

json.dump(out, open(os.path.join(RES, 'gaps-analysis.json'), 'w'), indent=2)
print(json.dumps({'probe_count': len(out['probe']), 'layouts': len(out['layouts']), 'identical_pairs': dup, 'ticker': out['ticker']}, indent=1))
