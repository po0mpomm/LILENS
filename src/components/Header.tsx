import { useAppState } from '../state';
import { MatchMeta } from '../types';

interface HeaderProps {
  filteredMatches: MatchMeta[];
  onExportPng: () => void;
  onOpenHelp: () => void;
  onToggleMobileLeft: () => void;
  onToggleMobileRight: () => void;
}

export function Header({
  filteredMatches,
  onExportPng,
  onOpenHelp,
  onToggleMobileLeft,
  onToggleMobileRight,
}: HeaderProps) {
  const { state, dispatch } = useAppState();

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
    <header className="header">
      <div className="header__brand">
        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={onToggleMobileLeft}
          title="Toggle Filters"
        >
          Filters
        </button>
        <span className="header__dot" aria-hidden="true" />
        <span className="header__title">LILA BLACK</span>
        <span className="header__subtitle">Level Design Telemetry</span>
      </div>

      <div className="mode-toggle" role="group" aria-label="Visualization mode">
        <button
          type="button"
          className="mode-toggle__btn"
          aria-pressed={state.mode === 'explore'}
          onClick={() => handleModeSwitch('explore')}
        >
          Explore
        </button>
        <button
          type="button"
          className="mode-toggle__btn"
          aria-pressed={state.mode === 'match'}
          disabled={!state.matchId && filteredMatches.length === 0}
          onClick={() => handleModeSwitch('match')}
        >
          Match
        </button>
      </div>

      <div className="header__actions">
        <button
          type="button"
          className={`icon-btn ${state.rulerActive ? 'icon-btn--active' : ''}`}
          aria-pressed={state.rulerActive}
          onClick={() => dispatch({ type: 'TOGGLE_RULER' })}
          title="Measure world distance between 2 map points (M)"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21.3 8.7L8.7 21.3c-.9.9-2.5.9-3.4 0l-2.6-2.6c-.9-.9-.9-2.5 0-3.4L15.3 2.7c.9-.9 2.5-.9 3.4 0l2.6 2.6c.9.9.9 2.5 0 3.4Z" />
            <path d="m7.5 10.5 2 2M10.5 7.5l2 2M13.5 4.5l2 2M4.5 13.5l2 2" />
          </svg>
          <span className="hide-sm">Ruler</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onExportPng}
          title="Export composite canvas view as PNG"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span className="hide-sm">Export</span>
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onOpenHelp}
          title="Data caveats & keyboard shortcuts"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <span className="hide-sm">Caveats</span>
        </button>
        <button
          type="button"
          className="icon-btn mobile-only"
          onClick={onToggleMobileRight}
          title="Toggle Inspector"
        >
          HUD
        </button>
      </div>
    </header>
  );
}
