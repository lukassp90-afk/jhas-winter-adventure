import * as THREE from 'three';
import { soundEngine } from '../audio/SoundEngine';
import type { SkiLiveTelemetry, SkiRunStats } from '../types/game';
import {
  createBannerTexture,
  createFriendlyVillager,
  createSnowPineTree,
  createSnowman,
} from './WorldHelpers';

interface SlalomGate {
  x: number;
  z: number;
  width: number;
  passed: boolean;
  archMesh: THREE.Mesh;
}

interface JumpRamp {
  x: number;
  z: number;
  width: number;
  used: boolean;
}

interface GoldStar {
  x: number;
  z: number;
  collected: boolean;
  mesh: THREE.Mesh;
}

interface SlopeObstacle {
  x: number;
  z: number;
  radius: number;
  hit: boolean;
}

interface SprayParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class SkiSlopeWorld {
  public readonly group: THREE.Group;
  public readonly courseLength = 1280; // Exciting ~45-55s scenic run!
  private readonly pisteHalfWidth = 15.5;
  private readonly slopeDropRate = 0.24; // smooth Alpine downhill angle

  private gates: SlalomGate[] = [];
  private ramps: JumpRamp[] = [];
  private stars: GoldStar[] = [];
  private obstacles: SlopeObstacle[] = [];
  private sprayPool: SprayParticle[] = [];
  private finishFireworks: { mesh: THREE.Mesh; base: THREE.Vector3; phase: number }[] = [];

  // Dynamic skier physics state
  public playerPos = new THREE.Vector3(0, 0, 0);
  public lateralVel = 0;
  public forwardSpeed = 20;
  public verticalVel = 0;
  public airHeight = 0;
  public airborne = false;
  public trickSpin = 0;
  public trickSpinTarget = 0;
  public carveAngle = 0;
  private stunTimer = 0;

  // Gear tuning modifiers (gently influenced by her chosen real-brand skis & boots!)
  private topSpeedBonus = 0;
  private carveAgility = 1;

  // Score & run statistics
  private score = 0;
  private combo = 1;
  private bestCombo = 1;
  private gatesCleared = 0;
  private starsCollected = 0;
  private tricksLanded = 0;
  private maxSpeedKmh = 0;
  private elapsedSeconds = 0;
  private finished = false;
  private callout: string | null = null;
  private calloutId = 0;
  private calloutTimer = 0;
  private sprayCooldown = 0;
  private animTime = 0;

  // Dynamic lodge celebration anchor
  public readonly finishLodgeAnchor: THREE.Vector3;

  constructor() {
    this.group = new THREE.Group();
    this.finishLodgeAnchor = new THREE.Vector3(
      0,
      this.getGroundY(-this.courseLength - 18),
      -this.courseLength - 18
    );
    this.buildTerrain();
    this.buildCourseObjects();
    this.buildFinishLodge();
    this.buildSprayPool();
  }

  public getGroundY(z: number): number {
    // Smooth downhill slope as z moves from 0 toward -courseLength
    const dist = Math.max(0, -z);
    // Flatten out gracefully in the final finish lodge courtyard!
    const flatStart = this.courseLength - 10;
    if (dist <= flatStart) {
      return -dist * this.slopeDropRate;
    }
    const extra = dist - flatStart;
    return -flatStart * this.slopeDropRate - extra * 0.04;
  }

  public getPisteCenterX(z: number): number {
    const dist = Math.max(0, -z);
    if (dist < 40 || dist > this.courseLength - 90) return 0;
    return Math.sin(dist * 0.0115) * 8.5 + Math.sin(dist * 0.023) * 3.0;
  }

