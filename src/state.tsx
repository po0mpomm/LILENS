import React, { createContext, useContext, useEffect, useReducer } from 'react';
import { parseStateFromQuery, serializeStateToQuery } from './lib/url';
import { AppState, HeatmapLayer, IndexData, MapId, MatchQuickFilter, Mode, SortOrder } from './types';

export const PLAYBACK_SPEEDS = [1, 2, 5, 10, 20];

export type Action =
  | { type: 'INIT_FROM_INDEX'; index: IndexData }
  | { type: 'SET_MODE'; mode: Mode }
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
  | { type: 'TOGGLE_RULER' }
  | { type: 'SET_EXPLORE_TIME_RANGE'; range: [number, number] }
  | { type: 'SET_HEATMAP'; layer: HeatmapLayer }
  | { type: 'SET_HEATMAP_OPTS'; opts: Partial<AppState['heatmapOpts']> }
  | { type: 'SET_VIEW'; view: Partial<AppState['view']> }
  | { type: 'RESET_VIEW' }
  | { type: 'SET_PLAYBACK'; playback: Partial<AppState['playback']> };

const INITIAL_STATE: AppState = {
  mode: 'explore',
  map: '',
  dates: [],
  matchId: null,
  searchQuery: '',
  quickFilter: 'all',
  sortBy: 'date',
  selectedPlayerUid: null,
  actors: { humans: true, bots: true },
  eventToggles: { K: true, D: true, S: true, L: true },
  showDuplicates: false,
  showGhost: true,
  clusterMarkers: true,
  exploreShowPaths: false,
  showGrid: false,
  mapDim: 0,
  exploreTimeRange: [0, 9999],
  heatmap: 'traffic',
  heatmapOpts: { opacity: 0.48, radius: 18, actorSplit: 'both' },
  rulerActive: false,
  view: { zoom: 1, panX: 0, panY: 0 },
  playback: { t: 0, playing: false, speed: 5, loop: false },
};

function createInitialState(): AppState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  const parsed = parseStateFromQuery(window.location.search);
  return {
    ...INITIAL_STATE,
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
        playback: { ...state.playback, playing: false },
      };
    case 'SET_MAP':
      return {
        ...state,
        map: action.map,
        matchId: null,
        selectedPlayerUid: null,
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
      return { ...state, dates: nextDates };
    }
    case 'CLEAR_DATES':
      return { ...state, dates: [] };
    case 'SET_SEARCH':
      return { ...state, searchQuery: action.query };
    case 'SET_QUICK_FILTER':
      return { ...state, quickFilter: action.filter };
    case 'SELECT_MATCH':
      return {
        ...state,
        mode: 'match',
        map: action.map ?? state.map,
        matchId: action.matchId,
        selectedPlayerUid: null,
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
        actors: { ...state.actors, [action.actor]: !state.actors[action.actor] },
      };
    case 'TOGGLE_EVENT':
      return {
        ...state,
        eventToggles: { ...state.eventToggles, [action.key]: !state.eventToggles[action.key] },
      };
    case 'TOGGLE_DUPLICATES':
      return { ...state, showDuplicates: !state.showDuplicates };
    case 'TOGGLE_GHOST':
      return { ...state, showGhost: !state.showGhost };
    case 'TOGGLE_CLUSTER':
      return { ...state, clusterMarkers: !state.clusterMarkers };
    case 'TOGGLE_EXPLORE_PATHS':
      return { ...state, exploreShowPaths: !state.exploreShowPaths };
    case 'TOGGLE_GRID':
      return { ...state, showGrid: !state.showGrid };
    case 'SET_MAP_DIM':
      return { ...state, mapDim: action.dim };
    case 'TOGGLE_RULER':
      return { ...state, rulerActive: !state.rulerActive };
    case 'SET_EXPLORE_TIME_RANGE':
      return { ...state, exploreTimeRange: action.range };
    case 'SET_HEATMAP':
      return { ...state, heatmap: action.layer };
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
    if (!state.map) return;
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
    state.actors.humans,
    state.actors.bots,
    state.clusterMarkers,
    state.showDuplicates,
    state.playback.speed,
    Math.round(state.playback.t),
  ]);

  return <StateContext.Provider value={{ state, dispatch }}>{children}</StateContext.Provider>;
}

export function useAppState(): StateContextValue {
  const ctx = useContext(StateContext);
  if (!ctx) throw new Error('useAppState must be used inside StateProvider');
  return ctx;
}
