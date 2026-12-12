import * as THREE from 'three';
import {
  CASUAL_BOTTOMS,
  CASUAL_SHOES,
  CASUAL_TOPS,
  HAIR_COLORS,
  findBoots,
  findGloves,
  findGoggles,
  findHelmet,
  findJacket,
  findPants,
  findSkis,
} from '../data/catalog';
import type { AppearanceConfig, CatalogItemBase, PoseId, SkiGearSelection } from '../types/game';

// Warm luminous caramel-chestnut complexion inspired by Jhas's photos
const SKIN_HEX = '#925b3d';

// ============================================================================
// PROCEDURAL SCULPTED GEOMETRY HELPERS (SIMS 4–STYLE ORGANIC ANATOMY)
// ============================================================================

/**
 * Creates a sculpted realistic feminine oval head (tapered jawline, delicate chin,
 * subtle cheekbones, organic cranial curve) with front face aligned to +Z (u = 0.5).
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 40, 32);
  // Rotate so UV u=0.5 sits cleanly along +Z (front of face!)
  geo.rotateY(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Base graceful feminine head proportions (slimmer & more oval than a toy sphere!)
    let sx = 0.112;
    let sy = 0.146;
    let sz = 0.123;

    // Taper lower jaw smoothly into a graceful feminine chin
    if (y < -0.08) {
      const t = Math.min(1, (-y - 0.08) / 0.92);
      const jawTaper = 1 - 0.34 * Math.pow(t, 1.35);
      sx *= jawTaper;
      // Gently bring chin forward & slightly narrow depth under jaw
      if (z > 0) {
        sz *= 1 - 0.12 * t;
        z += 0.055 * Math.sin(t * Math.PI);
      } else {
        sz *= 1 - 0.25 * t;
      }
    }

    // High radiant cheekbones (subtle contour on upper-mid cheeks)
    if (y > -0.25 && y < 0.18 && z > 0.2) {
      const cheekY = 1 - Math.abs(y + 0.04) / 0.22;
      const cheekSide = Math.sin(Math.min(1, Math.abs(x) * 1.35) * Math.PI);
      const boost = Math.max(0, cheekY) * cheekSide * 0.055;
      sx += boost * 0.1;
      sz += boost * 0.08;
    }

    // Subtle back-of-cranium fullness for realistic profile
    if (z < 0 && y > -0.15) {
      sz *= 1.07;
    }

    // Slight gentle temple narrowing above eyebrows
    if (y > 0.22 && z > 0.1) {
      const ft = Math.min(1, (y - 0.22) / 0.78);
      sx *= 1 - 0.07 * ft;
    }

    pos.setXYZ(i, x * sx, y * sy, z * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smoothly interpolated anatomical profile helper for sculpted torsos & outerwear.
 */
function sampleProfile(stops: [number, number][], t: number): number {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, v0] = stops[i];
    const [t1, v1] = stops[i + 1];
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0);
      const smooth = u * u * (3 - 2 * u);
      return v0 + (v1 - v0) * smooth;
    }
  }
  return stops[stops.length - 1][1];
}

/**
 * Builds an organic Sims-style sculpted feminine torso (hips -> defined waist -> bust ->
 * sloping shoulders -> neck collar) with u=0.5 cleanly facing +Z.
 */
function createSculptedTorsoGeometry(opts: {
  height?: number;
  puff?: number;
  quilted?: boolean;
  openFrontArc?: number; // e.g., Math.PI * 1.45 for open coat/overshirt
  hemFlare?: number;
  waistSlim?: number;
}): THREE.BufferGeometry {
  const height = opts.height ?? 0.52;
  const puff = opts.puff ?? 1.0;
  const hemFlare = opts.hemFlare ?? 1.0;
  const waistSlim = opts.waistSlim ?? 1.0;

  const hasGap = opts.openFrontArc !== undefined;
  const thetaLen = opts.openFrontArc ?? Math.PI * 2;
  // In Three.js CylinderGeometry, theta = 0 faces +Z (front).
  // When openFrontArc is set, start past the front gap so the opening faces +Z directly!
  const thetaStart = hasGap ? (Math.PI * 2 - thetaLen) / 2 : 0;

  const geo = new THREE.CylinderGeometry(1, 1, height, 36, 26, hasGap, thetaStart, thetaLen);
  if (!hasGap) {
    // Closed jackets/tops rotate by PI so texture seam-opposite u = 0.5 (front zipper) sits on +Z
    geo.rotateY(Math.PI);
  }

  const rxStops: [number, number][] = [
    [0.0, 0.156 * hemFlare],
    [0.14, 0.142],
    [0.34, 0.108 * waistSlim],
    [0.54, 0.126],
    [0.72, 0.142],
    [0.86, 0.156],
    [0.94, 0.106],
    [1.0, 0.052],
  ];
  const rzStops: [number, number][] = [
    [0.0, 0.104 * hemFlare],
    [0.14, 0.096],
    [0.34, 0.078 * waistSlim],
    [0.54, 0.092],
    [0.72, 0.106],
    [0.86, 0.082],
    [0.94, 0.064],
    [1.0, 0.048],
  ];

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const y = pos.getY(i);
    const uz = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y + height / 2) / height, 0, 1);

    let rx = sampleProfile(rxStops, t) * puff;
    let rz = sampleProfile(rzStops, t) * puff;

    // Gentle quilted puffer channels for Bogner Saelly2 & Black City Parka
    if (opts.quilted && t > 0.06 && t < 0.88) {
      const wave = Math.sin(t * Math.PI * 10) * 0.0065;
      rx += wave;
      rz += wave;
    }

    // Subtle natural feminine bust & lower-back curve
    let zShift = 0;
    if (uz > 0 && t > 0.45 && t < 0.84) {
      const bustBell = Math.sin(((t - 0.45) / 0.39) * Math.PI);
      const sideSoft = Math.max(0, 1 - Math.pow(ux * 1.1, 2));
      zShift += bustBell * (0.016 + 0.01 * sideSoft) * (puff > 1.08 ? 0.72 : 1.0);
    }
    if (uz < 0 && t > 0.22 && t < 0.48) {
      // Gentle natural sway in small of back
      const backCurve = Math.sin(((t - 0.22) / 0.26) * Math.PI);
      zShift += backCurve * 0.01;
    }

    pos.setXYZ(i, ux * rx, y + height / 2, uz * rz + zShift);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Organic sculpted Lathe limb segment (upper arm, forearm, thigh, calf/flared pant leg).
 */
