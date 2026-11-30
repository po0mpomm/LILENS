import { describe, expect, it } from 'vitest';
import { clampPan, fitMapToViewport, screenToUv, uvToScreen, uvToWorld, uvWorldDistance } from '../src/lib/mapping';
import { getPlayerDeathTime, positionAtTime, positionAtTime3D } from '../src/lib/interp';
import { sampleTerrainHeight, uvToWorldXZ, worldXZToUv } from '../src/scene/coord3D';
import { isPointInPolarFan } from '../src/scene/SightlineIsovist3D';
import { computeGini, computeMapHealthAudit, inferExfilZones } from '../src/lib/mapHealthAudit';
import { buildRaidChronicle } from '../src/lib/raidChronicle';
import {
  buildExploreGridFromEvents,
  buildMatchGrid,
  getHeatmapGradientCss,
  GRID_SIZE,
  sumGrids,
  sumTimedTrafficGrids,
  uvToGridIndex,
} from '../src/lib/heat';
import { parseStateFromQuery, serializeStateToQuery } from '../src/lib/url';
import { THEME } from '../src/lib/theme';
import { PackedHilbertRTree } from '../src/dsa/SpatialIndex';
import { clusterVisibleEvents } from '../src/dsa/ClusterIndex';
import { gaussianBlurKDE } from '../src/dsa/GaussianKDE';
import { lowerBound, rdpSimplifyPath, upperBound } from '../src/dsa/BinaryTimeline';
import { AggregateEvent, AppState, MatchData, PlayerData } from '../src/types';

describe('mapping.ts (dynamic MapInfo)', () => {
  it('maps canonical AmbroseValley worked example to ~(78, 890) and recovers world coords', () => {
    const cfg = { scale: 900, originX: -370, originZ: -473 };
    const u = Number(((-301.45 - cfg.originX) / cfg.scale).toFixed(4));
    const v = Number(((-355.55 - cfg.originZ) / cfg.scale).toFixed(4));
    expect(u).toBeCloseTo(0.0762, 4);
    expect(v).toBeCloseTo(0.1305, 4);

    const fit = { baseX: 0, baseY: 0, drawnW: 1024, drawnH: 1024 };
    const { sx, sy } = uvToScreen(u, v, fit, 1, 0, 0);
    expect(sx).toBeCloseTo(78, 0);
    expect(sy).toBeCloseTo(890, 0);

    const back = screenToUv(sx, sy, fit, 1, 0, 0);
    expect(back.u).toBeCloseTo(u, 4);
    expect(back.v).toBeCloseTo(v, 4);

    const world = uvToWorld(u, v, cfg);
    expect(world.x).toBeCloseTo(-301.45, 0);
    expect(world.z).toBeCloseTo(-355.55, 0);
    expect(uvWorldDistance(0, 0, 1, 0, 900)).toBeCloseTo(900, 4);

    const isoScreen = uvToScreen(0.37, 0.64, fit, 2.3, -120, 65, 'iso');
    const isoBack = screenToUv(isoScreen.sx, isoScreen.sy, fit, 2.3, -120, 65, 'iso');
    expect(isoBack.u).toBeCloseTo(0.37, 5);
    expect(isoBack.v).toBeCloseTo(0.64, 5);

    // Closed-form cluster focus centering in 2.5D Isometric mode
    const atZeroPan = uvToScreen(0.37, 0.64, fit, 3.0, 0, 0, 'iso');
    const panToCenter = uvToScreen(0.37, 0.64, fit, 3.0, 640 - atZeroPan.sx, 360 - atZeroPan.sy, 'iso');
    expect(panToCenter.sx).toBeCloseTo(640, 4);
    expect(panToCenter.sy).toBeCloseTo(360, 4);

    // Distinct marker hues between Kills and Deaths
    expect(THEME.deathMarker.fillColor).not.toBe(THEME.killMarker.color);
  });

  it('preserves non-square aspect ratio and safe panel insets dynamically', () => {
    const fit = fitMapToViewport(1000, 1000, 2048, 2046);
    expect(fit.drawnW / fit.drawnH).toBeCloseTo(2048 / 2046, 5);

    const insetFit = fitMapToViewport(1280, 800, 2048, 2048, { left: 302, right: 326 });
    expect(insetFit.baseX).toBeGreaterThanOrEqual(302);
    expect(insetFit.baseX + insetFit.drawnW).toBeLessThanOrEqual(1280 - 326 + 1e-6);

    // Distinct semantic heatmap gradients per layer
    const layers = ['traffic', 'kill', 'death', 'storm', 'loot'] as const;
    const gradients = new Set(layers.map((l) => getHeatmapGradientCss(l)));
    expect(gradients.size).toBe(5);
  });
});

