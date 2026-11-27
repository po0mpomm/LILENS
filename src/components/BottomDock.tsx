import { useState } from 'react';
import { useAppState } from '../state';
import { DesignerPreset, IndexData, MatchData, MatchMeta } from '../types';
import { PlaybackBar } from './PlaybackBar';

const PRESETS: { id: DesignerPreset; label: string; hint: string }[] = [
  { id: 'kill_chokes', label: 'Kill Chokes', hint: 'Combat KDE + non-overlapping kill clusters' },
  { id: 'storm_traps', label: 'Storm Traps', hint: 'Jump to highest storm-death map & density' },
  { id: 'safe_loot', label: 'Safe Loot', hint: 'Compare loot density vs combat choke hotspots' },
  { id: 'rare_2h', label: 'Rare 2H', hint: 'Load multi-human match replay immediately' },
  { id: 'bot_swarm', label: 'Bot Swarm', hint: 'Load highest bot-combat intensity match' },
];

interface BottomDockProps {
  indexData: IndexData | null;
  displayedMatches: MatchMeta[];
  activeMatch: MatchData | null;
}

export function BottomDock({ indexData, displayedMatches, activeMatch }: BottomDockProps) {
  const { state, dispatch } = useAppState();
  const [activePreset, setActivePreset] = useState<DesignerPreset | null>('kill_chokes');

  if (state.mode === 'match') {
    return <PlaybackBar match={activeMatch} />;
  }

  return (
    <nav className="bottom-dock glass-island" aria-label="1-Click Designer Presets">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`preset-pill-btn ${activePreset === p.id ? 'active' : ''}`}
          title={p.hint}
          disabled={!indexData}
          onClick={() => {
            if (!indexData) return;
            setActivePreset(p.id);
            dispatch({ type: 'APPLY_PRESET', preset: p.id, index: indexData });
          }}
        >
          {p.label}
        </button>
      ))}

      <div className="dock-kpi" title="Currently filtered matches on active map">
        <span>
          <strong>{displayedMatches.length}</strong> MATCHES
        </span>
        <span style={{ opacity: 0.4 }}>·</span>
        <span style={{ color: 'var(--accent-volt)' }}>
          {state.projection === 'iso' ? '2.5D ISO' : '2D ORTHO'}
        </span>
      </div>
    </nav>
  );
}
