// Axonometric papercraft room. Reads state, never writes it.
// Units in the scene are feet; the room's floor runs x = 0..W, z = 0..D.
import * as THREE from 'three';
import { zoneMap, pathPolyline, doorSwingCells, rectCells, unkey } from '../rules/grid.js';
import { itemDef, itemName, itemTags } from '../rules/placement.js';

const ALONG = [[1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, 1]];
const NORMAL = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]];

export class RoomView {
  constructor(container, content, { autoRotate = false, spin = 0.003 } = {}) {
    this.content = content;
    this.pal = content.settings.palette;
    this.cf = content.settings.units.cellFt;
    this.wallH = content.settings.units.wallHeightFt;
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.autoRotate = autoRotate;
    this.spin = spin;
    this.yaw = -0.42; this.elev = 0.6; this.extraYaw = 0;
    this.anims = [];
    this.textures = new Map();
    this.snow = null;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    const loop = (t) => { this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.renderer.dispose(); this.container.innerHTML = ''; }

  resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 240;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.fitCamera();
  }

  fitCamera() {
    const span = this.span ?? 14;
    const half = span * (this.data?.showAll ? 0.72 : 0.62);
    const c = this.camera;
    if (this.aspect >= 1) { c.left = -half * this.aspect; c.right = half * this.aspect; c.top = half; c.bottom = -half; }
    else { c.left = -half; c.right = half; c.top = half / this.aspect; c.bottom = -half / this.aspect; }
    c.updateProjectionMatrix();
    this.placeCamera();
  }

  placeCamera() {
    const yaw = this.yaw + this.extraYaw, R = 60;
    this.camera.position.set(Math.sin(yaw) * R * Math.cos(this.elev), Math.sin(this.elev) * R, Math.cos(yaw) * R * Math.cos(this.elev));
    this.camera.lookAt(0, this.wallH * 0.28, 0);
  }

  // data: { room, items, seat, showAll, selected, highlights: {uid: 'pass'|'fail'}, overlay, winter }
  update(data) {
    this.data = data;
    const { room } = data;
    const Wf = room.W * this.cf, Df = room.D * this.cf;
    this.span = Math.max(Wf, Df, this.wallH) * 1.12;
    this.ls = Math.max(1.1, this.span / 9);
    this.fitCamera();
    for (const ch of [...this.pivot.children]) { this.pivot.remove(ch); disposeTree(ch); }
    const g = new THREE.Group();
    g.position.set(-Wf / 2, 0, -Df / 2);
    this.pivot.add(g);
    this.pivot.rotation.y = data.seat * Math.PI / 2;
    this.root = g;
    this.walls = [];
    this.buildFloor(g, room);
    for (let w = 0; w < 4; w++) this.buildWall(g, room, w);
    for (const f of room.fixtures) this.buildFixture(g, room, f);
    this.buildItems(g, room, data.items);
    if (data.winter) this.buildSnow(Wf, Df); else this.snow = null;
  }

  visibility(wall) {
    if (this.data.showAll || this.looking) return 'glass';
    const s = this.data.seat;
    if (wall === s) return 'full';
    if (wall === (s + 2) % 4) return 'hidden';
    return 'stub';
  }