describe('DSA: PackedHilbertRTree', () => {
  it('matches brute-force range and nearest-neighbor queries on 500 random points', () => {
    const N = 500;
    const coords = new Float32Array(N * 2);
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let i = 0; i < N; i++) {
      coords[i * 2] = rand();
      coords[i * 2 + 1] = rand();
    }

    const tree = new PackedHilbertRTree(coords, 16);

    const rangeHits = new Set(tree.range(0.25, 0.3, 0.55, 0.7));
    const bruteHits = new Set<number>();
    for (let i = 0; i < N; i++) {
      const u = coords[i * 2];
      const v = coords[i * 2 + 1];
      if (u >= 0.25 && u <= 0.55 && v >= 0.3 && v <= 0.7) bruteHits.add(i);
    }
    expect(rangeHits).toEqual(bruteHits);

    const qU = 0.52;
    const qV = 0.48;
    const maxD = 0.12;
    const nn = tree.nearest(qU, qV, maxD);
    let bestIdx = -1;
    let bestDistSq = maxD * maxD;
    for (let i = 0; i < N; i++) {
      const dx = coords[i * 2] - qU;
      const dy = coords[i * 2 + 1] - qV;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
    expect(nn).not.toBeNull();
    expect(nn!.index).toBe(bestIdx);
    expect(nn!.distSq).toBeCloseTo(bestDistSq, 5);

    const filteredNn = tree.nearest(qU, qV, maxD, (idx) => idx !== bestIdx);
    expect(filteredNn === null || filteredNn.index !== bestIdx).toBe(true);
  });
});

describe('DSA: ClusterIndex', () => {
  it('clusters nearby markers at 1x zoom and unpacks at >= 4.5x zoom', () => {
    const events: AggregateEvent[] = [
      { matchId: 'm1', t: 10, u: 0.5, v: 0.5, code: 'BK', isBot: false, isDup: false },
      { matchId: 'm2', t: 20, u: 0.502, v: 0.501, code: 'BK', isBot: false, isDup: false },
      { matchId: 'm3', t: 30, u: 0.1, v: 0.1, code: 'S', isBot: false, isDup: false },
    ];
    const fit = { baseX: 0, baseY: 0, drawnW: 800, drawnH: 800 };

    const zoomedOut = clusterVisibleEvents(events, [0, 1, 2], fit, 1, 0, 0, 22, true);
    expect(zoomedOut.length).toBe(2);
    const cluster = zoomedOut.find((c) => c.kind === 'cluster');
    expect(cluster?.kind).toBe('cluster');
    if (cluster?.kind === 'cluster') {
      expect(cluster.count).toBe(2);
      expect(cluster.dominant).toBe('K');
    }

    const zoomedIn = clusterVisibleEvents(events, [0, 1, 2], fit, 5, 0, 0, 22, true);
    expect(zoomedIn.length).toBe(3);
    expect(zoomedIn.every((c) => c.kind === 'single')).toBe(true);

    const dense: AggregateEvent[] = [];
    for (let i = 0; i < 40; i++) {
      dense.push({
        matchId: `m${i}`,
        t: i * 10,
        u: 0.4 + (i % 8) * 0.015,
        v: 0.4 + Math.floor(i / 8) * 0.015,
        code: 'BK',
        isBot: false,
        isDup: false,
      });
    }
    const nonOverlap = clusterVisibleEvents(
      dense,
      dense.map((_, i) => i),
      fit,
      1,
      0,
      0,
      48,
      true,
      'iso'
    );
    for (let i = 0; i < nonOverlap.length; i++) {
      for (let j = i + 1; j < nonOverlap.length; j++) {
        const d = Math.hypot(nonOverlap[i].sx - nonOverlap[j].sx, nonOverlap[i].sy - nonOverlap[j].sy);
        expect(d).toBeGreaterThanOrEqual(48 - 1e-6);
      }
    }
  });
});

describe('DSA: GaussianKDE', () => {
  it('preserves total density mass and smooths peak intensity', () => {
    const w = 64;
    const h = 64;
    const grid = new Float32Array(w * h);
    grid[32 * w + 32] = 100;
    const blurred = gaussianBlurKDE(grid, w, h, 3);
    const total = blurred.reduce((acc, v) => acc + v, 0);
    expect(total).toBeCloseTo(100, 1);
    expect(blurred[32 * w + 32]).toBeLessThan(100);
    expect(blurred[32 * w + 33]).toBeGreaterThan(0);
  });
});

