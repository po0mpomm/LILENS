import { AppState, HeatmapLayer, Mode, ProjectionMode } from '../types';

const VALID_LAYERS = new Set<HeatmapLayer>(['off', 'traffic', 'kill', 'death', 'storm', 'loot']);

export function serializeStateToQuery(state: AppState): string {
  const params = new URLSearchParams();
  if (state.map) params.set('map', state.map);
  if (state.dates.length > 0) params.set('dates', state.dates.join(','));
  if (state.mode === 'match' && state.matchId) {
    params.set('match', state.matchId);
    params.set('t', String(Math.round(state.playback.t)));
    if (state.playback.speed !== 5) {
      params.set('spd', String(state.playback.speed));
    }
  }
  if (state.heatmap !== 'off') params.set('layer', state.heatmap);
  if (state.projection === 'iso') params.set('proj', 'iso');
  if (!state.actors.humans || !state.actors.bots) {
    params.set('actors', `${state.actors.humans ? 'h' : ''}${state.actors.bots ? 'b' : ''}` || 'none');
  }
  if (!state.clusterMarkers) params.set('cluster', '0');
  if (state.showDuplicates) params.set('dup', '1');
  return `?${params.toString()}`;
}

export function parseStateFromQuery(search: string): Partial<AppState> {
  const params = new URLSearchParams(search);
  const result: Partial<AppState> = {};

  const mapParam = params.get('map');
  if (mapParam) result.map = mapParam;

  const datesParam = params.get('dates');
  if (datesParam !== null) {
    result.dates = datesParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }

  const matchParam = params.get('match');
  if (matchParam) {
    result.matchId = matchParam;
    result.mode = 'match' as Mode;
  }

  const tParam = params.get('t');
  const spdParam = params.get('spd');
  if (tParam !== null || spdParam !== null) {
    const parsedT = tParam !== null ? Number(tParam) : 0;
    const parsedSpd = spdParam !== null ? Number(spdParam) : 5;
    result.playback = {
      t: !Number.isNaN(parsedT) && parsedT >= 0 ? parsedT : 0,
      playing: false,
      speed: !Number.isNaN(parsedSpd) && parsedSpd > 0 ? parsedSpd : 5,
      loop: false,
    };
  }

  const layerParam = params.get('layer') as HeatmapLayer | null;
  if (layerParam && VALID_LAYERS.has(layerParam)) {
    result.heatmap = layerParam;
  }

  const projParam = params.get('proj');
  if (projParam === 'iso' || projParam === '2d') {
    result.projection = projParam as ProjectionMode;
  }

  const actorsParam = params.get('actors');
  if (actorsParam !== null) {
    result.actors = {
      humans: actorsParam.includes('h'),
      bots: actorsParam.includes('b'),
    };
  }

  if (params.get('cluster') === '0') result.clusterMarkers = false;
  if (params.get('dup') === '1') result.showDuplicates = true;

  return result;
}
