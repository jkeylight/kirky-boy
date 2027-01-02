import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { trimShout } from './server-lib/shout.mjs';

const PORT = 5174;
const PUBLIC_DIR = path.join(process.cwd(), 'public', 'scraped');
// Exports render the app's own remotion/ entry, so the default is this app folder.
// Override with REMOTION_DIR only if you keep the render project elsewhere.
const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const REMOTION_DIR = process.env.REMOTION_DIR || APP_DIR;

// ── Render jobs (Phase 7) ──────────────────────────────────────────────────────
// Every export has a job id. The client may choose it (so it can find the job after a page reload);
// otherwise the server makes one. The job's state is in out/jobs/<id>.status.json: running, done or failed.
const JOB_ID_RE = /^\d{10,}-[a-z0-9]{4,12}$/;
const JOBS_DIR = () => path.join(REMOTION_DIR, 'out', 'jobs');
const jobStatusPath = (id) => path.join(JOBS_DIR(), `${id}.status.json`);
// A render that is still "running" after this long is treated as lost (the server restarted or the render died).
const JOB_MAX_MS = 65 * 60 * 1000;

function writeJobStatus(id, status) {
  fs.mkdirSync(JOBS_DIR(), { recursive: true });
  fs.writeFileSync(jobStatusPath(id), JSON.stringify({ jobId: id, ...status }, null, 2));
}

function readJobStatus(id) {
  if (!JOB_ID_RE.test(id)) return { httpStatus: 400, body: { error: 'Invalid job id.' } };
  const f = jobStatusPath(id);
  if (!fs.existsSync(f)) {
    // Jobs from before status files existed: the MP4 name carries the job id, so look for it.
    const outRoot = path.join(REMOTION_DIR, 'out');
    const legacy = fs.existsSync(outRoot) ? fs.readdirSync(outRoot).find((n) => n.startsWith('kirkyboy-') && n.endsWith(`-${id}.mp4`)) : undefined;
    if (legacy) {
      return { httpStatus: 200, body: { jobId: id, state: 'done', outputFile: `out/${legacy}`, note: 'Recorded before job status files existed; the file was found by name.' } };
    }
    return fs.existsSync(path.join(JOBS_DIR(), `${id}.json`))
      ? { httpStatus: 200, body: { jobId: id, state: 'unknown', note: 'The job was started but no status or output file exists. It did not finish, or the server stopped during the render.' } }
      : { httpStatus: 404, body: { error: 'No such job.' } };
  }
  const st = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (st.state === 'running' && Date.now() - st.startedAt > JOB_MAX_MS) {
    return { httpStatus: 200, body: { ...st, state: 'lost', note: 'Still marked running after the time limit; the render did not finish.' } };
  }
  return { httpStatus: 200, body: st };
}

const PRESET_TO_COMP = {
  '16:9': 'Kirkyboy-16x9-Landscape',
  '9:16': 'Kirkyboy-9x16-Reels',
  '4:5': 'Kirkyboy-4x5-IGFeed',
  '1:1': 'Kirkyboy-1x1-Square',
  '3:4': 'Kirkyboy-3x4-Cover',
  '21:9': 'Kirkyboy-21x9-Ultrawide',
};
const DIRECTOR_PRESET_TO_COMP = {
  '16:9': 'Director-16x9',
  '9:16': 'Director-9x16',
  '4:5': 'Director-4x5',
  '1:1': 'Director-1x1',
  '3:4': 'Director-3x4',
  '21:9': 'Director-21x9',
};

function decodeEntities(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html = '') {
  return decodeEntities(html.replace(/<[^>]+>/g, ' '));
}

function resolveUrl(base, raw) {
  if (!raw || raw.startsWith('data:')) return null;
  try {
    const decoded = decodeEntities(raw);
    const full = new URL(decoded, base);
    // Unwrap Next.js image optimizer URLs for direct high-res download
    if (full.pathname.includes('/_next/image') && full.searchParams.get('url')) {
      return new URL(full.searchParams.get('url'), base).href;
    }
    return full.href;
  } catch {
    return null;
  }
}

