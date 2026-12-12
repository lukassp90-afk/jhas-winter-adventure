import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Mountain, Sparkles, Trophy } from 'lucide-react';
import type { SkiLiveTelemetry } from '../types/game';

interface SkiHudProps {
  telemetry: SkiLiveTelemetry;
  onSteerChange: (steer: number) => void;
  onJump: () => void;
}

export const SkiHud: React.FC<SkiHudProps> = ({ telemetry, onSteerChange, onJump }) => {
  const [holding, setHolding] = useState<'left' | 'right' | null>(null);

  const startSteer = (dir: 'left' | 'right', e: React.PointerEvent) => {
    e.preventDefault();
    setHolding(dir);
    onSteerChange(dir === 'left' ? -1 : 1);
  };

  const stopSteer = (dir: 'left' | 'right') => {
    setHolding((prev) => {
      if (prev === dir) {
        onSteerChange(0);
        return null;
      }
      return prev;
    });
  };

  return (
    <>
      {/* Top Alpine Telemetry Strip */}
      <div className="ski-top-hud">
        <div className="ski-stat-group">
          <div className="ski-pill dark-glass">
            <Trophy size={15} color="#f5cf6b" />
            <span>{telemetry.score.toLocaleString()}</span>
          </div>
          {telemetry.combo > 1 && (
            <div
              className="ski-pill"
              style={{
                background: 'linear-gradient(135deg, #c79532, #e5be63)',
                color: '#1c150a',
              }}
            >
              <Flame size={15} />
              <span>x{telemetry.combo}</span>
            </div>
          )}
          <div className="ski-pill frost-panel">
            <span>{telemetry.speedKmh} km/h</span>
          </div>
        </div>

        {/* Distance Remaining to Cozy Finish Lodge */}
        <div
          className="dark-glass"
          style={{
            padding: '8px 14px',
            borderRadius: '16px',
            minWidth: 165,
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '0.72rem',
              fontWeight: 700,
              gap: 10,
            }}
          >
            <span>
              <Mountain size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              To Lodge
            </span>
            <span className="price-mono" style={{ color: '#f3d27d' }}>
              {telemetry.distanceRemaining}m
            </span>
          </div>
          <div className="progress-bar-track" style={{ marginTop: 5 }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${Math.round(telemetry.progress * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Center Dynamic Trick / Carve Callout */}
      {telemetry.callout && (
        <div key={telemetry.calloutId} className="ski-callout">
          {telemetry.callout}
        </div>
      )}

      {/* Bottom Desktop Hint + Responsive Mobile Carve & Trick Controls */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        <div className="ski-touch-controls ui-interactive">
          <button
            id="btn-ski-left"
            type="button"
            className={`ski-steer-btn ${holding === 'left' ? 'active' : ''}`}
            onPointerDown={(e) => startSteer('left', e)}
            onPointerUp={() => stopSteer('left')}
            onPointerLeave={() => stopSteer('left')}
            onPointerCancel={() => stopSteer('left')}
          >
            <ChevronLeft size={22} />
            <span>LEFT</span>
          </button>

          <button
            id="btn-ski-jump"
            type="button"
            className="ski-jump-btn"
            onPointerDown={(e) => {
              e.preventDefault();
              onJump();
            }}
          >
            <Sparkles size={18} />
            <span>{telemetry.airborne ? '360 TRICK!' : 'JUMP'}</span>
          </button>

          <button
            id="btn-ski-right"
            type="button"
            className={`ski-steer-btn ${holding === 'right' ? 'active' : ''}`}
            onPointerDown={(e) => startSteer('right', e)}
            onPointerUp={() => stopSteer('right')}
            onPointerLeave={() => stopSteer('right')}
            onPointerCancel={() => stopSteer('right')}
          >
            <span>RIGHT</span>
            <ChevronRight size={22} />
          </button>
        </div>

        <div
          className="dark-glass"
          style={{ padding: '4px 12px', borderRadius: 999, fontSize: '0.7rem', opacity: 0.88 }}
        >
          Keys: A/D or ◄ ► Carve · W Tuck · Space Jump / 360 Spin
        </div>
      </div>
    </>
  );
};
