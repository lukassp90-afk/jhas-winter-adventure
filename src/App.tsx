import { useCallback, useEffect, useRef, useState } from 'react';
import { FastForward, Mountain, Sparkles } from 'lucide-react';
import { soundEngine } from './audio/SoundEngine';
import { BoutiqueModal } from './components/BoutiqueModal';
import { CharacterCreatorPanel } from './components/CharacterCreatorPanel';
import { GiftRevealModal } from './components/GiftRevealModal';
import { MusicBar } from './components/MusicBar';
import { PostcardModal } from './components/PostcardModal';
import { SkiHud } from './components/SkiHud';
import { VillageHud } from './components/VillageHud';
import {
  DEFAULT_APPEARANCE,
  EMPTY_SKI_GEAR,
  NPC_LINES,
  SKI_BOOTS,
  SKI_GOGGLES,
  SKI_HELMETS,
  SKI_JACKETS,
  SKI_MODELS,
  SKI_PANTS,
  STARTING_SIMOLEONS,
} from './data/catalog';
import { GameEngine } from './three/GameEngine';
import type { VillageHotspot } from './three/VillageWorld';
import type {
  AppearanceConfig,
  CafeItem,
  CatalogItemBase,
  FloatingFeedback,
  GamePhase,
  MusicStation,
  PoseId,
  ShopId,
  SkiGearSelection,
  SkiLiveTelemetry,
  SkiRunStats,
} from './types/game';

const INITIAL_TELEMETRY: SkiLiveTelemetry = {
  speedKmh: 0,
  score: 0,
  combo: 1,
  distanceRemaining: 1280,
  progress: 0,
  callout: null,
  calloutId: 0,
  airborne: false,
};