async function scrapeWebsite(targetUrl) {
  const normalized = targetUrl.startsWith('http') ? targetUrl : `https://${targetUrl}`;
  const parsed = new URL(normalized);
  const host = parsed.hostname.replace(/^www\./, '');
  const safeHost = host.replace(/[^a-z0-9.-]/gi, '_');

  const res = await fetch(parsed.href, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Kirkyboy Asset Fetcher)' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`Site returned HTTP ${res.status}`);
  const html = await res.text();

  // Extract title & meta
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);

  const rawTitle = stripTags(ogTitle?.[1] || titleMatch?.[1] || host);
  const brandName = rawTitle.split(/[—–|·]/)[0].trim().slice(0, 36) || host;
  const headline = stripTags(h1Match?.[1] || ogDesc?.[1] || metaDesc?.[1] || rawTitle).slice(0, 90);
  const shout = trimShout(stripTags(ogDesc?.[1] || metaDesc?.[1] || '').split(/[.!?]/)[0]) || host.toUpperCase();

  // Extract image URLs
  const found = new Set();
  const ogImg = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
  if (ogImg?.[1]) {
    const u = resolveUrl(res.url, ogImg[1]);
    if (u) found.add(u);
  }
  const imgRegex = /<img[^>]+src=["']([^"']+)["']/gi;
  let m;
  while ((m = imgRegex.exec(html)) !== null) {
    const u = resolveUrl(res.url, m[1]);
    if (u && !/\.(svg|ico)(\?|$)/i.test(u) && !u.includes('1x1')) {
      found.add(u);
    }
    if (found.size >= 16) break;
  }

  // Download up to 9 real images into public/scraped/<safeHost>/
  const dir = path.join(PUBLIC_DIR, safeHost);
  fs.mkdirSync(dir, { recursive: true });
  const localImages = [];
  let idx = 0;
  for (const imgUrl of Array.from(found)) {
    if (localImages.length >= 9) break;
    try {
      const ir = await fetch(imgUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!ir.ok) continue;
      const ct = ir.headers.get('content-type') || '';
      if (!ct.startsWith('image/')) continue;
      const buf = Buffer.from(await ir.arrayBuffer());
      if (buf.length < 4000) continue; // skip tiny pixels/icons
      const ext = ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : 'jpg';
      const filename = `img_${++idx}.${ext}`;
      fs.writeFileSync(path.join(dir, filename), buf);
      localImages.push(`/scraped/${safeHost}/${filename}?t=${Date.now()}`);
    } catch {
      // skip unreachable image
    }
  }

  return {
    domain: host,
    url: res.url,
    brandName,
    headline: headline || brandName,
    shout: shout.toUpperCase(),
    images: localImages,
    foundCount: found.size,
  };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && req.url === '/api/scrape') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      try {
        const { url } = JSON.parse(body || '{}');
        if (!url) {
          res.writeHead(400);
          res.end(JSON.stringify({ error: 'Missing url' }));
          return;
        }
        const data = await scrapeWebsite(url);
        res.writeHead(200);
        res.end(JSON.stringify(data));
      } catch (err) {
        res.writeHead(500);
        res.end(JSON.stringify({ error: err?.message || 'Scrape failed' }));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/export') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      const fail = (status, error) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error }));
      };
      try {
        const payload = JSON.parse(body || 'null');
        if (!payload || typeof payload !== 'object' || !payload.template || !payload.copy) {
          return fail(400, 'Export payload must include template and copy. Nothing was rendered.');
        }
        const presetId = payload.presetId || '9:16';
        const comp = payload.directorTimeline ? DIRECTOR_PRESET_TO_COMP[presetId] : PRESET_TO_COMP[presetId];
        if (!comp) return fail(400, `Unknown preset "${presetId}".`);
        if (!fs.existsSync(path.join(REMOTION_DIR, 'remotion', 'index.ts'))) {
          return fail(400, `Remotion entry not found at ${REMOTION_DIR}/remotion/index.ts. Set REMOTION_DIR to the app folder.`);
        }
        const cli = path.join(REMOTION_DIR, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
        if (!fs.existsSync(cli)) {
          return fail(500, 'Remotion CLI is not installed. Run "npm install" in the app folder.');
        }

        // Each export gets its own props file and output file — no shared mutable state.
        const durationSec = payload.directorTimeline
          ? Math.min(60, Math.max(1, Number(payload.durationSec) || 7))
          : Math.min(30, Math.max(5, Number(payload.durationSec) || 7));
        const fps = [24, 30, 60].includes(Number(payload.fps)) ? Number(payload.fps) : 60;
        // The client may send its own job id (Phase 7). It must match the format and not be in use.
        const wanted = typeof payload.jobId === 'string' && JOB_ID_RE.test(payload.jobId) ? payload.jobId : null;
        const jobId = wanted && !fs.existsSync(path.join(JOBS_DIR(), `${wanted}.json`))
          ? wanted
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const outDir = path.join(REMOTION_DIR, 'out');
        const jobsDir = path.join(outDir, 'jobs');
        fs.mkdirSync(jobsDir, { recursive: true });
        const propsFile = path.join(jobsDir, `${jobId}.json`);
        const outFile = path.join(outDir, `kirkyboy-${presetId.replace(':', 'x')}-${jobId}.mp4`);
        fs.writeFileSync(propsFile, JSON.stringify({ ...payload, presetId, durationSec, fps }));
        const outputRel = path.relative(REMOTION_DIR, outFile).split(path.sep).join('/');
        writeJobStatus(jobId, { state: 'running', startedAt: Date.now(), presetId, durationSec, fps, outputFile: outputRel });

        execFile(
          process.execPath,
          [cli, 'render', 'remotion/index.ts', comp, outFile, `--props=${propsFile}`, '--crf=16', '--concurrency=1', '--timeout=300000', '--log=error'],
          // 30 min total: a 5 s / 30 fps render took 7-9 min on the 2-vCPU sandbox.
          // --timeout is per frame (Remotion waits this long for each frame's page to be ready). 120 s
          // failed once under load ("waiting for the page to render the React component"), so it is 300 s.
          { cwd: REMOTION_DIR, timeout: 3600000, maxBuffer: 16 * 1024 * 1024 },
          (err, _stdout, stderr) => {
            if (err || !fs.existsSync(outFile)) {
              console.error(`[export ${jobId}] failed: ${err?.killed ? 'killed after timeout' : err?.message ?? 'no output file'}\n${(stderr || '').slice(-1500)}`);
              const message = (stderr || err?.message || 'Render failed').toString().slice(-2000);
              writeJobStatus(jobId, { state: 'failed', startedAt: null, finishedAt: Date.now(), presetId, error: message });
              res.writeHead(500, { 'Content-Type': 'application/json', 'X-Kirkyboy-Job': jobId });
              return res.end(JSON.stringify({ error: message, jobId }));
            }
            const stat = fs.statSync(outFile);
            writeJobStatus(jobId, { state: 'done', finishedAt: Date.now(), presetId, outputFile: outputRel, bytes: stat.size });
            res.writeHead(200, {
              'Content-Type': 'video/mp4',
              'Content-Length': stat.size,
              'Content-Disposition': `attachment; filename="kirkyboy-${presetId.replace(':', 'x')}.mp4"`,
              'X-Kirkyboy-Job': jobId,
              'X-Kirkyboy-Output': outputRel,
            });
            fs.createReadStream(outFile).pipe(res);
          }
        );
      } catch (err) {
        fail(500, err?.message || 'Export error');
      }
    });
    return;
  }

  // Job status and finished files (Phase 7). Only ids matching JOB_ID_RE are accepted; files are served only from out/.
  const jobMatch = req.method === 'GET' && req.url && req.url.match(/^\/api\/jobs\/([^/?]+)(\/file)?$/);
  if (jobMatch) {
    const id = decodeURIComponent(jobMatch[1]);
    if (!jobMatch[2]) {
      const { httpStatus, body } = readJobStatus(id);
      res.writeHead(httpStatus, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(body));
    }
    const { httpStatus, body } = readJobStatus(id);
    if (httpStatus !== 200 || body.state !== 'done') {
      res.writeHead(httpStatus === 200 ? 409 : httpStatus, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: `Job is ${body.state ?? 'not found'}; no file to download.` }));
    }
    const file = path.resolve(REMOTION_DIR, body.outputFile);
    const outRoot = path.resolve(REMOTION_DIR, 'out');
    if (!file.startsWith(outRoot + path.sep) || !fs.existsSync(file)) {
      res.writeHead(410, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'The rendered file is no longer on the server.' }));
    }
    const stat = fs.statSync(file);
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': stat.size, 'Content-Disposition': `attachment; filename="${path.basename(file)}"` });
    return fs.createReadStream(file).pipe(res);
  }

  if (req.method === 'GET' && req.url === '/api/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Kirkyboy scraper API running on http://0.0.0.0:${PORT}`);
});
