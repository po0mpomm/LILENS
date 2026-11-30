import React, { createContext, useContext, useEffect, useReducer } from 'react';
import { parseStateFromQuery, serializeStateToQuery } from './lib/url';
import {
  AppState,
  CanvasTool,
  DesignerPreset,
  HeatmapLayer,
  IndexData,
  MapId,
  MatchQuickFilter,
  Mode,
  ProjectionMode,
  RightTab,
  SortOrder,
  ZoneRect,
} from './types';

export const PLAYBACK_SPEEDS = [1, 2, 5, 10, 20];

export function sanitizeToolForDimension(tool: CanvasTool, dim: '2d' | '3d'): CanvasTool {
  if (dim === '2d' && (tool === 'sightline' || tool === 'storm')) {
    return 'pan';
  }
  return tool;
}

export type Action =
  | { type: 'INIT_FROM_INDEX'; index: IndexData }
  | { type: 'SET_MODE'; mode: Mode }
  | { type: 'SET_PROJECTION'; projection: ProjectionMode }
  | { type: 'SET_TOOL'; tool: CanvasTool }
  | { type: 'SET_ZONE_RECT'; zone: ZoneRect | null }
  | { type: 'TOGGLE_LEFT_PANEL'; open?: boolean }
  | { type: 'TOGGLE_RIGHT_PANEL'; open?: boolean }
  | { type: 'SET_RIGHT_TAB'; tab: RightTab }
  | { type: 'APPLY_PRESET'; preset: DesignerPreset; index: IndexData }
  | { type: 'SET_MAP'; map: MapId; maxDur?: number }
  | { type: 'TOGGLE_DATE'; date: string }
  | { type: 'CLEAR_DATES' }
  | { type: 'SET_SEARCH'; query: string }
  | { type: 'SET_QUICK_FILTER'; filter: MatchQuickFilter }
  | { type: 'SELECT_MATCH'; matchId: string; map?: MapId; t?: number; dur?: number }
  | { type: 'SELECT_PLAYER'; uid: string | null }
  | { type: 'SET_SORT'; sortBy: SortOrder }
  | { type: 'TOGGLE_ACTOR'; actor: 'humans' | 'bots' }
  | { type: 'TOGGLE_EVENT'; key: 'K' | 'D' | 'S' | 'L' }
  | { type: 'TOGGLE_DUPLICATES' }
  | { type: 'TOGGLE_GHOST' }
  | { type: 'TOGGLE_CLUSTER' }
  | { type: 'TOGGLE_EXPLORE_PATHS' }
  | { type: 'TOGGLE_GRID' }
  | { type: 'SET_MAP_DIM'; dim: number }
  | { type: 'SET_EXPLORE_TIME_RANGE'; range: [number, number] }
  | { type: 'SET_HEATMAP'; layer: HeatmapLayer }
  | { type: 'SET_HEATMAP_OPTS'; opts: Partial<AppState['heatmapOpts']> }
  | { type: 'SET_VIEW'; view: Partial<AppState['view']> }
  | { type: 'RESET_VIEW' }
  | { type: 'SET_PLAYBACK'; playback: Partial<AppState['playback']> };

const INITIAL_STATE: AppState = {
  mode: 'explore',
  projection: '2d',
  activeTool: 'pan',
  activePreset: 'kill_chokes',
  leftOpen: true,
  rightOpen: true,
  rightTab: 'layers',
  zoneRect: null,
  map: '',
  dates: [],
  matchId: null,
  searchQuery: '',
  quickFilter: 'all',
  sortBy: 'date',
  selectedPlayerUid: null,
  actors: { humans: true, bots: true },
  eventToggles: { K: true, D: true, S: true, L: false },
  showDuplicates: false,
  showGhost: true,
  clusterMarkers: true,
  exploreShowPaths: false,
  showGrid: false,
  mapDim: 0.1,
  exploreTimeRange: [0, 9999],
  heatmap: 'kill',
  heatmapOpts: { opacity: 0.5, radius: 18, actorSplit: 'both' },
  view: { zoom: 1, panX: 0, panY: 0 },
  playback: { t: 0, playing: false, speed: 5, loop: false },
};

