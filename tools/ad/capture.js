/* Films the real app for the social ad (see README.md).
   Each scene plays one screen with scripted touches and saves, under
   $AD_WORK/frames/<scene>/: JPEG frames from the CDP screencast, the
   app's own WebAudio output (audio.webm), and meta.json with frame
   times and every word clip the app played.

   node tools/ad/capture.js            every scene
   node tools/ad/capture.js bubbles    just the named ones

   tools/store/shots.py reuses these scenes for the store screenshots:
   AD_VIEW=960x540@2 sets the screen for scenes that name no size, and
   AD_STILLS=1 saves a PNG every half second instead of filming.         */
const { chromium } = require('playwright');
const fs = require('fs'), http = require('http'), path = require('path');

const ROOT = path.join(__dirname, '..', '..', 'www');
const WORK = process.env.AD_WORK || '/tmp/ad';
const MIME = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
  webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', json: 'application/json',
  webmanifest: 'application/json', wasm: 'application/wasm' };
// AD_VIEW=<width>x<height>@<scale>: the screen for scenes that name no size
const VIEW = (m => m ? { w: +m[1], h: +m[2], scale: +(m[3] || 1) } : {})(/^(\d+)x(\d+)(?:@([\d.]+))?$/.exec(process.env.AD_VIEW || ''));
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      fs.readFile(path.join(ROOT, p), (e, d) => {
        if (e) { r.writeHead(404); r.end(); return; }
        r.writeHead(200, { 'content-type': MIME[p.split('.').pop()] || 'application/octet-stream' }); r.end(d);
      });
    }).listen(0, () => res(s));
  });
}

/* Runs before the app: the plain (non-seasonal) look, the sound
   settings for this scene, a tap on the app's audio output, a log of
   every clip played, and a soft dot that stands in for a fingertip. */
function pageSetup(o) {
  try {
    localStorage.setItem('toddl-lang', 'en');   // answers the first-launch language question
    localStorage.setItem('toddl-theme', JSON.stringify({ christmas: false, owned: { voice: true } }));
    localStorage.setItem('toddl-settings', JSON.stringify({ sound: true, voice: true, music: o.music }));
  } catch (e) { /* ok */ }
  const log = window.__ad = { plays: [], chunks: [], recEnd: null, mr: null };
  const connect = AudioNode.prototype.connect, taps = new WeakMap();
  AudioNode.prototype.connect = function (dest) {
    if (dest instanceof AudioDestinationNode) {
      let tap = taps.get(dest.context);
      if (!tap) {
        tap = dest.context.createMediaStreamDestination(); taps.set(dest.context, tap);
        const mr = log.mr = new MediaRecorder(tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 });
        mr.ondataavailable = e => log.chunks.push(e.data);
        mr.start(); log.ctx = dest.context; log.c0 = dest.context.currentTime;
      }
      connect.call(this, tap);
    }
    return connect.apply(this, arguments);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    log.plays.push({ src: this.currentSrc || this.src, t: Date.now() });
    return play.call(this);
  };
  if (!o.finger) return;
  document.addEventListener('DOMContentLoaded', () => {
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;left:0;top:0;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;' +
      'background:rgba(255,255,255,.55);border:3px solid rgba(255,255,255,.95);box-shadow:0 3px 14px rgba(60,50,40,.35);' +
      'pointer-events:none;z-index:99999;opacity:0;transition:opacity .25s, scale .12s;will-change:transform';
    document.documentElement.appendChild(f);
    const at = e => { f.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; f.style.opacity = 1; };
    document.addEventListener('mousemove', at, true);
    document.addEventListener('mousedown', e => { at(e); f.style.scale = .78; }, true);
    document.addEventListener('mouseup', () => { f.style.scale = 1; }, true);
    window.__adFingerOff = () => { f.style.opacity = 0; };
  });
}

