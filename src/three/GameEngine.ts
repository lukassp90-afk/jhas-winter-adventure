import * as THREE from 'three';
import { findBoots, findSkis } from '../data/catalog';
import type {
  AppearanceConfig,
  GamePhase,
  PoseId,
  ShopId,
  SkiGearSelection,
  SkiLiveTelemetry,
  SkiRunStats,
} from '../types/game';
import { CableCarWorld } from './CableCarWorld';
import { JhasCharacter } from './JhasCharacter';
import { SkiSlopeWorld } from './SkiSlopeWorld';
import { StudioStage } from './StudioStage';
import { VillageWorld, type VillageHotspot } from './VillageWorld';
import { createSnowfall, type SnowfallSystem } from './WorldHelpers';

export interface GameEngineCallbacks {
  onHotspotReached: (hotspotId: VillageHotspot['id']) => void;
  onNearHotspotChange: (hotspot: { id: VillageHotspot['id']; label: string } | null) => void;
  onCableCarProgress: (progress: number) => void;
  onCableCarArrived: () => void;
  onSkiTelemetry: (telemetry: SkiLiveTelemetry) => void;
  onSkiFinished: (stats: SkiRunStats) => void;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly callbacks: GameEngineCallbacks;

  private readonly ambientLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.PointLight;

  private readonly jhas: JhasCharacter;
  private readonly studioStage: StudioStage;
  private readonly villageWorld: VillageWorld;
  private readonly cableCarWorld: CableCarWorld;
  private readonly skiSlopeWorld: SkiSlopeWorld;
  private readonly snowfall: SnowfallSystem;

  // Sims-style ground click walk target ring & waypoint queue
  private readonly walkTargetRing: THREE.Mesh;
  private walkWaypoints: THREE.Vector3[] = [];
  private pendingHotspotId: VillageHotspot['id'] | null = null;

  private phase: GamePhase = 'title';
  private shopPreviewActive = false;
  private activeShopId: ShopId | null = null;
  private photoModeActive = false;

  // Player village kinematics
  private villagePlayerPos = new THREE.Vector3(0, 0, 6.2);
  private villagePlayerRotY = Math.PI; // facing north toward Christmas tree & shops
  private lastNearHotspotId: string | null = null;

  // Camera orbit controls
  private studioYaw = 0.25;
  private studioZoom = 1;
  private studioFaceZoom = false;
  private villageCamYaw = 0;
  private isDragging = false;
  private dragMoved = false;
  private pointerDownPos = { x: 0, y: 0 };
  private lastPointer = { x: 0, y: 0 };

  // Input state (Keyboard + Mobile Touch Controls)
  private readonly keys = new Set<string>();
  private touchJoystick = { x: 0, y: 0 };
  private touchSkiSteer = 0;
  private touchSkiJumpQueued = false;
  private skiJumpQueued = false;

  private appearance: AppearanceConfig;
  private gear: SkiGearSelection;

  private rafId = 0;
  private lastTime = 0;
  private telemetryTick = 0;
  private disposed = false;

  private readonly raycaster = new THREE.Raycaster();

  constructor(
    container: HTMLElement,
    initialAppearance: AppearanceConfig,
    initialGear: SkiGearSelection,
    callbacks: GameEngineCallbacks
  ) {
    this.container = container;
    this.appearance = { ...initialAppearance };
    this.gear = { ...initialGear };
    this.callbacks = callbacks;

    // Renderer with crisp mobile-friendly DPR cap & preserveDrawingBuffer for Postcards
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8dff5');
    this.scene.fog = new THREE.Fog('#c8dff5', 38, 128);

    this.camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      260
    );

    // Cozy Alpine Lighting Rig
    this.ambientLight = new THREE.HemisphereLight('#f2f7ff', '#6c7c8f', 1.15);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight('#fff5e0', 1.65);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.PointLight('#ffe8cc', 1.5, 16);
    this.fillLight.position.set(-2.0, 2.1, 2.8);
    this.scene.add(this.fillLight);