  buildFloor(g, room) {
    const s = this.content.settings, px = 24;
    const cv = document.createElement('canvas');
    cv.width = room.W * px; cv.height = room.D * px;
    const x = cv.getContext('2d');
    const zones = zoneMap(room, s);
    const zc = { Cold: this.pal.zoneCold, Buffer: this.pal.zoneBuffer, Warm: this.pal.zoneWarm };
    for (const [k, z] of zones) { const [i, j] = unkey(k); x.fillStyle = zc[z]; x.fillRect(i * px, j * px, px, px); }
    x.strokeStyle = this.pal.gridMinor; x.lineWidth = 1;
    for (let i = 0; i <= room.W; i++) { x.strokeStyle = i % 2 ? this.pal.gridMinor : this.pal.gridMajor; x.beginPath(); x.moveTo(i * px + 0.5, 0); x.lineTo(i * px + 0.5, cv.height); x.stroke(); }
    for (let j = 0; j <= room.D; j++) { x.strokeStyle = j % 2 ? this.pal.gridMinor : this.pal.gridMajor; x.beginPath(); x.moveTo(0, j * px + 0.5); x.lineTo(cv.width, j * px + 0.5); x.stroke(); }
    // clear path band
    const line = pathPolyline(room);
    x.strokeStyle = 'rgba(30,30,30,0.07)'; x.lineWidth = (s.path.widthFt / this.cf) * px; x.lineCap = 'butt';
    x.beginPath(); line.forEach(([a, b], i) => (i ? x.lineTo(a * px, b * px) : x.moveTo(a * px, b * px))); x.stroke();
    x.setLineDash([8, 8]); x.strokeStyle = 'rgba(30,30,30,0.45)'; x.lineWidth = 1.5;
    x.beginPath(); line.forEach(([a, b], i) => (i ? x.lineTo(a * px, b * px) : x.moveTo(a * px, b * px))); x.stroke();
    // door swings
    x.setLineDash([4, 4]); x.strokeStyle = this.pal.ink; x.lineWidth = 1.2;
    for (const name of ['interior', 'exterior']) {
      const d = room.doors[name];
      const hinge = hingePoint(room, d);
      const start = swingStart(d.wall);
      x.beginPath(); x.arc(hinge[0] * px, hinge[1] * px, d.width * px, start, start + Math.PI / 2); x.stroke();
    }
    x.setLineDash([]);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const Wf = room.W * this.cf, Df = room.D * this.cf;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Wf, Df), new THREE.MeshBasicMaterial({ map: tex }));
    m.rotation.x = -Math.PI / 2; m.position.set(Wf / 2, 0, Df / 2);
    g.add(m);
    g.add(edges(new THREE.BoxGeometry(Wf, 0.08, Df), this.pal.ink, [Wf / 2, -0.04, Df / 2]));
  }

  buildWall(g, room, wall) {
    const vis = this.visibility(wall);
    const len = (wall % 2 === 0 ? room.W : room.D) * this.cf;
    const h = vis === 'full' || vis === 'glass' ? this.wallH : vis === 'stub' ? 1 : 0;
    const origin = [wall === 1 ? room.W * this.cf : 0, 0, wall === 2 ? room.D * this.cf : 0];
    const basis = new THREE.Matrix4().makeBasis(v3(ALONG[wall]), new THREE.Vector3(0, 1, 0), v3(NORMAL[wall]));
    basis.setPosition(...origin);
    const holder = new THREE.Group();
    holder.matrixAutoUpdate = false; holder.matrix.copy(basis);
    const hinge = new THREE.Group();
    holder.add(hinge);
    g.add(holder);
    this.walls.push(hinge);
    if (h === 0) return;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.lineTo(len, 0); shape.lineTo(len, h); shape.lineTo(0, h); shape.lineTo(0, 0);
    const s = this.content.settings;
    const openings = [];
    for (const name of ['interior', 'exterior']) {
      const d = room.doors[name];
      if (d.wall === wall) openings.push({ a: d.offset * this.cf, b: (d.offset + d.width) * this.cf, y0: 0, y1: Math.min(h, s.doors.heightFt), name });
    }
    for (const w of room.windows) {
      if (w.wall === wall && h > s.windows.sillFt) openings.push({ a: w.offset * this.cf, b: (w.offset + w.width) * this.cf, y0: s.windows.sillFt, y1: Math.min(h, s.windows.sillFt + s.windows.heightFt), name: 'window' });
    }
    const outline = [[0, 0, len, 0], [len, 0, len, h], [len, h, 0, h], [0, h, 0, 0]];
    for (const o of openings) {
      const y1 = o.y0 === 0 && o.y1 >= h ? h - 0.05 : o.y1;
      const hole = new THREE.Path();
      hole.moveTo(o.a, o.y0 + (o.y0 === 0 ? 0.01 : 0)); hole.lineTo(o.b, o.y0 + (o.y0 === 0 ? 0.01 : 0)); hole.lineTo(o.b, y1); hole.lineTo(o.a, y1); hole.closePath();
      shape.holes.push(hole);
      outline.push([o.a, o.y0, o.a, y1], [o.a, y1, o.b, y1], [o.b, y1, o.b, o.y0]);
      if (o.y0 > 0) outline.push([o.a, o.y0, o.b, o.y0]);
      if (o.name !== 'window' && h > 3) hinge.add(label(o.name === 'interior' ? 'interior door' : 'exterior door', [(o.a + o.b) / 2, y1 + 0.4 * this.ls, 0.05], 0.32 * this.ls, this.pal.ink));
    }
    const geo = new THREE.ShapeGeometry(shape);
    const mat = new THREE.MeshBasicMaterial({ map: this.gridTexture(), side: THREE.DoubleSide, transparent: true, opacity: vis === 'glass' ? 0.22 : vis === 'full' ? 0.96 : 0.9, depthWrite: vis !== 'glass' });
    hinge.add(new THREE.Mesh(geo, mat));
    const pts = [];
    for (const [a, b, c, d] of outline) pts.push(a, b, 0.02, c, d, 0.02);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    hinge.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: this.pal.ink })));
    if (vis === 'stub') {
      const dl = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, h, 0.03), new THREE.Vector3(len, h, 0.03)]);
      const line = new THREE.Line(dl, new THREE.LineDashedMaterial({ color: this.pal.ink, dashSize: 0.25, gapSize: 0.18 }));
      line.computeLineDistances(); hinge.add(line);
    }
  }

  gridTexture() {
    if (this.textures.has('grid')) return this.textures.get('grid');
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const x = cv.getContext('2d');
    x.fillStyle = this.pal.paper; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = this.pal.gridMinor; x.lineWidth = 1;
    x.beginPath(); x.moveTo(32.5, 0); x.lineTo(32.5, 64); x.moveTo(0, 32.5); x.lineTo(64, 32.5); x.stroke();
    x.strokeStyle = this.pal.gridMajor;
    x.beginPath(); x.moveTo(0.5, 0); x.lineTo(0.5, 64); x.moveTo(0, 0.5); x.lineTo(64, 0.5); x.stroke();
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    this.textures.set('grid', t);
    return t;
  }

  buildFixture(g, room, f) {
    const def = this.content.fixtures[f.fixtureId];
    const cf = this.cf;
    const hidden = f.mount === 'wall' && !['full', 'glass'].includes(this.visibility(f.wall));
    const w = f.rect.w * cf, d = f.rect.d * cf;
    const h = hidden ? 0.25 : def.dims.h;
    const y0 = hidden ? 0 : def.mountHeightFt ?? 0;
    const cx = f.rect.x * cf + w / 2, cz = f.rect.y * cf + d / 2;
    const grp = new THREE.Group();
    grp.position.set(cx, y0, cz);
    const sel = this.data.selected === f.uid;
    const box = new THREE.BoxGeometry(w, h, d);
    const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: hidden ? this.pal.gridMinor : this.pal.paper, transparent: true, opacity: hidden ? 0.5 : 0.82, depthWrite: !hidden }));
    fill.position.y = h / 2; grp.add(fill);
    grp.add(edges(box, sel ? this.pal.accent : this.pal.ink, [0, h / 2, 0], hidden));
    if (!hidden && def.levels && def.kind !== 'workSurface') {
      for (const l of def.levels) grp.add(edges(new THREE.BoxGeometry(w, 0.04, d), this.pal.ink, [0, l.heightFt, 0]));
    }
    if (!hidden) grp.add(label(def.name, [0, h + 0.3 * this.ls, 0], 0.3 * this.ls, this.pal.inkSoft));
    g.add(grp);
  }

  buildItems(g, room, items) {
    const cf = this.cf, s = this.content.settings;
    const hostFill = {};
    for (const [uid, p] of Object.entries(room.placements)) {
      const rec = items[uid];
      if (!rec) continue;
      const def = itemDef(this.content, rec);
      let wallOf = p.mode === 'wall' ? p.wall : -1;
      let host = null;
      if (p.host) { host = room.fixtures.find((f) => f.uid === p.host); if (host?.mount === 'wall') wallOf = host.wall; }
      if (wallOf >= 0 && !['full', 'glass'].includes(this.visibility(wallOf))) continue;
      const rot = p.rot % 2;
      let w = (rot ? def.dims.d : def.dims.w), d = (rot ? def.dims.w : def.dims.d), h = def.dims.h;
      let x, z, y = 0;
      if (p.mode === 'floor' || p.mode === 'overhead' || p.mode === 'wall' || p.mode === 'shelf') {
        // Every placement carries its true plan footprint; shelves add their level's height.
        x = p.rect.x * cf + (p.rect.w * cf) / 2; z = p.rect.y * cf + (p.rect.d * cf) / 2;
        w = p.rect.w * cf; d = p.rect.d * cf;
        if (p.mode === 'overhead') y = Math.max(3.5, this.wallH - h);
        if (p.mode === 'wall') y = p.y ?? Math.max(0.3, s.heights.wallHangTopFt - h);
        if (p.mode === 'shelf' && host) y = (this.content.fixtures[host.fixtureId].levels?.[p.level]?.heightFt ?? 0) + 0.05;
      } else if (host) {
        const hd = this.content.fixtures[host.fixtureId];
        const k = (hostFill[host.uid] = (hostFill[host.uid] ?? 0) + 1) - 1;
        const levels = hd.levels ?? [{ heightFt: 0.3 }];
        const along = host.rect.w >= host.rect.d ? 'x' : 'z';
        const lvl = levels[k % levels.length];
        const slot = Math.floor(k / levels.length);
        const sz = Math.max(def.dims.w, def.dims.d);
        const dep = Math.min(def.dims.w, def.dims.d);
        w = along === 'x' ? sz : dep; d = along === 'x' ? dep : sz;
        if (p.mode === 'container') { w *= 0.6; d *= 0.6; h = Math.min(h, hd.dims.h - 0.4) * 0.6; }
        const start = along === 'x' ? host.rect.x * cf : host.rect.y * cf;
        const pos = start + 0.2 + slot * (sz + 0.1) + sz / 2;
        x = along === 'x' ? pos : host.rect.x * cf + (host.rect.w * cf) / 2;
        z = along === 'z' ? pos : host.rect.y * cf + (host.rect.d * cf) / 2;
        y = p.mode === 'container' ? 0.2 : lvl.heightFt + 0.04;
      }
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      const hl = this.data.highlights?.[uid];
      const sel = this.data.selected === uid;
      const box = new THREE.BoxGeometry(w * 0.96, h, d * 0.96);
      const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({
        color: hl === 'fail' ? this.pal.frost : sel ? this.pal.accent : this.pal.paper,
        transparent: true, opacity: hl === 'fail' ? 0.85 : sel ? 0.28 : 0.55, depthWrite: false,
      }));
      fill.position.y = h / 2; grp.add(fill);
      grp.add(edges(box, sel ? this.pal.accent : this.pal.ink, [0, h / 2, 0], true));
      if (def.art) grp.add(this.artSprite(def.art, Math.min(w, h, 2.2), [0, h / 2, 0]));
      if (p.mode !== 'container') {
        let text = itemName(this.content, rec);
        if (this.data.overlay) text += `  ${itemTags(this.content, rec).map((t) => s.tags[t].icon).join(' ')}`;
        grp.add(label(text, [0, h + 0.3 * this.ls, 0], 0.3 * this.ls, sel ? this.pal.accent : this.pal.ink));
      }
      if (hl) grp.add(label(hl === 'pass' ? '✓' : '❄', [0, h + 0.8 * this.ls, 0], 0.5 * this.ls, hl === 'pass' ? '#2f7a43' : '#3d78b0'));
      if (this.data.justPlaced === uid) this.anims.push({ t0: performance.now(), dur: 260, obj: grp, y });
      g.add(grp);
    }
  }

  artSprite(src, size, pos) {
    let tex = this.textures.get(src);
    if (!tex) { tex = new THREE.TextureLoader().load(src); tex.colorSpace = THREE.SRGBColorSpace; this.textures.set(src, tex); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sp.scale.set(size, size, 1); sp.position.set(...pos);
    return sp;
  }

  buildSnow(Wf, Df) {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * Wf * 2.4; pos[i * 3 + 1] = Math.random() * 16; pos[i * 3 + 2] = (Math.random() - 0.5) * Df * 2.4; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#9fb6c9', size: 3, sizeAttenuation: false }));
    this.pivot.add(this.snow);
  }

  // Walls hinge up from flat, like folding the paper template.
  foldIn() {
    const t0 = performance.now();
    for (const w of this.walls) w.rotation.x = -Math.PI / 2;
    this.anims.push({ t0, dur: 900, fold: true });
  }

  lookAround(ms = 5000) {
    if (this.looking) return;
    this.looking = true;
    this.update(this.data);
    this.anims.push({ t0: performance.now(), dur: ms, look: true });
  }

  frame(t) {
    for (const a of [...this.anims]) {
      const k = Math.min(1, (t - a.t0) / a.dur);
      const e = 1 - Math.pow(1 - k, 3);
      if (a.fold) this.walls.forEach((w, i) => { const kk = Math.min(1, Math.max(0, (t - a.t0 - i * 90) / (a.dur - 270))); w.rotation.x = -Math.PI / 2 * (1 - (1 - Math.pow(1 - kk, 3))); });
      if (a.look) { this.extraYaw = e * Math.PI * 2; this.placeCamera(); }
      if (a.obj) { a.obj.position.y = a.y + (1 - e) * 0.6; a.obj.scale.set(1 + 0.08 * Math.sin(k * Math.PI), 1 - 0.1 * Math.sin(k * Math.PI), 1 + 0.08 * Math.sin(k * Math.PI)); }
      if (k >= 1) {
        this.anims.splice(this.anims.indexOf(a), 1);
        if (a.look) { this.looking = false; this.extraYaw = 0; this.placeCamera(); this.update(this.data); }
        if (a.obj) a.obj.scale.set(1, 1, 1);
      }
    }
    if (this.autoRotate && !this.looking) { this.yaw += this.spin; this.placeCamera(); }
    if (this.snow) {
      const p = this.snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { let y = p.getY(i) - 0.03; if (y < 0) y = 16; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t / 900 + i) * 0.004); }
      p.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);
  }

  snapshot() {
    if (this.snow) this.snow.visible = false;
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/png');
    if (this.snow) this.snow.visible = true;
    return url;
  }
}

