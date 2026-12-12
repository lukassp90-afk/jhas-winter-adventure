import React, { useState } from 'react';
import { Camera, Download, Gift, Mountain, RotateCcw, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import {
  findBoots,
  findGloves,
  findGoggles,
  findHelmet,
  findJacket,
  findPants,
  findSkis,
} from '../data/catalog';
import type { SkiGearSelection, SkiRunStats } from '../types/game';
import { composeAlpinePostcard } from './PostcardModal';

interface GiftRevealModalProps {
  stats: SkiRunStats;
  gear: SkiGearSelection;
  onCaptureRaw: () => string;
  onSkiAgain: () => void;
  onBackToVillage: () => void;
  onOpenPhotoMode: () => void;
}

const GIFT_NOTE = 'My gift to you: Shopping day for Skiing Outfit';

export const GiftRevealModal: React.FC<GiftRevealModalProps> = ({
  stats,
  gear,
  onCaptureRaw,
  onSkiAgain,
  onBackToVillage,
  onOpenPhotoMode,
}) => {
  const [unwrapped, setUnwrapped] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const wishlist = [
    { cat: 'Ski Jacket', item: findJacket(gear.jacketId) },
    { cat: 'Ski Pants', item: findPants(gear.pantsId) },
    { cat: 'Ski Gloves', item: findGloves(gear.glovesId) },
    { cat: 'Ski Helmet', item: findHelmet(gear.helmetId) },
    { cat: 'Ski Goggles', item: findGoggles(gear.gogglesId) },
    {
      cat: gear.skisMode === 'rent' ? 'Skis (Rental)' : 'Skis',
      item: findSkis(gear.skisId),
    },
    {
      cat: gear.bootsMode === 'rent' ? 'Ski Boots (Rental)' : 'Ski Boots',
      item: findBoots(gear.bootsId),
    },
  ].filter((x) => x.item !== null);

  const handleSaveVoucher = async () => {
    soundEngine.playCameraShutter();
    const raw = onCaptureRaw();
    const png = await composeAlpinePostcard(raw, gear, GIFT_NOTE);
    const a = document.createElement('a');
    a.href = png;
    a.download = 'jhas-christmas-ski-gift-voucher.png';
    a.click();
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  };

  if (!unwrapped) {
    return (
      <div className="modal-backdrop">
        <div className="gift-card-modal frost-panel">
          <div className="title-eyebrow">APRÈS-SKI LODGE · FINISH LINE</div>
          <h2 className="title-heading" style={{ fontSize: '2rem' }}>
            Bravo, Jhas! ⛷️✨
          </h2>
          <p className="title-subtitle" style={{ marginBottom: 14 }}>
            You carved all the way down the mountain into the cozy Christmas lodge!
          </p>

          <div className="trophy-stats-grid">
            <div className="trophy-stat">
              <div className="trophy-stat-val">{stats.score.toLocaleString()}</div>
              <div className="trophy-stat-lbl">Total Score</div>
            </div>
            <div className="trophy-stat">
              <div className="trophy-stat-val">{stats.timeSeconds.toFixed(1)}s</div>
              <div className="trophy-stat-lbl">Run Time</div>
            </div>
            <div className="trophy-stat">
              <div className="trophy-stat-val">
                {stats.gatesCleared}/{stats.totalGates}
              </div>
              <div className="trophy-stat-lbl">Slalom Gates</div>
            </div>
            <div className="trophy-stat">
              <div className="trophy-stat-val">{stats.maxSpeedKmh} km/h</div>
              <div className="trophy-stat-lbl">Top Speed</div>
            </div>
          </div>

          <button
            id="btn-unwrap-gift"
            type="button"
            className="btn-gold"
            style={{ width: '100%', padding: '15px 24px', fontSize: '1.05rem' }}
            onClick={() => {
              soundEngine.playFinishFanfare();
              setUnwrapped(true);
            }}
          >
            <Gift size={20} />
            <span>Open Your Christmas Surprise!</span>
            <Sparkles size={18} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      <div className="gift-card-modal frost-panel">
        <div className="title-eyebrow">🎄 MERRY CHRISTMAS, JHAS 🎄</div>

        <div className="gift-voucher-box">
          <div className="gift-voucher-eyebrow">OFFICIAL CHRISTMAS GIFT VOUCHER</div>
          <h2 className="gift-voucher-headline">{GIFT_NOTE}</h2>
          <p
            style={{
              margin: '10px 0 0',
              fontSize: '0.84rem',
              color: 'rgba(255, 250, 238, 0.85)',
              lineHeight: 1.45,
            }}
          >
            Redeemable for a real-life alpine boutique shopping day together — Bogner, Spyder,
            Schöffel, goggles, boots, and everything you love! 🥂❄️
          </p>
        </div>

        {wishlist.length > 0 && (
          <>
            <div
              style={{
                fontSize: '0.74rem',
                fontWeight: 800,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: 'var(--alpine-pine)',
                marginTop: 6,
              }}
            >
              Your In-Game Dream Ski Outfit Wishlist
            </div>
            <div className="wishlist-grid">
              {wishlist.map(({ cat, item }) => (
                <div key={cat} className="wishlist-item">
                  <div className="wishlist-cat">{cat}</div>
                  <div className="wishlist-brand">{item!.brand}</div>
                  <div className="wishlist-model">
                    {item!.model} · {item!.colorName}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          <button
            id="btn-save-voucher"
            type="button"
            className="btn-gold"
            style={{ width: '100%' }}
            onClick={handleSaveVoucher}
          >
            <Download size={17} />
            <span>
              {savedNotice
                ? 'Saved Gift Voucher PNG! 💌'
                : 'Save Gift Voucher & Wishlist Card 📸'}
            </span>
          </button>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn-primary" onClick={onSkiAgain}>
              <Mountain size={16} />
              <span>Ski Again</span>
            </button>
            <button type="button" className="btn-secondary" onClick={onBackToVillage}>
              <RotateCcw size={15} />
              <span>Shop More in Village</span>
            </button>
            <button type="button" className="btn-secondary" onClick={onOpenPhotoMode}>
              <Camera size={15} />
              <span>Lodge Photos</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