function createSculptedLimbGeometry(
  profile: [number, number][], // [yFromTop (0..length), radius]
  radialSegments = 18
): THREE.BufferGeometry {
  const pts = profile.map(([drop, r]) => new THREE.Vector2(Math.max(0.002, r), -drop));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Realistic Sims 4–style high-resolution 1024x1024 face texture inspired by Jhas's photos!
 * Supports open eyes & soft closed blink frame for lifelike blinking!
 */
function createSimsFaceTexture(closedEyes = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Rich luminous caramel base matching Jhas's photos
  ctx.fillStyle = SKIN_HEX;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle natural facial lighting & warm golden-honey glow on forehead, nose bridge & cheeks
  const centerGlow = ctx.createRadialGradient(512, 470, 20, 512, 505, 250);
  centerGlow.addColorStop(0, 'rgba(204, 140, 100, 0.36)');
  centerGlow.addColorStop(0.55, 'rgba(164, 104, 68, 0.14)');
  centerGlow.addColorStop(1, 'rgba(105, 58, 35, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(220, 220, 584, 580);

  // Gentle temple & jaw soft shading for sculptural realism
  const contour = ctx.createRadialGradient(512, 510, 145, 512, 510, 290);
  contour.addColorStop(0, 'rgba(0,0,0,0)');
  contour.addColorStop(1, 'rgba(72, 37, 20, 0.24)');
  ctx.fillStyle = contour;
  ctx.fillRect(150, 200, 724, 650);

  // Soft warm terracotta-rose cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 52);
    g.addColorStop(0, 'rgba(198, 92, 84, 0.30)');
    g.addColorStop(1, 'rgba(198, 92, 84, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(426, 558);
  drawBlush(598, 558);

  // Delicate painted hairline baby hairs along upper forehead for seamless hair blend
  ctx.strokeStyle = 'rgba(26, 17, 13, 0.42)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = -4; i <= 4; i++) {
    const bx = 512 + i * 26;
    ctx.beginPath();
    ctx.moveTo(bx, 344 + Math.abs(i) * 5);
    ctx.quadraticCurveTo(bx + i * 4, 365 + Math.abs(i) * 5, bx + i * 8, 372 + Math.abs(i) * 6);
    ctx.stroke();
  }

  // Natural feathered softly arched eyebrows
  const drawBrow = (side: -1 | 1) => {
    ctx.save();
    ctx.strokeStyle = '#1b110d';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(512 + side * 26, 446);
    ctx.quadraticCurveTo(512 + side * 66, 428, 512 + side * 104, 444);
    ctx.stroke();

    // Soft outer brow tail taper
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(512 + side * 98, 442);
    ctx.lineTo(512 + side * 116, 454);
    ctx.stroke();
    ctx.restore();
  };
  drawBrow(-1);
  drawBrow(1);

  // Expressive Sims 4–style almond dark espresso eyes (or gentle blink!)
  const drawEye = (cx: number, cy: number, side: -1 | 1) => {
    // Soft warm brown eyeshadow shading above crease
    const lidGrad = ctx.createRadialGradient(cx, cy - 8, 4, cx, cy - 10, 36);
    lidGrad.addColorStop(0, 'rgba(84, 46, 28, 0.32)');
    lidGrad.addColorStop(1, 'rgba(84, 46, 28, 0)');
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 10, 34, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upper eyelid crease
    ctx.strokeStyle = 'rgba(62, 32, 18, 0.55)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy - 14);
    ctx.quadraticCurveTo(cx, cy - 32, cx + 28, cy - 12);
    ctx.stroke();

    if (closedEyes) {
      // Soft closed-eye curved lashes during natural blink!
      ctx.strokeStyle = '#130b08';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 28, cy + 2);
      ctx.quadraticCurveTo(cx, cy + 16, cx + 28, cy + 2);
      ctx.stroke();
      return;
    }

    // Almond sclera shape
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - 29, cy + 3);
    ctx.quadraticCurveTo(cx, cy - 23, cx + 29, cy + 1);
    ctx.quadraticCurveTo(cx, cy + 19, cx - 29, cy + 3);
    ctx.closePath();
    ctx.fillStyle = '#faf7f3';
    ctx.fill();
    ctx.clip();

    // Subtle top lid shadow inside sclera
    ctx.fillStyle = 'rgba(56, 36, 28, 0.18)';
    ctx.fillRect(cx - 32, cy - 24, 64, 15);

    // Rich layered espresso-brown iris
    const irisGrad = ctx.createRadialGradient(cx, cy + 2, 3, cx, cy, 17);
    irisGrad.addColorStop(0, '#462615');
    irisGrad.addColorStop(0.65, '#26130a');
    irisGrad.addColorStop(1, '#120804');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 15.8, 0, Math.PI * 2);
    ctx.fill();

    // Pupil
    ctx.fillStyle = '#090503';
    ctx.beginPath();
    ctx.arc(cx, cy - 1, 8.0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright Sims-style eye sparkles!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 5.2, cy - 5.2, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 5.5, cy + 3.8, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Delicate lower lash waterline
    ctx.strokeStyle = 'rgba(42, 22, 14, 0.42)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 4);
    ctx.quadraticCurveTo(cx, cy + 17, cx + 26, cy + 3);
    ctx.stroke();

    // Lush curved upper eyelash line + outer wing
    ctx.strokeStyle = '#110906';
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 29, cy + 3);
    ctx.quadraticCurveTo(cx, cy - 22, cx + 31 * (side > 0 ? 1.06 : 1), cy - (side > 0 ? 2 : 0));
    ctx.stroke();

    // Delicate individual lash flicks at outer corner
    const outerX = cx + side * 27;
    ctx.lineWidth = 3.2;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(outerX - side * k * 4, cy - 2 - k * 3);
      ctx.lineTo(outerX + side * (7 - k), cy - 9 - k * 3);
      ctx.stroke();
    }
  };
  drawEye(454, 492, -1);
  drawEye(570, 492, 1);

  // Subtle sculpted nose shading & bright bridge highlight
  const bridgeGlow = ctx.createLinearGradient(512, 495, 512, 558);
  bridgeGlow.addColorStop(0, 'rgba(226, 170, 130, 0.34)');
  bridgeGlow.addColorStop(1, 'rgba(226, 170, 130, 0.08)');
  ctx.fillStyle = bridgeGlow;
  ctx.beginPath();
  ctx.ellipse(512, 528, 7, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft nostril shadows
  ctx.fillStyle = 'rgba(68, 34, 18, 0.38)';
  ctx.beginPath();
  ctx.ellipse(498, 560, 7, 4, -0.25, 0, Math.PI * 2);
  ctx.ellipse(526, 560, 7, 4, 0.25, 0, Math.PI * 2);
  ctx.fill();

  // Radiant warm Jhas smile (natural full lips, warm rose-berry gloss, pearly teeth!)
  // Soft smile laugh-line dimples
  ctx.strokeStyle = 'rgba(86, 44, 24, 0.25)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(454, 608, 12, Math.PI * 0.65, Math.PI * 1.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(570, 608, 12, -Math.PI * 0.28, Math.PI * 0.35);
  ctx.stroke();

  // Full lip base contour
  ctx.fillStyle = '#893b40';
  ctx.beginPath();
  ctx.moveTo(462, 602);
  ctx.quadraticCurveTo(494, 584, 512, 594);
  ctx.quadraticCurveTo(530, 584, 562, 602);
  ctx.quadraticCurveTo(512, 654, 462, 602);
  ctx.fill();

  // Warm radiant white teeth smile
  ctx.fillStyle = '#fffdfa';
  ctx.beginPath();
  ctx.moveTo(473, 605);
  ctx.quadraticCurveTo(512, 601, 551, 605);
  ctx.quadraticCurveTo(512, 632, 473, 605);
  ctx.fill();

  // Upper lip Cupid's bow definition
  ctx.fillStyle = '#8d3d43';
  ctx.beginPath();
  ctx.moveTo(461, 602);
  ctx.quadraticCurveTo(492, 585, 512, 594);
  ctx.quadraticCurveTo(532, 585, 563, 602);
  ctx.quadraticCurveTo(512, 609, 461, 602);
  ctx.fill();

  // Lower lip warm rose & soft satin gloss highlight
  ctx.fillStyle = '#a85157';
  ctx.beginPath();
  ctx.moveTo(471, 619);
  ctx.quadraticCurveTo(512, 651, 553, 619);
  ctx.quadraticCurveTo(512, 633, 471, 619);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 232, 224, 0.45)';
  ctx.beginPath();
  ctx.ellipse(512, 633, 21, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createJacketTexture(item: CatalogItemBase): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = item.primaryColor;
  ctx.fillRect(0, 0, 512, 512);

  if (item.pattern === 'colorblock') {
    ctx.fillStyle = item.secondaryColor;
    ctx.fillRect(0, 0, 512, 185);
    ctx.fillStyle = item.accentColor;
    ctx.fillRect(0, 178, 512, 32);
  } else if (item.pattern === 'stripe') {
    ctx.fillStyle = item.secondaryColor;
    ctx.fillRect(0, 350, 512, 162);
    ctx.fillStyle = item.accentColor;
    ctx.fillRect(0, 228, 512, 22);
    ctx.fillRect(0, 260, 512, 9);
  } else if (item.pattern === 'chevron') {
    ctx.fillStyle = item.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(256, 155);
    ctx.lineTo(512, 0);
    ctx.lineTo(512, 90);
    ctx.lineTo(256, 245);
    ctx.lineTo(0, 90);
    ctx.closePath();
    ctx.fill();
  } else if (item.pattern === 'floral') {
    for (let i = 0; i < 36; i++) {
      const x = (i * 97) % 512;
      const y = (i * 131) % 512;
      ctx.fillStyle = item.secondaryColor;
      ctx.beginPath();
      ctx.arc(x, y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = item.accentColor;
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tailored princess seam lines & quilted baffle channels
  if (item.finish === 'quilted' || item.finish === 'glossy') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 4;
    for (let y = 52; y < 512; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  // Tailored waist pockets & sleek metallic center zip (at u = 0.5 => x = 256)
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(250, 0, 12, 512);
  ctx.fillStyle = item.accentColor;
  ctx.fillRect(253, 0, 6, 512);

  // Subtle zip pocket accents on both sides of waist
  ctx.strokeStyle = item.accentColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(196, 330);
  ctx.lineTo(212, 412);
  ctx.moveTo(316, 330);
  ctx.lineTo(300, 412);
  ctx.stroke();

  // Chic chest alpine brand emblem patch
  ctx.fillStyle = item.accentColor;
  ctx.fillRect(292, 138, 42, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCableKnitTexture(primary: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, 512);

  // Fine cozy cable-knit braids with soft highlights & knit ribbing at bottom hem
  for (let col = 24; col < 512; col += 48) {
    ctx.strokeStyle = 'rgba(20, 42, 78, 0.14)';
    ctx.lineWidth = 8;
    for (let y = 0; y < 460; y += 34) {
      ctx.beginPath();
      ctx.moveTo(col - 7, y);
      ctx.quadraticCurveTo(col + 10, y + 17, col - 7, y + 34);
      ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    for (let y = 0; y < 460; y += 34) {
      ctx.beginPath();
      ctx.moveTo(col - 9, y);
      ctx.quadraticCurveTo(col + 8, y + 17, col - 9, y + 34);
      ctx.stroke();
    }
  }
  // Ribbed knit hem band
  ctx.fillStyle = 'rgba(20, 42, 78, 0.08)';
  ctx.fillRect(0, 464, 512, 48);
  for (let x = 0; x < 512; x += 10) {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(x, 464, 4, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSkiTopSheetTexture(ski: CatalogItemBase): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = ski.primaryColor;
  ctx.fillRect(0, 0, 128, 512);

  ctx.fillStyle = ski.secondaryColor;
  ctx.beginPath();
  ctx.moveTo(0, 55);
  ctx.lineTo(128, 120);
  ctx.lineTo(128, 210);
  ctx.lineTo(0, 145);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = ski.accentColor;
  ctx.fillRect(0, 310, 128, 30);
  ctx.fillStyle = ski.secondaryColor;
  ctx.fillRect(20, 355, 88, 110);

  ctx.save();
  ctx.translate(64, 240);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = ski.accentColor;
  ctx.font = 'bold 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ski.brand, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Smooth vertex-colored curved 3D braid strand (espresso roots -> optional warm honey-gold tips!)
 */
function createBraidStrandMesh(
  points: THREE.Vector3[],
  radius: number,
  baseColor: THREE.Color,
  tipColor: THREE.Color
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const tubularSegs = 20;
  const radialSegs = 6;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  // Gentle rope-twist undulation + smooth tip taper & honey ombre gradient!
  const vertsPerRing = radialSegs + 1;
  for (let ring = 0; ring <= tubularSegs; ring++) {
    const t = ring / tubularSegs;
    const center = curve.getPointAt(t);
    const twistPulse = 1 + Math.sin(t * Math.PI * 16) * 0.12;
    const tipTaper = t > 0.85 ? 1 - ((t - 0.85) / 0.15) * 0.52 : 1;
    const ombreMix = t > 0.62 ? Math.pow((t - 0.62) / 0.38, 1.2) : 0;
    tmpColor.copy(baseColor).lerp(tipColor, ombreMix);

    for (let r = 0; r < vertsPerRing; r++) {
      const idx = ring * vertsPerRing + r;
      const vx = pos.getX(idx);
      const vy = pos.getY(idx);
      const vz = pos.getZ(idx);
      const scale = twistPulse * tipTaper;
      pos.setXYZ(
        idx,
        center.x + (vx - center.x) * scale,
        center.y + (vy - center.y) * scale,
        center.z + (vz - center.z) * scale
      );
      colors[idx * 3] = tmpColor.r;
      colors[idx * 3 + 1] = tmpColor.g;
      colors[idx * 3 + 2] = tmpColor.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.56,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Creates a sleek contoured alpine shoe / sneaker or ski boot mesh!
 */
function createContouredFootwear(opts: {
  isSkiBoot: boolean;
  primary: string;
  secondary: string;
  accent: string;
}): THREE.Group {
  const g = new THREE.Group();

  if (opts.isSkiBoot) {
    const bootMat = new THREE.MeshStandardMaterial({
      color: opts.primary,
      roughness: 0.32,
      metalness: 0.16,
    });
    const buckleMat = new THREE.MeshStandardMaterial({
      color: opts.secondary,
      roughness: 0.24,
      metalness: 0.72,
    });
    const soleMat = new THREE.MeshStandardMaterial({ color: '#1a1c21', roughness: 0.72 });

    // Angled athletic alpine cuff
    const cuff = new THREE.Mesh(
      createSculptedLimbGeometry([
        [0.0, 0.056],
        [0.08, 0.054],
        [0.18, 0.052],
        [0.21, 0.048],
      ]),
      bootMat
    );
    cuff.position.set(0, 0.21, -0.005);
    cuff.rotation.x = 0.09;
    cuff.castShadow = true;

    // Contoured shell lower foot + rounded ski toe
    const footMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.115, 6, 12), bootMat);
    footMain.rotation.x = Math.PI / 2;
    footMain.scale.set(1.06, 1.0, 0.88);
    footMain.position.set(0, 0.052, 0.058);
    footMain.castShadow = true;

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.022, 0.225), soleMat);
    sole.position.set(0, 0.011, 0.052);

    // Metallic BOA / Alpine micro-buckles
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.059, 0.058, 0.026, 14), buckleMat);
    strap.position.set(0, 0.175, 0.004);
    const buckleLow = new THREE.Mesh(new THREE.BoxGeometry(0.104, 0.018, 0.028), buckleMat);
    buckleLow.position.set(0, 0.095, 0.055);
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.014, 12),
      new THREE.MeshStandardMaterial({ color: opts.accent, metalness: 0.85, roughness: 0.2 })
    );
    dial.rotation.z = Math.PI / 2;
    dial.position.set(0.052, 0.12, 0.03);

    g.add(cuff, footMain, sole, strap, buckleLow, dial);
  } else {
    // Sleek sculpted casual sneaker or shearling ankle boot
    const upperMat = new THREE.MeshStandardMaterial({ color: opts.primary, roughness: 0.62 });
    const soleMat = new THREE.MeshStandardMaterial({ color: opts.secondary, roughness: 0.78 });

    const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.06, 12), upperMat);
    ankleCollar.position.set(0, 0.075, -0.006);

    const toeCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.041, 0.11, 6, 12), upperMat);
    toeCap.rotation.x = Math.PI / 2;
    toeCap.scale.set(1.0, 1.0, 0.76);
    toeCap.position.set(0, 0.042, 0.052);
    toeCap.castShadow = true;

    const outsole = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.115, 4, 12), soleMat);
    outsole.rotation.x = Math.PI / 2;
    outsole.scale.set(1.05, 1.02, 0.34);
    outsole.position.set(0, 0.014, 0.052);

    g.add(ankleCollar, toeCap, outsole);
  }
  return g;
}

