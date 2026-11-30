export type MapId = string;

export type EventCode = 'K' | 'BK' | 'D' | 'BD' | 'S' | 'L';

export type Mode = 'explore' | 'match';

export type ProjectionMode = '2d' | 'iso';

export type CameraMode3D = 'orbit' | 'pov' | 'flythrough';

export type SplitMode3D = 'off' | 'phase' | 'actors' | 'risk' | 'dates';

export type CanvasTool = 'pan' | 'zone' | 'ruler' | 'sightline' | 'storm';

export type RightTab = 'layers' | 'metrics' | 'match';

export type DesignerPreset = 'storm_traps' | 'kill_chokes' | 'safe_loot' | 'rare_2h' | 'bot_swarm';

export type HeatmapLayer = 'off' | 'traffic' | 'kill' | 'death' | 'storm' | 'loot';

export type SortOrder = 'date' | 'dur' | 'kills';

export type MatchQuickFilter = 'all' | 'bots' | 'bot_only' | 'multi_human' | 'storm';

export interface ZoneRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface MapInfo {
  image: string;
  w: number;
  h: number;
  scale: number;
  originX: number;
  originZ: number;
  yMin?: number;
  yMax?: number;
}

export interface TerrainData {
  map: MapId;
  gridSize: number;
  yMin: number;
  yMax: number;
  scale: number;
  heights: number[];
}

export interface DayInfo {
  iso: string;
  label: string;
  matches: number;
  partial: boolean;
}

export interface MatchMeta {
  id: string;
  map: MapId;
  date: string;
  dur: number;
  humans: number;
  bots: number;
  kills: number;
  deaths: number;
  storm: number;
  loot: number;
}

export interface IndexData {
  generated: string;
  maxDur: number;
  days: DayInfo[];
  maps: Record<MapId, MapInfo>;
  matches: MatchMeta[];
}

export type PathPoint = [number, number, number, number?];
export type EventTuple = [number, number, number, EventCode, 0 | 1, number?];

export interface PlayerData {
  uid: string;
  bot: boolean;
  path: PathPoint[];
  ev: EventTuple[];
}

export interface MatchData {
  id: string;
  map: MapId;
  date: string;
  dur: number;
  players: PlayerData[];
}

export interface AggregateEvent {
  matchId: string;
  t: number;
  u: number;
  v: number;
  code: EventCode;
  isBot: boolean;
  isDup: boolean;
}

export interface AggregateData {
  map: MapId;
  day: string;
  matches: string[];
  ev: ([number, number, number, number, EventCode, 0 | 1, 0 | 1] | [number, number, number, number, EventCode, 0 | 1, 0 | 1, number])[];
}

export interface HeatmapData {
  map: MapId;
  day: string;
  traffic_human: [number, number][];
  traffic_bot: [number, number][];
  traffic_human_t?: [number, number, number][];
  traffic_bot_t?: [number, number, number][];
  kill: [number, number][];
  death: [number, number][];
  storm: [number, number][];
  loot: [number, number][];
}

export interface HitMarker {
  sx: number;
  sy: number;
  baseSx?: number;
  baseSy?: number;
  u: number;
  v: number;
  t: number;
  code: EventCode;
  isBot: boolean;
  isDup: boolean;
  matchId: string;
  uid?: string;
}

export interface HitPlayer {
  sx: number;
  sy: number;
  uid: string;
  isBot: boolean;
  isDead: boolean;
  kills: number;
  currentT: number;
  deathT: number;
}

export interface AppState {
  mode: Mode;
  projection: ProjectionMode;
  activeTool: CanvasTool;
  activePreset: DesignerPreset | null;
  leftOpen: boolean;
  rightOpen: boolean;
  rightTab: RightTab;
  zoneRect: ZoneRect | null;
  map: MapId;
  dates: string[];
  matchId: string | null;
  searchQuery: string;
  quickFilter: MatchQuickFilter;
  sortBy: SortOrder;
  selectedPlayerUid: string | null;
  actors: { humans: boolean; bots: boolean };
  eventToggles: { K: boolean; D: boolean; S: boolean; L: boolean };
  showDuplicates: boolean;
  showGhost: boolean;
  clusterMarkers: boolean;
  exploreShowPaths: boolean;
  showGrid: boolean;
  mapDim: number;
  exploreTimeRange: [number, number];
  heatmap: HeatmapLayer;
  heatmapOpts: {
    opacity: number;
    radius: number;
    actorSplit: 'human' | 'bot' | 'both';
  };
  view: { zoom: number; panX: number; panY: number };
  playback: { t: number; playing: boolean; speed: number; loop: boolean };
}
