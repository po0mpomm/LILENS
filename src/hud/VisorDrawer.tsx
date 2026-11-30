import React from 'react';
import { VirtualList } from '../dsa/VirtualList';
import { Ruler3DStats } from '../scene/SpatialTools3D';
import { LightingPreset } from '../scene/WorldCanvas';
import { ElevationProfileSVG } from './ElevationProfileSVG';
import {
  DayInfo,
  HeatmapLayer,
  MatchData,
  MatchMeta,
  MatchQuickFilter,
  SplitMode3D,
  ZoneRect,
} from '../types';

interface MatchesDrawerProps {
  open: boolean;
  days: DayInfo[];
  selectedDates: string[];
  matches: MatchMeta[];
  activeMatchId: string | null;
  searchQuery: string;
  quickFilter: MatchQuickFilter;
  onClose: () => void;
  onToggleDate: (iso: string) => void;
  onClearDates: () => void;
  onSearch: (q: string) => void;
  onQuickFilter: (f: MatchQuickFilter) => void;
  onSelectMatch: (id: string) => void;
}

export const MatchesDrawer: React.FC<MatchesDrawerProps> = ({
  open,
  days,
  selectedDates,
  matches,
  activeMatchId,
  searchQuery,
  quickFilter,
  onClose,
  onToggleDate,
  onClearDates,
  onSearch,
  onQuickFilter,
  onSelectMatch,
}) => {
  if (!open) return null;

  return (
    <aside className="visor-drawer left visor-glass visor-interactive">
      <div className="visor-drawer-head">
        <span>MATCH VAULT ({matches.length})</span>
        <button type="button" className="visor-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="visor-drawer-body">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          <button
            type="button"
            className={`visor-btn ${selectedDates.length === 0 ? 'active' : ''}`}
            onClick={onClearDates}
          >
            ALL DAYS
          </button>
          {days.map((d) => (
            <button
              key={d.iso}
              type="button"
              className={`visor-btn ${selectedDates.includes(d.iso) ? 'active-cyan' : ''}`}
              onClick={() => onToggleDate(d.iso)}
            >
              {d.label.toUpperCase()}
              {d.partial ? '*' : ''}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search match ID..."
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 4,
            padding: '6px 9px',
            color: '#f8fafc',
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            outline: 'none',
          }}
        />

        <div className="visor-pill-group" style={{ justifyContent: 'space-between' }}>
          {(
            [
              ['all', 'ALL'],
              ['bots', 'BOTS'],
              ['bot_only', '0H'],
              ['multi_human', '2+H'],
              ['storm', 'STORM'],
            ] as [MatchQuickFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`visor-btn ${quickFilter === id ? 'active' : ''}`}
              onClick={() => onQuickFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 9,
            color: '#64748b',
            letterSpacing: '0.04em',
            padding: '2px 2px 0',
          }}
        >
          H: HUMAN · B: BOT FILE · K: KILLS · L: LOOT · S: STORM
        </div>
        <div style={{ flex: 1, minHeight: 240 }}>
          <VirtualList<MatchMeta>
            items={matches}
            rowHeight={50}
            renderRow={(m) => {
              const active = m.id === activeMatchId;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMatch(m.id)}
                  style={{
                    width: '100%',
                    height: 46,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 3,
                    padding: '4px 8px',
                    borderRadius: 4,
                    border: active
                      ? '1px solid #d1ff00'
                      : '1px solid rgba(255,255,255,0.06)',
                    background: active
                      ? 'rgba(209, 255, 0, 0.1)'
                      : 'rgba(255,255,255,0.025)',
                    color: '#e2e8f0',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <span style={{ color: active ? '#d1ff00' : '#f8fafc', fontWeight: 600 }}>
                      {m.id.slice(0, 8)}
                    </span>
                    <span style={{ color: '#64748b' }}>
                      {Math.floor(m.dur / 60)}m {m.dur % 60}s
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, fontSize: 10, color: '#94a3b8' }}>
                    <span>{m.humans}H</span>
                    <span>{m.bots}B</span>
                    <span style={{ color: '#ff3b5c' }}>{m.kills}K</span>
                    <span style={{ color: '#34d399' }}>{m.loot}L</span>
                    {m.storm > 0 && <span style={{ color: '#c084fc' }}>{m.storm}S</span>}
                  </div>
                </button>
              );
            }}
          />
        </div>
      </div>
    </aside>
  );
};