function hingePoint(room, d) {
  switch (d.wall) {
    case 0: return [d.offset, 0];
    case 1: return [room.W, d.offset];
    case 2: return [d.offset, room.D];
    default: return [0, d.offset];
  }
}
// Canvas arc start angle so the quarter circle opens into the room from the hinge.
const swingStart = (wall) => [0, Math.PI / 2, -Math.PI / 2, 0][wall];

const v3 = (a) => new THREE.Vector3(...a);

function edges(geo, color, pos, dashed = false) {
  const eg = new THREE.EdgesGeometry(geo);
  const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.16, gapSize: 0.1 }) : new THREE.LineBasicMaterial({ color });
  const l = new THREE.LineSegments(eg, mat);
  if (dashed) l.computeLineDistances();
  l.position.set(...pos);
  return l;
}

function label(text, pos, size, color) {
  const cv = document.createElement('canvas');
  const fs = 40;
  const x = cv.getContext('2d');
  x.font = `500 ${fs}px "IBM Plex Sans", system-ui, sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + 16;
  cv.width = w; cv.height = fs + 14;
  x.font = `500 ${fs}px "IBM Plex Sans", system-ui, sans-serif`;
  x.fillStyle = 'rgba(250,248,243,0.85)'; x.fillRect(0, 0, w, cv.height);
  x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(text, 8, cv.height / 2 + 1);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(size * (w / cv.height), size, 1);
  sp.position.set(...pos);
  sp.renderOrder = 10;
  return sp;
}

function disposeTree(o) {
  o.traverse((c) => {
    c.geometry?.dispose?.();
    if (c.material) { if (c.material.map && c.isSprite && !c.material.map.image?.src) c.material.map.dispose(); c.material.dispose(); }
  });
}
