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

const SKIN_HEX = '#925c3e';
const SKIN_SHADE_HEX = '#7b492f';

function createFaceTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base warm caramel skin tone matching Jhas's photos
  ctx.fillStyle = SKIN_HEX;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle facial warmth & cheekbone highlight gradient
  const warmGlow = ctx.createRadialGradient(256, 252, 18, 256, 260, 128);
  warmGlow.addColorStop(0, 'rgba(196, 134, 96, 0.42)');
  warmGlow.addColorStop(0.65, 'rgba(150, 94, 62, 0.12)');
  warmGlow.addColorStop(1, 'rgba(110, 62, 38, 0.0)');
  ctx.fillStyle = warmGlow;
  ctx.fillRect(100, 130, 312, 260);

  // Soft warm rosy cheek blush
  const drawBlush = (cx: number, cy: number) => {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 24);
    g.addColorStop(0, 'rgba(196, 92, 86, 0.36)');
    g.addColorStop(1, 'rgba(196, 92, 86, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlush(212, 276);
  drawBlush(300, 276);

  // Expressive naturally arched dark eyebrows
  ctx.strokeStyle = '#1b120e';
  ctx.lineWidth = 4.8;
  ctx.lineCap = 'round';
  // Left brow (viewer's left)
  ctx.beginPath();
  ctx.moveTo(206, 218);
  ctx.quadraticCurveTo(226, 207, 245, 215);
  ctx.stroke();
  // Right brow (viewer's right)
  ctx.beginPath();
  ctx.moveTo(267, 215);
  ctx.quadraticCurveTo(286, 207, 306, 218);
  ctx.stroke();

  // Warm expressive almond dark espresso eyes with bright catchlights
  const drawEye = (cx: number, cy: number, flip: number) => {
    // Soft lid crease
    ctx.strokeStyle = 'rgba(72, 38, 22, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy - 5, 16, 11, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Sclera (warm soft white, fuller height so eyes look bright & joyful on 3D sphere!)
    ctx.fillStyle = '#fcf9f5';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 14.5, 10.8, flip * 0.05, 0, Math.PI * 2);
    ctx.fill();

    // Rich dark espresso iris
    ctx.fillStyle = '#24130b';
    ctx.beginPath();
    ctx.arc(cx, cy, 8.8, 0, Math.PI * 2);
    ctx.fill();

    // Deep pupil
    ctx.fillStyle = '#0c0705';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Sparkling double catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2.9, cy - 2.8, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 3.2, cy + 2.2, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line with subtle chic wing
    ctx.strokeStyle = '#120b08';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy + 1);
    ctx.quadraticCurveTo(cx, cy - 13.5, cx + 15.5, cy);
    ctx.stroke();
  };
  drawEye(226, 242, -1);
  drawEye(286, 242, 1);

  // Subtle nose bridge highlight & soft underside shadow
  ctx.fillStyle = 'rgba(218, 160, 122, 0.25)';
  ctx.beginPath();
  ctx.ellipse(256, 260, 4, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(92, 50, 30, 0.22)';
  ctx.beginPath();
  ctx.ellipse(256, 275, 8.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Radiant bright smile (signature look across all Jhas's photos!)
  ctx.fillStyle = '#84383d';
  ctx.beginPath();
  ctx.moveTo(228, 293);
  ctx.quadraticCurveTo(256, 285, 284, 293);
  ctx.quadraticCurveTo(256, 326, 228, 293);
  ctx.fill();

  // Bright warm white smile teeth
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(234, 296);
  ctx.quadraticCurveTo(256, 294, 278, 296);
  ctx.quadraticCurveTo(256, 313, 234, 296);
  ctx.fill();

  // Upper lip warm berry-rose
  ctx.fillStyle = '#924045';
  ctx.beginPath();
  ctx.moveTo(227, 294);
  ctx.quadraticCurveTo(244, 285, 256, 290);
  ctx.quadraticCurveTo(268, 285, 285, 294);
  ctx.quadraticCurveTo(256, 298, 227, 294);
  ctx.fill();

  // Lower lip glossy highlight
  ctx.fillStyle = '#a84f54';
  ctx.beginPath();
  ctx.moveTo(233, 305);
  ctx.quadraticCurveTo(256, 324, 279, 305);
  ctx.quadraticCurveTo(256, 313, 233, 305);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 228, 218, 0.42)';
  ctx.beginPath();
  ctx.ellipse(256, 313, 11, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Smile dimples
  ctx.strokeStyle = 'rgba(100, 54, 34, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(231, 294, 4, Math.PI * 0.7, Math.PI * 1.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(281, 294, 4, -Math.PI * 0.3, Math.PI * 0.3);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createJacketTexture(item: CatalogItemBase): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = item.primaryColor;
  ctx.fillRect(0, 0, 256, 256);

  if (item.pattern === 'colorblock') {
    ctx.fillStyle = item.secondaryColor;
    ctx.fillRect(0, 0, 256, 92);
    ctx.fillStyle = item.accentColor;
    ctx.fillRect(0, 88, 256, 18);
  } else if (item.pattern === 'stripe') {
    ctx.fillStyle = item.secondaryColor;
    ctx.fillRect(0, 175, 256, 81);
    ctx.fillStyle = item.accentColor;
    ctx.fillRect(0, 114, 256, 12);
    ctx.fillRect(0, 132, 256, 5);
  } else if (item.pattern === 'chevron') {
    ctx.fillStyle = item.secondaryColor;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(128, 80);
    ctx.lineTo(256, 0);
    ctx.lineTo(256, 48);
    ctx.lineTo(128, 128);
    ctx.lineTo(0, 48);
    ctx.closePath();
    ctx.fill();
  } else if (item.pattern === 'floral') {
    ctx.fillStyle = item.secondaryColor;
    for (let i = 0; i < 24; i++) {
      const x = (i * 53) % 256;
      const y = (i * 71) % 256;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = item.accentColor;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = item.secondaryColor;
    }
  }

  // Quilted baffle stitch lines for quilted/glossy jackets
  if (item.finish === 'quilted' || item.finish === 'glossy') {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.lineWidth = 2.5;
    for (let y = 32; y < 256; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  }

  // Subtle metallic front zip line centered at u=0.5 (or u=0.25 depending on cylinder seam)
  // On CylinderGeometry, seam is at +Z or -Z; we place front zip at x=128 and rotate torso cylinder
  ctx.fillStyle = item.accentColor;
  ctx.fillRect(125, 0, 6, 256);

  // Subtle chest brand badge rectangle on left chest
  ctx.fillStyle = item.accentColor;
  ctx.fillRect(148, 64, 24, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCableKnitTexture(primary: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 256, 256);

  // Vertical cable-knit braids
  for (let col = 16; col < 256; col += 32) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    for (let y = 0; y < 256; y += 22) {
      ctx.beginPath();
      ctx.moveTo(col - 5, y);
      ctx.quadraticCurveTo(col + 7, y + 11, col - 5, y + 22);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20, 40, 75, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(col + 12, 0);
    ctx.lineTo(col + 12, 256);
    ctx.stroke();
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

  // Diagonal racing stripes / alpine graphics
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

  // Brand wordmark vertically along the ski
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
  private readonly hipsGroup: THREE.Group;
  private readonly torsoGroup: THREE.Group;
  private readonly headGroup: THREE.Group;
  private readonly leftArmPivot: THREE.Group;
  private readonly rightArmPivot: THREE.Group;
  private readonly leftLegPivot: THREE.Group;
  private readonly rightLegPivot: THREE.Group;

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
  private readonly faceTex: THREE.CanvasTexture;

  private appearance: AppearanceConfig;
  private gear: SkiGearSelection;
  private gogglesDown = false;
  private skisAttached = false;
  private showPlumbob = true;
  private activePose: PoseId = 'idle';
  private twirlTimer = 0;
  private sipTimer = 0;
  private animTime = 0;

  constructor(initialAppearance: AppearanceConfig, initialGear: SkiGearSelection) {
    this.appearance = { ...initialAppearance };
    this.gear = { ...initialGear };

    this.root = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.root.add(this.bodyGroup);

    this.hipsGroup = new THREE.Group();
    this.hipsGroup.position.set(0, 0.86, 0);
    this.bodyGroup.add(this.hipsGroup);

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 0.08, 0);
    this.hipsGroup.add(this.torsoGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.52, 0);
    this.torsoGroup.add(this.headGroup);

    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(0.21, 0.39, 0);
    this.torsoGroup.add(this.leftArmPivot);

    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(-0.21, 0.39, 0);
    this.torsoGroup.add(this.rightArmPivot);

    this.leftLegPivot = new THREE.Group();
    this.leftLegPivot.position.set(0.095, -0.02, 0);
    this.hipsGroup.add(this.leftLegPivot);

    this.rightLegPivot = new THREE.Group();
    this.rightLegPivot.position.set(-0.095, -0.02, 0);
    this.hipsGroup.add(this.rightLegPivot);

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
      roughness: 0.56,
      metalness: 0.04,
    });
    this.faceTex = createFaceTexture();

    // Build static sculpted head base + ears + gold hoops
    this.buildHeadBase();

    // Build iconic Sims Plumbob above head
    this.plumbobGroup = new THREE.Group();
    this.plumbobGroup.position.set(0, 2.06, 0);
    this.plumbobMaterial = new THREE.MeshStandardMaterial({
      color: '#34e865',
      emissive: '#1bbf4b',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.92,
    });
    const plumbobGeo = new THREE.OctahedronGeometry(0.11, 0);
    plumbobGeo.scale(0.76, 1.38, 0.76);
    this.plumbobMesh = new THREE.Mesh(plumbobGeo, this.plumbobMaterial);
    this.plumbobGroup.add(this.plumbobMesh);

    // Subtle crisp wireframe facet edge on the Plumbob
    const edgeGeo = new THREE.EdgesGeometry(plumbobGeo);
    const edgeMat = new THREE.LineBasicMaterial({ color: '#caffd8', transparent: true, opacity: 0.7 });
    this.plumbobMesh.add(new THREE.LineSegments(edgeGeo, edgeMat));
    this.root.add(this.plumbobGroup);

    this.rebuildAll();
  }

  private buildHeadBase(): void {
    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.066, 0.11, 16), this.skinMat);
    neck.position.set(0, -0.02, 0);
    neck.castShadow = true;
    this.headGroup.add(neck);

    // Sculpted oval head with painted face facing +Z (u=0.5 rotated -PI/2)
    const headGeo = new THREE.SphereGeometry(0.162, 28, 24);
    headGeo.scale(0.94, 1.07, 0.96);
    const faceMat = new THREE.MeshStandardMaterial({
      map: this.faceTex,
      roughness: 0.52,
      metalness: 0.03,
    });
    const headMesh = new THREE.Mesh(headGeo, faceMat);
    headMesh.position.set(0, 0.145, 0);
    headMesh.rotation.y = -Math.PI / 2;
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);

    // Delicate 3D sculpted nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), this.skinMat);
    nose.scale.set(0.82, 0.78, 1.15);
    nose.position.set(0, 0.132, 0.153);
    this.headGroup.add(nose);

    // Ears
    const earGeo = new THREE.SphereGeometry(0.027, 10, 10);
    earGeo.scale(0.48, 1.05, 0.78);
    const leftEar = new THREE.Mesh(earGeo, this.skinMat);
    leftEar.position.set(0.146, 0.138, -0.005);
    const rightEar = new THREE.Mesh(earGeo, this.skinMat);
    rightEar.position.set(-0.146, 0.138, -0.005);
    this.headGroup.add(leftEar, rightEar);

    // Gold hoop earrings (her signature touch!)
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e6be58',
      roughness: 0.2,
      metalness: 0.9,
    });
    const hoopGeo = new THREE.TorusGeometry(0.018, 0.004, 8, 16);
    const leftHoop = new THREE.Mesh(hoopGeo, goldMat);
    leftHoop.position.set(0.152, 0.106, 0.004);
    leftHoop.rotation.y = Math.PI / 2;
    const rightHoop = new THREE.Mesh(hoopGeo, goldMat);
    rightHoop.position.set(-0.152, 0.106, 0.004);
    rightHoop.rotation.y = Math.PI / 2;
    this.earringsContainer.add(leftHoop, rightHoop);
  }

  private clearGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0];
      g.remove(child);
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
      // Spritz wine glass!
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.08, 8), cupMat);
      stem.position.y = -0.04;
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), cupMat);
      bowl.scale.set(1, 1.2, 1);
      bowl.position.y = 0.03;
      const spritz = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), liqMat);
      spritz.position.y = 0.025;
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.003, 0.11, 6),
        new THREE.MeshStandardMaterial({ color: '#1b1d22' })
      );
      straw.position.set(0.014, 0.055, 0);
      straw.rotation.z = -0.22;
      this.drinkContainer.add(stem, bowl, spritz, straw);
    } else {
      // Cozy Alpine Mug
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.085, 12), cupMat);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.012, 12), liqMat);
      liquid.position.y = 0.038;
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
    // Keep headGroup and arm pivots intact; clear only visual children of torso & arms
    const keep = new Set<THREE.Object3D>([this.headGroup, this.leftArmPivot, this.rightArmPivot]);
    for (let i = this.torsoGroup.children.length - 1; i >= 0; i--) {
      if (!keep.has(this.torsoGroup.children[i])) {
        this.torsoGroup.remove(this.torsoGroup.children[i]);
      }
    }
    this.clearGroup(this.leftArmPivot);
    this.clearGroup(this.rightArmPivot);

    const skiJacket = findJacket(this.gear.jacketId);
    const gloves = findGloves(this.gear.glovesId);
    const casualTop = CASUAL_TOPS.find((t) => t.id === this.appearance.casualTop) ?? CASUAL_TOPS[0];

    let sleeveColor = casualTop.primary;
    let sleeveRoughness = 0.72;
    let sleeveMetalness = 0.05;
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
      const jacketMat = new THREE.MeshStandardMaterial({
        map: jacketTex,
        roughness: isGlossy ? 0.24 : 0.62,
        metalness: isGlossy ? 0.16 : 0.06,
      });
      sleeveColor =
        skiJacket.pattern === 'colorblock' ? skiJacket.secondaryColor : skiJacket.primaryColor;
      sleeveRoughness = isGlossy ? 0.26 : 0.64;
      sleeveMetalness = isGlossy ? 0.14 : 0.06;

      // Tailored insulated ski jacket torso (slightly fuller sculpted puffer shape)
      const torsoGeo = new THREE.CylinderGeometry(0.148, 0.165, 0.42, 20);
      torsoGeo.scale(1.12, 1, 0.8);
      const torsoMesh = new THREE.Mesh(torsoGeo, jacketMat);
      torsoMesh.position.set(0, 0.24, 0);
      torsoMesh.rotation.y = Math.PI; // puts u=0.5 zip on +Z
      torsoMesh.castShadow = true;
      this.torsoGroup.add(torsoMesh);

      // Smooth rounded jacket shoulder yoke
      const shoulderYoke = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        new THREE.MeshStandardMaterial({
          color: skiJacket.pattern === 'colorblock' ? skiJacket.secondaryColor : skiJacket.primaryColor,
          roughness: sleeveRoughness,
          metalness: sleeveMetalness,
        })
      );
      shoulderYoke.scale.set(1.26, 0.48, 0.82);
      shoulderYoke.position.set(0, 0.43, 0);
      this.torsoGroup.add(shoulderYoke);

      // Stand-up alpine collar
      const collarMat = new THREE.MeshStandardMaterial({
        color: skiJacket.secondaryColor,
        roughness: 0.5,
      });
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.108, 0.095, 16), collarMat);
      collar.position.set(0, 0.47, 0);
      this.torsoGroup.add(collar);

      // Sleek metallic waist belt / snow-skirt hem trim
      const accentMat = new THREE.MeshStandardMaterial({
        color: skiJacket.accentColor,
        roughness: 0.3,
        metalness: 0.55,
      });
      const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.175, 0.045, 18), accentMat);
      hem.scale.set(1.13, 1, 0.82);
      hem.position.set(0, 0.03, 0);
      this.torsoGroup.add(hem);

      // Back hood folded neatly behind collar
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), collarMat);
      hood.scale.set(1.08, 0.62, 0.82);
      hood.position.set(0, 0.43, -0.1);
      this.torsoGroup.add(hood);
    } else {
      // Casual outfit styling from Jhas's photos!
      if (casualTop.id === 'sky-cable-knit') {
        const knitTex = createCableKnitTexture(casualTop.primary, casualTop.accent);
        const knitMat = new THREE.MeshStandardMaterial({ map: knitTex, roughness: 0.88 });
        const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.142, 0.36, 20), knitMat);
        torsoMesh.scale.set(1.14, 1, 0.78);
        torsoMesh.position.set(0, 0.27, 0);
        torsoMesh.castShadow = true;
        this.torsoGroup.add(torsoMesh);

        // Soft rounded sweater shoulders
        const knitShoulder = new THREE.Mesh(
          new THREE.SphereGeometry(0.148, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
          new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.88 })
        );
        knitShoulder.scale.set(1.24, 0.46, 0.78);
        knitShoulder.position.set(0, 0.435, 0);
        this.torsoGroup.add(knitShoulder);

        // Cream tee layering peeking cleanly below the cropped cable-knit sweater (zero z-fighting!)
        const creamMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.82 });
        const hemTee = new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.148, 0.075, 18), creamMat);
        hemTee.scale.set(1.13, 1, 0.78);
        hemTee.position.set(0, 0.055, 0);
        this.torsoGroup.add(hemTee);
        const neckTrim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 18), creamMat);
        neckTrim.rotation.x = Math.PI / 2;
        neckTrim.position.set(0, 0.465, 0);
        this.torsoGroup.add(neckTrim);
      } else if (casualTop.id === 'vienna-shearling') {
        // Burgundy cardigan front + cream shearling coat sides & big plush lapels (Photo 2!)
        const wineMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.75 });
        const coatMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.92 });
        const blackMat = new THREE.MeshStandardMaterial({ color: casualTop.accent, roughness: 0.7 });

        const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.136, 0.42, 18), wineMat);
        inner.scale.set(1.06, 1, 0.74);
        inner.position.set(0, 0.23, 0.012);
        this.torsoGroup.add(inner);

        // Gold buttons down burgundy knit
        const btnMat = new THREE.MeshStandardMaterial({ color: '#e6c260', metalness: 0.85, roughness: 0.2 });
        for (let i = 0; i < 3; i++) {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), btnMat);
          btn.position.set(0, 0.35 - i * 0.078, 0.114);
          this.torsoGroup.add(btn);
        }

        // Open shearling coat shell wrapping back and sides cleanly leaving front burgundy visible!
        const coat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.156, 0.172, 0.48, 20, 1, false, Math.PI * 0.32, Math.PI * 1.36),
          coatMat
        );
        coat.scale.set(1.14, 1, 0.82);
        coat.position.set(0, 0.21, -0.008);
        coat.rotation.y = Math.PI;
        coat.castShadow = true;
        this.torsoGroup.add(coat);

        // Plush shearling lapels framing the burgundy cardigan
        const lapelGeo = new THREE.BoxGeometry(0.068, 0.19, 0.036);
        const lLapel = new THREE.Mesh(lapelGeo, coatMat);
        lLapel.position.set(0.098, 0.36, 0.095);
        lLapel.rotation.z = -0.2;
        const rLapel = new THREE.Mesh(lapelGeo, coatMat);
        rLapel.position.set(-0.098, 0.36, 0.095);
        rLapel.rotation.z = 0.2;
        this.torsoGroup.add(lLapel, rLapel);

        // Black turtleneck underlayer
        const turtle = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.08, 14), blackMat);
        turtle.position.set(0, 0.46, 0);
        this.torsoGroup.add(turtle);
        if (!gloves) {
          handMat = blackMat;
        }
      } else if (casualTop.id === 'espresso-scoop') {
        const topMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.72 });
        const torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.118, 0.41, 18), topMat);
        torsoMesh.scale.set(1.08, 1, 0.72);
        torsoMesh.position.set(0, 0.21, 0);
        torsoMesh.castShadow = true;
        this.torsoGroup.add(torsoMesh);

        // Scoop neckline skin patch + dainty gold pendant necklace (Photo 1!)
        const chestSkin = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), this.skinMat);
        chestSkin.scale.set(1.15, 0.85, 0.55);
        chestSkin.position.set(0, 0.39, 0.065);
        this.torsoGroup.add(chestSkin);

        const goldMat = new THREE.MeshStandardMaterial({ color: '#e6c15a', metalness: 0.9, roughness: 0.2 });
        const chain = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.003, 6, 20, Math.PI), goldMat);
        chain.rotation.x = Math.PI * 0.42;
        chain.rotation.z = Math.PI;
        chain.position.set(0, 0.415, 0.045);
        const pendant = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), goldMat);
        pendant.position.set(0, 0.36, 0.106);
        this.torsoGroup.add(chain, pendant);
        sleeveColor = SKIN_HEX; // Short sleeves showing caramel arms!
      } else if (casualTop.id === 'city-puffer') {
        // Black quilted city puffer coat + grey scarf (Photo 7!)
        const pufferMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.48 });
        for (let i = 0; i < 4; i++) {
          const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.154 + i * 0.006, 0.16 + i * 0.006, 0.115, 18), pufferMat);
          ring.scale.set(1.14, 1, 0.82);
          ring.position.set(0, 0.38 - i * 0.115, 0);
          ring.castShadow = true;
          this.torsoGroup.add(ring);
        }
        const scarfMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.9 });
        const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.042, 10, 20), scarfMat);
        scarf.rotation.x = Math.PI / 2;
        scarf.position.set(0, 0.445, 0.01);
        this.torsoGroup.add(scarf);
      } else {
        // Sage overshirt over black tank (Photo 3!)
        const sageMat = new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.82 });
        const blackMat = new THREE.MeshStandardMaterial({ color: casualTop.secondary, roughness: 0.72 });
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.124, 0.41, 16), blackMat);
        tank.scale.set(1.06, 1, 0.72);
        tank.position.set(0, 0.21, 0.006);
        this.torsoGroup.add(tank);

        const overshirt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.145, 0.155, 0.44, 18, 1, false, Math.PI * 0.2, Math.PI * 1.6),
          sageMat
        );
        overshirt.scale.set(1.12, 1, 0.78);
        overshirt.position.set(0, 0.21, 0);
        overshirt.rotation.y = Math.PI;
        overshirt.castShadow = true;
        this.torsoGroup.add(overshirt);
      }
    }

    // Build Left & Right Arms cleanly
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: sleeveColor,
      roughness: sleeveRoughness,
      metalness: sleeveMetalness,
    });
    const buildArm = (pivot: THREE.Group, isRight: boolean) => {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), sleeveMat);
      pivot.add(shoulder);

      if (!skiJacket && casualTop.id === 'espresso-scoop') {
        const capSleeve = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.048, 0.11, 12),
          new THREE.MeshStandardMaterial({ color: casualTop.primary, roughness: 0.72 })
        );
        capSleeve.position.set(0, -0.05, 0);
        pivot.add(capSleeve);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.42, 12), this.skinMat);
        arm.position.set(0, -0.26, 0);
        arm.castShadow = true;
        pivot.add(arm);
      } else {
        const armRadiusTop = skiJacket ? 0.058 : 0.048;
        const armRadiusBot = skiJacket ? 0.048 : 0.038;
        const arm = new THREE.Mesh(
          new THREE.CylinderGeometry(armRadiusTop, armRadiusBot, 0.44, 12),
          sleeveMat
        );
        arm.position.set(0, -0.22, 0);
        arm.castShadow = true;
        pivot.add(arm);
      }

      // Hand / Ski Glove
      const hand = new THREE.Mesh(new THREE.SphereGeometry(gloves ? 0.046 : 0.036, 10, 10), handMat);
      hand.scale.set(0.92, 1.15, 0.85);
      hand.position.set(0, -0.46, 0.01);
      pivot.add(hand);

      // Attach pole & drink anchor points to wrists
      if (!isRight) {
        this.polesLeftContainer.position.set(0, -0.46, 0.02);
        pivot.add(this.polesLeftContainer);
      } else {
        this.polesRightContainer.position.set(0, -0.46, 0.02);
        pivot.add(this.polesRightContainer);
        this.drinkContainer.position.set(0, -0.47, 0.05);
        pivot.add(this.drinkContainer);
      }
    };

    buildArm(this.leftArmPivot, false);
    buildArm(this.rightArmPivot, true);
  }

  private buildLegsAndFeet(): void {
    // Keep torso and leg pivots; rebuild pelvis & legs
    const keep = new Set<THREE.Object3D>([this.torsoGroup, this.leftLegPivot, this.rightLegPivot]);
    for (let i = this.hipsGroup.children.length - 1; i >= 0; i--) {
      if (!keep.has(this.hipsGroup.children[i])) {
        this.hipsGroup.remove(this.hipsGroup.children[i]);
      }
    }
    this.clearGroup(this.leftLegPivot);
    this.clearGroup(this.rightLegPivot);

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
      roughness: skiPants ? 0.52 : 0.78,
      metalness: skiPants ? 0.08 : 0.02,
    });

    // Pelvis / hips block
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.165, 0.15, 18), pantsMat);
    pelvis.scale.set(1.1, 1, 0.78);
    pelvis.position.set(0, 0.02, 0);
    pelvis.castShadow = true;
    this.hipsGroup.add(pelvis);

    const buildLeg = (pivot: THREE.Group) => {
      const topR = skiPants ? 0.074 : 0.068;
      const botR = skiPants ? 0.068 : casualBottom.flared ? 0.078 : 0.056;
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(topR, botR, 0.68, 14), pantsMat);
      legMesh.position.set(0, -0.34, 0);
      legMesh.castShadow = true;
      pivot.add(legMesh);

      if (skiPants) {
        // Edge-guard ankle gaiter stripe
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(botR + 0.004, botR + 0.006, 0.06, 14),
          new THREE.MeshStandardMaterial({ color: pantsAccent, roughness: 0.4, metalness: 0.3 })
        );
        cuff.position.set(0, -0.65, 0);
        pivot.add(cuff);
      }

      if (skiBoots) {
        // Authentic alpine ski boot with shell cuff, angled foot & BOA / buckle accents!
        const bootMat = new THREE.MeshStandardMaterial({
          color: skiBoots.primaryColor,
          roughness: 0.34,
          metalness: 0.14,
        });
        const buckleMat = new THREE.MeshStandardMaterial({
          color: skiBoots.secondaryColor,
          roughness: 0.25,
          metalness: 0.7,
        });
        const soleMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 });

        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.22, 12), bootMat);
        cuff.position.set(0, -0.68, 0.006);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.1, 0.23), bootMat);
        foot.position.set(0, -0.78, 0.048);
        foot.castShadow = true;
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.245), soleMat);
        sole.position.set(0, -0.835, 0.048);
        // Buckles / BOA dial
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.018, 0.025), buckleMat);
        b1.position.set(0, -0.64, 0.055);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.018, 0.025), buckleMat);
        b2.position.set(0, -0.73, 0.075);
        pivot.add(cuff, foot, sole, b1, b2);
      } else {
        // Casual sneakers or caramel winter boots
        const shoeMat = new THREE.MeshStandardMaterial({ color: casualShoe.primary, roughness: 0.65 });
        const soleMat = new THREE.MeshStandardMaterial({ color: casualShoe.sole, roughness: 0.78 });
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.085, 0.2), shoeMat);
        shoe.position.set(0, -0.78, 0.042);
        shoe.castShadow = true;
        const sole = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.026, 0.212), soleMat);
        sole.position.set(0, -0.83, 0.042);
        pivot.add(shoe, sole);
      }
    };

    buildLeg(this.leftLegPivot);
    buildLeg(this.rightLegPivot);
  }

  private buildHair(): void {
    this.clearGroup(this.hairContainer);
    const hasHelmet = Boolean(findHelmet(this.gear.helmetId));
    const hasCap = !hasHelmet && this.appearance.casualAccessory === 'colon-cap';
    const colorCfg = HAIR_COLORS.find((c) => c.id === this.appearance.hairColor) ?? HAIR_COLORS[0];

    const baseMat = new THREE.MeshStandardMaterial({
      color: colorCfg.baseHex,
      roughness: 0.52,
      metalness: 0.08,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: colorCfg.tipHex,
      roughness: 0.55,
      metalness: 0.06,
    });

    // Clean flattering hairline crown cap (natural forehead frame, clear above eyebrows!)
    const capScale = hasHelmet ? 0.97 : 1.045;
    const crownGeo = new THREE.SphereGeometry(0.164, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.43);
    crownGeo.scale(0.97 * capScale, 1.07 * capScale, 1.0 * capScale);
    const crown = new THREE.Mesh(crownGeo, baseMat);
    crown.position.set(0, 0.162, -0.015);
    crown.rotation.x = -0.24;
    crown.castShadow = true;
    this.hairContainer.add(crown);

    // Back-of-head hair shell strictly behind the face (sin(phi) < 0 => -Z only!)
    const backSkullGeo = new THREE.SphereGeometry(
      0.165,
      20,
      16,
      Math.PI * 1.06,
      Math.PI * 0.88,
      Math.PI * 0.18,
      Math.PI * 0.62
    );
    backSkullGeo.scale(0.96 * capScale, 1.06 * capScale, 1.0 * capScale);
    const backSkull = new THREE.Mesh(backSkullGeo, baseMat);
    backSkull.position.set(0, 0.145, -0.008);
    this.hairContainer.add(backSkull);

    const style = this.appearance.hairStyle;

    if (style === 'box-braids') {
      // Sleek sculpted center-parted box braids framing her face & draping cleanly past shoulders/back!
      const braidCount = 20;
      for (let i = 0; i < braidCount; i++) {
        const t = i / (braidCount - 1);
        // Distribute from right side (-1.15 rad) around back (0 rad) to left side (+1.15 rad)
        const angle = -Math.PI * 0.56 + t * Math.PI * 1.12;
        const isFrontSide = Math.abs(angle) > Math.PI * 0.38;
        const radius = hasHelmet ? 0.155 : 0.166;
        const startX = Math.sin(angle) * radius;
        const startZ = -Math.cos(angle) * radius - 0.01;
        const startY = hasHelmet ? 0.11 : isFrontSide ? 0.21 : 0.195;

        const braidGroup = new THREE.Group();
        const segCount = isFrontSide ? 7 : 8;
        const segLen = 0.066;

        for (let s = 0; s < segCount; s++) {
          const isTip = s >= segCount - 2;
          const segGeo = new THREE.CapsuleGeometry(0.0112 - s * 0.0004, segLen * 0.68, 4, 7);
          const seg = new THREE.Mesh(segGeo, isTip ? tipMat : baseMat);

          const drop = s * segLen;
          // Sweep braids gracefully clear of jacket back & shoulders (zero clipping!)
          const flareX = Math.sin(angle) * (0.016 + s * (isFrontSide ? 0.012 : 0.008));
          const flareZ = isFrontSide
            ? s * 0.014 + 0.004
            : -0.032 - s * 0.018;

          seg.position.set(startX + flareX, startY - drop, startZ + flareZ);
          seg.rotation.z = Math.sin(angle) * -0.09 + (s % 2 === 0 ? 0.04 : -0.04);
          seg.castShadow = s < 3;
          braidGroup.add(seg);
        }
        this.hairContainer.add(braidGroup);
      }

      // Subtle center part line on top of crown when no helmet/cap
      if (!hasHelmet && !hasCap) {
        const partLine = new THREE.Mesh(
          new THREE.BoxGeometry(0.008, 0.01, 0.11),
          new THREE.MeshStandardMaterial({ color: SKIN_SHADE_HEX, roughness: 0.7 })
        );
        partLine.position.set(0, 0.324, 0.006);
        this.hairContainer.add(partLine);
      }
    } else if (style === 'sleek-bun') {
      // Sleek Vienna/Sunset chignon low bun at nape
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), baseMat);
      bun.scale.set(1.06, 0.92, 0.85);
      bun.position.set(0, hasHelmet ? 0.04 : 0.095, -0.185);
      bun.castShadow = true;
      this.hairContainer.add(bun);

      // Subtle gold hair scrunchie ring around bun
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.052, 0.008, 8, 16),
        new THREE.MeshStandardMaterial({ color: '#d6b15c', metalness: 0.65, roughness: 0.3 })
      );
      ring.position.set(0, hasHelmet ? 0.04 : 0.095, -0.15);
      this.hairContainer.add(ring);
    } else if (style === 'sleek-straight') {
      // Glossy sleek long straight curtains sweeping past shoulders (Photo 1!)
      const glossyMat = new THREE.MeshStandardMaterial({
        color: colorCfg.baseHex,
        roughness: 0.28,
        metalness: 0.14,
      });
      const backSheet = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.2, 0.48, 18, 1, false, Math.PI * 0.55, Math.PI * 0.9),
        glossyMat
      );
      backSheet.position.set(0, -0.05, -0.04);
      backSheet.castShadow = true;
      this.hairContainer.add(backSheet);

      // Front shoulder panels
      for (const side of [-1, 1]) {
        const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.34, 6, 10), glossyMat);
        strand.position.set(side * 0.17, -0.01, 0.025);
        strand.rotation.z = side * -0.12;
        strand.rotation.x = 0.06;
        this.hairContainer.add(strand);
      }
    } else if (style === 'high-braid-bun') {
      // Elevated braided top bun (drops neatly to low bun if wearing helmet)
      const bunY = hasHelmet ? 0.03 : 0.35;
      const bunZ = hasHelmet ? -0.18 : -0.035;
      const mainBun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), baseMat);
      mainBun.scale.set(1.05, 0.9, 1.05);
      mainBun.position.set(0, bunY, bunZ);
      this.hairContainer.add(mainBun);

      // Braided torus wrap around bun
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.022, 8, 18), tipMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, bunY - 0.02, bunZ);
      this.hairContainer.add(wrap);
    } else {
      // Soft voluminous winter waves
      for (let i = 0; i < 12; i++) {
        const angle = -Math.PI * 0.56 + (i / 11) * Math.PI * 1.12;
        const x = Math.sin(angle) * 0.165;
        const z = -Math.cos(angle) * 0.165 - 0.02;
        for (let tier = 0; tier < 4; tier++) {
          const puff = new THREE.Mesh(
            new THREE.SphereGeometry(0.045 - tier * 0.004, 10, 10),
            tier === 3 ? tipMat : baseMat
          );
          puff.position.set(
            x + Math.sin(angle) * tier * 0.018,
            0.13 - tier * 0.085,
            z - 0.022 * tier
          );
          this.hairContainer.add(puff);
        }
      }
    }
  }

  private buildHeadwearAndAccessories(): void {
    this.clearGroup(this.accessoryContainer);
    this.clearGroup(this.helmetContainer);
    this.clearGroup(this.gogglesContainer);

    const helmet = findHelmet(this.gear.helmetId);
    const goggles = findGoggles(this.gear.gogglesId);

    // 1. Ski Helmet (replaces casual hats cleanly; brim sits neatly ABOVE eyebrows!)
    if (helmet) {
      const shellMat = new THREE.MeshStandardMaterial({
        color: helmet.primaryColor,
        roughness: helmet.finish === 'glossy' ? 0.16 : helmet.finish === 'metallic' ? 0.3 : 0.62,
        metalness: helmet.finish === 'metallic' ? 0.48 : helmet.finish === 'glossy' ? 0.12 : 0.05,
      });
      const padMat = new THREE.MeshStandardMaterial({
        color: helmet.secondaryColor,
        roughness: 0.72,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: helmet.accentColor,
        roughness: 0.25,
        metalness: 0.65,
      });

      // Outer rounded helmet dome tilted back slightly so face/eyes are 100% open
      const domeGeo = new THREE.SphereGeometry(0.186, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.48);
      domeGeo.scale(1.0, 1.05, 1.05);
      const dome = new THREE.Mesh(domeGeo, shellMat);
      dome.position.set(0, 0.17, -0.016);
      dome.rotation.x = -0.24;
      dome.castShadow = true;
      this.helmetContainer.add(dome);

      // Back protective helmet shell
      const backShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.186, 20, 14, Math.PI * 1.06, Math.PI * 0.88, Math.PI * 0.35, Math.PI * 0.45),
        shellMat
      );
      backShell.position.set(0, 0.155, -0.012);
      this.helmetContainer.add(backShell);

      // Sleek front visor brim
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.182, 0.194, 0.022, 20, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
        shellMat
      );
      brim.position.set(0, 0.238, 0.015);
      this.helmetContainer.add(brim);

      // Center racing/brand stripe along top of helmet
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.186, 0.009, 8, 22, Math.PI * 0.85),
        accentMat
      );
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = 0.2;
      stripe.position.set(0, 0.176, -0.014);
      this.helmetContainer.add(stripe);

      // Plush ear pads
      const padGeo = new THREE.SphereGeometry(0.055, 12, 10);
      padGeo.scale(0.45, 1.15, 0.95);
      const leftPad = new THREE.Mesh(padGeo, padMat);
      leftPad.position.set(0.168, 0.12, -0.014);
      const rightPad = new THREE.Mesh(padGeo, padMat);
      rightPad.position.set(-0.168, 0.12, -0.014);
      this.helmetContainer.add(leftPad, rightPad);
    }

    // 2. Ski Goggles (either perched stylishly on helmet forehead or down over eyes!)
    if (goggles) {
      const strapMat = new THREE.MeshStandardMaterial({
        color: goggles.secondaryColor,
        roughness: 0.72,
      });
      const frameMat = new THREE.MeshStandardMaterial({
        color: goggles.secondaryColor,
        roughness: 0.35,
        metalness: 0.2,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: goggles.primaryColor,
        emissive: goggles.primaryColor,
        emissiveIntensity: 0.18,
        roughness: 0.1,
        metalness: 0.88,
      });

      const goggleRig = new THREE.Group();
      // Elastic goggle strap around helmet/head
      const strapRadius = helmet ? 0.186 : 0.166;
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(strapRadius, strapRadius, 0.044, 24, 1, true),
        strapMat
      );
      goggleRig.add(strap);

      // Curved wide spherical mirror lens
      const lensGeo = new THREE.CylinderGeometry(
        strapRadius + 0.018,
        strapRadius + 0.016,
        0.072,
        20,
        1,
        true,
        -Math.PI * 0.27,
        Math.PI * 0.54
      );
      const lens = new THREE.Mesh(lensGeo, lensMat);
      goggleRig.add(lens);

      // Top & bottom goggle frame rims
      const rimGeo = new THREE.CylinderGeometry(
        strapRadius + 0.02,
        strapRadius + 0.02,
        0.012,
        20,
        1,
        true,
        -Math.PI * 0.28,
        Math.PI * 0.56
      );
      const topRim = new THREE.Mesh(rimGeo, frameMat);
      topRim.position.y = 0.038;
      const botRim = new THREE.Mesh(rimGeo, frameMat);
      botRim.position.y = -0.038;
      goggleRig.add(topRim, botRim);

      if (this.gogglesDown || !helmet) {
        // Over eyes (skiing or goggles preview!)
        goggleRig.position.set(0, 0.155, 0.0);
      } else {
        // Perched stylishly on helmet forehead while walking in village!
        goggleRig.position.set(0, 0.245, 0.008);
        goggleRig.rotation.x = -0.26;
      }
      this.gogglesContainer.add(goggleRig);
    }

    // 3. Casual Accessories (glasses, shades, Colón cap, cashmere scarf)
    const acc = this.appearance.casualAccessory;
    if (!goggles && (acc === 'glasses' || acc === 'sunglasses')) {
      const isShades = acc === 'sunglasses';
      const frameMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#121317' : '#3a2218',
        roughness: 0.25,
        metalness: 0.2,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: isShades ? '#0f1218' : '#e4f2ff',
        roughness: 0.08,
        metalness: isShades ? 0.75 : 0.1,
        transparent: true,
        opacity: isShades ? 0.92 : 0.28,
      });

      const glassesGroup = new THREE.Group();
      glassesGroup.position.set(0, 0.156, 0.152);
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(isShades ? 0.029 : 0.031, 0.0042, 8, 18),
          frameMat
        );
        rim.scale.set(1.18, isShades ? 0.72 : 0.95, 1);
        rim.position.set(side * 0.044, 0, 0);
        const lens = new THREE.Mesh(
          new THREE.CircleGeometry(isShades ? 0.028 : 0.029, 16),
          lensMat
        );
        lens.scale.set(1.16, isShades ? 0.7 : 0.93, 1);
        lens.position.set(side * 0.044, 0, -0.001);
        // Temple arms
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.13), frameMat);
        arm.position.set(side * 0.085, 0.004, -0.068);
        glassesGroup.add(rim, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.005, 0.005), frameMat);
      glassesGroup.add(bridge);
      this.accessoryContainer.add(glassesGroup);
    }

    if (!helmet && acc === 'colon-cap') {
      // Sweet Easter egg from Photo 1: Blue & Gold "Colón" cap!
      const goldMat = new THREE.MeshStandardMaterial({ color: '#f2b824', roughness: 0.65 });
      const blueMat = new THREE.MeshStandardMaterial({ color: '#2163b5', roughness: 0.65 });
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.172, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
        goldMat
      );
      capDome.position.set(0, 0.21, -0.005);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.015, 18, 1, false, -0.8, 1.6), blueMat);
      brim.position.set(0, 0.215, 0.085);
      brim.rotation.x = 0.08;
      const sidePanel = new THREE.Mesh(
        new THREE.SphereGeometry(0.174, 18, 12, Math.PI * 0.65, Math.PI * 0.7, 0, Math.PI * 0.5),
        blueMat
      );
      sidePanel.position.set(0, 0.21, -0.005);
      this.accessoryContainer.add(capDome, brim, sidePanel);
    }

    if (acc === 'knit-scarf' && !findJacket(this.gear.jacketId)) {
      const scarfMat = new THREE.MeshStandardMaterial({ color: '#f0e6d8', roughness: 0.92 });
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.032, 10, 20), scarfMat);
      wrap.rotation.x = Math.PI / 2;
      wrap.position.set(0, -0.01, 0.01);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.025), scarfMat);
      tail.position.set(0.06, -0.12, 0.085);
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
      roughness: 0.26,
      metalness: 0.2,
    });
    const baseMat = new THREE.MeshStandardMaterial({ color: '#17191f', roughness: 0.4, metalness: 0.3 });
    const bindingMat = new THREE.MeshStandardMaterial({ color: '#22252b', roughness: 0.35, metalness: 0.6 });

    for (const side of [-1, 1]) {
      const skiUnit = new THREE.Group();
      skiUnit.position.set(side * 0.11, 0.018, 0.08);

      // Main ski plank
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.016, 1.56), [
        baseMat,
        baseMat,
        topMat,
        baseMat,
        baseMat,
        baseMat,
      ]);
      plank.castShadow = true;
      skiUnit.add(plank);

      // Upturned front ski tip!
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.014, 0.2), topMat);
      tip.position.set(0, 0.036, 0.855);
      tip.rotation.x = -0.38;
      skiUnit.add(tip);

      // Alpine binding toe & heel pieces
      const toeBind = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.034, 0.11), bindingMat);
      toeBind.position.set(0, 0.022, 0.09);
      const heelBind = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.04, 0.12), bindingMat);
      heelBind.position.set(0, 0.025, -0.11);
      skiUnit.add(toeBind, heelBind);

      this.skisContainer.add(skiUnit);
    }

    // Matching Leki Alpine Ski Poles in both hands!
    const poleMat = new THREE.MeshStandardMaterial({
      color: ski.secondaryColor,
      roughness: 0.25,
      metalness: 0.72,
    });
    const gripMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 });

    const buildPole = (target: THREE.Group) => {
      const pole = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 1.02, 8), poleMat);
      shaft.position.set(0, -0.44, 0);
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.13, 8), gripMat);
      grip.position.set(0, 0.01, 0);
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 12), gripMat);
      basket.position.set(0, -0.88, 0);
      pole.add(shaft, grip, basket);
      pole.rotation.x = 0.55;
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

    // Spin & gently bob the iconic Sims Plumbob
    if (this.showPlumbob) {
      this.plumbobMesh.rotation.y += dt * 1.9;
      this.plumbobGroup.position.y = 2.08 + Math.sin(this.animTime * 2.8) * 0.045;
    }

    // Twirl animation when trying on a brand-new outfit!
    if (this.twirlTimer > 0) {
      this.twirlTimer = Math.max(0, this.twirlTimer - dt);
      const p = 1 - this.twirlTimer / 0.75;
      this.bodyGroup.rotation.y = Math.sin(p * Math.PI) * Math.PI * 2;
      this.bodyGroup.position.y = Math.sin(p * Math.PI) * 0.1;
    } else if (state.mode !== 'skiing') {
      this.bodyGroup.rotation.y = THREE.MathUtils.lerp(this.bodyGroup.rotation.y, 0, Math.min(1, dt * 10));
      this.bodyGroup.position.y = THREE.MathUtils.lerp(this.bodyGroup.position.y, 0, Math.min(1, dt * 10));
    }

    // Reset base transforms smoothly
    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, 0, Math.min(1, dt * 10));
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, 0, Math.min(1, dt * 10));
    this.hipsGroup.position.y = THREE.MathUtils.lerp(this.hipsGroup.position.y, 0.86, Math.min(1, dt * 10));
    this.torsoGroup.rotation.x = THREE.MathUtils.lerp(this.torsoGroup.rotation.x, 0, Math.min(1, dt * 10));
    this.torsoGroup.rotation.y = THREE.MathUtils.lerp(this.torsoGroup.rotation.y, 0, Math.min(1, dt * 10));

    if (state.mode === 'cablecar') {
      // Cozy seated pose inside panoramic gondola
      this.hipsGroup.position.y = 0.6;
      this.leftLegPivot.rotation.x = -1.35;
      this.rightLegPivot.rotation.x = -1.35;
      this.leftArmPivot.rotation.set(-0.4, 0, 0.18);
      this.rightArmPivot.rotation.set(-0.4, 0, -0.18);
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.9) * 0.42;
      this.headGroup.rotation.x = -0.08 + Math.sin(this.animTime * 0.6) * 0.08;
      return;
    }

    if (state.mode === 'skiing') {
      const carve = state.carveAngle ?? 0;
      const air = Boolean(state.airborne);
      const trickSpin = state.trickSpin ?? 0;

      // Athletic downhill carving crouch + lean into turn!
      this.hipsGroup.position.y = air ? 0.92 : 0.78;
      this.torsoGroup.rotation.x = air ? 0.15 : 0.34;
      this.bodyGroup.rotation.z = -carve * 0.42;
      this.bodyGroup.rotation.y = trickSpin + carve * 0.28;
      this.leftLegPivot.rotation.x = air ? -0.35 : -0.28;
      this.rightLegPivot.rotation.x = air ? -0.35 : -0.28;

      if (air) {
        // Joyful stylish mid-air arms!
        this.leftArmPivot.rotation.set(-0.75, 0, 0.95);
        this.rightArmPivot.rotation.set(-0.75, 0, -0.95);
      } else {
        // Poles tucked & balanced while carving
        this.leftArmPivot.rotation.set(-0.52, 0, 0.32 - carve * 0.18);
        this.rightArmPivot.rotation.set(-0.52, 0, -0.32 - carve * 0.18);
      }
      this.headGroup.rotation.x = -0.22;
      this.headGroup.rotation.y = carve * 0.25;
      return;
    }

    if (state.mode === 'lodge' || this.activePose === 'celebrate') {
      // Celebratory holiday dance!
      const bounce = Math.abs(Math.sin(this.animTime * 5.2));
      this.hipsGroup.position.y = 0.86 + bounce * 0.1;
      this.leftArmPivot.rotation.set(-2.45 + Math.sin(this.animTime * 7) * 0.25, 0, 0.45);
      this.rightArmPivot.rotation.set(-2.45 - Math.sin(this.animTime * 7) * 0.25, 0, -0.45);
      this.leftLegPivot.rotation.x = Math.sin(this.animTime * 5.2) * 0.18;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime * 5.2) * 0.18;
      this.headGroup.rotation.z = Math.sin(this.animTime * 3.5) * 0.1;
      this.headGroup.rotation.y = Math.sin(this.animTime * 2.1) * 0.18;
      return;
    }

    // Walking in the winter village
    const speed = state.speed ?? 0;
    if (speed > 0.15) {
      const stride = this.animTime * 9.5;
      const amp = Math.min(1, speed / 4.5);
      this.hipsGroup.position.y = 0.86 + Math.abs(Math.sin(stride)) * 0.04 * amp;
      this.leftLegPivot.rotation.x = Math.sin(stride) * 0.62 * amp;
      this.rightLegPivot.rotation.x = -Math.sin(stride) * 0.62 * amp;
      this.leftArmPivot.rotation.set(-Math.sin(stride) * 0.52 * amp, 0, 0.12);
      this.rightArmPivot.rotation.set(Math.sin(stride) * 0.52 * amp, 0, -0.12);
      this.torsoGroup.rotation.y = Math.sin(stride) * 0.09 * amp;
      this.headGroup.rotation.set(0, 0, 0);
      return;
    }

    // Cozy café sipping animation
    if (this.sipTimer > 0) {
      this.sipTimer = Math.max(0, this.sipTimer - dt);
      this.rightArmPivot.rotation.set(-1.35 + Math.sin(this.animTime * 6) * 0.08, 0.25, -0.25);
      this.leftArmPivot.rotation.set(0.05, 0, 0.14);
      this.headGroup.rotation.x = -0.1;
      if (this.sipTimer === 0) {
        this.clearGroup(this.drinkContainer);
      }
      return;
    }

    // Idle / Photo Mode Poses
    const breath = Math.sin(this.animTime * 2.2);
    this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 8);
    this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 8);

    if (this.activePose === 'wave') {
      this.rightArmPivot.rotation.set(-2.55, 0, -0.35 + Math.sin(this.animTime * 8) * 0.25);
      this.leftArmPivot.rotation.set(0.08, 0, 0.28);
      this.headGroup.rotation.z = 0.08;
      this.headGroup.rotation.y = Math.sin(this.animTime * 2) * 0.1;
    } else if (this.activePose === 'model') {
      this.leftArmPivot.rotation.set(0.15, 0, 0.58);
      this.rightArmPivot.rotation.set(-0.22, 0, -0.25);
      this.torsoGroup.rotation.y = 0.22;
      this.headGroup.rotation.y = -0.22;
      this.headGroup.rotation.z = 0.06;
    } else if (this.activePose === 'ski-ready') {
      this.hipsGroup.position.y = 0.8;
      this.torsoGroup.rotation.x = 0.22;
      this.leftArmPivot.rotation.set(-0.65, 0, 0.45);
      this.rightArmPivot.rotation.set(-0.65, 0, -0.45);
      this.headGroup.rotation.x = -0.14;
    } else {
      // Gentle natural breathing idle
      this.leftArmPivot.rotation.set(0.05 + breath * 0.03, 0, 0.14 + breath * 0.02);
      this.rightArmPivot.rotation.set(-0.04 - breath * 0.03, 0, -0.14 - breath * 0.02);
      this.headGroup.rotation.y = Math.sin(this.animTime * 0.85) * 0.14;
      this.headGroup.rotation.z = Math.sin(this.animTime * 0.55) * 0.04;
      this.headGroup.rotation.x = breath * 0.02;
    }
  }
}