describe('DSA: BinaryTimeline & Ramer-Douglas-Peucker', () => {
  it('computes lowerBound, upperBound, and simplifies collinear paths', () => {
    const times = [0, 5, 10, 10, 15, 25];
    expect(lowerBound(times, 10)).toBe(2);
    expect(upperBound(times, 10)).toBe(4);
    expect(upperBound(times, 100)).toBe(6);

    const collinear: [number, number, number][] = [
      [0, 0, 0],
      [5, 0.25, 0.25],
      [10, 0.5, 0.5],
      [15, 0.75, 0.75],
      [20, 1, 1],
    ];
    expect(rdpSimplifyPath(collinear, 0.001).length).toBe(2);

    const bent: [number, number, number][] = [
      [0, 0, 0],
      [5, 0.5, 0],
      [10, 1, 1],
    ];
    expect(rdpSimplifyPath(bent, 0.001).length).toBe(3);
  });
});

describe('interp.ts & heat.ts & url.ts', () => {
  it('interpolates safely across edge cases', () => {
    expect(positionAtTime([], 5)).toBeNull();
    expect(positionAtTime([[3, 0.4, 0.6]], 5)).toEqual([0.4, 0.6]);
    expect(positionAtTime([[0, 0, 0], [10, 1, 1]], 5)).toEqual([0.5, 0.5]);
    expect(positionAtTime([[5, 0.2, 0.2], [5, 0.8, 0.8]], 5)).toEqual([0.2, 0.2]);

    const p: PlayerData = {
      uid: 'abc',
      bot: false,
      path: [[0, 0.1, 0.1]],
      ev: [
        [20, 0.2, 0.2, 'BK', 0],
        [45, 0.3, 0.3, 'S', 0],
      ],
    };
    expect(getPlayerDeathTime(p)).toBe(45);
  });

  it('builds single-match grid and round-trips URL state without hardcoded maps', () => {
    const g = sumGrids([[[10, 2]], [[10, 4]]]);
    expect(g[10]).toBe(6);
    expect(Math.floor(uvToGridIndex(0.5, 0.99) / GRID_SIZE)).toBe(1);

    const players: PlayerData[] = [
      {
        uid: 'human-1',
        bot: false,
        path: [[0, 0.5, 0.5]],
        ev: [[10, 0.5, 0.5, 'L', 0], [10, 0.5, 0.5, 'L', 1]],
      },
    ];
    expect(buildMatchGrid(players, 'loot', false, { humans: true, bots: true }, 'both').reduce((a, b) => a + b, 0)).toBe(1);
    expect(buildMatchGrid(players, 'loot', true, { humans: true, bots: true }, 'both').reduce((a, b) => a + b, 0)).toBe(2);

    const aggEvs: AggregateEvent[] = [
      { matchId: 'm1', t: 60, u: 0.2, v: 0.2, code: 'BK', isBot: false, isDup: false },
      { matchId: 'm1', t: 500, u: 0.7, v: 0.7, code: 'BK', isBot: false, isDup: false },
      { matchId: 'm2', t: 520, u: 0.7, v: 0.7, code: 'BK', isBot: false, isDup: true },
    ];
    expect(buildExploreGridFromEvents(aggEvs, 'kill', [400, 600], false, { humans: true, bots: true }).reduce((a, b) => a + b, 0)).toBe(1);
    expect(buildExploreGridFromEvents(aggEvs, 'kill', [400, 600], true, { humans: true, bots: true }).reduce((a, b) => a + b, 0)).toBe(2);
    expect(buildExploreGridFromEvents(aggEvs, 'kill', [0, 900], true, { humans: true, bots: true }, new Set(['m2'])).reduce((a, b) => a + b, 0)).toBe(1);

    const timed = sumTimedTrafficGrids(
      [
        [
          [0, 10, 5],
          [180, 20, 7],
          [600, 30, 9],
        ],
      ],
      [180, 480]
    );
    expect(timed[10]).toBe(0);
    expect(timed[20]).toBe(7);
    expect(timed[30]).toBe(0);

    const fit = fitMapToViewport(800, 800, 2048, 2048);
    expect(clampPan(50, -30, 1, fit, 800, 800)).toEqual({ panX: 0, panY: 0 });
    const clampedZoom = clampPan(9999, -9999, 4, fit, 800, 800);
    expect(clampedZoom.panX).toBeLessThanOrEqual(60);
    expect(clampedZoom.panY).toBeGreaterThanOrEqual(800 - fit.baseY - fit.drawnH * 4 - 60);

    const state: AppState = {
      mode: 'match',
      projection: 'iso',
      activeTool: 'pan',
      activePreset: null,
      leftOpen: true,
      rightOpen: true,
      rightTab: 'layers',
      zoneRect: null,
      map: 'CustomDynamicMap',
      dates: ['2026-02-10'],
      matchId: 'abc123.nakama-0',
      searchQuery: '',
      quickFilter: 'all',
      sortBy: 'date',
      selectedPlayerUid: null,
      actors: { humans: true, bots: false },
      eventToggles: { K: true, D: true, S: true, L: true },
      showDuplicates: true,
      showGhost: true,
      clusterMarkers: false,
      exploreShowPaths: false,
      showGrid: false,
      mapDim: 0,
      exploreTimeRange: [0, 900],
      heatmap: 'kill',
      heatmapOpts: { opacity: 0.45, radius: 18, actorSplit: 'both' },
      view: { zoom: 1, panX: 0, panY: 0 },
      playback: { t: 125, playing: false, speed: 10, loop: false },
    };
    const parsed = parseStateFromQuery(serializeStateToQuery(state));
    expect(parsed.map).toBe('CustomDynamicMap');
    expect(parsed.matchId).toBe('abc123.nakama-0');
    expect(parsed.projection).toBe('iso');
    expect(parsed.playback?.t).toBe(125);
  });
});