  private buildTerrain(): void {
    const segZ = 160;
    const segX = 24;
    const width = 120;
    const length = this.courseLength + 170;
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cGroomed = new THREE.Color('#f7fbff');
    const cCorduroy = new THREE.Color('#e4effa');
    const cDeepSnow = new THREE.Color('#cde0f2');

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      // Shift Z so plane runs from +35 down to -(courseLength + 135)
      const vz = pos.getZ(i) - (this.courseLength / 2 + 50);
      pos.setZ(i, vz);

      const center = this.getPisteCenterX(vz);
      const offset = Math.abs(vx - center);
      const baseY = this.getGroundY(vz);

      // Raised scenic snow banks outside the piste boundaries!
      let bank = 0;
      if (offset > this.pisteHalfWidth) {
        const over = offset - this.pisteHalfWidth;
        bank = Math.pow(over, 1.32) * 0.24 + Math.sin(vz * 0.05 + vx * 0.07) * 1.4;
      }
      pos.setY(i, baseY + bank);

      // Subtle groomed corduroy tint on the piste vs crisp glacier blue-white on side banks
      const col =
        offset < this.pisteHalfWidth - 1.5
          ? Math.floor(Math.abs(vz) * 0.25) % 2 === 0
            ? cGroomed
            : cCorduroy
          : cDeepSnow;
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Piste boundary marker poles & flanking snow pine forests!
    const redPoleMat = new THREE.MeshStandardMaterial({ color: '#d93845', roughness: 0.4 });
    const bluePoleMat = new THREE.MeshStandardMaterial({ color: '#2b70c9', roughness: 0.4 });

    for (let d = 15; d < this.courseLength - 20; d += 26) {
      const z = -d;
      const cx = this.getPisteCenterX(z);
      const gy = this.getGroundY(z);

      for (const side of [-1, 1]) {
        const px = cx + side * (this.pisteHalfWidth - 0.5);
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6),
          side < 0 ? bluePoleMat : redPoleMat
        );
        pole.position.set(px, gy + 1.1, z);
        this.group.add(pole);

        // Lush snowy alpine forest lining the banks!
        const treeX = cx + side * (this.pisteHalfWidth + 3.2 + ((d * 7) % 10));
        const treeY = gy + 1.2 + (((d * 7) % 10) * 0.25);
        const tree = createSnowPineTree(1.25 + (d % 3) * 0.35);
        tree.position.set(treeX, treeY, z);
        this.group.add(tree);
      }
    }

    // Starting Alpine Summit Launch Gate at z = -4
    const startBanner = new THREE.Mesh(
      new THREE.BoxGeometry(10, 2.0, 0.22),
      new THREE.MeshStandardMaterial({
        map: createBannerTexture('JHAS ALPINE RUN', 'CARVE GATES · HIT JUMPS · REACH THE LODGE'),
        roughness: 0.38,
      })
    );
    startBanner.position.set(0, this.getGroundY(-4) + 4.8, -4);
    this.group.add(startBanner);
  }

  private buildCourseObjects(): void {
    // 1. 22 Slalom Gates winding smoothly down the piste
    const redFlagMat = new THREE.MeshStandardMaterial({ color: '#d92b3a', roughness: 0.45 });
    const blueFlagMat = new THREE.MeshStandardMaterial({ color: '#246bc7', roughness: 0.45 });
    const whitePoleMat = new THREE.MeshStandardMaterial({ color: '#f5f7fa', roughness: 0.4 });

    for (let i = 0; i < 22; i++) {
      const dist = 62 + i * 48;
      const z = -dist;
      const cx = this.getPisteCenterX(z);
      const offset = (i % 2 === 0 ? -1 : 1) * (3.6 + (i % 3) * 1.4);
      const gx = cx + offset;
      const gy = this.getGroundY(z);
      const gateWidth = 6.2;
      const flagMat = i % 2 === 0 ? redFlagMat : blueFlagMat;

      const gateGroup = new THREE.Group();
      gateGroup.position.set(gx, gy, z);

      for (const s of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.3, 8), whitePoleMat);
        pole.position.set(s * (gateWidth / 2), 1.65, 0);
        pole.castShadow = true;
        const flag = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 0.06), flagMat);
        flag.position.set(s * (gateWidth / 2 - 0.48), 2.85, 0);
        gateGroup.add(pole, flag);
      }

      // Shimmering translucent target ribbon between poles
      const archMat = new THREE.MeshStandardMaterial({
        color: '#ffe278',
        emissive: '#ffbe33',
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      });
      const archMesh = new THREE.Mesh(new THREE.PlaneGeometry(gateWidth - 0.3, 0.32), archMat);
      archMesh.position.set(0, 2.85, 0);
      gateGroup.add(archMesh);

      this.group.add(gateGroup);
      this.gates.push({ x: gx, z, width: gateWidth, passed: false, archMesh });
    }

    // 2. 9 Snow Kickers / Jump Ramps placed in fun open stretches!
    const rampMat = new THREE.MeshStandardMaterial({ color: '#f2f7ff', roughness: 0.65 });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#ff8a24',
      emissive: '#ff6a00',
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });

    for (let i = 0; i < 9; i++) {
      const dist = 115 + i * 114;
      const z = -dist;
      const cx = this.getPisteCenterX(z);
      const rx = cx + (i % 2 === 0 ? 3.2 : -3.2);
      const gy = this.getGroundY(z);

      const rampGroup = new THREE.Group();
      rampGroup.position.set(rx, gy, z);

      // Wedge-shaped snowy jump kicker
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 5.2), rampMat);
      wedge.position.set(0, 0.15, 0);
      wedge.rotation.x = -0.22;
      rampGroup.add(wedge);

      // Vibrant orange launch lip marker so it's super easy to spot!
      const lip = new THREE.Mesh(new THREE.BoxGeometry(4.48, 0.18, 0.65), stripeMat);
      lip.position.set(0, 0.85, -2.2);
      rampGroup.add(lip);

      this.group.add(rampGroup);
      this.ramps.push({ x: rx, z, width: 4.5, used: false });
    }

    // 3. 32 Floating Golden Alpine Stars along exciting carving arcs!
    const starMat = new THREE.MeshStandardMaterial({
      color: '#ffdf63',
      emissive: '#f5b318',
      emissiveIntensity: 0.72,
      roughness: 0.2,
      metalness: 0.75,
    });
    for (let i = 0; i < 32; i++) {
      const dist = 42 + i * 34;
      const z = -dist;
      const cx = this.getPisteCenterX(z);
      const sx = cx + Math.sin(i * 1.1) * 7.2;
      const gy = this.getGroundY(z);

      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), starMat);
      mesh.position.set(sx, gy + 1.25, z);
      this.group.add(mesh);
      this.stars.push({ x: sx, z, collected: false, mesh });
    }

    // 4. Scenic Piste Obstacles (pine clusters & cute snowmen kept clear of gate centers!)
    for (let i = 0; i < 24; i++) {
      const dist = 85 + i * 44;
      if (dist > this.courseLength - 135) continue;
      const z = -dist;
      const cx = this.getPisteCenterX(z);
      const ox = cx + (i % 2 === 0 ? 7.8 : -7.8) + Math.sin(i * 2.1) * 2.4;

      // Ensure fair spacing away from gates and ramps
      const nearGate = this.gates.some((g) => Math.abs(g.z - z) < 15 && Math.abs(g.x - ox) < 5.5);
      const nearRamp = this.ramps.some((r) => Math.abs(r.z - z) < 16 && Math.abs(r.x - ox) < 5.5);
      if (nearGate || nearRamp) continue;

      const gy = this.getGroundY(z);
      const isSnowman = i % 3 === 0;
      const obj = isSnowman ? createSnowman(0.95) : createSnowPineTree(0.92);
      obj.position.set(ox, gy, z);
      this.group.add(obj);
      this.obstacles.push({ x: ox, z, radius: isSnowman ? 1.15 : 1.45, hit: false });
    }
  }

  private buildFinishLodge(): void {
    const fz = -this.courseLength;
    const fy = this.getGroundY(fz);

    // Festive final 100m fairy-lit Christmas corridor!
    const lampGlow = new THREE.MeshStandardMaterial({
      color: '#ffdf85',
      emissive: '#ffb838',
      emissiveIntensity: 1.2,
    });
    for (let d = this.courseLength - 95; d <= this.courseLength; d += 18) {
      const z = -d;
      const y = this.getGroundY(z);
      for (const side of [-1, 1]) {
        const tree = createSnowPineTree(1.05);
        tree.position.set(side * 10.5, y, z);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), lampGlow);
        orb.position.set(side * 10.5, y + 4.5, z);
        this.group.add(tree, orb);
      }
    }

    // Grand overhead Christmas Finish Arch!
    const archGroup = new THREE.Group();
    archGroup.position.set(0, fy, fz);
    const postMat = new THREE.MeshStandardMaterial({ color: '#5c3821', roughness: 0.8 });
    for (const sx of [-6.8, 6.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.8, 10), postMat);
      post.position.set(sx, 3.4, 0);
      archGroup.add(post);
    }
    const finishBanner = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 2.8, 0.32),
      new THREE.MeshStandardMaterial({
        map: createBannerTexture('MERRY CHRISTMAS, JHAS!', 'WELCOME TO THE APRÈS-SKI LODGE'),
        roughness: 0.35,
      })
    );
    finishBanner.position.set(0, 5.8, 0);
    archGroup.add(finishBanner);
    this.group.add(archGroup);

    // Cozy Glowing Après-Ski Lodge directly behind the finish line!
    const lodge = new THREE.Group();
    lodge.position.set(0, this.getGroundY(fz - 30), fz - 30);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#7a4d2f', roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#45281a', roughness: 0.8 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9ff', roughness: 0.7 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#ffe099',
      emissive: '#ffaa3b',
      emissiveIntensity: 1.0,
    });

    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 10), wallMat);
    mainBody.position.y = 3.1;
    mainBody.castShadow = true;
    lodge.add(mainBody);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(12.2, 4.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.25, 1, 0.85);
    roof.position.y = 8.2;
    lodge.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(11.9, 3.9, 4), snowMat);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.scale.set(1.23, 1, 0.83);
    roofSnow.position.y = 8.55;
    lodge.add(roofSnow);

    // Warm fireplace lodge windows & cozy porch terrace
    for (const wx of [-4.5, 0, 4.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 0.2), glowMat);
      win.position.set(wx, 2.8, 5.05);
      lodge.add(win);
    }

    const porchLight = new THREE.PointLight('#ffbf69', 6, 28, 1.4);
    porchLight.position.set(0, 4.5, 9);
    lodge.add(porchLight);

    // Cheering Alpine friends welcoming Jhas at the lodge!
    const friendColors = [
      ['#c92b3a', '#f4ead5'],
      ['#1f6c50', '#ffda66'],
      ['#265a96', '#f2e8dc'],
      ['#9b385d', '#f5e8c8'],
    ];
    friendColors.forEach(([coat, hat], idx) => {
      const v = createFriendlyVillager(coat, hat);
      const side = idx % 2 === 0 ? -1 : 1;
      const row = Math.floor(idx / 2);
      v.position.set(side * (4.4 + row * 1.9), 0, 10.5 + row * 1.8);
      v.rotation.y = side * -0.5;
      lodge.add(v);
    });

    // Sparkling golden & festive celebration particles hovering over the finish courtyard!
    const fwColors = ['#ffe066', '#ff5e78', '#52f094', '#72d4ff', '#ffffff'];
    for (let i = 0; i < 28; i++) {
      const hex = fwColors[i % fwColors.length];
      const spark = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.1 })
      );
      const base = new THREE.Vector3(
        (Math.random() - 0.5) * 18,
        3.2 + Math.random() * 6.5,
        8 + (Math.random() - 0.5) * 14
      );
      spark.position.copy(base);
      lodge.add(spark);
      this.finishFireworks.push({ mesh: spark, base, phase: Math.random() * Math.PI * 2 });
    }

    this.group.add(lodge);
  }

  private buildSprayPool(): void {
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 });
    const geo = new THREE.SphereGeometry(0.14, 6, 6);
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.visible = false;
      this.group.add(mesh);
      this.sprayPool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.5 });
    }
  }

  private spawnSpray(count: number, origin: THREE.Vector3, spread: number): void {
    let spawned = 0;
    for (const p of this.sprayPool) {
      if (p.life <= 0) {
        p.mesh.visible = true;
        p.mesh.position.set(
          origin.x + (Math.random() - 0.5) * 0.5,
          origin.y + 0.15,
          origin.z + 0.4
        );
        p.vel.set(
          (Math.random() - 0.5) * spread,
          1.5 + Math.random() * 2.5,
          2 + Math.random() * 3.5
        );
        p.maxLife = 0.35 + Math.random() * 0.25;
        p.life = p.maxLife;
        spawned++;
        if (spawned >= count) break;
      }
    }
  }

  public reset(gearStats?: { speed: number; carve: number }): void {
    this.playerPos.set(0, this.getGroundY(0), 0);
    this.lateralVel = 0;
    this.forwardSpeed = 18;
    this.verticalVel = 0;
    this.airHeight = 0;
    this.airborne = false;
    this.trickSpin = 0;
    this.trickSpinTarget = 0;
    this.carveAngle = 0;
    this.stunTimer = 0;

    this.topSpeedBonus = ((gearStats?.speed ?? 4) - 3) * 1.9;
    this.carveAgility = 0.92 + ((gearStats?.carve ?? 4) - 3) * 0.08;

    this.score = 0;
    this.combo = 1;
    this.bestCombo = 1;
    this.gatesCleared = 0;
    this.starsCollected = 0;
    this.tricksLanded = 0;
    this.maxSpeedKmh = 0;
    this.elapsedSeconds = 0;
    this.finished = false;
    this.callout = 'READY · CARVE DOWN TO THE LODGE!';
    this.calloutId++;
    this.calloutTimer = 2.2;

    this.gates.forEach((g) => {
      g.passed = false;
      g.archMesh.visible = true;
    });
    this.ramps.forEach((r) => (r.used = false));
    this.stars.forEach((s) => {
      s.collected = false;
      s.mesh.visible = true;
    });
    this.obstacles.forEach((o) => (o.hit = false));
  }

  private pushCallout(text: string): void {
    this.callout = text;
    this.calloutId++;
    this.calloutTimer = 1.65;
  }

  public triggerJumpOrTrick(): void {
    if (this.finished) return;
    if (!this.airborne) {
      // Small stylish hop on flat snow!
      this.airborne = true;
      this.verticalVel = 7.4;
      soundEngine.playJump();
      this.spawnSpray(8, this.playerPos, 3.2);
    } else if (Math.abs(this.trickSpinTarget - this.trickSpin) < 0.8) {
      // Mid-air alpine 360 spin trick!
      this.trickSpinTarget += Math.PI * 2;
      this.tricksLanded++;
      const pts = 300 * this.combo;
      this.score += pts;
      const trickNames = ['360 ALPINE SPIN!', 'ALPINE STAR GRAB!', 'ST. MORITZ TWIRL!', 'HELICOPTER 360!'];
      this.pushCallout(`${trickNames[this.tricksLanded % trickNames.length]} +${pts}`);
      soundEngine.playStarCollect();
    }
  }

  public update(
    dt: number,
    input: { steer: number; tuck: boolean; brake: boolean; jumpPressed: boolean }
  ): { telemetry: SkiLiveTelemetry; finishedStats: SkiRunStats | null } {
    this.animTime += dt;

    // Animate golden stars & finish fireworks
    for (const s of this.stars) {
      if (!s.collected) {
        s.mesh.rotation.y += dt * 2.6;
        s.mesh.position.y = this.getGroundY(s.z) + 1.25 + Math.sin(this.animTime * 3.5 + s.x) * 0.2;
      }
    }
    for (const fw of this.finishFireworks) {
      fw.mesh.rotation.y += dt * 3;
      fw.mesh.position.y = fw.base.y + Math.sin(this.animTime * 2.4 + fw.phase) * 0.85;
    }

    // Update snow spray particles
    for (const p of this.sprayPool) {
      if (p.life > 0) {
        p.life -= dt;
        p.vel.y -= 9.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const alpha = Math.max(0, p.life / p.maxLife);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha * 0.85;
        p.mesh.scale.setScalar(0.5 + (1 - alpha) * 1.1);
        if (p.life <= 0) p.mesh.visible = false;
      }
    }

    if (this.calloutTimer > 0) {
      this.calloutTimer = Math.max(0, this.calloutTimer - dt);
      if (this.calloutTimer === 0) this.callout = null;
    }

    if (this.finished) {
      soundEngine.stopSkiWind();
      return { telemetry: this.buildTelemetry(), finishedStats: null };
    }

    this.elapsedSeconds += dt;
    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);

    if (input.jumpPressed) {
      this.triggerJumpOrTrick();
    }

    // Forward downhill speed control
    const targetSpeed = input.brake
      ? 14
      : input.tuck
      ? 35 + this.topSpeedBonus
      : 27 + this.topSpeedBonus;
    const effectiveTarget = this.stunTimer > 0 ? 13 : targetSpeed;
    this.forwardSpeed = THREE.MathUtils.lerp(this.forwardSpeed, effectiveTarget, Math.min(1, dt * 2.4));

    // Smooth responsive carving physics!
    const steerTarget = input.steer * 16.5 * this.carveAgility;
    this.lateralVel = THREE.MathUtils.lerp(this.lateralVel, steerTarget, Math.min(1, dt * 7.5));
    this.carveAngle = THREE.MathUtils.lerp(this.carveAngle, -input.steer, Math.min(1, dt * 9));

    this.playerPos.x += this.lateralVel * dt;
    this.playerPos.z -= this.forwardSpeed * dt;

    // Gently keep Jhas inside the snowy piste corridor
    const cx = this.getPisteCenterX(this.playerPos.z);
    const maxOffset = this.pisteHalfWidth - 1.3;
    if (this.playerPos.x < cx - maxOffset) {
      this.playerPos.x = cx - maxOffset;
      this.lateralVel = Math.max(0, this.lateralVel);
    } else if (this.playerPos.x > cx + maxOffset) {
      this.playerPos.x = cx + maxOffset;
      this.lateralVel = Math.min(0, this.lateralVel);
    }

    // Vertical / Jump physics
    const groundY = this.getGroundY(this.playerPos.z);
    if (this.airborne) {
      this.verticalVel -= 20.5 * dt;
      this.airHeight += this.verticalVel * dt;
      this.trickSpin = THREE.MathUtils.lerp(this.trickSpin, this.trickSpinTarget, Math.min(1, dt * 8));

      if (this.airHeight <= 0) {
        this.airHeight = 0;
        this.verticalVel = 0;
        this.airborne = false;
        this.trickSpin = 0;
        this.trickSpinTarget = 0;
        this.spawnSpray(12, this.playerPos, 5.2);
      }
    }
    this.playerPos.y = groundY + this.airHeight;

    // Carve powder spray bursts when carving sharply!
    this.sprayCooldown -= dt;
    if (!this.airborne && Math.abs(input.steer) > 0.35 && this.sprayCooldown <= 0) {
      this.spawnSpray(3, this.playerPos, 3.0);
      this.sprayCooldown = 0.06;
    }

    // Dynamic wind sound scaling with speed
    const kmh = Math.round(this.forwardSpeed * 2.15);
    if (kmh > this.maxSpeedKmh) this.maxSpeedKmh = kmh;
    soundEngine.updateSkiWind(THREE.MathUtils.clamp((this.forwardSpeed - 12) / 28, 0, 1));

    // Check Slalom Gates!
    for (const g of this.gates) {
      if (!g.passed && this.playerPos.z <= g.z + 1.2 && this.playerPos.z >= g.z - 2.4) {
        if (Math.abs(this.playerPos.x - g.x) <= g.width / 2 + 0.75) {
          g.passed = true;
          g.archMesh.visible = false;
          this.gatesCleared++;
          this.combo = Math.min(8, this.combo + 1);
          if (this.combo > this.bestCombo) this.bestCombo = this.combo;
          const pts = 200 * this.combo;
          this.score += pts;
          this.pushCallout(`CLEAN CARVE! x${this.combo} (+${pts})`);
          soundEngine.playGatePass(this.combo);
        }
      }
    }

    // Check Snow Kickers / Jump Ramps!
    for (const r of this.ramps) {
      if (!r.used && Math.abs(this.playerPos.z - r.z) < 2.6 && Math.abs(this.playerPos.x - r.x) < r.width / 2 + 0.6) {
        r.used = true;
        this.airborne = true;
        this.verticalVel = 12.6;
        // Auto-stylish spin on ramp launch so casual/mobile players get instant joy too!
        this.trickSpinTarget = this.trickSpin + Math.PI * 2;
        this.tricksLanded++;
        const pts = 350 * this.combo;
        this.score += pts;
        this.pushCallout(`BIG AIR 360! +${pts}`);
        soundEngine.playJump();
        this.spawnSpray(14, this.playerPos, 5.5);
      }
    }

    // Check Golden Stars!
    for (const s of this.stars) {
      if (!s.collected && Math.abs(this.playerPos.z - s.z) < 2.2 && Math.abs(this.playerPos.x - s.x) < 1.9) {
        s.collected = true;
        s.mesh.visible = false;
        this.starsCollected++;
        const pts = 100 * this.combo;
        this.score += pts;
        soundEngine.playStarCollect();
      }
    }

    // Forgiving Obstacle Bumps (never a harsh Game Over — just a cute snow poof!)
    if (!this.airborne) {
      for (const o of this.obstacles) {
        if (!o.hit && Math.abs(this.playerPos.z - o.z) < o.radius + 0.55 && Math.abs(this.playerPos.x - o.x) < o.radius + 0.45) {
          o.hit = true;
          this.combo = 1;
          this.stunTimer = 0.65;
          this.forwardSpeed = Math.max(12, this.forwardSpeed * 0.55);
          this.lateralVel = this.playerPos.x < o.x ? -8 : 8;
          this.pushCallout('WHOA! POWDER PUFF!');
          soundEngine.playSnowBump();
          this.spawnSpray(18, this.playerPos, 7.0);
        }
      }
    }

    // Check Finish Line!
    if (this.playerPos.z <= -this.courseLength) {
      this.finished = true;
      this.score += 1000; // Finish Lodge Bonus!
      soundEngine.stopSkiWind();
      soundEngine.playFinishFanfare();
      return {
        telemetry: this.buildTelemetry(),
        finishedStats: {
          score: this.score,
          timeSeconds: this.elapsedSeconds,
          gatesCleared: this.gatesCleared,
          totalGates: this.gates.length,
          starsCollected: this.starsCollected,
          maxSpeedKmh: this.maxSpeedKmh,
          tricksLanded: this.tricksLanded,
          bestCombo: this.bestCombo,
        },
      };
    }

    return { telemetry: this.buildTelemetry(), finishedStats: null };
  }

  private buildTelemetry(): SkiLiveTelemetry {
    const dist = Math.max(0, Math.round(this.courseLength + this.playerPos.z));
    return {
      speedKmh: Math.round(this.forwardSpeed * 2.15),
      score: this.score,
      combo: this.combo,
      distanceRemaining: dist,
      progress: THREE.MathUtils.clamp(-this.playerPos.z / this.courseLength, 0, 1),
      callout: this.callout,
      calloutId: this.calloutId,
      airborne: this.airborne,
    };
  }
}
