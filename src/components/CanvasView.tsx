import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClusteredGroup, clusterVisibleEvents } from '../dsa/ClusterIndex';
import { PackedHilbertRTree } from '../dsa/SpatialIndex';
import {
  buildExploreGridFromEvents,
  buildMatchGrid,
  getHeatmapGradientCss,
  renderHeatmapCanvas,
  sumGrids,
  sumTimedTrafficGrids,
} from '../lib/heat';
import {
  clampPan,
  fitMapToViewport,
  screenToUv,
  uvToScreen,
  uvToWorld,
  uvWorldDistance,
} from '../lib/mapping';
import { EVENT_LABELS, eventCategory } from '../lib/theme';
import { MarkerSpatialIndex } from '../render/hitTest';
import { renderDots } from '../render/renderDots';
import { renderHeatmapLayer } from '../render/renderHeatmapLayer';
import { renderClusteredAggregateMarkers, renderMatchMarkers } from '../render/renderMarkers';
import { renderMinimap } from '../render/renderMinimap';
import { renderPaths } from '../render/renderPaths';
import { useAppState } from '../state';
import {
  AggregateEvent,
  HeatmapData,
  HitMarker,
  HitPlayer,
  MapInfo,
  MatchData,
  PlayerData,
  ZoneRect,
} from '../types';

const SECTOR_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function chooseNiceScaleUnits(pxPerUnit: number): { units: number; px: number } {
  const candidates = [5, 10, 25, 50, 100, 200, 250, 500];
  const targetPx = 84;
  let best = candidates[0];
  let bestDiff = Infinity;
  for (const u of candidates) {
    const px = u * pxPerUnit;
    if (px >= 34 && px <= 140) {
      const diff = Math.abs(px - targetPx);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = u;
      }
    }
  }
  return { units: best, px: Math.max(24, Math.round(best * pxPerUnit)) };
}

interface HoverInfo {
  kind: 'single' | 'cluster' | 'player';
  marker?: HitMarker;
  cluster?: ClusteredGroup;
  player?: HitPlayer;
  clientX: number;
  clientY: number;
}

interface CanvasViewProps {
  bgCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  fgCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  mapInfo: MapInfo | null;
  aggEvents: AggregateEvent[];
  allowedMatchIds: Set<string> | null;
  heatmaps: HeatmapData[];
  samplePlayers: PlayerData[];
  activeMatch: MatchData | null;
  maxDur: number;
  loadingData: boolean;
}

