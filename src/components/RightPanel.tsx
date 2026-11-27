import { useEffect, useMemo, useRef, useState } from 'react';
import { upperBound } from '../dsa/BinaryTimeline';
import { getPlayerDeathEvent } from '../lib/interp';
import { EVENT_LABELS } from '../lib/theme';
import { useAppState } from '../state';
import { AggregateEvent, EventCode, HeatmapLayer, MatchData, MatchMeta } from '../types';

const HEATMAP_LAYERS: { id: HeatmapLayer; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'kill', label: 'Kills' },
  { id: 'death', label: 'Deaths' },
  { id: 'storm', label: 'Storm' },
  { id: 'loot', label: 'Loot' },
];

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
  const [display, setDisplay] = useState(value);
  const displayRef = useRef(value);

  useEffect(() => {
    const start = displayRef.current;
    const diff = value - start;
    if (diff === 0) return;
    const duration = 260;
    const t0 = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const next = Math.round(start + diff * eased);
      displayRef.current = next;
      setDisplay(next);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <>
      {display.toLocaleString()}
      {suffix}
    </>
  );
}

interface RightPanelProps {
  displayedMatches: MatchMeta[];
  aggEvents: AggregateEvent[];
  allowedMatchIds: Set<string> | null;
  activeMatch: MatchData | null;
  maxDur: number;
  mobileOpen?: boolean;
}

