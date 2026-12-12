import * as THREE from 'three';

export function createSnowPineTree(scale = 1): THREE.Group {
  const group = new THREE.Group();

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3423', roughness: 0.92 });
  const pineMat = new THREE.MeshStandardMaterial({ color: '#1b4736', roughness: 0.86 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f3f7fc', roughness: 0.72 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.3, 8), trunkMat);
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  group.add(trunk);

  const tiers = [
    { y: 1.8, r: 1.35, h: 1.8 },
    { y: 2.95, r: 1.05, h: 1.6 },
    { y: 3.95, r: 0.72, h: 1.35 },
  ];

  tiers.forEach((tier) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), pineMat);
    cone.position.y = tier.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    // Snow cap perched on top of each pine tier
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * 0.82, tier.h * 0.48, 8),
      snowMat
    );
    cap.position.y = tier.y + tier.h * 0.28;
    group.add(cap);
  });

  group.scale.setScalar(scale);
  return group;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  bgHex = '#2c1f16'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 180;
  const ctx = canvas.getContext('2d')!;

  // Rich alpine cedar wood plaque
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 180);

  // Decorative gold/accent border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 156);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(22, 22, 468, 136);

  // Boutique Title
  ctx.fillStyle = '#fff9ee';
  ctx.font = 'bold 42px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 74);

  // Real brands subtitle
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(line1: string, line2: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 240;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#13372c');
  grad.addColorStop(0.5, '#1b4a3b');
  grad.addColorStop(1, '#13372c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 240);

  ctx.strokeStyle = '#e5c167';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 212);

  ctx.fillStyle = '#fff9ec';
  ctx.font = 'bold 64px "Playfair Display", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(line1, 512, 95);

  ctx.fillStyle = '#f3d27d';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(line2, 512, 168);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSnowman(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f7faff', roughness: 0.65 });
  const coalMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.7 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: '#eb6a24', roughness: 0.6 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: '#c82b3a', roughness: 0.85 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), snowMat);
  b1.position.y = 0.48;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), snowMat);
  b2.position.y = 1.18;
  b2.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), snowMat);
  head.position.y = 1.72;
  head.castShadow = true;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.72, 0.28);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.48;

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 14), coalMat);
  hatBrim.position.y = 1.94;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.28, 14), coalMat);
  hatTop.position.y = 2.08;

  for (const x of [-0.09, 0.09]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), coalMat);
    eye.position.set(x, 1.78, 0.24);
    g.add(eye);
  }
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), coalMat);
    btn.position.set(0, 1.32 - i * 0.14, 0.36);
    g.add(btn);
  }

  g.add(b1, b2, head, nose, scarf, hatBrim, hatTop);
  g.scale.setScalar(scale);
  return g;
}

export function createAlpineMountains(radius = 85): THREE.Group {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: '#7a8ea8', roughness: 0.9, flatShading: true });
  const snowCapMat = new THREE.MeshStandardMaterial({ color: '#f2f7fd', roughness: 0.72, flatShading: true });

  const peakCount = 22;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2;
    const dist = radius + (i % 3) * 14;
    const h = 28 + ((i * 19) % 28);
    const r = 16 + ((i * 7) % 14);
    const peak = new THREE.Group();
    const base = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), rockMat);
    base.position.y = h / 2 - 2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.64, h * 0.58, 6), snowCapMat);
    cap.position.y = h * 0.72 - 2;
    peak.add(base, cap);
    peak.position.set(Math.sin(angle) * dist, 0, Math.cos(angle) * dist);
    peak.rotation.y = i * 0.7;
    group.add(peak);
  }
  return group;
}

export interface SnowfallSystem {
  points: THREE.Points;
  update: (dt: number, anchor?: THREE.Vector3) => void;
}

