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
// REALISTIC RIGGED MAKEHUMAN (CC0-1.0) CHARACTER ENGINE FOR JHAS
// Preserves base_body_anim.glb's native 53-bone skeleton & inverseBindMatrices
// untouched so all 12 baked skeletal animations, 92 morph targets, real eyes,
// eyelashes, brows, rigged 3D clothes/hair, and bone-locked ski gear align
// cleanly with zero joint distortion.
// ============================================================================

const MODEL_BASE = './models/';

// Warm luminous caramel complexion matching Jhas's photos under ACESFilmic lighting
const JHAS_SKIN_HEX = '#c0825b';
const JHAS_IRIS_HEX = '#3a1e10';
const JHAS_BROW_HEX = '#1c120d';
const JHAS_LASH_HEX = '#120a07';

// Sculpted MakeHuman morph targets tuned to match Jhas's photos!
const JHAS_MORPHS: Record<string, number> = {
  gender_female: 1.0,
  proportions_ideal: 0.52,
  weight_min: 0.22,
  muscle_max: 0.2,
  height_tall: 0.1,
  breast_firm_max: 0.35,
  // Facial features inspired by Jhas's photos
  face_cheekbones_incr: 0.58,
  face_lips_incr: 0.65,
  face_mouth_width_incr: 0.28,
  face_eye_size_incr: 0.3,
  face_eye_tilt_incr: 0.2,
  face_jaw_width_decr: 0.28,
  face_chin_decr: 0.14,
  face_nose_width_incr: 0.15,
  face_nose_length_decr: 0.1,
};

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
    const normBottom = 1 - (y - minY) / span; // 0 = top of crown, 1 = lowest hair tips
    const mixAmt = isOmbre && normBottom > 0.54 ? Math.pow((normBottom - 0.54) / 0.46, 1.35) : 0;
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
  mat.roughness = 0.48;
  mat.metalness = 0.08;
  mat.needsUpdate = true;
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
    this.plumbobGroup.position.set(0, 1.84, 0);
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
            // NEVER cache failed loads so future swaps can cleanly retry!
            this.glbCache.delete(file);
            reject(err);
          }
        });
      });
    const promise = loadAttempt(1);
    this.glbCache.set(file, promise);
    return promise;
  }

  private async loadBaseCharacter(): Promise<void> {
    try {
      const gltf = await this.loadGlbCached('base_body_anim.glb');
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

          if (sm.name === 'Body') {
            this.bodyMesh = sm;
            if (sm.geometry.index) {
              this.fullBodyIndexArray = sm.geometry.index.array.slice() as Uint16Array | Uint32Array;
            }
          }
          if (sm.morphTargetDictionary && sm.morphTargetInfluences) {
            this.faceMorphMeshes.push(sm);
          }

          // Tint realistic skin, irises, eyebrows, eyelashes to match Jhas's photos!
          const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
          mats.forEach((m) => {
            if (m.name === 'Skin') {
              applyTintMaterial(m, JHAS_SKIN_HEX, { roughness: 0.5, metalness: 0.02 });
            } else if (m.name === 'Iris') {
              applyTintMaterial(m, JHAS_IRIS_HEX, { roughness: 0.14, metalness: 0.05 });
            } else if (m.name === 'Eyebrow') {
              applyTintMaterial(m, JHAS_BROW_HEX, { roughness: 0.72 });
            } else if (m.name === 'Eyelash') {
              applyTintMaterial(m, JHAS_LASH_HEX, { roughness: 0.65 });
            } else if (m.name === 'Cornea') {
              const std = m as THREE.MeshStandardMaterial;
              std.roughness = 0.03;
              std.metalness = 0.08;
              std.transparent = true;
              std.opacity = 0.08;
            }
          });
        }
      });

      // Apply Jhas's sculpted female & facial morph targets across Body, Eyes, Brows, Lashes, Teeth
      for (const sm of this.faceMorphMeshes) {
        this.applyMorphTargets(sm);
      }

      // Mount upright bone-locked anchors directly at native bone origins (morphed anatomy aligns cleanly!)
      scene.updateMatrixWorld(true);
      this.mountUprightAnchor('head', this.headAnchor);
      this.mountUprightAnchor('neck_01', this.neckAnchor);
      this.mountUprightAnchor('spine_03', this.chestAnchor);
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

      // Warm-preload core boutique garments in background so swapping outfits is instant!
      void Promise.allSettled([
        this.loadGlbCached('clothing_jacket.glb'),
        this.loadGlbCached('clothing_trenchcoat.glb'),
        this.loadGlbCached('clothing_tshirt.glb'),
        this.loadGlbCached('clothing_boots.glb'),
        this.loadGlbCached('hair_braid01.glb'),
      ]);
    } catch (err) {
      console.error('Failed to load realistic Jhas 3D model:', err);
    }
  }

  private applyMorphTargets(mesh: THREE.SkinnedMesh): void {
    const dict = mesh.morphTargetDictionary;
    const infl = mesh.morphTargetInfluences;
    if (!dict || !infl) return;
    // CRITICAL: base_body_anim.glb ships with all 92 morph weights pre-set to 1.0!
    // Zeroing first ensures only Jhas's sculpted morphs apply across Body, Eyes, Brows, Lashes & Gear.
    infl.fill(0);
    for (const [name, weight] of Object.entries(JHAS_MORPHS)) {
      const idx = dict[name];
      if (idx !== undefined) {
        infl[idx] = weight;
      }
    }
    const corrPairs: [string, string, string][] = [
      ['corr_gender_female__weight_min', 'gender_female', 'weight_min'],
      ['corr_gender_female__muscle_max', 'gender_female', 'muscle_max'],
      ['corr_weight_min__muscle_max', 'weight_min', 'muscle_max'],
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
      // Convert desired upright world offset into bone local space!
      anchor.position.copy(worldOffset).applyQuaternion(invQuat);
    }
    bone.add(anchor);
  }

  private buildGoldHoops(): void {
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#ecc660',
      roughness: 0.16,
      metalness: 0.94,
    });
    const hoopGeo = new THREE.TorusGeometry(0.01, 0.0021, 8, 18);
    for (const side of [-1, 1]) {
      const hoop = new THREE.Mesh(hoopGeo, goldMat);
      hoop.position.set(side * 0.076, 0.01, -0.008);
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
    this.drinkContainer.position.set(0, -0.05, 0.05);
    this.sipTimer = 2.6;
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) g.remove(g.children[0]);
  }

  /**
   * Hides only the lower-torso/legs/feet triangles that sit completely inside jeans/shoes/coats,
   * while keeping 100% of her head, face, FULL neck, collarbone, and wrists/hands intact!
   */
  private updateVisibleBodySkin(opts: { shortSleeve: boolean }): void {
    if (!this.bodyMesh || !this.fullBodyIndexArray) return;
    const pos = this.bodyMesh.geometry.attributes.position;
    const src = this.fullBodyIndexArray;
    const kept: number[] = [];

    // Rest-pose coordinates: neck base is ~1.28, collarbones ~1.24, wrists |x| ~0.40, elbows |x| ~0.27
    const armCutoffX = opts.shortSleeve ? 0.21 : 0.39;
    const neckCutoffY = 1.24;

    for (let i = 0; i < src.length; i += 3) {
      const a = src[i];
      const b = src[i + 1];
      const c = src[i + 2];

      const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const cx = Math.abs((pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3);

      const isHeadNeckUpperChest = cy >= neckCutoffY && cx < 0.22;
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
        mat.polygonOffsetFactor = -1.5;
        mat.polygonOffsetUnits = -1.5;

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

  private async rebuildVisuals(): Promise<void> {
    if (!this.armatureGroup || !this.sharedSkeleton) return;
    const gen = ++this.loadGeneration;

    this.earringsContainer.visible = this.appearance.goldHoops;

    const skiJacket = findJacket(this.gear.jacketId);
    const skiPants = findPants(this.gear.pantsId);
    const skiBoots = findBoots(this.gear.bootsId);
    const gloves = findGloves(this.gear.glovesId);
    const helmet = findHelmet(this.gear.helmetId);

    // ALWAYS update synchronous headwear, goggles, gloves, accessories, and skis IMMEDIATELY!
    this.buildGlovesOverlay(gloves);
    this.buildHeadwearAndAccessories();
    this.buildSkisAndPoles();

    const casualTop = CASUAL_TOPS.find((t) => t.id === this.appearance.casualTop) ?? CASUAL_TOPS[0];
    const casualBottom =
      CASUAL_BOTTOMS.find((b) => b.id === this.appearance.casualBottom) ?? CASUAL_BOTTOMS[0];
    const casualShoe =
      CASUAL_SHOES.find((s) => s.id === this.appearance.casualShoe) ?? CASUAL_SHOES[0];
    const hairColor = HAIR_COLORS.find((c) => c.id === this.appearance.hairColor) ?? HAIR_COLORS[0];

    // Map hairstyles to real high-poly CC0 MakeHuman hair GLBs (long flowing hair as signature look!)
    const hairFileMap: Record<AppearanceConfig['hairStyle'], string> = {
      'box-braids': 'hair_long01.glb', // Long lush dark flowing locks + warm honey-ombre tips!
      'sleek-bun': 'hair_ponytail01.glb', // Sleek pulled-back look
      'sleek-straight': 'hair_long01.glb', // Sleek straight dark espresso
      'high-braid-bun': 'hair_braid01.glb', // Sculpted alpine braided style
      'soft-waves': 'hair_bob01.glb', // Voluminous soft waves
    };
    const hairFile = hairFileMap[this.appearance.hairStyle] ?? 'hair_long01.glb';

    interface GarmentSpec {
      file: string;
      color: string;
      roughness: number;
      metalness: number;
      extraOffset?: number;
    }

    const garmentSpecs: GarmentSpec[] = [];

    // 1. Bottoms (Jeans / Flared Trousers / Real-Brand Ski Pants)
    garmentSpecs.push({
      file: 'clothing_jeans.glb',
      color: skiPants ? skiPants.primaryColor : casualBottom.color,
      roughness: skiPants ? 0.44 : 0.86,
      metalness: skiPants ? 0.08 : 0.01,
    });

    // 2. Footwear (Sneakers / Caramel Boots / Real-Brand Alpine Ski Boots)
    const useBoots = Boolean(skiBoots) || casualShoe.id === 'shearling-boots';
    garmentSpecs.push({
      file: useBoots ? 'clothing_boots.glb' : 'clothing_shoes.glb',
      color: skiBoots ? skiBoots.primaryColor : casualShoe.primary,
      roughness: skiBoots ? 0.26 : 0.62,
      metalness: skiBoots ? 0.18 : 0.04,
      extraOffset: -2.2,
    });

    // 3. Tops & Real-Brand Ski Jackets
    let shortSleeve = false;

    if (skiJacket) {
      const isGlossy = skiJacket.finish === 'glossy';
      const isHoodedSport = skiJacket.id === 'bogner-janka' || skiJacket.id === 'spyder-schatzi';
      garmentSpecs.push({
        file: 'clothing_tshirt.glb',
        color: skiJacket.secondaryColor,
        roughness: 0.65,
        metalness: 0.04,
      });
      garmentSpecs.push({
        file: isHoodedSport ? 'clothing_hoodie.glb' : 'clothing_jacket.glb',
        color: skiJacket.primaryColor,
        roughness: isGlossy ? 0.22 : 0.52,
        metalness: isGlossy ? 0.16 : 0.06,
        extraOffset: -3.2,
      });
    } else if (casualTop.id === 'sky-cable-knit') {
      garmentSpecs.push({
        file: 'clothing_hoodie.glb',
        color: casualTop.primary,
        roughness: 0.86,
        metalness: 0.02,
      });
    } else if (casualTop.id === 'vienna-shearling') {
      garmentSpecs.push({
        file: 'clothing_tshirt.glb',
        color: casualTop.secondary,
        roughness: 0.72,
        metalness: 0.02,
      });
      garmentSpecs.push({
        file: 'clothing_trenchcoat.glb',
        color: casualTop.primary,
        roughness: 0.88,
        metalness: 0.02,
        extraOffset: -3.2,
      });
    } else if (casualTop.id === 'espresso-scoop') {
      shortSleeve = true;
      garmentSpecs.push({
        file: 'clothing_tshirt.glb',
        color: casualTop.primary,
        roughness: 0.7,
        metalness: 0.03,
      });
    } else if (casualTop.id === 'city-puffer') {
      garmentSpecs.push({
        file: 'clothing_tshirt.glb',
        color: '#2c3038',
        roughness: 0.75,
        metalness: 0.02,
      });
      garmentSpecs.push({
        file: 'clothing_trenchcoat.glb',
        color: casualTop.primary,
        roughness: 0.42,
        metalness: 0.08,
        extraOffset: -3.2,
      });
    } else {
      garmentSpecs.push({
        file: 'clothing_shirt.glb',
        color: casualTop.primary,
        roughness: 0.8,
        metalness: 0.02,
      });
    }

    // Load hair & clothing resiliently using allSettled so one missing file NEVER blocks others!
    const [hairRes, ...clothResults] = await Promise.allSettled([
      this.loadGlbCached(hairFile),
      ...garmentSpecs.map((spec) => this.loadGlbCached(spec.file)),
    ]);

    if (gen !== this.loadGeneration || !this.armatureGroup) return;

    // Swap Hair if loaded cleanly
    if (hairRes.status === 'fulfilled') {
      for (const m of this.activeHairMeshes) this.armatureGroup.remove(m);
      this.activeHairMeshes = [];
      const isOmbre = this.appearance.hairColor === 'honey-ombre';
      this.activeHairMeshes = this.bindAssetToSkeleton(hairRes.value, (mesh) => {
        applyHairOmbreGradient(mesh, hairColor.baseHex, hairColor.tipHex, isOmbre);
        if (helmet) {
          // Smoothly tuck upper crown volume under the ski helmet while keeping lower locks flowing!
          const pos = mesh.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y > 1.54) {
              const x = pos.getX(i);
              const z = pos.getZ(i);
              const t = Math.min(1, (y - 1.54) / 0.14);
              pos.setXYZ(i, x * (1 - 0.18 * t), 1.54 + (y - 1.54) * 0.65, z * (1 - 0.16 * t));
            }
          }
          pos.needsUpdate = true;
        }
      });
    }

    // Swap Clothing only if all required garments loaded (or initial load) so a transient failure never strips an active top!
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
        const meshes = this.bindAssetToSkeleton(gltf, (_mesh, mat) => {
          applyTintMaterial(mat, spec.color, {
            roughness: spec.roughness,
            metalness: spec.metalness,
          });
          if (spec.extraOffset) {
            mat.polygonOffsetFactor = spec.extraOffset;
            mat.polygonOffsetUnits = spec.extraOffset;
          }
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
          roughness: 0.52,
          metalness: 0.08,
        });
        const cuffMat = new THREE.MeshStandardMaterial({
          color: gloves.secondaryColor,
          roughness: 0.35,
          metalness: 0.4,
        });
        const g = new THREE.Group();
        g.name = 'ski_glove_overlay';
        const mitten = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.075, 6, 10), gloveMat);
        mitten.scale.set(0.88, 1, 1.15);
        mitten.position.set(side * 0.028, -0.062, 0.048);
        mitten.rotation.x = 0.52;
        mitten.rotation.z = side * 0.32;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.045, 10), cuffMat);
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

    // Inside headAnchor (native head bone origin):
    // Measured morphed anatomy: eyes=(0, +0.043, +0.074), nose tip=(0, +0.009, +0.113),
    // skull crown=+0.150, hair crown=+0.159, ears=(±0.084, +0.035, -0.012).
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

      // Sleek alpine visor brim sitting cleanly above eyebrows
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.106, 0.116, 0.014, 22, 1, true, -Math.PI * 0.27, Math.PI * 0.54),
        shellMat
      );
      brim.scale.set(0.95, 1, 1.12);
      brim.position.set(0, 0.032, 0.01);
      hGroup.add(brim);

      // Center racing/brand crest stripe
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.116, 0.0055, 8, 24, Math.PI * 0.85),
        accentMat
      );
      stripe.scale.set(1.1, 1.04, 1);
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = 0.22;
      hGroup.add(stripe);

      // Plush ear pads aligned directly over her ears (y≈+0.035)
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
        // Centered directly over her eyes (y=+0.043) hugging nose bridge cleanly
        goggleRig.position.set(0, 0.043, -0.008);
      } else {
        // Rested cleanly on the helmet brow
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
      glassesGroup.position.set(0, 0.043, 0.096);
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

    // 4. Cozy Knit Scarf
    if (!skiJacket && (acc === 'knit-scarf' || casualTop.id === 'city-puffer')) {
      const scarfHex = casualTop.id === 'city-puffer' ? '#8d939e' : '#f2e8da';
      const scarfMat = new THREE.MeshStandardMaterial({ color: scarfHex, roughness: 0.92 });
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.025, 10, 22), scarfMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, -0.012, 0.012);
      this.neckAccContainer.add(wrap);
    }

    // 5. Dainty Gold Pendant Necklace
    if (!skiJacket && casualTop.id === 'espresso-scoop') {
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#ebc760',
        metalness: 0.92,
        roughness: 0.16,
      });
      const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 8), goldMat);
      pendant.position.set(0, 0.235, 0.105);
      this.chestAccContainer.add(pendant);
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

    if (this.blinkPhase > 0) {
      this.blinkPhase += dt * 11;
      const w = this.blinkPhase < Math.PI ? Math.sin(this.blinkPhase) : 0;
      if (this.blinkPhase >= Math.PI) this.blinkPhase = 0;
      for (const sm of this.faceMorphMeshes) {
        const d = sm.morphTargetDictionary;
        const infl = sm.morphTargetInfluences;
        if (!d || !infl) continue;
        if (d.blink_left !== undefined) infl[d.blink_left] = w;
        if (d.blink_right !== undefined) infl[d.blink_right] = w;
      }
    } else if (this.animTime >= this.nextBlinkAt) {
      this.blinkPhase = 0.01;
      this.nextBlinkAt = this.animTime + 2.6 + Math.random() * 2.8;
    }

    const glance = Math.sin(this.animTime * 0.75) * 0.2;
    for (const sm of this.faceMorphMeshes) {
      const d = sm.morphTargetDictionary;
      const infl = sm.morphTargetInfluences;
      if (!d || !infl) continue;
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
      this.plumbobGroup.position.y = 1.84 + Math.sin(this.animTime * 2.8) * 0.036;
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

    // Play native 53-bone motion-captured AnimationClip!
    const speed = state.speed ?? 0;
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
