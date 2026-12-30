import init, { Game } from './minibus.js?v=69aa8905f5ba3f87';

const el = (id) => document.getElementById(id);
const scene = el('scene'),
  atlas = el('atlas'),
  mini = el('mini');
const districts = [
  ['Nathan Road', 4565, -3421],
  ['Kennedy Town', 70, 69],
  ['Central', 3360, 300],
  ['Causeway Bay', 6420, 450],
  ['Chai Wan', 11200, 2200],
  ['Aberdeen', 2950, 4000],
  ['Sham Shui Po', 3751, -5197],
  ['Kwun Tong', 10500, -3400],
  ['Sha Tin', 8354, -10708],
  ['Sai Kung', 15900, -11000],
  ['Tai Po', 4700, -18500],
  ['Fanling', 1500, -23300],
  ['Yuen Long', -10400, -17700],
  ['Tuen Mun', -16500, -12000],
  ['Tsing Yi', -2100, -8300],
  ['Tung Chung', -19000, -4000],
  ['Lantau', -14188, 3031],
  ['Cheung Chau', -10900, 8400],
  ['Lamma Island', -500, 9500],
  ['Tseung Kwan O', 13500, -3100],
];
async function unpack(name, signal) {
  const response = await fetch(name, { signal });
  if (!response.ok) throw Error(name + ' ' + response.status);
  return new Uint8Array(
    await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  );
}

// The resident driving network never waits on a scenery request.
function streamer(game, { base, size, tiles }) {
  const root = new URL(base, document.baseURI);
  const available = new Set(Object.keys(tiles)),
    active = new Map();
  return (x, y) => {
    const next = new Set();
    for (let i = Math.floor((x - 1450) / size); i <= Math.floor((x + 1450) / size); i++)
      for (let j = Math.floor((y - 1450) / size); j <= Math.floor((y + 1450) / size); j++) {
        const key = i + '_' + j;
        if (available.has(key)) next.add(key);
      }
    for (const [key, request] of active)
      if (!next.has(key)) {
        request.abort();
        game.remove(key);
        active.delete(key);
      }
    for (const key of next)
      if (!active.has(key)) {
        const request = new AbortController();
        active.set(key, request);
        unpack(new URL(tiles[key], root), request.signal)
          .then((bytes) => {
            if (!request.signal.aborted) game.add(key, bytes);
          })
          .catch((error) => {
            if (request.signal.aborted) return;
            console.warn('Scenery unavailable', key, error);
            setTimeout(() => {
              if (active.get(key) === request) active.delete(key);
            }, 5000);
          });
      }
  };
}

