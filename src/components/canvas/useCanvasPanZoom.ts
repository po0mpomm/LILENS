import { useCallback, useEffect, useMemo, useRef } from 'react';
import { clampPan, uvToScreen, ViewportFit } from '../../lib/mapping';
import { Action } from '../../state';
import { MapInfo, ProjectionMode } from '../../types';
import { PipRect } from './draw2DOverlays';

interface UseCanvasPanZoomArgs {
  fgCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  mapInfo: MapInfo | null;
  fit: ViewportFit;
  size: { w: number; h: number };
  view: { zoom: number; panX: number; panY: number };
  projection: ProjectionMode;
  rightOpen: boolean;
  dispatch: React.Dispatch<Action>;
}

/**
 * Manages 2D Canvas wheel zoom, eased flyTo transitions, and PiP minimap navigation.
 */
export function useCanvasPanZoom({
  fgCanvasRef,
  mapInfo,
  fit,
  size,
  view,
  projection,
  rightOpen,
  dispatch,
}: UseCanvasPanZoomArgs) {
  const flyRafRef = useRef<number | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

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

  const pipRect = useMemo<PipRect | null>(() => {
    if (!mapInfo || view.zoom <= 1.35) return null;
    const w = 104;
    const h = Math.round(w * (mapInfo.h / mapInfo.w));
    const rightOffset = rightOpen ? (size.w <= 1220 ? 280 : 306) : 16;
    return {
      x: Math.max(16, size.w - rightOffset - w - 44),
      y: Math.max(60, size.h - h - 64),
      w,
      h,
    };
  }, [mapInfo, view.zoom, rightOpen, size.w, size.h]);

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

      const oldZoom = view.zoom;
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const newZoom = Math.max(1.0, Math.min(8.0, Number((oldZoom * factor).toFixed(3))));
      if (newZoom === oldZoom) return;

      const rawPanX = mx - fit.baseX - ((mx - fit.baseX - view.panX) / oldZoom) * newZoom;
      const rawPanY = my - fit.baseY - ((my - fit.baseY - view.panY) / oldZoom) * newZoom;
      const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
      dispatch({ type: 'SET_VIEW', view: { zoom: newZoom, panX: clamped.panX, panY: clamped.panY } });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [fgCanvasRef, view, fit, size.w, size.h, dispatch]);

  const jumpCameraToPipPoint = useCallback(
    (mx: number, my: number) => {
      if (!pipRect) return;
      const u = Math.max(0, Math.min(1, (mx - pipRect.x) / pipRect.w));
      const v = Math.max(0, Math.min(1, 1 - (my - pipRect.y) / pipRect.h));
      const zoom = view.zoom;
      const atZeroPan = uvToScreen(u, v, fit, zoom, 0, 0, projection);
      const rawPanX = size.w / 2 - atZeroPan.sx;
      const rawPanY = size.h / 2 - atZeroPan.sy;
      const clamped = clampPan(rawPanX, rawPanY, zoom, fit, size.w, size.h);
      dispatch({ type: 'SET_VIEW', view: { panX: clamped.panX, panY: clamped.panY } });
    },
    [pipRect, view.zoom, fit, projection, size.w, size.h, dispatch]
  );

  const isInsidePip = useCallback(
    (mx: number, my: number) =>
      pipRect !== null &&
      mx >= pipRect.x &&
      mx <= pipRect.x + pipRect.w &&
      my >= pipRect.y &&
      my <= pipRect.y + pipRect.h,
    [pipRect]
  );

  const zoomStep = useCallback(
    (dir: 1 | -1) => {
      const oldZoom = view.zoom;
      const newZoom = Math.max(
        1.0,
        Math.min(8.0, Number((dir > 0 ? oldZoom * 1.4 : oldZoom / 1.4).toFixed(2)))
      );
      const cx = size.w / 2;
      const cy = size.h / 2;
      const rawPanX = cx - fit.baseX - ((cx - fit.baseX - view.panX) / oldZoom) * newZoom;
      const rawPanY = cy - fit.baseY - ((cy - fit.baseY - view.panY) / oldZoom) * newZoom;
      const clamped = clampPan(rawPanX, rawPanY, newZoom, fit, size.w, size.h);
      flyTo(newZoom, clamped.panX, clamped.panY);
    },
    [view.zoom, view.panX, view.panY, size.w, size.h, fit, flyTo]
  );

  return { flyTo, pipRect, jumpCameraToPipPoint, isInsidePip, zoomStep };
}