async function session(o, fn) {
  o = Object.assign({ w: 1000, h: 750, scale: 1 }, VIEW, { music: false, finger: true, gl: false, tries: 1 }, o);
  const stills = !!process.env.AD_STILLS;
  if (stills) o.finger = false;                 // a fingertip frozen mid-move reads as a stray dot
  const srv = await serve();
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'].concat(o.gl ? GL : []) });
  const ctx = await browser.newContext({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.scale,
    serviceWorkers: 'block', permissions: ['microphone'] });
  await ctx.addInitScript(pageSetup, { music: o.music, finger: o.finger });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('pageerror', e.message));
  const url = `http://localhost:${srv.address().port}/`;
  await page.goto(url); await page.waitForTimeout(800);

  const dir = path.join(WORK, 'frames', o.name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const times = [], marks = []; let n = 0, cdp = null, on = false;
  const box = async sel => { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };
  const a = {
    page, dir, box, w: o.w, h: o.h, wait: ms => page.waitForTimeout(ms),
    mark: label => marks.push({ label, t: Date.now() / 1000 }),
    reload: async () => { await page.goto(url); await page.waitForTimeout(800); },
    open: async game => { await page.click(`[data-game=${game}]`, { force: true }); await page.waitForTimeout(600); },
    start: async () => {
      on = true;
      if (stills) {                               // store screenshots: sharp PNGs, a couple a second
        a.shooting = (async () => { while (on) {
          await page.screenshot({ path: path.join(dir, String(n++).padStart(5, '0') + '.png') }).catch(() => {});
          await page.waitForTimeout(450);
        } })();
        return;
      }
      cdp = await ctx.newCDPSession(page);
      cdp.on('Page.screencastFrame', f => {
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
        if (!on) return;
        times.push(f.metadata.timestamp);
        fs.writeFileSync(path.join(dir, String(n++).padStart(5, '0') + '.jpg'), Buffer.from(f.data, 'base64'));
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, everyNthFrame: 1 });
    },
    stop: async () => { on = false; if (stills) await a.shooting; else await cdp.send('Page.stopScreencast'); },
    glide: async (x, y, ms = 450) => {            // move the fingertip without touching
      const from = a.at || { x: x + 120, y: y + 160 }, steps = Math.max(6, Math.round(ms / 25));
      for (let i = 1; i <= steps; i++) { const k = i / steps, e = k * k * (3 - 2 * k);
        await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e); await page.waitForTimeout(ms / steps); }
      a.at = { x, y };
    },
    tap: async (x, y, hold = 90) => { await a.glide(x, y); await page.mouse.down(); await page.waitForTimeout(hold); await page.mouse.up(); },
    tapSel: async (sel, hold) => { const c = await box(sel); await a.tap(c.x, c.y, hold); },
    drag: async (x1, y1, x2, y2, ms = 900) => {
      await a.glide(x1, y1); await page.mouse.down(); await page.waitForTimeout(120);
      await a.glide(x2, y2, ms); await page.waitForTimeout(120); await page.mouse.up();
    },
    path: async (pts, ms) => {                    // trace a list of points with the finger down
      await a.glide(pts[0].x, pts[0].y); await page.mouse.down();
      for (const p of pts) { await page.mouse.move(p.x, p.y); await page.waitForTimeout(ms / pts.length); }
      a.at = pts[pts.length - 1]; await page.mouse.up();
    },
    fingerOff: () => page.evaluate(() => window.__adFingerOff && window.__adFingerOff()),
    parents: async tab => {                       // through the grown-ups gate (press and hold)
      const c = await box('#btn-parents'); await page.mouse.move(c.x, c.y); await page.mouse.down();
      await page.waitForTimeout(2300); await page.mouse.up(); await page.waitForTimeout(600);
      await page.click(`[data-tab=${tab}]`, { force: true }); await page.waitForTimeout(400);
    },
  };
  try { await fn(a); } finally {
    const audio = await page.evaluate(() => new Promise(done => {
      const L = window.__ad; if (!L.mr) return done(null);
      L.mr.onstop = () => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(new Blob(L.chunks)); };
      L.recEnd = Date.now(); L.cEnd = L.ctx.currentTime - L.c0; L.mr.stop();
    })).catch(() => null);
    const L = await page.evaluate(() => ({ plays: window.__ad.plays, recEnd: window.__ad.recEnd, cEnd: window.__ad.cEnd })).catch(() => ({ plays: [] }));
    // Silence is left out of the recording (compose.py puts it back from
    // the timestamps), so place it by the audio clock, counted back from the end.
    if (audio) fs.writeFileSync(path.join(dir, 'audio.webm'), Buffer.from(audio, 'base64'));
    const audioStart = audio ? L.recEnd / 1000 - L.cEnd : null;
    fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ times, marks, audioStart,
      plays: L.plays.map(p => ({ t: p.t / 1000, src: p.src.replace(url, '') })) }));
    await browser.close(); srv.close();
    console.log(o.name, 'frames', n, times.length ? 'seconds ' + (times[times.length - 1] - times[0]).toFixed(1) : '', 'clips', L.plays.length, audio ? 'audio' : 'no audio');
  }
}