interface InspectorDrawerProps {
  open: boolean;
  dimension?: '2d' | '3d';
  heatmap: HeatmapLayer;
  coverageMode: boolean;
  volumetricPillars: boolean;
  stormDome: boolean;
  showContours: boolean;
  showGrid: boolean;
  showKillArcs: boolean;
  verticalExag: number;
  lightingMode?: LightingPreset;
  splitMode?: SplitMode3D;
  zoneRect: ZoneRect | null;
  zoneStats: {
    matches: number;
    kills: number;
    deaths: number;
    storm: number;
    loot: number;
    topMatchId: string | null;
  } | null;
  rulerStats: Ruler3DStats | null;
  match: MatchData | null;
  onClose: () => void;
  onSetHeatmap: (h: HeatmapLayer) => void;
  onToggleCoverage: () => void;
  onToggleVolumetric: () => void;
  onToggleStormDome: () => void;
  onToggleContours: () => void;
  onToggleGrid: () => void;
  onToggleKillArcs: () => void;
  onSetVerticalExag: (v: number) => void;
  onSetLightingMode?: (m: LightingPreset) => void;
  onSetSplitMode?: (m: SplitMode3D) => void;
  onClearZone: () => void;
  onInspectMatch: (id: string) => void;
  onClearRuler: () => void;
  onFlyToEvent: (u: number, v: number, t: number) => void;
}