function createInitialState(): AppState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  const parsed = parseStateFromQuery(window.location.search);
  const w = window.innerWidth;
  return {
    ...INITIAL_STATE,
    leftOpen: w >= 1024,
    rightOpen: w >= 1120,
    ...parsed,
    playback: { ...INITIAL_STATE.playback, ...(parsed.playback ?? {}) },
  };
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'INIT_FROM_INDEX': {
      const mapIds = Object.keys(action.index.maps);
      let nextMap = state.map;
      if (!nextMap || !action.index.maps[nextMap]) {
        const counts: Record<string, number> = {};
        for (const m of action.index.matches) {
          counts[m.map] = (counts[m.map] ?? 0) + 1;
        }
        nextMap = mapIds.sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))[0] ?? '';
      }
      return {
        ...state,
        map: nextMap,
        exploreTimeRange: [0, action.index.maxDur || 900],
      };
    }
    case 'SET_MODE':
      return {
        ...state,
        mode: action.mode,
        activePreset: null,
        rightTab: action.mode === 'match' ? 'match' : 'layers',
        playback: { ...state.playback, playing: false },
      };
    case 'SET_PROJECTION':
      return { ...state, projection: action.projection };
    case 'SET_TOOL':
      return { ...state, activeTool: action.tool };
    case 'SET_ZONE_RECT': {
      const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
      return {
        ...state,
        zoneRect: action.zone,
        rightTab: action.zone ? 'metrics' : state.rightTab,
        rightOpen: action.zone ? true : state.rightOpen,
        leftOpen: action.zone && mobile ? false : state.leftOpen,
      };
    }
    case 'TOGGLE_LEFT_PANEL': {
      const nextLeft = action.open ?? !state.leftOpen;
      const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
      return {
        ...state,
        leftOpen: nextLeft,
        rightOpen: nextLeft && mobile ? false : state.rightOpen,
      };
    }
    case 'TOGGLE_RIGHT_PANEL': {
      const nextRight = action.open ?? !state.rightOpen;
      const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
      return {
        ...state,
        rightOpen: nextRight,
        leftOpen: nextRight && mobile ? false : state.leftOpen,
      };
    }
    case 'SET_RIGHT_TAB': {
      const mobile = typeof window !== 'undefined' && window.innerWidth < 768;
      return {
        ...state,
        rightTab: action.tab,
        rightOpen: true,
        leftOpen: mobile ? false : state.leftOpen,
      };
    }
    case 'APPLY_PRESET': {
      const matches = action.index.matches;
      const maxDur = action.index.maxDur || 900;
      const mapIds = Object.keys(action.index.maps);
      const findMapByStormRate = () => {
        const stats: Record<string, { storm: number; total: number }> = {};
        for (const m of matches) {
          if (!stats[m.map]) stats[m.map] = { storm: 0, total: 0 };
          stats[m.map].storm += m.storm;
          stats[m.map].total += 1;
        }
        return (
          mapIds.sort(
            (a, b) =>
              (stats[b]?.storm ?? 0) / Math.max(1, stats[b]?.total ?? 1) -
              (stats[a]?.storm ?? 0) / Math.max(1, stats[a]?.total ?? 1)
          )[0] ?? state.map
        );
      };
      const primaryMap =
        mapIds.sort(
          (a, b) =>
            matches.filter((m) => m.map === b).length -
            matches.filter((m) => m.map === a).length
        )[0] ?? state.map;

      if (action.preset === 'storm_traps') {
        return {
          ...state,
          mode: 'explore',
          activePreset: action.preset,
          map: findMapByStormRate(),
          dates: [],
          quickFilter: 'storm',
          heatmap: 'storm',
          eventToggles: { K: false, D: false, S: true, L: false },
          clusterMarkers: false,
          exploreTimeRange: [0, maxDur],
          zoneRect: null,
          view: { zoom: 1, panX: 0, panY: 0 },
        };
      }
      if (action.preset === 'kill_chokes') {
        return {
          ...state,
          mode: 'explore',
          activePreset: action.preset,
          map: state.map || primaryMap,
          dates: [],
          quickFilter: 'all',
          heatmap: 'kill',
          eventToggles: { K: true, D: false, S: false, L: false },
          clusterMarkers: true,
          exploreTimeRange: [0, maxDur],
          zoneRect: null,
          view: { zoom: 1, panX: 0, panY: 0 },
        };
      }
      if (action.preset === 'safe_loot') {
        return {
          ...state,
          mode: 'explore',
          activePreset: action.preset,
          map: state.map || primaryMap,
          dates: [],
          quickFilter: 'all',
          heatmap: 'loot',
          eventToggles: { K: true, D: false, S: false, L: false },
          clusterMarkers: true,
          exploreTimeRange: [0, maxDur],
          zoneRect: null,
          view: { zoom: 1, panX: 0, panY: 0 },
        };
      }
      if (action.preset === 'rare_2h') {
        const m2h =
          matches.find((m) => m.map === state.map && m.humans >= 2) ??
          matches.find((m) => m.humans >= 2) ??
          matches[0];
        if (!m2h) return state;
        return {
          ...state,
          mode: 'match',
          activePreset: action.preset,
          map: m2h.map,
          matchId: m2h.id,
          rightTab: 'match',
          eventToggles: { K: true, D: true, S: true, L: true },
          playback: { ...state.playback, t: m2h.dur, playing: false },
          view: { zoom: 1, panX: 0, panY: 0 },
        };
      }
      const mBot =
        [...matches]
          .filter((m) => !state.map || m.map === state.map)
          .sort((a, b) => b.bots + b.kills - (a.bots + a.kills))[0] ?? matches[0];
      if (!mBot) return state;
      return {
        ...state,
        mode: 'match',
        activePreset: action.preset,
        map: mBot.map,
        matchId: mBot.id,
        rightTab: 'match',
        eventToggles: { K: true, D: true, S: true, L: true },
        playback: { ...state.playback, t: mBot.dur, playing: false },
        view: { zoom: 1, panX: 0, panY: 0 },
      };
    }
    case 'SET_MAP':
      return {
        ...state,
        activePreset: null,
        map: action.map,
        matchId: null,
        selectedPlayerUid: null,
        zoneRect: null,
        mode: 'explore',
        view: { zoom: 1, panX: 0, panY: 0 },
        playback: { ...state.playback, t: 0, playing: false },
        exploreTimeRange:
          action.maxDur !== undefined ? [0, action.maxDur] : state.exploreTimeRange,
      };
    case 'TOGGLE_DATE': {
      const exists = state.dates.includes(action.date);
      const nextDates = exists
        ? state.dates.filter((d) => d !== action.date)
        : [...state.dates, action.date].sort();
      return { ...state, activePreset: null, dates: nextDates };
    }
    case 'CLEAR_DATES':
      return { ...state, activePreset: null, dates: [] };
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.query };
    case 'SET_QUICK_FILTER':
      return { ...state, activePreset: null, quickFilter: action.filter };
    case 'SELECT_MATCH':
      return {
        ...state,
        mode: 'match',
        activePreset: null,
        rightTab: 'match',
        map: action.map ?? state.map,
        matchId: action.matchId,
        selectedPlayerUid: null,
        eventToggles: { K: true, D: true, S: true, L: true },
        view:
          action.map && action.map !== state.map
            ? { zoom: 1, panX: 0, panY: 0 }
            : state.view,
        playback: {
          ...state.playback,
          t: action.t !== undefined ? action.t : (action.dur ?? state.playback.t),
          playing: false,
        },
      };
    case 'SELECT_PLAYER':
      return {
        ...state,
        selectedPlayerUid: state.selectedPlayerUid === action.uid ? null : action.uid,
      };
    case 'SET_SORT':
      return { ...state, sortBy: action.sortBy };
    case 'TOGGLE_ACTOR':
      return {
        ...state,
        activePreset: null,
        actors: { ...state.actors, [action.actor]: !state.actors[action.actor] },
      };
    case 'TOGGLE_EVENT':
      return {
        ...state,
        activePreset: null,
        eventToggles: { ...state.eventToggles, [action.key]: !state.eventToggles[action.key] },
      };
    case 'TOGGLE_DUPLICATES':
      return { ...state, showDuplicates: !state.showDuplicates };
    case 'TOGGLE_GHOST':
      return { ...state, showGhost: !state.showGhost };
    case 'TOGGLE_CLUSTER':
      return { ...state, activePreset: null, clusterMarkers: !state.clusterMarkers };
    case 'TOGGLE_EXPLORE_PATHS':
      return { ...state, exploreShowPaths: !state.exploreShowPaths };
    case 'TOGGLE_GRID':
      return { ...state, showGrid: !state.showGrid };
    case 'SET_MAP_DIM':
      return { ...state, mapDim: action.dim };
    case 'SET_EXPLORE_TIME_RANGE':
      return { ...state, activePreset: null, exploreTimeRange: action.range };
    case 'SET_HEATMAP':
      return { ...state, activePreset: null, heatmap: action.layer };
    case 'SET_HEATMAP_OPTS':
      return { ...state, heatmapOpts: { ...state.heatmapOpts, ...action.opts } };
    case 'SET_VIEW':
      return { ...state, view: { ...state.view, ...action.view } };
    case 'RESET_VIEW':
      return { ...state, view: { zoom: 1, panX: 0, panY: 0 } };
    case 'SET_PLAYBACK':
      return { ...state, playback: { ...state.playback, ...action.playback } };
    default:
      return state;
  }
}

interface StateContextValue {
  state: AppState;
  dispatch: React.Dispatch<Action>;
}

const StateContext = createContext<StateContextValue | null>(null);

export function StateProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState);

  useEffect(() => {
    if (!state.map || state.playback.playing) return;
    const query = serializeStateToQuery(state);
    if (window.location.search !== query) {
      window.history.replaceState(null, '', `${window.location.pathname}${query}`);
    }
  }, [
    state.map,
    state.dates,
    state.mode,
    state.matchId,
    state.heatmap,
    state.projection,
    state.actors.humans,
    state.actors.bots,
    state.clusterMarkers,
    state.showDuplicates,
    state.playback.speed,
    state.playback.playing,
    Math.round(state.playback.t),
  ]);

  return <StateContext.Provider value={{ state, dispatch }}>{children}</StateContext.Provider>;
}

export function useAppState(): StateContextValue {
  const ctx = useContext(StateContext);
  if (!ctx) throw new Error('useAppState must be used inside StateProvider');
  return ctx;
}