function maps(game) {
  const roads = game.map(),
    run = game.route();
  let zoom = 1,
    cx = -1500,
    cy = -8500,
    scale = 1;
  const point = (x, y) => [cx + (x - atlas.width / 2) / scale, cy + (y - atlas.height / 2) / scale];
  function draw(canvas, x, y, angle) {
    const full = canvas === atlas;
    const ctx = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    const s = full ? scale : 0.48,
      u = full ? cx : x,
      v = full ? cy : y;
    const px = (a) => (a - u) * s + w / 2,
      py = (b) => (b - v) * s + h / 2;
    ctx.fillStyle = '#142331';
    ctx.fillRect(0, 0, w, h);
    const paths = [new Path2D(), new Path2D()];
    for (let i = 0; i < roads.length; i += 5) {
      const a = px(roads[i]),
        b = py(roads[i + 1]);
      if (a < -100 * s || a > w + 100 * s || b < -100 * s || b > h + 100 * s) continue;
      const major = roads[i + 4] <= 2;
      if (full && zoom < 2 && roads[i + 4] > 5) continue;
      const path = paths[+major];
      path.moveTo(a, b);
      path.lineTo(px(roads[i + 2]), py(roads[i + 3]));
    }
    ctx.strokeStyle = '#486174';
    ctx.lineWidth = full ? 0.7 : 3;
    ctx.stroke(paths[0]);
    ctx.strokeStyle = '#a1b1b3';
    ctx.lineWidth = full ? 1.15 : 5;
    ctx.stroke(paths[1]);
    ctx.strokeStyle = '#ffb24c';
    ctx.lineWidth = full ? 2 : 5;
    ctx.beginPath();
    for (let i = 0; i < run.length; i += 2) ctx.lineTo(px(run[i]), py(run[i + 1]));
    ctx.stroke();
    if (full) {
      ctx.font = 'bold 13px system-ui';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff5dc';
      ctx.strokeStyle = '#142331';
      ctx.lineWidth = 4;
      for (const [name, a, b] of districts) {
        if (
          zoom < 2 &&
          [
            'Sham Shui Po',
            'Causeway Bay',
            'Cheung Chau',
            'Central',
            'Tseung Kwan O',
            'Kwun Tong',
          ].includes(name)
        )
          continue;
        ctx.strokeText(name, px(a), py(b) - 7);
        ctx.fillText(name, px(a), py(b) - 7);
      }
    }
    ctx.save();
    ctx.translate(px(x), py(y));
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.fillStyle = '#f24839';
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 3;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  return {
    draw,
    point,
    resize() {
      atlas.width = innerWidth;
      atlas.height = innerHeight;
      scale = zoom * Math.min(innerWidth / 59000, innerHeight / 51500);
    },
    zoom(e) {
      const [x, y] = point(e.clientX, e.clientY);
      zoom = Math.max(1, Math.min(100, zoom * Math.exp(-e.deltaY * 0.002)));
      this.resize();
      cx = zoom === 1 ? -1500 : x - (e.clientX - atlas.width / 2) / scale;
      cy = zoom === 1 ? -8500 : y - (e.clientY - atlas.height / 2) / scale;
    },
  };
}

async function main() {
  const resize = () => {
    const scale = Math.min(devicePixelRatio, 1600 / innerWidth, 1000 / innerHeight);
    scene.width = Math.max(1, Math.round(innerWidth * scale));
    scene.height = Math.max(1, Math.round(innerHeight * scale));
  };
  resize();
  const [roads, terrain, manifest] = await Promise.all([
    unpack('roads.gz'),
    unpack('terrain.gz'),
    fetch('tiles.json').then((r) => r.json()),
    init(),
  ]);
  const game = await Game.create(scene, roads, terrain, new URLSearchParams(location.search).has('gl'));
  const stream = streamer(game, manifest),
    map = maps(game);
  el('backend').textContent = game.webgpu() ? 'WebGPU' : 'WebGL 2';
  const held = new Set(),
    bindings = {
      KeyW: 1,
      ArrowUp: 1,
      KeyS: 2,
      ArrowDown: 2,
      KeyA: 4,
      ArrowLeft: 4,
      KeyD: 8,
      ArrowRight: 8,
      Space: 16,
      ShiftLeft: 32,
      ShiftRight: 32,
    };
  let state = game.frame(0, 0),
    last = 0,
    hud = -Infinity;
  function toggle() {
    held.clear();
    last = 0;
    atlas.hidden = !atlas.hidden;
    el('legend').hidden = atlas.hidden;
    document.body.classList.toggle('open', !atlas.hidden);
    el('map').classList.toggle('active', !atlas.hidden);
    if (!atlas.hidden) {
      map.resize();
      map.draw(atlas, ...state);
    }
  }
  window.onresize = () => {
    resize();
    game.resize(scene.width, scene.height);
    map.resize();
    if (!atlas.hidden) map.draw(atlas, ...state);
  };
  mini.onclick = el('map').onclick = toggle;
  atlas.onwheel = (e) => {
    map.zoom(e);
    map.draw(atlas, ...state);
  };
  atlas.onclick = (e) => {
    game.jump(...map.point(e.clientX, e.clientY));
    toggle();
  };
  el('tour').onclick = () => {
    if (!atlas.hidden) toggle();
    game.tour();
  };
  el('camera').onclick = () => game.camera();
  window.onkeydown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code in bindings) {
      e.preventDefault();
      if (atlas.hidden) held.add(e.code);
    }
    if (e.repeat) return;
    if (e.code === 'KeyM' || (e.code === 'Escape' && !atlas.hidden)) toggle();
    if (e.code === 'KeyC') game.camera();
    if (e.code === 'KeyF') el('tour').click();
    if (e.code === 'KeyR') game.reset();
  };
  window.onkeyup = (e) => held.delete(e.code);
  window.onblur = () => {
    held.clear();
    last = 0;
  };
  function frame(now) {
    if (atlas.hidden) {
      let keys = 0;
      for (const code of held) keys |= bindings[code];
      state = game.frame(last ? (now - last) / 1000 : 0, keys);
      last = now;
      if (now - hud >= 120) {
        const [x, y, a, s, d, tour] = state;
        stream(x, y);
        map.draw(mini, x, y, a);
        hud = now;
        el('number').textContent = Math.round(Math.abs(s) * 3.6);
        el('km').textContent = (d / 1000).toFixed(2) + ' km';
        el('mode').textContent = tour ? 'Auto' : s < 0 ? 'Reverse' : state[7] ? 'Off road' : 'Free';
        el('tour').classList.toggle('active', !!tour);
        const dist = ([, u, v]) => Math.hypot(x - u, y - v);
        const near = districts.reduce((a, b) => (dist(a) < dist(b) ? a : b));
        el('area').textContent = dist(near) < 2500 ? 'Near ' + near[0] : 'Hong Kong';
      }
    }
    requestAnimationFrame(frame);
  }
  frame(performance.now());
  el('loading').hidden = true;
}
main().catch((error) => {
  el('status').textContent = 'Could not start · ' + error;
  console.error(error);
});
