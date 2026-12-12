import * as THREE from 'three';
import type { ShopId } from '../types/game';
import {
  createAlpineDog,
  createAlpineMountains,
  createFriendlyVillager,
  createSignTexture,
  createSnowPineTree,
  createSnowman,
} from './WorldHelpers';

export interface VillageHotspot {
  id: ShopId | 'cablecar' | 'dog' | 'npc-1' | 'npc-2';
  label: string;
  position: THREE.Vector3;
  standPoint: THREE.Vector3;
  radius: number;
  beaconMesh?: THREE.Mesh;
}

export interface BuildingCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class VillageWorld {
  public readonly group: THREE.Group;
  public readonly hotspots: VillageHotspot[] = [];
  public readonly colliders: BuildingCollider[] = [];
  public readonly clickableMeshes: THREE.Object3D[] = [];

  private readonly treeLights: THREE.Mesh[] = [];
  private readonly gondolas: { mesh: THREE.Group; progress: number; dir: number }[] = [];
  private readonly bullwheel: THREE.Mesh;
  private readonly dogTail: THREE.Mesh;
  private readonly smokePuffs: { mesh: THREE.Mesh; age: number }[] = [];
  private readonly walkers: { mesh: THREE.Group; basePos: THREE.Vector3; phase: number }[] = [];
  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();

    // 1. Snow-covered village valley floor
    const groundGeo = new THREE.CircleGeometry(95, 48);
    const groundMat = new THREE.MeshStandardMaterial({ color: '#edf3fa', roughness: 0.88 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData = { isWalkableGround: true };
    this.group.add(ground);

    // Subtle cobblestone snowy main village square & walking paths
    this.buildVillagePaths();

    // 2. Dramatic snowy Alps ring & back ski mountainside
    this.group.add(createAlpineMountains(62));
    this.buildSkiMountainBackdrop();

    // 3. Central Decorated Christmas Tree + Wrapped Gifts + Friendly Village Dog!
    this.buildCentralChristmasTree();

    // 4. Three Luxury Real-Brand Boutiques + Cozy Café
    this.buildBoutique({
      id: 'alpine-couture',
      title: 'ALPINE COUTURE',
      subtitle: 'BOGNER · SPYDER · SCHÖFFEL',
      x: -11.2,
      z: -2.2,
      rotY: Math.PI * 0.24,
      wallHex: '#f2eadc',
      roofHex: '#593322',
      accentHex: '#d4af37',
      awningHex: '#1c4435',
    });

    this.buildBoutique({
      id: 'peak-optics',
      title: 'PEAK OPTICS',
      subtitle: 'SMITH · OAKLEY · POC · BOGNER',
      x: 11.2,
      z: -2.2,
      rotY: -Math.PI * 0.24,
      wallHex: '#e6eff7',
      roofHex: '#2f455c',
      accentHex: '#7cc6f2',
      awningHex: '#21456b',
    });

    this.buildBoutique({
      id: 'glacier-lab',
      title: 'GLACIER SKI LAB',
      subtitle: 'ATOMIC · ROSSIGNOL · SALOMON',
      x: -10.5,
      z: -13.2,
      rotY: Math.PI * 0.14,
      wallHex: '#ebdfd1',
      roofHex: '#6b232a',
      accentHex: '#e85d52',
      awningHex: '#96222d',
      withSkiRacks: true,
    });

    this.buildCafe({
      x: 10.5,
      z: -13.2,
      rotY: -Math.PI * 0.14,
    });

    // 5. Grand Summit Express Cable Car Valley Station!
    this.bullwheel = this.buildCableCarStation();

    // 6. Village Atmosphere: Warm Alpine Lampposts, Pine Groves, Snowmen & Friendly NPCs
    this.buildLampposts();
    this.buildPineGroves();

    // Cute tail-wagging Alpine village pup near the Christmas Tree!
    const dog = createAlpineDog();
    dog.group.position.set(2.4, 0, 2.2);
    dog.group.rotation.y = -0.6;
    dog.group.userData = { hotspotId: 'dog' };
    this.group.add(dog.group);
    this.clickableMeshes.push(dog.group);
    this.dogTail = dog.tail;
    this.hotspots.push({
      id: 'dog',
      label: 'Pet Alpine Pup',
      position: new THREE.Vector3(2.4, 0, 2.2),
      standPoint: new THREE.Vector3(1.6, 0, 3.0),
      radius: 2.1,
    });

    // Two cheerful village skiers greeting Jhas!
    const npc1 = createFriendlyVillager('#b92e3b', '#f2e8d5', '#d7a27e');
    npc1.position.set(-4.4, 0, 3.6);
    npc1.rotation.y = 0.65;
    npc1.userData = { hotspotId: 'npc-1' };
    this.group.add(npc1);
    this.clickableMeshes.push(npc1);
    this.walkers.push({ mesh: npc1, basePos: npc1.position.clone(), phase: 0 });
    this.hotspots.push({
      id: 'npc-1',
      label: 'Chat with Alpine Skier',
      position: new THREE.Vector3(-4.4, 0, 3.6),
      standPoint: new THREE.Vector3(-3.3, 0, 4.1),
      radius: 2.0,
    });

    const npc2 = createFriendlyVillager('#2b658a', '#e8b948', '#8d5b3e');
    npc2.position.set(5.2, 0, -6.4);
    npc2.rotation.y = -0.7;
    npc2.userData = { hotspotId: 'npc-2' };
    this.group.add(npc2);
    this.clickableMeshes.push(npc2);
    this.walkers.push({ mesh: npc2, basePos: npc2.position.clone(), phase: 2.1 });
    this.hotspots.push({
      id: 'npc-2',
      label: 'Chat with Ski Instructor',
      position: new THREE.Vector3(5.2, 0, -6.4),
      standPoint: new THREE.Vector3(4.2, 0, -5.6),
      radius: 2.0,
    });
  }

  private buildVillagePaths(): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#c4ccd6', roughness: 0.9 });
    // Central circular cobblestone square
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(6.4, 28), stoneMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.02, -0.5);
    plaza.receiveShadow = true;
    plaza.userData = { isWalkableGround: true };
    this.group.add(plaza);

