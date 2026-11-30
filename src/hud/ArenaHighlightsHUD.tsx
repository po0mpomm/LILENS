import React from 'react';
import { DesignerPreset, MapId, MapInfo } from '../types';

interface ArenaFinding {
  badge: string;
  headline: string;
  detail: string;
  u: number;
  v: number;
  preset: DesignerPreset;
  color: string;
}

const ARENA_FINDINGS: Record<string, ArenaFinding> = {
  AmbroseValley: {
    badge: 'AUDIT // SAFE LOOT ANOMALY',
    headline: 'West Compound Farm (474:1 Loot:Kill)',
    detail: 'Central river crossings hold 21.2% of kills; outer west valley has near-zero PvP.',
    u: 0.16,
    v: 0.52,
    preset: 'safe_loot',
    color: '#34d399',
  },
  Lockdown: {
    badge: 'AUDIT // CRITICAL STORM CHOKE',
    headline: 'NE Docks Storm Trap (3.31× Rate)',
    detail: '58.8% of all Lockdown storm deaths occur late in the Northeast sector.',
    u: 0.72,
    v: 0.74,
    preset: 'storm_traps',
    color: '#c084fc',
  },
  GrandRift: {
    badge: 'AUDIT // SEVERE ENGAGEMENT FUNNEL',
    headline: 'Mine Pit + Quarters (42.1% of Kills)',
    detail: 'Nearly half of all arena combat funnels into two central POIs.',
    u: 0.51,
    v: 0.52,
    preset: 'kill_chokes',
    color: '#ff3b5c',
  },
};

interface ArenaHighlightsHUDProps {
  activeMap: MapId;
  mapInfo: MapInfo | null;
  visible: boolean;
  onDismiss: () => void;
  onFlyToFinding: (u: number, v: number, preset: DesignerPreset) => void;
}

export const ArenaHighlightsHUD: React.FC<ArenaHighlightsHUDProps> = ({
  activeMap,
  mapInfo,
  visible,
  onDismiss,
  onFlyToFinding,
}) => {
  if (!visible) return null;
  const finding = ARENA_FINDINGS[activeMap];
  const relief =
    mapInfo && mapInfo.yMax !== undefined && mapInfo.yMin !== undefined
      ? (mapInfo.yMax - mapInfo.yMin).toFixed(1)
      : null;

  return (
    <div className="visor-dossier visor-glass visor-interactive">
      <div className="visor-dossier-top">
        <span style={{ color: finding?.color ?? '#d1ff00', fontWeight: 700 }}>
          {finding ? finding.badge : `ARENA // ${activeMap.toUpperCase()}`}
        </span>
        <button type="button" className="visor-btn" onClick={onDismiss} title="Dismiss">
          ✕
        </button>
      </div>
      <div className="visor-dossier-title">
        {finding ? finding.headline : activeMap}
      </div>
      <div className="visor-dossier-sub">
        {finding
          ? finding.detail
          : `${mapInfo?.scale ?? 0}u sector${relief ? ` · ${relief}u vertical relief` : ''}`}
      </div>
      {finding && (
        <button
          type="button"
          className="visor-btn active"
          style={{ marginTop: 8, width: '100%' }}
          onClick={() => onFlyToFinding(finding.u, finding.v, finding.preset)}
        >
          FLY TO FINDING →
        </button>
      )}
    </div>
  );
};
