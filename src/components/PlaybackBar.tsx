import { useMemo, useState } from 'react';
import { eventCategory } from '../lib/theme';
import { PLAYBACK_SPEEDS, useAppState } from '../state';
import { MatchData } from '../types';

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function PlaybackBar({ match }: { match: MatchData | null }) {
  const { state, dispatch } = useAppState();
  const [hoverTip, setHoverTip] = useState<{ pct: number; t: number } | null>(null);
  const dur = match?.dur ?? 0;

  const ticks = useMemo(() => {
    if (!match || dur <= 0) return [];
    const list: { t: number; color: string; height: number; key: string }[] = [];
    match.players.forEach((p, pi) => {
      p.ev.forEach(([t, , , code, dup], ei) => {
        if (!state.showDuplicates && dup === 1) return;
        const cat = eventCategory(code);
        if (!state.eventToggles[cat]) return;
        const color =
          cat === 'K' ? '#FF1744' : cat === 'D' ? '#FF6D00' : cat === 'S' ? '#E040FB' : '#69F0AE';
        list.push({ t, color, height: cat === 'L' ? 4 : 7, key: `${pi}-${ei}` });
      });
    });
    return list;
  }, [match, dur, state.showDuplicates, state.eventToggles]);

  const pct = dur > 0 ? Math.min(100, (state.playback.t / dur) * 100) : 0;

  const togglePlay = () => {
    if (!match) return;
    if (!state.playback.playing && state.playback.t >= dur) {
      dispatch({ type: 'SET_PLAYBACK', playback: { t: 0, playing: true } });
    } else {
      dispatch({ type: 'SET_PLAYBACK', playback: { playing: !state.playback.playing } });
    }
  };

  return (
    <footer className="bottom-dock playback-dock" aria-label="Match timeline playback">
      <button
        type="button"
        className="icon-btn"
        onClick={() => dispatch({ type: 'SET_MODE', mode: 'explore' })}
        title="Return to Explore Spatial Heatmap"
      >
        ← Explore
      </button>

      <button
        type="button"
        className="icon-btn"
        onClick={() => dispatch({ type: 'SET_PLAYBACK', playback: { t: 0, playing: false } })}
        title="Rewind to 00:00"
      >
        ⏮
      </button>

      <button
        type="button"
        className="play-btn"
        onClick={togglePlay}
        aria-label={state.playback.playing ? 'Pause' : 'Play'}
        title="Play / Pause (Space)"
      >
        {state.playback.playing ? (
          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
            <rect x="3" y="2" width="4" height="12" rx="1" />
            <rect x="9" y="2" width="4" height="12" rx="1" />
          </svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor">
            <polygon points="4,2 14,8 4,14" />
          </svg>
        )}
      </button>

      <div
        className="scrubber-wrap"
        onMouseMove={(e) => {
          if (dur <= 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          setHoverTip({ pct: frac * 100, t: frac * dur });
        }}
        onMouseLeave={() => setHoverTip(null)}
      >
        {hoverTip && (
          <div
            className="glass-island mono"
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 12px)',
              left: `${hoverTip.pct}%`,
              transform: 'translateX(-50%)',
              padding: '3px 7px',
              borderRadius: 6,
              fontSize: 10.5,
              fontWeight: 700,
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              background: 'rgba(5, 7, 13, 0.94)',
              borderColor: 'var(--border-volt)',
              color: 'var(--accent-volt)',
              zIndex: 60,
              pointerEvents: 'none',
            }}
          >
            {fmtTime(hoverTip.t)}
          </div>
        )}

        <div className="event-ticks" aria-hidden="true">
          {ticks.map((tk) => (
            <span
              key={tk.key}
              className="event-tick"
              style={{
                left: `${(tk.t / dur) * 100}%`,
                height: tk.height,
                backgroundColor: tk.color,
              }}
              onClick={() =>
                dispatch({ type: 'SET_PLAYBACK', playback: { t: tk.t, playing: false } })
              }
              title={`Jump to ${fmtTime(tk.t)}`}
            />
          ))}
        </div>

        <input
          type="range"
          aria-label="Match playback timeline"
          className="scrubber-range"
          min={0}
          max={Math.max(1, dur)}
          step={0.5}
          value={Math.min(state.playback.t, dur)}
          style={{
            background: `linear-gradient(to right, #d1ff00 0%, #d1ff00 ${pct}%, #232329 ${pct}%, #232329 100%)`,
          }}
          onChange={(e) =>
            dispatch({
              type: 'SET_PLAYBACK',
              playback: { t: Number(e.target.value), playing: false },
            })
          }
        />
      </div>

      <button
        type="button"
        className={`speed-btn ${state.playback.loop ? 'active' : ''}`}
        aria-pressed={state.playback.loop}
        onClick={() =>
          dispatch({ type: 'SET_PLAYBACK', playback: { loop: !state.playback.loop } })
        }
        title="Loop match playback"
      >
        Loop
      </button>

      <div className="speed-group" role="group" aria-label="Playback speed">
        {PLAYBACK_SPEEDS.map((sp) => (
          <button
            key={sp}
            type="button"
            className={`speed-btn ${state.playback.speed === sp ? 'active' : ''}`}
            aria-pressed={state.playback.speed === sp}
            onClick={() => dispatch({ type: 'SET_PLAYBACK', playback: { speed: sp } })}
          >
            {sp}×
          </button>
        ))}
      </div>

      <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
        <strong style={{ color: 'var(--accent-volt)' }}>{fmtTime(state.playback.t)}</strong> /{' '}
        {fmtTime(dur)}
      </div>
    </footer>
  );
}