export function createSnowfall(count = 750, area = 60, height = 30): SnowfallSystem {
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * area;
    positions[i * 3 + 1] = Math.random() * height;
    positions[i * 3 + 2] = (Math.random() - 0.5) * area;
    speeds[i] = 1.4 + Math.random() * 2.2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  // Crisp soft circular snowflake sprite
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 32;
  spriteCanvas.height = 32;
  const ctx = spriteCanvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.55, 'rgba(240,248,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const spriteTex = new THREE.CanvasTexture(spriteCanvas);

  const mat = new THREE.PointsMaterial({
    map: spriteTex,
    size: 0.28,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);

  let t = 0;
  return {
    points,
    update(dt: number, anchor?: THREE.Vector3) {
      t += dt;
      const arr = geo.attributes.position.array as Float32Array;
      const ax = anchor ? anchor.x : 0;
      const ay = anchor ? anchor.y : 0;
      const az = anchor ? anchor.z : 0;
      for (let i = 0; i < count; i++) {
        arr[i * 3 + 1] -= speeds[i] * dt;
        arr[i * 3] += Math.sin(t + i * 0.4) * 0.45 * dt;

        if (arr[i * 3 + 1] < ay - 2) {
          arr[i * 3 + 1] = ay + height;
          arr[i * 3] = ax + (Math.random() - 0.5) * area;
          arr[i * 3 + 2] = az + (Math.random() - 0.5) * area;
        }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

export function createAlpineDog(): { group: THREE.Group; tail: THREE.Mesh } {
  const group = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: '#c48a54', roughness: 0.86 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#f3eadc', roughness: 0.88 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2b1e16', roughness: 0.7 });
  const collarMat = new THREE.MeshStandardMaterial({ color: '#c92a38', roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.48, 6, 12), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.42, 0);
  body.castShadow = true;
  group.add(body);

  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 10), creamMat);
  chest.position.set(0, 0.43, 0.25);
  group.add(chest);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), coatMat);
  head.position.set(0, 0.64, 0.36);
  head.castShadow = true;
  group.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), creamMat);
  snout.scale.set(0.95, 0.8, 1.15);
  snout.position.set(0, 0.59, 0.52);
  group.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), darkMat);
  nose.position.set(0, 0.62, 0.61);
  group.add(nose);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 6), darkMat);
    ear.position.set(s * 0.14, 0.77, 0.32);
    ear.rotation.z = s * -0.25;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), darkMat);
    eye.position.set(s * 0.075, 0.68, 0.51);
    group.add(ear, eye);
  }

  // Festive red collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 14), collarMat);
  collar.rotation.x = Math.PI * 0.38;
  collar.position.set(0, 0.54, 0.26);
  group.add(collar);

  // Legs
  const legPos = [
    [-0.13, 0.18, 0.22],
    [0.13, 0.18, 0.22],
    [-0.13, 0.18, -0.22],
    [0.13, 0.18, -0.22],
  ];
  legPos.forEach(([x, y, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.36, 8), creamMat);
    leg.position.set(x, y, z);
    leg.castShadow = true;
    group.add(leg);
  });

  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.28, 4, 8), creamMat);
  tail.position.set(0, 0.55, -0.38);
  tail.rotation.x = -0.65;
  group.add(tail);

  return { group, tail };
}

export function createFriendlyVillager(coatHex: string, hatHex: string, skinHex = '#d9a482'): THREE.Group {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.78 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.6 });
  const hatMat = new THREE.MeshStandardMaterial({ color: hatHex, roughness: 0.85 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.74, 12), pantsMat);
  legs.position.y = 0.37;
  legs.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.64, 14), coatMat);
  torso.position.y = 1.02;
  torso.castShadow = true;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  head.position.y = 1.48;
  head.castShadow = true;

  const beanie = new THREE.Mesh(
    new THREE.SphereGeometry(0.165, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hatMat
  );
  beanie.position.y = 1.52;
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), new THREE.MeshStandardMaterial({ color: '#f7f7f7' }));
  pom.position.y = 1.71;

  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.46, 8), coatMat);
    arm.position.set(s * 0.24, 1.03, 0);
    arm.rotation.z = s * 0.22;
    g.add(arm);
  }

  g.add(legs, torso, head, beanie, pom);
  return g;
}
