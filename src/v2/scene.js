// The New Neighbor: a slowly turning papercraft axon of the room. Reads state, never writes it.
// Scene units are feet; the floor runs x = 0..W, z = 0..D (plan y becomes scene z).
import * as THREE from 'three';
import { fixtureBoxes, fixtureRect, freeBox, slotBox, itemDef, levelsOf, wallLen } from './geom.js';

const INK = 0x1e1e1e, PAPER = 0xfaf8f3, ACCENT = 0xe5263f;

export class AxonView {
  constructor(container) {
    this.container = container;
    // Some browsers (often Firefox, on graphics drivers it doesn't trust) can't start WebGL.
    // Without it there's no 3D view, but the plan and wall drawings still work, so say so and go on.
    try { this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); }
    catch { this.off = true; container.innerHTML = '<p class="hint" style="padding:1rem">The 3D view isn\'t available in this browser. The plan and wall drawings work as usual.</p>'; return; }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.yaw = 0.6; this.activeWall = null; this.t0 = performance.now();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.resize();
    const loop = (t) => { this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }

  dispose() { if (this.off) return; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.renderer.dispose(); this.container.innerHTML = ''; }

  resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 260;
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.fit();
  }

  fit() {
    const half = (this.span ?? 14) * 0.62, c = this.camera;
    if (this.aspect >= 1) Object.assign(c, { left: -half * this.aspect, right: half * this.aspect, top: half, bottom: -half });
    else Object.assign(c, { left: -half, right: half, top: half / this.aspect, bottom: -half / this.aspect });
    c.updateProjectionMatrix();
  }

  // Facing a wall means looking at it from inside the room: the camera sits behind the opposite wall.
  static yawFor(wall) { return [0, -Math.PI / 2, Math.PI, Math.PI / 2][wall] + 0.0001; }

  frame(t) {
    const dt = Math.min(50, t - (this.last ?? t)); this.last = t;
    if (this.activeWall == null) this.yaw += dt * 0.00012;
    else {
      // Sway gently around the view of the active wall.
      const target = AxonView.yawFor(this.activeWall) + Math.sin((t - this.t0) * 0.0004) * 0.45;
      let d = target - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 0.004);
    }
    const R = 60, elev = 0.62;
    this.camera.position.set(Math.sin(this.yaw) * R * Math.cos(elev), Math.sin(elev) * R, Math.cos(this.yaw) * R * Math.cos(elev));
    this.camera.lookAt(0, (this.H ?? 8) * 0.3, 0);
    this.renderer.render(this.scene, this.camera);
  }

  setActiveWall(w) { if (w !== this.activeWall) { this.activeWall = w; this.t0 = performance.now(); } }

  update(st, content, nb) {
    if (this.off) return;
    const room = st.room;
    this.H = room.H;
    this.span = Math.max(room.W, room.D, room.H) * 1.25;
    this.fit();
    for (const ch of [...this.pivot.children]) { this.pivot.remove(ch); ch.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
    const g = new THREE.Group();
    g.position.set(-room.W / 2, 0, -room.D / 2);
    this.pivot.add(g);
    // floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(room.W, room.D), new THREE.MeshBasicMaterial({ color: room.insulated ? 0xfbd8ce : 0xd6ebef }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(room.W / 2, 0, room.D / 2);
    g.add(floor);
    const grid = [];
    for (let x = 1; x < room.W; x++) grid.push(x, 0.01, 0, x, 0.01, room.D);
    for (let z = 1; z < room.D; z++) grid.push(0, 0.01, z, room.W, 0.01, z);
    g.add(lines(grid, 0xc9c5bc));
    // walls, with their doors and windows cut out
    for (let w = 0; w < 4; w++) this.wall(g, room, w);
    // fixtures and items
    for (const f of room.fixtures) this.fixture(g, content, f);
    for (const [uid, spot] of Object.entries(st.placed)) {
      if (spot.m === 'in') continue;
      const def = itemDef(st, content, uid);
      let b = freeBox(room, def.dims, spot);
      if (spot.m === 'slot') { const f = room.fixtures.find((x) => x.uid === spot.f); if (f) b = slotBox(content, f, spot.level, spot.along, spot.rot ?? 0, def.dims); }
      if (b) g.add(boxMesh(b, new THREE.Color(nb.categories[def.category].color), { dashed: true, opacity: 0.85 }));
    }
  }

  wall(g, room, w) {
    const L = wallLen(room, w), H = room.H, T = 0.3;
    const active = this.activeWall === w;
    const holes = [
      ...room.doors.filter((d) => d.wall === w).map((d) => ({ a: d.offset, b: d.offset + d.width, lo: 0, hi: 7 })),
      ...room.windows.filter((x) => x.wall === w).map((x) => ({ a: x.offset, b: x.offset + x.width, lo: x.sill, hi: x.sill + x.height })),
    ];
    const cuts = [...new Set([0, L, ...holes.flatMap((h) => [h.a, h.b])])].sort((a, b) => a - b);
    const color = active ? new THREE.Color(0xfbd3cf) : new THREE.Color(room.insulated ? 0xfbd8ce : PAPER);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1];
      const hole = holes.find((h) => h.a <= a + 1e-6 && h.b >= b - 1e-6);
      const parts = hole ? [[0, hole.lo], [hole.hi, H]] : [[0, H]];
      for (const [lo, hi] of parts) {
        if (hi - lo < 0.01) continue;
        let box;
        if (w === 0) box = { x: a, y: -T, w: b - a, d: T };
        else if (w === 2) box = { x: a, y: room.D, w: b - a, d: T };
        else if (w === 1) box = { x: room.W, y: a, w: T, d: b - a };
        else box = { x: -T, y: a, w: T, d: b - a };
        g.add(boxMesh({ ...box, z: lo, h: hi - lo }, color, { opacity: active ? 0.85 : 0.28, edge: active ? ACCENT : INK }));
      }
    }
  }

  fixture(g, content, f) {
    const def = content.fixtures[f.id];
    const r = fixtureRect(content, f);
    if (def.kind === 'shelving' || def.kind === 'rack' || def.kind === 'bootRack') {
      const { h } = def.dims;
      const run = f.rot % 2 === 0;
      const ends = run ? [{ ...r, w: 0.1 }, { ...r, x: r.x + r.w - 0.1, w: 0.1 }] : [{ ...r, d: 0.1 }, { ...r, y: r.y + r.d - 0.1, d: 0.1 }];
      for (const e of ends) g.add(boxMesh({ ...e, z: 0, h }, new THREE.Color(0xffffff)));
      for (const l of levelsOf(content, f)) if (l.heightFt <= h) g.add(boxMesh({ ...r, z: Math.max(0, Math.min(h - 0.08, l.heightFt)), h: 0.08 }, new THREE.Color(0xffffff)));
      return;
    }
    for (const b of fixtureBoxes(content, f)) g.add(boxMesh(b, new THREE.Color(def.kind === 'container' ? 0xf3f7fb : 0xffffff)));
    if (def.kind === 'workSurface' || def.kind === 'seat') {
      const top = fixtureBoxes(content, f)[0];
      for (const [x, y] of [[r.x, r.y], [r.x + r.w - 0.15, r.y], [r.x, r.y + r.d - 0.15], [r.x + r.w - 0.15, r.y + r.d - 0.15]]) g.add(boxMesh({ x, y, w: 0.15, d: 0.15, z: 0, h: top.z }, new THREE.Color(0xffffff)));
    }
  }
}

function lines(arr, color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color }));
}

// A box from plan coordinates {x, y (plan depth), z (height), w, d, h}.
function boxMesh(b, color, { dashed = false, opacity = 1, edge = INK } = {}) {
  const geo = new THREE.BoxGeometry(Math.max(0.02, b.w), Math.max(0.02, b.h), Math.max(0.02, b.d));
  const grp = new THREE.Group();
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
  const eg = new THREE.EdgesGeometry(geo);
  const mat = dashed ? new THREE.LineDashedMaterial({ color: edge, dashSize: 0.18, gapSize: 0.12 }) : new THREE.LineBasicMaterial({ color: edge });
  const ls = new THREE.LineSegments(eg, mat);
  if (dashed) ls.computeLineDistances();
  grp.add(mesh, ls);
  grp.position.set(b.x + b.w / 2, b.z + b.h / 2, b.y + b.d / 2);
  return grp;
}