    // Subtle soft alpine rim light to sculpt cheekbones, hair strands, and jacket contours!
    const rimLight = new THREE.PointLight('#d8ebff', 1.35, 14);
    rimLight.position.set(2.2, 2.3, -2.2);
    this.scene.add(rimLight);

    // Instantiate Jhas + 4 3D Worlds + Snowfall
    this.jhas = new JhasCharacter(this.appearance, this.gear);
    this.scene.add(this.jhas.root);

    this.studioStage = new StudioStage();
    this.villageWorld = new VillageWorld();
    this.cableCarWorld = new CableCarWorld();
    this.skiSlopeWorld = new SkiSlopeWorld();
    this.scene.add(
      this.studioStage.group,
      this.villageWorld.group,
      this.cableCarWorld.group,
      this.skiSlopeWorld.group
    );

    this.snowfall = createSnowfall(650, 56, 26);
    this.scene.add(this.snowfall.points);

    // Sims-style green click-to-walk target ring
    this.walkTargetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.46, 24),
      new THREE.MeshBasicMaterial({
        color: '#3ef06e',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.walkTargetRing.rotation.x = -Math.PI / 2;
    this.walkTargetRing.position.y = 0.05;
    this.walkTargetRing.visible = false;
    this.scene.add(this.walkTargetRing);

    this.bindEvents();
    this.applySceneVisibility();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    this.keys.add(code);
    if ((code === 'Space' || code === 'ArrowUp' || code === 'KeyW') && this.phase === 'skiing') {
      if (code === 'Space') {
        e.preventDefault();
        this.skiJumpQueued = true;
      }
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      if (this.phase === 'village' || this.phase === 'skiing') {
        e.preventDefault();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.isDragging = true;
    this.dragMoved = false;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };

    if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) > 8) {
      this.dragMoved = true;
    }

    if (
      this.phase === 'title' ||
      this.phase === 'creator' ||
      this.shopPreviewActive ||
      this.photoModeActive ||
      this.phase === 'lodge'
    ) {
      this.studioYaw += dx * 0.011;
      void dy;
    } else if (this.phase === 'village') {
      this.villageCamYaw -= dx * 0.008;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    // Tap/click to walk or click directly on a boutique/NPC/cable car in the Village!
    if (!this.dragMoved && this.phase === 'village' && !this.shopPreviewActive && !this.photoModeActive) {
      this.handleVillageTap(e.clientX, e.clientY);
    }
  };

  private handleVillageTap(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);

    // 1. Check if the user tapped a boutique, café, cable car, dog, or villager!
    const hits = this.raycaster.intersectObjects(this.villageWorld.clickableMeshes, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && !obj.userData?.hotspotId) {
        obj = obj.parent;
      }
      const hotspotId = obj?.userData?.hotspotId as VillageHotspot['id'] | undefined;
      if (hotspotId) {
        this.walkToHotspot(hotspotId);
        return;
      }
    }

    // 2. Otherwise check walkable snow ground for Sims-style click-to-walk!
    const groundHits = this.raycaster.intersectObjects(this.villageWorld.group.children, false);
    const hit = groundHits.find((h) => h.object.userData?.isWalkableGround);
    if (hit) {
      const target = hit.point.clone();
      target.y = 0;
      this.villageWorld.clampPlayerPosition(target);
      this.walkWaypoints = [target];
      this.pendingHotspotId = null;
      this.walkTargetRing.position.set(target.x, 0.06, target.z);
      this.walkTargetRing.visible = true;
    }
  }

  public walkToHotspot(hotspotId: VillageHotspot['id']): void {
    const spot = this.villageWorld.hotspots.find((h) => h.id === hotspotId);
    if (!spot) return;
    // If already right next to it, open immediately!
    if (this.villagePlayerPos.distanceTo(spot.standPoint) < 2.2) {
      this.walkWaypoints = [];
      this.walkTargetRing.visible = false;
      this.pendingHotspotId = null;
      this.callbacks.onHotspotReached(hotspotId);
      return;
    }

    // Build guaranteed obstacle-free route via the open village snow avenues!
    const waypoints: THREE.Vector3[] = [];
    const cur = this.villagePlayerPos;
    const dst = spot.standPoint;

    if (cur.distanceTo(dst) > 4.5) {
      const southLaneZ = 4.8;
      const northLaneZ = -6.8;
      const curIsNorth = cur.z < -2.6;
      const dstIsNorth = dst.z < -2.6;
      // Pick the open corridor on Jhas's current side of the central Christmas tree (tree sits at x in [-2.1, 2.1])
      const laneX = cur.x < 0 ? -4.8 : 4.8;

      // Step cleanly out from any storefront into the horizontal lane first
      const curLaneZ = curIsNorth ? northLaneZ : southLaneZ;
      waypoints.push(new THREE.Vector3(laneX, 0, curLaneZ));

      if (curIsNorth !== dstIsNorth) {
        // Walk vertically along the clear side lane past the tree, never diagonally across the tree!
        const dstLaneZ = dstIsNorth ? northLaneZ : southLaneZ;
        waypoints.push(new THREE.Vector3(laneX, 0, dstLaneZ));
      }

      // If destination is near the northern promenade (Cable Car) or opposite side, stop at the open central hub
      if (Math.sign(laneX) !== Math.sign(dst.x) || Math.abs(dst.x) < 2.2) {
        waypoints.push(new THREE.Vector3(0, 0, dstIsNorth ? northLaneZ : southLaneZ));
      }
    }
    waypoints.push(dst.clone());

    this.walkWaypoints = waypoints;
    this.pendingHotspotId = hotspotId;
    this.walkTargetRing.position.set(dst.x, 0.06, dst.z);
    this.walkTargetRing.visible = true;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    this.walkWaypoints = [];
    this.pendingHotspotId = null;
    this.walkTargetRing.visible = false;

    if (phase === 'creator' || phase === 'title') {
      this.studioYaw = 0.22;
      this.studioZoom = 1;
      this.jhas.root.parent?.remove(this.jhas.root);
      this.scene.add(this.jhas.root);
      this.jhas.root.position.set(0, 0, 0);
      this.jhas.root.rotation.set(0, 0, 0);
      this.jhas.setPlumbobVisible(phase === 'creator');
      this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown: false, skisAttached: false });
    } else if (phase === 'village') {
      this.jhas.root.parent?.remove(this.jhas.root);
      this.scene.add(this.jhas.root);
      this.jhas.root.position.copy(this.villagePlayerPos);
      this.jhas.root.rotation.set(0, this.villagePlayerRotY, 0);
      this.jhas.setPlumbobVisible(true);
      this.jhas.setPose('idle');
      this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown: false, skisAttached: false });
    } else if (phase === 'cablecar') {
      this.cableCarWorld.reset();
      this.jhas.root.parent?.remove(this.jhas.root);
      this.cableCarWorld.seatAnchor.add(this.jhas.root);
      this.jhas.root.position.set(0, 0, 0);
      this.jhas.root.rotation.set(0, 0, 0);
      this.jhas.setPlumbobVisible(false);
      this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown: false, skisAttached: false });
    } else if (phase === 'skiing') {
      const ski = findSkis(this.gear.skisId);
      const boots = findBoots(this.gear.bootsId);
      const speedStat = ((ski?.stats?.speed ?? 4) + (boots?.stats?.speed ?? 4)) / 2;
      const carveStat = ((ski?.stats?.carve ?? 4) + (boots?.stats?.carve ?? 4)) / 2;
      this.skiSlopeWorld.reset({ speed: speedStat, carve: carveStat });

      this.jhas.root.parent?.remove(this.jhas.root);
      this.scene.add(this.jhas.root);
      this.jhas.root.position.copy(this.skiSlopeWorld.playerPos);
      this.jhas.root.rotation.set(0, Math.PI, 0); // facing downhill along -Z!
      this.jhas.setPlumbobVisible(false);
      // Snap ski goggles down over eyes & clip into skis automatically for the mountain run!
      this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown: true, skisAttached: true });
    } else if (phase === 'lodge') {
      this.studioYaw = 0.25;
      this.jhas.root.parent?.remove(this.jhas.root);
      this.scene.add(this.jhas.root);
      this.jhas.root.position.copy(this.skiSlopeWorld.finishLodgeAnchor);
      this.jhas.root.rotation.set(0, 0, 0); // facing forward toward camera with lodge behind her!
      this.jhas.setPlumbobVisible(false);
      this.jhas.setPose('celebrate');
      this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown: false, skisAttached: false });
    }

    this.applySceneVisibility();
  }

  public setShopPreview(shopId: ShopId | null): void {
    this.activeShopId = shopId;
    this.shopPreviewActive = Boolean(shopId);
    if (shopId) {
      this.studioYaw = shopId === 'glacier-lab' ? 0.42 : 0.22;
      this.jhas.root.parent?.remove(this.jhas.root);
      this.scene.add(this.jhas.root);
      this.jhas.root.position.set(0, 0, 0);
      this.jhas.root.rotation.set(0, 0, 0);
      this.jhas.setPlumbobVisible(false);
      this.jhas.updateConfig(this.appearance, this.gear, {
        gogglesDown: shopId === 'peak-optics',
        skisAttached: shopId === 'glacier-lab',
      });
    } else if (this.phase === 'village') {
      this.jhas.root.position.copy(this.villagePlayerPos);
      this.jhas.root.rotation.set(0, this.villagePlayerRotY, 0);
      this.jhas.setPlumbobVisible(true);
      this.jhas.updateConfig(this.appearance, this.gear, {
        gogglesDown: false,
        skisAttached: false,
      });
    }
    this.applySceneVisibility();
  }

  public setPhotoMode(active: boolean): void {
    this.photoModeActive = active;
    if (active) {
      this.jhas.setPlumbobVisible(false);
      this.studioYaw = 0.15;
    } else {
      this.jhas.setPlumbobVisible(this.phase === 'creator' || (this.phase === 'village' && !this.shopPreviewActive));
      this.jhas.setPose(this.phase === 'lodge' ? 'celebrate' : 'idle');
    }
  }

  public setPose(pose: PoseId): void {
    this.jhas.setPose(pose);
  }

  public triggerSip(cupColor: string, liquidColor: string, isGlass?: boolean): void {
    this.jhas.triggerSipDrink(cupColor, liquidColor, isGlass);
  }

  public updateAppearanceAndGear(
    appearance: AppearanceConfig,
    gear: SkiGearSelection,
    triggerTwirl = false
  ): void {
    this.appearance = { ...appearance };
    this.gear = { ...gear };
    const gogglesDown = this.activeShopId === 'peak-optics' || this.phase === 'skiing';
    const skisAttached = this.activeShopId === 'glacier-lab' || this.phase === 'skiing';
    this.jhas.updateConfig(this.appearance, this.gear, { gogglesDown, skisAttached, triggerTwirl });
  }

  public updateMood(mood: number, warmth: number): void {
    this.jhas.setMoodColor(mood, warmth);
  }

  public setTouchJoystick(x: number, y: number): void {
    this.touchJoystick = { x, y };
    if (Math.hypot(x, y) > 0.12) {
      this.walkWaypoints = [];
      this.pendingHotspotId = null;
      this.walkTargetRing.visible = false;
    }
  }

  public setTouchSkiSteer(steer: number): void {
    this.touchSkiSteer = steer;
  }

  public queueSkiJump(): void {
    this.touchSkiJumpQueued = true;
  }

  public skipCableCar(): void {
    if (this.phase === 'cablecar') {
      this.callbacks.onCableCarArrived();
    }
  }

  public rotateStudioBy(deltaRad: number): void {
    this.studioYaw += deltaRad;
  }

  public setStudioFaceZoom(zoomed: boolean): void {
    this.studioFaceZoom = zoomed;
    if (zoomed) {
      this.studioYaw = 0.08;
    }
  }

  public captureSnapshot(): string {
    const prevPlumbob = this.phase === 'village' || this.phase === 'creator';
    this.jhas.setPlumbobVisible(false);
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    if (prevPlumbob && !this.photoModeActive && !this.shopPreviewActive) {
      this.jhas.setPlumbobVisible(true);
    }
    return dataUrl;
  }

  private applySceneVisibility(): void {
    const inStudio = this.phase === 'title' || this.phase === 'creator' || this.shopPreviewActive;
    this.studioStage.group.visible = inStudio;
    this.villageWorld.group.visible = !inStudio && this.phase === 'village';
    this.cableCarWorld.group.visible = this.phase === 'cablecar';
    this.skiSlopeWorld.group.visible = this.phase === 'skiing' || this.phase === 'lodge';

    if (inStudio) {
      this.scene.background = new THREE.Color('#1d342b');
      this.scene.fog = new THREE.Fog('#1d342b', 10, 26);
      this.fillLight.intensity = 2.05;
    } else if (this.phase === 'village') {
      this.scene.background = new THREE.Color('#bfdcf5');
      this.scene.fog = new THREE.Fog('#c8e0f5', 32, 92);
      this.fillLight.intensity = 0.6;
    } else if (this.phase === 'cablecar') {
      this.scene.background = new THREE.Color('#a8d3f7');
      this.scene.fog = new THREE.Fog('#c3e0f9', 42, 145);
      this.fillLight.intensity = 0.5;
    } else {
      // Crisp sunlit alpine sky for skiing & golden twilight cozy vibe at lodge
      const sky = this.phase === 'lodge' ? '#8eb8e0' : '#a8d7fa';
      this.scene.background = new THREE.Color(sky);
      this.scene.fog = new THREE.Fog(sky, 48, 175);
      this.fillLight.intensity = 0.7;
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const inStudio = this.phase === 'title' || this.phase === 'creator' || this.shopPreviewActive;

    if (inStudio) {
      this.studioStage.update(dt);
      if (this.phase === 'title' && !this.isDragging) {
        this.studioYaw += dt * 0.35;
      }
      this.jhas.update(dt, { mode: 'studio' });
      this.updateStudioCamera();
      this.snowfall.update(dt, new THREE.Vector3(0, 0, -4));
    } else if (this.phase === 'village') {
      this.villageWorld.update(dt);
      const speed = this.updateVillageMovement(dt);
      this.jhas.update(dt, { mode: 'village', speed });
      this.updateVillageCamera();
      this.snowfall.update(dt, this.villagePlayerPos);
    } else if (this.phase === 'cablecar') {
      const arrived = this.cableCarWorld.update(dt);
      this.jhas.update(dt, { mode: 'cablecar' });
      this.callbacks.onCableCarProgress(this.cableCarWorld.progress);

      const cabinWorld = this.cableCarWorld.cabinPivot.position.clone().add(new THREE.Vector3(0, -2.2, 0));
      const camOffset = new THREE.Vector3(
        5.8 * Math.cos(this.cableCarWorld.progress * 0.6),
        0.7,
        6.8
      );
      this.camera.position.lerp(cabinWorld.clone().add(camOffset), Math.min(1, dt * 4));
      this.camera.lookAt(cabinWorld);
      this.snowfall.update(dt, cabinWorld);

      if (arrived) {
        this.callbacks.onCableCarArrived();
      }
    } else if (this.phase === 'skiing') {
      const left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? -1 : 0;
      const right = this.keys.has('ArrowRight') || this.keys.has('KeyD') ? 1 : 0;
      const steer = THREE.MathUtils.clamp(left + right + this.touchSkiSteer, -1, 1);
      const tuck = this.keys.has('ArrowUp') || this.keys.has('KeyW');
      const brake = this.keys.has('ArrowDown') || this.keys.has('KeyS');
      const jumpPressed = this.skiJumpQueued || this.touchSkiJumpQueued;
      this.skiJumpQueued = false;
      this.touchSkiJumpQueued = false;

      const { telemetry, finishedStats } = this.skiSlopeWorld.update(dt, {
        steer,
        tuck,
        brake,
        jumpPressed,
      });

      this.jhas.root.position.copy(this.skiSlopeWorld.playerPos);
      this.jhas.update(dt, {
        mode: 'skiing',
        carveAngle: this.skiSlopeWorld.carveAngle,
        airborne: this.skiSlopeWorld.airborne,
        trickSpin: this.skiSlopeWorld.trickSpin,
      });

      // Dynamic alpine chase camera trailing smoothly behind Jhas!
      const p = this.skiSlopeWorld.playerPos;
      const desiredCam = new THREE.Vector3(p.x - this.skiSlopeWorld.carveAngle * 1.4, p.y + 4.2, p.z + 8.4);
      this.camera.position.lerp(desiredCam, Math.min(1, dt * 7.5));
      this.camera.lookAt(p.x, p.y + 1.0, p.z - 14);

      this.sunLight.position.set(p.x + 18, p.y + 32, p.z + 12);
      this.sunLight.target.position.copy(p);
      this.snowfall.update(dt, p);

      this.telemetryTick += dt;
      if (this.telemetryTick >= 0.06 || finishedStats) {
        this.telemetryTick = 0;
        this.callbacks.onSkiTelemetry(telemetry);
      }
      if (finishedStats) {
        this.callbacks.onSkiFinished(finishedStats);
      }
    } else if (this.phase === 'lodge') {
      this.skiSlopeWorld.update(dt, { steer: 0, tuck: false, brake: false, jumpPressed: false });
      this.jhas.update(dt, { mode: 'lodge' });
      if (!this.isDragging) this.studioYaw += dt * 0.28;
      const anchor = this.skiSlopeWorld.finishLodgeAnchor;
      const radius = this.camera.aspect < 0.9 ? 5.6 : 4.5;
      const desired = new THREE.Vector3(
        anchor.x + Math.sin(this.studioYaw) * radius,
        anchor.y + 2.0,
        anchor.z + Math.cos(this.studioYaw) * radius
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 4));
      this.camera.lookAt(anchor.x, anchor.y + 1.15, anchor.z);
      this.snowfall.update(dt, anchor);
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateStudioCamera(): void {
    const isMobilePortrait = this.camera.aspect < 0.95;
    const isClose =
      this.activeShopId === 'peak-optics' || (this.phase === 'creator' && this.studioFaceZoom);

    const dist = (isClose ? (isMobilePortrait ? 1.55 : 1.08) : isMobilePortrait ? 4.45 : 3.15) * this.studioZoom;
    const targetY = isClose ? 1.5 : isMobilePortrait ? 0.5 : 0.88;
    const camY = isClose ? 1.54 : isMobilePortrait ? 1.55 : 1.28;

    // On desktop, shift lookAt slightly right so Jhas frames cleanly on the left side next to the side drawer!
    const sideShift =
      !isMobilePortrait && (this.phase === 'creator' || this.shopPreviewActive) && !this.photoModeActive
        ? isClose
          ? 0.24
          : 0.62
        : 0;

    const camX = Math.sin(this.studioYaw) * dist + sideShift * Math.cos(this.studioYaw);
    const camZ = Math.cos(this.studioYaw) * dist - sideShift * Math.sin(this.studioYaw);

    this.camera.position.lerp(new THREE.Vector3(camX, camY, camZ), 0.16);
    this.camera.lookAt(sideShift * 0.85, targetY, 0);
  }

  private updateVillageMovement(dt: number): number {
    if (this.photoModeActive || this.shopPreviewActive) return 0;

    let moveX = 0;
    let moveZ = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    moveX += this.touchJoystick.x;
    moveZ += this.touchJoystick.y;

    let speed = 0;
    const moveSpeed = 7.4;

    if (Math.hypot(moveX, moveZ) > 0.1) {
      // Cancel click-to-walk when player uses manual keys or joystick
      this.walkWaypoints = [];
      this.pendingHotspotId = null;
      this.walkTargetRing.visible = false;

      const len = Math.hypot(moveX, moveZ);
      const nx = moveX / Math.max(1, len);
      const nz = moveZ / Math.max(1, len);

      // Move relative to current camera yaw
      const sinY = Math.sin(this.villageCamYaw);
      const cosY = Math.cos(this.villageCamYaw);
      const wx = nx * cosY + nz * sinY;
      const wz = -nx * sinY + nz * cosY;

      this.villagePlayerPos.x += wx * moveSpeed * dt;
      this.villagePlayerPos.z += wz * moveSpeed * dt;
      this.villageWorld.clampPlayerPosition(this.villagePlayerPos);
      this.villagePlayerRotY = Math.atan2(wx, wz);
      speed = moveSpeed;
    } else if (this.walkWaypoints.length > 0) {
      const nextWaypoint = this.walkWaypoints[0];
      const toTarget = nextWaypoint.clone().sub(this.villagePlayerPos);
      toTarget.y = 0;
      const dist = toTarget.length();
      if (dist < 0.45) {
        this.walkWaypoints.shift();
        if (this.walkWaypoints.length === 0) {
          this.walkTargetRing.visible = false;
          if (this.pendingHotspotId) {
            const hitId = this.pendingHotspotId;
            this.pendingHotspotId = null;
            this.callbacks.onHotspotReached(hitId);
            // CRITICAL: return immediately so shop/cablecar position set by callback is NEVER overwritten!
            return 0;
          }
        }
      } else {
        toTarget.normalize();
        this.villagePlayerPos.addScaledVector(toTarget, Math.min(dist, moveSpeed * dt));
        this.villageWorld.clampPlayerPosition(this.villagePlayerPos);
        this.villagePlayerRotY = Math.atan2(toTarget.x, toTarget.z);
        speed = moveSpeed;
      }
    }

    // Only sync village position if still actively in village mode (not switched into boutique preview!)
    if (this.shopPreviewActive || this.phase !== 'village') return 0;

    this.jhas.root.position.copy(this.villagePlayerPos);
    // Smooth angular interpolation
    let diff = this.villagePlayerRotY - this.jhas.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.jhas.root.rotation.y += diff * Math.min(1, dt * 12);

    // Check proximity to village hotspots for floating prompt pill!
    let closest: VillageHotspot | null = null;
    let bestDist = Infinity;
    for (const h of this.villageWorld.hotspots) {
      const d = this.villagePlayerPos.distanceTo(h.standPoint);
      if (d <= h.radius && d < bestDist) {
        bestDist = d;
        closest = h;
      }
    }
    const nextId = closest ? closest.id : null;
    if (nextId !== this.lastNearHotspotId) {
      this.lastNearHotspotId = nextId;
      this.callbacks.onNearHotspotChange(closest ? { id: closest.id, label: closest.label } : null);
    }

    return speed;
  }

  private updateVillageCamera(): void {
    const p = this.villagePlayerPos;
    if (this.photoModeActive) {
      const r = 3.6;
      const desired = new THREE.Vector3(
        p.x + Math.sin(this.studioYaw) * r,
        p.y + 1.55,
        p.z + Math.cos(this.studioYaw) * r
      );
      this.camera.position.lerp(desired, 0.15);
      this.camera.lookAt(p.x, p.y + 1.05, p.z);
      return;
    }

    const isPortrait = this.camera.aspect < 0.9;
    const dist = isPortrait ? 14.5 : 13.0;
    const height = isPortrait ? 10.2 : 8.5;
    const desired = new THREE.Vector3(
      p.x + Math.sin(this.villageCamYaw) * dist,
      p.y + height,
      p.z + Math.cos(this.villageCamYaw) * dist
    );
    this.camera.position.lerp(desired, 0.1);
    this.camera.lookAt(p.x, p.y + 1.75, p.z - 1.5);
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