describe('3D Coordinate & Terrain Heightfield Math', () => {
  it('roundtrips uvToWorldXZ <-> worldXZToUv including non-square aspect', () => {
    const aspect = 2048 / 2046;
    for (const [u, v] of [
      [0.12, 0.85],
      [0.5, 0.5],
      [0.91, 0.08],
    ]) {
      const [wx, wz] = uvToWorldXZ(u, v, aspect);
      const [ru, rv] = worldXZToUv(wx, wz, aspect);
      expect(ru).toBeCloseTo(u, 8);
      expect(rv).toBeCloseTo(v, 8);
    }
  });

  it('interpolates 3D path [t, u, v, yNorm] and terrain heightfield bilinearly', () => {
    const path: [number, number, number, number][] = [
      [0, 0.2, 0.2, 0.01],
      [10, 0.6, 0.8, 0.05],
    ];
    const mid = positionAtTime3D(path, 5);
    expect(mid).not.toBeNull();
    expect(mid![0]).toBeCloseTo(0.4, 6);
    expect(mid![1]).toBeCloseTo(0.5, 6);
    expect(mid![2]).toBeCloseTo(0.03, 6);

    const terrain = {
      map: 'Test',
      gridSize: 2,
      yMin: 0,
      yMax: 10,
      scale: 100,
      heights: [0.0, 0.2, 0.4, 0.6],
    };
    const centerH = sampleTerrainHeight(terrain, 0.5, 0.5, 1.0);
    expect(centerH).toBeCloseTo(30, 5);
  });

  it('checks 360-deg polar sightline isovist containment accurately', () => {
    const radii = new Float32Array(8).fill(20);
    radii[0] = 5; // East (+X) occluded at 5 units
    expect(isPointInPolarFan(3, 0.5, 0, 0, radii)).toBe(true);
    expect(isPointInPolarFan(12, 0.5, 0, 0, radii)).toBe(false);
    expect(isPointInPolarFan(-12, 0, 0, 0, radii)).toBe(true);
  });
});

describe('Map Health Audit & Exfil Inference', () => {
  it('computes Gini kill concentration, dead geometry %, and inferred exfil clusters', () => {
    expect(computeGini([10, 10, 10, 10])).toBeCloseTo(0, 5);
    expect(computeGini([0, 0, 0, 100])).toBeCloseTo(0.75, 5);

    const mockMatch: MatchData = {
      id: 'm1',
      map: 'AmbroseValley',
      date: '2026-02-10',
      dur: 300,
      players: [
        {
          uid: 'human-1',
          bot: false,
          path: [[0, 0.2, 0.2], [300, 0.8, 0.8]],
          ev: [],
        },
      ],
    };
    const exfils = inferExfilZones([mockMatch]);
    expect(exfils.length).toBe(1);
    expect(exfils[0].u).toBeCloseTo(0.8, 4);

    const report = computeMapHealthAudit(
      [],
      [{ matchId: 'm1', t: 100, u: 0.5, v: 0.5, code: 'BK', isBot: false, isDup: false }],
      [{ id: 'm1', map: 'AmbroseValley', date: '2026-02-10', dur: 300, humans: 1, bots: 0, kills: 1, deaths: 1, storm: 0, loot: 0 }],
      [mockMatch]
    );
    expect(['A', 'B', 'C', 'D']).toContain(report.grade);
    expect(report.hottestSector.kills).toBe(1);

    const beats = buildRaidChronicle(
      {
        ...mockMatch,
        players: [
          {
            uid: 'hero',
            bot: false,
            path: [
              [0, 0.2, 0.2, 0.01],
              [90, 0.5, 0.5, 0.05],
              [220, 0.8, 0.8, 0.02],
            ],
            ev: [[75, 0.45, 0.45, 'BK', 0, 0.04]],
          },
        ],
      },
      { image: 'm.webp', w: 2048, h: 2048, scale: 900, originX: 0, originZ: 0, yMin: 100, yMax: 150 }
    );
    expect(beats.length).toBeGreaterThanOrEqual(3);
    expect(beats[0].id).toBe('drop');
  });
});
