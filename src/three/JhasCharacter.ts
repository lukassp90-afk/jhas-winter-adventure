import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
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

// ============================================================================
// REALISTIC RIGGED MAKEHUMAN (CC0-1.0) CHARACTER ENGINE — TAILORED FOR JHAS
// - Model-slim hourglass proportions matching Jhas's reference photos
// - Sculpted oval face, radiant open smile, lush brows & silky warm caramel skin
// - Natural hairline center-parted 3D box braids with honey-blonde ombre tips
// - Razor-clean hemmed 3D garment GLBs smoothly tailored/cinched to her slim
//   waist & flared legs — zero sawtooth seams, zero boxy male bulk!
// ============================================================================

const MODEL_BASE = './models/';
const JHAS_PIXAR_SKIN_URL = `${MODEL_BASE}jhas_pixar_skin.jpg`;
const JHAS_PIXAR_EYE_URL = `${MODEL_BASE}jhas_pixar_eye.jpg`;

// Silky deep-espresso upper eyelashes matching Pixar eye styling
const JHAS_LASH_HEX = '#140a07';

// Graceful feminine hourglass body + True Disney Princess Jhas facial morphs
const JHAS_MORPHS: Record<string, number> = {
  gender_female: 1.0,
  proportions_ideal: 1.0,
  weight_min: 0.78,
  muscle_min: 0.9,
  height_tall: 0.12,
  breast_cup_max: 0.28,
  breast_firm_max: 0.58,
  // Big round Disney Princess doe-eyes, delicate heart jawline, petite nose & sweet rose-petal lips
  face_eye_size_incr: 1.65,
  face_eye_tilt_incr: 0.42,
  face_eye_spacing_incr: 0.14,
  face_jaw_width_decr: 0.88,
  face_chin_decr: 0.4,
  face_cheekbones_incr: 0.36,
  face_nose_length_decr: 0.56,
  face_nose_width_incr: 0.18,
  face_nose_height_decr: 0.24,
  face_lips_incr: 0.3,
  face_mouth_width_incr: 0.26,
  face_ear_size_decr: 0.28,
};

// Classic Disney Princess head proportion & raw rest-pose eyeball scale constants
const PIXAR_HEAD_SCALE = 1.18;
const DISNEY_EYE_CX = 0.0289;
const DISNEY_EYE_CY = 1.5532;
const DISNEY_EYE_CZ = 0.1229;
const DISNEY_EYE_SCALE = 1.18;

// Measured slim-morph vertical shift of eyes/head relative to native head bone (+1.7cm)
const SLIM_HEAD_OFFSET = new THREE.Vector3(0, 0.017, 0);

function applyTintMaterial(
  mat: THREE.Material,
  hexColor: string,
  opts?: { roughness?: number; metalness?: number; gainOverride?: number }
): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std.color) return;
  const gain = opts?.gainOverride ?? (std.userData?.tint?.gain as number | undefined) ?? 1.85;
  const c = new THREE.Color(hexColor);
  c.multiplyScalar(gain);
  std.color.copy(c);
  if (opts?.roughness !== undefined) std.roughness = opts.roughness;
  if (opts?.metalness !== undefined) std.metalness = opts.metalness;
  std.needsUpdate = true;
}

function applyHairOmbreGradient(
  mesh: THREE.Mesh,
  baseHex: string,
  tipHex: string,
  isOmbre: boolean
): void {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  if (!pos) return;

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.05, maxY - minY);

  const colors = new Float32Array(pos.count * 3);
  const cBase = new THREE.Color(baseHex);
  const cTip = new THREE.Color(isOmbre ? tipHex : baseHex);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const normBottom = 1 - (y - minY) / span;
    const mixAmt = isOmbre && normBottom > 0.56 ? Math.pow((normBottom - 0.56) / 0.44, 1.25) : 0;
    tmp.copy(cBase).lerp(cTip, mixAmt);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = mesh.material as THREE.MeshStandardMaterial;
  const gain = (mat.userData?.tint?.gain as number | undefined) ?? 2.0;
  mat.vertexColors = true;
  mat.color.setRGB(gain, gain, gain);
  mat.roughness = 0.36;
  mat.metalness = 0.14;
  mat.needsUpdate = true;
}

// ============================================================================
// SUBTLE PROCEDURAL FABRIC RELIEF (Cable-Knit & Quilted Ski Baffles)
// ============================================================================

const bumpMapCache = new Map<string, THREE.CanvasTexture>();

