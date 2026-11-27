import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClusteredGroup, clusterVisibleEvents } from '../dsa/ClusterIndex';
import { PackedHilbertRTree } from '../dsa/SpatialIndex';
import {
  buildExploreGridFromEvents,
  buildMatchGrid,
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
  MapInfo,
  MatchData,
  PlayerData,
} from '../types';

function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function chooseNiceScaleUnits(pxPerUnit: number): { units: number; px: number } {
  const candidates = [5, 10, 25, 50, 100, 200, 250, 500];
  const targetPx = 88;
  let best = candidates[0];
  let bestDiff = Infinity;
  for (const u of candidates) {
    const px = u * pxPerUnit;
    if (px >= 36 && px <= 145) {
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
  kind: 'single' | 'cluster';
  marker?: HitMarker;
  cluster?: ClusteredGroup;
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
  const flyRafRef = useRef<number | null>(null);
  const visibleCountRef = useRef<number>(0);

  const [size, setSize] = useState({ w: 800, h: 700 });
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
  } | null>(null);

  const [hovered, setHovered] = useState<HoverInfo | null>(null);
  const [cursorUv, setCursorUv] = useState<{ u: number; v: number } | null>(null);
  const [isEmptyExplore, setIsEmptyExplore] = useState(false);

  const [rulerStart, setRulerStart] = useState<{ u: number; v: number } | null>(null);
  const [rulerEnd, setRulerEnd] = useState<{ u: number; v: number } | null>(null);
  const [rulerPinned, setRulerPinned] = useState(false);

  useEffect(() => {
    if (!state.rulerActive) {
      setRulerStart(null);
      setRulerEnd(null);
      setRulerPinned(false);
    }
  }, [state.rulerActive]);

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
    return fitMapToViewport(size.w, size.h, mw, mh);
  }, [size.w, size.h, mapInfo?.w, mapInfo?.h]);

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
    return { x: 14, y: size.h - h - 48, w, h };
  }, [mapInfo, state.view.zoom, size.h]);

  const aggTree = useMemo(() => {
    const coords = new Float32Array(aggEvents.length * 2);
    for (let i = 0; i < aggEvents.length; i++) {
      coords[i * 2] = aggEvents[i].u;
      coords[i * 2 + 1] = aggEvents[i].v;
    }
    return new PackedHilbertRTree(coords, 16);
  }, [aggEvents]);

  // Reactive O(W*H) Gaussian KDE offscreen canvas (supports Phase Window on BOTH Traffic & Discrete layers)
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
        const useTimed = phaseNarrowed && heatmaps.every((hm) => hm.traffic_human_t && hm.traffic_bot_t);
        if (useTimed) {
          const timedArrays: [number, number, number][][] = [];
          for (const hm of heatmaps) {
            if (state.actors.humans && (split === 'both' || split === 'human') && hm.traffic_human_t) {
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
      state.heatmapOpts.opacity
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

  // LAYER PASS 1 (Background Canvas): Minimap + Dimmer + Grid + Gaussian KDE
  useEffect(() => {
    const bg = bgCanvasRef.current;
    if (!bg || !mapImg || !imgLoaded) return;
    const dpr = window.devicePixelRatio || 1;
    bg.width = Math.max(1, Math.floor(size.w * dpr));
    bg.height = Math.max(1, Math.floor(size.h * dpr));
    const ctx = bg.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    const { zoom, panX, panY } = state.view;
    renderMinimap(ctx, mapImg, fit, zoom, panX, panY, state.mapDim, state.showGrid);
    renderHeatmapLayer(ctx, heatCanvas, fit, zoom, panX, panY);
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
  ]);

  // LAYER PASS 2 (Foreground Canvas): R-Tree culled/clustered markers, paths, dots, ruler, PiP
  useEffect(() => {
    const fg = fgCanvasRef.current;
    if (!fg || !mapImg || !imgLoaded) return;
    const dpr = window.devicePixelRatio || 1;
    fg.width = Math.max(1, Math.floor(size.w * dpr));
    fg.height = Math.max(1, Math.floor(size.h * dpr));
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
        state.selectedPlayerUid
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
        }
      );
      matchSpatialRef.current.build(hits);
      if (visibleCountRef.current !== hits.length) {
        visibleCountRef.current = hits.length;
        setIsEmptyExplore(false);
      }

      renderDots(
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
        state.selectedPlayerUid
      );
    } else {
      // Optional Explore sample trajectories underneath markers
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
          0.38
        );
      }

      const topLeft = screenToUv(0, 0, fit, zoom, panX, panY);
      const botRight = screenToUv(size.w, size.h, fit, zoom, panX, panY);
      const minU = Math.max(0, Math.min(topLeft.u, botRight.u) - 0.03);
      const maxU = Math.min(1, Math.max(topLeft.u, botRight.u) + 0.03);
      const minV = Math.max(0, Math.min(topLeft.v, botRight.v) - 0.03);
      const maxV = Math.min(1, Math.max(topLeft.v, botRight.v) + 0.03);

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
        24,
        state.clusterMarkers
      );
      const { clusters, singles } = renderClusteredAggregateMarkers(ctx, clustered);
      clustersRef.current = clusters;
      matchSpatialRef.current.build(singles);
    }

    if (state.rulerActive && rulerStart && rulerEnd && mapInfo) {
      const p1 = uvToScreen(rulerStart.u, rulerStart.v, fit, zoom, panX, panY);
      const p2 = uvToScreen(rulerEnd.u, rulerEnd.v, fit, zoom, panX, panY);
      const dist = uvWorldDistance(rulerStart.u, rulerStart.v, rulerEnd.u, rulerEnd.v, mapInfo.scale);

      ctx.save();
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const pt of [p1, p2]) {
        ctx.fillStyle = '#00E5FF';
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#080b12';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      const mx = (p1.sx + p2.sx) / 2;
      const my = (p1.sy + p2.sy) / 2 - 14;
      const label = `${dist.toFixed(1)} units`;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(8, 11, 18, 0.92)';
      ctx.beginPath();
      ctx.roundRect(mx - tw / 2 - 8, my - 10, tw + 16, 20, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#00E5FF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, mx, my);
      ctx.restore();
    }

    if (pipRect && mapInfo) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 11, 18, 0.88)';
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.48)';
      ctx.lineWidth = 1;
      ctx.fillRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
      ctx.strokeRect(pipRect.x - 2, pipRect.y - 2, pipRect.w + 4, pipRect.h + 4);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(mapImg, pipRect.x, pipRect.y, pipRect.w, pipRect.h);
      ctx.globalAlpha = 1;

      const tl = screenToUv(0, 0, fit, zoom, panX, panY);
      const br = screenToUv(size.w, size.h, fit, zoom, panX, panY);
      const u0 = Math.max(0, tl.u);
      const u1 = Math.min(1, br.u);
      const topFrac = Math.max(0, 1 - tl.v);
      const botFrac = Math.min(1, 1 - br.v);
      const rx = pipRect.x + u0 * pipRect.w;
      const ry = pipRect.y + topFrac * pipRect.h;
      const rw = Math.max(6, (u1 - u0) * pipRect.w);
      const rh = Math.max(6, (botFrac - topFrac) * pipRect.h);
      ctx.strokeStyle = '#00E5FF';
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
    state.rulerActive,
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
    const rawPanX = size.w / 2 - fit.baseX - u * fit.drawnW * zoom;
    const rawPanY = size.h / 2 - fit.baseY - (1 - v) * fit.drawnH * zoom;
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

    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: state.view.panX,
      panY: state.view.panY,
      moved: 0,
      inPip,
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

    const uv = screenToUv(mx, my, fit, state.view.zoom, state.view.panX, state.view.panY);
    const inBounds = uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1;
    setCursorUv(inBounds ? uv : null);

    if (state.rulerActive && rulerStart && !rulerPinned && inBounds) {
      setRulerEnd(uv);
      setHovered(null);
      return;
    }

    if (state.mode === 'explore' && clustersRef.current.length > 0) {
      for (let i = clustersRef.current.length - 1; i >= 0; i--) {
        const cl = clustersRef.current[i];
        const r = Math.min(20, 8.5 + Math.log2(cl.count) * 2.3) + 4;
        if (Math.hypot(cl.sx - mx, cl.sy - my) <= r) {
          setHovered({ kind: 'cluster', cluster: cl, clientX: e.clientX, clientY: e.clientY });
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

    if (!ds || ds.inPip || ds.moved > 4) return;
    const canvas = fgCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (isInsidePip(mx, my)) return;

    const uv = screenToUv(mx, my, fit, state.view.zoom, state.view.panX, state.view.panY);

    if (state.rulerActive && uv.u >= 0 && uv.u <= 1 && uv.v >= 0 && uv.v <= 1) {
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
      const anchor = uvToScreen(cl.u, cl.v, fit, oldZoom, state.view.panX, state.view.panY);
      const rawPanX =
        size.w / 2 - fit.baseX - ((anchor.sx - fit.baseX - state.view.panX) / oldZoom) * newZoom;
      const rawPanY =
        size.h / 2 - fit.baseY - ((anchor.sy - fit.baseY - state.view.panY) / oldZoom) * newZoom;
      const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
      setHovered(null);
      flyTo(newZoom, clamped.panX, clamped.panY);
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
  const scaleBar =
    mapInfo && fit.drawnW > 0
      ? chooseNiceScaleUnits((fit.drawnW * state.view.zoom) / mapInfo.scale)
      : null;

  return (
    <main className="canvas-area" ref={containerRef}>
      {(!imgLoaded || loadingData) && (
        <div
          className="skeleton"
          style={{ position: 'absolute', inset: 16, opacity: 0.22, pointerEvents: 'none' }}
        />
      )}

      <canvas
        ref={bgCanvasRef}
        className="canvas-el"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      />
      <canvas
        ref={fgCanvasRef}
        className="canvas-el"
        style={{ position: 'relative', zIndex: 2 }}
        data-dragging={dragging && state.view.zoom > 1.001}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragStartRef.current = null;
          setDragging(false);
          setHovered(null);
          setCursorUv(null);
        }}
      />

      {state.mode === 'match' && activeMatch && (
        <div className="match-hud-banner">
          <button
            type="button"
            className="sort-select"
            onClick={() => dispatch({ type: 'SET_MODE', mode: 'explore' })}
          >
            ← Explore
          </button>
          <span className="mono" style={{ color: '#00E5FF', fontWeight: 700 }}>
            {activeMatch.id.slice(0, 8)}
          </span>
          <span style={{ color: '#94a3b8' }}>
            {activeMatch.date} · {fmtTime(activeMatch.dur)} ·{' '}
            {activeMatch.players.filter((p) => !p.bot).length}H{' '}
            {activeMatch.players.filter((p) => p.bot).length}B
          </span>
        </div>
      )}

      {imgLoaded &&
        !loadingData &&
        state.mode === 'explore' &&
        isEmptyExplore &&
        state.heatmap === 'off' &&
        !state.exploreShowPaths && (
          <div className="canvas-empty-banner">
            No telemetry events match the active filter
          </div>
        )}

      {state.heatmap !== 'off' && (
        <div className="heat-scale">
          <span>Low</span>
          <div className="heat-scale__bar" />
          <span>High</span>
        </div>
      )}

      {cursorUv && worldCoord && (
        <div className="coord-hud">
          UV ({cursorUv.u.toFixed(4)}, {cursorUv.v.toFixed(4)}) · World ({worldCoord.x.toFixed(1)},{' '}
          {worldCoord.z.toFixed(1)})
        </div>
      )}

      {scaleBar && (
        <div className="scale-bar" title="World coordinate scale at current zoom">
          <span className="mono">{scaleBar.units} units</span>
          <div className="scale-bar__line" style={{ width: scaleBar.px }} />
        </div>
      )}

      <div className="zoom-controls" aria-label="Zoom controls">
        <button type="button" className="zoom-btn" onClick={() => zoomStep(1)} title="Zoom in">
          +
        </button>
        <div className="zoom-label">{state.view.zoom.toFixed(1)}×</div>
        <button type="button" className="zoom-btn" onClick={() => zoomStep(-1)} title="Zoom out">
          −
        </button>
        <button
          type="button"
          className="zoom-btn"
          onClick={() => flyTo(1, 0, 0)}
          title="Reset zoom (R)"
          style={{ fontSize: 11 }}
        >
          1:1
        </button>
      </div>

      {hovered && (
        <div
          className="canvas-tooltip"
          style={{
            left: Math.min(hovered.clientX + 14, window.innerWidth - 220),
            top: Math.min(hovered.clientY + 14, window.innerHeight - 140),
          }}
        >
          {hovered.kind === 'cluster' && hovered.cluster ? (
            <>
              <div className="tooltip__title">
                <span>Cluster ({hovered.cluster.count} events)</span>
              </div>
              <div className="tooltip__row">
                <span>Kills / Deaths</span>
                <span>
                  {hovered.cluster.counts.K} / {hovered.cluster.counts.D}
                </span>
              </div>
              <div className="tooltip__row">
                <span>Storm / Loot</span>
                <span>
                  {hovered.cluster.counts.S} / {hovered.cluster.counts.L}
                </span>
              </div>
              <div className="tooltip__hint">Click to zoom in &amp; unpack</div>
            </>
          ) : hovered.marker ? (
            <>
              <div className="tooltip__title">
                <span>{EVENT_LABELS[hovered.marker.code]}</span>
                {hovered.marker.isDup && <span className="tooltip__dup">DUP</span>}
              </div>
              <div className="tooltip__row">
                <span>Actor</span>
                <span>{hovered.marker.isBot ? 'Bot' : 'Human'}</span>
              </div>
              <div className="tooltip__row">
                <span>Time</span>
                <span>{fmtTime(hovered.marker.t)}</span>
              </div>
              <div className="tooltip__row">
                <span>Match</span>
                <span>{hovered.marker.matchId.slice(0, 8)}</span>
              </div>
              {state.mode === 'explore' && hovered.marker.matchId && (
                <div className="tooltip__hint">
                  Click to open match at {fmtTime(hovered.marker.t)}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