    // Main promenade leading north to the Cable Car station
    const mainWalk = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 26), stoneMat);
    mainWalk.rotation.x = -Math.PI / 2;
    mainWalk.position.set(0, 0.018, -9.5);
    mainWalk.receiveShadow = true;
    mainWalk.userData = { isWalkableGround: true };
    this.group.add(mainWalk);

    // Cross paths to left & right boutiques
    const cross1 = new THREE.Mesh(new THREE.PlaneGeometry(21, 3.0), stoneMat);
    cross1.rotation.x = -Math.PI / 2;
    cross1.position.set(0, 0.017, -2.0);
    cross1.receiveShadow = true;
    cross1.userData = { isWalkableGround: true };
    this.group.add(cross1);

    const cross2 = new THREE.Mesh(new THREE.PlaneGeometry(19, 2.8), stoneMat);
    cross2.rotation.x = -Math.PI / 2;
    cross2.position.set(0, 0.017, -11.5);
    cross2.receiveShadow = true;
    cross2.userData = { isWalkableGround: true };
    this.group.add(cross2);
  }

  private buildSkiMountainBackdrop(): void {
    // Dramatic snowy ski slope rising behind the village north end (-Z)
    const slopeMat = new THREE.MeshStandardMaterial({ color: '#eef4fc', roughness: 0.78 });
    const slope = new THREE.Mesh(new THREE.ConeGeometry(46, 44, 7), slopeMat);
    slope.position.set(0, 19, -68);
    slope.scale.set(1.5, 1, 0.9);
    this.group.add(slope);
  }

  private buildCentralChristmasTree(): void {
    const tree = new THREE.Group();
    tree.position.set(0, 0, -1.2);

    // Circular snowy stone planter base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.9, 0.45, 16),
      new THREE.MeshStandardMaterial({ color: '#7b6c61', roughness: 0.88 })
    );
    base.position.y = 0.22;
    tree.add(base);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.36, 1.4, 10),
      new THREE.MeshStandardMaterial({ color: '#4a2f1e', roughness: 0.9 })
    );
    trunk.position.y = 1.0;
    tree.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: '#144230', roughness: 0.82 });
    const tiers = [
      { y: 2.3, r: 2.2, h: 2.4 },
      { y: 3.9, r: 1.72, h: 2.1 },
      { y: 5.3, r: 1.24, h: 1.85 },
      { y: 6.45, r: 0.74, h: 1.35 },
    ];
    tiers.forEach((tier) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 12), pineMat);
      cone.position.y = tier.y;
      cone.castShadow = true;
      tree.add(cone);
    });

    // Golden radiant star topper
    const starMat = new THREE.MeshStandardMaterial({
      color: '#ffdf6e',
      emissive: '#ffbe33',
      emissiveIntensity: 1.1,
      roughness: 0.2,
      metalness: 0.7,
    });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), starMat);
    star.position.y = 7.35;
    tree.add(star);

    // Warm twinkling fairy lights & ornaments spiraling around the tree
    const lightColors = ['#ffd45c', '#ff4d5a', '#48e880', '#70c8ff', '#fff0b3'];
    for (let i = 0; i < 34; i++) {
      const p = i / 33;
      const y = 1.5 + p * 5.2;
      const radius = 2.05 * (1 - p * 0.76);
      const angle = i * 1.18;
      const hex = lightColors[i % lightColors.length];
      const orbMat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.9,
        roughness: 0.25,
      });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), orbMat);
      orb.position.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      tree.add(orb);
      this.treeLights.push(orb);
    }

    // Wrapped Christmas gifts around tree base!
    const giftPalette = ['#c72c3a', '#1d6b4d', '#d6aa44', '#2a5a96', '#b85378'];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      const w = 0.44 + (i % 3) * 0.14;
      const h = 0.36 + (i % 2) * 0.16;
      const gift = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        new THREE.MeshStandardMaterial({ color: giftPalette[i % giftPalette.length], roughness: 0.5 })
      );
      gift.position.set(Math.sin(a) * 1.28, 0.45 + h / 2, Math.cos(a) * 1.28);
      gift.rotation.y = a;
      gift.castShadow = true;
      tree.add(gift);
    }

    // Warm festive tree glow point light
    const glow = new THREE.PointLight('#ffcf75', 3.5, 16, 1.5);
    glow.position.set(0, 4.2, 0);
    tree.add(glow);

    this.group.add(tree);
    this.colliders.push({ minX: -2.1, maxX: 2.1, minZ: -3.3, maxZ: 0.9 });
  }

  private buildBoutique(opts: {
    id: ShopId;
    title: string;
    subtitle: string;
    x: number;
    z: number;
    rotY: number;
    wallHex: string;
    roofHex: string;
    accentHex: string;
    awningHex: string;
    withSkiRacks?: boolean;
  }): void {
    const chalet = new THREE.Group();
    chalet.position.set(opts.x, 0, opts.z);
    chalet.rotation.y = opts.rotY;
    chalet.userData = { hotspotId: opts.id };

    const wallMat = new THREE.MeshStandardMaterial({ color: opts.wallHex, roughness: 0.84 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#5c3b24', roughness: 0.88 });
    const roofMat = new THREE.MeshStandardMaterial({ color: opts.roofHex, roughness: 0.78 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9ff', roughness: 0.68 });
    const windowGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffdf9e',
      emissive: '#ffbb52',
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const awningMat = new THREE.MeshStandardMaterial({ color: opts.awningHex, roughness: 0.7 });

    // Main chalet body
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.0, 5.2), wallMat);
    body.position.y = 2.0;
    body.castShadow = true;
    body.receiveShadow = true;
    chalet.add(body);

    // Timber corner beams (authentic Alpine Fachwerk aesthetic)
    for (const sx of [-3.15, 3.15]) {
      for (const sz of [-2.55, 2.55]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.08, 0.28), timberMat);
        beam.position.set(sx, 2.02, sz);
        chalet.add(beam);
      }
    }

    // Pitched snowy alpine roof
    const roofGeo = new THREE.ConeGeometry(5.1, 2.55, 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 5.22;
    roof.scale.set(1.06, 1, 0.92);
    roof.castShadow = true;
    chalet.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(4.95, 2.35, 4), snowMat);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = 5.44;
    roofSnow.scale.set(1.04, 1, 0.9);
    chalet.add(roofSnow);

    // Warm glowing front boutique display windows & arched timber door
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.35, 0.16), timberMat);
    door.position.set(0, 1.18, 2.58);
    chalet.add(door);

    for (const wx of [-1.85, 1.85]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.45, 0.14), windowGlowMat);
      win.position.set(wx, 1.75, 2.58);
      chalet.add(win);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.14, 0.22), timberMat);
      frame.position.set(wx, 1.0, 2.64);
      chalet.add(frame);
    }

    // Chic boutique awning over the front
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.18, 1.35), awningMat);
    awning.position.set(0, 2.86, 3.05);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    chalet.add(awning);

    // Crisp custom luxury wooden boutique signboard!
    const signTex = createSignTexture(opts.title, opts.subtitle, opts.accentHex);
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.35, 0.14), signMat);
    sign.position.set(0, 3.82, 2.75);
    chalet.add(sign);

    // Festive pine Christmas wreath over doorway
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.09, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#1b573b', roughness: 0.85 })
    );
    wreath.position.set(0, 2.05, 2.7);
    chalet.add(wreath);

    // Outdoor colorful ski racks neatly tucked flush against left side of chalet facade!
    if (opts.withSkiRacks) {
      const rack = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.2), timberMat);
      rack.position.set(-2.35, 0.45, 2.75);
      chalet.add(rack);
      const skiColors = ['#f6f5f1', '#1c2a46', '#69c2b2', '#c22936', '#e89691'];
      skiColors.forEach((hex, idx) => {
        const skiMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.11, 1.6, 0.04),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.3 })
        );
        skiMesh.position.set(-3.1 + idx * 0.36, 0.88, 2.82);
        skiMesh.rotation.x = -0.1;
        chalet.add(skiMesh);
      });
    }

    // Glowing interactive golden entry ring in front of the boutique door!
    const entryLocal = new THREE.Vector3(0, 0.04, 4.4);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: opts.accentHex,
      emissive: opts.accentHex,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.8,
      roughness: 0.3,
    });
    const beacon = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.05, 28), beaconMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.copy(entryLocal);
    chalet.add(beacon);

    this.group.add(chalet);
    this.clickableMeshes.push(chalet);

    // Compute world position of standPoint right on the golden ring
    const worldStand = entryLocal.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), opts.rotY).add(new THREE.Vector3(opts.x, 0, opts.z));
    worldStand.y = 0;

    this.hotspots.push({
      id: opts.id,
      label: opts.title,
      position: new THREE.Vector3(opts.x, 0, opts.z),
      standPoint: worldStand,
      radius: 2.2,
      beaconMesh: beacon,
    });

    this.colliders.push({
      minX: opts.x - 3.6,
      maxX: opts.x + 3.6,
      minZ: opts.z - 3.1,
      maxZ: opts.z + 3.1,
    });
  }

  private buildCafe(opts: { x: number; z: number; rotY: number }): void {
    this.buildBoutique({
      id: 'cafe',
      title: 'CHALET COCOA & SPRITZ',
      subtitle: 'HOT COCOA · GLÜHWEIN · APEROL',
      x: opts.x,
      z: opts.z,
      rotY: opts.rotY,
      wallHex: '#e6d3bd',
      roofHex: '#5a3220',
      accentHex: '#ff8a3d',
      awningHex: '#b83232',
    });

    // Chimney puffing cozy warm white smoke clouds!
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 2.2, 0.85),
      new THREE.MeshStandardMaterial({ color: '#6b5e58', roughness: 0.9 })
    );
    chimney.position.set(opts.x + 1.8, 5.4, opts.z - 1.2);
    this.group.add(chimney);

    const puffMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.55,
      roughness: 1,
    });
    for (let i = 0; i < 6; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), puffMat);
      puff.position.set(opts.x + 1.8, 6.7 + i * 0.65, opts.z - 1.2);
      this.group.add(puff);
      this.smokePuffs.push({ mesh: puff, age: i * 0.6 });
    }

    // Outdoor barrel café table with glowing lantern
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.42, 1.0, 12),
      new THREE.MeshStandardMaterial({ color: '#6e4526', roughness: 0.85 })
    );
    barrel.position.set(opts.x - 2.6, 0.5, opts.z + 3.8);
    barrel.castShadow = true;
    this.group.add(barrel);
  }

  private buildCableCarStation(): THREE.Mesh {
    const station = new THREE.Group();
    station.position.set(0, 0, -22.5);
    station.userData = { hotspotId: 'cablecar' };

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#8f98a3', roughness: 0.88 });
    const timberMat = new THREE.MeshStandardMaterial({ color: '#583924', roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#39424e', roughness: 0.35, metalness: 0.72 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#c42735', roughness: 0.32, metalness: 0.2 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bfe3fa',
      roughness: 0.08,
      metalness: 0.4,
      transparent: true,
      opacity: 0.68,
    });

    // Grand boarding stone deck & timber arch canopy
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.6, 6.8), stoneMat);
    deck.position.set(0, 0.3, 0);
    deck.receiveShadow = true;
    station.add(deck);

    for (const sx of [-4.4, 4.4]) {
      for (const sz of [-2.6, 2.6]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.48, 5.2, 0.48), timberMat);
        col.position.set(sx, 2.9, sz);
        col.castShadow = true;
        station.add(col);
      }
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.55, 7.6), timberMat);
    roof.position.set(0, 5.65, 0);
    roof.castShadow = true;
    station.add(roof);
    const snowCap = new THREE.Mesh(
      new THREE.BoxGeometry(11.1, 0.28, 7.3),
      new THREE.MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.7 })
    );
    snowCap.position.set(0, 6.02, 0);
    station.add(snowCap);

    // Grand illuminated Gondola sign
    const signTex = createSignTexture('SUMMIT EXPRESS', 'GONDOLA TO 2,850M SKI SLOPE', '#ffda66', '#16352c');
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.5, 0.18),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
    );
    sign.position.set(0, 4.75, 3.35);
    station.add(sign);

    // Spinning steel bullwheel inside the terminal!
    const bullwheel = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.16, 10, 24), steelMat);
    bullwheel.rotation.x = Math.PI / 2;
    bullwheel.position.set(0, 4.6, -0.5);
    station.add(bullwheel);

    // Glowing boarding circle
    const beaconMat = new THREE.MeshStandardMaterial({
      color: '#3ef06e',
      emissive: '#1ec94f',
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.85,
    });
    const beacon = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.48, 32), beaconMat);
    beacon.rotation.x = -Math.PI / 2;
    beacon.position.set(0, 0.06, 4.8);
    station.add(beacon);

    // Steel cables & pylons climbing up the mountain!
    const startY = 4.6;
    const endY = 30.0;
    const endZ = -44; // relative to station (world z = -66.5)
    const cableLen = Math.hypot(endY - startY, endZ);
    const cablePitch = Math.atan2(endY - startY, -endZ);

    for (const side of [-1.75, 1.75]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, cableLen, 6), steelMat);
      cable.position.set(side, (startY + endY) / 2, endZ / 2);
      cable.rotation.x = -(Math.PI / 2 - cablePitch);
      station.add(cable);
    }

    // Two alpine support pylons up the ridge
    [0.36, 0.72].forEach((t) => {
      const pz = endZ * t;
      const py = startY + (endY - startY) * t;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, py + 2, 8), steelMat);
      pylon.position.set(0, py / 2 - 1, pz);
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 0.32), steelMat);
      crossbar.position.set(0, py, pz);
      station.add(pylon, crossbar);
    });

    // Animated panoramic red-and-gold gondolas gliding up & down!
    for (let i = 0; i < 4; i++) {
      const cabin = new THREE.Group();
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 6), steelMat);
      hanger.position.y = -0.7;
      const shell = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.7, 1.55), redMat);
      shell.position.y = -2.1;
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.85, 1.42), glassMat);
      win.position.y = -1.9;
      const goldBand = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 0.12, 1.6),
        new THREE.MeshStandardMaterial({ color: '#e6be58', metalness: 0.7, roughness: 0.25 })
      );
      goldBand.position.y = -2.42;
      cabin.add(hanger, shell, win, goldBand);
      station.add(cabin);

      const dir = i % 2 === 0 ? 1 : -1;
      this.gondolas.push({ mesh: cabin, progress: (i * 0.27) % 1, dir });
    }

    this.group.add(station);
    this.clickableMeshes.push(station);

    this.hotspots.push({
      id: 'cablecar',
      label: 'Summit Express Cable Car',
      position: new THREE.Vector3(0, 0, -22.5),
      standPoint: new THREE.Vector3(0, 0, -17.7),
      radius: 2.8,
      beaconMesh: beacon,
    });

    this.colliders.push({ minX: -5.4, maxX: 5.4, minZ: -26, maxZ: -19.2 });
    return bullwheel;
  }

  private buildLampposts(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1f262e', roughness: 0.4, metalness: 0.7 });
    const globeMat = new THREE.MeshStandardMaterial({
      color: '#fff1c9',
      emissive: '#ffca6b',
      emissiveIntensity: 1.2,
    });
    const coords: [number, number][] = [
      [-6.5, 5.8],
      [6.5, 5.8],
      [-5.2, -6.5],
      [5.2, -6.5],
      [-6.8, -17.8],
      [6.8, -17.8],
    ];
    coords.forEach(([x, z]) => {
      const lamp = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 3.6, 8), poleMat);
      post.position.y = 1.8;
      post.castShadow = true;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), globeMat);
      globe.position.y = 3.75;
      lamp.add(post, globe);
      lamp.position.set(x, 0, z);
      this.group.add(lamp);
    });
  }

  private buildPineGroves(): void {
    const treePositions: [number, number, number][] = [
      [-17, 6, 1.3],
      [-14, 9, 1.05],
      [-19, -8, 1.4],
      [-18, -19, 1.25],
      [-10, -22, 1.15],
      [17, 6, 1.2],
      [14, 10, 1.0],
      [19, -8, 1.38],
      [18, -19, 1.28],
      [10, -22, 1.18],
      [-7, 11, 1.1],
      [8, 11, 1.25],
      [-23, 0, 1.5],
      [23, 0, 1.5],
    ];
    treePositions.forEach(([x, z, s]) => {
      const t = createSnowPineTree(s);
      t.position.set(x, 0, z);
      this.group.add(t);
    });

    // Cheerful snowmen welcoming guests into the village!
    const sm1 = createSnowman(0.92);
    sm1.position.set(-5.8, 0, 7.6);
    sm1.rotation.y = 0.45;
    const sm2 = createSnowman(0.85);
    sm2.position.set(6.4, 0, 6.8);
    sm2.rotation.y = -0.5;
    this.group.add(sm1, sm2);
  }

  public clampPlayerPosition(pos: THREE.Vector3): void {
    // Keep within village snowy perimeter
    pos.x = THREE.MathUtils.clamp(pos.x, -18.5, 18.5);
    pos.z = THREE.MathUtils.clamp(pos.z, -18.5, 10.5);

    // Push out of building colliders cleanly
    for (const box of this.colliders) {
      if (pos.x > box.minX && pos.x < box.maxX && pos.z > box.minZ && pos.z < box.maxZ) {
        const dl = Math.abs(pos.x - box.minX);
        const dr = Math.abs(box.maxX - pos.x);
        const dt = Math.abs(pos.z - box.minZ);
        const db = Math.abs(box.maxZ - pos.z);
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) pos.x = box.minX;
        else if (m === dr) pos.x = box.maxX;
        else if (m === dt) pos.z = box.minZ;
        else pos.z = box.maxZ;
      }
    }
  }

  public update(dt: number): void {
    this.animTime += dt;

    // Twinkle Christmas tree fairy lights
    this.treeLights.forEach((orb, idx) => {
      const mat = orb.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.55 + Math.sin(this.animTime * 3.4 + idx * 0.9) * 0.45;
    });

    // Pulse golden/emerald boutique beacons
    this.hotspots.forEach((h, i) => {
      if (h.beaconMesh) {
        const s = 1 + Math.sin(this.animTime * 3.2 + i) * 0.08;
        h.beaconMesh.scale.set(s, s, 1);
      }
    });

    // Spin cable car bullwheel & glide gondolas up/down mountain!
    this.bullwheel.rotation.z += dt * 0.95;
    this.gondolas.forEach((g) => {
      g.progress = (g.progress + dt * 0.055 * g.dir + 1) % 1;
      const side = g.dir > 0 ? 1.75 : -1.75;
      g.mesh.position.set(side, 4.6 + g.progress * 25.4, -44 * g.progress);
      g.mesh.rotation.z = Math.sin(this.animTime * 2 + g.progress * 8) * 0.05;
    });

    // Wag Alpine pup tail joyfully!
    this.dogTail.rotation.z = Math.sin(this.animTime * 11) * 0.55;

    // Gentle café chimney smoke rising
    this.smokePuffs.forEach((p) => {
      p.age = (p.age + dt * 0.65) % 3.6;
      const t = p.age / 3.6;
      p.mesh.position.y = 6.5 + t * 4.2;
      p.mesh.scale.setScalar(0.55 + t * 1.4);
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.48;
    });

    // Subtle friendly idle bob on NPCs
    this.walkers.forEach((w) => {
      w.mesh.position.y = Math.abs(Math.sin(this.animTime * 2.2 + w.phase)) * 0.04;
      w.mesh.rotation.y += Math.sin(this.animTime * 0.8 + w.phase) * 0.002;
    });
  }
}