const SCENES = {
  // The app's own music-box lullaby, for the soundtrack.
  music: { music: true, finger: false, run: async a => { await a.page.mouse.click(500, 420); await a.wait(48000); } },

  home: { run: async a => { await a.start(); await a.wait(4000); await a.stop(); } },

  // Your voice: Ready -> 3-2-1 -> Recording -> Saved, on a phone-sized screen.
  recorder: { w: 800, h: 600, scale: 1.25, run: async a => {
    await a.parents('voice');
    await a.page.click('#btn-voice-start', { force: true }); await a.wait(900);
    await a.start(); await a.wait(1600);
    a.mark('tap'); await a.tapSel('.studio-rec'); await a.fingerOff();
    await a.page.waitForSelector('.st-stop', { state: 'visible' }); a.mark('recording');
    await a.wait(1900);
    a.mark('stop'); await a.tapSel('.st-stop'); await a.fingerOff();
    await a.page.waitForSelector('.st-next', { state: 'visible' }); a.mark('saved');
    await a.wait(3000); await a.stop();
  } },

  // Pop the dog first, then two more.
  bubbles: { run: async a => {
    const onScreen = () => a.page.evaluate(([w, h]) => [...document.querySelectorAll('#stage-bubbles .bubble:not(.is-popping)')].map(b => {
      const r = b.getBoundingClientRect();
      return { word: b.querySelector('.bubble-content').textContent, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 };
    }).filter(b => b.y - b.r > 20 && b.y + b.r < h - 20 && b.x - b.r > 0 && b.x + b.r < w), [a.w, a.h]);
    for (let i = 0; i < 40; i++) {
      await a.open('bubbles'); await a.wait(1500);
      if ((await onScreen()).some(b => b.word === '\u{1F436}' && b.y > a.h / 3)) break;
      await a.reload();
    }
    await a.start(); await a.wait(1500);
    const dog = (await onScreen()).find(b => b.word === '\u{1F436}');
    a.mark('dog'); await a.tap(dog.x, dog.y - 10); await a.wait(2600);
    for (let i = 0; i < 3; i++) {
      const b = (await onScreen()).filter(b => b.word !== '\u{1F319}').sort((p, q) => q.r - p.r)[0]; if (!b) break;
      await a.tap(b.x, b.y - 8); await a.wait(1300);
    }
    await a.fingerOff(); await a.wait(1200); await a.stop();
  } },

  shapes: { run: async a => {
    await a.open('shapes'); await a.wait(1800);
    const pairs = await a.page.evaluate(() => {
      const mid = e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
      const slots = [...document.querySelectorAll('.shape-slot')].map(s => ({ d: s.querySelector('path').getAttribute('d'), at: mid(s) }));
      return [...document.querySelectorAll('.shape-piece')].map(p => ({ from: mid(p), to: slots.find(s => s.d === p.querySelector('path').getAttribute('d')).at }));
    });
    await a.start(); await a.wait(700);
    for (const p of pairs) { await a.drag(p.from.x, p.from.y, p.to.x, p.to.y, 850); await a.wait(650); }
    await a.fingerOff(); await a.wait(1500); await a.stop();
  } },

  colors: { run: async a => {
    await a.open('colors'); await a.wait(1800);
    const pairs = await a.page.evaluate(() => {
      const mid = e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
      return [...document.querySelectorAll('.color-item')].map(i => ({ from: mid(i), to: mid(document.querySelector('.color-bowl[data-color=' + i.dataset.color + ']')) }));
    });
    await a.start(); await a.wait(700);
    for (const p of pairs) { await a.drag(p.from.x, p.from.y, p.to.x, p.to.y - 30, 850); await a.wait(600); }
    await a.fingerOff(); await a.wait(1500); await a.stop();
  } },

  garden: { run: async a => {
    // each visit moves one season on: step past winter to spring
    await a.open('garden'); await a.wait(1200);
    await a.page.click('#btn-home', { force: true }); await a.wait(1200);
    await a.open('garden'); await a.wait(2500);
    const can = await a.box('.g-can');
    const beds = await a.page.evaluate(() => [...document.querySelectorAll('.g-bed')].map(b => { const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y }; }));
    await a.start(); await a.wait(700);
    await a.glide(can.x, can.y); await a.page.mouse.down(); await a.wait(150);
    for (const b of beds.slice(0, 3)) { await a.glide(b.x - 40, b.y - 190, 900); await a.wait(2600); }
    await a.page.mouse.up(); await a.fingerOff(); await a.wait(1200); await a.stop();
  } },

  // The ad's soundtrack: Twinkle Twinkle played in time on the real
  // piano, start to finish, so the piano shot is in step with the music.
  piano: { run: async a => {
    const BEAT = 600, PHRASE = 7;                // six short notes and a long one per line
    for (let i = 0; i < 60; i++) {
      await a.open('piano'); await a.wait(900);
      if (/Twinkle/.test(await a.page.locator('#stage-piano .song-title').textContent())) break;
      await a.page.click('#btn-home', { force: true }); await a.wait(700);
    }
    // a visit normally moves on after 26 notes; the whole song is 42
    await a.page.evaluate(() => { window.ToddlFlow.next = () => {}; });
    const keys = await a.page.evaluate(() => [...document.querySelectorAll('.piano-key')].map(k => { const r = k.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.72 }; }));
    const steps = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0, 4, 4, 3, 3, 2, 2, 1, 4, 4, 3, 3, 2, 2, 1, 0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0];
    await a.wait(1500); await a.start(); await a.wait(700);
    await a.glide(keys[0].x, keys[0].y);
    const t0 = Date.now() + 300;
    for (let n = 0; n < steps.length; n++) {
      const due = t0 + (Math.floor(n / PHRASE) * (PHRASE + 1) + n % PHRASE) * BEAT, k = keys[steps[n]];
      await a.glide(k.x, k.y, Math.max(60, Math.min(260, due - Date.now() - 60)));
      await a.wait(Math.max(0, due - Date.now()));
      if (n === 0) a.mark('first-note');
      await a.page.mouse.down(); await a.wait(130); await a.page.mouse.up();
    }
    await a.wait(900); await a.fingerOff(); await a.wait(2600); await a.stop();
  } },

  abc: { run: async a => {
    await a.open('abc'); await a.wait(1800);
    const strokes = await a.page.evaluate(() => [...document.querySelectorAll('.abc-fill')].map(p => {
      const m = p.getScreenCTM(), len = p.getTotalLength(), pts = [];
      for (let k = 0; k <= 40; k++) { const q = p.getPointAtLength(len * k / 40); pts.push({ x: q.x * m.a + q.y * m.c + m.e, y: q.x * m.b + q.y * m.d + m.f }); }
      return pts;
    }));
    await a.start(); await a.wait(600);
    for (const s of strokes) { await a.path(s, 1100); await a.wait(350); }
    await a.fingerOff(); await a.wait(2200); await a.stop();
  } },

  // 3D runs at a few frames a second without a GPU: build a little
  // tower, let it settle, and keep the last frames as a still.
  blocks: { gl: true, finger: false, run: async a => {
    await a.open('blocks'); await a.wait(6000);
    for (const i of [0, 1, 2, 3, 0, 3, 1]) { const b = await a.page.locator('.blocks-tray .blocks-shape').nth(i).boundingBox();
      await a.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await a.page.mouse.down(); await a.page.mouse.up(); await a.wait(2500); }
    await a.wait(6000); await a.start(); await a.wait(2500); await a.stop();
  } },
};

(async () => {
  const want = process.argv.slice(2);
  for (const name of Object.keys(SCENES)) {
    if (want.length && !want.includes(name)) continue;
    const { run, ...o } = SCENES[name];
    await session(Object.assign({ name }, o), run);
  }
})();
