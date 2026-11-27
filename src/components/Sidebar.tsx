import { useEffect, useMemo, useRef, useState } from 'react';
import { VirtualList } from '../dsa/VirtualList';
import { useAppState } from '../state';
import { IndexData, MapId, MatchMeta, MatchQuickFilter, SortOrder } from '../types';

const QUICK_FILTERS: { id: MatchQuickFilter; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'All matches' },
  { id: 'bots', label: 'Bots', title: 'Matches containing bots' },
  { id: 'bot_only', label: '0H', title: 'Bot-only matches (0 humans)' },
  { id: 'multi_human', label: '2+H', title: 'Matches with 2+ human players' },
  { id: 'storm', label: 'Storm', title: 'Matches with storm deaths' },
];

const MAP_ACCENTS = ['#00e5ff', '#ffa726', '#e040fb', '#69f0ae'];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SidebarProps {
  indexData: IndexData | null;
  displayedMatches: MatchMeta[];
  loadingIndex: boolean;
  mobileOpen?: boolean;
}

export function Sidebar({
  indexData,
  displayedMatches,
  loadingIndex,
  mobileOpen = false,
}: SidebarProps) {
  const { state, dispatch } = useAppState();
  const [mapOpen, setMapOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMapOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const mapList = useMemo(() => {
    if (!indexData) return [];
    const counts: Record<string, number> = {};
    for (const m of indexData.matches) {
      counts[m.map] = (counts[m.map] ?? 0) + 1;
    }
    return Object.keys(indexData.maps)
      .sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))
      .map((id, i) => ({
        id: id as MapId,
        count: counts[id] ?? 0,
        color: MAP_ACCENTS[i % MAP_ACCENTS.length],
      }));
  }, [indexData]);

  const activeMapColor = mapList.find((m) => m.id === state.map)?.color ?? '#00e5ff';
  const activeMapCount = mapList.find((m) => m.id === state.map)?.count ?? 0;

  const sortedMatches = useMemo(() => {
    const list = [...displayedMatches];
    list.sort((a, b) => {
      if (state.sortBy === 'dur') return b.dur - a.dur || b.date.localeCompare(a.date);
      if (state.sortBy === 'kills') return b.kills - a.kills || b.dur - a.dur;
      return b.date.localeCompare(a.date) || b.dur - a.dur;
    });
    return list;
  }, [displayedMatches, state.sortBy]);

  return (
    <aside
      className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`}
      aria-label="Filters and match selector"
    >
      <div>
        <div className="section-label">
          <span>Map</span>
          {indexData && state.map && indexData.maps[state.map] && (
            <span className="mono" style={{ fontSize: 10 }}>
              {indexData.maps[state.map].scale}u
            </span>
          )}
        </div>
        <div className="map-selector" ref={dropdownRef}>
          <button
            type="button"
            className="map-selector__trigger"
            aria-expanded={mapOpen}
            onClick={() => setMapOpen((v) => !v)}
          >
            <span
              className="map-dot"
              style={{ background: activeMapColor, boxShadow: `0 0 8px ${activeMapColor}` }}
            />
            <span className="map-selector__name">{state.map || 'Loading...'}</span>
            <span className="map-selector__count">{activeMapCount}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>

          {mapOpen && (
            <div className="map-selector__panel" role="listbox">
              {mapList.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="option"
                  aria-selected={state.map === m.id}
                  className="map-selector__option"
                  onClick={() => {
                    dispatch({ type: 'SET_MAP', map: m.id, maxDur: indexData?.maxDur });
                    setMapOpen(false);
                  }}
                >
                  <span
                    className="map-dot"
                    style={{ background: m.color, boxShadow: `0 0 8px ${m.color}` }}
                  />
                  <span className="map-selector__name">{m.id}</span>
                  <span className="map-selector__count">{m.count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="section-label">
          <span>Dates</span>
          {state.dates.length > 0 && (
            <button
              type="button"
              className="sort-select"
              onClick={() => dispatch({ type: 'CLEAR_DATES' })}
            >
              Reset All
            </button>
          )}
        </div>
        <div className="date-chips">
          <button
            type="button"
            className="date-chip"
            aria-pressed={state.dates.length === 0}
            onClick={() => dispatch({ type: 'CLEAR_DATES' })}
          >
            All
          </button>
          {(indexData?.days ?? []).map((d) => {
            const active = state.dates.length === 0 || state.dates.includes(d.iso);
            return (
              <button
                key={d.iso}
                type="button"
                className="date-chip"
                aria-pressed={state.dates.includes(d.iso)}
                title={d.partial ? `Partial day (${d.matches} matches)` : `${d.iso} (${d.matches} matches)`}
                style={state.dates.length === 0 ? { opacity: active ? 0.9 : 0.5 } : undefined}
                onClick={() => dispatch({ type: 'TOGGLE_DATE', date: d.iso })}
              >
                <span>{d.label}</span>
                {d.partial && <span className="date-chip__partial">Partial</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div className="section-label">Actors</div>
        <div className="actor-chips">
          <button
            type="button"
            className="actor-chip actor-chip--human"
            aria-pressed={state.actors.humans}
            onClick={() => dispatch({ type: 'TOGGLE_ACTOR', actor: 'humans' })}
          >
            <span className="actor-chip__dot" />
            Humans
          </button>
          <button
            type="button"
            className="actor-chip actor-chip--bot"
            aria-pressed={state.actors.bots}
            onClick={() => dispatch({ type: 'TOGGLE_ACTOR', actor: 'bots' })}
          >
            <span className="actor-chip__dot" />
            Bots
          </button>
        </div>
      </div>

      <div className="match-section">
        <div className="section-label">
          <span>Matches ({sortedMatches.length})</span>
          <select
            aria-label="Sort matches"
            className="sort-select"
            value={state.sortBy}
            onChange={(e) => dispatch({ type: 'SET_SORT', sortBy: e.target.value as SortOrder })}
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

        <div className="quick-filters" role="group" aria-label="Quick match filters">
          {QUICK_FILTERS.map((qf) => (
            <button
              key={qf.id}
              type="button"
              className="quick-chip"
              title={qf.title}
              aria-pressed={state.quickFilter === qf.id}
              onClick={() => dispatch({ type: 'SET_QUICK_FILTER', filter: qf.id })}
            >
              {qf.label}
            </button>
          ))}
        </div>

        {loadingIndex ? (
          <div className="match-list">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="skeleton" style={{ height: 52, flexShrink: 0 }} />
            ))}
          </div>
        ) : (
          <VirtualList
            className="match-list"
            items={sortedMatches}
            rowHeight={56}
            emptyState={<div className="empty-state">No matches for this filter</div>}
            renderRow={(m) => (
              <button
                type="button"
                className="match-item"
                style={{ height: '100%' }}
                aria-selected={state.matchId === m.id && state.mode === 'match'}
                onClick={() => dispatch({ type: 'SELECT_MATCH', matchId: m.id, dur: m.dur })}
              >
                <div className="match-item__top">
                  <span className="match-item__dur">
                    {formatDuration(m.dur)} ·{' '}
                    <span style={{ color: '#64748b' }}>{m.id.slice(0, 8)}</span>
                  </span>
                  <span className="match-item__date">{m.date.slice(5)}</span>
                </div>
                <div className="match-item__meta">
                  <span className="match-item__pill">{m.humans}H</span>
                  <span
                    className={`match-item__pill ${m.bots > 0 ? 'match-item__pill--bots' : ''}`}
                  >
                    {m.bots}B
                  </span>
                  <span
                    className={`match-item__pill ${m.kills > 0 ? 'match-item__pill--kills' : ''}`}
                  >
                    {m.kills}K
                  </span>
                  {m.storm > 0 && (
                    <span className="match-item__pill match-item__pill--storm">{m.storm}⚡</span>
                  )}
                  <span className="match-item__pill">{m.loot}L</span>
                </div>
              </button>
            )}
          />
        )}
      </div>
    </aside>
  );
}
