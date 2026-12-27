// Mide lo que tarda el juego de verdad: arranque, cada pantalla, entrar en partida, cambiar de sala y el coste por fotograma.
//   npm run build && node scripts/medir.mjs [todo|arranque|pantallas|dibujos|partida|bajar|salas|fotograma|corte] [--dist dist] [--veces 3] [--solo Menu,Gacha] [--json salida.json]
// No toca nada de fuera: PokeAPI y los sprites salen de una copia en disco (`.bench/cache`, se baja la primera vez) y todo lo
// demás que no sea esta máquina se corta y se apunta. Con `corte` se comprueba ese corte con datos inventados.
import { chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv.splice(i, 2)[1]; };
const DIST = opt('dist', 'dist');
const TIMES = +opt('veces', 3);
const ONLY = opt('solo', '')?.split(',').filter(Boolean);
const JSON_OUT = opt('json', '');
const CACHE = opt('cache', '.bench/cache');
const what = argv[0] ?? 'todo';
mkdirSync(CACHE, { recursive: true });

// --- La red: como GitHub Pages (gzip y 10 minutos de caché) por una conexión de 10 Mb/s con 40 ms de ida y vuelta ---
const NET = { latency: 40, bytesPerMs: 1250 };
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const packed = new Map();
const server = createServer((req, res) => {
  const p = join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  if (!packed.has(p)) { const b = readFileSync(p); packed.set(p, /\.(html|js|json|css|ttf|webmanifest)$/.test(p) ? [gzipSync(b, { level: 6 }), 'gzip'] : [b, '']); }
  const [body, enc] = packed.get(p);
  res.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': 'max-age=600', ...(enc ? { 'content-encoding': enc } : {}) });
  res.end(body);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const BASE = `http://localhost:${server.address().port}/`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const inflight = new Map();
/** Lo de fuera, de la copia en disco. Vacío: no existe (404). */
function outside(url) {
  const f = join(CACHE, createHash('sha1').update(url).digest('hex'));
  if (existsSync(f)) return Promise.resolve(readFileSync(f));
  if (!inflight.has(url)) inflight.set(url, new Promise((ok) => execFile('curl', ['-sfL', '-m', '25', '--retry', '2', url], { encoding: 'buffer', maxBuffer: 5e7 }, (e, out) => { const b = e ? Buffer.alloc(0) : out; if (!e || e.code === 22) writeFileSync(f, b); ok(b); })));
  return inflight.get(url);
}

const blocked = [];
let seen = [];
/** Página limpia. `closed`: fuera cortado por nombre (con las rutas de Playwright el navegador no usa su caché). `local`: guardado en el navegador (sin Firebase); `storage`: lo que ya tenía guardado. */
async function open({ local = true, storage = {}, w = 1366, h = 768, ctxFrom, closed = false } = {}) {
  const browser = ctxFrom?.browser ?? await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', ...(closed ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] : [])] });
  const ctx = ctxFrom?.ctx ?? await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  page.on('console', (m) => m.type() === 'error' && !/404|ERR_FAILED|ERR_BLOCKED|ERR_NAME_NOT_RESOLVED/.test(m.text()) && errors.push(m.text()));
  await page.addInitScript(([local, s]) => {
    // El mismo azar en todas las medidas
    let a = 20261226;
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    performance.setResourceTimingBufferSize(5000);
    if (local) localStorage.setItem('pokeisaac.dev.local', '1');
    for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]);
  }, [local, storage]);
  const cors = { 'access-control-allow-origin': '*' };
  if (!closed) await page.route('**/*', async (r) => {
    const url = r.request().url();
    if (url.startsWith(BASE) || /^(data|blob):/.test(url)) return r.continue();
    const { hostname, pathname } = new URL(url);
    const api = hostname === 'pokeapi.co';
    if (r.request().method() !== 'GET' || (!api && hostname !== 'raw.githubusercontent.com')) { blocked.push(`${r.request().method()} ${url.slice(0, 120)}`); return r.abort(); }
    const b = await outside(api ? `https://raw.githubusercontent.com/PokeAPI/api-data/master/data${pathname.replace(/\/$/, '')}/index.json` : url);
    const body = api ? Buffer.from(b.toString().replaceAll('"/api/v2/', '"https://pokeapi.co/api/v2/')) : b;
    seen.push([url, b.length]);
    await sleep(NET.latency + b.length / NET.bytesPerMs);
    if (!b.length) return r.fulfill({ status: 404, body: '', headers: cors }).catch(() => undefined);
    await r.fulfill({ status: 200, contentType: api ? 'application/json' : url.endsWith('.png') ? 'image/png' : url.endsWith('.xml') ? 'text/xml' : 'audio/ogg', headers: { ...cors, 'cache-control': 'max-age=300' }, body }).catch(() => undefined);
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: NET.latency, downloadThroughput: NET.bytesPerMs * 1000, uploadThroughput: NET.bytesPerMs * 500 });
  const net = { bytes: 0, js: 0, n: 0 };
  const kind = new Map();
  cdp.on('Network.responseReceived', (e) => kind.set(e.requestId, e.response));
  cdp.on('Network.loadingFinished', (e) => { const x = kind.get(e.requestId); if (!x?.url.startsWith(BASE) || x.fromDiskCache || !e.encodedDataLength) return; net.n++; net.bytes += e.encodedDataLength; if (/\.js$/.test(x.url)) net.js += e.encodedDataLength; });
  return { browser, ctx, page, cdp, net, errors };
}
const median = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const mid = (rows) => Object.fromEntries(Object.keys(rows[0]).map((k) => [k, typeof rows[0][k] === 'number' ? Math.round(median(rows.map((r) => r[k])) * 10) / 10 : rows[0][k]]));

