import { useMemo } from 'react';
import { VirtualList } from '../dsa/VirtualList';
import { useAppState } from '../state';
import { IndexData, MatchMeta, MatchQuickFilter, SortOrder } from '../types';

const QUICK_FILTERS: { id: MatchQuickFilter; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'All matches' },
  { id: 'bots', label: 'Bots', title: 'Matches containing bots' },
  { id: 'bot_only', label: '0H', title: 'Bot-only matches (0 humans)' },
  { id: 'multi_human', label: '2+H', title: 'Matches with 2+ human players' },
  { id: 'storm', label: 'Storm', title: 'Matches with storm deaths' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SidebarProps {
  indexData: IndexData | null;
  displayedMatches: MatchMeta[];
  loadingIndex: boolean;
}

export function Sidebar({
  indexData,
  displayedMatches,
  loadingIndex,
}: SidebarProps) {
  const { state, dispatch } = useAppState();

  const sortedMatches = useMemo(() => {
    const list = [...displayedMatches];
    list.sort((a, b) => {
      if (state.sortBy === 'dur') return b.dur - a.dur || b.date.localeCompare(a.date);
      if (state.sortBy === 'kills') return b.kills - a.kills || b.dur - a.dur;
      return b.date.localeCompare(a.date) || b.dur - a.dur;
    });
    return list;
  }, [displayedMatches, state.sortBy]);

  const allDaysCount = indexData?.days.length ?? 0;
  const isAllDatesActive = state.dates.length === 0 || (allDaysCount > 0 && state.dates.length === allDaysCount);

  return (
    <>
      {!state.leftOpen && (
        <button
          type="button"
          className="edge-reopen-btn glass-island left"
          onClick={() => dispatch({ type: 'TOGGLE_LEFT_PANEL', open: true })}
          title="Open Match Vault & Date Filters"
        >
          <span>Matches</span>
          <span className="mono" style={{ color: 'var(--accent-volt)' }}>
            {displayedMatches.length}
          </span>
        </button>
      )}

      <aside
        className={`floating-island left-vault glass-island ${state.leftOpen ? '' : 'collapsed'}`}
        aria-label="Filters and match vault"
      >
        <div className="island-header">
          <span className="island-title">Match Vault</span>
          <button
            type="button"
            className="collapse-mini-btn"
            onClick={() => dispatch({ type: 'TOGGLE_LEFT_PANEL', open: false })}
            title="Collapse Match Vault"
          >
            ‹
          </button>
        </div>

        <div className="panel-section">
          <div className="section-label">
            <span>Dates</span>
            <button
              type="button"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent-primary)',
                fontSize: 10,
                textTransform: 'none',
                letterSpacing: 0,
              }}
              onClick={() => {
                dispatch({ type: 'CLEAR_DATES' });
                dispatch({ type: 'SET_SEARCH', query: '' });
                dispatch({ type: 'SET_QUICK_FILTER', filter: 'all' });
                dispatch({ type: 'SET_ZONE_RECT', zone: null });
              }}
            >
              Reset All
            </button>
          </div>
          <div className="chip-row">
            <button
              type="button"
              className={`chip ${isAllDatesActive ? 'active-volt' : ''}`}
              aria-pressed={isAllDatesActive}
              onClick={() => dispatch({ type: 'CLEAR_DATES' })}
            >
              All ({allDaysCount}d)
            </button>
            {(indexData?.days ?? []).map((d) => {
              const individualSelected = !isAllDatesActive && state.dates.includes(d.iso);
              return (
                <button
                  key={d.iso}
                  type="button"
                  className={`chip ${individualSelected ? 'active' : ''} ${d.partial ? 'partial' : ''}`}
                  aria-pressed={individualSelected}
                  onClick={() => dispatch({ type: 'TOGGLE_DATE', date: d.iso })}
                  title={d.partial ? `${d.label} (partial capture: ${d.matches} matches)` : `${d.label} (${d.matches} matches)`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="panel-section">
          <div className="section-label">Actors</div>
          <div className="actor-pair">
            <button
              type="button"
              className={`actor-btn humans ${state.actors.humans ? 'active' : ''}`}
              aria-pressed={state.actors.humans}
              onClick={() => dispatch({ type: 'TOGGLE_ACTOR', actor: 'humans' })}
            >
              <span
                className="dot-indicator"
                style={{ background: 'var(--accent-primary)' }}
              />
              Humans
            </button>
            <button
              type="button"
              className={`actor-btn bots ${state.actors.bots ? 'active' : ''}`}
              aria-pressed={state.actors.bots}
              onClick={() => dispatch({ type: 'TOGGLE_ACTOR', actor: 'bots' })}
            >
              <span
                className="dot-indicator"
                style={{ background: 'var(--accent-bot)' }}
              />
              Bots
            </button>
          </div>
        </div>

        <div className="panel-section" style={{ paddingBottom: 8 }}>
          <div className="section-label">
            <span>Matches ({sortedMatches.length})</span>
            <select
              className="sort-select"
              aria-label="Sort matches"
              value={state.sortBy}
              onChange={(e) =>
                dispatch({ type: 'SET_SORT', sortBy: e.target.value as SortOrder })
              }
            >
              <option value="date">Sort: Date</option>
              <option value="dur">Sort: Duration</option>
              <option value="kills">Sort: Kills</option>
            </select>
          </div>

          <input
            type="search"
            className="search-input"
            placeholder="Search match ID..."
            value={state.searchQuery}
            onChange={(e) => dispatch({ type: 'SET_SEARCH', query: e.target.value })}
          />

          <div className="chip-row">
            {QUICK_FILTERS.map((qf) => (
              <button
                key={qf.id}
                type="button"
                className={`chip ${state.quickFilter === qf.id ? 'active-volt' : ''}`}
                title={qf.title}
                onClick={() => dispatch({ type: 'SET_QUICK_FILTER', filter: qf.id })}
              >
                {qf.label}
              </button>
            ))}
          </div>
        </div>

        <div className="match-list-wrap">
          {loadingIndex ? (
            <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="skeleton" style={{ height: 42 }} />
              <div className="skeleton" style={{ height: 42 }} />
              <div className="skeleton" style={{ height: 42 }} />
            </div>
          ) : sortedMatches.length === 0 ? (
            <div style={{ padding: 18, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              No matches match current filters.
            </div>
          ) : (
            <VirtualList
              items={sortedMatches}
              rowHeight={50}
              overscan={6}
              renderRow={(m) => {
                const isSelected = state.matchId === m.id && state.mode === 'match';
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`match-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => dispatch({ type: 'SELECT_MATCH', matchId: m.id, dur: m.dur })}
                    title={`Inspect match ${m.id}`}
                  >
                    <div className="match-top">
                      <span className="mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatDuration(m.dur)}
                      </span>
                      <span
                        className="mono"
                        style={{
                          color: isSelected ? 'var(--accent-volt)' : 'var(--text-secondary)',
                          fontSize: 10.5,
                        }}
                      >
                        {m.id.slice(0, 8)}
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {m.date.slice(5)}
                      </span>
                    </div>
                    <div className="match-sub mono">
                      <span className={`badge-pill ${m.humans >= 2 ? 'multi' : ''}`}>
                        {m.humans}H
                      </span>
                      <span>{m.bots}B</span>
                      <span style={{ color: m.kills > 0 ? '#ff6b81' : undefined }}>{m.kills}K</span>
                      <span>{m.loot}L</span>
                      {m.storm > 0 && <span style={{ color: '#e040fb' }}>{m.storm}S</span>}
                    </div>
                  </button>
                );
              }}
            />
          )}
        </div>
      </aside>
    </>
  );
}
