import * as THREE from 'three';
import { createAlpineMountains, createBannerTexture, createSnowPineTree } from './WorldHelpers';

/**
 * Scenic panoramic Alpine Gondola ascent from the Winter Village up to 2,850m Summit!
 */
export class CableCarWorld {
  public readonly group: THREE.Group;
  public readonly cabinPivot: THREE.Group;
  public readonly seatAnchor: THREE.Group;
  private readonly oncomingCabin: THREE.Group;

  private readonly startPos = new THREE.Vector3(0, 8, 52);
  private readonly endPos = new THREE.Vector3(0, 42, -52);
  public progress = 0;
  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();

    // Sweeping snowy alpine mountain slope rising beneath the cable line
    const terrainGeo = new THREE.PlaneGeometry(140, 165, 24, 24);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); // maps to -z after -PI/2 rotation
      // Slope climbs steadily as y goes from -82 to +82
      const climb = ((y + 82) / 164) * 38;
      const ridge = Math.abs(x) * 0.16 + Math.sin(x * 0.08 + y * 0.05) * 2.2;
      pos.setZ(i, climb + ridge - 6);
    }
    terrainGeo.computeVertexNormals();
    const snowMat = new THREE.MeshStandardMaterial({ color: '#eef5fc', roughness: 0.82 });
    const terrain = new THREE.Mesh(terrainGeo, snowMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.receiveShadow = true;
    this.group.add(terrain);

    // Towering mountain peaks all around
    this.group.add(createAlpineMountains(90));

    // Snow-laden pines cascading down the mountainside below the cable car
    for (let i = 0; i < 65; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const z = 54 - (i / 65) * 104;
      const x = side * (6.5 + ((i * 11) % 24));
      const baseH = ((54 - z) / 104) * 34 - 3 + Math.abs(x) * 0.12;
      const tree = createSnowPineTree(0.95 + (i % 4) * 0.25);
      tree.position.set(x, baseH, z);
      this.group.add(tree);
    }

    // Steel lift cables & towering gondola pylons
    const steelMat = new THREE.MeshStandardMaterial({ color: '#39434f', roughness: 0.35, metalness: 0.72 });
    const delta = this.endPos.clone().sub(this.startPos);
    const len = delta.length();
    const mid = this.startPos.clone().add(this.endPos).multiplyScalar(0.5);
    const pitch = Math.atan2(delta.y, -delta.z);

    for (const cx of [-2.4, 2.4]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len + 20, 8), steelMat);
      cable.position.set(cx, mid.y + 2.5, mid.z);
      cable.rotation.x = -(Math.PI / 2 - pitch);
      this.group.add(cable);
    }

    [0.25, 0.58, 0.86].forEach((t) => {
      const p = this.startPos.clone().lerp(this.endPos, t);
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.62, 18, 8), steelMat);
      pylon.position.set(0, p.y - 6.5, p.z);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.42, 0.42), steelMat);
      cross.position.set(0, p.y + 2.5, p.z);
      this.group.add(pylon, cross);
    });

    // Sunlit Summit Station Arch at 2,850m!
    const summit = new THREE.Group();
    summit.position.copy(this.endPos).add(new THREE.Vector3(0, -1.5, -5));
    const bannerTex = createBannerTexture('SUMMIT STATION · 2,850M', 'PREPARE FOR DOWNHILL SKIING');
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 2.5, 0.25),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.38 })
    );
    banner.position.set(0, 5.2, 0);
    summit.add(banner);
    for (const sx of [-5.0, 5.0]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 7.5, 0.5),
        new THREE.MeshStandardMaterial({ color: '#5b3923', roughness: 0.85 })
      );
      post.position.set(sx, 2.5, 0);
      summit.add(post);
    }
    this.group.add(summit);

    // Jhas's Red-and-Gold Panoramic Glass Gondola Cabin!
    this.cabinPivot = new THREE.Group();
    const cabin = this.buildDetailedCabin(true);
    this.cabinPivot.add(cabin);
    this.seatAnchor = new THREE.Group();
    // Seated comfortably on wooden bench (bench top ~ -3.05) with generous roof clearance (-1.35)
    this.seatAnchor.position.set(0, -3.55, -0.22);
    this.cabinPivot.add(this.seatAnchor);
    this.group.add(this.cabinPivot);

    // Oncoming descending gondola cabin for scenic alpine depth
    this.oncomingCabin = this.buildDetailedCabin(false);
    this.group.add(this.oncomingCabin);
  }

  private buildDetailedCabin(openFront: boolean): THREE.Group {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: '#39434f', roughness: 0.3, metalness: 0.78 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#c42735', roughness: 0.28, metalness: 0.22 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#e3bb55', roughness: 0.22, metalness: 0.78 });
    const benchMat = new THREE.MeshStandardMaterial({ color: '#6b4228', roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#d8f0ff',
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.24,
    });

    // Overhead grip & hanger arm attached straight to cable at y = 0
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.55), steelMat);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8), steelMat);
    arm.position.y = -0.68;
    g.add(grip, arm);

    // Spacious panoramic cabin roof & floor (2.3m interior height so Jhas never clips roof!)
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 2.1), redMat);
    roof.position.y = -1.36;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.24, 2.15), redMat);
    floor.position.y = -3.72;
    const lowerWallBack = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.14), redMat);
    lowerWallBack.position.set(0, -3.22, -1.0);
    const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.1, 2.18), goldMat);
    goldStripe.position.y = -3.56;
    g.add(roof, floor, lowerWallBack, goldStripe);

    // Four sleek panoramic corner pillars
    for (const px of [-1.04, 1.04]) {
      for (const pz of [-0.98, 0.98]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.36, 8), steelMat);
        pillar.position.set(px, -2.54, pz);
        g.add(pillar);
      }
    }

    // Wooden interior bench
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.65), benchMat);
    bench.position.set(0, -3.05, -0.35);
    g.add(bench);

    // Side & back glass panes (front left clear for unobstructed view of Jhas!)
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.65), glassMat);
    backGlass.position.set(0, -2.25, -0.98);
    g.add(backGlass);
    if (!openFront) {
      const frontGlass = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.65), glassMat);
      frontGlass.position.set(0, -2.25, 0.98);
      g.add(frontGlass);
    }

    // Outdoor ski rack clipped to side of cabin!
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.75, 0.55), steelMat);
    rack.position.set(1.18, -2.8, 0);
    g.add(rack);

    return g;
  }

  public reset(): void {
    this.progress = 0;
    this.animTime = 0;
  }

  /**
   * Advances the scenic ride; returns true when arrived at the summit!
   */
  public update(dt: number): boolean {
    this.animTime += dt;
    this.progress = Math.min(1, this.progress + dt * 0.105); // ~9.5 seconds of cozy magic

    const pos = this.startPos.clone().lerp(this.endPos, this.progress);
    this.cabinPivot.position.set(2.4, pos.y + 2.5, pos.z);
    // Gentle authentic cable car sway
    this.cabinPivot.rotation.z = Math.sin(this.animTime * 1.45) * 0.045;
    this.cabinPivot.rotation.x = Math.sin(this.animTime * 0.9) * 0.03;

    // Oncoming descending cabin passing by cleanly on the opposite cable!
    const downP = (1.15 - this.progress * 1.25 + 2) % 1;
    const downPos = this.startPos.clone().lerp(this.endPos, downP);
    this.oncomingCabin.position.set(-2.4, downPos.y + 2.5, downPos.z);
    this.oncomingCabin.rotation.z = Math.sin(this.animTime * 1.6 + 2) * 0.05;

    return this.progress >= 1;
  }
}
