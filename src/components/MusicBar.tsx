import React, { useRef, useState } from 'react';
import { ExternalLink, Music, Upload, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import type { MusicStation } from '../types/game';

interface MusicBarProps {
  station: MusicStation;
  sfxEnabled: boolean;
  onStationChange: (station: MusicStation) => void;
  onToggleSfx: () => void;
}

export const MusicBar: React.FC<MusicBarProps> = ({
  station,
  sfxEnabled,
  onStationChange,
  onToggleSfx,
}) => {
  const [open, setOpen] = useState(false);
  const [customTrackName, setCustomTrackName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectStation = (next: MusicStation) => {
    setCustomTrackName(null);
    soundEngine.stopCustomTrack();
    onStationChange(next);
  };

  const handleUploadTrack = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = soundEngine.playCustomAudioFile(file);
    setCustomTrackName(name);
    setOpen(false);
  };

  const handleOpenShakiraPlaylist = () => {
    // Pause in-game BGM cleanly so real Shakira plays with zero clash while snow SFX stay on!
    onStationChange('off');
    window.open(
      'https://open.spotify.com/search/Shakira%20greatest%20hits',
      '_blank',
      'noopener,noreferrer'
    );
  };

  const stationLabel = customTrackName
    ? customTrackName.slice(0, 14)
    : station === 'latin-alpine'
      ? 'Latin Groove'
      : station === 'alpine-xmas'
        ? 'Alpine Xmas'
        : 'Music Off';

  return (
    <div className="music-bar-wrap ui-interactive">
      <button
        id="btn-music-menu"
        type="button"
        className="icon-pill dark-glass"
        onClick={() => {
          soundEngine.playClick();
          setOpen((v) => !v);
        }}
        title="Music & Shakira Vibe Radio"
      >
        <Music size={15} />
        <span>{stationLabel}</span>
      </button>

      <button
        id="btn-sfx-toggle"
        type="button"
        className="icon-pill dark-glass"
        onClick={onToggleSfx}
        title={sfxEnabled ? 'Mute Sound Effects' : 'Unmute Sound Effects'}
      >
        {sfxEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
      </button>

      {open && (
        <div className="music-popover frost-panel">
          <h4>Alpine Radio & Shakira Vibe</h4>
          <p>
            Pick a built-in soundtrack, play your own Shakira MP3 right inside the game, or launch
            Shakira on Spotify alongside the snow SFX!
          </p>

          <button
            type="button"
            className={`station-option ${!customTrackName && station === 'latin-alpine' ? 'active' : ''}`}
            onClick={() => handleSelectStation('latin-alpine')}
          >
            <span>💃 Latin Alpine Groove (Shakira Vibe)</span>
            <span>{!customTrackName && station === 'latin-alpine' ? '●' : ''}</span>
          </button>

          <button
            type="button"
            className={`station-option ${!customTrackName && station === 'alpine-xmas' ? 'active' : ''}`}
            onClick={() => handleSelectStation('alpine-xmas')}
          >
            <span>🎄 Cozy Alpine Christmas Waltz</span>
            <span>{!customTrackName && station === 'alpine-xmas' ? '●' : ''}</span>
          </button>

          <button
            type="button"
            className={`station-option ${!customTrackName && station === 'off' ? 'active' : ''}`}
            onClick={() => handleSelectStation('off')}
          >
            <span>🔇 Pause Built-In Music</span>
            <span>{!customTrackName && station === 'off' ? '●' : ''}</span>
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 10 }}>
            <button
              type="button"
              className="btn-primary"
              style={{ width: '100%', padding: '9px 14px', fontSize: '0.8rem' }}
              onClick={handleOpenShakiraPlaylist}
            >
              <ExternalLink size={14} />
              Play Shakira on Spotify (Keeps Game SFX)
            </button>

            <button
              type="button"
              className="btn-secondary"
              style={{ width: '100%', padding: '8px 14px', fontSize: '0.8rem' }}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} />
              Load Shakira MP3 From Device
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={handleUploadTrack}
            />
          </div>
        </div>
      )}
    </div>
  );
};