export function RightPanel({
  displayedMatches,
  aggEvents,
  allowedMatchIds,
  activeMatch,
  maxDur,
  mobileOpen = false,
}: RightPanelProps) {
  const { state, dispatch } = useAppState();

  const stats = useMemo(() => {
    if (state.mode === 'match' && activeMatch) {
      let kills = 0;
      let deaths = 0;
      let storm = 0;
      let loot = 0;
      for (const p of activeMatch.players) {
        if (p.bot && !state.actors.bots) continue;
        if (!p.bot && !state.actors.humans) continue;
        for (const [, , , code, dup] of p.ev) {
          if (!state.showDuplicates && dup === 1) continue;
          if (code === 'K' || code === 'BK') kills++;
          else if (code === 'D' || code === 'BD') deaths++;
          else if (code === 'S') {
            storm++;
            deaths++;
          } else if (code === 'L') loot++;
        }
      }
      return {
        primaryLabel: 'Duration',
        primaryVal: Math.round(activeMatch.dur / 60),
        primarySuffix: 'm',
        kills,
        deaths,
        storm,
        loot,
        avgLabel: 'Players',
        avgVal: activeMatch.players.length,
        avgSuffix: '',
      };
    }

    let kills = 0;
    let deaths = 0;
    let storm = 0;
    let loot = 0;
    const [tMin, tMax] = state.exploreTimeRange;

    for (const ev of aggEvents) {
      if (ev.isBot && !state.actors.bots) continue;
      if (!ev.isBot && !state.actors.humans) continue;
      if (!state.showDuplicates && ev.isDup) continue;
      if (ev.t < tMin || ev.t > tMax) continue;
      if (allowedMatchIds && !allowedMatchIds.has(ev.matchId)) continue;

      if (ev.code === 'K' || ev.code === 'BK') kills++;
      else if (ev.code === 'D' || ev.code === 'BD') deaths++;
      else if (ev.code === 'S') {
        storm++;
        deaths++;
      } else if (ev.code === 'L') loot++;
    }

    let totalDur = 0;
    for (const m of displayedMatches) totalDur += m.dur;
    const avgMin =
      displayedMatches.length > 0 ? Math.round(totalDur / displayedMatches.length / 60) : 0;

    return {
      primaryLabel: 'Matches',
      primaryVal: displayedMatches.length,
      primarySuffix: '',
      kills,
      deaths,
      storm,
      loot,
      avgLabel: 'Avg Dur',
      avgVal: avgMin,
      avgSuffix: 'm',
    };
  }, [
    state.mode,
    state.showDuplicates,
    state.actors,
    state.exploreTimeRange,
    activeMatch,
    aggEvents,
    allowedMatchIds,
    displayedMatches,
  ]);

  const timelineEvents = useMemo(() => {
    if (!activeMatch) return { list: [], times: new Float64Array(0) };
    const list: { t: number; code: EventCode; uid: string; bot: boolean }[] = [];
    for (const p of activeMatch.players) {
      for (const [t, , , code, dup] of p.ev) {
        if (!state.showDuplicates && dup === 1) continue;
        if (code === 'L') continue;
        list.push({ t, code, uid: p.uid, bot: p.bot });
      }
    }
    list.sort((a, b) => a.t - b.t);
    return { list, times: new Float64Array(list.map((e) => e.t)) };
  }, [activeMatch, state.showDuplicates]);

  const activeFeedCount =
    state.mode === 'match' ? upperBound(timelineEvents.times, state.playback.t) : 0;

  return (
    <aside
      className={`right-panel ${mobileOpen ? 'right-panel--open' : ''}`}
      aria-label="Legend, layers, roster, and stats"
    >
      <div className="panel-block">
        <div className="section-label">Legend</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#94a3b8' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="20" height="10">
              <line x1="1" y1="5" x2="19" y2="5" stroke="#00E5FF" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            <span>Human Path</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="20" height="10">
              <line x1="1" y1="5" x2="19" y2="5" stroke="#FFA726" strokeWidth="1.3" strokeOpacity="0.65" strokeLinecap="round" />
            </svg>
            <span>Bot Path</span>
          </div>
        </div>
      </div>

      <div className="panel-block">
        <div className="section-label">Layers &amp; Markers</div>

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.eventToggles.K}
          onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'K' })}
        >
          <span className="event-toggle__left">
            <svg width="16" height="16" viewBox="0 0 16 16">
              <line x1="3" y1="3" x2="13" y2="13" stroke="#FF1744" strokeWidth="2.3" strokeLinecap="round" />
              <line x1="13" y1="3" x2="3" y2="13" stroke="#FF1744" strokeWidth="2.3" strokeLinecap="round" />
            </svg>
            Kills
          </span>
          <span className="toggle-switch" data-on={state.eventToggles.K} />
        </button>

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.eventToggles.D}
          onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'D' })}
        >
          <span className="event-toggle__left">
            <svg width="16" height="16" viewBox="0 0 16 16">
              <circle cx="8" cy="8" r="5" fill="#FF1744" stroke="#FFFFFF" strokeWidth="1.5" />
            </svg>
            Deaths
          </span>
          <span className="toggle-switch" data-on={state.eventToggles.D} />
        </button>

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.eventToggles.S}
          onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'S' })}
        >
          <span className="event-toggle__left">
            <svg width="16" height="16" viewBox="0 0 16 16">
              <polygon points="9,1 5,8 9,8 6,15 12,7 8,7" fill="#E040FB" stroke="#FFFFFF" strokeWidth="0.7" />
            </svg>
            Storm Deaths
          </span>
          <span className="toggle-switch" data-on={state.eventToggles.S} />
        </button>

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.eventToggles.L}
          onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'L' })}
        >
          <span className="event-toggle__left">
            <svg width="16" height="16" viewBox="0 0 16 16">
              <polygon points="8,2 14,8 8,14 2,8" fill="#69F0AE" stroke="#064E3B" strokeWidth="1" />
            </svg>
            Loot Pickups
          </span>
          <span className="toggle-switch" data-on={state.eventToggles.L} />
        </button>

        {state.mode === 'explore' && (
          <>
            <button
              type="button"
              className="event-toggle"
              aria-pressed={state.exploreShowPaths}
              onClick={() => dispatch({ type: 'TOGGLE_EXPLORE_PATHS' })}
              title="Overlay sample player routes from top 20 filtered matches"
            >
              <span className="event-toggle__left">Sample Paths (20)</span>
              <span className="toggle-switch" data-on={state.exploreShowPaths} />
            </button>

            <button
              type="button"
              className="event-toggle"
              aria-pressed={state.clusterMarkers}
              onClick={() => dispatch({ type: 'TOGGLE_CLUSTER' })}
            >
              <span className="event-toggle__left">Cluster Hotspots</span>
              <span className="toggle-switch" data-on={state.clusterMarkers} />
            </button>
          </>
        )}

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.showDuplicates}
          onClick={() => dispatch({ type: 'TOGGLE_DUPLICATES' })}
        >
          <span className="event-toggle__left">Show Duplicates</span>
          <span className="toggle-switch" data-on={state.showDuplicates} />
        </button>

        {state.mode === 'match' && (
          <button
            type="button"
            className="event-toggle"
            aria-pressed={state.showGhost}
            onClick={() => dispatch({ type: 'TOGGLE_GHOST' })}
          >
            <span className="event-toggle__left">Full Route Ghost</span>
            <span className="toggle-switch" data-on={state.showGhost} />
          </button>
        )}

        <button
          type="button"
          className="event-toggle"
          aria-pressed={state.showGrid}
          onClick={() => dispatch({ type: 'TOGGLE_GRID' })}
          title="Toggle A1–H8 tactical sector grid (G)"
        >
          <span className="event-toggle__left">Sector Grid (G)</span>
          <span className="toggle-switch" data-on={state.showGrid} />
        </button>

        <label className="slider-row" style={{ paddingTop: 2 }}>
          <span style={{ minWidth: 50 }}>Map Dim</span>
          <input
            type="range"
            min={0}
            max={0.65}
            step={0.05}
            value={state.mapDim}
            onChange={(e) => dispatch({ type: 'SET_MAP_DIM', dim: Number(e.target.value) })}
          />
          <span className="mono">{Math.round(state.mapDim * 100)}%</span>
        </label>
      </div>

      {state.mode === 'explore' && maxDur > 0 && (
        <div className="panel-block">
          <div className="section-label">
            <span>Match Phase Window</span>
            <span className="mono">
              {fmtTime(state.exploreTimeRange[0])}–{fmtTime(state.exploreTimeRange[1])}
            </span>
          </div>
          <div className="split-row">
            <button
              type="button"
              className="split-btn"
              aria-pressed={
                state.exploreTimeRange[0] === 0 && state.exploreTimeRange[1] >= maxDur
              }
              onClick={() => dispatch({ type: 'SET_EXPLORE_TIME_RANGE', range: [0, maxDur] })}
            >
              Full
            </button>
            <button
              type="button"
              className="split-btn"
              aria-pressed={
                state.exploreTimeRange[0] === 0 && state.exploreTimeRange[1] === 180
              }
              onClick={() => dispatch({ type: 'SET_EXPLORE_TIME_RANGE', range: [0, 180] })}
            >
              0–3m
            </button>
            <button
              type="button"
              className="split-btn"
              aria-pressed={
                state.exploreTimeRange[0] === 480 && state.exploreTimeRange[1] >= maxDur
              }
              onClick={() => dispatch({ type: 'SET_EXPLORE_TIME_RANGE', range: [480, maxDur] })}
            >
              8m+
            </button>
          </div>
          <label className="slider-row">
            <span style={{ minWidth: 32 }}>Start</span>
            <input
              type="range"
              min={0}
              max={maxDur}
              step={15}
              value={state.exploreTimeRange[0]}
              onChange={(e) => {
                const v = Math.min(Number(e.target.value), state.exploreTimeRange[1]);
                dispatch({
                  type: 'SET_EXPLORE_TIME_RANGE',
                  range: [v, state.exploreTimeRange[1]],
                });
              }}
            />
          </label>
          <label className="slider-row">
            <span style={{ minWidth: 32 }}>End</span>
            <input
              type="range"
              min={0}
              max={maxDur}
              step={15}
              value={state.exploreTimeRange[1]}
              onChange={(e) => {
                const v = Math.max(Number(e.target.value), state.exploreTimeRange[0]);
                dispatch({
                  type: 'SET_EXPLORE_TIME_RANGE',
                  range: [state.exploreTimeRange[0], v],
                });
              }}
            />
          </label>
        </div>
      )}

      <div className="panel-block">
        <div className="section-label">Heatmap (Gaussian KDE)</div>
        <div className="heatmap-grid">
          {HEATMAP_LAYERS.map((layer) => (
            <button
              key={layer.id}
              type="button"
              className="heatmap-btn"
              aria-pressed={state.heatmap === layer.id}
              onClick={() => dispatch({ type: 'SET_HEATMAP', layer: layer.id })}
            >
              {layer.label}
            </button>
          ))}
        </div>

        {state.heatmap !== 'off' && (
          <>
            {state.heatmap === 'traffic' && (
              <div className="split-row" aria-label="Traffic actor split">
                {(['both', 'human', 'bot'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    className="split-btn"
                    aria-pressed={state.heatmapOpts.actorSplit === sp}
                    onClick={() => dispatch({ type: 'SET_HEATMAP_OPTS', opts: { actorSplit: sp } })}
                  >
                    {sp}
                  </button>
                ))}
              </div>
            )}

            <label className="slider-row">
              <span style={{ minWidth: 46 }}>Alpha</span>
              <input
                type="range"
                min={0.1}
                max={0.65}
                step={0.05}
                value={state.heatmapOpts.opacity}
                onChange={(e) =>
                  dispatch({ type: 'SET_HEATMAP_OPTS', opts: { opacity: Number(e.target.value) } })
                }
              />
              <span className="mono">{Math.round(state.heatmapOpts.opacity * 100)}%</span>
            </label>

            <label className="slider-row">
              <span style={{ minWidth: 46 }}>Sigma</span>
              <input
                type="range"
                min={6}
                max={32}
                step={2}
                value={state.heatmapOpts.radius}
                onChange={(e) =>
                  dispatch({ type: 'SET_HEATMAP_OPTS', opts: { radius: Number(e.target.value) } })
                }
              />
              <span className="mono">{state.heatmapOpts.radius}px</span>
            </label>
          </>
        )}
      </div>

      {state.mode === 'match' && activeMatch && (
        <>
          <div className="panel-block">
            <div className="section-label">
              <span>Roster ({activeMatch.players.length})</span>
              {state.selectedPlayerUid && (
                <button
                  type="button"
                  className="sort-select"
                  onClick={() => dispatch({ type: 'SELECT_PLAYER', uid: null })}
                >
                  All
                </button>
              )}
            </div>
            <div className="roster-list">
              {activeMatch.players.map((p) => {
                const deathEv = getPlayerDeathEvent(p);
                const dead = deathEv !== null && deathEv[0] <= state.playback.t;
                const kills = p.ev.filter((e) => (e[3] === 'K' || e[3] === 'BK') && e[4] === 0).length;
                const loot = p.ev.filter((e) => e[3] === 'L' && e[4] === 0).length;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    className="roster-item"
                    aria-pressed={state.selectedPlayerUid === p.uid}
                    onClick={() => dispatch({ type: 'SELECT_PLAYER', uid: p.uid })}
                  >
                    <span
                      className="actor-chip__dot"
                      style={{ opacity: 1, background: p.bot ? '#FFA726' : '#00E5FF' }}
                    />
                    <span className="mono" style={{ flex: 1, textAlign: 'left', fontSize: 11 }}>
                      {p.bot ? `Bot ${p.uid}` : p.uid.slice(0, 8)}
                    </span>
                    <span className="mono" style={{ fontSize: 10, color: '#94a3b8' }}>
                      {kills}K·{loot}L
                    </span>
                    <span className={`status-badge ${dead ? 'status-badge--kia' : 'status-badge--live'}`}>
                      {dead ? (deathEv?.[3] === 'S' ? 'STORM' : 'KIA') : 'LIVE'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-block">
            <div className="section-label">
              <span>Combat Feed</span>
              <span className="mono">
                {activeFeedCount}/{timelineEvents.list.length}
              </span>
            </div>
            <div className="feed-list">
              {timelineEvents.list.length === 0 ? (
                <div style={{ fontSize: 11, color: '#64748b' }}>No combat events</div>
              ) : (
                timelineEvents.list.map((ev, idx) => {
                  const passed = idx < activeFeedCount;
                  return (
                    <button
                      key={`${ev.uid}-${ev.t}-${idx}`}
                      type="button"
                      className={`feed-item ${passed ? 'feed-item--active' : ''}`}
                      onClick={() =>
                        dispatch({
                          type: 'SET_PLAYBACK',
                          playback: { t: ev.t, playing: false },
                        })
                      }
                    >
                      <span className="mono" style={{ color: '#00E5FF', fontSize: 10 }}>
                        {fmtTime(ev.t)}
                      </span>
                      <span style={{ flex: 1, textAlign: 'left', fontSize: 11 }}>
                        {EVENT_LABELS[ev.code]}
                      </span>
                      <span className="mono" style={{ fontSize: 10, color: '#64748b' }}>
                        {ev.bot ? `B:${ev.uid}` : ev.uid.slice(0, 6)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      <div className="panel-block">
        <div className="section-label">
          {state.mode === 'match' ? 'Match Stats' : 'Visible Stats'}
        </div>
        <div className="stat-grid">
          <div className="stat-card">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.primaryVal} suffix={stats.primarySuffix} />
            </span>
            <span className="stat-card__label">{stats.primaryLabel}</span>
          </div>
          <div className="stat-card">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.avgVal} suffix={stats.avgSuffix} />
            </span>
            <span className="stat-card__label">{stats.avgLabel}</span>
          </div>
          <div className="stat-card stat-card--kills">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.kills} />
            </span>
            <span className="stat-card__label">Kills</span>
          </div>
          <div className="stat-card stat-card--kills">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.deaths} />
            </span>
            <span className="stat-card__label">Deaths</span>
          </div>
          <div className="stat-card stat-card--storm">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.storm} />
            </span>
            <span className="stat-card__label">Storm</span>
          </div>
          <div className="stat-card stat-card--loot">
            <span className="stat-card__value">
              <AnimatedNumber value={stats.loot} />
            </span>
            <span className="stat-card__label">Loot</span>
          </div>
        </div>
      </div>
    </aside>
  );
}