// ============================================================================
// MAIN JHAS 3D CHARACTER CLASS (SIMS 4–STYLE ARTICULATED FIGURE)
// ============================================================================

export class JhasCharacter {
  public readonly root: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly hipsGroup: THREE.Group;
  private readonly torsoGroup: THREE.Group;
  private readonly headGroup: THREE.Group;

  // Articulated 2-joint Arms & Legs for lifelike Sims motion!
  private readonly leftArmPivot: THREE.Group;
  private readonly leftElbowPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly rightElbowPivot: THREE.Group;

  private readonly leftLegPivot: THREE.Group;
  private readonly leftKneePivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;
  private readonly rightKneePivot: THREE.Group;

  private readonly hairContainer: THREE.Group;
  private readonly accessoryContainer: THREE.Group;
  private readonly helmetContainer: THREE.Group;
  private readonly gogglesContainer: THREE.Group;
  private readonly skisContainer: THREE.Group;
  private readonly polesLeftContainer: THREE.Group;
  private readonly polesRightContainer: THREE.Group;
  private readonly drinkContainer: THREE.Group;
  private readonly earringsContainer: THREE.Group;

  private readonly plumbobGroup: THREE.Group;
  private readonly plumbobMesh: THREE.Mesh;
  private readonly plumbobMaterial: THREE.MeshStandardMaterial;

  private readonly skinMat: THREE.MeshStandardMaterial;
  private readonly faceMat: THREE.MeshStandardMaterial;
  private readonly faceTexOpen: THREE.CanvasTexture;
  private readonly faceTexBlink: THREE.CanvasTexture;

  private appearance: AppearanceConfig;
  private gear: SkiGearSelection;
  private gogglesDown = false;
  private skisAttached = false;
  private showPlumbob = true;
  private activePose: PoseId = 'idle';
  private twirlTimer = 0;
  private sipTimer = 0;
  private animTime = 0;
  private nextBlinkAt = 2.6;
  private blinkRemaining = 0;

  constructor(initialAppearance: AppearanceConfig, initialGear: SkiGearSelection) {
    this.appearance = { ...initialAppearance };
    this.gear = { ...initialGear };

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    // Realistic Sims 4 vertical skeleton proportions (~1.74m total height!)
    this.hipsGroup = new THREE.Group();
    this.hipsGroup.position.set(0, 0.91, 0);
    this.bodyGroup.add(this.hipsGroup);

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.0, 0);
    this.hipsGroup.add(this.torsoGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.565, 0);
    this.torsoGroup.add(this.headGroup);

    // Shoulders & Elbows tucked cleanly into sculpted torso shoulders
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(0.148, 0.452, 0);
    this.torsoGroup.add(this.leftArmPivot);

    this.leftElbowPivot = new THREE.Group();
    this.leftElbowPivot.position.set(0, -0.255, 0);
    this.leftArmPivot.add(this.leftElbowPivot);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(-0.148, 0.452, 0);
    this.torsoGroup.add(this.rightArmPivot);

    this.rightElbowPivot = new THREE.Group();
    this.rightElbowPivot.position.set(0, -0.255, 0);
    this.rightArmPivot.add(this.rightElbowPivot);

    // Hips & Knees
    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(0.088, 0.0, 0);
    this.hipsGroup.add(this.leftLegPivot);

    this.leftKneePivot = new THREE.Group();
    this.leftKneePivot.position.set(0, -0.42, 0);
    this.leftLegPivot.add(this.leftKneePivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(-0.088, 0.0, 0);
    this.hipsGroup.add(this.rightLegPivot);

    this.rightKneePivot = new THREE.Group();
    this.rightKneePivot.position.set(0, -0.42, 0);
    this.rightLegPivot.add(this.rightKneePivot);

    this.hairContainer = new THREE.Group();
    this.accessoryContainer = new THREE.Group();
    this.helmetContainer = new THREE.Group();
    this.gogglesContainer = new THREE.Group();
    this.earringsContainer = new THREE.Group();
    this.headGroup.add(
      this.hairContainer,
      this.accessoryContainer,
      this.helmetContainer,
      this.gogglesContainer,
      this.earringsContainer
    );

    this.skisContainer = new THREE.Group();
    this.bodyGroup.add(this.skisContainer);

    this.polesLeftContainer = new THREE.Group();
    this.polesRightContainer = new THREE.Group();
    this.drinkContainer = new THREE.Group();

    this.skinMat = new THREE.MeshStandardMaterial({
      color: SKIN_HEX,
      roughness: 0.5,
      metalness: 0.04,
    });
    this.faceTexOpen = createSimsFaceTexture(false);
    this.faceTexBlink = createSimsFaceTexture(true);
    this.faceMat = new THREE.MeshStandardMaterial({
      map: this.faceTexOpen,
      roughness: 0.46,
      metalness: 0.03,
    });

    this.buildHeadBase();

    // Iconic spinning glowing Sims Plumbob above her head
    this.plumbobGroup = new THREE.Group();
    this.plumbobGroup.position.set(0, 1.98, 0);
    this.plumbobMaterial = new THREE.MeshStandardMaterial({
      color: '#34e865',
      emissive: '#1bbf4b',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.92,
    });
    const plumbobGeo = new THREE.OctahedronGeometry(0.095, 0);
    plumbobGeo.scale(0.75, 1.38, 0.75);
    this.plumbobMesh = new THREE.Mesh(plumbobGeo, this.plumbobMaterial);
    this.plumbobGroup.add(this.plumbobMesh);

    const edgeGeo = new THREE.EdgesGeometry(plumbobGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: '#caffd8', transparent: true, opacity: 0.7 });
    this.plumbobMesh.add(new THREE.LineSegments(edgeGeo, edgeMat));
    this.root.add(this.plumbobGroup);

