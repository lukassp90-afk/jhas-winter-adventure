import React, { useState } from 'react';
import { Camera, Download, RotateCcw, RotateCw, X } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import { findBoots, findGoggles, findHelmet, findJacket, findPants, findSkis } from '../data/catalog';
import type { PoseId, SkiGearSelection } from '../types/game';

interface PostcardModalProps {
  gear: SkiGearSelection;
  onSelectPose: (pose: PoseId) => void;
  onRotate: (deltaRad: number) => void;
  onCaptureRaw: () => string;
  onClose: () => void;
}

const POSES: { id: PoseId; label: string }[] = [
  { id: 'idle', label: '😊 Chic Smile' },
  { id: 'wave', label: '👋 Happy Wave' },
  { id: 'model', label: '✨ Alpine Model' },
  { id: 'ski-ready', label: '⛷️ Ski Stance' },
  { id: 'celebrate', label: '🎉 Holiday Cheer' },
];

export function composeAlpinePostcard(
  rawDataUrl: string,
  gear: SkiGearSelection,
  voucherNote?: string
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = 1080;
      const h = voucherNote ? 1320 : 1220;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;

      // Luxury cream Alpine cardstock background
      ctx.fillStyle = '#faf5ec';
      ctx.fillRect(0, 0, w, h);

      // Gold double frame border
      ctx.strokeStyle = '#c99b3b';
      ctx.lineWidth = 8;
      ctx.strokeRect(26, 26, w - 52, h - 52);
      ctx.strokeStyle = 'rgba(19, 60, 47, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 40, w - 80, h - 80);

      // Header text
      ctx.fillStyle = '#c99b3b';
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CHRISTMAS 2026 · ALPINE POSTCARD', w / 2, 86);

      ctx.fillStyle = '#133c2f';
      ctx.font = '700 50px "Playfair Display", Georgia, serif';
      ctx.fillText('Jhas Winter Adventure', w / 2, 144);

      // Center-cropped 3D snapshot
      const photoX = 64;
      const photoY = 178;
      const photoW = w - 128;
      const photoH = 740;
      const srcAspect = img.width / img.height;
      const dstAspect = photoW / photoH;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (srcAspect > dstAspect) {
        sw = img.height * dstAspect;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / dstAspect;
        sy = (img.height - sh) / 2;
      }

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoW, photoH, 20);
      ctx.clip();
      ctx.drawImage(img, sx, sy, sw, sh, photoX, photoY, photoW, photoH);
      ctx.restore();

      ctx.strokeStyle = '#d9b562';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoW, photoH, 20);
      ctx.stroke();

      // Outfit / Wishlist brand pills
      const worn: string[] = [];
      const j = findJacket(gear.jacketId);
      const p = findPants(gear.pantsId);
      const hel = findHelmet(gear.helmetId);
      const gog = findGoggles(gear.gogglesId);
      const sk = findSkis(gear.skisId);
      const bt = findBoots(gear.bootsId);
      if (j) worn.push(`${j.brand} ${j.model}`);
      if (p) worn.push(`${p.brand} ${p.model}`);
      if (hel) worn.push(`${hel.brand} ${hel.model}`);
      if (gog) worn.push(`${gog.brand} ${gog.model}`);
      if (sk) worn.push(`${sk.brand} ${sk.model}`);
      if (bt) worn.push(`${bt.brand} ${bt.model}`);

      let cursorY = 966;
      if (voucherNote) {
        // Golden Christmas Gift Banner right on the keepsake card!
        ctx.fillStyle = '#133c2f';
        ctx.beginPath();
        ctx.roundRect(64, 944, photoW, 132, 18);
        ctx.fill();
        ctx.strokeStyle = '#e5be63';
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = '#f3d27d';
        ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('MERRY CHRISTMAS, JHAS!', w / 2, 984);

        ctx.fillStyle = '#ffffff';
        ctx.font = '700 34px "Playfair Display", Georgia, serif';
        ctx.fillText(voucherNote, w / 2, 1036);
        cursorY = 1118;
      }

      ctx.fillStyle = '#133c2f';
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        worn.length > 0 ? 'JHAS’S ALPINE OUTFIT WISHLIST' : 'WINTER VILLAGE TRAVEL LOOK',
        w / 2,
        cursorY
      );

      ctx.fillStyle = '#57524b';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      const line1 = worn.slice(0, 3).join('  ·  ') || 'St. Jhas Alpine Christmas Village';
      const line2 = worn.slice(3, 6).join('  ·  ');
      ctx.fillText(line1, w / 2, cursorY + 42);
      if (line2) ctx.fillText(line2, w / 2, cursorY + 76);

      resolve(canvas.toDataURL('image/png'));
    };
    img.src = rawDataUrl;
  });
}

export const PostcardModal: React.FC<PostcardModalProps> = ({
  gear,
  onSelectPose,
  onRotate,
  onCaptureRaw,
  onClose,
}) => {
  const [activePose, setActivePose] = useState<PoseId>('wave');
  const [postcardUrl, setPostcardUrl] = useState<string | null>(null);

  const handlePose = (pose: PoseId) => {
    soundEngine.playClick();
    setActivePose(pose);
    onSelectPose(pose);
  };

  const handleSnap = async () => {
    soundEngine.playCameraShutter();
    const raw = onCaptureRaw();
    const composed = await composeAlpinePostcard(raw, gear);
    setPostcardUrl(composed);
  };

  const handleDownload = () => {
    if (!postcardUrl) return;
    const a = document.createElement('a');
    a.href = postcardUrl;
    a.download = 'jhas-winter-adventure-postcard.png';
    a.click();
  };

  if (postcardUrl) {
    return (
      <div className="modal-backdrop">
        <div className="gift-card-modal frost-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 className="drawer-title" style={{ fontSize: '1.3rem' }}>
              Alpine Postcard Ready! 📸
            </h3>
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', minHeight: 36 }}
              onClick={() => setPostcardUrl(null)}
            >
              <X size={16} />
            </button>
          </div>
          <img
            src={postcardUrl}
            alt="Jhas Winter Adventure Postcard"
            className="postcard-preview-img"
          />
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn-gold" onClick={handleDownload}>
              <Download size={16} />
              Save Postcard PNG
            </button>
            <button type="button" className="btn-secondary" onClick={() => setPostcardUrl(null)}>
              Take Another
            </button>
            <button type="button" className="btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Live uncluttered camera viewfinder overlay!
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        pointerEvents: 'none',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '16px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="dark-glass icon-pill">📸 Photo & Postcard Mode · Drag to Orbit</div>
        <button
          id="btn-exit-photo"
          type="button"
          className="icon-pill frost-panel ui-interactive"
          onClick={() => {
            soundEngine.playClick();
            onClose();
          }}
        >
          <X size={16} />
          <span>Exit</span>
        </button>
      </div>

      <div
        className="frost-panel ui-interactive"
        style={{
          alignSelf: 'center',
          padding: '12px 16px',
          borderRadius: 22,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          maxWidth: 'min(540px, 95vw)',
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          {POSES.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`tab-pill ${activePose === p.id ? 'active' : ''}`}
              onClick={() => handlePose(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onRotate(-0.55)}
            aria-label="Rotate left"
          >
            <RotateCcw size={15} />
          </button>
          <button id="btn-snap-postcard" type="button" className="btn-gold" onClick={handleSnap}>
            <Camera size={17} />
            <span>Snap Postcard</span>
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onRotate(0.55)}
            aria-label="Rotate right"
          >
            <RotateCw size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
