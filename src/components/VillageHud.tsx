import React from 'react';
import { Camera, CheckCircle2, Coffee, Mountain, Shirt, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import type { VillageHotspot } from '../three/VillageWorld';
import type { FloatingFeedback, SkiGearSelection } from '../types/game';
import { TouchJoystick } from './TouchJoystick';

interface VillageHudProps {
  simoleons: number;
  mood: number;
  warmth: number;
  gear: SkiGearSelection;
  nearHotspot: { id: VillageHotspot['id']; label: string } | null;
  speechToast: string | null;
  feedbacks: FloatingFeedback[];
  onWalkTo: (id: VillageHotspot['id']) => void;
  onTriggerNearHotspot: () => void;
  onJoystickMove: (x: number, y: number) => void;
  onOpenPhotoMode: () => void;
  onOpenCreatorAgain: () => void;
}

export const VillageHud: React.FC<VillageHudProps> = ({
  simoleons,
  mood,
  warmth,
  gear,
  nearHotspot,
  speechToast,
  feedbacks,
  onWalkTo,
  onTriggerNearHotspot,
  onJoystickMove,
  onOpenPhotoMode,
  onOpenCreatorAgain,
}) => {
  const hasClothes = Boolean(gear.jacketId && gear.pantsId);
  const hasOptics = Boolean(gear.helmetId && gear.gogglesId);
  const hasSkiSet = Boolean(gear.skisId && gear.bootsId);
  const readyForSummit = hasClothes && hasOptics && hasSkiSet;

  return (
    <>
      {/* Floating Sims Currency / Mood / Warmth Popups */}
      <div className="floating-feedback-stack">
        {feedbacks.map((f) => (
          <div key={f.id} className={`floating-badge ${f.tone}`}>
            {f.text}
          </div>
        ))}
      </div>

      {/* Top Row Left: Sims Status Card + Quick-Walk Village Compass */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: '100%', flexShrink: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            paddingRight: 182,
          }}
        >
          <div className="sims-status-card frost-panel ui-interactive">
            <div className="plumbob-icon" />
            <div className="sims-meters">
              <div className="sims-name-row">
                <span className="sims-name">Jhas</span>
                <span className="simoleons-pill">§{simoleons.toLocaleString()}</span>
              </div>
              <div className="meter-row">
                <span>Mood</span>
                <div className="meter-track">
                  <div className="meter-fill-mood" style={{ width: `${Math.round(mood)}%` }} />
                </div>
              </div>
              <div className="meter-row">
                <span>Warm</span>
                <div className="meter-track">
                  <div className="meter-fill-warmth" style={{ width: `${Math.round(warmth)}%` }} />
                </div>
              </div>
            </div>
          </div>

          <button
            id="btn-village-photo"
            type="button"
            className="icon-pill frost-panel ui-interactive"
            onClick={() => {
              soundEngine.playClick();
              onOpenPhotoMode();
            }}
          >
            <Camera size={15} />
            <span>Postcard</span>
          </button>

          <button
            id="btn-restyle"
            type="button"
            className="icon-pill frost-panel ui-interactive"
            onClick={() => {
              soundEngine.playClick();
              onOpenCreatorAgain();
            }}
          >
            <Sparkles size={15} />
            <span>Hair</span>
          </button>
        </div>

        {/* Village Shop Checklist & One-Tap Auto-Walk Compass */}
        <div className="village-compass-strip ui-interactive">
          <button
            id="nav-alpine-couture"
            type="button"
            className={`compass-btn ${hasClothes ? 'done' : ''}`}
            onClick={() => {
              soundEngine.playClick();
              onWalkTo('alpine-couture');
            }}
          >
            {hasClothes ? <CheckCircle2 size={15} /> : <Shirt size={15} />}
            <span>1. Ski Wear</span>
          </button>

          <button
            id="nav-peak-optics"
            type="button"
            className={`compass-btn ${hasOptics ? 'done' : ''}`}
            onClick={() => {
              soundEngine.playClick();
              onWalkTo('peak-optics');
            }}
          >
            {hasOptics ? <CheckCircle2 size={15} /> : <span>🥽</span>}
            <span>2. Helmet & Goggles</span>
          </button>

          <button
            id="nav-glacier-lab"
            type="button"
            className={`compass-btn ${hasSkiSet ? 'done' : ''}`}
            onClick={() => {
              soundEngine.playClick();
              onWalkTo('glacier-lab');
            }}
          >
            {hasSkiSet ? <CheckCircle2 size={15} /> : <span>⛷️</span>}
            <span>3. Skis & Boots</span>
          </button>

          <button
            id="nav-cafe"
            type="button"
            className="compass-btn"
            onClick={() => {
              soundEngine.playClick();
              onWalkTo('cafe');
            }}
          >
            <Coffee size={15} />
            <span>Café</span>
          </button>

          <button
            id="nav-cablecar"
            type="button"
            className={`compass-btn ${readyForSummit ? 'gondola-ready' : ''}`}
            onClick={() => {
              soundEngine.playClick();
              onWalkTo('cablecar');
            }}
          >
            <Mountain size={15} />
            <span>{readyForSummit ? '🚡 Ride Cable Car!' : 'Cable Car'}</span>
          </button>
        </div>
      </div>

      {/* Speech Bubble Toast when interacting with NPCs, Pup, or missing gear tip */}
      {speechToast && <div className="speech-toast frost-panel ui-interactive">{speechToast}</div>}

      {/* Bottom Bar: Mobile Touch Joystick + Proximity Enter Button */}
      <div className="village-bottom-bar">
        <TouchJoystick onMove={onJoystickMove} />

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 8,
          }}
        >
          {nearHotspot && (
            <button
              id="btn-interact-hotspot"
              type="button"
              className="btn-gold ui-interactive"
              onClick={() => {
                soundEngine.playClick();
                onTriggerNearHotspot();
              }}
            >
              <span>
                {nearHotspot.id === 'cablecar'
                  ? '🚡 Board Summit Express'
                  : nearHotspot.id === 'dog'
                    ? '🐶 Pet Alpine Pup'
                    : nearHotspot.id.startsWith('npc')
                      ? `💬 ${nearHotspot.label}`
                      : `Enter ${nearHotspot.label}`}
              </span>
            </button>
          )}

          <div
            className="dark-glass"
            style={{
              padding: '6px 12px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              opacity: 0.9,
            }}
          >
            Tap snow/shops · Joystick · WASD
          </div>
        </div>
      </div>
    </>
  );
};
