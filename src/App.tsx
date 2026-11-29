import { useEffect, useMemo, useRef, useState } from 'react';
import { BottomDock } from './components/BottomDock';
import { CanvasView } from './components/CanvasView';
import { Header } from './components/Header';
import { HelpModal } from './components/HelpModal';
import { RightPanel } from './components/RightPanel';
import { Sidebar } from './components/Sidebar';
import { loadAggregate, loadHeatmap, loadIndex, loadMatch } from './lib/dataLoader';
import { PLAYBACK_SPEEDS, StateProvider, useAppState } from './state';
import {
  AggregateData,
  AggregateEvent,
  HeatmapData,
  IndexData,
  MatchData,
  PlayerData,
} from './types';

function AppShell() {
  const { state, dispatch } = useAppState();
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [indexData, setIndexData] = useState<IndexData | null>(null);
  const [aggregates, setAggregates] = useState<AggregateData[]>([]);
  const [heatmaps, setHeatmaps] = useState<HeatmapData[]>([]);
  const [samplePlayers, setSamplePlayers] = useState<PlayerData[]>([]);
  const [activeMatch, setActiveMatch] = useState<MatchData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    loadIndex()
      .then((data) => {
        setIndexData(data);
        dispatch({ type: 'INIT_FROM_INDEX', index: data });
      })
      .catch((err) => setErrorMsg(String(err)));
  }, [dispatch]);

  const mapDateMatches = useMemo(() => {
    if (!indexData || !state.map) return [];
    const dateSet = state.dates.length > 0 ? new Set(state.dates) : null;
    return indexData.matches.filter((m) => {
      if (m.map !== state.map) return false;
      if (dateSet && !dateSet.has(m.date)) return false;
      return true;
    });
  }, [indexData, state.map, state.dates]);

  const displayedMatches = useMemo(() => {
    const q = state.searchQuery.trim().toLowerCase();
    return mapDateMatches.filter((m) => {
      if (q && !m.id.toLowerCase().includes(q)) return false;
      if (state.quickFilter === 'bots' && m.bots === 0) return false;
      if (state.quickFilter === 'bot_only' && m.humans !== 0) return false;
      if (state.quickFilter === 'multi_human' && m.humans < 2) return false;
      if (state.quickFilter === 'storm' && m.storm === 0) return false;
      return true;
    });
  }, [mapDateMatches, state.searchQuery, state.quickFilter]);

  const allowedMatchIds = useMemo(() => {
    if (!state.searchQuery.trim() && state.quickFilter === 'all') return null;
    return new Set(displayedMatches.map((m) => m.id));
  }, [displayedMatches, state.searchQuery, state.quickFilter]);

  useEffect(() => {
    if (!indexData || !state.map) return;
    let cancelled = false;
    const allDays = indexData.days.map((d) => d.iso);
    const daysToLoad = state.dates.length > 0 ? state.dates : allDays;
    setLoadingData(true);

    Promise.all([
      Promise.all(daysToLoad.map((d) => loadAggregate(state.map, d))),
      Promise.all(daysToLoad.map((d) => loadHeatmap(state.map, d))),
    ])
      .then(([aggs, hms]) => {
        if (cancelled) return;
        setAggregates(aggs.filter((x): x is AggregateData => x !== null));
        setHeatmaps(hms.filter((x): x is HeatmapData => x !== null));
        setLoadingData(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(String(err));
          setLoadingData(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [indexData, state.map, state.dates]);

  useEffect(() => {
    if (state.mode !== 'explore' || !state.exploreShowPaths) {
      setSamplePlayers([]);
      return;
    }
    let cancelled = false;
    const topMatches = displayedMatches.slice(0, 20);
    if (topMatches.length === 0) {
      setSamplePlayers([]);
      return;
    }
    Promise.all(topMatches.map((m) => loadMatch(m.id).catch(() => null))).then((loaded) => {
      if (cancelled) return;
      const merged: PlayerData[] = [];
      for (const m of loaded) {
        if (!m) continue;
        for (const p of m.players) merged.push(p);
      }
      setSamplePlayers(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [state.mode, state.exploreShowPaths, displayedMatches]);

  const aggEvents = useMemo<AggregateEvent[]>(() => {
    const list: AggregateEvent[] = [];
    for (const agg of aggregates) {
      for (const [matchIdx, t, u, v, code, botOwner, dup] of agg.ev) {
        list.push({
          matchId: agg.matches[matchIdx] ?? '',
          t,
          u,
          v,
          code,
          isBot: botOwner === 1,
          isDup: dup === 1,
        });
      }
    }
    return list;
  }, [aggregates]);

  useEffect(() => {
    if (!state.matchId) {
      setActiveMatch(null);
      return;
    }
    let cancelled = false;
    setLoadingData(true);
    loadMatch(state.matchId)
      .then((m) => {
        if (cancelled) return;
        setActiveMatch(m);
        if (m.map !== state.map) {
          dispatch({ type: 'SELECT_MATCH', matchId: m.id, map: m.map, t: state.playback.t });
        }
        setLoadingData(false);
      })
      .catch(() => {
        if (!cancelled) {
          setErrorMsg('Match data unavailable');
          setLoadingData(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [state.matchId]);

  const playbackTRef = useRef(state.playback.t);
  const speedRef = useRef(state.playback.speed);
  const loopRef = useRef(state.playback.loop);
  speedRef.current = state.playback.speed;
  loopRef.current = state.playback.loop;
  if (!state.playback.playing) {
    playbackTRef.current = state.playback.t;
  }

  useEffect(() => {
    if (state.mode !== 'match' || !state.playback.playing || !activeMatch) return;
    let rafId = 0;
    let lastNow = performance.now();

    const loop = (now: number) => {
      const dtSec = Math.min((now - lastNow) / 1000, 0.1);
      lastNow = now;
      const nextT = playbackTRef.current + dtSec * speedRef.current;
      if (nextT >= activeMatch.dur) {
        if (loopRef.current) {
          playbackTRef.current = 0;
          dispatch({ type: 'SET_PLAYBACK', playback: { t: 0 } });
        } else {
          playbackTRef.current = activeMatch.dur;
          dispatch({ type: 'SET_PLAYBACK', playback: { t: activeMatch.dur, playing: false } });
          return;
        }
      } else {
        playbackTRef.current = nextT;
        dispatch({ type: 'SET_PLAYBACK', playback: { t: nextT } });
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [state.mode, state.playback.playing, activeMatch, dispatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        if (helpOpen) setHelpOpen(false);
        else if (state.zoneRect) dispatch({ type: 'SET_ZONE_RECT', zone: null });
        else if (state.activeTool !== 'pan') dispatch({ type: 'SET_TOOL', tool: 'pan' });
        return;
      }
      if (e.key === 'v' || e.key === 'V') {
        dispatch({ type: 'SET_TOOL', tool: 'pan' });
        return;
      }
      if (e.key === 'z' || e.key === 'Z') {
        dispatch({ type: 'SET_TOOL', tool: state.activeTool === 'zone' ? 'pan' : 'zone' });
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        dispatch({ type: 'SET_TOOL', tool: state.activeTool === 'ruler' ? 'pan' : 'ruler' });
        return;
      }
      if (e.key === 'i' || e.key === 'I') {
        dispatch({
          type: 'SET_PROJECTION',
          projection: state.projection === 'iso' ? '2d' : 'iso',
        });
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        dispatch({ type: 'RESET_VIEW' });
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        dispatch({ type: 'TOGGLE_GRID' });
        return;
      }
      if (state.mode !== 'match' || !activeMatch) return;

      if (e.key === ' ') {
        e.preventDefault();
        const atEnd = !state.playback.playing && state.playback.t >= activeMatch.dur;
        dispatch({
          type: 'SET_PLAYBACK',
          playback: { t: atEnd ? 0 : state.playback.t, playing: !state.playback.playing },
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dispatch({
          type: 'SET_PLAYBACK',
          playback: { t: Math.max(0, state.playback.t - 5), playing: false },
        });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        dispatch({
          type: 'SET_PLAYBACK',
          playback: { t: Math.min(activeMatch.dur, state.playback.t + 5), playing: false },
        });
      } else if (e.key === '[') {
        const idx = PLAYBACK_SPEEDS.indexOf(state.playback.speed);
        if (idx > 0) dispatch({ type: 'SET_PLAYBACK', playback: { speed: PLAYBACK_SPEEDS[idx - 1] } });
      } else if (e.key === ']') {
        const idx = PLAYBACK_SPEEDS.indexOf(state.playback.speed);
        if (idx < PLAYBACK_SPEEDS.length - 1) {
          dispatch({ type: 'SET_PLAYBACK', playback: { speed: PLAYBACK_SPEEDS[idx + 1] } });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.mode,
    state.playback,
    state.activeTool,
    state.zoneRect,
    state.projection,
    activeMatch,
    helpOpen,
    dispatch,
  ]);

  useEffect(() => {
    if (!errorMsg) return;
    const timer = setTimeout(() => setErrorMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [errorMsg]);

  const handleExportPng = () => {
    const bg = bgCanvasRef.current;
    const fg = fgCanvasRef.current;
    if (!bg || !fg) return;
    const merged = document.createElement('canvas');
    merged.width = bg.width;
    merged.height = bg.height;
    const mctx = merged.getContext('2d');
    if (!mctx) return;
    mctx.fillStyle = '#05070d';
    mctx.fillRect(0, 0, merged.width, merged.height);
    mctx.drawImage(bg, 0, 0);
    mctx.drawImage(fg, 0, 0);
    const link = document.createElement('a');
    link.download = `lila_${state.map}_${state.projection}_${state.mode}.png`;
    link.href = merged.toDataURL('image/png');
    link.click();
  };

  const mapInfo = indexData && state.map ? indexData.maps[state.map] ?? null : null;
  const maxDur = indexData?.maxDur ?? 0;

  return (
    <div className="app-shell">
      <CanvasView
        bgCanvasRef={bgCanvasRef}
        fgCanvasRef={fgCanvasRef}
        mapInfo={mapInfo}
        aggEvents={aggEvents}
        allowedMatchIds={allowedMatchIds}
        heatmaps={heatmaps}
        samplePlayers={samplePlayers}
        activeMatch={activeMatch}
        maxDur={maxDur}
        loadingData={loadingData}
      />

      <Header
        indexData={indexData}
        filteredMatches={displayedMatches}
        onExportPng={handleExportPng}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <Sidebar
        indexData={indexData}
        displayedMatches={displayedMatches}
        loadingIndex={!indexData}
      />

      <RightPanel
        displayedMatches={displayedMatches}
        aggEvents={aggEvents}
        allowedMatchIds={allowedMatchIds}
        activeMatch={activeMatch}
        maxDur={maxDur}
      />

      <BottomDock
        indexData={indexData}
        displayedMatches={displayedMatches}
        activeMatch={activeMatch}
      />

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}
      {errorMsg && (
        <div
          className="glass-island mono"
          style={{
            position: 'fixed',
            bottom: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 80,
            padding: '8px 14px',
            borderRadius: 10,
            borderColor: '#ff1744',
            color: '#ff6b81',
            fontSize: 12,
          }}
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <StateProvider>
      <AppShell />
    </StateProvider>
  );
}
