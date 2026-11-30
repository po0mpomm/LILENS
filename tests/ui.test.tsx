import type React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { sanitizeToolForDimension } from '../src/state';
import { WebGLErrorBoundary } from '../src/scene/WorldCanvas';
import { TacticalTopBar } from '../src/hud/TacticalTopBar';
import { RaidTimelineHUD } from '../src/hud/RaidTimelineHUD';
import { InspectorDrawer, MatchesDrawer } from '../src/hud/VisorDrawer';
import { DevTelemetryHUD } from '../src/hud/DevTelemetryHUD';
import { CommandPalette } from '../src/hud/CommandPalette';
import { ArenaHighlightsHUD } from '../src/hud/ArenaHighlightsHUD';
import { AuditModal } from '../src/hud/AuditModal';
import { ElevationProfileSVG } from '../src/hud/ElevationProfileSVG';
import { IndexData, MatchData } from '../src/types';

const MOCK_INDEX: IndexData = {
  generated: '2026-02-14T00:00:00Z',
  maxDur: 600,
  days: [
    { iso: '2026-02-10', label: 'Feb 10', matches: 2, partial: false },
    { iso: '2026-02-14', label: 'Feb 14', matches: 1, partial: true },
  ],
  maps: {
    AmbroseValley: { image: 'maps/AmbroseValley.webp', w: 2048, h: 2048, scale: 900, originX: -370, originZ: -473 },
    GrandRift: { image: 'maps/GrandRift.webp', w: 2048, h: 2046, scale: 581, originX: -290, originZ: -290 },
  },
  matches: [
    { id: 'match-001', map: 'AmbroseValley', date: '2026-02-10', dur: 420, humans: 1, bots: 4, kills: 3, deaths: 2, storm: 1, loot: 9 },
    { id: 'match-002', map: 'GrandRift', date: '2026-02-14', dur: 300, humans: 2, bots: 2, kills: 5, deaths: 1, storm: 0, loot: 6 },
  ],
};

const MOCK_MATCH: MatchData = {
  id: 'match-001',
  map: 'AmbroseValley',
  date: '2026-02-10',
  dur: 420,
  players: [
    {
      uid: 'human-abcd1234',
      bot: false,
      path: [[0, 0.2, 0.2], [120, 0.5, 0.5]],
      ev: [
        [45, 0.4, 0.4, 'BK', 0],
        [95, 0.45, 0.45, 'L', 0],
        [300, 0.5, 0.5, 'S', 0],
      ],
    },
    {
      uid: '9912',
      bot: true,
      path: [[0, 0.4, 0.4], [45, 0.4, 0.4]],
      ev: [[45, 0.4, 0.4, 'BD', 0]],
    },
  ],
};

