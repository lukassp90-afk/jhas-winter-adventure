import * as THREE from 'three';
import { createSnowPineTree } from './WorldHelpers';

/**
 * Cozy Alpine boutique dressing room turntable stage used in:
 * 1) Character Creator (Sims CAS style)
 * 2) Live 3D Boutique Try-On Preview
 */
export class StudioStage {
  public readonly group: THREE.Group;
  private readonly fairyLights: THREE.Mesh[] = [];
  private animTime = 0;

  constructor() {
    this.group = new THREE.Group();

    // Warm alpine chalet wooden floor positioned cleanly below the raised dais
    const floorMat = new THREE.MeshStandardMaterial({ color: '#5c3c28', roughness: 0.78 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.14;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Sculpted circular boutique turntable dais with gold rim (top surface cleanly at y = 0)
    const daisMat = new THREE.MeshStandardMaterial({ color: '#f3ece1', roughness: 0.55 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#d8b45a', metalness: 0.78, roughness: 0.24 });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.28, 0.14, 36), daisMat);
    dais.position.y = -0.07;
    dais.receiveShadow = true;
    this.group.add(dais);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.032, 10, 44), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.015;
    this.group.add(rim);

    // Curved cozy timber chalet backdrop wall with frosted snowy window panes
    const wallMat = new THREE.MeshStandardMaterial({ color: '#2b473b', roughness: 0.85, side: THREE.BackSide });
    const backWall = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 6.2, 32, 1, true, Math.PI * 0.4, Math.PI * 1.2),
      wallMat
    );
    backWall.position.y = 3.0;
    this.group.add(backWall);

    // Tall frosty chalet window revealing blue snowy twilight behind Jhas
    const winFrameMat = new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a8d3f7',
      emissive: '#64a3db',
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const winPanel = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.0), glassMat);
    winPanel.position.set(0, 2.2, -5.6);
    this.group.add(winPanel);

    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.0, 0.1), winFrameMat);
    mullionV.position.set(0, 2.2, -5.54);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.1), winFrameMat);
    mullionH.position.set(0, 2.2, -5.54);
    this.group.add(mullionV, mullionH);

    // Decorative mini Alpine Christmas trees & wrapped gifts framing the boutique!
    const tLeft = createSnowPineTree(0.75);
    tLeft.position.set(-2.5, 0, -2.8);
    const tRight = createSnowPineTree(0.68);
    tRight.position.set(2.55, 0, -2.5);
    this.group.add(tLeft, tRight);

    // Draped golden fairy lights overhead!
    const lightHexes = ['#ffe184', '#fff4cc', '#ffba5c'];
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = -3.6 + t * 7.2;
      const sag = Math.sin(t * Math.PI) * 0.65;
      const hex = lightHexes[i % lightHexes.length];
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 8),
        new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.1 })
      );
      bulb.position.set(x, 3.6 - sag, -3.4);
      this.group.add(bulb);
      this.fairyLights.push(bulb);
    }

    // Warm boutique wrapped gifts
    const giftColors = ['#c92d3d', '#1c5c43', '#d8ae4e'];
    [
      [-1.7, 0.22, -1.65, 0.44],
      [1.75, 0.18, -1.5, 0.36],
      [-2.1, 0.16, -1.25, 0.32],
    ].forEach(([x, y, z, s], i) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(s, s, s),
        new THREE.MeshStandardMaterial({ color: giftColors[i], roughness: 0.45 })
      );
      box.position.set(x, y, z);
      box.rotation.y = i * 0.65;
      box.castShadow = true;
      this.group.add(box);
    });

    // Soft warm studio portrait beauty key-light so Jhas's face glows evenly in CAS & Boutique Try-On
    const beautyLight = new THREE.PointLight('#fff1e0', 1.35, 6.5, 1.4);
    beautyLight.position.set(0.35, 1.62, 1.85);
    this.group.add(beautyLight);
  }

  public update(dt: number): void {
    this.animTime += dt;
    this.fairyLights.forEach((b, i) => {
      (b.material as THREE.MeshStandardMaterial).emissiveIntensity =
        0.7 + Math.sin(this.animTime * 2.8 + i * 0.7) * 0.4;
    });
  }
}
