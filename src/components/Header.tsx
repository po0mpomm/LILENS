import { useMemo } from 'react';
import { useAppState } from '../state';
import { CanvasTool, IndexData, MapId, MatchMeta } from '../types';

interface HeaderProps {
  indexData: IndexData | null;
  filteredMatches: MatchMeta[];
  onExportPng: () => void;
  onOpenHelp: () => void;
}

const TOOLS: { id: CanvasTool; label: string; keyHint: string }[] = [
  { id: 'pan', label: 'Pan', keyHint: 'V' },
  { id: 'zone', label: 'Zone', keyHint: 'Z' },
  { id: 'ruler', label: 'Ruler', keyHint: 'M' },
];

export function Header({
  indexData,
  filteredMatches,
  onExportPng,
  onOpenHelp,
}: HeaderProps) {
  const { state, dispatch } = useAppState();

  const mapOptions = useMemo(() => {
    if (!indexData) return [];
    const counts: Record<string, number> = {};
    for (const m of indexData.matches) {
      counts[m.map] = (counts[m.map] ?? 0) + 1;
    }
    return Object.keys(indexData.maps)
      .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
      .map((id) => ({ id: id as MapId, count: counts[id] ?? 0 }));
  }, [indexData]);

  const handleModeSwitch = (target: 'explore' | 'match') => {
    if (target === 'explore') {
      dispatch({ type: 'SET_MODE', mode: 'explore' });
      return;
    }
    if (state.matchId) {
      dispatch({ type: 'SET_MODE', mode: 'match' });
    } else if (filteredMatches.length > 0) {
      const m = filteredMatches[0];
      dispatch({ type: 'SELECT_MATCH', matchId: m.id, dur: m.dur });
    }
  };

  return (
    <header className="top-command-pill" aria-label="Primary telemetry command bar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div className="brand-mark">
          <span className="brand-pulse" aria-hidden="true" />
          <span className="brand-title">LILA BLACK</span>
          <span className="brand-tag">TELEMETRY</span>
        </div>

        <span className="pill-sep" />

        <select
          className="pill-select"
          aria-label="Select map"
          value={state.map ?? ''}
          onChange={(e) => {
            if (e.target.value) {
              dispatch({ type: 'SET_MAP', map: e.target.value as MapId, maxDur: indexData?.maxDur });
            }
          }}
        >
          {mapOptions.map((m) => (
            <option key={m.id} value={m.id} style={{ background: '#121216', color: '#ededec' }}>
              {m.id} ({m.count})
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="segmented-pill" role="group" aria-label="Visualization mode">
          <button
            type="button"
            className={`seg-btn ${state.mode === 'explore' ? 'active-cyan' : ''}`}
            aria-pressed={state.mode === 'explore'}
            onClick={() => handleModeSwitch('explore')}
          >
            Explore
          </button>
          <button
            type="button"
            className={`seg-btn ${state.mode === 'match' ? 'active-cyan' : ''}`}
            aria-pressed={state.mode === 'match'}
            disabled={!state.matchId && filteredMatches.length === 0}
            onClick={() => handleModeSwitch('match')}
          >
            Match
          </button>
        </div>

        <div className="segmented-pill" role="group" aria-label="Map projection">
          <button
            type="button"
            className={`seg-btn ${state.projection === '2d' ? 'active-volt' : ''}`}
            aria-pressed={state.projection === '2d'}
            onClick={() => dispatch({ type: 'SET_PROJECTION', projection: '2d' })}
            title="Top-down orthographic 2D projection"
          >
            2D
          </button>
          <button
            type="button"
            className={`seg-btn ${state.projection === 'iso' ? 'active-volt' : ''}`}
            aria-pressed={state.projection === 'iso'}
            onClick={() => dispatch({ type: 'SET_PROJECTION', projection: 'iso' })}
            title="Elevated 2.5D Isometric spatial projection (I)"
          >
            2.5D
          </button>
        </div>

        <span className="pill-sep" />

        <div role="group" aria-label="Canvas tools" style={{ display: 'flex', gap: 2 }}>
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tool-btn ${state.activeTool === t.id ? 'active' : ''}`}
              aria-pressed={state.activeTool === t.id}
              onClick={() => dispatch({ type: 'SET_TOOL', tool: t.id })}
              title={
                t.id === 'zone'
                  ? 'Draw a spatial Zone Box to inspect POI loot-to-kill ratios (Z or Shift+Drag)'
                  : t.id === 'ruler'
                    ? 'Measure world distance between two map points (M)'
                    : 'Pan & zoom canvas (V)'
              }
            >
              <span>{t.label}</span>
              <span className="mono" style={{ opacity: 0.45, fontSize: 9 }}>
                {t.keyHint}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button
          type="button"
          className="icon-btn"
          onClick={onExportPng}
          title="Export current map view as PNG"
        >
          Export
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenHelp}
          title="Dataset caveats, assumptions, and keyboard shortcuts"
        >
          Caveats
        </button>
      </div>
    </header>
  );
}