describe('3D Diegetic Visor HUD Integration', () => {
  it('sanitizes 3D-only spatial tools to pan when switching to 2D', () => {
    expect(sanitizeToolForDimension('sightline', '2d')).toBe('pan');
    expect(sanitizeToolForDimension('storm', '2d')).toBe('pan');
    expect(sanitizeToolForDimension('zone', '2d')).toBe('zone');
    expect(sanitizeToolForDimension('ruler', '2d')).toBe('ruler');
    expect(sanitizeToolForDimension('sightline', '3d')).toBe('sightline');
    expect(sanitizeToolForDimension('storm', '3d')).toBe('storm');
  });

  it('renders TacticalTopBar, MatchesDrawer, RaidTimelineHUD, InspectorDrawer, and DevTelemetryHUD', () => {
    const matchesHtml = renderToStaticMarkup(
      <MatchesDrawer
        open={true}
        days={MOCK_INDEX.days}
        selectedDates={[]}
        matches={MOCK_INDEX.matches}
        activeMatchId="match-001"
        searchQuery=""
        quickFilter="all"
        onClose={() => { }}
        onToggleDate={() => { }}
        onClearDates={() => { }}
        onSearch={() => { }}
        onQuickFilter={() => { }}
        onSelectMatch={() => { }}
      />
    );
    expect(matchesHtml).toContain('MATCH VAULT');
    expect(matchesHtml).toContain('FEB 14*');
    expect(matchesHtml).toContain('match-00');
    const topHtml = renderToStaticMarkup(
      <TacticalTopBar
        maps={MOCK_INDEX.maps}
        activeMap="AmbroseValley"
        dimension="3d"
        mode="match"
        cameraMode="pov"
        activeTool="ruler"
        bearingDeg={45}
        matchesOpen={false}
        layersOpen={false}
        devHudOpen={true}
        onSelectMap={() => { }}
        onSetDimension={() => { }}
        onSetMode={() => { }}
        onSetCameraMode={() => { }}
        onSetTool={() => { }}
        onTopDownSnap={() => { }}
        onResetCamera={() => { }}
        onToggleMatches={() => { }}
        onToggleLayers={() => { }}
        onToggleDevHud={() => { }}
      />
    );
    expect(topHtml).toContain('LILA BLACK // 3D');
    expect(topHtml).toContain('FPP');
    expect(topHtml).toContain('LASER LOS');
    expect(topHtml).toContain('045°');

    const timelineHtml = renderToStaticMarkup(
      <RaidTimelineHUD
        mode="explore"
        activePreset="kill_chokes"
        coverageMode={false}
        match={null}
        playback={{ t: 0, playing: false, speed: 5, loop: false }}
        kpis={{ matches: 566, kills: 1774, deaths: 504, loot: 8988 }}
        onApplyPreset={() => { }}
        onToggleCoverage={() => { }}
        onTogglePlay={() => { }}
        onSeek={() => { }}
        onSetSpeed={() => { }}
        onToggleLoop={() => { }}
      />
    );
    expect(timelineHtml).toContain('KILL CHOKES');
    expect(timelineHtml).toContain('DEAD ZONES');

    const inspectorHtml = renderToStaticMarkup(
      <InspectorDrawer
        open={true}
        heatmap="kill"
        coverageMode={false}
        volumetricPillars={true}
        stormDome={false}
        showContours={true}
        showGrid={false}
        showKillArcs={true}
        verticalExag={1.6}
        zoneRect={null}
        zoneStats={null}
        rulerStats={null}
        match={MOCK_MATCH}
        onClose={() => { }}
        onSetHeatmap={() => { }}
        onToggleCoverage={() => { }}
        onToggleVolumetric={() => { }}
        onToggleStormDome={() => { }}
        onToggleContours={() => { }}
        onToggleGrid={() => { }}
        onToggleKillArcs={() => { }}
        onSetVerticalExag={() => { }}
        onClearZone={() => { }}
        onInspectMatch={() => { }}
        onClearRuler={() => { }}
        onFlyToEvent={() => { }}
      />
    );
    expect(inspectorHtml).toContain('3D TACTICAL INSPECTOR');
    expect(inspectorHtml).toContain('IGNORED GROUND');

    const devHtml = renderToStaticMarkup(
      <DevTelemetryHUD
        open={true}
        activeMap="AmbroseValley"
        mode="match"
        cameraMode="pov"
        hoverInfo={null}
        match={MOCK_MATCH}
        verticalExag={1.6}
        eventCount={3}
      />
    );
    expect(devHtml).toContain('DEV TELEMETRY // BVH + R3F');

    const cmdkHtml = renderToStaticMarkup(
      <CommandPalette
        open={true}
        maps={['AmbroseValley', 'Lockdown']}
        matches={MOCK_INDEX.matches}
        onClose={() => { }}
        onSelectMap={() => { }}
        onApplyPreset={() => { }}
        onToggleCoverage={() => { }}
        onSetDimension={() => { }}
        onFlyFinding={() => { }}
        onSelectMatch={() => { }}
      />
    );
    expect(cmdkHtml).toContain('Lockdown NE Storm Trap');
    expect(cmdkHtml).toContain('Replay match-00');

    const dossierHtml = renderToStaticMarkup(
      <ArenaHighlightsHUD
        activeMap="Lockdown"
        mapInfo={MOCK_INDEX.maps.AmbroseValley}
        visible={true}
        onDismiss={() => { }}
        onFlyToFinding={() => { }}
      />
    );
    expect(dossierHtml).toContain('NE Docks Storm Trap');
    expect(dossierHtml).toContain('FLY TO FINDING');

    const auditHtml = renderToStaticMarkup(
      <AuditModal
        open={true}
        activeMap="Lockdown"
        report={{
          grade: 'B',
          giniKill: 0.62,
          deadArtPct: 28.4,
          humanBotCorr: 0.54,
          stormSharePct: 9.94,
          hottestSector: { label: 'D4', u: 0.44, v: 0.56, kills: 42 },
          deadestSector: { label: 'A1', u: 0.06, v: 0.94, traffic: 0 },
          exfils: [{ u: 0.7, v: 0.3, count: 4 }],
        }}
        showExfils={false}
        onClose={() => { }}
        onFlyToSector={() => { }}
        onToggleExfils={() => { }}
        onDropFile={async () => { }}
      />
    );
    expect(auditHtml).toContain('LEVEL DESIGN AUDIT');
    expect(auditHtml).toContain('DROP RAW .nakama-0 PARQUET');

    const elevHtml = renderToStaticMarkup(
      <ElevationProfileSVG
        clearLOS={false}
        profile={[
          { f: 0, terrainRawY: 110, rayRawY: 112 },
          { f: 0.5, terrainRawY: 125, rayRawY: 114 },
          { f: 1, terrainRawY: 115, rayRawY: 117 },
        ]}
      />
    );
    expect(elevHtml).toContain('<polyline');
    expect(elevHtml).toContain('#ff3b5c');

    expect(WebGLErrorBoundary.getDerivedStateFromError()).toEqual({ hasError: true });
    const boundary = new WebGLErrorBoundary({ children: null, onFallback2D: () => {} });
    boundary.state = { hasError: true };
    const fallbackHtml = renderToStaticMarkup(boundary.render() as React.ReactElement);
    expect(fallbackHtml).toContain('3D WEBGL UNAVAILABLE ON THIS DEVICE');
    expect(fallbackHtml).toContain('SWITCH TO 2D ORTHOGRAPHIC');
  });
});