/** Espera a que la escena esté creada y pintada; luego, a que no quede nada cargando. */
const enter = (page, key, data) => page.evaluate(async ([key, data]) => {
  const g = window.__POKEISAAC__;
  g.scene.getScenes(true).forEach((s) => s.scene.key !== 'PadLegend' && g.scene.stop(s.scene.key));
  await new Promise((r) => setTimeout(r, 120));
  let block = 0, worst = 0, a = 0;
  const on = () => (a = performance.now()), off = () => { const d = performance.now() - a; worst = Math.max(worst, d); if (d > 50) block += d - 50; };
  g.events.on('prestep', on); g.events.on('postrender', off);
  const t0 = performance.now();
  g.scene.start(key, data ?? undefined);
  const ready = () => { const s = g.scene.getScene(key); return s?.sys.settings.status === 5 && (key !== 'TowerDefense' || s.ready) && (key !== 'Game' || s.player?.active); };
  await new Promise((ok) => { const f = () => { if (!ready()) return; g.events.off('postrender', f); ok(); }; g.events.on('postrender', f); });
  const visible = performance.now() - t0;
  // Completa: nada cargando durante 250 ms seguidos
  let last = performance.now(); const t1 = last;
  while (performance.now() - last < 250 && performance.now() - t1 < 15000) {
    await new Promise((r) => setTimeout(r, 25));
    const busy = g.scene.getScenes(true).some((s) => s.load?.isLoading()) || performance.getEntriesByType('resource').some((e) => e.responseEnd > last && e.responseEnd <= performance.now());
    if (busy) last = performance.now();
  }
  g.events.off('prestep', on); g.events.off('postrender', off);
  return { visible_ms: visible, completa_ms: last - t0, atasco_ms: worst, bloqueo_ms: block };
}, [key, data ?? null]);
const boot = async (o) => { await o.page.goto(BASE); await o.page.waitForFunction(() => window.__POKEISAAC__?.scene.getScenes(true).length > 0, null, { timeout: 60000 }); await o.page.waitForTimeout(400); };

const IDS = [1, 4, 7, 6, 9, 25, 133, 150, 94, 143, 131, 248, 445, 384, 249, 197, 59, 65, 68, 130, 149, 212, 282, 448];
const SAVE = { 'pokeisaac.unlocked': JSON.stringify({ v: 2, ids: IDS }), 'pokeisaac.tickets': '500', 'pokeisaac.coins': '1850', 'pokeisaac.candies': '12', 'pokeisaac.tutorial': JSON.stringify({ seen: [], off: true, practice: ['normal', 'towerdef'] }) };
const SCREENS = [['Menu'], ['Mode'], ['Slots', { mode: 'normal' }], ['Starter', { slot: 0, mode: 'normal' }], ['Gacha'], ['Pokedex'], ['Upgrades'], ['Missions'], ['Garden'], ['RunDex'], ['History'], ['Settings'], ['Controls'], ['Keys'], ['Account'], ['Legal'], ['SynergyBook'], ['TowerDefenseMenu'], ['TowerDefense', { mapIdx: 0, level: 1, tutorial: false }], ['Game', { starterId: 6, slot: 0, mode: 'normal', difficulty: 'normal' }]];
const out = {};
const table = (name, rows) => { out[name] = rows; console.log(`\n## ${name}`); console.table(rows); };

