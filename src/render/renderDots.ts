import { getPlayerDeathEvent, positionAtTime } from '../lib/interp';
import { uvToScreen, ViewportFit } from '../lib/mapping';
import { THEME } from '../lib/theme';
import { HitPlayer, PlayerData, ProjectionMode } from '../types';

const ISO_DOT_LIFT_PX = 14;

/**
 * Layer 5 (Match mode): Draw current-position actor dots and truncated UID labels.
 * Freezes dead players at their death location without advancing past death time,
 * and returns screen hit positions for live actor hover tooltips & click-to-focus.
 */
export function renderDots(
  ctx: CanvasRenderingContext2D,
  players: PlayerData[],
  currentT: number,
  nowMs: number,
  fit: ViewportFit,
  zoom: number,
  panX: number,
  panY: number,
  showHumans: boolean,
  showBots: boolean,
  selectedPlayerUid: string | null,
  projection: ProjectionMode = '2d'
): HitPlayer[] {
  const ordered = [
    ...players.filter((p) => p.bot && p.uid !== selectedPlayerUid),
    ...players.filter((p) => !p.bot && p.uid !== selectedPlayerUid),
    ...players.filter((p) => p.uid === selectedPlayerUid),
  ];

  const pulseFactor = 1 + 0.16 * Math.sin(nowMs / 400);
  const totalBots = ordered.filter((p) => p.bot).length;
  const hits: HitPlayer[] = [];

  for (const player of ordered) {
    if (player.bot && !showBots) continue;
    if (!player.bot && !showHumans) continue;
    if (player.path.length > 0 && currentT < player.path[0][0]) continue;

    const isSelected = selectedPlayerUid === player.uid;
    const dim = selectedPlayerUid && !isSelected ? 0.25 : 1.0;

    const deathEv = getPlayerDeathEvent(player);
    const isDead = deathEv !== null && deathEv[0] <= currentT;

    let uv: [number, number] | null = null;
    if (isDead && deathEv) {
      uv = [deathEv[1], deathEv[2]];
    } else {
      uv = positionAtTime(player.path, currentT);
    }
    if (!uv) continue;

    const { sx: baseSx, sy: baseSy } = uvToScreen(uv[0], uv[1], fit, zoom, panX, panY, projection);
    const sx = baseSx;
    const sy = projection === 'iso' && !isDead ? baseSy - ISO_DOT_LIFT_PX : baseSy;

    let kills = 0;
    for (const ev of player.ev) {
      if (ev[0] <= currentT && ev[4] === 0 && (ev[3] === 'K' || ev[3] === 'BK')) kills++;
    }
    hits.push({
      sx,
      sy,
      uid: player.uid,
      isBot: player.bot,
      isDead,
      kills,
      currentT,
      deathT: deathEv ? deathEv[0] : Infinity,
    });

    ctx.save();
    ctx.globalAlpha = dim;
    if (isDead) {
      ctx.globalAlpha = THEME.deadDot.alpha * dim;
      ctx.fillStyle = THEME.deadDot.color;
      ctx.beginPath();
      ctx.arc(sx, sy, THEME.deadDot.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      continue;
    }

    const cfg = player.bot ? THEME.botDot : THEME.humanDot;
    const baseR = isSelected ? cfg.radius * 1.25 : cfg.radius;
    const r = player.bot ? baseR : baseR * pulseFactor;

    if (projection === 'iso') {
      ctx.fillStyle = cfg.color;
      ctx.globalAlpha = dim * 0.6;
      ctx.beginPath();
      ctx.ellipse(baseSx, baseSy, 3.5, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(baseSx, baseSy);
      ctx.lineTo(sx, sy + r);
      ctx.stroke();
      ctx.globalAlpha = dim;
    }

    if (!player.bot || isSelected) {
      ctx.shadowColor = cfg.color;
      ctx.shadowBlur = isSelected ? 16 : 12;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = cfg.color;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = cfg.strokeColor;
    ctx.lineWidth = cfg.stroke;
    ctx.stroke();

    if (!player.bot || isSelected || totalBots <= 8) {
      const label = player.bot ? `Bot ${player.uid}` : player.uid.slice(0, 8);
      ctx.font = '600 10px "JetBrains Mono", monospace';
      const padX = 5;
      const textW = ctx.measureText(label).width;
      const lx = sx - textW / 2 - padX;
      const ly = sy + r + 5;
      ctx.fillStyle = 'rgba(5, 7, 13, 0.88)';
      ctx.beginPath();
      ctx.roundRect(lx, ly, textW + padX * 2, 15, 4);
      ctx.fill();
      ctx.strokeStyle = player.bot ? 'rgba(255, 167, 38, 0.55)' : 'rgba(0, 229, 255, 0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = player.bot ? '#FFA726' : '#00E5FF';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, lx + padX, ly + 7.5);
    }

    ctx.restore();
  }

  return hits;
}
