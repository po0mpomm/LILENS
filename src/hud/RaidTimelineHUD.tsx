import React from 'react';
import { DesignerPreset, MatchData, Mode } from '../types';

interface RaidTimelineHUDProps {
  mode: Mode;
  activePreset: DesignerPreset | null;
  coverageMode: boolean;
  swarmActive?: boolean;
  swarmT?: number;
  swarmMatchCount?: number;
  match: MatchData | null;
  playback: { t: number; playing: boolean; speed: number; loop: boolean };
  kpis: { matches: number; kills: number; deaths: number; loot: number };
  onApplyPreset: (preset: DesignerPreset) => void;
  onToggleCoverage: () => void;
  onToggleSwarm?: () => void;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onSetSpeed: (speed: number) => void;
  onToggleLoop: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

const SPEEDS = [1, 2, 5, 10, 20];

export const RaidTimelineHUD: React.FC<RaidTimelineHUDProps> = ({
  mode,
  activePreset,
  coverageMode,
  swarmActive = false,
  swarmT = 0,
  swarmMatchCount = 0,
  match,
  playback,
  kpis,
  onApplyPreset,
  onToggleCoverage,
  onToggleSwarm,
  onTogglePlay,
  onSeek,
  onSetSpeed,
  onToggleLoop,
}) => {
  if (mode === 'match' && match) {
    const dur = Math.max(1, match.dur);
    const events = match.players.flatMap((p) =>
      p.ev.filter((e) => e[3] === 'K' || e[3] === 'BK' || e[3] === 'S')
    );

    return (
      <div className="visor-bottom visor-glass visor-interactive">
        <div className="visor-group">
          <button type="button" className="visor-btn active" onClick={onTogglePlay}>
            {playback.playing ? 'PAUSE' : 'PLAY'}
          </button>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 12,
              color: '#f8fafc',
              minWidth: 102,
            }}
          >
            {fmtTime(playback.t)} / {fmtTime(dur)}
          </span>
        </div>

        <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
          <input
            type="range"
            aria-label="Raid Timeline Scrubber"
            min={0}
            max={dur}
            step={0.5}
            value={Math.min(dur, playback.t)}
            onChange={(e) => onSeek(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#d1ff00', cursor: 'pointer' }}
          />
          {events.map((ev, i) => (
            <span
              key={i}
              style={{
                position: 'absolute',
                left: `${(ev[0] / dur) * 100}%`,
                top: -4,
                width: 2,
                height: 6,
                background: ev[3] === 'S' ? '#c084fc' : '#ff3b5c',
                pointerEvents: 'none',
              }}
            />
          ))}
        </div>

        <div className="visor-group">
          <div className="visor-pill-group">
            {SPEEDS.map((sp) => (
              <button
                key={sp}
                type="button"
                className={`visor-btn ${playback.speed === sp ? 'active-cyan' : ''}`}
                onClick={() => onSetSpeed(sp)}
              >
                {sp}x
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`visor-btn ${playback.loop ? 'active-cyan' : ''}`}
            onClick={onToggleLoop}
          >
            LOOP
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="visor-bottom visor-glass visor-interactive">
      <div className="visor-pill-group">
        <button
          type="button"
          className={`visor-btn ${activePreset === 'kill_chokes' && !coverageMode ? 'active' : ''}`}
          onClick={() => onApplyPreset('kill_chokes')}
        >
          KILL CHOKES
        </button>
        <button
          type="button"
          className={`visor-btn ${activePreset === 'storm_traps' && !coverageMode ? 'active' : ''}`}
          onClick={() => onApplyPreset('storm_traps')}
        >
          STORM TRAPS
        </button>
        <button
          type="button"
          className={`visor-btn ${activePreset === 'safe_loot' && !coverageMode ? 'active' : ''}`}
          onClick={() => onApplyPreset('safe_loot')}
        >
          SAFE LOOT
        </button>
        <button
          type="button"
          className={`visor-btn ${coverageMode ? 'active-cyan' : ''}`}
          onClick={onToggleCoverage}
        >
          DEAD ZONES
        </button>
        {onToggleSwarm && (
          <button
            type="button"
            className={`visor-btn ${swarmActive ? 'active-cyan' : ''}`}
            onClick={onToggleSwarm}
            title="Animate 40 real matches simultaneously across 3D terrain"
          >
            {swarmActive ? `ALL ${fmtTime(swarmT)} (${swarmMatchCount}M)` : 'ALL MATCHES'}
          </button>
        )}
        <button
          type="button"
          className={`visor-btn ${activePreset === 'bot_swarm' && !coverageMode ? 'active' : ''}`}
          onClick={() => onApplyPreset('bot_swarm')}
        >
          BOT SWARM
        </button>
      </div>

      <div
        style={{
          display: 'flex',
          gap: 14,
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color: '#94a3b8',
        }}
      >
        <span>
          <strong style={{ color: kpis.matches < 100 ? '#f59e0b' : '#f8fafc' }}>
            {kpis.matches}
            {kpis.matches < 100 ? ' (LOW n)' : ''}
          </strong>{' '}
          MATCHES
        </span>
        <span title="99.8% of logged kills across the dataset are PvE (BotKill)">
          <strong style={{ color: '#ff3b5c' }}>{kpis.kills}</strong> KILLS (PvE)
        </span>
        <span>
          <strong style={{ color: '#ff7a2f' }}>{kpis.deaths}</strong> DEATHS
        </span>
        <span>
          <strong style={{ color: '#34d399' }}>{kpis.loot}</strong> LOOT
        </span>
      </div>
    </div>
  );
};