export function CanvasView({
  bgCanvasRef,
  fgCanvasRef,
  mapInfo,
  aggEvents,
  allowedMatchIds,
  heatmaps,
  samplePlayers,
  activeMatch,
  maxDur,
  loadingData,
}: CanvasViewProps) {
  const { state, dispatch } = useAppState();
  const containerRef = useRef<HTMLDivElement>(null);
  const matchSpatialRef = useRef(new MarkerSpatialIndex());
  const clustersRef = useRef<ClusteredGroup[]>([]);
  const playerDotsRef = useRef<HitPlayer[]>([]);
  const flyRafRef = useRef<number | null>(null);
  const visibleCountRef = useRef<number>(0);

  const [size, setSize] = useState({ w: 1280, h: 760 });
  const [mapImg, setMapImg] = useState<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
    moved: number;
    inPip: boolean;
    mode: 'pan' | 'zone';
  } | null>(null);

  const [zoneDragStart, setZoneDragStart] = useState<{ u: number; v: number } | null>(null);
  const [zoneDrag, setZoneDrag] = useState<ZoneRect | null>(null);

  const [hovered, setHovered] = useState<HoverInfo | null>(null);
  const [cursorUv, setCursorUv] = useState<{ u: number; v: number } | null>(null);
  const [isEmptyExplore, setIsEmptyExplore] = useState(false);

  const [rulerStart, setRulerStart] = useState<{ u: number; v: number } | null>(null);
  const [rulerEnd, setRulerEnd] = useState<{ u: number; v: number } | null>(null);
  const [rulerPinned, setRulerPinned] = useState(false);

  useEffect(() => {
    if (state.activeTool !== 'ruler') {
      setRulerStart(null);
      setRulerEnd(null);
      setRulerPinned(false);
    }
  }, [state.activeTool]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setSize({ w: Math.floor(width), h: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!mapInfo) return;
    let cancelled = false;
    setImgLoaded(false);
    const img = new Image();
    img.src = `/${mapInfo.image}`;
    img.onload = () => {
      if (!cancelled) {
        setMapImg(img);
        setImgLoaded(true);
      }
    };
    return () => {
      cancelled = true;
    };
  }, [mapInfo?.image]);

  const fit = useMemo(() => {
    const mw = mapInfo?.w ?? 2048;
    const mh = mapInfo?.h ?? 2048;
    const desktop = size.w >= 768;
    const narrow = size.w <= 1220;
    const leftPad = desktop && state.leftOpen ? (narrow ? 258 : 284) : 20;
    const rightPad = desktop && state.rightOpen ? (narrow ? 280 : 308) : 20;
    return fitMapToViewport(size.w, size.h, mw, mh, {
      left: leftPad,
      right: rightPad,
      top: 56,
      bottom: 64,
    });
  }, [size.w, size.h, mapInfo?.w, mapInfo?.h, state.leftOpen, state.rightOpen]);

  const viewRef = useRef(state.view);
  viewRef.current = state.view;

  const flyTo = useCallback(
    (targetZoom: number, targetPanX: number, targetPanY: number) => {
      if (flyRafRef.current !== null) cancelAnimationFrame(flyRafRef.current);
      const start = { ...viewRef.current };
      const t0 = performance.now();
      const duration = 220;

      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        dispatch({
          type: 'SET_VIEW',
          view: {
            zoom: Number((start.zoom + (targetZoom - start.zoom) * eased).toFixed(3)),
            panX: start.panX + (targetPanX - start.panX) * eased,
            panY: start.panY + (targetPanY - start.panY) * eased,
          },
        });
        if (p < 1) {
          flyRafRef.current = requestAnimationFrame(step);
        } else {
          flyRafRef.current = null;
        }
      };
      flyRafRef.current = requestAnimationFrame(step);
    },
    [dispatch]
  );

  const pipRect = useMemo(() => {
    if (!mapInfo || state.view.zoom <= 1.35) return null;
    const w = 104;
    const h = Math.round(w * (mapInfo.h / mapInfo.w));
    const rightOffset = state.rightOpen ? (size.w <= 1220 ? 280 : 306) : 16;
    return {
      x: Math.max(16, size.w - rightOffset - w - 44),
      y: Math.max(60, size.h - h - 64),
      w,
      h,
    };
  }, [mapInfo, state.view.zoom, state.rightOpen, size.w, size.h]);

  const aggTree = useMemo(() => {
    const coords = new Float32Array(aggEvents.length * 2);
    for (let i = 0; i < aggEvents.length; i++) {
      coords[i * 2] = aggEvents[i].u;
      coords[i * 2 + 1] = aggEvents[i].v;
    }
    return new PackedHilbertRTree(coords, 16);
  }, [aggEvents]);

  const heatCanvas = useMemo(() => {
    if (state.heatmap === 'off' || !mapInfo) return null;

    let grid: Float32Array;
    if (state.mode === 'match' && activeMatch) {
      grid = buildMatchGrid(
        activeMatch.players,
        state.heatmap,
        state.showDuplicates,
        state.actors,
        state.heatmapOpts.actorSplit
      );
    } else {
      const [tMin, tMax] = state.exploreTimeRange;
      const phaseNarrowed = tMin > 0 || tMax < maxDur;

      if (state.heatmap === 'traffic') {
        const split = state.heatmapOpts.actorSplit;
        const useTimed =
          phaseNarrowed && heatmaps.every((hm) => hm.traffic_human_t && hm.traffic_bot_t);
        if (useTimed) {
          const timedArrays: [number, number, number][][] = [];
          for (const hm of heatmaps) {
            if (
              state.actors.humans &&
              (split === 'both' || split === 'human') &&
              hm.traffic_human_t
            ) {
              timedArrays.push(hm.traffic_human_t);
            }
            if (state.actors.bots && (split === 'both' || split === 'bot') && hm.traffic_bot_t) {
              timedArrays.push(hm.traffic_bot_t);
            }
          }
          grid = sumTimedTrafficGrids(timedArrays, state.exploreTimeRange);
        } else {
          const sparseArrays: [number, number][][] = [];
          for (const hm of heatmaps) {
            if (state.actors.humans && (split === 'both' || split === 'human')) {
              sparseArrays.push(hm.traffic_human);
            }
            if (state.actors.bots && (split === 'both' || split === 'bot')) {
              sparseArrays.push(hm.traffic_bot);
            }
          }
          grid = sumGrids(sparseArrays);
        }
      } else if (phaseNarrowed || state.showDuplicates || allowedMatchIds !== null) {
        grid = buildExploreGridFromEvents(
          aggEvents,
          state.heatmap,
          state.exploreTimeRange,
          state.showDuplicates,
          state.actors,
          allowedMatchIds
        );
      } else {
        const sparseArrays: [number, number][][] = [];
        for (const hm of heatmaps) sparseArrays.push(hm[state.heatmap]);
        grid = sumGrids(sparseArrays);
      }
    }

    return renderHeatmapCanvas(
      grid,
      mapInfo.w / mapInfo.h,
      state.heatmapOpts.radius,
      state.heatmapOpts.opacity,
      state.heatmap
    );
  }, [
    state.heatmap,
    state.heatmapOpts.radius,
    state.heatmapOpts.opacity,
    state.heatmapOpts.actorSplit,
    state.mode,
    state.actors,
    state.showDuplicates,
    state.exploreTimeRange,
    maxDur,
    allowedMatchIds,
    aggEvents,
    heatmaps,
    activeMatch,
    mapInfo,
  ]);

  // Resize backing canvas bitmaps ONLY when viewport size changes (prevents 60fps reallocation during playback)
  useEffect(() => {
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.floor(size.w * dpr));
    const targetH = Math.max(1, Math.floor(size.h * dpr));
    for (const canvas of [bgCanvasRef.current, fgCanvasRef.current]) {
      if (!canvas) continue;
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    }
  }, [bgCanvasRef, fgCanvasRef, size.w, size.h]);

  useEffect(() => {
    const bg = bgCanvasRef.current;
    if (!bg || !mapImg || !imgLoaded) return;
    const dpr = window.devicePixelRatio || 1;
    const ctx = bg.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const { zoom, panX, panY } = state.view;
    renderMinimap(
      ctx,
      mapImg,
      fit,
      zoom,
      panX,
      panY,
      state.mapDim,
      state.showGrid,
      state.projection
    );
    renderHeatmapLayer(ctx, heatCanvas, fit, zoom, panX, panY, state.projection);
  }, [
    bgCanvasRef,
    mapImg,
    imgLoaded,
    size.w,
    size.h,
    fit,
    heatCanvas,
    state.view,
    state.mapDim,
    state.showGrid,
    state.projection,
  ]);

  useEffect(() => {
    const fg = fgCanvasRef.current;
    if (!fg || !mapImg || !imgLoaded) return;
    const dpr = window.devicePixelRatio || 1;
    const ctx = fg.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    const { zoom, panX, panY } = state.view;

    if (state.mode === 'match' && activeMatch) {
      clustersRef.current = [];
      renderPaths(
        ctx,
        activeMatch.players,
        state.playback.t,
        fit,
        zoom,
        panX,
        panY,
        state.actors.humans,
        state.actors.bots,
        state.showGhost,
        state.selectedPlayerUid,
        1.0,
        state.projection
      );

      const hits = renderMatchMarkers(
        ctx,
        activeMatch.id,
        activeMatch.players,
        state.playback.t,
        fit,
        zoom,
        panX,
        panY,
        {
          actors: state.actors,
          eventToggles: state.eventToggles,
          showDuplicates: state.showDuplicates,
          selectedPlayerUid: state.selectedPlayerUid,
        },
        state.projection
      );
      matchSpatialRef.current.build(hits);
      if (visibleCountRef.current !== hits.length) {
        visibleCountRef.current = hits.length;
        setIsEmptyExplore(false);
      }

      playerDotsRef.current = renderDots(
        ctx,
        activeMatch.players,
        state.playback.t,
        performance.now(),
        fit,
        zoom,
        panX,
        panY,
        state.actors.humans,
        state.actors.bots,
        state.selectedPlayerUid,
        state.projection
      );
    } else {
      playerDotsRef.current = [];
      if (state.exploreShowPaths && samplePlayers.length > 0) {
        renderPaths(
          ctx,
          samplePlayers,
          null,
          fit,
          zoom,
          panX,
          panY,
          state.actors.humans,
          state.actors.bots,
          false,
          null,
          0.38,
          state.projection
        );
      }

      const c1 = screenToUv(0, 0, fit, zoom, panX, panY, state.projection);
      const c2 = screenToUv(size.w, 0, fit, zoom, panX, panY, state.projection);
      const c3 = screenToUv(0, size.h, fit, zoom, panX, panY, state.projection);
      const c4 = screenToUv(size.w, size.h, fit, zoom, panX, panY, state.projection);
      const minU = Math.max(0, Math.min(c1.u, c2.u, c3.u, c4.u) - 0.04);
      const maxU = Math.min(1, Math.max(c1.u, c2.u, c3.u, c4.u) + 0.04);
      const minV = Math.max(0, Math.min(c1.v, c2.v, c3.v, c4.v) - 0.04);
      const maxV = Math.min(1, Math.max(c1.v, c2.v, c3.v, c4.v) + 0.04);

      const culled = aggTree.range(minU, minV, maxU, maxV);
      const [tMin, tMax] = state.exploreTimeRange;
      const visibleFiltered: number[] = [];
      for (const idx of culled) {
        const ev = aggEvents[idx];
        if (ev.isBot && !state.actors.bots) continue;
        if (!ev.isBot && !state.actors.humans) continue;
        if (!state.showDuplicates && ev.isDup) continue;
        if (ev.t < tMin || ev.t > tMax) continue;
        if (allowedMatchIds && !allowedMatchIds.has(ev.matchId)) continue;
        if (!state.eventToggles[eventCategory(ev.code)]) continue;
        visibleFiltered.push(idx);
      }

      const empty = visibleFiltered.length === 0;
      if (visibleCountRef.current !== visibleFiltered.length) {
        visibleCountRef.current = visibleFiltered.length;
        setIsEmptyExplore(empty);
      }

      const clustered = clusterVisibleEvents(
        aggEvents,
        visibleFiltered,
        fit,
        zoom,
        panX,
        panY,
        48,
        state.clusterMarkers,
        state.projection
      );
      const { clusters, singles } = renderClusteredAggregateMarkers(
        ctx,
        clustered,
        state.projection
      );
      clustersRef.current = clusters;
      matchSpatialRef.current.build(singles);
    }

    const activeZone = zoneDrag ?? state.zoneRect;
    if (activeZone) {
      const p00 = uvToScreen(activeZone.u0, activeZone.v0, fit, zoom, panX, panY, state.projection);
      const p10 = uvToScreen(activeZone.u1, activeZone.v0, fit, zoom, panX, panY, state.projection);
      const p11 = uvToScreen(activeZone.u1, activeZone.v1, fit, zoom, panX, panY, state.projection);
      const p01 = uvToScreen(activeZone.u0, activeZone.v1, fit, zoom, panX, panY, state.projection);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(p00.sx, p00.sy);
      ctx.lineTo(p10.sx, p10.sy);
      ctx.lineTo(p11.sx, p11.sy);
      ctx.lineTo(p01.sx, p01.sy);
      ctx.closePath();
      ctx.fillStyle = 'rgba(210, 255, 0, 0.085)';
      ctx.fill();

      ctx.strokeStyle = '#D2FF00';
      ctx.lineWidth = 1.75;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of [p00, p10, p11, p01]) {
        ctx.fillStyle = '#D2FF00';
        ctx.fillRect(pt.sx - 3, pt.sy - 3, 6, 6);
      }

      const tag = 'ZONE';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = '#D2FF00';
      ctx.beginPath();
      ctx.roundRect(p01.sx, p01.sy - 18, tw + 10, 15, 4);
      ctx.fill();
      ctx.fillStyle = '#070a03';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, p01.sx + 5, p01.sy - 10.5);
      ctx.restore();
    }

    if (state.activeTool === 'ruler' && rulerStart && rulerEnd && mapInfo) {
      const p1 = uvToScreen(rulerStart.u, rulerStart.v, fit, zoom, panX, panY, state.projection);
      const p2 = uvToScreen(rulerEnd.u, rulerEnd.v, fit, zoom, panX, panY, state.projection);
      const dist = uvWorldDistance(
        rulerStart.u,
        rulerStart.v,
        rulerEnd.u,
        rulerEnd.v,
        mapInfo.scale
      );

      ctx.save();
      ctx.strokeStyle = '#D2FF00';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of [p1, p2]) {
        ctx.fillStyle = '#D2FF00';
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#05070d';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const mx = (p1.sx + p2.sx) / 2;
      const my = (p1.sy + p2.sy) / 2 - 14;
      const label = `${dist.toFixed(1)} units`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(5, 7, 13, 0.92)';
      ctx.beginPath();
      ctx.roundRect(mx - tw / 2 - 8, my - 10, tw + 16, 20, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(210, 255, 0, 0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#D2FF00';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my);
      ctx.restore();
    }

    if (pipRect && mapInfo) {
      ctx.save();
      ctx.fillStyle = 'rgba(5, 7, 13, 0.9)';
      ctx.strokeStyle = 'rgba(210, 255, 0, 0.52)';
      ctx.lineWidth = 1;
      ctx.fillRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
      ctx.strokeRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(mapImg, pipRect.x, pipRect.y, pipRect.w, pipRect.h);
      ctx.globalAlpha = 1;

      const c1 = screenToUv(0, 0, fit, zoom, panX, panY, state.projection);
      const c2 = screenToUv(size.w, 0, fit, zoom, panX, panY, state.projection);
      const c3 = screenToUv(0, size.h, fit, zoom, panX, panY, state.projection);
      const c4 = screenToUv(size.w, size.h, fit, zoom, panX, panY, state.projection);
      const u0 = Math.max(0, Math.min(c1.u, c2.u, c3.u, c4.u));
      const u1 = Math.min(1, Math.max(c1.u, c2.u, c3.u, c4.u));
      const v0 = Math.max(0, Math.min(c1.v, c2.v, c3.v, c4.v));
      const v1 = Math.min(1, Math.max(c1.v, c2.v, c3.v, c4.v));
      const topFrac = 1 - v1;
      const botFrac = 1 - v0;
      const rx = pipRect.x + u0 * pipRect.w;
      const ry = pipRect.y + topFrac * pipRect.h;
      const rw = Math.max(6, (u1 - u0) * pipRect.w);
      const rh = Math.max(6, (botFrac - topFrac) * pipRect.h);
      ctx.strokeStyle = '#D2FF00';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }, [
    fgCanvasRef,
    mapImg,
    imgLoaded,
    mapInfo,
    pipRect,
    size.w,
    size.h,
    fit,
    state.mode,
    state.projection,
    state.view,
    state.actors,
    state.eventToggles,
    state.showDuplicates,
    state.showGhost,
    state.clusterMarkers,
    state.exploreShowPaths,
    state.exploreTimeRange,
    state.selectedPlayerUid,
    state.playback.t,
    state.activeTool,
    state.zoneRect,
    zoneDrag,
    rulerStart,
    rulerEnd,
    samplePlayers,
    allowedMatchIds,
    aggEvents,
    aggTree,
    activeMatch,
  ]);

  useEffect(() => {
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (flyRafRef.current !== null) {
        cancelAnimationFrame(flyRafRef.current);
        flyRafRef.current = null;
      }
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      const oldZoom = state.view.zoom;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const newZoom = Math.max(1.0, Math.min(8.0, Number((oldZoom * factor).toFixed(3))));
      if (newZoom === oldZoom) return;

      const rawPanX = mx - fit.baseX - ((mx - fit.baseX - state.view.panX) / oldZoom) * newZoom;
      const rawPanY = my - fit.baseY - ((my - fit.baseY - state.view.panY) / oldZoom) * newZoom;
      const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
      dispatch({ type: 'SET_VIEW', view: { zoom: newZoom, panX: clamped.panX, panY: clamped.panY } });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [fgCanvasRef, state.view, fit, size.w, size.h, dispatch]);

  const jumpCameraToPipPoint = (mx: number, my: number) => {
    if (!pipRect) return;
    const u = Math.max(0, Math.min(1, (mx - pipRect.x) / pipRect.w));
    const v = Math.max(0, Math.min(1, 1 - (my - pipRect.y) / pipRect.h));
    const zoom = state.view.zoom;
    const atZeroPan = uvToScreen(u, v, fit, zoom, 0, 0, state.projection);
    const rawPanX = size.w / 2 - atZeroPan.sx;
    const rawPanY = size.h / 2 - atZeroPan.sy;
    const clamped = clampPan(rawPanX, rawPanY, zoom, fit, size.w, size.h);
    dispatch({ type: 'SET_VIEW', view: { panX: clamped.panX, panY: clamped.panY } });
  };

  const isInsidePip = (mx: number, my: number) =>
    pipRect !== null &&
    mx >= pipRect.x &&
    mx <= pipRect.x + pipRect.w &&
    my >= pipRect.y &&
    my <= pipRect.y + pipRect.h;

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const inPip = isInsidePip(mx, my);

    if (!inPip && (state.activeTool === 'zone' || e.shiftKey)) {
      const uv = screenToUv(mx, my, fit, state.view.zoom, state.view.panX, state.view.panY, state.projection);
      const startUv = {
        u: Math.max(0, Math.min(1, uv.u)),
        v: Math.max(0, Math.min(1, uv.v)),
      };
      setZoneDragStart(startUv);
      setZoneDrag(null);
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        panX: state.view.panX,
        panY: state.view.panY,
        moved: 0,
        inPip: false,
        mode: 'zone',
      };
      setDragging(true);
      return;
    }

    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: state.view.panX,
      panY: state.view.panY,
      moved: 0,
      inPip,
      mode: 'pan',
    };
    setDragging(true);
    if (inPip) jumpCameraToPipPoint(mx, my);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    if (dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      dragStartRef.current.moved = Math.max(dragStartRef.current.moved, Math.hypot(dx, dy));

      if (dragStartRef.current.mode === 'zone' && zoneDragStart) {
        const cur = screenToUv(
          mx,
          my,
          fit,
          state.view.zoom,
          state.view.panX,
          state.view.panY,
          state.projection
        );
        const cu = Math.max(0, Math.min(1, cur.u));
        const cv = Math.max(0, Math.min(1, cur.v));
        setZoneDrag({
          u0: Math.min(zoneDragStart.u, cu),
          v0: Math.min(zoneDragStart.v, cv),
          u1: Math.max(zoneDragStart.u, cu),
          v1: Math.max(zoneDragStart.v, cv),
        });
        setHovered(null);
        return;
      }

      if (dragStartRef.current.inPip) {
        jumpCameraToPipPoint(mx, my);
        setHovered(null);
        return;
      }

      if (state.view.zoom > 1.001) {
        const clamped = clampPan(
          dragStartRef.current.panX + dx,
          dragStartRef.current.panY + dy,
          state.view.zoom,
          fit,
          size.w,
          size.h
        );
        dispatch({ type: 'SET_VIEW', view: { panX: clamped.panX, panY: clamped.panY } });
      }
      setHovered(null);
      return;
    }

    if (isInsidePip(mx, my)) {
      setHovered(null);
      setCursorUv(null);
      return;
    }

    const uv = screenToUv(mx, my, fit, state.view.zoom, state.view.panX, state.view.panY, state.projection);
    const inBounds = uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1;
    setCursorUv(inBounds ? uv : null);

    if (state.activeTool === 'ruler' && rulerStart && !rulerPinned && inBounds) {
      setRulerEnd(uv);
      setHovered(null);
      return;
    }

    if (state.mode === 'explore' && clustersRef.current.length > 0) {
      for (let i = clustersRef.current.length - 1; i >= 0; i--) {
        const cl = clustersRef.current[i];
        if (Math.abs(cl.sx - mx) <= 24 && Math.abs(cl.sy - my) <= 13) {
          setHovered({ kind: 'cluster', cluster: cl, clientX: e.clientX, clientY: e.clientY });
          return;
        }
      }
    }

    if (state.mode === 'match' && playerDotsRef.current.length > 0) {
      for (let i = playerDotsRef.current.length - 1; i >= 0; i--) {
        const pd = playerDotsRef.current[i];
        if (Math.hypot(pd.sx - mx, pd.sy - my) <= 11) {
          setHovered({ kind: 'player', player: pd, clientX: e.clientX, clientY: e.clientY });
          return;
        }
      }
    }

    const nearest = matchSpatialRef.current.findNearest(mx, my, 11);
    if (nearest) {
      setHovered({ kind: 'single', marker: nearest, clientX: e.clientX, clientY: e.clientY });
    } else {
      setHovered(null);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const ds = dragStartRef.current;
    dragStartRef.current = null;
    setDragging(false);

    if (ds?.mode === 'zone') {
      const committed = zoneDrag;
      setZoneDragStart(null);
      setZoneDrag(null);
      if (
        ds.moved > 6 &&
        committed &&
        committed.u1 - committed.u0 > 0.01 &&
        committed.v1 - committed.v0 > 0.01
      ) {
        dispatch({ type: 'SET_ZONE_RECT', zone: committed });
        if (state.activeTool === 'zone') {
          dispatch({ type: 'SET_TOOL', tool: 'pan' });
        }
      }
      return;
    }

    if (!ds || ds.inPip || ds.moved > 4) return;
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (isInsidePip(mx, my)) return;

    const uv = screenToUv(mx, my, fit, state.view.zoom, state.view.panX, state.view.panY, state.projection);

    if (state.activeTool === 'ruler' && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) {
      if (!rulerStart || rulerPinned) {
        setRulerStart(uv);
        setRulerEnd(uv);
        setRulerPinned(false);
      } else {
        setRulerEnd(uv);
        setRulerPinned(true);
      }
      return;
    }

    if (hovered?.kind === 'cluster' && hovered.cluster) {
      const cl = hovered.cluster;
      const oldZoom = state.view.zoom;
      const newZoom = Math.min(8.0, Number((oldZoom * 2.2).toFixed(2)));
      const atZeroPan = uvToScreen(cl.u, cl.v, fit, newZoom, 0, 0, state.projection);
      const rawPanX = size.w / 2 - atZeroPan.sx;
      const rawPanY = size.h / 2 - atZeroPan.sy;
      const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
      setHovered(null);
      flyTo(newZoom, clamped.panX, clamped.panY);
      return;
    }

    if (state.mode === 'match' && hovered?.kind === 'player' && hovered.player) {
      dispatch({ type: 'SELECT_PLAYER', uid: hovered.player.uid });
      return;
    }

    if (state.mode === 'explore' && hovered?.kind === 'single' && hovered.marker?.matchId) {
      const m = hovered.marker;
      setHovered(null);
      dispatch({ type: 'SELECT_MATCH', matchId: m.matchId, t: m.t });
    }
  };

  const zoomStep = (dir: 1 | -1) => {
    const oldZoom = state.view.zoom;
    const newZoom = Math.max(
      1.0,
      Math.min(8.0, Number((dir > 0 ? oldZoom * 1.4 : oldZoom / 1.4).toFixed(2)))
    );
    const cx = size.w / 2;
    const cy = size.h / 2;
    const rawPanX = cx - fit.baseX - ((cx - fit.baseX - state.view.panX) / oldZoom) * newZoom;
    const rawPanY = cy - fit.baseY - ((cy - fit.baseY - state.view.panY) / oldZoom) * newZoom;
    const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
    flyTo(newZoom, clamped.panX, clamped.panY);
  };

  const worldCoord = cursorUv && mapInfo ? uvToWorld(cursorUv.u, cursorUv.v, mapInfo) : null;
  const cursorSector = cursorUv
    ? `${SECTOR_COLS[Math.min(7, Math.max(0, Math.floor(cursorUv.u * 8)))]}${Math.min(
        8,
        Math.max(1, Math.floor((1 - cursorUv.v) * 8) + 1)
      )}`
    : null;
  const scaleBar =
    mapInfo && fit.drawnW > 0
      ? chooseNiceScaleUnits((fit.drawnW * state.view.zoom) / mapInfo.scale)
      : null;

  const canvasCursor =
    state.activeTool === 'zone' || state.activeTool === 'ruler'
      ? 'crosshair'
      : dragging && state.view.zoom > 1.001
        ? 'grabbing'
        : state.view.zoom > 1.001
          ? 'grab'
          : 'default';

  return (
    <main className="canvas-stage" ref={containerRef}>
      {(!imgLoaded || loadingData) && (
        <div
          className="skeleton"
          style={{ position: 'absolute', inset: 24, opacity: 0.14, pointerEvents: 'none' }}
        />
      )}

      <canvas
        ref={bgCanvasRef}
        className="canvas-layer"
        style={{ pointerEvents: 'none' }}
      />
      <canvas
        ref={fgCanvasRef}
        className="canvas-layer"
        style={{ zIndex: 2, cursor: canvasCursor }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragStartRef.current = null;
          setZoneDragStart(null);
          setZoneDrag(null);
          setDragging(false);
          setHovered(null);
          setCursorUv(null);
        }}
      />

      {state.map && mapInfo && (
        <div className={`canvas-editorial-stamp ${state.leftOpen ? '' : 'left-collapsed'}`}>
          <div className="editorial-map-name">
            {state.map.replace(/([a-z])([A-Z])/g, '$1 $2')}
          </div>
          <div className="editorial-map-sub">
            {mapInfo.scale}U SECTOR · {state.projection === 'iso' ? '2.5D ISO' : '2D ORTHO'}
          </div>
        </div>
      )}

      <div className={`canvas-hud-top-right ${state.rightOpen ? '' : 'right-collapsed'}`}>
        {state.zoneRect && (
          <button
            type="button"
            className="legend-pill glass-island mono"
            onClick={() => dispatch({ type: 'SET_ZONE_RECT', zone: null })}
            title="Remove active Zone Box (Esc)"
            style={{
              cursor: 'pointer',
              borderColor: 'var(--accent-volt)',
              color: 'var(--accent-volt)',
              fontWeight: 700,
            }}
          >
            <span>ZONE</span>
            <span>× Clear</span>
          </button>
        )}

        {state.activeTool === 'ruler' && rulerStart && (
          <button
            type="button"
            className="legend-pill glass-island mono"
            onClick={() => {
              setRulerStart(null);
              setRulerEnd(null);
              setRulerPinned(false);
              dispatch({ type: 'SET_TOOL', tool: 'pan' });
            }}
            title="Clear distance ruler (Esc)"
            style={{
              cursor: 'pointer',
              borderColor: 'var(--accent-volt)',
              color: 'var(--accent-volt)',
              fontWeight: 700,
            }}
          >
            <span>RULER</span>
            <span>× Clear</span>
          </button>
        )}

        {state.heatmap !== 'off' && (
          <div className="legend-pill glass-island">
            <span>Low</span>
            <div
              className="heat-gradient-bar"
              style={{ background: getHeatmapGradientCss(state.heatmap) }}
            />
            <span>High</span>
          </div>
        )}

        {cursorUv && worldCoord && cursorSector && (
          <div className="legend-pill glass-island mono">
            <span style={{ color: 'var(--accent-volt)', fontWeight: 700 }}>{cursorSector}</span>
            <span>
              ({worldCoord.x.toFixed(0)}, {worldCoord.z.toFixed(0)})
            </span>
          </div>
        )}
      </div>

      <div className={`canvas-hud-bottom-right ${state.rightOpen ? '' : 'right-collapsed'}`}>
        {scaleBar && (
          <div className="scale-bar-pill glass-island" title="World scale at current zoom">
            <span>{scaleBar.units}u</span>
            <div className="scale-bar-line" style={{ width: scaleBar.px }} />
          </div>
        )}

        <div className="zoom-stack glass-island" aria-label="Zoom controls">
          <button type="button" className="zoom-btn" onClick={() => zoomStep(1)} title="Zoom in">
            +
          </button>
          <div
            className="mono"
            style={{
              fontSize: 10,
              textAlign: 'center',
              padding: '4px 0',
              color: 'var(--accent-volt)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            {state.view.zoom.toFixed(1)}×
          </div>
          <button type="button" className="zoom-btn" onClick={() => zoomStep(-1)} title="Zoom out">
            −
          </button>
          <button
            type="button"
            className="zoom-btn"
            onClick={() => flyTo(1, 0, 0)}
            title="Reset zoom (R)"
            style={{ fontSize: 10 }}
          >
            1:1
          </button>
        </div>
      </div>

      {imgLoaded &&
        !loadingData &&
        state.mode === 'explore' &&
        isEmptyExplore &&
        state.heatmap === 'off' &&
        !state.exploreShowPaths && (
          <div className="empty-overlay">
            <div className="empty-card glass-island">
              <div style={{ fontWeight: 700, marginBottom: 4 }}>No Visible Events</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Widen Date filters, enable Markers, or click a Preset in the bottom dock.
              </div>
            </div>
          </div>
        )}

      {hovered && (
        <div
          className="tooltip glass-island"
          style={{
            left: Math.min(hovered.clientX + 14, window.innerWidth - 220),
            top: Math.min(hovered.clientY + 14, window.innerHeight - 140),
          }}
        >
          {hovered.kind === 'cluster' && hovered.cluster ? (
            <>
              <div style={{ fontWeight: 700, color: 'var(--accent-volt)', marginBottom: 4 }}>
                Hotspot ({hovered.cluster.count} events)
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Kills / Deaths</span>
                <span className="mono">
                  {hovered.cluster.counts.K} / {hovered.cluster.counts.D}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Storm / Loot</span>
                <span className="mono">
                  {hovered.cluster.counts.S} / {hovered.cluster.counts.L}
                </span>
              </div>
              <div style={{ fontSize: 10, color: 'var(--accent-primary)', marginTop: 4 }}>
                Click to zoom &amp; unpack
              </div>
            </>
          ) : hovered.kind === 'player' && hovered.player ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                <span style={{ color: hovered.player.isBot ? '#FFA726' : '#00E5FF' }}>
                  {hovered.player.isBot
                    ? `Bot ${hovered.player.uid}`
                    : `Human ${hovered.player.uid.slice(0, 8)}`}
                </span>
                <span className="badge-pill" style={{ color: hovered.player.isDead ? '#ff6b81' : '#69f0ae' }}>
                  {hovered.player.isDead ? 'KIA' : 'LIVE'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Kills (so far)</span>
                <span className="mono">{hovered.player.kills}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>{hovered.player.isDead ? 'Eliminated' : 'Match Time'}</span>
                <span className="mono">
                  {fmtTime(hovered.player.isDead ? hovered.player.deathT : hovered.player.currentT)}
                </span>
              </div>
              <div style={{ fontSize: 10, color: 'var(--accent-volt)', marginTop: 4 }}>
                Click to focus / isolate trail
              </div>
            </>
          ) : hovered.marker ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                <span>{EVENT_LABELS[hovered.marker.code]}</span>
                {hovered.marker.isDup && (
                  <span className="badge-pill" style={{ color: 'var(--color-warning)' }}>
                    DUP
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Actor</span>
                <span className="mono">{hovered.marker.isBot ? 'Bot' : 'Human'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Time</span>
                <span className="mono">{fmtTime(hovered.marker.t)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Match</span>
                <span className="mono">{hovered.marker.matchId.slice(0, 8)}</span>
              </div>
              {state.mode === 'explore' && hovered.marker.matchId && (
                <div style={{ fontSize: 10, color: 'var(--accent-volt)', marginTop: 4 }}>
                  Click to inspect at {fmtTime(hovered.marker.t)}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
