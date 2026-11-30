import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StateProvider } from '../src/state';
import { Header } from '../src/components/Header';
import { Sidebar } from '../src/components/Sidebar';
import { RightPanel } from '../src/components/RightPanel';
import { BottomDock } from '../src/components/BottomDock';
import { PlaybackBar } from '../src/components/PlaybackBar';
import { TacticalTopBar } from '../src/hud/TacticalTopBar';
import { RaidTimelineHUD } from '../src/hud/RaidTimelineHUD';
import { InspectorDrawer } from '../src/hud/VisorDrawer';
import { DevTelemetryHUD } from '../src/hud/DevTelemetryHUD';
import { CommandPalette } from '../src/hud/CommandPalette';
import { ArenaHighlightsHUD } from '../src/hud/ArenaHighlightsHUD';
import { AuditModal } from '../src/hud/AuditModal';
import { ElevationProfileSVG } from '../src/hud/ElevationProfileSVG';
import { AggregateEvent, IndexData, MatchData, MatchMeta } from '../src/types';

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

const MOCK_AGG: AggregateEvent[] = [
  { matchId: 'match-001', t: 45, u: 0.4, v: 0.4, code: 'BK', isBot: false, isDup: false },
  { matchId: 'match-001', t: 95, u: 0.45, v: 0.45, code: 'L', isBot: false, isDup: false },
  { matchId: 'match-001', t: 300, u: 0.5, v: 0.5, code: 'S', isBot: false, isDup: false },
];

describe('Spatial HUD UI Integration', () => {
  it('renders Header with map picker, 2D/2.5D projection switch, and Pan/Zone/Ruler tools', () => {
    const html = renderToStaticMarkup(
      <StateProvider>
        <Header
          indexData={MOCK_INDEX}
          filteredMatches={MOCK_INDEX.matches as MatchMeta[]}
          onExportPng={() => {}}
          onOpenHelp={() => {}}
        />
      </StateProvider>
    );
    expect(html).toContain('LILA BLACK');
    expect(html).toContain('AmbroseValley');
    expect(html).toContain('GrandRift');
    expect(html).toContain('2D');
    expect(html).toContain('3D');
    expect(html).not.toContain('2.5D');
    expect(html).toContain('Zone');
    expect(html).toContain('Ruler');
  });

  it('renders Sidebar with All date chip, partial day tag, actors, and match list', () => {
    const html = renderToStaticMarkup(
      <StateProvider>
        <Sidebar
          indexData={MOCK_INDEX}
          displayedMatches={MOCK_INDEX.matches as MatchMeta[]}
          loadingIndex={false}
        />
      </StateProvider>
    );
    expect(html).toContain('All (2d)');
    expect(html).toContain('Feb 14');
    expect(html).toContain('partial');
    expect(html).toContain('Humans');
    expect(html).toContain('Bots');
    expect(html).toContain('match-00');
  });

  it('renders RightPanel tabs, BottomDock designer presets, and Match PlaybackBar', () => {
    const inspectorHtml = renderToStaticMarkup(
      <StateProvider>
        <RightPanel
          displayedMatches={MOCK_INDEX.matches as MatchMeta[]}
          aggEvents={MOCK_AGG}
          allowedMatchIds={null}
          activeMatch={MOCK_MATCH}
          maxDur={MOCK_INDEX.maxDur}
        />
      </StateProvider>
    );
    expect(inspectorHtml).toContain('Telemetry Inspector');
    expect(inspectorHtml).toContain('Zone &amp; Stats');
    expect(inspectorHtml).toContain('Gaussian KDE Heatmap');

    const dockHtml = renderToStaticMarkup(
      <StateProvider>
        <BottomDock
          indexData={MOCK_INDEX}
          displayedMatches={MOCK_INDEX.matches as MatchMeta[]}
          activeMatch={MOCK_MATCH}
        />
      </StateProvider>
    );
    expect(dockHtml).toContain('Kill Chokes');
    expect(dockHtml).toContain('Storm Traps');
    expect(dockHtml).toContain('Safe Loot');
    expect(dockHtml).toContain('Rare 2H');
    expect(dockHtml).toContain('Bot Swarm');

    const playbackHtml = renderToStaticMarkup(
      <StateProvider>
        <PlaybackBar match={MOCK_MATCH} />
      </StateProvider>
    );
    expect(playbackHtml).toContain('Match timeline playback');
    expect(playbackHtml).toContain('20×');
  });
});

describe('3D Diegetic Visor HUD Integration', () => {
  it('renders TacticalTopBar, RaidTimelineHUD, InspectorDrawer, and DevTelemetryHUD', () => {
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
        onSelectMap={() => {}}
        onSetDimension={() => {}}
        onSetMode={() => {}}
        onSetCameraMode={() => {}}
        onSetTool={() => {}}
        onTopDownSnap={() => {}}
        onResetCamera={() => {}}
        onToggleMatches={() => {}}
        onToggleLayers={() => {}}
        onToggleDevHud={() => {}}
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
        onApplyPreset={() => {}}
        onToggleCoverage={() => {}}
        onTogglePlay={() => {}}
        onSeek={() => {}}
        onSetSpeed={() => {}}
        onToggleLoop={() => {}}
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
        onClose={() => {}}
        onSetHeatmap={() => {}}
        onToggleCoverage={() => {}}
        onToggleVolumetric={() => {}}
        onToggleStormDome={() => {}}
        onToggleContours={() => {}}
        onToggleGrid={() => {}}
        onToggleKillArcs={() => {}}
        onSetVerticalExag={() => {}}
        onClearZone={() => {}}
        onInspectMatch={() => {}}
        onClearRuler={() => {}}
        onFlyToEvent={() => {}}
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
        onClose={() => {}}
        onSelectMap={() => {}}
        onApplyPreset={() => {}}
        onToggleCoverage={() => {}}
        onSetDimension={() => {}}
        onFlyFinding={() => {}}
        onSelectMatch={() => {}}
      />
    );
    expect(cmdkHtml).toContain('Lockdown NE Storm Trap');
    expect(cmdkHtml).toContain('Replay match-00');

    const dossierHtml = renderToStaticMarkup(
      <ArenaHighlightsHUD
        activeMap="Lockdown"
        mapInfo={MOCK_INDEX.maps.AmbroseValley}
        visible={true}
        onDismiss={() => {}}
        onFlyToFinding={() => {}}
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
        onClose={() => {}}
        onFlyToSector={() => {}}
        onToggleExfils={() => {}}
        onDropFile={async () => {}}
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
  });
});
