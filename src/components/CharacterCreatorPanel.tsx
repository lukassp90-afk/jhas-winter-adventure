import React, { useState } from 'react';
import { ArrowRight, Camera, RotateCcw, RotateCw, Sparkles, ZoomIn, ZoomOut } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import {
  CASUAL_ACCESSORIES,
  CASUAL_BOTTOMS,
  CASUAL_SHOES,
  CASUAL_TOPS,
  HAIR_COLORS,
  HAIRSTYLES,
} from '../data/catalog';
import type { AppearanceConfig } from '../types/game';

interface CharacterCreatorPanelProps {
  appearance: AppearanceConfig;
  faceZoom: boolean;
  onToggleFaceZoom: () => void;
  onChange: (next: AppearanceConfig) => void;
  onRotate: (deltaRad: number) => void;
  onOpenPhotoMode: () => void;
  onConfirmToVillage: () => void;
}

type CreatorTab = 'hair' | 'tops' | 'bottoms' | 'accessories';

export const CharacterCreatorPanel: React.FC<CharacterCreatorPanelProps> = ({
  appearance,
  faceZoom,
  onToggleFaceZoom,
  onChange,
  onRotate,
  onOpenPhotoMode,
  onConfirmToVillage,
}) => {
  const [tab, setTab] = useState<CreatorTab>('hair');

  const update = (patch: Partial<AppearanceConfig>) => {
    soundEngine.playClick();
    onChange({ ...appearance, ...patch });
  };

  return (
    <>
      <div className="studio-rotate-bar">
        <button
          id="btn-rotate-left"
          type="button"
          className="icon-pill dark-glass"
          onClick={() => onRotate(-0.65)}
          aria-label="Rotate Jhas left"
        >
          <RotateCcw size={15} />
        </button>
        <button
          id="btn-rotate-right"
          type="button"
          className="icon-pill dark-glass"
          onClick={() => onRotate(0.65)}
          aria-label="Rotate Jhas right"
        >
          <RotateCw size={15} />
        </button>
        <button
          id="btn-toggle-face-zoom"
          type="button"
          className="icon-pill dark-glass"
          onClick={() => {
            soundEngine.playClick();
            onToggleFaceZoom();
          }}
          aria-label={faceZoom ? 'Zoom out to full body' : 'Zoom in on face'}
        >
          {faceZoom ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
          <span>{faceZoom ? 'Full Body' : 'Face'}</span>
        </button>
        <button
          id="btn-creator-photo"
          type="button"
          className="icon-pill dark-glass"
          onClick={() => {
            soundEngine.playClick();
            onOpenPhotoMode();
          }}
        >
          <Camera size={15} />
          <span>Photo</span>
        </button>
      </div>

      <div className="studio-layout">
        <aside className="studio-drawer frost-panel" aria-label="Style Jhas Character Creator">
          <div className="drawer-header">
            <div>
              <h2 className="drawer-title">Style Jhas</h2>
              <p className="drawer-subtitle">
                Pick her hair & casual travel look before arriving at the winter village!
              </p>
            </div>
            <div className="plumbob-icon" title="Sims Mode Active" />
          </div>

          <div className="drawer-tabs" role="tablist">
            {(
              [
                ['hair', '✨ Hair'],
                ['tops', '🧥 Tops'],
                ['bottoms', '👖 Pants'],
                ['accessories', '🕶️ Extras & Shoes'],
              ] as [CreatorTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                id={`tab-creator-${id}`}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`tab-pill ${tab === id ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setTab(id);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="drawer-body">
            {tab === 'hair' && (
              <>
                <div className="option-grid">
                  {HAIRSTYLES.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      className={`style-card ${appearance.hairStyle === h.id ? 'selected' : ''}`}
                      onClick={() => update({ hairStyle: h.id })}
                    >
                      <span className="style-card-title">{h.label}</span>
                      <span className="style-card-desc">{h.desc}</span>
                    </button>
                  ))}
                </div>

                <div style={{ marginTop: 6 }}>
                  <div className="wishlist-cat" style={{ marginBottom: 6 }}>
                    Hair Tone & Highlights
                  </div>
                  <div className="option-grid">
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`style-card ${appearance.hairColor === c.id ? 'selected' : ''}`}
                        onClick={() => update({ hairColor: c.id })}
                      >
                        <div className="swatch-row">
                          <span className="swatch-dot" style={{ background: c.baseHex }} />
                          <span className="swatch-dot" style={{ background: c.tipHex }} />
                        </div>
                        <span className="style-card-title">{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'tops' && (
              <div className="option-grid">
                {CASUAL_TOPS.map((top) => (
                  <button
                    key={top.id}
                    type="button"
                    className={`style-card ${appearance.casualTop === top.id ? 'selected' : ''}`}
                    onClick={() => update({ casualTop: top.id })}
                  >
                    <div className="swatch-row">
                      <span className="swatch-dot" style={{ background: top.primary }} />
                      <span className="swatch-dot" style={{ background: top.secondary }} />
                    </div>
                    <span className="style-card-title">{top.label}</span>
                    <span className="style-card-desc">{top.desc}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'bottoms' && (
              <div className="option-grid">
                {CASUAL_BOTTOMS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`style-card ${appearance.casualBottom === b.id ? 'selected' : ''}`}
                    onClick={() => update({ casualBottom: b.id })}
                  >
                    <div className="swatch-row">
                      <span className="swatch-dot" style={{ background: b.color }} />
                    </div>
                    <span className="style-card-title">{b.label}</span>
                  </button>
                ))}
              </div>
            )}

            {tab === 'accessories' && (
              <>
                <div className="option-grid">
                  {CASUAL_ACCESSORIES.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      className={`style-card ${appearance.casualAccessory === acc.id ? 'selected' : ''}`}
                      onClick={() => update({ casualAccessory: acc.id })}
                    >
                      <span className="style-card-title">{acc.label}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`style-card ${appearance.goldHoops ? 'selected' : ''}`}
                    onClick={() => update({ goldHoops: !appearance.goldHoops })}
                  >
                    <span className="style-card-title">Gold Hoop Earrings</span>
                    <span className="style-card-desc">
                      {appearance.goldHoops ? 'Wearing signature hoops' : 'Tap to put on'}
                    </span>
                  </button>
                </div>

                <div style={{ marginTop: 6 }}>
                  <div className="wishlist-cat" style={{ marginBottom: 6 }}>
                    Casual Footwear
                  </div>
                  <div className="option-grid">
                    {CASUAL_SHOES.map((shoe) => (
                      <button
                        key={shoe.id}
                        type="button"
                        className={`style-card ${appearance.casualShoe === shoe.id ? 'selected' : ''}`}
                        onClick={() => update({ casualShoe: shoe.id })}
                      >
                        <div className="swatch-row">
                          <span className="swatch-dot" style={{ background: shoe.primary }} />
                          <span className="swatch-dot" style={{ background: shoe.sole }} />
                        </div>
                        <span className="style-card-title">{shoe.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="drawer-footer">
            <span style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
              <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Drag Jhas to spin 360°
            </span>
            <button
              id="btn-enter-village"
              type="button"
              className="btn-gold"
              onClick={() => {
                soundEngine.playSimlishGreeting();
                onConfirmToVillage();
              }}
            >
              <span>Enter Winter Village</span>
              <ArrowRight size={17} />
            </button>
          </div>
        </aside>
      </div>
    </>
  );
};