function getFabricBumpMap(kind: 'cable-knit' | 'quilted' | 'shearling'): THREE.CanvasTexture {
  const cached = bumpMapCache.get(kind);
  if (cached) return cached;

  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  if (kind === 'cable-knit') {
    const cols = 8;
    const colW = size / cols;
    for (let col = 0; col < cols; col++) {
      const cx = (col + 0.5) * colW;
      ctx.fillStyle = '#404040';
      ctx.fillRect(col * colW, 0, 4, size);
      for (let y = 0; y < size; y += 4) {
        const ph = (y / size) * Math.PI * 10;
        const t1 = Math.sin(ph) * (colW * 0.24);
        const t2 = Math.sin(ph + Math.PI) * (colW * 0.24);
        const b1 = 152 + Math.round(Math.cos(ph) * 72);
        const b2 = 152 + Math.round(Math.cos(ph + Math.PI) * 72);
        ctx.fillStyle = `rgb(${b1},${b1},${b1})`;
        ctx.fillRect(cx + t1 - 4, y, 8, 5);
        ctx.fillStyle = `rgb(${b2},${b2},${b2})`;
        ctx.fillRect(cx + t2 - 4, y, 8, 5);
      }
    }
  } else if (kind === 'quilted') {
    const baffles = 4;
    const bh = size / baffles;
    for (let b = 0; b < baffles; b++) {
      const y0 = b * bh;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + bh);
      g.addColorStop(0, '#222222');
      g.addColorStop(0.18, '#c0c0c0');
      g.addColorStop(0.5, '#ffffff');
      g.addColorStop(0.82, '#c0c0c0');
      g.addColorStop(1, '#222222');
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, size, bh);
    }
  } else {
    for (let i = 0; i < 2400; i++) {
      const x = (i * 73) % size;
      const y = (i * 137) % size;
      const bv = 95 + (i % 130);
      ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  bumpMapCache.set(kind, tex);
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

// ============================================================================
// MERGED 3D BOX BRAIDS GEOMETRY BUILDER (Single fast draw call!)
// ============================================================================

function buildMergedBraidsMesh(
  strands: { points: THREE.Vector3[]; baseR: number; tipR: number }[],
  baseHex: string,
  tipHex: string,
  isOmbre: boolean
): THREE.Mesh {
  const segsAlong = 18;
  const radialSegs = 5;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const cBase = new THREE.Color(baseHex);
  const cMid = new THREE.Color(isOmbre ? tipHex : baseHex);
  const cBrightTip = cMid.clone().lerp(new THREE.Color('#f0d094'), isOmbre ? 0.3 : 0);
  const tmpCol = new THREE.Color();

  const up = new THREE.Vector3(0, 1, 0);
  const altUp = new THREE.Vector3(1, 0, 0);
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const pt = new THREE.Vector3();
  const vPos = new THREE.Vector3();
  const vNorm = new THREE.Vector3();

  let vertOffset = 0;

  for (let sIdx = 0; sIdx < strands.length; sIdx++) {
    const { points, baseR, tipR } = strands[sIdx];
    const curve = new THREE.CatmullRomCurve3(points);
    const phaseOffset = sIdx * 1.73;

    for (let i = 0; i <= segsAlong; i++) {
      const t = i / segsAlong;
      curve.getPoint(t, pt);
      curve.getTangent(t, tangent).normalize();

      const ref = Math.abs(tangent.dot(up)) > 0.92 ? altUp : up;
      normal.crossVectors(tangent, ref).normalize();
      binormal.crossVectors(tangent, normal).normalize();

      const rBase = THREE.MathUtils.lerp(baseR, tipR, Math.pow(t, 0.85));
      const plaitWave = Math.sin(t * 82 + phaseOffset);
      const plaitWave2 = Math.cos(t * 82 + phaseOffset);

      // Natural staggered honey-caramel ombre on lower ~28% tips (matching Jhas's photos!)
      const ombreStart = 0.66 + ((sIdx * 37) % 10) * 0.008;
      if (!isOmbre || t < ombreStart) {
        tmpCol.copy(cBase);
      } else {
        const k = THREE.MathUtils.clamp((t - ombreStart) / (1 - ombreStart), 0, 1);
        if (k < 0.62) {
          tmpCol.copy(cBase).lerp(cMid, Math.pow(k / 0.62, 1.3));
        } else {
          tmpCol.copy(cMid).lerp(cBrightTip, (k - 0.62) / 0.38);
        }
      }
      const plaitShade = 0.88 + 0.28 * (0.5 + 0.5 * plaitWave);

      for (let j = 0; j < radialSegs; j++) {
        const ang = (j / radialSegs) * Math.PI * 2 + t * 14.0;
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const knotMod = 0.84 + 0.22 * Math.sin(ang * 2 + t * 54 + phaseOffset);
        const rx = rBase * knotMod * (1 + 0.14 * plaitWave);
        const rz = rBase * knotMod * (1 + 0.14 * plaitWave2);

        vNorm
          .copy(normal)
          .multiplyScalar(cosA)
          .addScaledVector(binormal, sinA)
          .normalize();
        vPos
          .copy(pt)
          .addScaledVector(normal, cosA * rx)
          .addScaledVector(binormal, sinA * rz);

        positions.push(vPos.x, vPos.y, vPos.z);
        normals.push(vNorm.x, vNorm.y, vNorm.z);
        colors.push(
          Math.min(1, tmpCol.r * plaitShade),
          Math.min(1, tmpCol.g * plaitShade),
          Math.min(1, tmpCol.b * plaitShade)
        );
      }
    }

    for (let i = 0; i < segsAlong; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const jNext = (j + 1) % radialSegs;
        const a = vertOffset + i * radialSegs + j;
        const b = vertOffset + (i + 1) * radialSegs + j;
        const c = vertOffset + (i + 1) * radialSegs + jNext;
        const d = vertOffset + i * radialSegs + jNext;
        indices.push(a, b, d, b, c, d);
      }
    }

    vertOffset += (segsAlong + 1) * radialSegs;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.12,
    emissive: '#140905',
    emissiveIntensity: 0.18,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

// ============================================================================
// SMOOTH GLB GARMENT TAILORING (Keeps razor-clean hems, collars, cuffs & drape!)
// ============================================================================

type TailorMode =
  | 'slim-sweater'
  | 'slim-tee'
  | 'slim-ski-jacket'
  | 'slim-mid-coat'
  | 'slim-overshirt'
  | 'flare-trousers'
  | 'wide-denim'
  | 'ski-pants';

function tailorGlbGeometry(
  geom: THREE.BufferGeometry,
  mode: TailorMode,
  accentOpts?: {
    primaryHex: string;
    secondaryHex?: string;
    accentHex?: string;
    showZipper?: boolean;
    showButtons?: boolean;
    skiStyle?: boolean;
    sweaterCreamHem?: boolean;
    viennaCardigan?: boolean;
    sageTank?: boolean;
  }
): void {
  const pos = geom.attributes.position as THREE.BufferAttribute;
  if (!pos) return;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const ax = Math.abs(x);

    if (mode === 'slim-sweater' || mode === 'slim-overshirt') {
      // Softly slope & slim boxy unisex shoulders into delicate feminine curves!
      if (y > 1.22 && y < 1.39 && ax > 0.095 && ax < 0.27) {
        const shT = Math.exp(-Math.pow((y - 1.31) / 0.065, 2));
        const shX = THREE.MathUtils.clamp((ax - 0.095) / 0.12, 0, 1);
        y -= 0.011 * shT * shX;
        x *= 1 - 0.055 * shT * shX;
      }
      // True feminine hourglass: tiny pinched high waist (y=1.04) meeting curvy hips cleanly!
      if (ax < 0.23 && y >= 0.84 && y <= 1.32) {
        const waistEnv = Math.exp(-Math.pow((y - 1.04) / 0.135, 2));
        const hipFlare = y < 0.96 ? Math.min(1, (0.96 - y) / 0.12) : 0;
        const flareAmt = mode === 'slim-sweater' ? 0.015 : 0.05;
        const xScale = 1 - 0.2 * waistEnv + flareAmt * hipFlare;
        const zScale = 1 - 0.2 * waistEnv + 0.02 * hipFlare;
        x *= xScale;
        z = 0.02 + (z - 0.02) * zScale;
      }
      // Sleek slender feminine sleeves
      if (ax >= 0.21) {
        const t = THREE.MathUtils.clamp((ax - 0.21) / 0.27, 0, 1);
        const armCy = THREE.MathUtils.lerp(1.23, 1.03, t);
        const armCz = THREE.MathUtils.lerp(0.02, 0.15, t);
        const shrink = THREE.MathUtils.lerp(0.86, 0.82, t);
        y = armCy + (y - armCy) * shrink;
        z = armCz + (z - armCz) * shrink;
      }
      if (mode === 'slim-sweater') {
        if (y < 0.99 && ax < 0.24) {
          // Neatly crop sweater to high waist [0.92..0.99] cleanly meeting high-waisted flared trousers
          const frac = THREE.MathUtils.clamp((y - 0.85) / 0.14, 0, 1);
          y = 0.92 + frac * 0.07;
        }
        // Gently round tall shirt collar points into a neat classic crew-neck right at her collarbone!
        if (y > 1.362 && ax < 0.1) {
          const maxCrewY = z > 0.02 ? 1.368 : 1.384;
          if (y > maxCrewY) {
            y = maxCrewY + (y - maxCrewY) * 0.14;
          }
        }
        // Close the subtle button-placket V-notch at front-center throat into a smooth knit crew rim!
        if (z > 0.05 && ax < 0.032 && y > 1.295 && y < 1.368) {
          const notchEnv = Math.pow(1 - ax / 0.032, 1.4);
          if (y > 1.315) {
            y = THREE.MathUtils.lerp(y, 1.362, notchEnv * 0.65);
          }
          x *= 1 - 0.55 * notchEnv * THREE.MathUtils.clamp((y - 1.31) / 0.05, 0, 1);
        }
      }
    } else if (mode === 'slim-tee') {
      // Soft sloped shoulders + sleek high-waisted hourglass cinch flaring gently onto hips
      if (y > 1.22 && y < 1.38 && ax > 0.095 && ax < 0.27) {
        const shT = Math.exp(-Math.pow((y - 1.31) / 0.065, 2));
        const shX = THREE.MathUtils.clamp((ax - 0.095) / 0.12, 0, 1);
        y -= 0.01 * shT * shX;
        x *= 1 - 0.055 * shT * shX;
      }
      if (ax < 0.22 && y >= 0.86 && y <= 1.32) {
        const waistEnv = Math.exp(-Math.pow((y - 1.04) / 0.14, 2));
        const hipFlare = y < 0.96 ? Math.min(1, (0.96 - y) / 0.12) : 0;
        x *= 1 - 0.2 * waistEnv + 0.07 * hipFlare;
        z = 0.02 + (z - 0.02) * (1 - 0.19 * waistEnv + 0.04 * hipFlare);
      }
      // Gently lower front neckline so collarbones & gold pendant necklace shine cleanly!
      if (z > 0.04 && ax < 0.095 && y > 1.29) {
        const dip = Math.cos((ax / 0.095) * (Math.PI * 0.5)) * 0.038;
        y -= dip;
      }
    } else if (mode === 'slim-ski-jacket') {
      // Tailored women's BOGNER/Spyder hourglass ski jacket: delicate shoulders, cinched waist, soft hip flare!
      if (y > 1.23 && y < 1.4 && ax > 0.1 && ax < 0.28) {
        const shT = Math.exp(-Math.pow((y - 1.32) / 0.07, 2));
        const shX = THREE.MathUtils.clamp((ax - 0.1) / 0.12, 0, 1);
        y -= 0.012 * shT * shX;
        x *= 1 - 0.08 * shT * shX;
      }
      if (ax < 0.25 && y >= 0.78 && y <= 1.38) {
        const waistEnv = Math.exp(-Math.pow((y - 1.04) / 0.14, 2));
        const hipFlare = y < 0.95 ? Math.min(1, (0.95 - y) / 0.14) : 0;
        const xScale = 1 - 0.24 * waistEnv + 0.04 * hipFlare;
        const zScale = 1 - 0.25 * waistEnv + 0.02 * hipFlare;
        x *= xScale;
        z = 0.02 + (z - 0.02) * zScale;
      }
      if (y < 0.92 && ax < 0.26) {
        const frac = THREE.MathUtils.clamp((y - 0.8) / 0.12, 0, 1);
        y = 0.84 + frac * 0.08;
      }
      if (ax >= 0.2) {
        const t = THREE.MathUtils.clamp((ax - 0.2) / 0.3, 0, 1);
        const armCy = THREE.MathUtils.lerp(1.25, 1.02, t);
        const armCz = THREE.MathUtils.lerp(0.02, 0.16, t);
        y = armCy + (y - armCy) * 0.76;
        z = armCz + (z - armCz) * 0.76;
      }
    } else if (mode === 'slim-mid-coat') {
      // Feminine princess-line mid-thigh coat (delicate shoulders, cinched waist, graceful A-line skirt flare!)
      if (y > 1.23 && y < 1.4 && ax > 0.1 && ax < 0.28) {
        const shT = Math.exp(-Math.pow((y - 1.32) / 0.07, 2));
        const shX = THREE.MathUtils.clamp((ax - 0.1) / 0.12, 0, 1);
        y -= 0.012 * shT * shX;
        x *= 1 - 0.08 * shT * shX;
      }
      if (y < 0.88 && ax < 0.28) {
        const frac = THREE.MathUtils.clamp((y - 0.08) / 0.8, 0, 1);
        y = 0.71 + frac * 0.17;
      }
      if (ax < 0.26 && y >= 0.7 && y <= 1.38) {
        const waistEnv = Math.exp(-Math.pow((y - 1.04) / 0.14, 2));
        const skirtFlare = y < 0.94 ? Math.min(1, (0.94 - y) / 0.22) : 0;
        x *= 1 - 0.24 * waistEnv + 0.09 * skirtFlare;
        z = 0.02 + (z - 0.02) * (1 - 0.25 * waistEnv + 0.06 * skirtFlare);
      }
      if (ax >= 0.2) {
        const t = THREE.MathUtils.clamp((ax - 0.2) / 0.3, 0, 1);
        const armCy = THREE.MathUtils.lerp(1.25, 1.02, t);
        const armCz = THREE.MathUtils.lerp(0.02, 0.16, t);
        y = armCy + (y - armCy) * 0.76;
        z = armCz + (z - armCz) * 0.76;
      }
    } else if (mode === 'flare-trousers' || mode === 'wide-denim' || mode === 'ski-pants') {
      const legSign = x >= 0 ? 1 : -1;
      const legCx = legSign * THREE.MathUtils.lerp(0.182, 0.095, THREE.MathUtils.clamp((y - 0.06) / 0.78, 0, 1));
      const legCz = THREE.MathUtils.lerp(0.018, 0.014, THREE.MathUtils.clamp((y - 0.06) / 0.78, 0, 1));

      // Feminine hourglass high-waist cinch (y>0.95) + soft curvy feminine hips & upper thighs (y in 0.65..0.95)!
      if (y > 0.65) {
        const waistPinch = y > 0.94 ? THREE.MathUtils.clamp((y - 0.94) / 0.12, 0, 1) : 0;
        const hipBell = Math.exp(-Math.pow((y - 0.815) / 0.12, 2));
        x *= 1 - 0.12 * waistPinch + 0.13 * hipBell;
        // Soft rounded feminine hip/seat depth
        if (z < 0.02) {
          z -= 0.014 * hipBell * (1 - waistPinch);
        } else {
          z += 0.005 * hipBell * (1 - waistPinch);
        }
      }
      if (y <= 0.74) {
        if (mode === 'wide-denim' && ax > 0.018) {
          const t = THREE.MathUtils.clamp((0.74 - y) / 0.68, 0, 1);
          const flare = Math.pow(t, 1.05) * 0.024;
          const dx = x - legCx;
          const dz = z - legCz;
          const r = Math.max(0.001, Math.hypot(dx, dz));
          x += (dx / r) * flare;
          z += (dz / r) * flare;
        } else if (y > 0.44 && ax > 0.018) {
          const thighEnv = Math.sin(THREE.MathUtils.clamp((y - 0.44) / 0.3, 0, 1) * Math.PI);
          const shrink = mode === 'ski-pants' ? 0.02 : 0.05;
          x = legCx + (x - legCx) * (1 - shrink * thighEnv);
          z = legCz + (z - legCz) * (1 - shrink * thighEnv);
        } else if (y <= 0.44 && ax > 0.018) {
          const t = THREE.MathUtils.clamp((0.44 - y) / 0.38, 0, 1);
          const flare = Math.pow(t, 1.35) * (mode === 'ski-pants' ? 0.024 : 0.028);
          const dx = x - legCx;
          const dz = z - legCz;
          const r = Math.max(0.001, Math.hypot(dx, dz));
          x += (dx / r) * flare;
          z += (dz / r) * flare;
        }
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;

  if (accentOpts) {
    const colors = new Float32Array(pos.count * 3);
    const cPrim = new THREE.Color(accentOpts.primaryHex);
    const cSec = new THREE.Color(accentOpts.secondaryHex ?? accentOpts.primaryHex);
    const cAcc = new THREE.Color(accentOpts.accentHex ?? accentOpts.primaryHex);
    const cDark = new THREE.Color('#181a20');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ax = Math.abs(x);

      tmp.copy(cPrim);

      if (accentOpts.sweaterCreamHem) {
        // Subtle crisp white tee edge ONLY at very bottom hem (<0.935) & delicate crew rim (>1.352)
        if (ax < 0.22 && y < 0.935) {
          tmp.copy(cSec);
        } else if (ax < 0.088 && y > 1.352) {
          tmp.copy(cSec);
        }
      }

      if (accentOpts.viennaCardigan) {
        // Open-front Vienna coat showing burgundy cardigan + 3 gleaming gold buttons + black mock collar!
        if (z > 0.045 && ax < 0.068 && y > 0.92 && y < 1.32) {
          const isBtn =
            ax < 0.011 &&
            (Math.abs(y - 1.24) < 0.012 ||
              Math.abs(y - 1.15) < 0.012 ||
              Math.abs(y - 1.06) < 0.012);
          tmp.copy(isBtn ? cAcc : cSec);
        } else if (z > 0.04 && ax < 0.068 && y >= 1.32) {
          tmp.copy(cDark);
        }
      }

      if (accentOpts.sageTank && z > 0.045 && ax < 0.065 && y > 0.9 && y < 1.34) {
        tmp.copy(cSec);
      }

      if (accentOpts.skiStyle) {
        // Sporty alpine shoulder yoke & waist-slimming side contour panels!
        if (y > 1.3 && ax > 0.05) {
          tmp.copy(cSec);
        } else if (ax > 0.115 && ax < 0.175 && y > 0.9 && y < 1.22 && z < 0.05) {
          tmp.copy(cSec);
        } else if (ax > 0.26 && ax < 0.32 && y > 1.1 && y < 1.18) {
          tmp.copy(cAcc);
        }
      }

      if (accentOpts.showZipper && z > 0.045 && ax < 0.009 && y > 0.84 && y < 1.38) {
        tmp.copy(cAcc);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  geom.computeVertexNormals();
}

export class JhasCharacter {
  public readonly root: THREE.Group;
  private readonly bodyGroup: THREE.Group;
  private readonly loader = new GLTFLoader();

  private armatureGroup: THREE.Object3D | null = null;
  private sharedSkeleton: THREE.Skeleton | null = null;
  private bodyBindMatrix = new THREE.Matrix4();
  private bodyMesh: THREE.SkinnedMesh | null = null;
  private fullBodyIndexArray: Uint16Array | Uint32Array | null = null;
  private faceMorphMeshes: THREE.SkinnedMesh[] = [];
  private bonesByName = new Map<string, THREE.Bone>();

  private mixer: THREE.AnimationMixer | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private currentClipName: string | null = null;

  private readonly glbCache = new Map<string, Promise<GLTF>>();
  private activeHairMeshes: THREE.SkinnedMesh[] = [];
  private activeClothingMeshes: THREE.SkinnedMesh[] = [];
  private loadGeneration = 0;

  // Upright bone-locked anchors (local +Y up, +Z forward!)
  private headAnchor = new THREE.Group();
  private neckAnchor = new THREE.Group();
  private chestAnchor = new THREE.Group();
  private leftHandAnchor = new THREE.Group();
  private rightHandAnchor = new THREE.Group();

  private readonly customHairContainer = new THREE.Group();
  private readonly helmetContainer = new THREE.Group();
  private readonly gogglesContainer = new THREE.Group();
  private readonly accessoryContainer = new THREE.Group();
  private readonly earringsContainer = new THREE.Group();
  private readonly neckAccContainer = new THREE.Group();
  private readonly chestAccContainer = new THREE.Group();
  private readonly skisContainer = new THREE.Group();
  private readonly polesLeftContainer = new THREE.Group();
  private readonly polesRightContainer = new THREE.Group();
  private readonly drinkContainer = new THREE.Group();

  private readonly plumbobGroup: THREE.Group;
  private readonly plumbobMesh: THREE.Mesh;
  private readonly plumbobMaterial: THREE.MeshStandardMaterial;
  private readonly loadingRing: THREE.Mesh;

  private appearance: AppearanceConfig;
  private gear: SkiGearSelection;
  private gogglesDown = false;
  private skisAttached = false;
  private showPlumbob = true;
  private activePose: PoseId = 'idle';
  private twirlTimer = 0;
  private sipTimer = 0;
  private animTime = 0;
  private nextBlinkAt = 2.4;
  private blinkPhase = 0;
  private loaded = false;

  constructor(initialAppearance: AppearanceConfig, initialGear: SkiGearSelection) {
    this.appearance = { ...initialAppearance };
    this.gear = { ...initialGear };

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.headAnchor.add(
      this.customHairContainer,
      this.helmetContainer,
      this.gogglesContainer,
      this.accessoryContainer,
      this.earringsContainer
    );
    this.neckAnchor.add(this.neckAccContainer);
    this.chestAnchor.add(this.chestAccContainer);
    this.leftHandAnchor.add(this.polesLeftContainer);
    this.rightHandAnchor.add(this.polesRightContainer, this.drinkContainer);
    this.bodyGroup.add(this.skisContainer);

    this.loadingRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.018, 10, 32),
      new THREE.MeshStandardMaterial({
        color: '#e5be63',
        emissive: '#c99b3b',
        emissiveIntensity: 0.7,
      })
    );
    this.loadingRing.rotation.x = Math.PI / 2;
    this.loadingRing.position.y = 0.85;
    this.bodyGroup.add(this.loadingRing);

    // Iconic spinning glowing Sims Plumbob
    this.plumbobGroup = new THREE.Group();
    this.plumbobGroup.position.set(0, 1.88, 0);
    this.plumbobMaterial = new THREE.MeshStandardMaterial({
      color: '#34e865',
      emissive: '#1bbf4b',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.92,
    });
    const plumbobGeo = new THREE.OctahedronGeometry(0.088, 0);
    plumbobGeo.scale(0.75, 1.38, 0.75);
    this.plumbobMesh = new THREE.Mesh(plumbobGeo, this.plumbobMaterial);
    this.plumbobGroup.add(this.plumbobMesh);

    const edgeGeo = new THREE.EdgesGeometry(plumbobGeo);
    const edgeMat = new THREE.LineBasicMaterial({
      color: '#caffd8',
      transparent: true,
      opacity: 0.7,
    });
    this.plumbobMesh.add(new THREE.LineSegments(edgeGeo, edgeMat));
    this.root.add(this.plumbobGroup);

    void this.loadBaseCharacter();
  }

  private loadGlbCached(file: string): Promise<GLTF> {
    const existing = this.glbCache.get(file);
    if (existing) return existing;
    const loadAttempt = (retriesLeft: number): Promise<GLTF> =>
      new Promise<GLTF>((resolve, reject) => {
        this.loader.load(`${MODEL_BASE}${file}`, resolve, undefined, (err) => {
          if (retriesLeft > 0) {
            setTimeout(() => {
              loadAttempt(retriesLeft - 1).then(resolve, reject);
            }, 140);
          } else {
            this.glbCache.delete(file);
            reject(err);
          }
        });
      });
    const promise = loadAttempt(1);
    this.glbCache.set(file, promise);
    return promise;
  }

  /**
   * Apply True Disney Princess 3D face sculpt in exact raw rest-pose coordinates:
   * - Taller, rounder Disney Princess doe-eye openings (+3.6mm upper arch, -1.6mm lower opening)
   * - Cute petite softly upturned Disney button-soft nose
   * - Delicate heart-shaped jawline, graceful swan neck, plush rosy cheek apples & sweet smile!
   */
  private sculptJhasFaceAndSmile(bodyMesh: THREE.SkinnedMesh): void {
    const geo = bodyMesh.geometry;
    const pos = geo.attributes.position;
    if (!pos) return;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const ax = Math.abs(x);

      // 1. Graceful slender Disney Princess swan neck
      if (y > 1.335 && y < 1.448 && ax < 0.095) {
        const neckEnv = Math.sin(((y - 1.335) / (1.448 - 1.335)) * Math.PI);
        x *= 1 - 0.17 * neckEnv;
        z = 0.018 + (z - 0.018) * (1 - 0.12 * neckEnv);
      }

      // 2. Delicate heart-shaped Disney Princess lower jawline taper
      if (y > 1.42 && y < 1.525 && ax > 0.016 && ax < 0.088 && z > 0.008) {
        const jawY = Math.exp(-Math.pow((y - 1.458) / 0.028, 2));
        const jawX = Math.exp(-Math.pow((ax - 0.05) / 0.024, 2));
        x -= Math.sign(x) * 0.0085 * jawY * jawX;
      }

      // 3. BIG ROUND DISNEY PRINCESS DOE-EYES (aligned to raw rest-pose eye center y=1.5532!)
      if (y > 1.547 && y < 1.576 && ax > 0.011 && ax < 0.051 && z > 0.112) {
        const ux = (ax - DISNEY_EYE_CX) / 0.0135;
        const uy = (y - 1.5565) / 0.0085;
        const uw = Math.exp(-(ux * ux + uy * uy));
        y += 0.0036 * uw;
        z += 0.0022 * uw;
      }
      if (y > 1.532 && y < 1.551 && ax > 0.013 && ax < 0.049 && z > 0.112) {
        const lx = (ax - DISNEY_EYE_CX) / 0.0135;
        const ly = (y - 1.5455) / 0.0065;
        const lw = Math.exp(-(lx * lx + ly * ly));
        y -= 0.0016 * lw;
        z += 0.002 * lw;
      }

      // 4. CUTE PETITE SOFTLY UPTURNED DISNEY PRINCESS NOSE (raw nose tip y=1.5175!)
      if (y > 1.498 && y < 1.548 && ax < 0.024 && z > 0.128) {
        const nx = ax / 0.016;
        const ny = (y - 1.515) / 0.016;
        const nw = Math.exp(-(nx * nx + ny * ny));
        x *= 1 - 0.1 * nw;
        y += 0.002 * nw;
        z -= 0.0014 * nw;
      }

      // 5. SWEET NATURAL DISNEY PRINCESS SMILE + PLUSH ROSY CHEEK APPLES!
      if (y > 1.448 && y < 1.545 && z > 0.098) {
        const dCornerX = (ax - 0.025) / 0.016;
        const dCornerY = (y - 1.478) / 0.014;
        const dCornerZ = (z - 0.134) / 0.026;
        const cornerW = Math.exp(-(dCornerX * dCornerX + dCornerY * dCornerY + dCornerZ * dCornerZ));
        y += 0.0064 * cornerW;
        x += Math.sign(x) * 0.0025 * cornerW;
        z -= 0.0032 * cornerW;

        if (ax < 0.028 && Math.abs(y - 1.478) < 0.015 && z > 0.128) {
          const tx = Math.min(1, ax / 0.026);
          const lipEnv = Math.exp(-Math.pow((y - 1.478) / 0.011, 2));
          y += (-0.0005 + 0.003 * Math.pow(tx, 1.7)) * lipEnv;
        }

        const dCheekX = (ax - 0.036) / 0.024;
        const dCheekY = (y - 1.506) / 0.02;
        const dCheekZ = (z - 0.126) / 0.026;
        const cheekW = Math.exp(-(dCheekX * dCheekX + dCheekY * dCheekY + dCheekZ * dCheekZ));
        y += 0.003 * cheekW;
        z += 0.0046 * cheekW;
      }

      pos.setXYZ(i, x, y, z);
    }

    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  private async loadBaseCharacter(): Promise<void> {
    try {
      const texLoader = new THREE.TextureLoader();
      const loadTex = (url: string): Promise<THREE.Texture | null> =>
        texLoader
          .loadAsync(url)
          .then((tex) => {
            // CRITICAL for glTF UVs: flipY MUST be false!
            tex.flipY = false;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = 4;
            return tex;
          })
          .catch((err) => {
            console.warn(`Could not load Pixar texture ${url}:`, err);
            return null;
          });

      const [gltf, pixarSkinTex, pixarEyeTex] = await Promise.all([
        this.loadGlbCached('base_body_anim.glb'),
        loadTex(JHAS_PIXAR_SKIN_URL),
        loadTex(JHAS_PIXAR_EYE_URL),
      ]);

      const scene = gltf.scene;
      this.bodyGroup.add(scene);
      this.bodyGroup.remove(this.loadingRing);

      // Preserve the EXACT native glTF skeleton & inverseBindMatrices untouched!
      scene.traverse((obj) => {
        if (obj.name === 'Armature') {
          this.armatureGroup = obj;
        }
        if ((obj as THREE.Bone).isBone) {
          this.bonesByName.set(obj.name, obj as THREE.Bone);
        }
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
          const sm = obj as THREE.SkinnedMesh;
          sm.castShadow = true;
          sm.receiveShadow = true;
          sm.frustumCulled = false;

          if (!this.sharedSkeleton) {
            this.sharedSkeleton = sm.skeleton;
            this.bodyBindMatrix.copy(sm.bindMatrix);
          }

          const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
          const isEyePart =
            sm.name.startsWith('Eyes') ||
            mats.some((m) => m.name === 'Eye' || m.name === 'Iris' || m.name === 'Cornea');

          if (sm.name === 'Body') {
            this.bodyMesh = sm;
            if (sm.geometry.index) {
              this.fullBodyIndexArray = sm.geometry.index.array.slice() as Uint16Array | Uint32Array;
            }
            this.sculptJhasFaceAndSmile(sm);
          } else if (isEyePart) {
            // Enlarge left & right glossy eyeballs 1.18x around their exact rest-pose sphere centers!
            const ePos = sm.geometry.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < ePos.count; i++) {
              const ex = ePos.getX(i);
              const ey = ePos.getY(i);
              const ez = ePos.getZ(i);
              const cx = (ex >= 0 ? 1 : -1) * DISNEY_EYE_CX;
              ePos.setXYZ(
                i,
                cx + (ex - cx) * DISNEY_EYE_SCALE,
                DISNEY_EYE_CY + (ey - DISNEY_EYE_CY) * DISNEY_EYE_SCALE + 0.0008,
                DISNEY_EYE_CZ + (ez - DISNEY_EYE_CZ) * DISNEY_EYE_SCALE + 0.0008
              );
            }
            ePos.needsUpdate = true;
          } else if (sm.name === 'Teeth') {
            // Keep Teeth tucked safely inside the oral cavity so no tooth edge can ever poke through lips!
            const tPos = sm.geometry.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < tPos.count; i++) {
              tPos.setZ(i, tPos.getZ(i) - 0.006);
            }
            tPos.needsUpdate = true;
          } else if (sm.name === 'Eyebrows') {
            // Hide MakeHuman's flat brow card — Jhas's hand-painted soft Disney Princess brows shine cleanly!
            if (pixarSkinTex) {
              sm.visible = false;
            }
          } else if (sm.name === 'Eyelashes') {
            // Keep ONLY lush sweeping upper Disney eyelashes & lift/fan them to hug the taller upper eyelid!
            const lPos = sm.geometry.attributes.position as THREE.BufferAttribute;
            const lIdx = sm.geometry.index;
            if (lPos && lIdx) {
              const src = lIdx.array;
              const kept: number[] = [];
              for (let i = 0; i < src.length; i += 3) {
                const a = src[i];
                const b = src[i + 1];
                const c = src[i + 2];
                const cy = (lPos.getY(a) + lPos.getY(b) + lPos.getY(c)) / 3;
                if (cy >= 1.551) {
                  kept.push(a, b, c);
                }
              }
              const nextIdx = src instanceof Uint32Array ? new Uint32Array(kept) : new Uint16Array(kept);
              sm.geometry.setIndex(new THREE.BufferAttribute(nextIdx, 1));
              for (let i = 0; i < lPos.count; i++) {
                const lx = lPos.getX(i);
                const ly = lPos.getY(i);
                const lz = lPos.getZ(i);
                const ax = Math.abs(lx);
                const arch = Math.exp(-Math.pow((ax - DISNEY_EYE_CX) / 0.0145, 2));
                const outer = THREE.MathUtils.clamp((ax - (DISNEY_EYE_CX + 0.004)) / 0.015, 0, 1);
                lPos.setXYZ(
                  i,
                  lx + Math.sign(lx) * 0.0018 * outer,
                  ly + 0.0034 * arch + 0.0022 * outer,
                  lz + 0.0022 * arch + 0.001 * outer
                );
              }
              lPos.needsUpdate = true;
            }
          }

          if (sm.morphTargetDictionary && sm.morphTargetInfluences) {
            this.faceMorphMeshes.push(sm);
          }

          mats.forEach((m) => {
            if (m.name === 'Skin') {
              const std = m as THREE.MeshStandardMaterial;
              if (pixarSkinTex) {
                std.map = pixarSkinTex;
                // Remove realistic skin-pore normal map so skin is silky velvety Disney Princess smooth!
                std.normalMap = null;
                std.color.set('#ffffff');
                std.vertexColors = false;
                std.roughness = 0.56;
                std.metalness = 0.0;
                // Warm subsurface-scattering glow so cheek & chin shadows stay luminous & fairytale-rosy!
                std.emissive.set('#40190d');
                std.emissiveIntensity = 0.15;
                std.needsUpdate = true;
              } else {
                applyTintMaterial(m, '#b87c5a', { roughness: 0.54, metalness: 0.0 });
              }
            } else if (m.name === 'Eye' || m.name === 'Iris') {
              const std = m as THREE.MeshStandardMaterial;
              if (pixarEyeTex) {
                std.map = pixarEyeTex;
                std.color.set('#ffffff');
                std.roughness = 0.08;
                std.metalness = 0.04;
                // Luminous Disney iris bounce so huge espresso-amber eyes & triple catchlights sparkle!
                std.emissive.set('#2d1609');
                std.emissiveIntensity = 0.14;
                std.needsUpdate = true;
              }
            } else if (m.name === 'Eyelash') {
              const std = m as THREE.MeshStandardMaterial;
              std.alphaTest = 0.2;
              applyTintMaterial(m, JHAS_LASH_HEX, { roughness: 0.52 });
            } else if (m.name === 'Cornea') {
              const std = m as THREE.MeshStandardMaterial;
              std.roughness = 0.02;
              std.metalness = 0.1;
              std.transparent = true;
              std.opacity = 0.14;
            }
          });
        }
      });

      // Apply Jhas's feminine hourglass & Disney Princess facial morphs across Body, Eyes, Lashes, Teeth
      for (const sm of this.faceMorphMeshes) {
        this.applyMorphTargets(sm);
      }

      // Mount upright bone-locked anchors cleanly in native rest pose!
      scene.updateMatrixWorld(true);
      this.mountUprightAnchor('head', this.headAnchor, SLIM_HEAD_OFFSET);
      this.mountUprightAnchor('neck_01', this.neckAnchor, new THREE.Vector3(0, 0.014, 0));
      this.mountUprightAnchor('spine_03', this.chestAnchor, new THREE.Vector3(0, 0.012, 0));
      this.mountUprightAnchor('hand_l', this.leftHandAnchor);
      this.mountUprightAnchor('hand_r', this.rightHandAnchor);

      this.buildGoldHoops();

      // Native Three.js AnimationMixer driving the 53-bone skeleton smoothly!
      this.mixer = new THREE.AnimationMixer(scene);
      for (const clip of gltf.animations) {
        const action = this.mixer.clipAction(clip);
        this.actions.set(clip.name, action);
      }
      this.playClip('idle', 0);

      this.loaded = true;
      await this.rebuildVisuals();
    } catch (err) {
      console.error('Failed to load Disney Princess Jhas 3D model:', err);
    }
  }

  private applyMorphTargets(mesh: THREE.SkinnedMesh): void {
    const dict = mesh.morphTargetDictionary;
    const infl = mesh.morphTargetInfluences;
    if (!dict || !infl) return;
    // CRITICAL: base_body_anim.glb ships with all 92 morph weights pre-set to 1.0!
    infl.fill(0);
    for (const [name, weight] of Object.entries(JHAS_MORPHS)) {
      const idx = dict[name];
      if (idx !== undefined) {
        infl[idx] = weight;
      }
    }
    const corrPairs: [string, string, string][] = [
      ['corr_gender_female__weight_min', 'gender_female', 'weight_min'],
      ['corr_gender_female__muscle_min', 'gender_female', 'muscle_min'],
      ['corr_weight_min__muscle_min', 'weight_min', 'muscle_min'],
      ['corr_breast_cup_max__breast_firm_max', 'breast_cup_max', 'breast_firm_max'],
    ];
    for (const [corrName, a, b] of corrPairs) {
      const idx = dict[corrName];
      if (idx !== undefined && JHAS_MORPHS[a] && JHAS_MORPHS[b]) {
        infl[idx] = JHAS_MORPHS[a] * JHAS_MORPHS[b];
      }
    }
  }

  private mountUprightAnchor(
    boneName: string,
    anchor: THREE.Group,
    worldOffset?: THREE.Vector3
  ): void {
    const bone = this.bonesByName.get(boneName);
    if (!bone) return;
    const worldQuat = new THREE.Quaternion();
    bone.getWorldQuaternion(worldQuat);
    const invQuat = worldQuat.clone().invert();
    anchor.quaternion.copy(invQuat);
    if (worldOffset) {
      anchor.position.copy(worldOffset).applyQuaternion(invQuat);
    }
    bone.add(anchor);
  }

  private buildGoldHoops(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f5ce66',
      roughness: 0.14,
      metalness: 0.92,
      emissive: '#3d2a06',
      emissiveIntensity: 0.12,
    });
    const hoopGeo = new THREE.TorusGeometry(0.0115, 0.003, 10, 22);
    for (const side of [-1, 1]) {
      const hoop = new THREE.Mesh(hoopGeo, goldMat);
      hoop.position.set(side * 0.075, 0.009, -0.006);
      hoop.rotation.y = Math.PI / 2;
      this.earringsContainer.add(hoop);
    }
  }

  private playClip(name: string, fadeSec = 0.25): void {
    if (!this.mixer || this.currentClipName === name) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.currentClipName ? this.actions.get(this.currentClipName) : null;
    next.reset().fadeIn(fadeSec).play();
    if (prev && prev !== next) {
      prev.fadeOut(fadeSec);
    }
    this.currentClipName = name;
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
    if (options?.triggerTwirl) this.twirlTimer = 0.72;
    if (this.loaded) {
      void this.rebuildVisuals();
    }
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
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.006, 0.075, 8), cupMat);
      stem.position.y = -0.035;
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), cupMat);
      bowl.scale.set(1, 1.2, 1);
      bowl.position.y = 0.025;
      const spritz = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), liqMat);
      spritz.position.y = 0.02;
      this.drinkContainer.add(stem, bowl, spritz);
    } else {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.03, 0.076, 12), cupMat);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.01, 12), liqMat);
      liquid.position.y = 0.034;
      this.drinkContainer.add(mug, liquid);
    }
    this.drinkContainer.position.set(-0.028, -0.062, 0.048);
    this.sipTimer = 2.6;
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) g.remove(g.children[0]);
  }

  /**
   * Hides covered torso/leg/foot triangles inside tailored GLB clothes while keeping 100%
   * of her head, face, full slender neck, collarbones, wrists, and 5-finger caramel hands intact!
   */
  private updateVisibleBodySkin(opts: { shortSleeve: boolean }): void {
    if (!this.bodyMesh || !this.fullBodyIndexArray) return;
    const pos = this.bodyMesh.geometry.attributes.position;
    const src = this.fullBodyIndexArray;
    const kept: number[] = [];

    const armCutoffX = opts.shortSleeve ? 0.25 : 0.415;
    const neckCutoffY = 1.25;

    for (let i = 0; i < src.length; i += 3) {
      const a = src[i];
      const b = src[i + 1];
      const c = src[i + 2];

      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const cx = Math.abs((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3);

      const isHeadNeckUpperChest = cy >= neckCutoffY && cx < 0.13;
      const isExposedArmOrHand = cy >= 0.72 && cx >= armCutoffX;

      if (isHeadNeckUpperChest || isExposedArmOrHand) {
        kept.push(a, b, c);
      }
    }

    const nextIdx =
      src instanceof Uint32Array ? new Uint32Array(kept) : new Uint16Array(kept);
    this.bodyMesh.geometry.setIndex(new THREE.BufferAttribute(nextIdx, 1));
  }

  private bindAssetToSkeleton(
    gltf: GLTF,
    configureMesh: (mesh: THREE.SkinnedMesh, mat: THREE.MeshStandardMaterial) => void
  ): THREE.SkinnedMesh[] {
    if (!this.armatureGroup || !this.sharedSkeleton) return [];
    const added: THREE.SkinnedMesh[] = [];

    gltf.scene.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const src = obj as THREE.SkinnedMesh;
        const geom = src.geometry.clone();
        const srcMat = Array.isArray(src.material) ? src.material[0] : src.material;
        const mat = srcMat.clone() as THREE.MeshStandardMaterial;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = -1.8;
        mat.polygonOffsetUnits = -1.8;

        const mesh = new THREE.SkinnedMesh(geom, mat);
        mesh.name = src.name;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (src.morphTargetDictionary) {
          mesh.morphTargetDictionary = { ...src.morphTargetDictionary };
          mesh.morphTargetInfluences = new Array(
            Object.keys(src.morphTargetDictionary).length
          ).fill(0);
          this.applyMorphTargets(mesh);
        }
        mesh.bind(this.sharedSkeleton!, this.bodyBindMatrix);
        configureMesh(mesh, mat);
        this.armatureGroup!.add(mesh);
        added.push(mesh);
      }
    });

    return added;
  }

  /**
   * Builds Jhas's iconic hairstyles cleanly aligned to her real sculpted skull:
   * - 'box-braids': Natural forehead hairline, ultra-subtle center part & 48 lush
   *   forward-draping waist-length 3D box braids with sunlit honey-blonde tips!
   * - 'sleek-bun': Glossy center-parted sleek scalp + sculpted low nape chignon bun!
   */
  private buildCustomSignatureHair(
    style: 'box-braids' | 'sleek-bun',
    baseHex: string,
    tipHex: string,
    isOmbre: boolean,
    wearingHelmet: boolean
  ): void {
    this.clearGroup(this.customHairContainer);

    const hairMat = new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.34,
      metalness: 0.14,
    });

    // 1. Softly lofted Disney Princess braided crown cap (graceful volume — never flat or tight!)
    const capGeo = new THREE.SphereGeometry(0.09, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.72);
    capGeo.scale(0.92, 1.15, 1.17);
    const capPos = capGeo.attributes.position;
    const capCols = new Float32Array(capPos.count * 3);
    const cHair = new THREE.Color(baseHex);
    const cPart = new THREE.Color('#8e5c42');
    const tmp = new THREE.Color();

    const cyOff = 0.058;
    const czOff = 0.003;

    for (let i = 0; i < capPos.count; i++) {
      let x = capPos.getX(i);
      let y = capPos.getY(i);
      let z = capPos.getZ(i);

      // Soft lifted crown loft so forehead curve frames her face like a Disney Princess!
      if (z > 0.02 && y > 0.03) {
        z += 0.006 * Math.min(1, y / 0.085);
      }

      // Smooth soft arched forehead hairline curving gracefully toward temples
      const worldZ = z + czOff;
      if (worldZ > 0.032) {
        const sideFrac = Math.min(1, Math.abs(x) / 0.075);
        const hairlineY = 0.058 - 0.038 * sideFrac * sideFrac;
        if (y < hairlineY) {
          y = hairlineY;
          z *= 0.94;
        }
      }

      if (wearingHelmet && y > 0.035) {
        const t = Math.min(1, (y - 0.035) / 0.07);
        x *= 1 - 0.08 * t;
        y = 0.035 + (y - 0.035) * 0.82;
        z *= 1 - 0.08 * t;
      }

      capPos.setXYZ(i, x, y, z);

      // Crisp, delicate natural center part running cleanly down to the front forehead hairline!
      const isPartLine = Math.abs(x) < 0.0022 && y > 0.052 && worldZ > -0.045 && worldZ < 0.098;
      if (isPartLine) {
        const w = 1 - Math.abs(x) / 0.0022;
        tmp.copy(cHair).lerp(cPart, w * 0.68);
      } else {
        const ridge = style === 'box-braids' ? 0.86 + 0.18 * Math.sin(z * 320 + Math.abs(x) * 52) : 1.0;
        tmp.copy(cHair).multiplyScalar(ridge);
      }
      capCols[i * 3] = tmp.r;
      capCols[i * 3 + 1] = tmp.g;
      capCols[i * 3 + 2] = tmp.b;
    }
    capPos.needsUpdate = true;
    capGeo.setAttribute('color', new THREE.BufferAttribute(capCols, 3));
    capGeo.computeVertexNormals();

    const scalpMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      bumpMap: style === 'box-braids' ? getFabricBumpMap('cable-knit') : null,
      bumpScale: 0.01,
      roughness: style === 'box-braids' ? 0.54 : 0.42,
      metalness: 0.08,
      emissive: '#180a05',
      emissiveIntensity: 0.18,
    });
    const scalpCap = new THREE.Mesh(capGeo, scalpMat);
    scalpCap.position.set(0, cyOff, czOff);
    scalpCap.castShadow = true;
    scalpCap.receiveShadow = false;
    this.customHairContainer.add(scalpCap);

    if (style === 'sleek-bun') {
      const bunGroup = new THREE.Group();
      bunGroup.position.set(0, -0.004, -0.105);

      const core = new THREE.Mesh(new THREE.SphereGeometry(0.048, 18, 14), hairMat);
      core.scale.set(1.08, 0.96, 0.86);
      core.castShadow = true;
      bunGroup.add(core);

      for (let k = 0; k < 3; k++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.039 - k * 0.005, 0.012, 8, 22), hairMat);
        coil.position.z = -0.01 + k * 0.01;
        coil.rotation.z = k * 0.7;
        bunGroup.add(coil);
      }

      if (wearingHelmet) {
        bunGroup.position.set(0, -0.032, -0.108);
        bunGroup.scale.setScalar(0.84);
      }
      this.customHairContainer.add(bunGroup);
      return;
    }

    // 2. 72 Lush Flowing Disney Princess Waist-Length Box Braids with Radiant Honey-Gold Ombre Tips!
    const strands: { points: THREE.Vector3[]; baseR: number; tipR: number }[] = [];
    const crownY = wearingHelmet ? 0.148 : 0.162;

    // A) 22 Lush Front-Framing Chest-Draping Princess Box Braids hugging her delicate narrow shoulders!
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const frac = i / 10; // 0 = front hairline arch, 1 = just behind ear
        const startZ = THREE.MathUtils.lerp(0.072, -0.008, frac);
        const startY = crownY - (1 - frac) * 0.014;
        const templeX = side * THREE.MathUtils.lerp(0.07, 0.086, frac);
        const templeY = THREE.MathUtils.lerp(0.105, 0.092, frac);
        const templeZ = THREE.MathUtils.lerp(0.068, 0.006, frac);
        // Snug graceful Disney framing beside cheeks & neck, draping smoothly over delicate shoulders & bust!
        const cheekX = side * THREE.MathUtils.lerp(0.078, 0.088, frac);
        const shoulderX = side * THREE.MathUtils.lerp(0.068, 0.094, frac);
        const collarZ = THREE.MathUtils.lerp(0.064, 0.042, frac);
        const bustZ = THREE.MathUtils.lerp(0.126, 0.108, frac) + (i % 3) * 0.004;
        const organicWave = Math.sin(i * 2.3 + side) * 0.005;
        const endX = side * THREE.MathUtils.lerp(0.062, 0.088, frac) + organicWave;
        const lenY = THREE.MathUtils.lerp(-0.39, -0.33, frac) - (i % 4) * 0.015;

        const pts = [
          new THREE.Vector3(side * (0.004 + frac * 0.005), startY, startZ),
          new THREE.Vector3(templeX, templeY, templeZ),
          new THREE.Vector3(cheekX, 0.012, templeZ * 0.38 + 0.01),
          new THREE.Vector3(shoulderX, -0.1, collarZ),
          new THREE.Vector3(shoulderX * 0.96 + organicWave * 0.4, -0.22, bustZ),
          new THREE.Vector3(endX, lenY, bustZ - 0.016),
        ];
        strands.push({ points: pts, baseR: 0.0062, tipR: 0.0036 });
      }
    }

    // B) 50 Full Layered Side & Back Waist-Length Pixar Box Braids (rich volume closing all neck gaps!)
    const backCount = 50;
    for (let i = 0; i < backCount; i++) {
      const u = i / (backCount - 1);
      const ang = THREE.MathUtils.lerp(-1.46, 1.46, u);
      const layer = i % 2;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);

      const startX = sinA * (0.01 + layer * 0.014);
      const startZ = -0.006 - cosA * (0.02 + layer * 0.024);
      const midR = 0.082 + layer * 0.008;
      const shoulderR = 0.104 + layer * 0.013;
      const swayX = Math.sin(i * 1.9) * 0.009;
      const dropY = -0.44 - layer * 0.04 - (1 - Math.abs(sinA)) * 0.032;

      const pts = [
        new THREE.Vector3(startX, crownY - layer * 0.008, startZ),
        new THREE.Vector3(sinA * midR, 0.098 - layer * 0.012, -0.008 - cosA * (midR + 0.01)),
        new THREE.Vector3(sinA * (midR + 0.004), -0.016, -0.012 - cosA * (midR + 0.012)),
        new THREE.Vector3(sinA * shoulderR, -0.15, -0.022 - cosA * (0.08 + layer * 0.012)),
        new THREE.Vector3(sinA * (shoulderR * 0.94) + swayX * 0.5, -0.295, -0.03 - cosA * (0.078 + layer * 0.014)),
        new THREE.Vector3(sinA * (shoulderR * 0.88) + swayX, dropY, -0.036 - cosA * (0.074 + layer * 0.012)),
      ];
      strands.push({ points: pts, baseR: 0.0064, tipR: 0.0038 });
    }

    const braidsMesh = buildMergedBraidsMesh(strands, baseHex, tipHex, isOmbre);
    const braidPivot = new THREE.Group();
    braidPivot.name = 'jhas_braids_flow';
    braidPivot.position.set(0, 0.142, -0.02);
    braidsMesh.position.set(0, -0.142, 0.02);
    braidPivot.add(braidsMesh);
    this.customHairContainer.add(braidPivot);
  }

  private async rebuildVisuals(): Promise<void> {
    if (!this.armatureGroup || !this.sharedSkeleton || !this.bodyMesh) return;
    const gen = ++this.loadGeneration;

    this.earringsContainer.visible = this.appearance.goldHoops;

    const skiJacket = findJacket(this.gear.jacketId);
    const skiPants = findPants(this.gear.pantsId);
    const skiBoots = findBoots(this.gear.bootsId);
    const gloves = findGloves(this.gear.glovesId);
    const helmet = findHelmet(this.gear.helmetId);

    const casualTop = CASUAL_TOPS.find((t) => t.id === this.appearance.casualTop) ?? CASUAL_TOPS[0];
    const casualBottom =
      CASUAL_BOTTOMS.find((b) => b.id === this.appearance.casualBottom) ?? CASUAL_BOTTOMS[0];
    const casualShoe =
      CASUAL_SHOES.find((s) => s.id === this.appearance.casualShoe) ?? CASUAL_SHOES[0];
    const hairColor = HAIR_COLORS.find((c) => c.id === this.appearance.hairColor) ?? HAIR_COLORS[0];
    const isOmbre = this.appearance.hairColor === 'honey-ombre';

    // 1. Synchronous Headwear, Goggles, Gloves, Accessories, Skis & Custom Signature Hair!
    this.buildGlovesOverlay(gloves);
    this.buildHeadwearAndAccessories();
    this.buildSkisAndPoles();

    const useCustomHair =
      this.appearance.hairStyle === 'box-braids' || this.appearance.hairStyle === 'sleek-bun';

    if (useCustomHair) {
      for (const m of this.activeHairMeshes) this.armatureGroup.remove(m);
      this.activeHairMeshes = [];
      this.buildCustomSignatureHair(
        this.appearance.hairStyle as 'box-braids' | 'sleek-bun',
        hairColor.baseHex,
        hairColor.tipHex,
        isOmbre,
        Boolean(helmet)
      );
    } else {
      this.clearGroup(this.customHairContainer);
    }

    // 2. Build Tailored Razor-Clean GLB Garment Specs!
    interface GarmentSpec {
      file: string;
      color: string;
      roughness: number;
      metalness: number;
      tailor?: TailorMode;
      bumpKind?: 'cable-knit' | 'quilted' | 'shearling';
      bumpScale?: number;
      accentOpts?: Parameters<typeof tailorGlbGeometry>[2];
      clearMap?: boolean;
      extraOffset?: number;
    }

    const garmentSpecs: GarmentSpec[] = [];

    // A) Bottoms (Silky matte jet-black flared trousers / authentic denim wide jeans / tailored ski pants!)
    const isDenim = !skiPants && casualBottom.id === 'indigo-denim';
    const isWide =
      !skiPants && (casualBottom.id === 'indigo-denim' || casualBottom.id === 'olive-wide');
    garmentSpecs.push({
      file: 'clothing_jeans.glb',
      color: skiPants ? skiPants.primaryColor : casualBottom.color,
      roughness: skiPants ? 0.42 : isDenim ? 0.84 : 0.94,
      metalness: skiPants ? 0.08 : 0.0,
      tailor: skiPants ? 'ski-pants' : isWide ? 'wide-denim' : 'flare-trousers',
      clearMap: !isDenim,
    });

    // B) Footwear (Crisp 3D Sneakers / Shearling Boots / Real-Brand Ski Boots)
    const useBoots = Boolean(skiBoots) || casualShoe.id === 'shearling-boots';
    garmentSpecs.push({
      file: useBoots ? 'clothing_boots.glb' : 'clothing_shoes.glb',
      color: skiBoots ? skiBoots.primaryColor : casualShoe.primary,
      roughness: skiBoots ? 0.24 : 0.58,
      metalness: skiBoots ? 0.2 : 0.04,
      extraOffset: -2.4,
    });

    // C) Single-Layer Razor-Clean Tailored Tops & Waist-Cinched Real-Brand Ski Jackets (ZERO Z-fighting!)
    let shortSleeve = false;

    if (skiJacket) {
      const isGlossy = skiJacket.finish === 'glossy';
      garmentSpecs.push({
        file: 'clothing_jacket.glb',
        color: skiJacket.primaryColor,
        roughness: isGlossy ? 0.22 : 0.48,
        metalness: isGlossy ? 0.16 : 0.06,
        tailor: 'slim-ski-jacket',
        bumpKind: 'quilted',
        bumpScale: 0.0055,
        accentOpts: {
          primaryHex: skiJacket.primaryColor,
          secondaryHex: skiJacket.secondaryColor,
          accentHex: skiJacket.accentColor,
          showZipper: true,
          skiStyle: true,
        },
        extraOffset: -3.2,
      });
    } else if (casualTop.id === 'sky-cable-knit') {
      // EXACT MATCH TO PHOTO 6: Clean pure sky-blue cable-knit crew-neck sweater (zero jagged hem smudges!)
      garmentSpecs.push({
        file: 'clothing_shirt.glb',
        color: casualTop.primary,
        roughness: 0.86,
        metalness: 0.02,
        tailor: 'slim-sweater',
        bumpKind: 'cable-knit',
        bumpScale: 0.0065,
        extraOffset: -3.0,
      });
    } else if (casualTop.id === 'vienna-shearling') {
      // EXACT MATCH TO PHOTO 2: Tailored mid-thigh cream shearling coat over burgundy gold-button cardigan!
      garmentSpecs.push({
        file: 'clothing_trenchcoat.glb',
        color: casualTop.primary,
        roughness: 0.88,
        metalness: 0.02,
        tailor: 'slim-mid-coat',
        bumpKind: 'shearling',
        bumpScale: 0.005,
        accentOpts: {
          primaryHex: casualTop.primary,
          secondaryHex: casualTop.secondary,
          accentHex: '#f0ca63',
          viennaCardigan: true,
        },
        extraOffset: -3.2,
      });
    } else if (casualTop.id === 'espresso-scoop') {
      // EXACT MATCH TO PHOTO 1: Sleek fitted espresso-brown short-sleeve tee + collarbone & gold pendant!
      shortSleeve = true;
      garmentSpecs.push({
        file: 'clothing_tshirt.glb',
        color: casualTop.primary,
        roughness: 0.68,
        metalness: 0.03,
        tailor: 'slim-tee',
      });
    } else if (casualTop.id === 'city-puffer') {
      // EXACT MATCH TO PHOTO 7: Tailored slim mid-thigh black quilted winter puffer coat + grey scarf!
      garmentSpecs.push({
        file: 'clothing_trenchcoat.glb',
        color: casualTop.primary,
        roughness: 0.36,
        metalness: 0.1,
        tailor: 'slim-mid-coat',
        bumpKind: 'quilted',
        bumpScale: 0.0055,
        extraOffset: -3.2,
      });
    } else {
      // EXACT MATCH TO PHOTO 3: Slim-tailored sage-green overshirt over black inner tank!
      garmentSpecs.push({
        file: 'clothing_shirt.glb',
        color: casualTop.primary,
        roughness: 0.78,
        metalness: 0.02,
        tailor: 'slim-overshirt',
        accentOpts: {
          primaryHex: casualTop.primary,
          secondaryHex: casualTop.secondary,
          sageTank: true,
        },
        extraOffset: -3.0,
      });
    }

    const altHairFileMap: Record<string, string> = {
      'sleek-straight': 'hair_long01.glb',
      'high-braid-bun': 'hair_braid01.glb',
      'soft-waves': 'hair_bob01.glb',
    };
    const altHairFile = !useCustomHair ? altHairFileMap[this.appearance.hairStyle] ?? 'hair_long01.glb' : null;

    const clothPromises = garmentSpecs.map((spec) => this.loadGlbCached(spec.file));
    const hairPromise = altHairFile ? this.loadGlbCached(altHairFile) : null;

    const clothResults = await Promise.allSettled(clothPromises);
    const hairResult = hairPromise ? (await Promise.allSettled([hairPromise]))[0] : null;

    if (gen !== this.loadGeneration || !this.armatureGroup) return;

    // Swap Alt Hair GLB cleanly if needed
    if (altHairFile && hairResult && hairResult.status === 'fulfilled') {
      for (const m of this.activeHairMeshes) this.armatureGroup.remove(m);
      this.activeHairMeshes = [];
      this.activeHairMeshes = this.bindAssetToSkeleton(hairResult.value, (mesh) => {
        applyHairOmbreGradient(mesh, hairColor.baseHex, hairColor.tipHex, isOmbre);
        if (helmet) {
          const pos = mesh.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y > 1.55) {
              const x = pos.getX(i);
              const z = pos.getZ(i);
              const t = Math.min(1, (y - 1.55) / 0.14);
              pos.setXYZ(i, x * (1 - 0.18 * t), 1.55 + (y - 1.55) * 0.65, z * (1 - 0.16 * t));
            }
          }
          pos.needsUpdate = true;
        }
      });
    }

    // Swap Tailored Clothing cleanly (guarding against partial failure so Jhas never loses her outfit!)
    const resolvedClothing: { gltf: GLTF; spec: GarmentSpec }[] = [];
    clothResults.forEach((res, idx) => {
      if (res.status === 'fulfilled') {
        resolvedClothing.push({ gltf: res.value, spec: garmentSpecs[idx] });
      }
    });

    if (
      resolvedClothing.length === garmentSpecs.length ||
      (this.activeClothingMeshes.length === 0 && resolvedClothing.length > 0)
    ) {
      this.updateVisibleBodySkin({ shortSleeve });
      for (const m of this.activeClothingMeshes) this.armatureGroup.remove(m);
      this.activeClothingMeshes = [];

      resolvedClothing.forEach(({ gltf, spec }) => {
        const meshes = this.bindAssetToSkeleton(gltf, (mesh, mat) => {
          if (spec.tailor) {
            tailorGlbGeometry(mesh.geometry, spec.tailor, spec.accentOpts);
          }

          if (spec.clearMap) {
            mat.map = null;
            mat.normalMap = null;
          }

          if (spec.accentOpts) {
            const gain = spec.clearMap ? 1.0 : (mat.userData?.tint?.gain as number | undefined) ?? 1.85;
            mat.vertexColors = true;
            mat.color.setRGB(gain, gain, gain);
            mat.roughness = spec.roughness;
            mat.metalness = spec.metalness;
          } else {
            applyTintMaterial(mat, spec.color, {
              roughness: spec.roughness,
              metalness: spec.metalness,
              gainOverride: spec.clearMap ? 1.0 : undefined,
            });
          }

          if (spec.bumpKind) {
            mat.bumpMap = getFabricBumpMap(spec.bumpKind);
            mat.bumpScale = spec.bumpScale ?? 0.005;
          }

          if (spec.extraOffset) {
            mat.polygonOffsetFactor = spec.extraOffset;
            mat.polygonOffsetUnits = spec.extraOffset;
          }
          mat.needsUpdate = true;
        });
        this.activeClothingMeshes.push(...meshes);
      });
    }
  }

  private buildGlovesOverlay(gloves: CatalogItemBase | null): void {
    const entries: [THREE.Group, number][] = [
      [this.leftHandAnchor, 1],
      [this.rightHandAnchor, -1],
    ];
    for (const [anchor, side] of entries) {
      const old = anchor.getObjectByName('ski_glove_overlay');
      if (old) anchor.remove(old);
      if (gloves) {
        const gloveMat = new THREE.MeshStandardMaterial({
          color: gloves.primaryColor,
          roughness: 0.5,
          metalness: 0.08,
        });
        const cuffMat = new THREE.MeshStandardMaterial({
          color: gloves.secondaryColor,
          roughness: 0.35,
          metalness: 0.4,
        });
        const g = new THREE.Group();
        g.name = 'ski_glove_overlay';
        const mitten = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.072, 6, 10), gloveMat);
        mitten.scale.set(0.86, 1, 1.12);
        mitten.position.set(side * 0.028, -0.062, 0.048);
        mitten.rotation.x = 0.52;
        mitten.rotation.z = side * 0.32;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.035, 0.042, 10), cuffMat);
        cuff.position.set(side * 0.012, -0.018, 0.014);
        cuff.rotation.x = 0.52;
        cuff.rotation.z = side * 0.32;
        g.add(mitten, cuff);
        anchor.add(g);
      }
    }
  }

  private buildHeadwearAndAccessories(): void {
    this.clearGroup(this.helmetContainer);
    this.clearGroup(this.gogglesContainer);
    this.clearGroup(this.accessoryContainer);
    this.clearGroup(this.neckAccContainer);
    this.clearGroup(this.chestAccContainer);

    const helmet = findHelmet(this.gear.helmetId);
    const goggles = findGoggles(this.gear.gogglesId);
    const skiJacket = findJacket(this.gear.jacketId);
    const casualTop = CASUAL_TOPS.find((t) => t.id === this.appearance.casualTop) ?? CASUAL_TOPS[0];

    // 1. Sculpted Aerodynamic Alpine Ski Helmet
    if (helmet) {
      const shellMat = new THREE.MeshStandardMaterial({
        color: helmet.primaryColor,
        roughness: helmet.finish === 'glossy' ? 0.16 : helmet.finish === 'metallic' ? 0.28 : 0.58,
        metalness: helmet.finish === 'metallic' ? 0.48 : helmet.finish === 'glossy' ? 0.14 : 0.06,
      });
      const padMat = new THREE.MeshStandardMaterial({
        color: helmet.secondaryColor,
        roughness: 0.72,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: helmet.accentColor,
        roughness: 0.24,
        metalness: 0.68,
      });

      const hGroup = new THREE.Group();
      hGroup.position.set(0, 0.064, -0.006);

      const domeGeo = new THREE.SphereGeometry(0.114, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.5);
      domeGeo.scale(0.95, 1.04, 1.12);
      const dome = new THREE.Mesh(domeGeo, shellMat);
      dome.rotation.x = -0.18;
      dome.castShadow = true;
      hGroup.add(dome);

      const backShell = new THREE.Mesh(
        new THREE.SphereGeometry(
          0.114,
          22,
          16,
          Math.PI * 1.04,
          Math.PI * 0.92,
          Math.PI * 0.36,
          Math.PI * 0.44
        ),
        shellMat
      );
      backShell.scale.set(0.95, 1.04, 1.12);
      backShell.position.y = -0.008;
      hGroup.add(backShell);

      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.106, 0.116, 0.014, 22, 1, true, -Math.PI * 0.27, Math.PI * 0.54),
        shellMat
      );
      brim.scale.set(0.95, 1, 1.12);
      brim.position.set(0, 0.032, 0.01);
      hGroup.add(brim);

      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.116, 0.0055, 8, 24, Math.PI * 0.85),
        accentMat
      );
      stripe.scale.set(1.1, 1.04, 1);
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = 0.22;
      hGroup.add(stripe);

      const padGeo = new THREE.SphereGeometry(0.038, 12, 10);
      padGeo.scale(0.42, 1.18, 0.95);
      for (const side of [-1, 1]) {
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(side * 0.1, -0.028, -0.006);
        hGroup.add(pad);
      }
      this.helmetContainer.add(hGroup);
    }

    // 2. Curved Frameless Iridescent Mirror Ski Goggles
    if (goggles) {
      const strapMat = new THREE.MeshStandardMaterial({ color: goggles.secondaryColor, roughness: 0.7 });
      const frameMat = new THREE.MeshStandardMaterial({
        color: goggles.secondaryColor,
        roughness: 0.32,
        metalness: 0.22,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: goggles.primaryColor,
        emissive: goggles.primaryColor,
        emissiveIntensity: 0.22,
        roughness: 0.08,
        metalness: 0.88,
      });

      const goggleRig = new THREE.Group();
      const strapR = helmet ? 0.106 : 0.092;
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(strapR, strapR, 0.024, 26, 1, true),
        strapMat
      );
      strap.scale.set(0.95, 1, 1.08);
      goggleRig.add(strap);

      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(
          strapR + 0.006,
          strapR + 0.005,
          0.042,
          24,
          1,
          true,
          -Math.PI * 0.23,
          Math.PI * 0.46
        ),
        lensMat
      );
      lens.scale.set(0.95, 1, 1.08);
      goggleRig.add(lens);

      const rimGeo = new THREE.CylinderGeometry(
        strapR + 0.008,
        strapR + 0.008,
        0.0055,
        24,
        1,
        true,
        -Math.PI * 0.24,
        Math.PI * 0.48
      );
      const topRim = new THREE.Mesh(rimGeo, frameMat);
      topRim.scale.set(0.95, 1, 1.08);
      topRim.position.y = 0.022;
      const botRim = new THREE.Mesh(rimGeo, frameMat);
      botRim.scale.set(0.95, 1, 1.08);
      botRim.position.y = -0.022;
      goggleRig.add(topRim, botRim);

      if (this.gogglesDown || !helmet) {
        goggleRig.position.set(0, 0.042, -0.008);
      } else {
        goggleRig.position.set(0, 0.114, -0.004);
        goggleRig.rotation.x = -0.26;
      }
      this.gogglesContainer.add(goggleRig);
    }

    // 3. Casual Accessories (Eyeglasses, Shades, Colón Cap)
    const acc = this.appearance.casualAccessory;
    if (!goggles && (acc === 'glasses' || acc === 'sunglasses')) {
      const isShades = acc === 'sunglasses';
      const frameMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#111216' : '#3a2216',
        roughness: 0.22,
        metalness: 0.2,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#0d1016' : '#e6f4ff',
        roughness: 0.06,
        metalness: isShades ? 0.8 : 0.1,
        transparent: true,
        opacity: isShades ? 0.92 : 0.22,
      });

      const glassesGroup = new THREE.Group();
      glassesGroup.position.set(0, 0.042, 0.096);
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(isShades ? 0.0185 : 0.0195, 0.0024, 8, 18),
          frameMat
        );
        rim.scale.set(1.22, isShades ? 0.72 : 0.92, 1);
        rim.position.set(side * 0.029, 0, 0);
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(isShades ? 0.0175 : 0.0185, 16),
          lensMat
        );
        lens.scale.set(1.2, isShades ? 0.7 : 0.9, 1);
        lens.position.set(side * 0.029, 0, -0.001);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.108), frameMat);
        arm.position.set(side * 0.058, 0.001, -0.054);
        glassesGroup.add(rim, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.003, 0.003), frameMat);
      glassesGroup.add(bridge);
      this.accessoryContainer.add(glassesGroup);
    }

    if (!helmet && acc === 'colon-cap') {
      const goldMat = new THREE.MeshStandardMaterial({ color: '#f2b824', roughness: 0.6 });
      const blueMat = new THREE.MeshStandardMaterial({ color: '#2163b5', roughness: 0.6 });
      const cap = new THREE.Group();
      cap.position.set(0, 0.072, -0.004);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.106, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        goldMat
      );
      dome.scale.set(0.96, 1.02, 1.12);
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.102, 0.115, 0.01, 18, 1, false, -0.8, 1.6),
        blueMat
      );
      brim.position.set(0, 0.004, 0.064);
      brim.rotation.x = 0.08;
      const sidePanel = new THREE.Mesh(
        new THREE.SphereGeometry(0.108, 18, 12, Math.PI * 0.65, Math.PI * 0.7, 0, Math.PI * 0.5),
        blueMat
      );
      sidePanel.scale.set(0.96, 1.02, 1.12);
      cap.add(dome, brim, sidePanel);
      this.accessoryContainer.add(cap);
    }

    // 4. Cozy Knit Scarf — or seamless ribbed crew-neck collar on Sky Cable-Knit Sweater (eliminating V-notch!)
    if (!skiJacket && (acc === 'knit-scarf' || casualTop.id === 'city-puffer')) {
      const scarfHex = casualTop.id === 'city-puffer' ? '#8d939e' : '#f2e8da';
      const scarfMat = new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.92 });
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.023, 10, 22), scarfMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, -0.012, 0.012);
      this.neckAccContainer.add(wrap);
    } else if (!skiJacket && casualTop.id === 'sky-cable-knit') {
      // Cozy ribbed crew-neck collar ring & subtle cream under-tee trim matching Jhas's blue cable-knit sweater!
      const knitMat = new THREE.MeshStandardMaterial({
        color: casualTop.primary,
        bumpMap: getFabricBumpMap('cable-knit'),
        bumpScale: 0.005,
        roughness: 0.86,
        metalness: 0.02,
      });
      const teeTrimMat = new THREE.MeshStandardMaterial({
        color: casualTop.secondary,
        roughness: 0.88,
      });
      const crewRing = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.021, 10, 26), knitMat);
      crewRing.scale.set(1.06, 0.96, 0.88);
      crewRing.rotation.x = Math.PI / 2 + 0.22;
      crewRing.position.set(0, -0.029, 0.014);
      const teeRim = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.0065, 8, 24), teeTrimMat);
      teeRim.scale.set(1.04, 0.94, 0.9);
      teeRim.rotation.x = Math.PI / 2 + 0.14;
      teeRim.position.set(0, -0.012, 0.008);
      this.neckAccContainer.add(crewRing, teeRim);
    }

    // 5. Dainty Gold Pendant Necklace
    if (!skiJacket && (casualTop.id === 'espresso-scoop' || casualTop.id === 'sage-overshirt')) {
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#ebc760',
        metalness: 0.92,
        roughness: 0.16,
      });
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.0014, 6, 22), goldMat);
      chain.rotation.x = Math.PI / 2 + 0.42;
      chain.position.set(0, 0.258, 0.042);
      const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), goldMat);
      pendant.position.set(0, 0.228, 0.095);
      this.chestAccContainer.add(chain, pendant);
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
      skiUnit.position.set(side * 0.105, 0.014, 0.06);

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

    const buildPole = (target: THREE.Group, side: number) => {
      const pole = new THREE.Group();
      pole.position.set(side * 0.028, -0.062, 0.048);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.005, 1.02, 8), poleMat);
      shaft.position.set(0, -0.46, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.01, 0.12, 8), gripMat);
      grip.position.set(0, 0.01, 0);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 12), gripMat);
      basket.position.set(0, -0.9, 0);
      pole.add(shaft, grip, basket);
      pole.rotation.x = 0.65;
      target.add(pole);
    };
    buildPole(this.polesLeftContainer, 1);
    buildPole(this.polesRightContainer, -1);
  }

  private setBlinkAndGaze(dt: number): void {
    if (this.faceMorphMeshes.length === 0) return;

    // Warm dreamy Disney Princess gaze (0.14 resting upper lid kissing top of iris) blinking naturally to 1.0!
    const baseBlink = 0.14;
    let blinkW = baseBlink;
    if (this.blinkPhase > 0) {
      this.blinkPhase += dt * 11;
      blinkW = this.blinkPhase < Math.PI ? baseBlink + Math.sin(this.blinkPhase) * (1 - baseBlink) : baseBlink;
      if (this.blinkPhase >= Math.PI) this.blinkPhase = 0;
    } else if (this.animTime >= this.nextBlinkAt) {
      this.blinkPhase = 0.01;
      this.nextBlinkAt = this.animTime + 3.0 + Math.random() * 2.8;
    }

    const glance = Math.sin(this.animTime * 0.75) * 0.14;
    for (const sm of this.faceMorphMeshes) {
      const d = sm.morphTargetDictionary;
      const infl = sm.morphTargetInfluences;
      if (!d || !infl) continue;
      if (d.blink_left !== undefined) infl[d.blink_left] = blinkW;
      if (d.blink_right !== undefined) infl[d.blink_right] = blinkW;
      if (d.look_left !== undefined) infl[d.look_left] = Math.max(0, glance);
      if (d.look_right !== undefined) infl[d.look_right] = Math.max(0, -glance);
    }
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

    if (!this.loaded) {
      this.loadingRing.rotation.z += dt * 3;
      if (this.showPlumbob) {
        this.plumbobMesh.rotation.y += dt * 1.9;
      }
      return;
    }

    this.setBlinkAndGaze(dt);

    if (this.showPlumbob) {
      this.plumbobMesh.rotation.y += dt * 1.9;
      this.plumbobGroup.position.y = 1.94 + Math.sin(this.animTime * 2.8) * 0.036;
    }

    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - dt);
      const p = 1 - this.twirlTimer / 0.72;
      this.bodyGroup.rotation.y = Math.sin(p * Math.PI) * Math.PI * 2;
      this.bodyGroup.position.y = Math.sin(p * Math.PI) * 0.08;
    } else if (state.mode !== 'skiing') {
      this.bodyGroup.rotation.y = THREE.MathUtils.lerp(
        this.bodyGroup.rotation.y,
        0,
        Math.min(1, dt * 10)
      );
      this.bodyGroup.position.y = THREE.MathUtils.lerp(
        this.bodyGroup.position.y,
        0,
        Math.min(1, dt * 10)
      );
    }

    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 0, Math.min(1, dt * 10));
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, 0, Math.min(1, dt * 10));

    // Gentle organic sway on her waist-length 3D box braids only (scalp stays locked!)
    const speed = state.speed ?? 0;
    const braidObj = this.customHairContainer.getObjectByName('jhas_braids_flow');
    if (braidObj) {
      const braidSway =
        state.mode === 'skiing'
          ? 0.16 + Math.sin(this.animTime * 6) * 0.035
          : speed > 0.15
            ? 0.06 + Math.sin(this.animTime * 8) * 0.025
            : Math.sin(this.animTime * 1.6) * 0.012;
      braidObj.rotation.x = THREE.MathUtils.lerp(
        braidObj.rotation.x,
        braidSway,
        Math.min(1, dt * 6)
      );
    }

    // Play native 53-bone motion-captured AnimationClip!
    if (state.mode === 'village' && speed > 0.15) {
      this.playClip('walk', 0.2);
      if (this.mixer) this.mixer.update(dt * Math.max(0.75, speed / 4.2));
    } else if (state.mode === 'skiing' && state.airborne) {
      this.playClip('jump', 0.15);
      if (this.mixer) this.mixer.update(dt * 1.1);
    } else if (state.mode === 'lodge' || this.activePose === 'celebrate') {
      this.playClip('idle_fidget', 0.25);
      if (this.mixer) this.mixer.update(dt * 1.35);
      this.bodyGroup.position.y = Math.abs(Math.sin(this.animTime * 4.8)) * 0.06;
    } else if (this.activePose === 'wave') {
      this.playClip('idle_look', 0.25);
      if (this.mixer) this.mixer.update(dt);
    } else {
      this.playClip(state.mode === 'studio' ? 'idle_breathe' : 'idle', 0.25);
      if (this.mixer) this.mixer.update(dt);
    }

    // True Disney Princess Feminine Skeleton Proportions (applied cleanly after mixer!):
    // - Narrow delicate feminine shoulders (-6cm total via clavicle length 0.80x!)
    // - Slender dainty upper & lower arms (zero male V-shape!)
    // - Classic Disney Princess 1.18x expressive head proportion!
    const clavL = this.bonesByName.get('clavicle_l');
    const clavR = this.bonesByName.get('clavicle_r');
    const uArmL = this.bonesByName.get('upperarm_l');
    const uArmR = this.bonesByName.get('upperarm_r');
    const lArmL = this.bonesByName.get('lowerarm_l');
    const lArmR = this.bonesByName.get('lowerarm_r');
    if (clavL) clavL.scale.set(0.92, 0.8, 0.92);
    if (clavR) clavR.scale.set(0.92, 0.8, 0.92);
    if (uArmL) uArmL.scale.set(0.88, 1.18, 0.88);
    if (uArmR) uArmR.scale.set(0.88, 1.18, 0.88);
    if (lArmL) lArmL.scale.set(0.92, 1.04, 0.92);
    if (lArmR) lArmR.scale.set(0.92, 1.04, 0.92);

    const headBone = this.bonesByName.get('head');
    if (headBone) {
      headBone.scale.setScalar(PIXAR_HEAD_SCALE);
    }

    // Additive skeletal adjustments on top of AnimationMixer
    if (state.mode === 'cablecar') {
      const tl = this.bonesByName.get('thigh_l');
      const tr = this.bonesByName.get('thigh_r');
      const cl = this.bonesByName.get('calf_l');
      const cr = this.bonesByName.get('calf_r');
      if (tl) tl.rotateX(1.35);
      if (tr) tr.rotateX(1.35);
      if (cl) cl.rotateX(-1.35);
      if (cr) cr.rotateX(-1.35);
      this.bodyGroup.position.y = -0.26;
    } else if (state.mode === 'skiing') {
      const carve = state.carveAngle ?? 0;
      const air = Boolean(state.airborne);
      const trickSpin = state.trickSpin ?? 0;

      this.bodyGroup.rotation.z = -carve * 0.4;
      this.bodyGroup.rotation.y = trickSpin + carve * 0.26;
      if (!air) {
        this.bodyGroup.rotation.x = 0.22;
        this.bodyGroup.position.y = -0.06;
        const tl = this.bonesByName.get('thigh_l');
        const tr = this.bonesByName.get('thigh_r');
        const cl = this.bonesByName.get('calf_l');
        const cr = this.bonesByName.get('calf_r');
        if (tl) tl.rotateX(0.38);
        if (tr) tr.rotateX(0.38);
        if (cl) cl.rotateX(-0.48);
        if (cr) cr.rotateX(-0.48);
      }
    } else if (this.sipTimer > 0) {
      this.sipTimer = Math.max(0, this.sipTimer - dt);
      const ua = this.bonesByName.get('upperarm_r');
      const la = this.bonesByName.get('lowerarm_r');
      if (ua) ua.rotateX(0.65);
      if (la) la.rotateX(0.85);
      if (this.sipTimer === 0) {
        this.clearGroup(this.drinkContainer);
      }
    } else if (this.activePose === 'wave') {
      const ua = this.bonesByName.get('upperarm_r');
      const la = this.bonesByName.get('lowerarm_r');
      if (ua) ua.rotateZ(-1.35);
      if (la) la.rotateZ(-0.55 + Math.sin(this.animTime * 8) * 0.28);
    } else if (this.activePose === 'ski-ready') {
      this.bodyGroup.rotation.x = 0.16;
    }
  }
}