const TESTS = {
  /** Abrir la web por primera vez y volver a abrirla (con la caché del navegador). */
  async arranque() {
    const rows = {};
    for (const [name, local, again] of [['primera visita', false, false], ['segunda visita', false, true]]) {
      const l = [];
      for (let k = 0; k < TIMES; k++) {
        let o = await open({ local, closed: true });
        if (again) { await boot(o); await o.page.waitForTimeout(1500); await o.page.close(); o = await open({ local, closed: true, ctxFrom: o }); }
        await o.page.goto(BASE, { waitUntil: 'commit' });
        await o.page.waitForFunction(() => window.__POKEISAAC__?.scene.getScene('Title')?.sys.settings.status === 5, null, { timeout: 60000, polling: 20 });
        const paint = await o.page.evaluate(() => new Promise((r) => window.__POKEISAAC__.events.once('postrender', () => r(performance.now()))));
        const m = Object.fromEntries((await o.cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
        l.push({ titulo_ms: paint, descargado_KB: o.net.bytes / 1024, js_KB: o.net.js / 1024, ficheros: o.net.n, cpu_ms: m.TaskDuration * 1000, script_ms: m.ScriptDuration * 1000 });
        if (o.errors.length) console.log('  errores:', o.errors.slice(0, 2));
        await o.browser.close();
      }
      rows[name] = mid(l);
    }
    table('arranque', rows);
  },
  /** Cada pantalla: la primera vez que se abre (página recién cargada) y la segunda. */
  async pantallas() {
    const rows = {};
    for (const [key, data] of SCREENS.filter(([k]) => !ONLY.length || ONLY.includes(k))) {
      const l = [];
      for (let k = 0; k < TIMES; k++) {
        const o = await open({ storage: SAVE });
        await boot(o); await o.page.waitForTimeout(600); seen = [];
        const a = await enter(o.page, key, data); const n = seen.length, kb = seen.reduce((s, x) => s + x[1], 0) / 1024;
        const b = await enter(o.page, key, data);
        l.push({ ...a, peticiones: n, red_KB: kb, otra_vez_ms: b.visible_ms, otra_atasco_ms: b.atasco_ms });
        if (o.errors.length) console.log(`  errores en ${key}:`, o.errors.slice(0, 2));
        await o.browser.close();
      }
      rows[key] = mid(l); console.log(key, JSON.stringify(rows[key]));
    }
    table('pantallas', rows);
  },
  /** Desde que se abre la pantalla hasta que está puesto el último de sus Pokémon (`pantallas` no lo ve si llegan en dos tandas). */
  async dibujos() {
    const MONS = { Menu: '^starter-\\d+-', Starter: '^starter-\\d+-', Gacha: '^starter-\\d+-', Pokedex: '^dex-\\d+$', Upgrades: '^starter-\\d+-' };
    const rows = {};
    for (const [key, data] of SCREENS.filter(([k]) => MONS[k] && (!ONLY.length || ONLY.includes(k)))) {
      const l = [];
      for (let k = 0; k < TIMES; k++) {
        const o = await open({ storage: SAVE });
        await boot(o); await o.page.waitForTimeout(3600);
        l.push(await o.page.evaluate(async ([key, data, mons]) => {
          const g = window.__POKEISAAC__, is = new RegExp(mons), wait = (ms) => new Promise((r) => setTimeout(r, ms));
          g.scene.getScenes(true).forEach((s) => s.scene.key !== 'PadLegend' && g.scene.stop(s.scene.key)); await wait(120);
          let last = 0, n = 0; const t0 = performance.now(); g.textures.on('addtexture', (t) => { if (is.test(t)) { last = performance.now() - t0; n++; } });
          g.scene.start(key, data ?? undefined); await wait(4000);
          return { ultimo_ms: last, dibujos: n };
        }, [key, data ?? null, MONS[key]]));
        await o.browser.close();
      }
      rows[key] = mid(l);
    }
    table('dibujos', rows);
  },
  /** Bajar por la trampilla: desde que se pisa hasta que se puede andar por el piso siguiente (la caída incluida). */
  async bajar() {
    const l = [];
    for (let k = 0; k < TIMES; k++) {
      const o = await open({ storage: SAVE });
      await boot(o); await enter(o.page, 'Game', { starterId: 6, slot: 0, mode: 'normal', difficulty: 'normal', seed: 977 }); await o.page.waitForTimeout(2500);
      l.push(await o.page.evaluate(async () => {
        const g = window.__POKEISAAC__, s = g.scene.getScene('Game'), r = {};
        for (const piso of [2, 3, 4]) {
          if (g.scene.isActive('FloorIntro')) g.scene.stop('FloorIntro');
          if (g.scene.isPaused('Game')) g.scene.resume('Game');
          s.invulnUntil = Infinity; await new Promise((q) => setTimeout(q, 600));
          s.trapdoor = { x: s.player.x, y: s.player.y, armed: false }; const t0 = performance.now(); s.descendBy(null);
          await new Promise((ok) => { const f = () => { const now = g.scene.getScene('Game'); if (now.floorNum !== piso || now.transitioning || !now.player?.active) return; g.events.off('postrender', f); ok(); }; g.events.on('postrender', f); });
          r[`piso_${piso}_ms`] = performance.now() - t0;
        }
        return r;
      }));
      if (o.errors.length) console.log('  errores:', o.errors.slice(0, 2)); await o.browser.close();
    }
    table('bajar', { 'bajar de piso': mid(l) });
  },
  /** Entrar en cada sala de un piso: lo que se para el juego. */
  async salas() {
    const l = [];
    for (let k = 0; k < TIMES; k++) {
      const o = await open({ storage: SAVE });
      await boot(o); await enter(o.page, 'Game', { starterId: 6, slot: 0, mode: 'normal', difficulty: 'normal', seed: 977 }); await o.page.waitForTimeout(2500);
      const r = await o.page.evaluate(async () => {
        const g = window.__POKEISAAC__, s = g.scene.getScene('Game'); const all = [];
        for (const k of ['FloorIntro']) if (g.scene.isActive(k)) g.scene.stop(k);
        if (g.scene.isPaused('Game')) g.scene.resume('Game');
        s.invulnUntil = Infinity;
        for (const room of s.floor.rooms.filter((q) => q.kind !== 'boss').slice(0, 10)) {
          let a = 0, worst = 0, sum = 0; const on = () => (a = performance.now()), off = () => { const d = performance.now() - a; worst = Math.max(worst, d); sum += d; };
          g.events.on('prestep', on); g.events.on('postrender', off);
          const i = s.interior(room); s.player.body.reset((i.x0 + i.x1) / 2, i.y1 - 90); s.showRooms([room.id]); const t = performance.now(); s.enterRoom(room); const call = performance.now() - t;
          await new Promise((q) => setTimeout(q, 700)); g.events.off('prestep', on); g.events.off('postrender', off); s.enemies.clear(true, true); s.cleared.add(room.id);
          all.push([call, Math.max(worst, call)]);
        }
        const m = (l) => l.sort((p, q) => p - q)[Math.floor(l.length / 2)];
        return { entrar_ms: m(all.map((q) => q[0])), atasco_ms: m(all.map((q) => q[1])), peor_ms: Math.max(...all.map((q) => q[1])), objetos: s.children.list.length };
      });
      l.push(r); if (o.errors.length) console.log('  errores:', o.errors.slice(0, 2)); await o.browser.close();
    }
    table('salas', { 'entrar en una sala': mid(l) });
  },
  /** Trabajo de cada fotograma con 30 enemigos y disparando, y en la Defensa con la oleada en marcha. */
  async fotograma() {
    const rows = {};
    const sample = (page, ms) => page.evaluate(async (ms) => {
      const g = window.__POKEISAAC__, gl = g.renderer.gl; let draws = 0; const d0 = gl.drawArrays.bind(gl), d1 = gl.drawElements.bind(gl);
      gl.drawArrays = (...a) => { draws++; d0(...a); }; gl.drawElements = (...a) => { draws++; d1(...a); };
      const up = [], re = []; let a = 0, b = 0; g.events.on('prestep', () => (a = performance.now())); g.events.on('prerender', () => { b = performance.now(); up.push(b - a); }); g.events.on('postrender', () => re.push(performance.now() - b));
      await new Promise((x) => setTimeout(x, ms)); const q = (l, f) => l.sort((p, z) => p - z)[Math.floor(l.length * f)];
      return { logica_ms: q(up, 0.5), logica_p95: q(up, 0.95), pintar_ms: q(re, 0.5), pintar_p95: q(re, 0.95), dibujos: draws / re.length, fotogramas_s: re.length / (ms / 1000) };
    }, ms);
    const cases = { 'partida, 30 enemigos': async (o) => {
      await enter(o.page, 'Game', { starterId: 6, slot: 0, mode: 'normal', difficulty: 'normal', seed: 977 }); await o.page.waitForTimeout(2500);
      await o.page.evaluate(() => { const g = window.__POKEISAAC__, s = g.scene.getScene('Game'); if (g.scene.isActive('FloorIntro')) g.scene.stop('FloorIntro'); if (g.scene.isPaused('Game')) g.scene.resume('Game'); s.invulnUntil = Infinity; s.spawnEnemies(30); });
      await o.page.keyboard.down('ArrowRight'); await o.page.waitForTimeout(2500);
    }, 'defensa, oleada': async (o) => {
      await enter(o.page, 'TowerDefense', { mapIdx: 0, level: 5, tutorial: false }); await o.page.waitForTimeout(800);
      await o.page.evaluate(() => { const s = window.__POKEISAAC__.scene.getScene('TowerDefense'), td = s.td; let n = 0; for (const c of s.freeCells.slice().sort((a, b) => Math.hypot(a.x - 9, a.y - 5) - Math.hypot(b.x - 9, b.y - 5))) { if (n >= 10) break; td.money = 99999; if (td.place(n % 6, c.x, c.y)) n++; } td.callNextWave(); }); await o.page.waitForTimeout(3000);
    }, 'menú': async (o) => { await enter(o.page, 'Menu'); await o.page.waitForTimeout(1500); } };
    for (const [name, prep] of Object.entries(cases)) {
      const l = [];
      for (let k = 0; k < TIMES; k++) { const o = await open({ storage: SAVE, w: 1920, h: 1080 }); await boot(o); await prep(o); l.push(await sample(o.page, 6000)); if (o.errors.length) console.log('  errores:', o.errors.slice(0, 2)); await o.browser.close(); }
      rows[name] = mid(l); console.log(name, JSON.stringify(rows[name]));
    }
    table('fotograma', rows);
  },
  /** ¿De verdad no sale nada? Se intenta escribir en Firebase y mandar datos fuera, con datos inventados. */
  async corte() {
    const o = await open(); await boot(o); blocked.length = 0;
    const r = await o.page.evaluate(async () => {
      const tryit = async (url, init) => { try { const x = await fetch(url, init); return `SALIÓ (${x.status})`; } catch (e) { return `cortado: ${e.message}`; } };
      return {
        'escribir en Firestore': await tryit('https://firestore.googleapis.com/v1/projects/inventado/databases/(default)/documents/users/inventado?key=x', { method: 'PATCH', body: JSON.stringify({ fields: { data: { stringValue: 'inventado' } } }) }),
        'crear una cuenta': await tryit('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=x', { method: 'POST', body: JSON.stringify({ email: 'nadie@example.com', password: 'inventada' }) }),
        'mandar datos a PokeAPI': await tryit('https://pokeapi.co/api/v2/pokemon/1', { method: 'POST', body: 'x' }),
        'leer una web cualquiera': await tryit('https://example.com/'),
      };
    });
    console.table(r); console.log('Peticiones cortadas:', blocked); await o.browser.close();
    if (Object.values(r).some((x) => x.startsWith('SALIÓ'))) process.exitCode = 1;
  },
};
TESTS.partida = async () => { ONLY.push('Game', 'TowerDefense'); await TESTS.pantallas(); };
for (const t of what === 'todo' ? ['arranque', 'pantallas', 'dibujos', 'bajar', 'salas', 'fotograma'] : what.split(',')) await TESTS[t]();
const odd = [...new Set(blocked)];
if (what !== 'corte' && odd.length) console.log('\nCortado (no ha salido):', odd.slice(0, 10));
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
server.close();