export function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [appearance, setAppearance] = useState<AppearanceConfig>(DEFAULT_APPEARANCE);
  const [gear, setGear] = useState<SkiGearSelection>(EMPTY_SKI_GEAR);
  const [ownedIds, setOwnedIds] = useState<Set<string>>(() => new Set());
  const [simoleons, setSimoleons] = useState<number>(STARTING_SIMOLEONS);
  const [mood, setMood] = useState<number>(86);
  const [warmth, setWarmth] = useState<number>(82);

  const [activeShop, setActiveShop] = useState<ShopId | null>(null);
  const [nearHotspot, setNearHotspot] = useState<{
    id: VillageHotspot['id'];
    label: string;
  } | null>(null);
  const [speechToast, setSpeechToast] = useState<string | null>(null);
  const [feedbacks, setFeedbacks] = useState<FloatingFeedback[]>([]);
  const [gearCheckModalOpen, setGearCheckModalOpen] = useState(false);

  const [photoModeOpen, setPhotoModeOpen] = useState(false);
  const [faceZoom, setFaceZoom] = useState(false);
  const [musicStation, setMusicStation] = useState<MusicStation>('latin-alpine');
  const [sfxEnabled, setSfxEnabled] = useState(true);

  const [cableCarProgress, setCableCarProgress] = useState(0);
  const [skiTelemetry, setSkiTelemetry] = useState<SkiLiveTelemetry>(INITIAL_TELEMETRY);
  const [skiStats, setSkiStats] = useState<SkiRunStats | null>(null);

  // Refs for stable callbacks from GameEngine
  const gearRef = useRef(gear);
  gearRef.current = gear;
  const appearanceRef = useRef(appearance);
  appearanceRef.current = appearance;
  const feedbackSeq = useRef(1);
  const toastTimer = useRef<number | null>(null);

  const pushFeedback = useCallback((text: string, tone: FloatingFeedback['tone']) => {
    const id = feedbackSeq.current++;
    setFeedbacks((prev) => [...prev.slice(-3), { id, text, tone }]);
    window.setTimeout(() => {
      setFeedbacks((prev) => prev.filter((item) => item.id !== id));
    }, 1850);
  }, []);

  const showToast = useCallback((text: string, durationMs = 3600) => {
    setSpeechToast(text);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setSpeechToast(null), durationMs);
  }, []);

  const handleOpenHotspot = useCallback(
    (hotspotId: VillageHotspot['id']) => {
      if (
        hotspotId === 'alpine-couture' ||
        hotspotId === 'peak-optics' ||
        hotspotId === 'glacier-lab' ||
        hotspotId === 'cafe'
      ) {
        soundEngine.playSimlishGreeting();
        setActiveShop(hotspotId);
        engineRef.current?.setShopPreview(hotspotId);
        return;
      }

      if (hotspotId === 'dog') {
        soundEngine.playSimlishGreeting();
        setMood((m) => Math.min(100, m + 16));
        pushFeedback('+16 Mood 🐶', 'mood');
        showToast('🐶 Alpine Pup: "Woof! *Happy snowy tail wags!*"');
        return;
      }

      if (hotspotId === 'npc-1' || hotspotId === 'npc-2') {
        soundEngine.playSimlishGreeting();
        const line = NPC_LINES[Math.floor(Math.random() * NPC_LINES.length)];
        setMood((m) => Math.min(100, m + 8));
        pushFeedback('Sul sul! +8 Mood', 'simlish');
        showToast(`💬 ${line}`);
        return;
      }

      if (hotspotId === 'cablecar') {
        const g = gearRef.current;
        const missingClothes = !g.jacketId || !g.pantsId;
        const missingOptics = !g.helmetId || !g.gogglesId;
        const missingSkis = !g.skisId || !g.bootsId;
        if (missingClothes || missingOptics || missingSkis) {
          soundEngine.playClick();
          setGearCheckModalOpen(true);
        } else {
          soundEngine.playPurchase();
          setPhase('cablecar');
          engineRef.current?.setPhase('cablecar');
        }
      }
    },
    [pushFeedback, showToast]
  );

  // Mount Three.js GameEngine once cleanly
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new GameEngine(host, DEFAULT_APPEARANCE, EMPTY_SKI_GEAR, {
      onHotspotReached: handleOpenHotspot,
      onNearHotspotChange: setNearHotspot,
      onCableCarProgress: setCableCarProgress,
      onCableCarArrived: () => {
        soundEngine.playPurchase();
        setPhase('skiing');
        engine.setPhase('skiing');
      },
      onSkiTelemetry: setSkiTelemetry,
      onSkiFinished: (stats) => {
        setSkiStats(stats);
        setPhase('lodge');
        engine.setPhase('lodge');
      },
    });
    engineRef.current = engine;

    return () => {
      soundEngine.stopSkiWind();
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleOpenHotspot]);

  // Cozy Sims-style alpine chill tick while walking around the winter village!
  useEffect(() => {
    if (phase !== 'village' || activeShop || photoModeOpen) return;
    const id = window.setInterval(() => {
      const jacketWarmth = gearRef.current.jacketId ? 0.55 : 1.4;
      setWarmth((w) => Math.max(25, w - jacketWarmth));
    }, 3500);
    return () => window.clearInterval(id);
  }, [phase, activeShop, photoModeOpen]);

  // Sync Plumbob color with Sims Mood & Warmth
  useEffect(() => {
    engineRef.current?.updateMood(mood, warmth);
  }, [mood, warmth]);

  const handleStartAdventure = () => {
    soundEngine.unlock();
    soundEngine.setStation(musicStation);
    soundEngine.playSimlishGreeting();
    setPhase('creator');
    engineRef.current?.setPhase('creator');
  };

  const handleAppearanceChange = (next: AppearanceConfig) => {
    setAppearance(next);
    engineRef.current?.updateAppearanceAndGear(next, gear, false);
  };

  const handleEnterVillage = () => {
    setPhase('village');
    engineRef.current?.setPhase('village');
    showToast(
      '❄️ Welcome to Jhas Winter Village! Visit all 3 ski boutiques, warm up at the café, then ride the Summit Express Gondola!',
      5200
    );
  };

  const handlePreviewGear = (previewGear: SkiGearSelection) => {
    engineRef.current?.updateAppearanceAndGear(appearance, previewGear, false);
  };

  const handleBuyOrRentItem = (
    slot: keyof SkiGearSelection,
    item: CatalogItemBase,
    mode: 'buy' | 'rent'
  ) => {
    const alreadyOwned = ownedIds.has(item.id);
    const cost = alreadyOwned ? 0 : mode === 'rent' ? (item.rentPrice ?? item.price) : item.price;

    if (cost > simoleons) {
      showToast('✨ Tap "+§1,000 Gift" to top up your Christmas Shopping Card!');
      return;
    }

    if (cost > 0) {
      setSimoleons((s) => s - cost);
      setOwnedIds((prev) => new Set(prev).add(item.id));
      pushFeedback(`−§${cost} ${item.brand}`, 'money');
    } else {
      pushFeedback(`Equipped ${item.brand}`, 'bonus');
    }

    const nextGear: SkiGearSelection = {
      ...gear,
      [slot]: item.id,
      ...(slot === 'skisId' ? { skisMode: mode } : {}),
      ...(slot === 'bootsId' ? { bootsMode: mode } : {}),
    };
    setGear(nextGear);
    setMood((m) => Math.min(100, m + 10));
    if (slot === 'jacketId' || slot === 'pantsId' || slot === 'glovesId') {
      setWarmth((w) => Math.min(100, w + 18));
    }
    soundEngine.playPurchase();
    engineRef.current?.updateAppearanceAndGear(appearance, nextGear, true);
  };

  const handleOrderCafe = (drink: CafeItem) => {
    if (simoleons < drink.price) return;
    soundEngine.playSip();
    setSimoleons((s) => s - drink.price);
    setWarmth((w) => Math.min(100, w + drink.warmthGain));
    setMood((m) => Math.min(100, m + drink.moodGain));
    pushFeedback(`−§${drink.price} ${drink.emoji}`, 'money');
    pushFeedback(`+${drink.warmthGain} Warmth 🔥`, 'warmth');
    engineRef.current?.triggerSip(drink.cupColor, drink.liquidColor, drink.isGlass);
  };

  const handleClaimGiftTopUp = () => {
    soundEngine.playPurchase();
    setSimoleons((s) => s + 1000);
    pushFeedback('+§1,000 Christmas Bonus! 🎁', 'bonus');
  };

  const handleCloseShop = () => {
    setActiveShop(null);
    engineRef.current?.setShopPreview(null);
    // Restore committed gear in case user only tried something on without buying
    engineRef.current?.updateAppearanceAndGear(appearance, gear, false);
  };

  const handleQuickEquipAndRide = () => {
    // Auto-equip signature curated luxury pieces for any missing slot so she can ski smoothly!
    const nextGear: SkiGearSelection = {
      jacketId: gear.jacketId ?? SKI_JACKETS[0].id,
      pantsId: gear.pantsId ?? SKI_PANTS[0].id,
      glovesId: gear.glovesId,
      helmetId: gear.helmetId ?? SKI_HELMETS[0].id,
      gogglesId: gear.gogglesId ?? SKI_GOGGLES[0].id,
      skisId: gear.skisId ?? SKI_MODELS[0].id,
      skisMode: gear.skisMode ?? 'rent',
      bootsId: gear.bootsId ?? SKI_BOOTS[0].id,
      bootsMode: gear.bootsMode ?? 'rent',
    };
    setGear(nextGear);
    engineRef.current?.updateAppearanceAndGear(appearance, nextGear, false);
    setGearCheckModalOpen(false);
    soundEngine.playPurchase();
    setPhase('cablecar');
    engineRef.current?.setPhase('cablecar');
  };

  const handleOpenPhotoMode = () => {
    setPhotoModeOpen(true);
    engineRef.current?.setPhotoMode(true);
    engineRef.current?.setPose('wave');
  };

  const handleClosePhotoMode = () => {
    setPhotoModeOpen(false);
    engineRef.current?.setPhotoMode(false);
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    soundEngine.setSfxEnabled(next);
  };

  const handleStationChange = (station: MusicStation) => {
    setMusicStation(station);
    soundEngine.setStation(station);
  };

  const currentAltitude = Math.round(1420 + cableCarProgress * 1430);

  return (
    <main className="app-shell">
      {/* Live Full-Viewport Three.js 3D Canvas */}
      <div ref={canvasHostRef} className="canvas-layer" />

      {/* Title Welcome Card */}
      {phase === 'title' && (
        <section className="title-screen" aria-label="Jhas Winter Adventure Title Screen">
          <div className="title-card frost-panel">
            <div className="title-eyebrow">🎄 CHRISTMAS EDITION · MADE FOR JHAS 🎄</div>
            <h1 className="title-heading">Jhas Winter Adventure</h1>
            <p className="title-subtitle">
              Style Jhas in her winter look, explore a sparkling alpine village stocked with
              Bogner, Spyder, Schöffel &amp; Atomic gear, ride the Summit Express gondola, and
              carve down the mountain to unwrap your Christmas surprise!
            </p>
            <div className="title-journey">
              <span className="journey-chip">1. Style Jhas</span>
              <span className="journey-chip">2. Shop Alpine Brands</span>
              <span className="journey-chip">3. Ride Cable Car</span>
              <span className="journey-chip">4. Ski to Gift Lodge</span>
            </div>
            <button
              id="btn-start-adventure"
              type="button"
              className="btn-gold"
              style={{ width: '100%', padding: '15px 24px', fontSize: '1.04rem' }}
              onClick={handleStartAdventure}
            >
              <Sparkles size={19} />
              <span>Start Jhas&apos;s Winter Adventure</span>
            </button>
          </div>
        </section>
      )}

      {/* Global Top-Right Audio & Shakira Radio Bar */}
      {!photoModeOpen && (
        <div className="floating-music-corner">
          <MusicBar
            station={musicStation}
            sfxEnabled={sfxEnabled}
            onStationChange={handleStationChange}
            onToggleSfx={handleToggleSfx}
          />
        </div>
      )}

      {/* Main Dynamic HUD Layer */}
      <div className="ui-layer">
        {/* PHASE: VILLAGE HUD */}
        {phase === 'village' && !activeShop && !photoModeOpen && (
          <VillageHud
            simoleons={simoleons}
            mood={mood}
            warmth={warmth}
            gear={gear}
            nearHotspot={nearHotspot}
            speechToast={speechToast}
            feedbacks={feedbacks}
            onWalkTo={(id) => engineRef.current?.walkToHotspot(id)}
            onTriggerNearHotspot={() => {
              if (nearHotspot) handleOpenHotspot(nearHotspot.id);
            }}
            onJoystickMove={(x, y) => engineRef.current?.setTouchJoystick(x, y)}
            onOpenPhotoMode={handleOpenPhotoMode}
            onOpenCreatorAgain={() => {
              setPhase('creator');
              engineRef.current?.setPhase('creator');
            }}
          />
        )}

        {/* PHASE: CABLE CAR ASCENT OVERLAY */}
        {phase === 'cablecar' && (
          <>
            <div />
            <div className="cablecar-banner dark-glass ui-interactive">
              <div className="title-eyebrow" style={{ color: '#f3d27d' }}>
                SUMMIT EXPRESS GONDOLA
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.35rem',
                  fontWeight: 700,
                }}
              >
                Ascending to {currentAltitude.toLocaleString()}m
              </div>
              <div style={{ fontSize: '0.8rem', opacity: 0.85, marginTop: 4 }}>
                Enjoy the snow-dusted alpine pines — downhill ski run starts at the summit!
              </div>
              <div className="progress-bar-track">
                <div
                  className="progress-bar-fill"
                  style={{ width: `${Math.round(cableCarProgress * 100)}%` }}
                />
              </div>
              <button
                id="btn-skip-cablecar"
                type="button"
                className="btn-secondary"
                style={{ marginTop: 12, padding: '7px 14px', minHeight: 36, fontSize: '0.78rem' }}
                onClick={() => engineRef.current?.skipCableCar()}
              >
                <FastForward size={14} />
                <span>Skip to Summit</span>
              </button>
            </div>
          </>
        )}

        {/* PHASE: DOWNHILL SKIING HUD */}
        {phase === 'skiing' && (
          <SkiHud
            telemetry={skiTelemetry}
            onSteerChange={(s) => engineRef.current?.setTouchSkiSteer(s)}
            onJump={() => engineRef.current?.queueSkiJump()}
          />
        )}
      </div>

      {/* PHASE: CHARACTER CREATOR DRAWER */}
      {phase === 'creator' && !photoModeOpen && (
        <CharacterCreatorPanel
          appearance={appearance}
          faceZoom={faceZoom}
          onToggleFaceZoom={() => {
            setFaceZoom((prev) => {
              const next = !prev;
              engineRef.current?.setStudioFaceZoom(next);
              return next;
            });
          }}
          onChange={handleAppearanceChange}
          onRotate={(d) => engineRef.current?.rotateStudioBy(d)}
          onOpenPhotoMode={handleOpenPhotoMode}
          onConfirmToVillage={() => {
            setFaceZoom(false);
            engineRef.current?.setStudioFaceZoom(false);
            handleEnterVillage();
          }}
        />
      )}

      {/* BOUTIQUE & CAFÉ DRAWER */}
      {phase === 'village' && activeShop && !photoModeOpen && (
        <BoutiqueModal
          shopId={activeShop}
          simoleons={simoleons}
          gear={gear}
          ownedIds={ownedIds}
          onPreviewGear={handlePreviewGear}
          onBuyOrRentItem={handleBuyOrRentItem}
          onOrderCafe={handleOrderCafe}
          onClaimGiftTopUp={handleClaimGiftTopUp}
          onRotate={(d) => engineRef.current?.rotateStudioBy(d)}
          onClose={handleCloseShop}
        />
      )}

      {/* PRE-GONDOLA GEAR CHECK MODAL (Friendly reminder if any store was skipped!) */}
      {gearCheckModalOpen && (
        <div className="modal-backdrop">
          <div className="gift-card-modal frost-panel" style={{ maxWidth: 440 }}>
            <div className="title-eyebrow">SUMMIT EXPRESS CHECKPOINT</div>
            <h3 className="drawer-title" style={{ marginBottom: 8 }}>
              Almost Ready for 2,850m! ⛷️
            </h3>
            <p className="title-subtitle" style={{ marginBottom: 14 }}>
              It&apos;s chilly at the peak! Grab your remaining ski gear in the village boutiques
              first — or let the concierge fit you with signature Bogner &amp; Atomic loaners:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {(!gear.jacketId || !gear.pantsId) && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setGearCheckModalOpen(false);
                    handleOpenHotspot('alpine-couture');
                  }}
                >
                  🧥 Visit Store 1: Alpine Couture (Ski Wear)
                </button>
              )}
              {(!gear.helmetId || !gear.gogglesId) && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setGearCheckModalOpen(false);
                    handleOpenHotspot('peak-optics');
                  }}
                >
                  🥽 Visit Store 2: Peak Optics (Helmet &amp; Goggles)
                </button>
              )}
              {(!gear.skisId || !gear.bootsId) && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setGearCheckModalOpen(false);
                    handleOpenHotspot('glacier-lab');
                  }}
                >
                  ⛷️ Visit Store 3: Glacier Ski Lab (Skis &amp; Boots)
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                id="btn-quick-equip-ride"
                type="button"
                className="btn-gold"
                onClick={handleQuickEquipAndRide}
              >
                <Mountain size={16} />
                <span>Auto-Fit Missing Gear &amp; Ride!</span>
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setGearCheckModalOpen(false)}
              >
                Keep Exploring
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHOTO & ALPINE POSTCARD STUDIO */}
      {photoModeOpen && (
        <PostcardModal
          gear={gear}
          onSelectPose={(pose: PoseId) => engineRef.current?.setPose(pose)}
          onRotate={(d) => engineRef.current?.rotateStudioBy(d)}
          onCaptureRaw={() => engineRef.current?.captureSnapshot() ?? ''}
          onClose={handleClosePhotoMode}
        />
      )}

      {/* FINISH LODGE & CHRISTMAS GIFT REVEAL */}
      {phase === 'lodge' && skiStats && !photoModeOpen && (
        <GiftRevealModal
          stats={skiStats}
          gear={gear}
          onCaptureRaw={() => engineRef.current?.captureSnapshot() ?? ''}
          onSkiAgain={() => {
            soundEngine.playPurchase();
            setPhase('skiing');
            engineRef.current?.setPhase('skiing');
          }}
          onBackToVillage={() => {
            soundEngine.playClick();
            setPhase('village');
            engineRef.current?.setPhase('village');
          }}
          onOpenPhotoMode={handleOpenPhotoMode}
        />
      )}
    </main>
  );
}

export default App;