    this.rebuildAll();
  }

  private buildHeadBase(): void {
    // Slender graceful neck transitioning naturally into collarbone
    const neckGeo = createSculptedLimbGeometry([
      [0.0, 0.044],
      [0.06, 0.042],
      [0.11, 0.054],
      [0.14, 0.074],
    ]);
    const neck = new THREE.Mesh(neckGeo, this.skinMat);
    neck.position.set(0, 0.04, -0.005);
    neck.castShadow = true;
    this.headGroup.add(neck);

    // Sculpted Sims 4–style oval head with delicate jawline & cheekbones!
    const headGeo = createSculptedHeadGeometry();
    const headMesh = new THREE.Mesh(headGeo, this.faceMat);
    headMesh.position.set(0, 0.125, 0);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Delicate sculpted 3D nose bridge + soft rounded nose tip
    const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.022, 4, 8), this.skinMat);
    noseBridge.position.set(0, 0.122, 0.122);
    noseBridge.rotation.x = -0.18;
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0115, 10, 8), this.skinMat);
    noseTip.scale.set(1.08, 0.8, 0.92);
    noseTip.position.set(0, 0.106, 0.128);
    this.headGroup.add(noseBridge, noseTip);

    // Subtle contoured ears tucked naturally
    const earGeo = new THREE.SphereGeometry(0.021, 10, 10);
    earGeo.scale(0.42, 1.08, 0.72);
    const leftEar = new THREE.Mesh(earGeo, this.skinMat);
    leftEar.position.set(0.11, 0.118, -0.006);
    const rightEar = new THREE.Mesh(earGeo, this.skinMat);
    rightEar.position.set(-0.11, 0.118, -0.006);
    this.headGroup.add(leftEar, rightEar);

    // Signature small gold huggie hoop earrings
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e8c25c',
      roughness: 0.18,
      metalness: 0.92,
    });
    const hoopGeo = new THREE.TorusGeometry(0.014, 0.0032, 8, 16);
    const leftHoop = new THREE.Mesh(hoopGeo, goldMat);
    leftHoop.position.set(0.114, 0.094, 0.003);
    leftHoop.rotation.y = Math.PI / 2;
    const rightHoop = new THREE.Mesh(hoopGeo, goldMat);
    rightHoop.position.set(-0.114, 0.094, 0.003);
    rightHoop.rotation.y = Math.PI / 2;
    this.earringsContainer.add(leftHoop, rightHoop);
  }

  private clearGroup(g: THREE.Group, keep?: Set<THREE.Object3D>): void {
    for (let i = g.children.length - 1; i >= 0; i--) {
      if (!keep || !keep.has(g.children[i])) {
        g.remove(g.children[i]);
      }
    }
  }

  public updateConfig(
    appearance: AppearanceConfig,
    gear: SkiGearSelection,
    options?: { gogglesDown?: boolean; skisAttached?: boolean; triggerTwirl?: boolean }
  ): void {
    this.appearance = { ...appearance };
    this.gear = { ...gear };
    if (options?.gogglesDown !== undefined) this.gogglesDown = options.gogglesDown;
    if (options?.skisAttached !== undefined) this.skisAttached = options.skisAttached;
    if (options?.triggerTwirl) this.twirlTimer = 0.75;
    this.rebuildAll();
  }

  public setPlumbobVisible(visible: boolean): void {
    this.showPlumbob = visible;
    this.plumbobGroup.visible = visible;
  }

  public setMoodColor(mood: number, warmth: number): void {
    const score = Math.min(mood, warmth);
    if (score >= 82) {
      this.plumbobMaterial.color.set('#3ef06e');
      this.plumbobMaterial.emissive.set('#1ec94f');
    } else if (score >= 52) {
      this.plumbobMaterial.color.set('#96e843');
      this.plumbobMaterial.emissive.set('#6cb823');
    } else {
      this.plumbobMaterial.color.set('#56c8f5');
      this.plumbobMaterial.emissive.set('#2895cc');
    }
  }

  public setPose(pose: PoseId): void {
    this.activePose = pose;
  }

  public triggerSipDrink(cupColor: string, liquidColor: string, isGlass?: boolean): void {
    this.clearGroup(this.drinkContainer);
    const cupMat = new THREE.MeshStandardMaterial({
      color: cupColor,
      roughness: isGlass ? 0.1 : 0.4,
      metalness: isGlass ? 0.1 : 0.05,
      transparent: !!isGlass,
      opacity: isGlass ? 0.55 : 1,
    });
    const liqMat = new THREE.MeshStandardMaterial({
      color: liquidColor,
      roughness: 0.2,
      emissive: isGlass ? liquidColor : '#000000',
      emissiveIntensity: isGlass ? 0.25 : 0,
    });

    if (isGlass) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 0.08, 8), cupMat);
      stem.position.y = -0.04;
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), cupMat);
      bowl.scale.set(1, 1.2, 1);
      bowl.position.y = 0.028;
      const spritz = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), liqMat);
      spritz.position.y = 0.022;
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0028, 0.0028, 0.11, 6),
        new THREE.MeshStandardMaterial({ color: '#1b1d22' })
      );
      straw.position.set(0.012, 0.052, 0);
      straw.rotation.z = -0.22;
      this.drinkContainer.add(stem, bowl, spritz, straw);
    } else {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.082, 12), cupMat);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 12), liqMat);
      liquid.position.y = 0.036;
      this.drinkContainer.add(mug, liquid);
    }
    this.sipTimer = 2.6;
  }

  private rebuildAll(): void {
    this.earringsContainer.visible = this.appearance.goldHoops;
    this.buildTorsoAndArms();
    this.buildLegsAndFeet();
    this.buildHair();
    this.buildHeadwearAndAccessories();
    this.buildSkisAndPoles();
  }

  private buildTorsoAndArms(): void {
    this.clearGroup(this.torsoGroup, new Set([this.headGroup, this.leftArmPivot, this.rightArmPivot]));
    this.clearGroup(this.leftArmPivot, new Set([this.leftElbowPivot]));
    this.clearGroup(this.rightArmPivot, new Set([this.rightElbowPivot]));
    this.clearGroup(this.leftElbowPivot);
    this.clearGroup(this.rightElbowPivot);

    const skiJacket = findJacket(this.gear.jacketId);
    const gloves = findGloves(this.gear.glovesId);
    const casualTop = CASUAL_TOPS.find((t) => t.id === this.appearance.casualTop) ?? CASUAL_TOPS[0];

    let sleeveColor = casualTop.primary;
    let sleeveRoughness = 0.72;
    let sleeveMetalness = 0.05;
    let sleeveBulk = 1.0;
    let shortSleeve = false;
    let handMat: THREE.Material = this.skinMat;

    if (gloves) {
      handMat = new THREE.MeshStandardMaterial({
        color: gloves.primaryColor,
        roughness: 0.55,
        metalness: 0.08,
      });
    }

    if (skiJacket) {
      const jacketTex = createJacketTexture(skiJacket);
      const isGlossy = skiJacket.finish === 'glossy';
      const isQuilted = skiJacket.finish === 'quilted' || skiJacket.finish === 'glossy';
      const jacketMat = new THREE.MeshStandardMaterial({
        map: jacketTex,
        roughness: isGlossy ? 0.24 : 0.6,
        metalness: isGlossy ? 0.16 : 0.06,
      });
      sleeveColor =
        skiJacket.pattern === 'colorblock' ? skiJacket.secondaryColor : skiJacket.primaryColor;
      sleeveRoughness = isGlossy ? 0.26 : 0.62;
      sleeveMetalness = isGlossy ? 0.14 : 0.06;
      sleeveBulk = 1.24;

      // Tailored feminine insulated ski jacket hugging her sculpted silhouette!
      const jacketGeo = createSculptedTorsoGeometry({
        height: 0.55,
        puff: 1.15,
        quilted: isQuilted,
        hemFlare: 1.05,
        waistSlim: 1.08,
      });
      const jacketMesh = new THREE.Mesh(jacketGeo, jacketMat);
      jacketMesh.position.y = -0.02;
      jacketMesh.castShadow = true;
      this.torsoGroup.add(jacketMesh);

      // Stand-up fleece-lined alpine collar
      const collarMat = new THREE.MeshStandardMaterial({
        color: skiJacket.secondaryColor,
        roughness: 0.55,
      });
      const collar = new THREE.Mesh(
        createSculptedLimbGeometry([
          [0.0, 0.072],
          [0.04, 0.078],
          [0.085, 0.086],
        ]),
        collarMat
      );
      collar.position.set(0, 0.575, 0);
      this.torsoGroup.add(collar);

      // Chic cinched waist belt accent
      const accentMat = new THREE.MeshStandardMaterial({
        color: skiJacket.accentColor,
        roughness: 0.28,
        metalness: 0.6,
      });
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.012, 8, 28), accentMat);
      belt.rotation.x = Math.PI / 2;
      belt.scale.set(1.16, 0.88, 1);
      belt.position.set(0, 0.165, 0.004);
      this.torsoGroup.add(belt);

      // Folded alpine hood neatly resting behind collar
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 12), collarMat);
      hood.scale.set(1.08, 0.58, 0.78);
      hood.position.set(0, 0.505, -0.082);
      this.torsoGroup.add(hood);
    } else {
      // Photo-inspired tailored Sims casual outfits!
      if (casualTop.id === 'sky-cable-knit') {
        const knitTex = createCableKnitTexture(casualTop.primary, casualTop.accent);
        const knitMat = new THREE.MeshStandardMaterial({ map: knitTex, roughness: 0.86 });
        const sweaterGeo = createSculptedTorsoGeometry({
          height: 0.45,
          puff: 1.07,
          waistSlim: 1.06,
        });
        const sweater = new THREE.Mesh(sweaterGeo, knitMat);
        sweater.position.y = 0.075;
        sweater.castShadow = true;
        this.torsoGroup.add(sweater);
        sleeveBulk = 1.08;

        // Soft cream tee layering neatly peeking at hem & crew neckline (Photo 6!)
        const creamMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.82 });
        const teeHem = new THREE.Mesh(
          createSculptedTorsoGeometry({ height: 0.12, puff: 1.01, hemFlare: 1.02 }),
          creamMat
        );
        teeHem.position.y = -0.005;
        this.torsoGroup.add(teeHem);

        const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 20), creamMat);
        collarRing.rotation.x = Math.PI / 2;
        collarRing.position.set(0, 0.525, 0.004);
        this.torsoGroup.add(collarRing);
      } else if (casualTop.id === 'vienna-shearling') {
        // Burgundy buttoned cardigan + cream plush shearling jacket + black turtleneck (Photo 2!)
        const wineMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.74 });
        const coatMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.92 });
        const blackMat = new THREE.MeshStandardMaterial({ color: casualTop.accent, roughness: 0.7 });

        const cardigan = new THREE.Mesh(
          createSculptedTorsoGeometry({ height: 0.5, puff: 1.01 }),
          wineMat
        );
        cardigan.position.y = 0.02;
        this.torsoGroup.add(cardigan);

        // Delicate gold buttons down front of burgundy cardigan
        const btnMat = new THREE.MeshStandardMaterial({ color: '#e8c45e', metalness: 0.86, roughness: 0.2 });
        for (let i = 0; i < 4; i++) {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), btnMat);
          btn.position.set(0, 0.4 - i * 0.072, 0.106 - Math.abs(i - 1) * 0.007);
          this.torsoGroup.add(btn);
        }

        // Open shearling coat gracefully draped around sides & back (open on +Z front!)
        const coat = new THREE.Mesh(
          createSculptedTorsoGeometry({
            height: 0.56,
            puff: 1.12,
            hemFlare: 1.07,
            waistSlim: 1.1,
            openFrontArc: Math.PI * 1.46,
          }),
          coatMat
        );
        coat.position.y = -0.035;
        coat.castShadow = true;
        this.torsoGroup.add(coat);
        sleeveBulk = 1.14;

        // Sleek flat-lying shearling collar lapels framing the open burgundy cardigan
        const lapelMat = new THREE.MeshStandardMaterial({ color: '#e2d7c6', roughness: 0.94 });
        for (const s of [-1, 1]) {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.16, 0.016), lapelMat);
          lapel.position.set(s * 0.095, 0.43, 0.084);
          lapel.rotation.z = s * -0.28;
          lapel.rotation.y = s * 0.38;
          this.torsoGroup.add(lapel);
        }

        // Chic black turtleneck & sleek black leather gloves
        const turtle = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.075, 16), blackMat);
        turtle.position.set(0, 0.54, 0);
        this.torsoGroup.add(turtle);
        if (!gloves) handMat = blackMat;
      } else if (casualTop.id === 'espresso-scoop') {
        // Fitted chocolate top + graceful collarbone scoop + dainty gold pendant (Photo 1!)
        const topMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.72 });
        const top = new THREE.Mesh(createSculptedTorsoGeometry({ height: 0.49, puff: 1.0 }), topMat);
        top.position.y = 0.025;
        top.castShadow = true;
        this.torsoGroup.add(top);

        // Smooth collarbone scoop skin contour
        const scoopSkin = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), this.skinMat);
        scoopSkin.scale.set(1.18, 0.85, 0.65);
        scoopSkin.position.set(0, 0.46, 0.055);
        this.torsoGroup.add(scoopSkin);

        // Dainty gold chain + tiny gleaming pendant
        const goldMat = new THREE.MeshStandardMaterial({ color: '#e8c45e', metalness: 0.92, roughness: 0.18 });
        const chain = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.0025, 6, 20, Math.PI), goldMat);
        chain.rotation.x = Math.PI * 0.4;
        chain.rotation.z = Math.PI;
        chain.position.set(0, 0.485, 0.044);
        const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 8, 8), goldMat);
        pendant.position.set(0, 0.435, 0.098);
        this.torsoGroup.add(chain, pendant);
        shortSleeve = true;
      } else if (casualTop.id === 'city-puffer') {
        // Sleek tailored quilted black winter parka + cozy grey scarf (Photo 7!)
        const pufferMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.44 });
        const parka = new THREE.Mesh(
          createSculptedTorsoGeometry({
            height: 0.62,
            puff: 1.16,
            quilted: true,
            hemFlare: 1.12,
            waistSlim: 1.09,
          }),
          pufferMat
        );
        parka.position.y = -0.09;
        parka.castShadow = true;
        this.torsoGroup.add(parka);
        sleeveBulk = 1.2;

        const scarfMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.9 });
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.032, 10, 22), scarfMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.set(0, 0.525, 0.01);
        this.torsoGroup.add(scarf);
      } else {
        // Relaxed Sage Overshirt over fitted black tank (Photo 3!)
        const sageMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.82 });
        const blackMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.72 });
        const tank = new THREE.Mesh(createSculptedTorsoGeometry({ height: 0.49, puff: 1.0 }), blackMat);
        tank.position.y = 0.025;
        this.torsoGroup.add(tank);

        const shirt = new THREE.Mesh(
          createSculptedTorsoGeometry({
            height: 0.54,
            puff: 1.1,
            hemFlare: 1.06,
            waistSlim: 1.12,
            openFrontArc: Math.PI * 1.46,
          }),
          sageMat
        );
        shirt.position.y = -0.01;
        shirt.castShadow = true;
        this.torsoGroup.add(shirt);
        sleeveBulk = 1.08;
      }
    }

    // Build Seamless Articulated Upper Arm + Elbow + Forearm + Sculpted Feminine Hand!
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: sleeveColor,
      roughness: sleeveRoughness,
      metalness: sleeveMetalness,
    });

    const buildArticulatedArm = (
      shoulderPivot: THREE.Group,
      elbowPivot: THREE.Group,
      isRight: boolean
    ) => {
      const upperMat = shortSleeve ? this.skinMat : sleeveMat;
      const foreMat = shortSleeve ? this.skinMat : sleeveMat;
      const b = shortSleeve ? 0.92 : sleeveBulk;

      if (shortSleeve) {
        const capSleeve = new THREE.Mesh(
          createSculptedLimbGeometry([
            [-0.016, 0.014],
            [-0.006, 0.036],
            [0.015, 0.041],
            [0.085, 0.039],
            [0.102, 0.036],
          ]),
          sleeveMat
        );
        shoulderPivot.add(capSleeve);
      }

      // Seamless upper arm with integrated smooth shoulder cap & rounded elbow taper (ZERO ball joint!)
      const upperArm = new THREE.Mesh(
        createSculptedLimbGeometry([
          [-0.024, 0.008],
          [-0.014, 0.029 * b],
          [0.005, 0.039 * b],
          [0.07, 0.037 * b],
          [0.18, 0.032 * b],
          [0.255, 0.029 * b],
          [0.272, 0.021 * b],
        ]),
        upperMat
      );
      upperArm.castShadow = true;
      shoulderPivot.add(upperArm);

      // Seamless forearm smoothly tucked into elbow socket (no protruding sphere!)
      const foreArm = new THREE.Mesh(
        createSculptedLimbGeometry([
          [-0.018, 0.018 * b],
          [-0.004, 0.028 * b],
          [0.02, 0.03 * b],
          [0.08, 0.03 * b],
          [0.18, 0.024 * b],
          [0.248, 0.021 * b],
          [0.256, 0.014 * b],
        ]),
        foreMat
      );
      foreArm.castShadow = true;
      elbowPivot.add(foreArm);

      // Sculpted feminine hand (contoured palm + tapered fingers + thumb)
      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.255, 0.004);
      const handScale = gloves ? 1.18 : 1.0;

      const palm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.017 * handScale, 0.038 * handScale, 5, 10),
        handMat
      );
      palm.scale.set(0.72, 1.0, 1.12);
      palm.position.set(0, -0.026, 0);
      const thumb = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.0075 * handScale, 0.021 * handScale, 4, 8),
        handMat
      );
      thumb.position.set(isRight ? 0.011 : -0.011, -0.018, 0.015);
      thumb.rotation.x = 0.45;
      handGroup.add(palm, thumb);
      elbowPivot.add(handGroup);

      if (!isRight) {
        this.polesLeftContainer.position.set(0, -0.28, 0.015);
        elbowPivot.add(this.polesLeftContainer);
      } else {
        this.polesRightContainer.position.set(0, -0.28, 0.015);
        elbowPivot.add(this.polesRightContainer);
        this.drinkContainer.position.set(0, -0.285, 0.04);
        elbowPivot.add(this.drinkContainer);
      }
    };

    buildArticulatedArm(this.leftArmPivot, this.leftElbowPivot, false);
    buildArticulatedArm(this.rightArmPivot, this.rightElbowPivot, true);
  }

  private buildLegsAndFeet(): void {
    this.clearGroup(this.hipsGroup, new Set([this.torsoGroup, this.leftLegPivot, this.rightLegPivot]));
    this.clearGroup(this.leftLegPivot, new Set([this.leftKneePivot]));
    this.clearGroup(this.rightLegPivot, new Set([this.rightKneePivot]));
    this.clearGroup(this.leftKneePivot);
    this.clearGroup(this.rightKneePivot);

    const skiPants = findPants(this.gear.pantsId);
    const skiBoots = findBoots(this.gear.bootsId);
    const casualBottom =
      CASUAL_BOTTOMS.find((b) => b.id === this.appearance.casualBottom) ?? CASUAL_BOTTOMS[0];
    const casualShoe =
      CASUAL_SHOES.find((s) => s.id === this.appearance.casualShoe) ?? CASUAL_SHOES[0];

    const pantsColor = skiPants ? skiPants.primaryColor : casualBottom.color;
    const pantsAccent = skiPants ? skiPants.accentColor : casualBottom.accent;
    const pantsMat = new THREE.MeshStandardMaterial({
      color: pantsColor,
      roughness: skiPants ? 0.5 : 0.78,
      metalness: skiPants ? 0.08 : 0.02,
    });

    // Slimmer contoured pelvis tucked cleanly INSIDE coats & sweaters (zero hip clipping in poses!)
    const pelvisGeo = new THREE.SphereGeometry(0.136, 22, 16);
    pelvisGeo.scale(1.04, 0.68, 0.7);
    const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
    pelvis.position.set(0, 0.005, 0);
    pelvis.castShadow = true;
    this.hipsGroup.add(pelvis);

    const isFlared = !skiPants && Boolean(casualBottom.flared);
    const legBulk = skiPants ? 1.1 : 1.0;

    const buildArticulatedLeg = (hipPivot: THREE.Group, kneePivot: THREE.Group) => {
      // Seamless sculpted thigh tapering smoothly into knee socket (no protruding knee sphere!)
      const thigh = new THREE.Mesh(
        createSculptedLimbGeometry([
          [-0.02, 0.056 * legBulk],
          [0.01, 0.07 * legBulk],
          [0.09, 0.071 * legBulk],
          [0.24, 0.06 * legBulk],
          [0.37, 0.05 * legBulk],
          [0.425, 0.046 * legBulk],
          [0.442, 0.036 * legBulk],
        ]),
        pantsMat
      );
      thigh.castShadow = true;
      hipPivot.add(thigh);

      // Seamless sculpted lower leg with clean closed trouser hem!
      const shinProfile: [number, number][] = skiPants
        ? [
            [-0.022, 0.038],
            [0.0, 0.05],
            [0.12, 0.055],
            [0.26, 0.054],
            [0.38, 0.06],
            [0.39, 0.044],
          ]
        : isFlared
          ? [
              [-0.022, 0.036],
              [0.0, 0.047],
              [0.13, 0.051],
              [0.28, 0.06],
              [0.415, 0.072],
              [0.422, 0.044],
            ]
          : [
              [-0.022, 0.036],
              [0.0, 0.047],
              [0.12, 0.052],
              [0.28, 0.043],
              [0.41, 0.037],
              [0.418, 0.028],
            ];
      const shin = new THREE.Mesh(createSculptedLimbGeometry(shinProfile), pantsMat);
      shin.castShadow = true;
      kneePivot.add(shin);

      if (skiPants) {
        const gaiter = new THREE.Mesh(
          new THREE.CylinderGeometry(0.062, 0.065, 0.048, 14),
          new THREE.MeshStandardMaterial({ color: pantsAccent, roughness: 0.4, metalness: 0.35 })
        );
        gaiter.position.set(0, -0.365, 0);
        kneePivot.add(gaiter);
      }

      // Contoured alpine ski boots OR sculpted casual shoes anchored cleanly at ground y = 0!
      const footwear = createContouredFootwear({
        isSkiBoot: Boolean(skiBoots),
        primary: skiBoots ? skiBoots.primaryColor : casualShoe.primary,
        secondary: skiBoots ? skiBoots.secondaryColor : casualShoe.sole,
        accent: skiBoots ? skiBoots.accentColor : casualShoe.sole,
      });
      footwear.position.set(0, -0.49, 0);
      kneePivot.add(footwear);
    };

    buildArticulatedLeg(this.leftLegPivot, this.leftKneePivot);
    buildArticulatedLeg(this.rightLegPivot, this.rightKneePivot);
  }

  private buildHair(): void {
    this.clearGroup(this.hairContainer);
    const hasHelmet = Boolean(findHelmet(this.gear.helmetId));
    const hasCap = !hasHelmet && this.appearance.casualAccessory === 'colon-cap';
    const colorCfg = HAIR_COLORS.find((c) => c.id === this.appearance.hairColor) ?? HAIR_COLORS[0];

    const baseColor = new THREE.Color(colorCfg.baseHex);
    const tipColor = new THREE.Color(colorCfg.tipHex);
    const baseMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      roughness: 0.48,
      metalness: 0.1,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: tipColor,
      roughness: 0.52,
      metalness: 0.08,
    });

    // Sculpted hairline scalp cap following her oval head smoothly (never touches brows!)
    const capScale = hasHelmet ? 0.96 : 1.04;
    const crownGeo = new THREE.SphereGeometry(0.118, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.44);
    crownGeo.scale(1.0 * capScale, 1.24 * capScale, 1.12 * capScale);
    const crown = new THREE.Mesh(crownGeo, baseMat);
    crown.position.set(0, 0.145, -0.015);
    crown.rotation.x = -0.22;
    crown.castShadow = true;
    this.hairContainer.add(crown);

    // Back-of-head hair wrap strictly behind face (sin(phi) < 0 => -Z only!)
    const backGeo = new THREE.SphereGeometry(
      0.121,
      24,
      16,
      Math.PI * 1.05,
      Math.PI * 0.9,
      Math.PI * 0.16,
      Math.PI * 0.68
    );
    backGeo.scale(1.01 * capScale, 1.23 * capScale, 1.12 * capScale);
    const backShell = new THREE.Mesh(backGeo, baseMat);
    backShell.position.set(0, 0.132, -0.008);
    this.hairContainer.add(backShell);

    const style = this.appearance.hairStyle;

    if (style === 'box-braids') {
      // 30 sleek, organic curved 3D TubeGeometry box braids with smooth honey-ombre tips!
      const count = 30;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        // Sweep around from right temple (-0.60*PI) around back (0) to left temple (+0.60*PI)
        const angle = -Math.PI * 0.6 + t * Math.PI * 1.2;
        const absA = Math.abs(angle);
        const isFront = absA > Math.PI * 0.36;

        const r0 = hasHelmet ? 0.116 : 0.122;
        const sx = Math.sin(angle) * r0;
        const sz = -Math.cos(angle) * (r0 * 1.06) - 0.01;
        const sy = hasHelmet ? 0.12 : isFront ? 0.205 : 0.19;

        // Organic flowing curve draping gracefully over shoulders & clear of back jacket!
        const len = isFront ? 0.56 + (i % 3) * 0.03 : 0.6 + (i % 4) * 0.025;
        const shoulderPushX = Math.sin(angle) * (isFront ? 0.072 : 0.048);
        const shoulderPushZ = isFront ? 0.048 : -0.088;

        const pts = [
          new THREE.Vector3(sx, sy, sz),
          new THREE.Vector3(
            sx + Math.sin(angle) * 0.035,
            sy - len * 0.25,
            sz + (isFront ? 0.012 : -0.024)
          ),
          new THREE.Vector3(
            sx + shoulderPushX,
            sy - len * 0.56,
            sz + shoulderPushZ
          ),
          new THREE.Vector3(
            sx + shoulderPushX * 1.15 + Math.sin(i * 1.7) * 0.01,
            sy - len * 0.82,
            sz + shoulderPushZ * (isFront ? 1.2 : 1.18)
          ),
          new THREE.Vector3(
            sx + shoulderPushX * 1.05 + Math.cos(i * 2.3) * 0.012,
            sy - len,
            sz + shoulderPushZ * (isFront ? 1.32 : 1.26)
          ),
        ];

        const strand = createBraidStrandMesh(pts, 0.0085, baseColor, tipColor);
        this.hairContainer.add(strand);
      }
      void hasCap;
    } else if (style === 'sleek-bun') {
      // Chic Vienna/Sunset sleek center-part hair pulled back into sculpted low chignon bun!
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 16), baseMat);
      bun.scale.set(1.08, 0.92, 0.86);
      bun.position.set(0, hasHelmet ? 0.04 : 0.085, -0.155);
      bun.castShadow = true;
      this.hairContainer.add(bun);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.044, 0.007, 8, 18),
        new THREE.MeshStandardMaterial({ color: '#e0bc5c', metalness: 0.72, roughness: 0.25 })
      );
      ring.position.set(0, hasHelmet ? 0.04 : 0.085, -0.125);
      this.hairContainer.add(ring);
    } else if (style === 'sleek-straight') {
      // Silky glossy sleek straight flowing hair curtains (Photo 1!)
      const strandCount = 24;
      for (let i = 0; i < strandCount; i++) {
        const t = i / (strandCount - 1);
        const angle = -Math.PI * 0.56 + t * Math.PI * 1.12;
        const isFront = Math.abs(angle) > Math.PI * 0.36;
        const sx = Math.sin(angle) * 0.12;
        const sz = -Math.cos(angle) * 0.125 - 0.01;
        const sy = hasHelmet ? 0.12 : 0.195;
        const pts = [
          new THREE.Vector3(sx, sy, sz),
          new THREE.Vector3(sx + Math.sin(angle) * 0.045, sy - 0.18, sz + (isFront ? 0.018 : -0.032)),
          new THREE.Vector3(sx + Math.sin(angle) * 0.072, sy - 0.38, sz + (isFront ? 0.055 : -0.095)),
          new THREE.Vector3(sx + Math.sin(angle) * 0.065, sy - 0.56, sz + (isFront ? 0.065 : -0.105)),
        ];
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 16, 0.0145, 6, false);
        const mesh = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.26, metalness: 0.16 })
        );
        mesh.castShadow = true;
        this.hairContainer.add(mesh);
      }
    } else if (style === 'high-braid-bun') {
      // Sculpted braided top bun (drops neatly to low bun under helmet)
      const bunY = hasHelmet ? 0.035 : 0.315;
      const bunZ = hasHelmet ? -0.155 : -0.03;
      const mainBun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 18, 16), baseMat);
      mainBun.scale.set(1.08, 0.88, 1.05);
      mainBun.position.set(0, bunY, bunZ);
      this.hairContainer.add(mainBun);

      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.018, 8, 20), tipMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, bunY - 0.015, bunZ);
      this.hairContainer.add(wrap);
    } else {
      // Soft glossy cascading winter waves
      const count = 22;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const angle = -Math.PI * 0.58 + t * Math.PI * 1.16;
        const isFront = Math.abs(angle) > Math.PI * 0.36;
        const sx = Math.sin(angle) * 0.122;
        const sz = -Math.cos(angle) * 0.128 - 0.01;
        const sy = hasHelmet ? 0.12 : 0.195;
        const wSign = i % 2 === 0 ? 1 : -1;
        const pts = [
          new THREE.Vector3(sx, sy, sz),
          new THREE.Vector3(sx + Math.sin(angle) * 0.05 + wSign * 0.015, sy - 0.14, sz + (isFront ? 0.02 : -0.03)),
          new THREE.Vector3(sx + Math.sin(angle) * 0.075 - wSign * 0.018, sy - 0.3, sz + (isFront ? 0.05 : -0.09)),
          new THREE.Vector3(sx + Math.sin(angle) * 0.08 + wSign * 0.018, sy - 0.44, sz + (isFront ? 0.065 : -0.105)),
          new THREE.Vector3(sx + Math.sin(angle) * 0.07, sy - 0.55, sz + (isFront ? 0.055 : -0.11)),
        ];
        const strand = createBraidStrandMesh(pts, 0.015, baseColor, tipColor);
        this.hairContainer.add(strand);
      }
    }
  }

  private buildHeadwearAndAccessories(): void {
    this.clearGroup(this.accessoryContainer);
    this.clearGroup(this.helmetContainer);
    this.clearGroup(this.gogglesContainer);

    const helmet = findHelmet(this.gear.helmetId);
    const goggles = findGoggles(this.gear.gogglesId);

    // 1. Sculpted Aerodynamic Alpine Ski Helmet proportioned to her realistic Sims head!
    if (helmet) {
      const shellMat = new THREE.MeshStandardMaterial({
        color: helmet.primaryColor,
        roughness: helmet.finish === 'glossy' ? 0.16 : helmet.finish === 'metallic' ? 0.28 : 0.6,
        metalness: helmet.finish === 'metallic' ? 0.48 : helmet.finish === 'glossy' ? 0.14 : 0.05,
      });
      const padMat = new THREE.MeshStandardMaterial({
        color: helmet.secondaryColor,
        roughness: 0.72,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: helmet.accentColor,
        roughness: 0.24,
        metalness: 0.65,
      });

      const domeGeo = new THREE.SphereGeometry(0.138, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.49);
      domeGeo.scale(1.04, 1.18, 1.14);
      const dome = new THREE.Mesh(domeGeo, shellMat);
      dome.position.set(0, 0.155, -0.012);
      dome.rotation.x = -0.22;
      dome.castShadow = true;
      this.helmetContainer.add(dome);

      const backShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.138, 22, 16, Math.PI * 1.05, Math.PI * 0.9, Math.PI * 0.34, Math.PI * 0.46),
        shellMat
      );
      backShell.scale.set(1.04, 1.18, 1.14);
      backShell.position.set(0, 0.142, -0.01);
      this.helmetContainer.add(backShell);

      // Sleek integrated alpine peak brim
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.138, 0.148, 0.018, 20, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
        shellMat
      );
      brim.scale.set(1.0, 1, 1.08);
      brim.position.set(0, 0.212, 0.012);
      this.helmetContainer.add(brim);

      // Center racing/brand stripe along helmet crest
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.145, 0.007, 8, 24, Math.PI * 0.85),
        accentMat
      );
      stripe.scale.set(1.08, 1.12, 1);
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = 0.2;
      stripe.position.set(0, 0.158, -0.01);
      this.helmetContainer.add(stripe);

      // Plush side ear pads
      const padGeo = new THREE.SphereGeometry(0.044, 12, 10);
      padGeo.scale(0.45, 1.18, 0.95);
      const leftPad = new THREE.Mesh(padGeo, padMat);
      leftPad.position.set(0.132, 0.106, -0.01);
      const rightPad = new THREE.Mesh(padGeo, padMat);
      rightPad.position.set(-0.132, 0.106, -0.01);
      this.helmetContainer.add(leftPad, rightPad);
    }

    // 2. Curved Frameless Iridescent Ski Goggles
    if (goggles) {
      const strapMat = new THREE.MeshStandardMaterial({ color: goggles.secondaryColor, roughness: 0.72 });
      const frameMat = new THREE.MeshStandardMaterial({
        color: goggles.secondaryColor,
        roughness: 0.35,
        metalness: 0.2,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: goggles.primaryColor,
        emissive: goggles.primaryColor,
        emissiveIntensity: 0.2,
        roughness: 0.08,
        metalness: 0.88,
      });

      const goggleRig = new THREE.Group();
      const strapR = helmet ? 0.141 : 0.119;
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(strapR, strapR, 0.032, 26, 1, true),
        strapMat
      );
      strap.scale.set(0.98, 1, 1.07);
      goggleRig.add(strap);

      const lensGeo = new THREE.CylinderGeometry(
        strapR + 0.009,
        strapR + 0.008,
        0.052,
        24,
        1,
        true,
        -Math.PI * 0.23,
        Math.PI * 0.46
      );
      const lens = new THREE.Mesh(lensGeo, lensMat);
      lens.scale.set(0.98, 1, 1.07);
      goggleRig.add(lens);

      const rimGeo = new THREE.CylinderGeometry(
        strapR + 0.011,
        strapR + 0.011,
        0.007,
        24,
        1,
        true,
        -Math.PI * 0.24,
        Math.PI * 0.48
      );
      const topRim = new THREE.Mesh(rimGeo, frameMat);
      topRim.scale.set(0.98, 1, 1.07);
      topRim.position.y = 0.027;
      const botRim = new THREE.Mesh(rimGeo, frameMat);
      botRim.scale.set(0.98, 1, 1.07);
      botRim.position.y = -0.027;
      goggleRig.add(topRim, botRim);

      if (this.gogglesDown || !helmet) {
        goggleRig.position.set(0, 0.132, -0.003);
      } else {
        goggleRig.position.set(0, 0.218, 0.003);
        goggleRig.rotation.x = -0.24;
      }
      this.gogglesContainer.add(goggleRig);
    }

    // 3. Casual Accessories (Eyeglasses, Sunglasses, Colón Cap, Cashmere Scarf)
    const acc = this.appearance.casualAccessory;
    if (!goggles && (acc === 'glasses' || acc === 'sunglasses')) {
      const isShades = acc === 'sunglasses';
      const frameMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#121317' : '#3a2218',
        roughness: 0.24,
        metalness: 0.2,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#0f1218' : '#e4f2ff',
        roughness: 0.08,
        metalness: isShades ? 0.78 : 0.1,
        transparent: true,
        opacity: isShades ? 0.92 : 0.24,
      });

      const glassesGroup = new THREE.Group();
      glassesGroup.position.set(0, 0.132, 0.122);
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(isShades ? 0.023 : 0.024, 0.0032, 8, 18),
          frameMat
        );
        rim.scale.set(1.2, isShades ? 0.72 : 0.94, 1);
        rim.position.set(side * 0.034, 0, 0);
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(isShades ? 0.022 : 0.023, 16),
          lensMat
        );
        lens.scale.set(1.18, isShades ? 0.7 : 0.92, 1);
        lens.position.set(side * 0.034, 0, -0.001);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.005, 0.11), frameMat);
        arm.position.set(side * 0.066, 0.003, -0.056);
        glassesGroup.add(rim, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.004, 0.004), frameMat);
      glassesGroup.add(bridge);
      this.accessoryContainer.add(glassesGroup);
    }

    if (!helmet && acc === 'colon-cap') {
      const goldMat = new THREE.MeshStandardMaterial({ color: '#f2b824', roughness: 0.62 });
      const blueMat = new THREE.MeshStandardMaterial({ color: '#2163b5', roughness: 0.62 });
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.128, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        goldMat
      );
      capDome.scale.set(1.04, 1.12, 1.12);
      capDome.position.set(0, 0.188, -0.005);
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.125, 0.14, 0.012, 18, 1, false, -0.8, 1.6),
        blueMat
      );
      brim.position.set(0, 0.194, 0.072);
      brim.rotation.x = 0.08;
      const sidePanel = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 18, 12, Math.PI * 0.65, Math.PI * 0.7, 0, Math.PI * 0.5),
        blueMat
      );
      sidePanel.scale.set(1.04, 1.12, 1.12);
      sidePanel.position.set(0, 0.188, -0.005);
      this.accessoryContainer.add(capDome, brim, sidePanel);
    }

    if (acc === 'knit-scarf' && !findJacket(this.gear.jacketId)) {
      const scarfMat = new THREE.MeshStandardMaterial({ color: '#f2e8da', roughness: 0.92 });
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.025, 10, 22), scarfMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, -0.02, 0.008);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.18, 4, 8), scarfMat);
      tail.scale.set(1.2, 1, 0.4);
      tail.position.set(0.052, -0.11, 0.072);
      tail.rotation.z = -0.14;
      this.accessoryContainer.add(wrap, tail);
    }
  }

  private buildSkisAndPoles(): void {
    this.clearGroup(this.skisContainer);
    this.clearGroup(this.polesLeftContainer);
    this.clearGroup(this.polesRightContainer);

    const ski = findSkis(this.gear.skisId);
    if (!ski || !this.skisAttached) return;

    const topTex = createSkiTopSheetTexture(ski);
    const topMat = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: 0.24,
      metalness: 0.22,
    });
    const baseMat = new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.38, metalness: 0.32 });
    const bindingMat = new THREE.MeshStandardMaterial({ color: '#22252b', roughness: 0.35, metalness: 0.65 });

    for (const side of [-1, 1]) {
      const skiUnit = new THREE.Group();
      skiUnit.position.set(side * 0.095, 0.015, 0.06);

      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.014, 1.54), [
        baseMat,
        baseMat,
        topMat,
        baseMat,
        baseMat,
        baseMat,
      ]);
      plank.castShadow = true;
      skiUnit.add(plank);

      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.012, 0.22), topMat);
      tip.position.set(0, 0.04, 0.855);
      tip.rotation.x = -0.4;
      skiUnit.add(tip);

      const toeBind = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.032, 0.11), bindingMat);
      toeBind.position.set(0, 0.02, 0.09);
      const heelBind = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.038, 0.12), bindingMat);
      heelBind.position.set(0, 0.024, -0.1);
      skiUnit.add(toeBind, heelBind);

      this.skisContainer.add(skiUnit);
    }

    const poleMat = new THREE.MeshStandardMaterial({
      color: ski.secondaryColor,
      roughness: 0.24,
      metalness: 0.75,
    });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 });

    const buildPole = (target: THREE.Group) => {
      const pole = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 1.05, 8), poleMat);
      shaft.position.set(0, -0.46, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.011, 0.13, 8), gripMat);
      grip.position.set(0, 0.01, 0);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 12), gripMat);
      basket.position.set(0, -0.92, 0);
      pole.add(shaft, grip, basket);
      pole.rotation.x = 0.65;
      target.add(pole);
    };
    buildPole(this.polesLeftContainer);
    buildPole(this.polesRightContainer);
  }

  public update(
    dt: number,
    state: {
      mode: 'studio' | 'village' | 'cablecar' | 'skiing' | 'lodge';
      speed?: number;
      carveAngle?: number;
      airborne?: boolean;
      trickSpin?: number;
    }
  ): void {
    this.animTime += dt;

    // Lifelike periodic Sims eye blinking!
    if (this.blinkRemaining > 0) {
      this.blinkRemaining -= dt;
      if (this.blinkRemaining <= 0) {
        this.faceMat.map = this.faceTexOpen;
        this.faceMat.needsUpdate = true;
      }
    } else if (this.animTime >= this.nextBlinkAt) {
      this.blinkRemaining = 0.13;
      this.nextBlinkAt = this.animTime + 2.8 + Math.random() * 2.6;
      this.faceMat.map = this.faceTexBlink;
      this.faceMat.needsUpdate = true;
    }

    // Spin & softly float the emerald Sims Plumbob
    if (this.showPlumbob) {
      this.plumbobMesh.rotation.y += dt * 1.9;
      this.plumbobGroup.position.y = 1.98 + Math.sin(this.animTime * 2.8) * 0.038;
    }

    // Twirl flourish when buying/equipping a new boutique item!
    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - dt);
      const p = 1 - this.twirlTimer / 0.75;
      this.bodyGroup.rotation.y = Math.sin(p * Math.PI) * Math.PI * 2;
      this.bodyGroup.position.y = Math.sin(p * Math.PI) * 0.09;
    } else if (state.mode !== 'skiing') {
      this.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.bodyGroup.rotation.y, 0, Math.min(1, dt * 10));
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0, Math.min(1, dt * 10));
    }

    // Smooth baseline damping
    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 0, Math.min(1, dt * 10));
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, 0, Math.min(1, dt * 10));
    this.hipsGroup.position.y = THREE.MathUtils.lerp(this.hipsGroup.position.y, 0.91, Math.min(1, dt * 10));
    this.hipsGroup.rotation.z = THREE.MathUtils.lerp(this.hipsGroup.rotation.z, 0, Math.min(1, dt * 8));
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0, Math.min(1, dt * 10));
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, Math.min(1, dt * 10));
    this.torsoGroup.rotation.z = THREE.MathUtils.lerp(this.torsoGroup.rotation.z, 0, Math.min(1, dt * 8));

    if (state.mode === 'cablecar') {
      // Natural seated pose on gondola wooden bench with knees bent cleanly 90 degrees!
      this.hipsGroup.position.y = 0.56;
      this.leftLegPivot.rotation.set(-1.42, 0, 0);
      this.rightLegPivot.rotation.set(-1.42, 0, 0);
      this.leftKneePivot.rotation.x = 1.42;
      this.rightKneePivot.rotation.x = 1.42;
      this.leftArmPivot.rotation.set(-0.35, 0, 0.14);
      this.rightArmPivot.rotation.set(-0.35, 0, -0.14);
      this.leftElbowPivot.rotation.x = -0.65;
      this.rightElbowPivot.rotation.x = -0.65;
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.9) * 0.42;
      this.headGroup.rotation.x = -0.06 + Math.sin(this.animTime * 0.6) * 0.06;
      return;
    }

    if (state.mode === 'skiing') {
      const carve = state.carveAngle ?? 0;
      const air = Boolean(state.airborne);
      const trickSpin = state.trickSpin ?? 0;

      // Authentic bent-knee alpine skiing stance!
      this.hipsGroup.position.y = air ? 0.94 : 0.81;
      this.torsoGroup.rotation.x = air ? 0.14 : 0.36;
      this.bodyGroup.rotation.z = -carve * 0.42;
      this.bodyGroup.rotation.y = trickSpin + carve * 0.28;

      this.leftLegPivot.rotation.set(air ? -0.45 : -0.52, 0, 0);
      this.rightLegPivot.rotation.set(air ? -0.45 : -0.52, 0, 0);
      this.leftKneePivot.rotation.x = air ? 0.65 : 0.58;
      this.rightKneePivot.rotation.x = air ? 0.65 : 0.58;

      if (air) {
        this.leftArmPivot.rotation.set(-0.7, 0, 0.95);
        this.rightArmPivot.rotation.set(-0.7, 0, -0.95);
        this.leftElbowPivot.rotation.x = -0.35;
        this.rightElbowPivot.rotation.x = -0.35;
      } else {
        this.leftArmPivot.rotation.set(-0.45, 0, 0.28 - carve * 0.16);
        this.rightArmPivot.rotation.set(-0.45, 0, -0.28 - carve * 0.16);
        this.leftElbowPivot.rotation.x = -0.68;
        this.rightElbowPivot.rotation.x = -0.68;
      }
      this.headGroup.rotation.x = -0.22;
      this.headGroup.rotation.y = carve * 0.25;
      return;
    }

    if (state.mode === 'lodge' || this.activePose === 'celebrate') {
      const bounce = Math.abs(Math.sin(this.animTime * 5.2));
      this.hipsGroup.position.y = 0.91 + bounce * 0.08;
      this.leftArmPivot.rotation.set(-2.35 + Math.sin(this.animTime * 7) * 0.2, 0, 0.42);
      this.rightArmPivot.rotation.set(-2.35 - Math.sin(this.animTime * 7) * 0.2, 0, -0.42);
      this.leftElbowPivot.rotation.x = -0.35;
      this.rightElbowPivot.rotation.x = -0.35;
      this.leftLegPivot.rotation.set(Math.sin(this.animTime * 5.2) * 0.16, 0, 0);
      this.rightLegPivot.rotation.set(-Math.sin(this.animTime * 5.2) * 0.16, 0, 0);
      this.leftKneePivot.rotation.x = Math.max(0, -Math.sin(this.animTime * 5.2) * 0.24);
      this.rightKneePivot.rotation.x = Math.max(0, Math.sin(this.animTime * 5.2) * 0.24);
      this.headGroup.rotation.z = Math.sin(this.animTime * 3.5) * 0.08;
      this.headGroup.rotation.y = Math.sin(this.animTime * 2.1) * 0.16;
      return;
    }

    // Natural articulated Sims walking gait (hips sway + knees bend + elbows flex!)
    const speed = state.speed ?? 0;
    if (speed > 0.15) {
      const stride = this.animTime * 9.2;
      const amp = Math.min(1, speed / 5.0);
      const lSwing = Math.sin(stride);
      const rSwing = -lSwing;

      this.hipsGroup.position.y = 0.91 + Math.abs(Math.sin(stride)) * 0.032 * amp;
      this.hipsGroup.rotation.z = lSwing * 0.045 * amp;
      this.torsoGroup.rotation.y = lSwing * 0.08 * amp;

      this.leftLegPivot.rotation.set(lSwing * 0.52 * amp, 0, 0);
      this.rightLegPivot.rotation.set(rSwing * 0.52 * amp, 0, 0);
      this.leftKneePivot.rotation.x = Math.max(0.06, (0.35 - lSwing * 0.45) * amp);
      this.rightKneePivot.rotation.x = Math.max(0.06, (0.35 - rSwing * 0.45) * amp);

      this.leftArmPivot.rotation.set(-lSwing * 0.42 * amp, 0, 0.08);
      this.rightArmPivot.rotation.set(-rSwing * 0.42 * amp, 0, -0.08);
      this.leftElbowPivot.rotation.x = -0.22 - Math.max(0, -lSwing) * 0.35 * amp;
      this.rightElbowPivot.rotation.x = -0.22 - Math.max(0, -rSwing) * 0.35 * amp;
      this.headGroup.rotation.set(0, 0, 0);
      return;
    }

    // Cozy café sipping animation
    if (this.sipTimer > 0) {
      this.sipTimer = Math.max(0, this.sipTimer - dt);
      this.rightArmPivot.rotation.set(-0.75 + Math.sin(this.animTime * 5) * 0.06, 0.2, -0.18);
      this.rightElbowPivot.rotation.x = -1.1;
      this.leftArmPivot.rotation.set(0.04, 0, 0.1);
      this.leftElbowPivot.rotation.x = -0.18;
      this.headGroup.rotation.x = -0.08;
      if (this.sipTimer === 0) {
        this.clearGroup(this.drinkContainer);
      }
      return;
    }

    // Graceful Sims 4 CAS Idle & Photo Mode Poses!
    const breath = Math.sin(this.animTime * 2.1);
    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 8);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 8);
    this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.04, dt * 8);
    this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.04, dt * 8);

    if (this.activePose === 'wave') {
      this.rightArmPivot.rotation.set(-2.15, 0, -0.45 + Math.sin(this.animTime * 8) * 0.22);
      this.rightElbowPivot.rotation.x = -0.55;
      this.leftArmPivot.rotation.set(0.08, 0, 0.26);
      this.leftElbowPivot.rotation.x = -0.45;
      this.hipsGroup.rotation.z = -0.04;
      this.torsoGroup.rotation.z = 0.05;
      this.headGroup.rotation.z = 0.07;
      this.headGroup.rotation.y = Math.sin(this.animTime * 2) * 0.1;
    } else if (this.activePose === 'model') {
      // Classic Sims 4 fashion contrapposto pose (graceful hand on hip, zero hip clipping!)
      this.hipsGroup.rotation.z = 0.032;
      this.torsoGroup.rotation.z = -0.028;
      this.torsoGroup.rotation.y = 0.18;
      this.leftArmPivot.rotation.set(0.08, 0, 0.42);
      this.leftElbowPivot.rotation.x = -0.82;
      this.rightArmPivot.rotation.set(-0.06, 0, -0.12);
      this.rightElbowPivot.rotation.x = -0.2;
      this.leftLegPivot.rotation.set(-0.08, 0, 0.03);
      this.leftKneePivot.rotation.x = 0.16;
      this.headGroup.rotation.y = -0.18;
      this.headGroup.rotation.z = 0.05;
    } else if (this.activePose === 'ski-ready') {
      this.hipsGroup.position.y = 0.83;
      this.torsoGroup.rotation.x = 0.24;
      this.leftLegPivot.rotation.set(-0.4, 0, 0);
      this.rightLegPivot.rotation.set(-0.4, 0, 0);
      this.leftKneePivot.rotation.x = 0.45;
      this.rightKneePivot.rotation.x = 0.45;
      this.leftArmPivot.rotation.set(-0.5, 0, 0.35);
      this.rightArmPivot.rotation.set(-0.5, 0, -0.35);
      this.leftElbowPivot.rotation.x = -0.65;
      this.rightElbowPivot.rotation.x = -0.65;
      this.headGroup.rotation.x = -0.14;
    } else {
      // Relaxed, natural Sims 4 CAS idle stance (slight graceful hip tilt & soft elbow curve!)
      this.hipsGroup.rotation.z = 0.028 + Math.sin(this.animTime * 0.7) * 0.012;
      this.torsoGroup.rotation.z = -0.025;
      this.leftArmPivot.rotation.set(0.03 + breath * 0.02, 0, 0.1 + breath * 0.015);
      this.rightArmPivot.rotation.set(-0.03 - breath * 0.02, 0, -0.1 - breath * 0.015);
      this.leftElbowPivot.rotation.x = -0.16;
      this.rightElbowPivot.rotation.x = -0.16;
      this.leftLegPivot.rotation.set(-0.05, 0, 0.03);
      this.leftKneePivot.rotation.x = 0.09;
      this.rightLegPivot.rotation.set(0.03, 0, -0.02);
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.85) * 0.12;
      this.headGroup.rotation.z = Math.sin(this.animTime * 0.55) * 0.04;
      this.headGroup.rotation.x = breath * 0.02;
    }
  }
}
