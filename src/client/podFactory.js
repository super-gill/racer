import { EXTRA_GAP } from '../shared/podShape.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARTS, BASE_PARTS, applyParts } from '../shared/parts.js';
import { ventLayout, cutVents, buildVents } from './vents.js';
import { paintAdverts } from './adverts.js';
import { dressLegend } from './legendBodies.js';
import { DRESS_MATERIALS, Kit } from './podKit.js';
import { dressEngine, hiddenBy } from './engineDress.js';
import { makerBody, fittingsOf } from './makerBodies.js';
import { looksOf, engineLooks } from '../shared/makerLooks.js';
import { isStripped } from '../shared/roadMachines.js';
import { ROAD_MAKERS, cowled } from '../shared/roadRange.js';
import { NOZZLES, CASINGS } from './fittings.js';

/* ===========================================================================
   2. POD FACTORY
   buildPod(spec, options) returns a Three.js group plus handles for animation.
   Used by both the Pod Workshop and the game.
   Pod-local space: +X forward, +Z right, +Y up.
   =========================================================================== */

export const PodFactory = (() => {
  const additive = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false });
  /** Beads in an afterburner's flame. */
  const SHOCK_DIAMONDS = 4;
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.12 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2724, metalness: 0.7, roughness: 0.45 });
  const intakeDark = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, metalness: 0.3, roughness: 0.8, side: THREE.DoubleSide });
  const coneMetal = new THREE.MeshStandardMaterial({ color: 0x8d8b84, metalness: 0.75, roughness: 0.35 });
  const glass =new THREE.MeshStandardMaterial({ color: 0x14232c, metalness: 0.9, roughness: 0.08 });
  const cable = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.6 });
  // Air brake petals: bare metal outside, painted warning red inside (only seen when they open).
  const brakeInner = new THREE.MeshStandardMaterial({ color: 0xc8281e, metalness: 0.2, roughness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9963a, metalness: 0.9, roughness: 0.25, side: THREE.DoubleSide });
  const pipeMetal = new THREE.MeshStandardMaterial({ color: 0x8d8b84, metalness: 0.75, roughness: 0.35, side: THREE.DoubleSide });   // open pipes: seen from inside too
  const UP = new THREE.Vector3(0, 1, 0);
  // Air brake styles, one per maker (parts.js): see buildEngine.
  const garrisonPlate = new THREE.MeshStandardMaterial({ color: 0x5b5e48, metalness: 0.5, roughness: 0.6 });
  const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xd9a21b, metalness: 0.3, roughness: 0.5 });
  const hazardBlack = new THREE.MeshStandardMaterial({ color: 0x1a1814, metalness: 0.2, roughness: 0.7 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x8a4b2a, metalness: 0.4, roughness: 0.8 });
  const shipPlate = new THREE.MeshStandardMaterial({ color: 0x27506e, metalness: 0.4, roughness: 0.6 });
  const maroon = new THREE.MeshStandardMaterial({ color: 0x5a1622, metalness: 0.2, roughness: 0.4 });
  const carbon = new THREE.MeshStandardMaterial({ color: 0x1d1f22, metalness: 0.5, roughness: 0.35 });
  const signal = new THREE.MeshStandardMaterial({ color: 0x59f0ff, metalness: 0.1, roughness: 0.4 });
  /*
   * Where the plates sit round one engine: [angle, length as a fraction of the engine's length, width as a
   * fraction of its radius, thickness, outside, inside]. Angles are in degrees from the top of the engine
   * towards its outer side (90 = straight out, away from the other engine), so the two engines always mirror.
   */
  const AIR_BRAKE_STYLES = {
    petals: [30, 90, 150, 210, 270, 330].map((a) => [a, 0.17, 0.85, 0.05, coneMetal, brakeInner]),   // Vellani: six short petals all round
    slab: [[90, 0.34, 1.5, 0.1, garrisonPlate, brakeInner]],                                         // Garrison: one big plate each,  -O-O-
    clamshell: [45, 135].map((a) => [a, 0.29, 1.25, 0.14, hazardYellow, hazardBlack]),               // Deepcut: a pair of doors each,  >O-O<
    doors: [[0, 0.17, 0.75, 0.06, coneMetal, brakeInner], [45, 0.21, 0.6, 0.08, rust, null],
      [90, 0.15, 0.8, 0.05, darkMetal, brakeInner], [135, 0.2, 0.65, 0.07, rust, null]],             // Backyard: odd panels fanned round the outside
    anchor: [68, 112].map((a) => [a, 0.36, 0.8, 0.13, shipPlate, brakeInner]),                       // Shipyard: two long plates off a rudder
    speed: [[90, 0.24, 1.15, 0.04, coneMetal, brakeInner], [180, 0.2, 0.9, 0.04, coneMetal, brakeInner]],   // Airfield: thin ones, outside and below
    fan: [44, 67, 90, 113, 136].map((a) => [a, 0.26, 0.36, 0.05, chrome, maroon]),                   // Coachbuilder: narrow blades that spread like a fan
    vane: [50, 90, 130].map((a) => [a, 0.33, 0.42, 0.03, carbon, signal]),                           // Lab: slivers, lit inside
    none: [],
  };

  /**
   * One air brake plate on its hinge, on an engine or drum lying along X. side: -1 left engine, 1 right.
   * around: the group to place along the engine; hinge: turn its rotation.z to -open * AIR_BRAKE_SWING.
   */
  function airBrakePlate([degrees, , , thick, outside, inside], side, radius, length, width) {
    const around = new THREE.Group(), hinge = new THREE.Group();
    around.rotation.x = side * THREE.MathUtils.degToRad(degrees);
    hinge.position.y = radius;
    hinge.add(new THREE.Mesh(new THREE.BoxGeometry(length, thick, width).translate(-length / 2, thick / 2, 0), outside));
    if (inside) hinge.add(new THREE.Mesh(new THREE.BoxGeometry(length * 0.92, 0.02, width * 0.86).translate(-length / 2, -0.005, 0), inside));
    around.add(hinge);
    return { around, hinge };
  }

  /** Small seeded random so a pod's flames and wear marks look the same every time it is built. */
  function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /**
   * A lathe (shape spun round an axis) laid along +X.
   * profile: [radius, position along the part] pairs from back to front.
   * UVs are rebuilt so v runs evenly from back (0) to front (1); u runs round the part,
   * with the top of the part at u = 0.75 and the right-hand side at u = 0 / 1.
   */
  function latheAlongX(profile, segments = 24) {
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), segments);
    const back = profile[0][1], front = Math.max(...profile.map((p) => p[1]));
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setY(i, (pos.getY(i) - back) / (front - back));
    geo.rotateZ(-Math.PI / 2);        // lathe axis +Y becomes +X (forward)
    geo.computeVertexNormals();
    return geo;
  }

  /* ---------- Livery: paint, numbers, wear, drawn onto a canvas per part ---------- */

  const FONTS = { race: 'italic 900 {s}px "Arial Black", "Helvetica Neue", Arial, sans-serif',
                  stencil: '700 {s}px "Courier New", "Consolas", monospace' };

  /**
   * Paints one part. The canvas is the part unrolled: x runs round the circumference, y runs
   * front (top of the canvas) to back. circumference and length (world units) keep markings in proportion.
   * cut: cuts holes in the finished paint, given the canvas's drawing context.
   * hidden: how much of the part, from the front, is under something else.
   */
  function paintPart(livery, { circumference, length, kind, seed, textureSize = 1024, cut = null, hidden = 0 }) {
    const W = textureSize, H = textureSize / 2;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const ax = W / circumference, ay = H / length;        // pixels per world unit, round and along
    const topX = W * 0.75;                                 // u = 0.75 is the top of the part
    const rand = seeded(seed);

    g.fillStyle = livery.base;
    g.fillRect(0, 0, W, H);

    // Pattern, starting where the part comes out from under whatever hides its front.
    g.save();
    g.translate(0, hidden * H);
    if (livery.pattern === 'stripes') {
      g.fillStyle = livery.accent;
      for (const offset of [-0.22, 0.22]) g.fillRect(topX + offset * ax - 0.09 * ax, 0, 0.18 * ax, H);
      g.fillStyle = livery.trim;
      for (const offset of [-0.36, 0.36]) g.fillRect(topX + offset * ax - 0.03 * ax, 0, 0.06 * ax, H);
    } else if (livery.pattern === 'flames') {
      // Licks of flame from the front, all the way round.
      g.fillStyle = livery.accent;
      g.strokeStyle = livery.trim;
      g.lineWidth = 0.05 * ay;
      g.fillRect(0, 0, W, 0.18 * ay);
      const tongues = Math.max(6, Math.round(circumference / 0.35));
      g.beginPath();
      g.moveTo(0, 0);
      for (let i = 0; i < tongues; i++) {
        const x0 = (i / tongues) * W, x1 = ((i + 1) / tongues) * W;
        const reach = (kind === 'engine' ? 0.32 : 0.45) * H * (0.55 + rand() * 0.6);
        const lean = (rand() - 0.3) * (x1 - x0);
        g.lineTo(x0, 0.15 * ay);
        g.bezierCurveTo(x0, reach * 0.6, x0 + lean, reach * 0.9, (x0 + x1) / 2 + lean, reach);
        g.bezierCurveTo((x0 + x1) / 2 + lean * 0.5, reach * 0.7, x1, reach * 0.5, x1, 0.15 * ay);
      }
      g.lineTo(W, 0);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (livery.pattern === 'checker') {
      const size = 0.22;
      const cols = Math.round(circumference / size), rows = 2;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        g.fillStyle = (r + c) % 2 ? livery.accent : livery.trim;
        g.fillRect((c / cols) * W, (0.25 + r * size) * ay, W / cols + 1, size * ay + 1);
      }
      g.fillStyle = livery.accent;
      g.fillRect(0, H - 0.25 * ay, W, 0.12 * ay);
    } else if (livery.pattern === 'split') {
      g.fillStyle = livery.accent;
      g.fillRect(0, 0, W, H * 0.4);
      g.fillStyle = livery.trim;
      g.fillRect(0, H * 0.4, W, 0.06 * ay);
    } else if (livery.pattern === 'sharkmouth') {
      paintSharkmouth(g, livery, { W, ax, ay, kind });
    } else if (livery.pattern === 'camo') {
      // Disruptive camouflage left over from the engine's service days: blobs of accent, then trim.
      const area = circumference * length;
      for (const [color, density] of [[livery.accent, 1.1], [livery.trim, 0.7]]) {
        g.fillStyle = color;
        for (let i = 0, n = Math.round(area * density); i < n; i++) {
          const x = rand() * W, y = rand() * H, r = 0.22 + rand() * 0.3;
          for (let k = 0; k < 4; k++) {
            const ex = x + (rand() - 0.5) * r * ax, ey = y + (rand() - 0.5) * r * ay;
            const rx = r * ax * (0.35 + rand() * 0.4), ry = r * ay * (0.3 + rand() * 0.35), rot = rand() * 3;
            for (const dx of [-W, 0, W]) {           // wrap round the seam
              g.beginPath(); g.ellipse(ex + dx, ey, rx, ry, rot, 0, Math.PI * 2); g.fill();
            }
          }
        }
      }
    } else if (livery.pattern === 'hazard') {
      // Ground-crew warning chevrons: diagonal accent stripes in bands, edged in trim.
      const bands = kind === 'engine' ? [[0.08, 0.7], [length * 0.4, length * 0.4 + 0.35]] : [[0.05, 0.55]];
      const n = Math.max(6, Math.round(circumference / 0.36)), period = W / n;
      for (const [from, to] of bands) {
        const y0 = from * ay, y1 = to * ay, skew = ((y1 - y0) / ay) * ax;
        g.save();
        g.beginPath(); g.rect(0, y0, W, y1 - y0); g.clip();
        g.fillStyle = livery.accent;
        for (let x = -skew - period; x < W + period; x += period) {
          g.beginPath();
          g.moveTo(x, y0); g.lineTo(x + period / 2, y0); g.lineTo(x + period / 2 + skew, y1); g.lineTo(x + skew, y1);
          g.closePath(); g.fill();
        }
        g.restore();
        g.fillStyle = livery.trim;
        g.fillRect(0, y0 - 0.03 * ay, W, 0.05 * ay);
        g.fillRect(0, y1 - 0.02 * ay, W, 0.05 * ay);
      }
    }

    g.restore();

    // Panel seams with rivet rows: hand-built look.
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 2;
    g.fillStyle = 'rgba(255,255,255,0.35)';
    const seams = kind === 'engine' ? [0.3, 0.55, 0.78] : [0.35, 0.7];
    for (const s of seams) {
      const y = s * H;
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
      for (let x = 6; x < W; x += 0.12 * ax) { g.beginPath(); g.arc(x, y + 5, 1.6, 0, Math.PI * 2); g.fill(); }
    }

    paintAdverts(g, livery, kind, { W, H, ax, ay }, hidden);

    // Racing number in a roundel on top.
    const number = String(livery.number);
    const roundel = kind === 'cockpit' ? 0.38 : 0.3;      // radius in world units
    g.save();
    g.translate(topX, (kind === 'cockpit' ? 0.7 : 0.6) * H);   // cockpit: behind the canopy
    g.scale(ax / ay, 1);                                   // draw in along-length pixels, stretched round
    const rpx = roundel * ay;
    g.fillStyle = livery.accent;
    g.beginPath(); g.arc(0, 0, rpx, 0, Math.PI * 2); g.fill();
    g.lineWidth = rpx * 0.12;
    g.strokeStyle = livery.trim;
    g.stroke();
    g.fillStyle = livery.trim;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const size = rpx * (number.length > 1 ? 1.05 : 1.35);
    g.font = FONTS[livery.font].replace('{s}', size.toFixed(1));
    g.fillText(number, 0, rpx * 0.06);
    g.restore();

    // Soot towards the back, always some; more with wear.
    const soot = g.createLinearGradient(0, H, 0, H * 0.55);
    soot.addColorStop(0, `rgba(20,14,10,${0.35 + livery.wear * 0.5})`);
    soot.addColorStop(1, 'rgba(20,14,10,0)');
    g.fillStyle = soot;
    g.fillRect(0, H * 0.55, W, H * 0.45);

    // Wear: chipped paint showing bare metal, scratches, dust.
    const chips = Math.round(livery.wear * 140);
    for (let i = 0; i < chips; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(165,162,155,0.55)' : 'rgba(50,38,26,0.45)';
      g.beginPath();
      g.ellipse(rand() * W, rand() * H, 1 + rand() * 3.5 * livery.wear, 0.8 + rand() * 2 * livery.wear, rand() * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = 'rgba(210,205,195,0.45)';
    g.lineWidth = 1;
    for (let i = 0; i < chips / 3; i++) {
      const x = rand() * W, y = rand() * H;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 60, y + (rand() - 0.5) * 20); g.stroke();
    }
    g.fillStyle = `rgba(200,160,110,${livery.wear * 0.25})`;
    g.fillRect(0, H * 0.75, W, H * 0.25);
    cut?.(g);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  /**
   * Shark's mouth on the nose, warbird style: jaws wrapped round the underside with the corners
   * coming up the sides (so they show from above), teeth, and an eye behind each corner.
   */
  function paintSharkmouth(g, livery, { W, ax, ay, kind }) {
    const cx = W * 0.25, half = W * 0.33;                  // centred underneath (u = 0.25)
    const front = 0.12 * ay, back = (kind === 'engine' ? 1.15 : 1.35) * ay, gape = 0.5 * ay;
    const quad = (p0, c, p2, t) => (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * c + t * t * p2;
    const upperC = 2 * front - back, lowerC = 2 * (front + gape) - back;   // control points: curve mid hits front / front + gape
    const tooth = 0.16 * ay, toothW = W / 40;
    for (const dx of [0, W]) {                             // the left corner wraps past the seam
      g.save();
      g.translate(dx, 0);
      g.beginPath();
      g.moveTo(cx - half, back);
      g.quadraticCurveTo(cx, upperC, cx + half, back);
      g.quadraticCurveTo(cx, lowerC, cx - half, back);
      g.closePath();
      g.fillStyle = '#2b0a08';
      g.fill();
      g.fillStyle = '#f2efe6';
      for (const [c, dir] of [[upperC, 1], [lowerC, -1]]) {
        for (let t = 0.1; t < 0.91; t += 0.055) {
          const x = quad(cx - half, cx, cx + half, t), y = quad(back, c, back, t);
          const size = tooth * (0.55 + 0.45 * Math.sin(Math.PI * t));   // smaller teeth near the corners
          g.beginPath(); g.moveTo(x - toothW / 2, y); g.lineTo(x + toothW / 2, y); g.lineTo(x, y + dir * size); g.closePath(); g.fill();
        }
      }
      g.lineWidth = 0.06 * ay;
      g.strokeStyle = livery.trim;
      g.beginPath();
      g.moveTo(cx - half, back);
      g.quadraticCurveTo(cx, upperC, cx + half, back);
      g.quadraticCurveTo(cx, lowerC, cx - half, back);
      g.stroke();
      // Eyes, above each corner (further round towards the top) and a little ahead of it.
      for (const ex of [cx - half * 1.14, cx + half * 1.14]) {
        const ey = back - 0.2 * ay;
        g.fillStyle = '#f2efe6';
        g.beginPath(); g.ellipse(ex, ey, 0.13 * ax, 0.13 * ay, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#111';
        g.beginPath(); g.ellipse(ex, ey + 0.03 * ay, 0.07 * ax, 0.08 * ay, 0, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  }

  function paintMaterial(livery, part) {
    return new THREE.MeshStandardMaterial({
      map: paintPart(livery, part),
      metalness: livery.metal,
      roughness: 0.55 - livery.metal * 0.3 + livery.wear * 0.25,
      side: THREE.DoubleSide,
      alphaTest: part.cut ? 0.5 : 0,           // so the holes are holes
    });
  }

  /** A snorkel standing up off an intake of radius r at x: a bent pipe with its mouth facing forward. */
  function snorkelGeometry(r, x) {
    const pieces = [
      new THREE.CylinderGeometry(r * 0.42, r * 0.5, r * 1.5, 14, 1, true).translate(x - r * 0.5, r * 1.45, 0),
      new THREE.SphereGeometry(r * 0.42, 14, 10).translate(x - r * 0.5, r * 2.2, 0),
      new THREE.CylinderGeometry(r * 0.55, r * 0.4, r * 0.7, 14, 1, true).rotateZ(-Math.PI / 2).translate(x - r * 0.15, r * 2.2, 0),
    ];
    const merged = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    return merged;
  }

  /** A ring of brass trumpets round the mouth of an intake of radius r at x. */
  function trumpetGeometry(r, x) {
    const pieces = Array.from({ length: 7 }, (_, i) => new THREE.CylinderGeometry(r * 0.3, r * 0.11, r * 0.95, 12, 1, true)
      .rotateZ(-Math.PI / 2).translate(x + r * 0.3, i ? r * 0.64 : 0, 0).rotateX((i / 6) * Math.PI * 2));
    const merged = mergeGeometries(pieces);
    pieces.forEach((g) => g.dispose());
    return merged;
  }

  /* ---------- Engine ---------- */

  /** How far along an engine its longest air brake reaches. */
  const brakesLength = (e) => Math.max(0, ...(AIR_BRAKE_STYLES[e.airBrake] ?? AIR_BRAKE_STYLES.petals).map((p) => p[1])) * e.length;

  function engineProfile(e) {
    const L = e.length, R = e.bodyRadius, I = e.intakeRadius, n = e.nozzleLength;
    const back = -L / 2, front = L / 2;
    const exit = R * (NOZZLES[e.nozzle]?.exit ?? 0.6);
    // A formula frame's engine wears a cowl from where its air brakes end (formulaBodies.js): the body is straight up to there, then thin, so that it stays inside.
    const under = Math.min(back + n + 1.95 + brakesLength(e), front - 0.6);
    return {
      exit, back, front,
      profile: [
        [exit * 0.86, back + 0.12],              // inside lip of the nozzle
        [exit, back],                             // nozzle exit
        [R * 0.88, back + n],                     // nozzle to body
        [R, back + n + 0.35],
        ...(e.slim ? [[R, under], [R * 0.6, under + 0.05]] : [
          [R * (1 + e.bulge), back + L * 0.66],   // compressor bulge
          [R * (1 + e.bulge * 0.5), front - 0.5],
        ]),
        [I, front - 0.16],                        // flare out to the intake
        [I * 1.03, front - 0.05],
        [I * 0.95, front],                        // intake lip
        [I * 0.84, front - 0.12],
        [I * 0.8, front - 0.4],                   // back inside the intake
      ],
    };
  }

  /** The radius of an engine's body at a place along it. */
  function bodyRadiusAt(profile, x) {
    const next = profile.findIndex(([, at], i) => i > 1 && at >= x);
    if (next < 0) return profile[5][0];
    const [r0, x0] = profile[next - 1], [r1, x1] = profile[next];
    return r0 + (r1 - r0) * clamp01((x - x0) / (x1 - x0));
  }
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  /** Where an engine's cooling vents go: over the hot end, from the nozzle to the front of the fins. Null for none. */
  function engineVents(spec) {
    const e = spec.engine, tail = -e.length / 2 + e.nozzleLength;
    return ventLayout(e.cooler, tail + 0.42, Math.min(tail + 1.8 * spec.fins.size, e.length / 2 - 0.6), e.bodyRadius);
  }

  /** The materials vents are made of. paint: the cowl flaps' colour. */
  const ventMetals = (color) => ({ dark: darkMetal, cone: coneMetal, rust, chrome, paint: new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.5 }) });

  /**
   * One engine. material: its painted material. side: -1 left, 1 right. looks: whose work its pieces are (makerLooks.js),
   * or null for a bare engine. dress: more for dressEngine.
   */
  function buildEngine(spec, side, material, looks = null, dress = {}) {
    const e = spec.engine;
    const group = new THREE.Group();
    const { profile, exit, back, front } = engineProfile(e);
    const shell = new THREE.Mesh(latheAlongX(profile, 28), material);
    group.add(shell);

    if (!looks?.intake) {
      // Intake: chrome lip, dark face, chrome spinner.
      const lip = new THREE.Mesh(new THREE.TorusGeometry(e.intakeRadius * 0.98, 0.045, 8, 32).rotateY(Math.PI / 2), chrome);
      lip.position.x = front - 0.02;
      const face = new THREE.Mesh(new THREE.CircleGeometry(e.intakeRadius * 0.82, 24).rotateY(Math.PI / 2), intakeDark);
      face.position.x = front - 0.4;
      group.add(lip, face);
      if (e.intake === 'shock cone') {
        // Big centre-body cone from a supersonic intake, poking out ahead of the lip.
        const length = e.intakeRadius * 1.7;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(e.intakeRadius * 0.56, length, 20).rotateZ(-Math.PI / 2), coneMetal);
        cone.position.x = front - 0.4 + length / 2;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(e.intakeRadius * 0.12, length * 0.22, 12).rotateZ(-Math.PI / 2), darkMetal);
        tip.position.x = front - 0.4 + length * 0.89;
        group.add(cone, tip);
      } else {
        const spinner = new THREE.Mesh(new THREE.ConeGeometry(e.intakeRadius * 0.32, 0.5, 16).rotateZ(-Math.PI / 2), chrome);
        spinner.position.x = front - 0.2;
        group.add(spinner);
      }
      if (e.intake === 'polished') {
        // A deep bright lip, and a second one inside it.
        const r = e.intakeRadius, rim = latheAlongX([[r * 0.98, front - 0.42], [r * 1.05, front - 0.2], [r * 1.06, front], [r * 0.99, front + 0.09], [r * 0.9, front + 0.03], [r * 0.84, front - 0.2]], 36);
        group.add(new THREE.Mesh(rim, chrome));
        const inner = new THREE.Mesh(new THREE.TorusGeometry(r * 0.6, 0.03, 8, 32).rotateY(Math.PI / 2), chrome);
        inner.position.x = front - 0.12;
        group.add(inner);
      }
      if (e.intake === 'screen') {
        // Bolted-on debris screen: a grid of bars across the intake, merged into one mesh.
        const R = e.intakeRadius * 0.96, step = R / 2.5, bars = [];
        for (let k = -2; k <= 2; k++) {
          const offset = k * step, span = 2 * Math.sqrt(Math.max(0, R * R - offset * offset));
          bars.push(new THREE.CylinderGeometry(0.025, 0.025, span, 4)
            .translate(front + 0.06, 0, offset));                         // upright bar, at a sideways offset
          bars.push(new THREE.CylinderGeometry(0.025, 0.025, span, 4).rotateX(Math.PI / 2)
            .translate(front + 0.06, offset, 0));                         // crossways bar, at a height offset
        }
        const ring = new THREE.TorusGeometry(R, 0.06, 6, 28).rotateY(Math.PI / 2).translate(front + 0.06, 0, 0);
        group.add(new THREE.Mesh(mergeGeometries([...bars, ring]), darkMetal));
        bars.forEach((g) => g.dispose());
        ring.dispose();
      }

      if (e.intake === 'snorkel') group.add(new THREE.Mesh(snorkelGeometry(e.intakeRadius, front), pipeMetal));
      if (e.intake === 'trumpets') group.add(new THREE.Mesh(trumpetGeometry(e.intakeRadius, front), brass));
    }

    // Nozzle: dark throat; afterburner nozzles get a ring of iris petals.
    const throat = new THREE.Mesh(new THREE.CircleGeometry(exit * 0.86, 24).rotateY(-Math.PI / 2), intakeDark);
    throat.position.x = back + 0.12;
    group.add(throat);
    if (e.nozzle === 'afterburner') {
      // 14 petals round the exit, merged into one mesh so they cost one draw call.
      const petals = 14;
      const petalGeo = new THREE.BoxGeometry(0.5, 0.035, (2 * Math.PI * exit / petals) * 1.08);
      const pivot = new THREE.Object3D(), petal = new THREE.Object3D();
      pivot.add(petal);
      petal.position.set(back - 0.18, exit * 1.02, 0);
      petal.rotation.z = 0.18;                    // flared slightly open
      const pieces = [];
      for (let i = 0; i < petals; i++) {
        pivot.rotation.x = (i / petals) * Math.PI * 2;
        pivot.updateMatrixWorld(true);
        pieces.push(petalGeo.clone().applyMatrix4(petal.matrixWorld));
      }
      group.add(new THREE.Mesh(mergeGeometries(pieces), darkMetal));
      petalGeo.dispose();
      pieces.forEach((g) => g.dispose());
    }

    const tip = NOZZLES[e.nozzle];
    if (tip?.build) {
      const kit = new Kit(side, () => exit, spec.livery.wear);
      tip.build(kit, { back, exit, R: e.bodyRadius, accent: spec.livery.accent });
      const built = kit.build();
      built.userData.slot = 'nozzle';
      group.add(built);
    }
    if (e.casing) {
      // The compressor, showing through round the fattest part of the body.
      const kit = new Kit(side, (x) => bodyRadiusAt(profile, x), spec.livery.wear);
      CASINGS[e.casing](kit, { x: back + e.length * 0.66, r: bodyRadiusAt(profile, back + e.length * 0.66) });
      const built = kit.build();
      built.userData.slot = 'compressor';
      group.add(built);
    }

    // Thrust reverser buckets: lie along the nozzle when stowed, swing in behind it when deployed.
    // The caller sets each pivot's rotation.y = userData.side * deployed (0 to 1) * 2.2.
    const reverserPivots = [-1, 1].map((plateSide) => {
      const pivot = new THREE.Group();
      pivot.position.set(back + e.nozzleLength * 0.35, 0, plateSide * e.bodyRadius * 0.92);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, exit * 1.2, 0.07), darkMetal);
      plate.position.x = 0.45;
      pivot.add(plate);
      pivot.userData.side = plateSide;
      group.add(pivot);
      return pivot;
    });

    // Air brakes, in the style of the part fitted (parts.js): plates round the engine body just ahead of
    // the fins, hinged at their front edge. Shut, they lie along the body; open, they fan out into the
    // airflow. The caller sets each hinge's rotation.z = -open (0 to 1) * AIR_BRAKE_SWING.
    const airBrakes = [];
    // On a road maker's engine they are panels of its cowl, in its paint (rangeBodies.js).
    const cowl = looks && cowled(looks.intake) ? new THREE.MeshStandardMaterial({ color: dress?.paintwork ?? spec.livery.base, metalness: 0.15, roughness: 0.35 }) : null;
    const brakeRadius = cowl ? e.intakeRadius * 0.92 : e.bodyRadius * (1 + e.bulge * 0.7) + 0.03;
    const finFront = back + e.nozzleLength + 1.8 * spec.fins.size;
    for (const plate of AIR_BRAKE_STYLES[e.airBrake] ?? AIR_BRAKE_STYLES.petals) {
      const length = e.length * plate[1];
      const { around, hinge } = airBrakePlate(cowl && plate[4] === coneMetal ? plate.with(4, cowl) : plate, side, brakeRadius, length, e.bodyRadius * plate[2]);
      around.userData.slot = 'airBrakes';
      around.position.x = Math.min(finFront + 0.05 + length, front - 0.5);
      group.add(around);
      airBrakes.push(hinge);
    }

    // What its makers have built onto it.
    let fine = null;
    if (looks) {
      const longest = brakesLength(e);
      const dressing = dressEngine(spec, side, looks, { radius: (x) => bodyRadiusAt(profile, x), back, front, finFront,
        brakeFront: Math.min(finFront + 0.05 + longest, front - 0.5), brakesRound: e.airBrake === 'petals', ...dress });
      fine = dressing.fine;
      group.add(dressing.group);
    }

    // Cooling vents: moved and lit by the caller (vents.set). The paint has the holes for them.
    const layout = engineVents(spec);
    const vents = layout && buildVents(layout, (x) => bodyRadiusAt(profile, x), ventMetals(spec.livery.accent));
    if (vents) {
      vents.group.traverse((o) => { o.userData.slot = 'flaps'; });
      group.add(vents.group);
    }

    // Exhaust glow and afterburner plume (both animated by the caller). One for each pipe, if there are two.
    const apart = tip?.apart ? tip.apart * exit : 0;
    const jets = (geo) => {
      if (!apart) return geo;
      geo.scale(1, 0.58, 0.58);
      const both = mergeGeometries([geo.clone().translate(0, 0, -apart), geo.clone().translate(0, 0, apart)]);
      geo.dispose();
      return both;
    };
    const exhaustMaterial = additive(0xff9a3c, 0.9);
    const exhaust = new THREE.Mesh(jets(new THREE.SphereGeometry(exit * 0.75, 12, 8)), exhaustMaterial);
    exhaust.position.x = back - 0.05;
    const flame = new THREE.Group();
    flame.position.x = back;
    const outer = new THREE.Mesh(jets(new THREE.ConeGeometry(exit * 0.95, 4.5, 14, 1, true).rotateZ(Math.PI / 2)), additive(0xff6a1a, 0.8));
    outer.position.x = -2.25;
    const core = new THREE.Mesh(jets(new THREE.ConeGeometry(exit * 0.55, 1.3, 12, 1, true).rotateZ(Math.PI / 2)), additive(0x9fc8ff, 0.8));
    core.position.x = -0.65;
    flame.add(outer, core);
    // Shock diamonds: bright beads standing in the jet, where its pressure bounces between too high and too
    // low. Evenly spaced, each fainter and smaller than the last. A hot heart inside a softer shell.
    const diamonds = new THREE.Group(), diamondMaterials = [];
    for (let i = 0; i < SHOCK_DIAMONDS; i++) {
      const fade = 1 - i / SHOCK_DIAMONDS, r = exit * (0.28 + 0.34 * fade);
      const material = additive(0xffe2b0, 0.3 + 0.45 * fade);
      material.userData.opacity = material.opacity;
      const shells = [1, 0.55].map((size) => latheAlongX([[0, -r * 1.3 * size], [r * size, 0], [0, r * 1.3 * size]], 12));
      const diamond = new THREE.Mesh(jets(mergeGeometries(shells)), material);
      for (const shell of shells) shell.dispose();
      diamond.position.x = -0.95 - i * 0.8;
      diamonds.add(diamond);
      diamondMaterials.push(material);
    }
    flame.add(diamonds);
    flame.visible = false;
    group.add(exhaust, flame);

    // Fins at the back of the engine: vertical, outboard (horizontal, pointing away from the other engine), or both.
    const f = spec.fins;
    if (f.layout !== 'none') {
      const finMaterial = new THREE.MeshStandardMaterial({ color: spec.livery.accent, metalness: 0.3, roughness: 0.5 });
      const geo = finGeometry(f.shape, f.size);
      const finX = back + e.nozzleLength + 0.9 * f.size;
      if (f.layout === 'vertical' || f.layout === 'both') {
        const fin = new THREE.Mesh(geo, finMaterial);
        fin.position.set(finX, e.bodyRadius * 0.85, 0);
        fin.userData.slot = 'fins';
        group.add(fin);
      }
      if (f.layout === 'outboard' || f.layout === 'both') {
        const fin = new THREE.Mesh(geo, finMaterial);
        fin.rotation.x = side * Math.PI / 2;      // shape's "up" now points out to this engine's side
        fin.position.set(finX, 0, side * e.bodyRadius * 0.85);
        fin.userData.slot = 'fins';
        group.add(fin);
      }
    }
    return { group, exhaust, exhaustMaterial, flame, diamonds, diamondMaterials, material, reverserPivots, airBrakes, vents, fine };
  }

  function finGeometry(shape, size) {
    const outlines = {
      swept: [[0.8, 0], [-0.8, 0], [-1.15, 1], [-0.45, 1]],
      delta: [[0.9, 0], [-0.8, 0], [-0.85, 1.1]],
      square: [[0.6, 0], [-0.6, 0], [-0.65, 0.9], [0.35, 0.9]],
      clipped: [[0.8, 0], [-0.8, 0], [-0.98, 0.52], [0.02, 0.52]],
      rudder: [[0.35, 0], [-0.85, 0], [-0.95, 0.12], [-0.95, 1.0], [-0.85, 1.12], [0.05, 1.12], [0.2, 0.95]],
      plane: [[0.5, 0], [-0.45, 0], [-0.72, 1.12], [-0.68, 1.18], [-0.3, 1.18], [-0.2, 1.1]],
      faired: Array.from({ length: 15 }, (_, i) => [1.15 * Math.cos((i / 14) * Math.PI) - 0.12 - 0.35 * Math.sin((i / 14) * Math.PI), 0.88 * Math.sin((i / 14) * Math.PI) ** 0.8]),
      live: [[0.15, 0], [-0.75, 0], [-0.45, 0.45], [-0.55, 0.52], [-0.05, 1.05], [0.3, 1.05], [0.0, 0.5]],
    };
    const pts = outlines[shape].map(([x, y]) => new THREE.Vector2(x * size, y * size));
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts),
      { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    geo.translate(0, 0, -0.035);
    return geo;
  }

  /* ---------- Cockpit ---------- */

  function cockpitProfile(c) {
    const L = c.length, W = c.width, h = L / 2;
    const shapes = {
      teardrop: [[0, -h], [W * 0.35, -h + 0.15], [W * 0.8, -L * 0.15], [W, L * 0.12], [W * 0.85, L * 0.32], [W * 0.45, L * 0.46], [0, h]],
      needle: [[0, -h], [W * 0.5, -h + 0.1], [W * 0.85, -L * 0.22], [W * 0.8, L * 0.1], [W * 0.45, L * 0.35], [W * 0.12, L * 0.48], [0, h]],
      tub: [[0, -h], [W * 0.85, -h + 0.06], [W, -L * 0.3], [W, L * 0.28], [W * 0.9, L * 0.42], [W * 0.5, L * 0.49], [0, h]],
    };
    return shapes[c.shape];
  }

  /** looks: from makerLooks.js. With no body in it, the plain painted hull. */
  function buildCockpit(spec, seed, textureSize, looks = null) {
    const look = looks?.body;
    // What is bolted on below goes by the size of the body it is bolted to.
    const fit = look ? fittingsOf(look) : null, c = fit ? { ...spec.cockpit, length: fit.long * 0.85, width: fit.half } : spec.cockpit;
    const group = new THREE.Group();
    if (look) {
      group.add(makerBody(look, spec.livery, { paintwork: looks.paint, bits: looks.bits, stripped: isStripped(spec) }));
      if (fit.tow !== undefined) group.userData.tow = fit.tow;
    } else {
      const material = paintMaterial(spec.livery, { circumference: 2 * Math.PI * c.width, length: c.length, kind: 'cockpit', seed, textureSize });
      const hull = new THREE.Mesh(latheAlongX(cockpitProfile(c), 24), material);
      hull.scale.y = 0.62;
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
      canopy.scale.set(c.length * 0.22, c.width * 0.5, c.width * 0.55);
      canopy.position.set(c.length * 0.1, c.width * 0.45, 0);
      const finMaterial = new THREE.MeshStandardMaterial({ color: spec.livery.accent, metalness: 0.3, roughness: 0.5 });
      const tail = new THREE.Mesh(finGeometry('swept', 0.55), finMaterial);
      tail.position.set(-c.length * 0.3, c.width * 0.5, 0);
      group.add(hull, canopy, tail);
    }
    // Armour: bolted-on side slabs and a nose plate. Only a legendary pod has any (the Kettle).
    if (c.slabs) {
      for (const side of [-1, 1]) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(c.length * 0.55, c.width * 0.42, 0.08), darkMetal);
        slab.position.set(-c.length * 0.02, c.width * 0.02, side * c.width * 0.97);
        slab.rotation.x = side * 0.12;
        slab.userData.slot = 'hull';
        group.add(slab);
      }
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.08, c.width * 0.36, c.width * 0.9), darkMetal);
      nose.position.set(c.length * 0.38, c.width * 0.1, 0);
      nose.userData.slot = 'hull';
      group.add(nose);
    }
    // Drop tanks: a big pod on a pylon each side. The game hides them once they have fallen away (podView.js).
    const dropTanks = [];
    if (c.tank === 'drop') {
      const r = c.width * 0.3, len = c.length * 0.6;
      for (const side of [-1, 1]) {
        const tank = new THREE.Group();
        tank.add(new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14).rotateZ(Math.PI / 2), garrisonPlate));
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(len * 0.4, 0.08, 0.5), darkMetal);
        pylon.position.set(0, r * 0.4, -side * (r + 0.1));
        tank.add(pylon);
        tank.position.set(-c.length * 0.1, -c.width * 0.18, side * (c.width + r + 0.3));
        tank.traverse((o) => { o.userData.slot = 'tank'; });
        group.add(tank);
        dropTanks.push(tank);
      }
    }
    // Fuel is in the tanks on the engines (engineDress.js). Only a legendary pod has its long-range tank slung here.
    if (c.tank === 'long range' && spec.body) {
      const r = c.width * 0.22, len = c.length * 0.5;
      for (const side of [-1, 1]) {
        const pannier = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 12).rotateZ(Math.PI / 2), coneMetal);
        pannier.position.set(-c.length * 0.12, -c.width * 0.12, side * (c.width + r * 0.9));
        pannier.userData.slot = 'tank';
        group.add(pannier);
      }
    }
    const water = WATER[c.water];
    if (water) {
      // Slung under the belly, where its weight does least harm.
      const root = bottles(water, spec.livery.accent);
      root.scale.setScalar(c.width);
      root.position.set(-c.length * 0.08, -c.width * 0.62, 0);
      root.traverse((o) => { o.userData.slot = 'water'; });
      group.add(root);
    }
    return { group, dropTanks };
  }

  /** Water kits (parts.js look.water): how many bottles, how fat and how long, for a hull 1 wide each side of its middle. */
  const WATER = { drum: { count: 1, r: 0.34, long: 1.7 }, flasks: { count: 2, r: 0.17, long: 1.1 } };
  /** A water kit's bottles side by side, lying along X, with their straps and a pump at the back. */
  function bottles({ count, r, long }, color) {
    const root = new THREE.Group(), paint = color.isMaterial ? color : new THREE.MeshStandardMaterial({ color, metalness: 0.4, roughness: 0.4 });
    for (let i = 0; i < count; i++) {
      const z = (i - (count - 1) / 2) * r * 2.3;
      const bottle = new THREE.Mesh(new THREE.CapsuleGeometry(r, long, 6, 18).rotateZ(Math.PI / 2), paint);
      bottle.position.z = z;
      root.add(bottle);
      for (const x of [-long * 0.32, long * 0.32]) {
        const strap = new THREE.Mesh(new THREE.TorusGeometry(r * 1.02, r * 0.09, 6, 24).rotateY(Math.PI / 2), darkMetal);
        strap.position.set(x, 0, z);
        root.add(strap);
      }
    }
    const pump = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, r * 2.3 * Math.max(1, count - 0.4), 12).rotateX(Math.PI / 2), chrome);
    pump.position.x = -long / 2 - r;
    root.add(pump);
    return root;
  }

  /* ---------- Links between the parts ---------- */

  const CABLE_SEGMENTS = 8;     // a cable is drawn as a chain of short pieces so it can droop and whip
  /**
   * What a maker ties its pods together with: a material for rods and fittings, and whether it would rather have a rod
   * than a cable between the engines where the hull doesn't say. By the look of the engine's detail.
   */
  const RIGGING = { stock: [darkMetal, false], garrison: [coneMetal, true], vellani: [chrome, true], deepcut: [hazardYellow, true], backyard: [rust, false],
    shipyard: [rust, false], boneyard: [coneMetal, false], lab: [coneMetal, true], coach: [brass, true], luxury: [chrome, true] };
  const CABLE_SLACK = 0.035;    // a cable is this much longer than the gap it spans at rest, so it hangs a little
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
  const _dir = new THREE.Vector3(), _p0 = new THREE.Vector3(), _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _sag = new THREE.Vector3();

  /** Sets a matrix that stretches a unit Y cylinder from a to b. */
  function stretchMatrix(a, b, out) {
    _dir.subVectors(b, a);
    const len = _dir.length();
    _q.setFromUnitVectors(UP, _dir.divideScalar(len || 1));
    _s.set(1, len, 1);
    return out.compose(_p0.addVectors(a, b).multiplyScalar(0.5), _q, _s);
  }

  /**
   * Tethers, struts and the engine coupling. Each link is anchored to a point on a part, and follows
   * that part as it moves and turns. Cables are flexible: when the parts come closer than the cable's
   * length it droops, and when they pull apart it goes taut. Struts and bars stay straight.
   *
   * Each link carries two fields the game's pod rig can set (podRig.js):
   *   sagDir    unit vector the slack hangs towards (default straight down)
   *   sagExtra  extra bow, for whipping and flutter (default none)
   */
  function buildLinks(spec, engines, cockpit, looks) {
    const group = new THREE.Group();
    group.userData.slot = 'hull';
    const links = [];
    const e = spec.engine, c = spec.cockpit;
    const [fitting, rods] = RIGGING[engineLooks(looks, -1)?.detail] ?? RIGGING.stock;
    const strut = spec.links.tether === 'struts';
    const tetherGeo = new THREE.CylinderGeometry(strut ? 0.09 : 0.07, strut ? 0.09 : 0.07, 1, strut ? 8 : 5);
    const tetherMat = strut ? fitting : cable;
    const addLink = (kind, geo, mat, partA, offsetA, partB, offsetB, joints, flexible) => {
      const segments = flexible ? CABLE_SEGMENTS : 1;
      const mesh = new THREE.InstancedMesh(geo, mat, segments);
      mesh.frustumCulled = false;          // instances move every frame; the pod is always near the camera anyway
      group.add(mesh);
      const link = { kind, mesh, segments, flexible, partA, offsetA, partB, offsetB, joints: null,
        length: 0, sagDir: new THREE.Vector3(0, -1, 0), sagExtra: new THREE.Vector3() };
      if (joints) {
        link.joints = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), fitting === darkMetal ? chrome : fitting, 2);
        link.joints.frustumCulled = false;
        group.add(link.joints);
      }
      links.push(link);
    };
    // Engine tail to cockpit nose, one each side. A cockpit may say where it is towed from: a height, or a place.
    const tow = cockpit.userData.tow ?? 0.1, [tx, ty, tz] = Array.isArray(tow) ? tow : [c.length * 0.3, tow, c.width * 0.45];
    engines.forEach((engine, i) => {
      const side = i === 0 ? -1 : 1;
      addLink('tether', tetherGeo, tetherMat,
        engine.group, new THREE.Vector3(-e.length / 2 + e.nozzleLength + 0.2, 0, -side * e.bodyRadius * 0.6),
        cockpit, new THREE.Vector3(tx, ty, side * tz), true, !strut);
    });
    // Between the engines, under the tanks and low enough to see the road over from the cockpit. Every pod has one, or it
    // looks as if it is coming apart: a hull with no coupling ('none', which handles differently) gets whatever its maker would use.
    const bar = spec.links.coupling === 'bar' || (spec.links.coupling === 'none' && rods), r = e.bodyRadius, x = e.length * 0.2;
    addLink('coupling', new THREE.CylinderGeometry(bar ? 0.09 : 0.07, bar ? 0.09 : 0.07, 1, 8), bar ? fitting : cable,
      engines[0].group, new THREE.Vector3(x, r * -0.55, r * 0.82),
      engines[1].group, new THREE.Vector3(x, r * -0.55, -r * 0.82), true, !bar);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    /** Anchor point of a link on a part, in pod space, following the part's position and rotation. */
    const anchor = (out, part, offset) => out.copy(offset).applyEuler(part.rotation).add(part.position);
    function update() {
      for (const link of links) {
        anchor(a, link.partA, link.offsetA);
        anchor(b, link.partB, link.offsetB);
        const gap = a.distanceTo(b);
        if (!link.length) link.length = gap * (link.flexible ? 1 + CABLE_SLACK : 1);
        if (link.joints) {
          link.joints.setMatrixAt(0, _m.makeTranslation(a.x, a.y, a.z));
          link.joints.setMatrixAt(1, _m.makeTranslation(b.x, b.y, b.z));
          link.joints.instanceMatrix.needsUpdate = true;
        }
        if (link.segments === 1) {
          link.mesh.setMatrixAt(0, stretchMatrix(a, b, _m));
          link.mesh.instanceMatrix.needsUpdate = true;
          continue;
        }
        // A parabola's arc is about gap + 8h²/(3 gap) long, so the droop h that uses up the slack is:
        const slack = Math.max(0, link.length - gap);
        const droop = Math.sqrt((3 * gap * slack) / 8);
        // Hang the slack along sagDir, square to the cable, plus any whip the rig adds.
        _dir.subVectors(b, a).divideScalar(gap || 1);
        _sag.copy(link.sagDir).addScaledVector(_dir, -link.sagDir.dot(_dir));
        const sagLen = _sag.length();
        if (sagLen > 1e-4) _sag.multiplyScalar(droop / sagLen); else _sag.set(0, -droop, 0);
        _sag.add(link.sagExtra);
        _p1.copy(a);
        for (let i = 0; i < link.segments; i++) {
          const t = (i + 1) / link.segments;
          _p2.lerpVectors(a, b, t).addScaledVector(_sag, 4 * t * (1 - t));
          link.mesh.setMatrixAt(i, stretchMatrix(_p1, _p2, _m));
          _p1.copy(_p2);
        }
        link.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    update();
    return { group, update, list: links };
  }

  /* ---------- Loose parts, for the hangar's racks ---------- */

  /** Unpainted parts come in their maker's colour. */
  const MAKER_FINISH = Object.fromEntries(Object.entries({ stock: [0x9aa0a4, 0.7, 0.4], garrison: [0x5d6244, 0.35, 0.6],
    vellani: [0xa8231b, 0.4, 0.3], deepcut: [0xd9a21b, 0.3, 0.5], backyard: [0x8a4b2a, 0.4, 0.8],
    shipyard: [0x27506e, 0.3, 0.6], boneyard: [0xb9c0c2, 0.7, 0.4], coach: [0x5a1622, 0.4, 0.3], luxury: [0x1f3a34, 0.5, 0.25], lab: [0xe9ebe6, 0.2, 0.4], team: [0x5a2a7a, 0.4, 0.35],
    ...Object.fromEntries(Object.entries(ROAD_MAKERS).map(([maker, { paint }]) => [maker, paint])) })
    .map(([maker, [color, metalness, roughness]]) => [maker, new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide })]));

  /** Tanks racked as they look on the pod (engineDress.js TANKS), not as a plain capsule. */
  const NEW_TANKS = new Set(['boiler', 'droptank', 'coach', 'lab', 'luxury']);

  /**
   * One part off the pod, as it sits on a rack: a group about the size it is on the pod, centred, lying
   * along X. Shape follows the part's look (parts.js), colour its maker.
   */
  function buildPart(slot, id, build) {
    const part = PARTS[slot][id], look = part.look, finish = MAKER_FINISH[part.maker];
    const root = new THREE.Group();
    const mesh = (geo, material = finish, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, material);
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    const ring = (r, tube, x, material = chrome) => mesh(new THREE.TorusGeometry(r, tube, 8, 28).rotateY(Math.PI / 2), material, x);
    // The whole pod's model fields with this part in it, everything else stock.
    const spec = applyParts({ parts: { ...BASE_PARTS, [slot]: id }, trim: {}, flaps: {}, build });
    if (slot === 'engines') {
      spec.engine.airBrake = spec.engine.cooler = 'none';
      spec.fins.layout = 'none';
      const { group, exhaust, flame } = buildEngine(spec, 1, finish, looksOf(spec), { paintwork: finish.color, only: ['intake', 'detail'] });
      for (const glow of [exhaust, flame]) { group.remove(glow); freeModel(glow); }
      root.add(group);
    } else if (slot === 'compressor') {
      const r = 0.55 + look.bulge * 1.2;
      mesh(latheAlongX([[0.45, -0.5], [r, -0.1], [r, 0.2], [0.5, 0.5]], 24));
      for (const x of [-0.42, 0, 0.42]) ring(x ? 0.5 : r, 0.05, x);
      if (look.casing) {
        const kit = new Kit(1, () => r);
        CASINGS[look.casing](kit, { x: 0.05, r });
        root.add(kit.build());
      }
      const blades = Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(0.05, 0.42, 0.14).translate(0.46, 0.25, 0).rotateX((i / 12) * Math.PI * 2));
      mesh(mergeGeometries(blades), coneMetal);
      blades.forEach((g) => g.dispose());
    } else if (slot === 'intakes' && looksOf(spec).intake) {
      // The structure, on a short length of engine.
      const looks = looksOf(spec), e = spec.engine, front = e.length / 2, r = e.bodyRadius;
      mesh(new THREE.CylinderGeometry(r, r, 1.5, 28, 1, true).rotateZ(-Math.PI / 2), coneMetal, front - 1.15);
      root.add(dressEngine(spec, 1, looks, { radius: () => r, back: -front, front, finFront: 0, brakeFront: front - 1.7, brakesRound: false, paintwork: finish.color, only: ['intake'] }).group);
      for (const o of root.children) o.position.x -= front - 0.4;
    } else if (slot === 'intakes') {
      const r = 0.6 * look.intakeScale;
      mesh(latheAlongX([[0.6, -0.4], [r, 0.2], [r * 1.03, 0.32], [r * 0.9, 0.38], [r * 0.8, 0]], 24));
      ring(r * 0.98, 0.05, 0.34);
      if (look.intake === 'screen') for (let k = -2; k <= 2; k++) {
        const span = 2 * Math.sqrt(r * r - (k * r / 2.6) ** 2);
        mesh(new THREE.CylinderGeometry(0.025, 0.025, span, 4), darkMetal, 0.42, 0, k * r / 2.6);
        mesh(new THREE.CylinderGeometry(0.025, 0.025, span, 4).rotateX(Math.PI / 2), darkMetal, 0.42, k * r / 2.6, 0);
      }
    } else if (slot === 'nozzle') {
      const n = look.nozzleLength, tip = NOZZLES[look.nozzle], exit = 0.6 * (tip?.exit ?? 0.6);
      mesh(latheAlongX([[exit * 0.86, -n / 2 + 0.1], [exit, -n / 2], [0.53, n / 2], [0.6, n / 2 + 0.3]], 24));
      ring(0.6, 0.04, n / 2 + 0.3, darkMetal);
      if (tip?.build) {
        const kit = new Kit(1, () => exit);
        tip.build(kit, { back: -n / 2, exit, R: 0.6, accent: finish.color });
        root.add(kit.build());
      }
      if (look.nozzle === 'afterburner') {
        const petals = Array.from({ length: 14 }, (_, i) => new THREE.BoxGeometry(0.4, 0.035, 0.22).translate(-n / 2 - 0.15, exit, 0).rotateX((i / 14) * Math.PI * 2));
        mesh(mergeGeometries(petals), darkMetal);
        petals.forEach((g) => g.dispose());
      }
    } else if (slot === 'flaps') {
      // A slice of engine with the vents on it, part open, and its core still warm.
      const r = 0.6, long = 1.9, radius = () => r, layout = ventLayout(look.cooler, -long / 2 + 0.2, long / 2 - 0.2, r);
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 256;
      const g = canvas.getContext('2d');
      g.fillStyle = `#${finish.color.getHexString()}`;
      g.fillRect(0, 0, canvas.width, canvas.height);
      cutVents(g, layout, radius, (x) => 0.5 - x / long);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      mesh(latheAlongX([[r, -long / 2], [r, long / 2]], 28), new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, metalness: finish.metalness, roughness: finish.roughness, side: THREE.DoubleSide }));
      for (const x of [-long / 2, long / 2]) ring(r, 0.04, x, darkMetal);
      const vents = buildVents(layout, radius, ventMetals(finish.color));
      vents.set(0.75, 0.6);
      root.add(vents.group);
      // Tipped, so that one row of vents faces you.
      root.children.forEach((o) => { o.rotation.x = 0.35; });
    } else if (slot === 'airBrakes') {
      // A slice of engine with the right engine's brakes on it, open.
      mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 24).rotateZ(Math.PI / 2), coneMetal);
      for (const plate of AIR_BRAKE_STYLES[look.airBrake]) {
        const { around, hinge } = airBrakePlate(plate, 1, 0.52, plate[1] * 4.2, plate[2] * 0.52);
        around.position.x = 0.4;
        hinge.rotation.z = -0.8;
        root.add(around);
      }
    } else if (slot === 'fins') {
      const count = look.layout === 'both' ? 4 : 2;
      for (let i = 0; i < count; i++) mesh(finGeometry(look.shape, look.size), finish, 0, -0.5, (i - (count - 1) / 2) * 0.35);
    } else if (slot === 'hull' && looksOf(spec).body) {
      root.add(makerBody(looksOf(spec).body, null, { paintwork: finish.color }));
    } else if (slot === 'hull') {
      const hull = mesh(latheAlongX(cockpitProfile(spec.cockpit), 24));
      hull.scale.y = 0.62;
      const c = spec.cockpit;
      const canopy = mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass, c.length * 0.1, c.width * 0.45);
      canopy.scale.set(c.length * 0.22, c.width * 0.5, c.width * 0.55);
    } else if (slot === 'tank' && NEW_TANKS.has(looksOf(spec).tank)) {
      root.add(dressEngine(spec, 1, looksOf(spec), { radius: () => 0.6, back: -2.5, front: 2.5, finFront: 0, brakeFront: 0.8, brakesRound: false, paintwork: finish.color, only: ['tank'] }).group);
      root.children[0].rotation.x = Math.PI * 0.55;                     // it hangs on the inner side: turned to face out
    } else if (slot === 'tank') {
      const len = { small: 0.8, slim: 1.5, standard: 1.3, 'long range': 2.1, drop: 1.6 }[look.tank];
      if (look.tank === 'drop') mesh(new THREE.BoxGeometry(0.7, 0.4, 0.08), darkMetal, 0, 0.55);   // the pylon it hangs from
      mesh(new THREE.CapsuleGeometry(0.42, len, 6, 18).rotateZ(Math.PI / 2));
      for (const x of [-len * 0.35, len * 0.35]) ring(0.43, 0.03, x, darkMetal);
      mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 12), chrome, 0, 0.46);
    }
    if (slot === 'water' && WATER[look.water]) root.add(bottles(WATER[look.water], finish));
    root.traverse((/** @type {any} */ o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return { root, dispose: () => freeModel(root) };
  }

  /** Materials shared by every model: never freed. */
  const SHARED = new Set([chrome, darkMetal, coneMetal, intakeDark, glass, cable, brakeInner, ...DRESS_MATERIALS, garrisonPlate, hazardYellow, hazardBlack, rust, brass, pipeMetal, shipPlate, maroon, carbon, signal,
    ...Object.values(MAKER_FINISH)]);
  function freeModel(root) {
    root.traverse((/** @type {any} */ o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      if (SHARED.has(o.material)) return;
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    });
  }

  /**
   * One piece of an engine taken apart, for the engine bench: 'turbine', 'burner' (id: an engine) or
   * 'compressor' (id: a compressor). Centred, lying along X like the engine, open at the front so its
   * insides show. wheel turns on X, glow is the fire's material, flame shows while it runs; any may be null.
   * @param {'turbine' | 'burner' | 'compressor'} kind @param {string} id
   */
  function buildPiece(kind, id) {
    const part = kind === 'compressor' ? PARTS.compressor[id] : PARTS.engines[id], finish = MAKER_FINISH[part.maker];
    const root = new THREE.Group(), wheel = kind === 'burner' ? null : new THREE.Group();
    const add = (geo, material, x = 0, parent = root) => {
      const m = new THREE.Mesh(geo, material);
      m.position.x = x;
      parent.add(m);
      return m;
    };
    const ring = (r, tube, x, material) => add(new THREE.TorusGeometry(r, tube, 10, 48).rotateY(Math.PI / 2), material, x);
    /** Copies of a shape set round the X axis, merged into one mesh. */
    const around = (count, shape, material, x = 0, parent = root) => {
      const pieces = Array.from({ length: count }, (_, i) => shape().rotateX((i / count) * Math.PI * 2));
      add(mergeGeometries(pieces), material, x, parent);
      pieces.forEach((g) => g.dispose());
    };
    /** Blades from a hub out to radius r. */
    const blades = (r, x, material) => {
      around(24, () => new THREE.BoxGeometry(0.05, r * 0.66, 0.15).rotateY(0.7).translate(0, r * 0.65, 0), material, 0, wheel);
      add(new THREE.ConeGeometry(r * 0.36, 0.42, 24).rotateZ(-Math.PI / 2), chrome, 0.1, wheel);
      wheel.position.x = x;
      root.add(wheel);
    };
    let glow = null, flame = null;
    if (kind === 'turbine') {
      const R = part.look.bodyRadius, L = part.look.length * 0.36, back = -L / 2, exit = R * 0.8;
      add(latheAlongX([[exit * 0.86, back + 0.12], [exit, back], [R * 0.88, back + 0.5], [R * 0.9, back + 0.8], [R, back + 1.1], [R, L / 2]], 48), finish);
      around(14, () => new THREE.BoxGeometry(0.42, 0.035, (2 * Math.PI * exit / 14) * 1.08).rotateZ(0.18).translate(0, exit * 1.02, 0), darkMetal, back - 0.1);
      blades(R * 0.93, L / 2 - 0.08, coneMetal);
      ring(R, 0.04, L / 2, darkMetal);
      flame = add(new THREE.ConeGeometry(exit * 0.9, 2.2, 20, 1, true).rotateZ(Math.PI / 2), additive(0xff8a3a, 0), back - 1.15);
      flame.visible = false;
    } else if (kind === 'burner') {
      const R = part.look.bodyRadius, L = part.look.length * 0.32;
      add(latheAlongX([[R, -L / 2], [R * 1.02, 0], [R, L / 2]], 48), finish);
      add(new THREE.CircleGeometry(R * 0.97, 40).rotateY(Math.PI / 2), intakeDark, L / 2 - 0.16);
      glow = new THREE.MeshBasicMaterial({ color: 0xff7a1c });
      ring(R * 0.62, R * 0.13, L / 2 - 0.1, glow);
      around(10, () => new THREE.SphereGeometry(R * 0.09, 12, 8).translate(0, R * 0.62, 0), chrome, L / 2);
      ring(R, 0.04, L / 2, darkMetal);
    } else {
      const r = 0.6 * (1 + part.look.bulge);
      add(latheAlongX([[0.6, -0.95], [r, -0.35], [0.62, 0.45], [0.76, 0.8], [0.78, 0.9], [0.72, 0.95], [0.64, 0.83], [0.58, 0.4]], 48), finish);
      ring(0.6, 0.04, -0.95, darkMetal);
      ring(0.75, 0.045, 0.93, chrome);
      add(new THREE.CircleGeometry(0.6, 32).rotateY(Math.PI / 2), intakeDark, 0.5);
      blades(0.6, 0.72, coneMetal);
    }
    return { root, wheel, glow, flame, dispose() { freeModel(root); } };
  }

  /* ---------- Whole pod ---------- */

  /** A spec as one engine of a kitbashed pod sees it: its own paint, and as fat as it is. The same spec for any other pod. */
  function oneEngine(spec, looks) {
    const { paint, accent, pattern, fat, slim } = looks ?? {};
    if (!paint && !accent && !pattern && !fat && !slim) return spec;
    const e = spec.engine, livery = { ...spec.livery, ...(paint ? { base: paint } : {}), ...(accent ? { accent } : {}), ...(pattern ? { pattern } : {}) };
    return { ...spec, livery, engine: { ...e, ...(fat ? { bodyRadius: e.bodyRadius * fat, intakeRadius: e.intakeRadius * fat } : {}), ...(slim ? { slim, bulge: 0, casing: null, intakeRadius: e.bodyRadius * (fat ?? 1) * 0.6 } : {}) } };
  }

  /**
   * Builds a pod from a spec. Engines sit ahead of the centre, cockpit behind, as in the game.
   * options.textureSize: livery canvas width in pixels (1024 for close-ups, 512 is plenty in a race).
   * options.race: fewer, bigger meshes, with no part slots to click on.
   * options.look: one maker's look for all of it, whatever its parts (makerLooks.js).
   *
   * Returns handles for animating it:
   *   root, body            position/heading group, and the bank/pitch group inside it
   *   engines[i]            { group, base, exhaust, exhaustMaterial, flame, diamonds, diamondMaterials, material, reverserPivots, airBrakes, vents, fine }, left then right
   *   engineRadius          radius of the engine bodies
   *   cockpit, cockpitBase  cockpit group and its rest position
   *   dropTanks             groups on the cockpit that fall away in a race, if it has any
   *   links                 group holding the cables or struts (hide it when the pod breaks up)
   *   linkList              the individual links, for the game's pod rig to bend (see buildLinks)
   *   updateLinks()         call after moving engines or cockpit so links stay attached
   *   dispose()             frees GPU memory
   * An engine's fine is a group of small detail that can be hidden when the pod is far off, or null.
   * An engine's vents (null if it has none) are { group, mouths, set(open, glow, shake, time) }: see vents.js.
   * Pieces that belong to one part slot carry it in userData.slot (the hangar uses it for clicks).
   */
  function buildPod(spec, { textureSize = 1024, race = false, look = undefined } = {}) {
    const root = new THREE.Group();          // position and heading
    const body = new THREE.Group();          // bank and pitch
    root.add(body);
    const seed = (spec.livery.number * 7919 + spec.livery.pattern.length * 31) | 0;
    const engineX = spec.cockpit.distance * 0.4;
    const cockpitX = -spec.cockpit.distance * 0.6;

    // Both engines use the same painted texture (half the texture memory) unless they don't match, but each
    // has its own material so it can glow with its own heat.
    const looks = looksOf(spec, look);
    const paintEngine = (/** @type {any} */ spec, /** @type {any} */ looks) => {
      const layout = engineVents(spec), { profile, back, front } = engineProfile(spec.engine);
      return paintMaterial(spec.livery, {
        hidden: hiddenBy(looks?.intake, spec),
        cut: layout && ((g) => cutVents(g, layout, (x) => bodyRadiusAt(profile, x), (x) => (front - x) / (front - back - 0.12))),
        circumference: 2 * Math.PI * spec.engine.bodyRadius, length: spec.engine.length, kind: 'engine', seed, textureSize });
    };
    const pair = !Array.isArray(looks?.engines), shared = pair ? paintEngine(oneEngine(spec, engineLooks(looks, 1)), engineLooks(looks, 1)) : null;
    const engines = [-1, 1].map((side) => {
      const own = engineLooks(looks, side), engineSpec = oneEngine(spec, own);
      const engine = buildEngine(engineSpec, side, !shared ? paintEngine(engineSpec, own) : side < 0 ? shared : shared.clone(), own, { merged: race });
      engine.base = new THREE.Vector3(engineX, 0, side * (spec.engine.spacing + EXTRA_GAP));
      engine.group.position.copy(engine.base);
      body.add(engine.group);
      return engine;
    });
    const cockpit = buildCockpit(spec, seed + 1, textureSize, looks);
    const cockpitBase = new THREE.Vector3(cockpitX, 0, 0);
    cockpit.group.position.copy(cockpitBase);
    body.add(cockpit.group);
    const links = buildLinks(spec, engines, cockpit.group, looks);
    body.add(links.group);
    // A legendary pod: whatever makes it look like nothing else.
    if (spec.body) dressLegend(spec, engines.map((e) => e.group), cockpit.group);

    root.traverse((/** @type {any} */ o) => {
      if (o.isMesh && !o.userData.noShadow && o.material.blending !== THREE.AdditiveBlending) { o.castShadow = true; o.receiveShadow = true; }
    });

    return {
      root, body, engines, cockpit: cockpit.group, cockpitBase, dropTanks: cockpit.dropTanks, links: links.group,
      engineRadius: spec.engine.bodyRadius, linkList: links.list, updateLinks: links.update,
      dispose() {
        freeModel(root);
      },
    };
  }

  /** How far the air brake petals swing out when fully open (radians). */
  const AIR_BRAKE_SWING = 1.15;

  return { buildPod, buildPart, buildPiece, engineProfile, AIR_BRAKE_SWING };
})();
