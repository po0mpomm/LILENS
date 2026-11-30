import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DesignerPreset, MapId, MatchMeta } from '../types';

export interface CommandAction {
  id: string;
  group: 'FINDINGS' | 'ARENAS' | 'PRESETS' | 'CAMERA' | 'MATCHES';
  title: string;
  subtitle: string;
  accent?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  maps: MapId[];
  matches: MatchMeta[];
  onClose: () => void;
  onSelectMap: (m: MapId) => void;
  onApplyPreset: (p: DesignerPreset) => void;
  onToggleCoverage: () => void;
  onSetDimension: (d: '2d' | '3d') => void;
  onFlyFinding: (map: MapId, u: number, v: number, preset: DesignerPreset) => void;
  onSelectMatch: (id: string, map: MapId) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  maps,
  matches,
  onClose,
  onSelectMap,
  onApplyPreset,
  onToggleCoverage,
  onSetDimension,
  onFlyFinding,
  onSelectMatch,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const commands = useMemo<CommandAction[]>(() => {
    const q = query.trim().toLowerCase();
    const base: CommandAction[] = [
      {
        id: 'finding-lockdown-storm',
        group: 'FINDINGS',
        title: 'Lockdown NE Storm Trap (3.31x Rate)',
        subtitle: '58.8% of storm deaths cluster in NE docks · Fly camera & load Storm layer',
        accent: '#c084fc',
        run: () => onFlyFinding('Lockdown', 0.72, 0.74, 'storm_traps'),
      },
      {
        id: 'finding-ambrose-loot',
        group: 'FINDINGS',
        title: 'AmbroseValley Far-West Safe Loot Farm (474:1)',
        subtitle: 'High loot volume with near-zero PvP · Fly camera & load Safe Loot layer',
        accent: '#34d399',
        run: () => onFlyFinding('AmbroseValley', 0.16, 0.52, 'safe_loot'),
      },
      {
        id: 'finding-grandrift-funnel',
        group: 'FINDINGS',
        title: 'GrandRift Mine Pit & Quarters Funnel (42.1% Kills)',
        subtitle: 'Central engagement choke · Fly camera & load Kill Chokes layer',
        accent: '#ff3b5c',
        run: () => onFlyFinding('GrandRift', 0.51, 0.52, 'kill_chokes'),
      },
      ...maps.map((m) => ({
        id: `arena-${m}`,
        group: 'ARENAS' as const,
        title: `Switch Arena → ${m}`,
        subtitle: 'Load 256x256 PBR heightfield & telemetry index',
        accent: '#2dd4bf',
        run: () => onSelectMap(m),
      })),
      {
        id: 'preset-kills',
        group: 'PRESETS',
        title: 'Preset: Kill Chokes',
        subtitle: 'Surface dominant combat engagement corridors',
        accent: '#ff3b5c',
        run: () => onApplyPreset('kill_chokes'),
      },
      {
        id: 'preset-storm',
        group: 'PRESETS',
        title: 'Preset: Storm Traps',
        subtitle: 'Isolate late-raid storm deaths + Storm Barrier',
        accent: '#c084fc',
        run: () => onApplyPreset('storm_traps'),
      },
      {
        id: 'preset-loot',
        group: 'PRESETS',
        title: 'Preset: Safe Loot Routes',
        subtitle: 'High-value human loot paths with low conflict',
        accent: '#34d399',
        run: () => onApplyPreset('safe_loot'),
      },
      {
        id: 'preset-coverage',
        group: 'PRESETS',
        title: 'Layer: Ignored Ground (Dead Zones)',
        subtitle: 'Highlight 0-traffic unvisited level geometry',
        accent: '#2dd4bf',
        run: () => onToggleCoverage(),
      },
      {
        id: 'dim-3d',
        group: 'CAMERA',
        title: 'Switch View → 3D PBR World',
        subtitle: 'Realistic terrain relief, volumetric columns & FPP replay',
        accent: '#d1ff00',
        run: () => onSetDimension('3d'),
      },
      {
        id: 'dim-2d',
        group: 'CAMERA',
        title: 'Switch View → 2D Orthographic',
        subtitle: 'Clean top-down clusters & KDE',
        accent: '#d1ff00',
        run: () => onSetDimension('2d'),
      },
    ];

    const filteredBase = q
      ? base.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.subtitle.toLowerCase().includes(q) ||
            c.group.toLowerCase().includes(q)
        )
      : base;

    const matchHits = matches
      .filter((m) => !q || m.id.toLowerCase().includes(q) || m.map.toLowerCase().includes(q))
      .slice(0, q ? 8 : 4)
      .map<CommandAction>((m) => ({
        id: `match-${m.id}`,
        group: 'MATCHES',
        title: `Replay ${m.id.slice(0, 8)} (${m.map})`,
        subtitle: `${Math.floor(m.dur / 60)}m ${m.dur % 60}s · ${m.humans}H ${m.bots}B · ${m.kills}K ${m.loot}L`,
        accent: '#d1ff00',
        run: () => onSelectMatch(m.id, m.map),
      }));

    return [...filteredBase, ...matchHits];
  }, [
    query,
    maps,
    matches,
    onFlyFinding,
    onSelectMap,
    onApplyPreset,
    onToggleCoverage,
    onSetDimension,
    onSelectMatch,
  ]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(commands.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && commands[activeIdx]) {
      e.preventDefault();
      commands[activeIdx].run();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="cmdk-backdrop visor-interactive" onClick={onClose}>
      <div className="cmdk-modal visor-glass" onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-input-row">
          <span className="cmdk-badge">CMD</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to arena, level-design finding, match ID, or camera mode..."
            className="cmdk-input"
          />
          <button type="button" className="visor-btn" onClick={onClose}>
            ESC
          </button>
        </div>

        <div className="cmdk-list">
          {commands.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: '#64748b', fontSize: 12 }}>
              No matching commands or match IDs
            </div>
          ) : (
            commands.map((cmd, idx) => (
              <button
                key={cmd.id}
                type="button"
                className={`cmdk-item ${idx === activeIdx ? 'selected' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  cmd.run();
                  onClose();
                }}
              >
                <span
                  className="cmdk-group"
                  style={{ color: cmd.accent ?? '#94a3b8' }}
                >
                  {cmd.group}
                </span>
                <div className="cmdk-text">
                  <div className="cmdk-title">{cmd.title}</div>
                  <div className="cmdk-sub">{cmd.subtitle}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