export const InspectorDrawer: React.FC<InspectorDrawerProps> = ({
  open,
  dimension = '3d',
  heatmap,
  coverageMode,
  volumetricPillars,
  stormDome,
  showContours,
  showGrid,
  showKillArcs,
  verticalExag,
  lightingMode = 'overcast',
  splitMode = 'off',
  zoneRect,
  zoneStats,
  rulerStats,
  match,
  onClose,
  onSetHeatmap,
  onToggleCoverage,
  onToggleVolumetric,
  onToggleStormDome,
  onToggleContours,
  onToggleGrid,
  onToggleKillArcs,
  onSetVerticalExag,
  onSetLightingMode,
  onSetSplitMode,
  onClearZone,
  onInspectMatch,
  onClearRuler,
  onFlyToEvent,
}) => {
  if (!open) return null;

  const killFeed = match
    ? match.players
        .flatMap((p) =>
          p.ev
            .filter((e) => e[3] === 'K' || e[3] === 'BK' || e[3] === 'S')
            .map((e) => ({ uid: p.uid, t: e[0], u: e[1], v: e[2], code: e[3] }))
        )
        .sort((a, b) => a.t - b.t)
    : [];

  return (
    <aside className="visor-drawer right visor-glass visor-interactive">
      <div className="visor-drawer-head">
        <span>3D TACTICAL INSPECTOR</span>
        <button type="button" className="visor-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <div className="visor-drawer-body">
        <div>
          <div style={{ fontSize: 10, color: '#64748b', marginBottom: 6, fontFamily: 'var(--font-mono)' }}>
            HEATMAP & COVERAGE LAYER
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
            {(['off', 'traffic', 'kill', 'death', 'storm', 'loot'] as HeatmapLayer[]).map((l) => (
              <button
                key={l}
                type="button"
                className={`visor-btn ${heatmap === l && !coverageMode ? 'active' : ''}`}
                style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                onClick={() => onSetHeatmap(l)}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`visor-btn ${coverageMode ? 'active-cyan' : ''}`}
            style={{ width: '100%', marginTop: 6, border: '1px solid rgba(255,255,255,0.08)' }}
            onClick={onToggleCoverage}
          >
            IGNORED GROUND (0-TRAFFIC COVERAGE)
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
          }}
        >
          <div style={{ fontSize: 10, color: '#64748b', fontFamily: 'var(--font-mono)' }}>
            3D WORLD LAYERS {dimension === '2d' ? '(3D ONLY)' : ''}
          </div>
          {[
            ['3D Volumetric Pillars', volumetricPillars, onToggleVolumetric],
            ['Animated Storm Barrier', stormDome, onToggleStormDome],
            ['Topographic Contours', showContours, onToggleContours],
            ['Sector Grid (A1–H8)', showGrid, onToggleGrid],
            ['BVH Ballistic Kill Arcs', showKillArcs, onToggleKillArcs],
          ].map(([label, val, fn]) => (
            <button
              key={label as string}
              type="button"
              onClick={fn as () => void}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 8px',
                borderRadius: 4,
                border: '1px solid rgba(255,255,255,0.08)',
                background: val ? 'rgba(45, 212, 191, 0.12)' : 'rgba(255,255,255,0.02)',
                color: val ? '#2dd4bf' : '#94a3b8',
                fontFamily: 'var(--font-mono)',
                fontSize: 11,
                cursor: 'pointer',
              }}
            >
              <span>{label as string}</span>
              <span>{val ? 'ON' : 'OFF'}</span>
            </button>
          ))}

          <label
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              color: '#94a3b8',
              marginTop: 4,
            }}
          >
            <span>TERRAIN RELIEF EXAGGERATION: {verticalExag.toFixed(1)}x</span>
            <input
              type="range"
              min={0.8}
              max={3.5}
              step={0.1}
              value={verticalExag}
              onChange={(e) => onSetVerticalExag(Number(e.target.value))}
              style={{ accentColor: '#d1ff00' }}
            />
          </label>

          {onSetLightingMode && (
            <div style={{ marginTop: 6 }}>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4, fontFamily: 'var(--font-mono)' }}>
                ATMOSPHERE &amp; VISION
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                {(
                  [
                    ['overcast', 'OVERCAST'],
                    ['golden', 'GOLDEN'],
                    ['night', 'NIGHT OPS'],
                  ] as [LightingPreset, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`visor-btn ${lightingMode === id ? 'active-cyan' : ''}`}
                    style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                    onClick={() => onSetLightingMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {onSetSplitMode && (
            <div style={{ marginTop: 6, pointerEvents: 'auto', opacity: 1 }}>
              <div style={{ fontSize: 10, color: '#64748b', marginBottom: 4, fontFamily: 'var(--font-mono)' }}>
                SPLIT-SCREEN WIPE LENS (2D + 3D)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                {(
                  [
                    ['off', 'OFF'],
                    ['risk', 'KILLS / TRAFFIC'],
                    ['dates', 'DAY A / DAY B'],
                    ['phase', '0-3M / 3M+'],
                    ['actors', 'HUM / BOT'],
                  ] as [SplitMode3D, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`visor-btn ${splitMode === id ? 'active' : ''}`}
                    style={{ border: '1px solid rgba(255,255,255,0.08)' }}
                    onClick={() => onSetSplitMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {zoneRect && zoneStats && (
          <div
            style={{
              border: '1px solid rgba(209, 255, 0, 0.35)',
              background: 'rgba(209, 255, 0, 0.05)',
              borderRadius: 4,
              padding: 10,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ color: '#d1ff00', fontWeight: 700 }}>3D ZONE VOLUME</span>
              <button type="button" className="visor-btn" onClick={onClearZone}>
                CLEAR
              </button>
            </div>
            <div>
              LOOT:KILL{' '}
              <strong style={{ color: '#d1ff00' }}>
                {zoneStats.kills > 0
                  ? (zoneStats.loot / zoneStats.kills).toFixed(1)
                  : zoneStats.loot > 0
                    ? 'INF'
                    : '0'}
              </strong>{' '}
              · {zoneStats.matches} MATCHES
            </div>
            <div style={{ color: '#94a3b8', marginTop: 4 }}>
              {zoneStats.kills}K · {zoneStats.deaths}D · {zoneStats.storm}S · {zoneStats.loot}L
            </div>
            {zoneStats.topMatchId && (
              <button
                type="button"
                className="visor-btn active"
                style={{ width: '100%', marginTop: 8 }}
                onClick={() => onInspectMatch(zoneStats.topMatchId!)}
              >
                INSPECT TOP MATCH ({zoneStats.topMatchId.slice(0, 6)})
              </button>
            )}
          </div>
        )}

        {rulerStats && (
          <div
            style={{
              border: '1px solid rgba(45, 212, 191, 0.35)',
              background: 'rgba(45, 212, 191, 0.06)',
              borderRadius: 4,
              padding: 10,
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span style={{ color: '#2dd4bf', fontWeight: 700 }}>LASER SIGHTLINE</span>
              <button type="button" className="visor-btn" onClick={onClearRuler}>
                CLEAR
              </button>
            </div>
            <div>HORIZ: {rulerStats.horizDist.toFixed(1)}u</div>
            <div>
              ΔY ELEV: {rulerStats.deltaY >= 0 ? '+' : ''}
              {rulerStats.deltaY.toFixed(1)}u
            </div>
            <div>3D SLOPE: {rulerStats.slopeDist.toFixed(1)}u</div>
            <div style={{ color: rulerStats.clearLOS ? '#2dd4bf' : '#ff3b5c', fontWeight: 700, marginBottom: 6 }}>
              BVH LOS: {rulerStats.clearLOS ? 'CLEAR SIGHTLINE' : 'TERRAIN BLOCKED'}
            </div>
            <ElevationProfileSVG profile={rulerStats.profile} clearLOS={rulerStats.clearLOS} />
          </div>
        )}

        {killFeed.length > 0 && (
          <div>
            <div style={{ fontSize: 10, color: '#64748b', marginBottom: 6, fontFamily: 'var(--font-mono)' }}>
              KILL & STORM FEED ({killFeed.length}) — CLICK TO FLY
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {killFeed.slice(0, 30).map((kf, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => onFlyToEvent(kf.u, kf.v, kf.t)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '5px 8px',
                    borderRadius: 3,
                    border: '1px solid rgba(255,255,255,0.06)',
                    background: 'rgba(255,255,255,0.02)',
                    color: '#e2e8f0',
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ color: '#d1ff00' }}>
                    {Math.floor(kf.t / 60)}:{String(kf.t % 60).padStart(2, '0')}
                  </span>
                  <span>{kf.code === 'S' ? 'STORM' : kf.code === 'BK' ? 'BOT KILL' : 'KILL'}</span>
                  <span style={{ color: '#2dd4bf' }}>{kf.uid.slice(0, 6)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
