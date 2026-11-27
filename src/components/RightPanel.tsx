import { useEffect, useMemo, useRef, useState } from 'react';
import { upperBound } from '../dsa/BinaryTimeline';
import { getPlayerDeathEvent } from '../lib/interp';
import { EVENT_LABELS } from '../lib/theme';
import { useAppState } from '../state';
import { AggregateEvent, EventCode, HeatmapLayer, MatchData, MatchMeta, RightTab } from '../types';

const HEATMAP_LAYERS: { id: HeatmapLayer; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'traffic', label: 'Traffic' },
  { id: 'kill', label: 'Kills' },
  { id: 'death', label: 'Deaths' },
  { id: 'storm', label: 'Storm' },
  { id: 'loot', label: 'Loot' },
];

const INSPECTOR_TABS: { id: RightTab; label: string }[] = [
  { id: 'layers', label: 'Layers' },
  { id: 'metrics', label: 'Zone & Stats' },
  { id: 'match', label: 'Match' },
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
}

export function RightPanel({
  displayedMatches,
  aggEvents,
  allowedMatchIds,
  activeMatch,
  maxDur,
}: RightPanelProps) {
  const { state, dispatch } = useAppState();

  const matchLookup = useMemo(() => {
    const m = new Map<string, MatchMeta>();
    for (const item of displayedMatches) m.set(item.id, item);
    return m;
  }, [displayedMatches]);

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
        avgLabel: 'Players',
        avgVal: activeMatch.players.length,
        avgSuffix: '',
        kills,
        deaths,
        storm,
        loot,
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
      avgLabel: 'Avg Dur',
      avgVal: avgMin,
      avgSuffix: 'm',
      kills,
      deaths,
      storm,
      loot,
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

  const zoneStats = useMemo(() => {
    const z = state.zoneRect;
    if (!z) return null;
    let kills = 0;
    let deaths = 0;
    let storm = 0;
    let loot = 0;
    const byMatch = new Map<string, number>();

    if (state.mode === 'match' && activeMatch) {
      for (const p of activeMatch.players) {
        if (p.bot && !state.actors.bots) continue;
        if (!p.bot && !state.actors.humans) continue;
        for (const [, u, v, code, dup] of p.ev) {
          if (!state.showDuplicates && dup === 1) continue;
          if (u < z.u0 || u > z.u1 || v < z.v0 || v > z.v1) continue;
          if (code === 'K' || code === 'BK') kills++;
          else if (code === 'D' || code === 'BD') deaths++;
          else if (code === 'S') {
            storm++;
            deaths++;
          } else if (code === 'L') loot++;
          byMatch.set(activeMatch.id, (byMatch.get(activeMatch.id) ?? 0) + 1);
        }
      }
    } else {
      const [tMin, tMax] = state.exploreTimeRange;
      for (const ev of aggEvents) {
        if (ev.isBot && !state.actors.bots) continue;
        if (!ev.isBot && !state.actors.humans) continue;
        if (!state.showDuplicates && ev.isDup) continue;
        if (ev.t < tMin || ev.t > tMax) continue;
        if (allowedMatchIds && !allowedMatchIds.has(ev.matchId)) continue;
        if (ev.u < z.u0 || ev.u > z.u1 || ev.v < z.v0 || ev.v > z.v1) continue;

        const w = ev.code === 'L' ? 1 : 2;
        byMatch.set(ev.matchId, (byMatch.get(ev.matchId) ?? 0) + w);
        if (ev.code === 'K' || ev.code === 'BK') kills++;
        else if (ev.code === 'D' || ev.code === 'BD') deaths++;
        else if (ev.code === 'S') {
          storm++;
          deaths++;
        } else if (ev.code === 'L') loot++;
      }
    }

    let topMatchId: string | null = null;
    let topScore = -1;
    for (const [mid, score] of byMatch) {
      if (score > topScore) {
        topScore = score;
        topMatchId = mid;
      }
    }

    const lootToKill = kills > 0 ? (loot / kills).toFixed(1) : loot > 0 ? `${loot}:0` : '0.0';
    return {
      kills,
      deaths,
      storm,
      loot,
      matches: byMatch.size,
      lootToKill,
      topMatchId,
    };
  }, [
    state.zoneRect,
    state.mode,
    state.actors,
    state.showDuplicates,
    state.exploreTimeRange,
    activeMatch,
    aggEvents,
    allowedMatchIds,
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
    <>
      {!state.rightOpen && (
        <button
          type="button"
          className="edge-reopen-btn glass-island right"
          onClick={() => dispatch({ type: 'TOGGLE_RIGHT_PANEL', open: true })}
          title="Open Telemetry Inspector"
        >
          <span>Inspector</span>
          {state.zoneRect && (
            <span className="mono" style={{ color: 'var(--accent-volt)' }}>
              ZONE
            </span>
          )}
        </button>
      )}

      <aside
        className={`floating-island right-inspector glass-island ${state.rightOpen ? '' : 'collapsed'}`}
        aria-label="Telemetry Inspector"
      >
        <div className="island-header">
          <span className="island-title">Telemetry Inspector</span>
          <button
            type="button"
            className="collapse-mini-btn"
            onClick={() => dispatch({ type: 'TOGGLE_RIGHT_PANEL', open: false })}
            title="Collapse Inspector"
          >
            ›
          </button>
        </div>

        <div className="inspector-tabs" role="tablist">
          {INSPECTOR_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={state.rightTab === tab.id}
              className={`inspector-tab ${state.rightTab === tab.id ? 'active' : ''}`}
              onClick={() => dispatch({ type: 'SET_RIGHT_TAB', tab: tab.id })}
            >
              {tab.label}
              {tab.id === 'metrics' && state.zoneRect ? ' •' : ''}
            </button>
          ))}
        </div>

        <div className="inspector-body">
          {state.rightTab === 'layers' && (
            <>
              <div className="panel-section">
                <div className="section-label">Discrete Markers</div>

                <label className="toggle-row">
                  <span>
                    <strong style={{ color: '#FF1744', marginRight: 6 }}>✕</strong>Kills
                  </span>
                  <button
                    type="button"
                    className={`switch ${state.eventToggles.K ? 'on' : ''}`}
                    aria-pressed={state.eventToggles.K}
                    onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'K' })}
                  />
                </label>

                <label className="toggle-row">
                  <span>
                    <strong style={{ color: '#FF6D00', marginRight: 6 }}>●</strong>Deaths
                  </span>
                  <button
                    type="button"
                    className={`switch ${state.eventToggles.D ? 'on' : ''}`}
                    aria-pressed={state.eventToggles.D}
                    onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'D' })}
                  />
                </label>

                <label className="toggle-row">
                  <span>
                    <strong style={{ color: '#E040FB', marginRight: 6 }}>⚡</strong>Storm Deaths
                  </span>
                  <button
                    type="button"
                    className={`switch ${state.eventToggles.S ? 'on' : ''}`}
                    aria-pressed={state.eventToggles.S}
                    onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'S' })}
                  />
                </label>

                <label className="toggle-row">
                  <span>
                    <strong style={{ color: '#69F0AE', marginRight: 6 }}>◆</strong>Loot Pickups
                  </span>
                  <button
                    type="button"
                    className={`switch ${state.eventToggles.L ? 'on' : ''}`}
                    aria-pressed={state.eventToggles.L}
                    onClick={() => dispatch({ type: 'TOGGLE_EVENT', key: 'L' })}
                  />
                </label>
              </div>

              <div className="panel-section">
                <div className="section-label">Overlay Options</div>

                {state.mode === 'explore' && (
                  <>
                    <label className="toggle-row">
                      <span>Sample Paths (20)</span>
                      <button
                        type="button"
                        className={`switch ${state.exploreShowPaths ? 'on' : ''}`}
                        aria-pressed={state.exploreShowPaths}
                        onClick={() => dispatch({ type: 'TOGGLE_EXPLORE_PATHS' })}
                      />
                    </label>
                    <label className="toggle-row">
                      <span>Cluster Hotspots</span>
                      <button
                        type="button"
                        className={`switch ${state.clusterMarkers ? 'on' : ''}`}
                        aria-pressed={state.clusterMarkers}
                        onClick={() => dispatch({ type: 'TOGGLE_CLUSTER' })}
                      />
                    </label>
                  </>
                )}

                {state.mode === 'match' && (
                  <label className="toggle-row">
                    <span>Full Ghost Trails</span>
                    <button
                      type="button"
                      className={`switch ${state.showGhost ? 'on' : ''}`}
                      aria-pressed={state.showGhost}
                      onClick={() => dispatch({ type: 'TOGGLE_GHOST' })}
                    />
                  </label>
                )}

                <label className="toggle-row">
                  <span>Show Duplicates</span>
                  <button
                    type="button"
                    className={`switch ${state.showDuplicates ? 'on' : ''}`}
                    aria-pressed={state.showDuplicates}
                    onClick={() => dispatch({ type: 'TOGGLE_DUPLICATES' })}
                  />
                </label>

                <label className="toggle-row">
                  <span>Sector Grid (G)</span>
                  <button
                    type="button"
                    className={`switch ${state.showGrid ? 'on' : ''}`}
                    aria-pressed={state.showGrid}
                    onClick={() => dispatch({ type: 'TOGGLE_GRID' })}
                  />
                </label>

                <div className="slider-row">
                  <span>Map Dim</span>
                  <input
                    type="range"
                    min={0}
                    max={0.75}
                    step={0.05}
                    value={state.mapDim}
                    onChange={(e) => dispatch({ type: 'SET_MAP_DIM', dim: Number(e.target.value) })}
                  />
                  <span className="mono">{Math.round(state.mapDim * 100)}%</span>
                </div>
              </div>

              {state.mode === 'explore' && (
                <>
                  <div className="panel-section">
                    <div className="section-label">Gaussian KDE Heatmap</div>
                    <div className="heatmap-grid">
                      {HEATMAP_LAYERS.map((hl) => (
                        <button
                          key={hl.id}
                          type="button"
                          className={`heatmap-btn ${state.heatmap === hl.id ? 'active' : ''}`}
                          onClick={() => dispatch({ type: 'SET_HEATMAP', layer: hl.id })}
                        >
                          {hl.label}
                        </button>
                      ))}
                    </div>

                    {state.heatmap !== 'off' && (
                      <>
                        {state.heatmap === 'traffic' && (
                          <div
                            className="chip-row"
                            style={{ marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}
                            aria-label="Traffic actor split"
                          >
                            {(['both', 'human', 'bot'] as const).map((sp) => (
                              <button
                                key={sp}
                                type="button"
                                className={`heatmap-btn ${state.heatmapOpts.actorSplit === sp ? 'active' : ''}`}
                                aria-pressed={state.heatmapOpts.actorSplit === sp}
                                onClick={() =>
                                  dispatch({ type: 'SET_HEATMAP_OPTS', opts: { actorSplit: sp } })
                                }
                              >
                                {sp}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="slider-row">
                          <span>Alpha</span>
                          <input
                            type="range"
                            min={0.15}
                            max={1}
                            step={0.05}
                            value={state.heatmapOpts.opacity}
                            onChange={(e) =>
                              dispatch({
                                type: 'SET_HEATMAP_OPTS',
                                opts: { opacity: Number(e.target.value) },
                              })
                            }
                          />
                          <span className="mono">{Math.round(state.heatmapOpts.opacity * 100)}%</span>
                        </div>
                        <div className="slider-row">
                          <span>Sigma</span>
                          <input
                            type="range"
                            min={6}
                            max={36}
                            step={2}
                            value={state.heatmapOpts.radius}
                            onChange={(e) =>
                              dispatch({
                                type: 'SET_HEATMAP_OPTS',
                                opts: { radius: Number(e.target.value) },
                              })
                            }
                          />
                          <span className="mono">{state.heatmapOpts.radius}px</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="panel-section">
                    <div className="section-label">
                      <span>Phase Window</span>
                      <span className="mono">
                        {fmtTime(state.exploreTimeRange[0])}–{fmtTime(state.exploreTimeRange[1])}
                      </span>
                    </div>
                    <div className="chip-row" style={{ marginBottom: 6 }}>
                      <button
                        type="button"
                        className={`chip ${state.exploreTimeRange[0] === 0 && state.exploreTimeRange[1] >= maxDur ? 'active' : ''}`}
                        onClick={() =>
                          dispatch({ type: 'SET_EXPLORE_TIME_RANGE', range: [0, maxDur] })
                        }
                      >
                        Full
                      </button>
                      <button
                        type="button"
                        className={`chip ${state.exploreTimeRange[0] === 0 && state.exploreTimeRange[1] === Math.min(180, maxDur) ? 'active' : ''}`}
                        onClick={() =>
                          dispatch({
                            type: 'SET_EXPLORE_TIME_RANGE',
                            range: [0, Math.min(180, maxDur)],
                          })
                        }
                      >
                        0–3m
                      </button>
                      <button
                        type="button"
                        className={`chip ${state.exploreTimeRange[0] >= Math.min(180, maxDur - 1) ? 'active' : ''}`}
                        onClick={() =>
                          dispatch({
                            type: 'SET_EXPLORE_TIME_RANGE',
                            range: [Math.min(180, maxDur - 1), maxDur],
                          })
                        }
                      >
                        3m+
                      </button>
                    </div>
                    <div className="slider-row">
                      <span>Start</span>
                      <input
                        type="range"
                        min={0}
                        max={maxDur}
                        step={30}
                        value={state.exploreTimeRange[0]}
                        onChange={(e) => {
                          const v = Math.min(Number(e.target.value), state.exploreTimeRange[1] - 30);
                          dispatch({
                            type: 'SET_EXPLORE_TIME_RANGE',
                            range: [Math.max(0, v), state.exploreTimeRange[1]],
                          });
                        }}
                      />
                    </div>
                    <div className="slider-row">
                      <span>End</span>
                      <input
                        type="range"
                        min={0}
                        max={maxDur}
                        step={30}
                        value={state.exploreTimeRange[1]}
                        onChange={(e) => {
                          const v = Math.max(Number(e.target.value), state.exploreTimeRange[0] + 30);
                          dispatch({
                            type: 'SET_EXPLORE_TIME_RANGE',
                            range: [state.exploreTimeRange[0], Math.min(maxDur, v)],
                          });
                        }}
                      />
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {state.rightTab === 'metrics' && (
            <>
              <div className="panel-section">
                <div className="section-label">
                  <span>Spatial Zone Box</span>
                  {zoneStats && (
                    <button
                      type="button"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--accent-volt)',
                        fontSize: 10,
                      }}
                      onClick={() => dispatch({ type: 'SET_ZONE_RECT', zone: null })}
                    >
                      Clear Zone
                    </button>
                  )}
                </div>

                {!zoneStats ? (
                  <div className="zone-callout">
                    Activate <strong style={{ color: 'var(--accent-volt)' }}>Zone (Z)</strong> in the
                    command bar or hold <strong>Shift + Drag</strong> anywhere over a POI to compute
                    exact Kill, Storm, and Loot:Kill ratios inside that region.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="stats-grid">
                      <div className="stat-card">
                        <div className="stat-val volt">{zoneStats.lootToKill}</div>
                        <div className="stat-lbl">Loot : Kill Ratio</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-val">{zoneStats.matches}</div>
                        <div className="stat-lbl">Zone Matches</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-val" style={{ color: '#ff526f' }}>
                          {zoneStats.kills.toLocaleString()}
                        </div>
                        <div className="stat-lbl">Zone Kills</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-val" style={{ color: '#69f0ae' }}>
                          {zoneStats.loot.toLocaleString()}
                        </div>
                        <div className="stat-lbl">Zone Loot</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-val" style={{ color: '#ff9040' }}>
                          {zoneStats.deaths.toLocaleString()}
                        </div>
                        <div className="stat-lbl">Zone Deaths</div>
                      </div>
                      <div className="stat-card">
                        <div className="stat-val" style={{ color: '#e040fb' }}>
                          {zoneStats.storm.toLocaleString()}
                        </div>
                        <div className="stat-lbl">Zone Storm</div>
                      </div>
                    </div>

                    {zoneStats.topMatchId && state.mode === 'explore' && (
                      <button
                        type="button"
                        className="preset-pill-btn active"
                        style={{ justifyContent: 'center', width: '100%' }}
                        onClick={() => {
                          const m = matchLookup.get(zoneStats.topMatchId!);
                          if (m) {
                            dispatch({ type: 'SELECT_MATCH', matchId: m.id, dur: m.dur });
                          }
                        }}
                      >
                        Inspect Top Zone Match ({zoneStats.topMatchId.slice(0, 8)})
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="panel-section">
                <div className="section-label">
                  <span>{state.mode === 'match' ? 'Match Totals' : 'Filtered Totals'}</span>
                </div>
                <div className="stats-grid">
                  <div className="stat-card">
                    <div className="stat-val">
                      <AnimatedNumber value={stats.primaryVal} suffix={stats.primarySuffix} />
                    </div>
                    <div className="stat-lbl">{stats.primaryLabel}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val">
                      <AnimatedNumber value={stats.avgVal} suffix={stats.avgSuffix} />
                    </div>
                    <div className="stat-lbl">{stats.avgLabel}</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: '#ff526f' }}>
                      <AnimatedNumber value={stats.kills} />
                    </div>
                    <div className="stat-lbl">Kills</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: '#ff9040' }}>
                      <AnimatedNumber value={stats.deaths} />
                    </div>
                    <div className="stat-lbl">Deaths</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: '#e040fb' }}>
                      <AnimatedNumber value={stats.storm} />
                    </div>
                    <div className="stat-lbl">Storm</div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-val" style={{ color: '#69f0ae' }}>
                      <AnimatedNumber value={stats.loot} />
                    </div>
                    <div className="stat-lbl">Loot</div>
                  </div>
                </div>
              </div>
            </>
          )}

          {state.rightTab === 'match' && (
            <>
              <div className="panel-section">
                <div className="section-label">Path Legend</div>
                <div style={{ display: 'flex', gap: 14, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 16,
                        height: 2.5,
                        background: '#00E5FF',
                        borderRadius: 2,
                      }}
                    />
                    <span>Human</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 16,
                        height: 2,
                        background: '#FFA726',
                        borderRadius: 2,
                      }}
                    />
                    <span>Bot</span>
                  </div>
                </div>
              </div>

              {!activeMatch ? (
                <div className="panel-section">
                  <div className="zone-callout">
                    Select any match from the left <strong>Match Vault</strong> (or click a preset)
                    to view live player trajectories, roster elimination status, and the combat kill feed.
                  </div>
                </div>
              ) : (
                <>
                  <div className="panel-section">
                    <div className="section-label">
                      <span>Roster ({activeMatch.players.length})</span>
                      {state.selectedPlayerUid && (
                        <button
                          type="button"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--accent-primary)',
                            fontSize: 10,
                          }}
                          onClick={() => dispatch({ type: 'SELECT_PLAYER', uid: null })}
                        >
                          Clear Focus
                        </button>
                      )}
                    </div>
                    <div style={{ maxHeight: 190, overflowY: 'auto' }}>
                      {activeMatch.players.map((p) => {
                        const deathEv = getPlayerDeathEvent(p);
                        const isDeadNow =
                          state.mode === 'match' && deathEv !== null && deathEv[0] <= state.playback.t;
                        const kills = p.ev.filter((e) => e[3] === 'K' || e[3] === 'BK').length;
                        const isSel = state.selectedPlayerUid === p.uid;
                        return (
                          <div
                            key={p.uid}
                            className={`player-row ${isSel ? 'selected' : ''}`}
                            onClick={() =>
                              dispatch({ type: 'SELECT_PLAYER', uid: isSel ? null : p.uid })
                            }
                            title="Click to isolate player trajectory"
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span
                                className="dot-indicator"
                                style={{
                                  background: isDeadNow
                                    ? '#64748b'
                                    : p.bot
                                      ? '#FFA726'
                                      : '#00E5FF',
                                }}
                              />
                              <span className="mono" style={{ opacity: isDeadNow ? 0.55 : 1 }}>
                                {p.bot ? `Bot ${p.uid}` : p.uid.slice(0, 8)}
                              </span>
                            </span>
                            <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {kills > 0 ? `${kills}K · ` : ''}
                              {deathEv ? `${deathEv[3]}@${fmtTime(deathEv[0])}` : 'Alive'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="panel-section">
                    <div className="section-label">
                      <span>Kill &amp; Storm Feed</span>
                      <span className="mono">{activeFeedCount}</span>
                    </div>
                    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                      {timelineEvents.list.map((e, idx) => {
                        const isReached = e.t <= state.playback.t;
                        return (
                          <button
                            key={`${e.uid}-${e.t}-${idx}`}
                            type="button"
                            onClick={() => {
                              dispatch({
                                type: 'SET_PLAYBACK',
                                playback: { t: e.t, playing: false },
                              });
                              dispatch({ type: 'SELECT_PLAYER', uid: e.uid });
                            }}
                            title={`Jump playback to ${fmtTime(e.t)} and focus ${e.bot ? `Bot ${e.uid}` : e.uid.slice(0, 8)}`}
                            style={{
                              width: '100%',
                              background: 'transparent',
                              border: 'none',
                              borderRadius: 4,
                              display: 'flex',
                              justifyContent: 'space-between',
                              padding: '4px 4px',
                              fontSize: 10.5,
                              opacity: isReached ? 1 : 0.42,
                              color: isReached ? 'var(--text-primary)' : 'var(--text-secondary)',
                              textAlign: 'left',
                            }}
                          >
                            <span className="mono" style={{ color: isReached ? 'var(--accent-volt)' : 'var(--text-muted)' }}>
                              {fmtTime(e.t)}
                            </span>
                            <span>{EVENT_LABELS[e.code]}</span>
                            <span className="mono" style={{ color: e.bot ? '#FFA726' : '#00E5FF' }}>
                              {e.bot ? `B:${e.uid}` : e.uid.slice(0, 6)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
