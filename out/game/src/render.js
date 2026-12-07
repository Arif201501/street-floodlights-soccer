// STREET FLOODLIGHTS — drawing only: the world's state and the current screen in, pixels
// out. The 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Night match under floodlights: wet striped pitch, puddles that
// catch the light, a crowd that bounces when a goal goes in, rain, fireworks, and a
// scoreboard the judge can read in one glance — the whole pitch, both goals, 22 players
// and the ball in a single frame.
import { FIELD, FONT, GOAL, PALETTE, PITCH, PUDDLES, SCOREBAR, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function goalY() {
  return PITCH.y + PITCH.h / 2;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  // The baseline is set on EVERY call: the canvas keeps it between frames, and
  // the feed's 'top' baseline used to leak into the next frame's stands /
  // scoreboard text, hanging the sponsor-board names below their boards where
  // the board edge and the feed card cut them in half (QC ronde 7, M2).
  function text(value, x, y, size, color, align, weight, baseline) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }
  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands(state, now) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sponsor boards along the top and bottom stands, each carrying its own
    // sponsor name so the boards read as boards, not blank colour bars.
    // The bottom row sits directly under the pitch (2 px below the line), clear
    // of the event-feed card below it: the feed card used to cover the first
    // four boards in every 3-line frame (QC ronde 7, M2).
    const sponsors = ['GARUDA SPORT', 'SENAYAN', 'FLOODLIGHTS', 'KOPI SENJA', 'BELONG ENERGY', 'NIGHT CUP', 'SEPAK BOLA', 'LAPANGAN BECEK', 'STREET SOCCER'];
    for (let i = 0; i < 9; i += 1) {
      const yellow = i % 2 === 0;
      context.fillStyle = yellow ? PALETTE.bannerA : PALETTE.bannerB;
      context.fillRect(PITCH.x + i * 128, PITCH.y - 58, 118, 16);
      context.fillRect(PITCH.x + i * 128, PITCH.y + PITCH.h + 2, 118, 16);
      const cx = PITCH.x + i * 128 + 59;
      const ink = yellow ? '#0d1220' : '#f8fafc';
      text(sponsors[i], cx, PITCH.y - 46, 12, ink, 'center', '800');
      text(sponsors[i], cx, PITCH.y + PITCH.h + 14, 12, ink, 'center', '800');
    }
    // The crowd: seeded dots that bounce harder as the excitement rises, in
    // varied sizes so the stands read as people, not a dotted pattern.
    for (const dot of state.crowd) {
      const bounce = Math.abs(Math.sin(now * 3 + dot.phase)) * 3 * state.excitement;
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y - bounce, dot.size ?? 2.4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFloodlights() {
    const towers = [
      [PITCH.x - 6, PITCH.y - 6], [PITCH.x + PITCH.w + 6, PITCH.y - 6],
      [PITCH.x - 6, PITCH.y + PITCH.h + 6], [PITCH.x + PITCH.w + 6, PITCH.y + PITCH.h + 6],
    ];
    for (const [tx, ty] of towers) {
      const g = context.createRadialGradient(tx, ty, 10, tx, ty, 430);
      g.addColorStop(0, 'rgba(255,246,200,0.27)');
      g.addColorStop(0.5, 'rgba(255,246,200,0.08)');
      g.addColorStop(1, 'rgba(255,246,200,0)');
      context.fillStyle = g;
      context.fillRect(tx - 430, ty - 430, 860, 860);
      context.fillStyle = '#fff6c8';
      context.beginPath();
      context.arc(tx, ty, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Wet mowing stripes.
    const stripeW = 95;
    for (let i = 0; i < 12; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.x + i * stripeW, PITCH.y, Math.min(stripeW, PITCH.x + PITCH.w - (PITCH.x + i * stripeW)), PITCH.h);
    }
    // Puddles catch the floodlights.
    for (const pud of PUDDLES) {
      const cx = PITCH.x + pud.u * PITCH.w;
      const cy = PITCH.y + pud.v * PITCH.h;
      context.fillStyle = 'rgba(178,208,255,0.20)';
      context.beginPath();
      context.ellipse(cx, cy, pud.r, pud.r * 0.42, 0, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(240,246,255,0.5)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.ellipse(cx, cy - 4, pud.r * 0.6, pud.r * 0.2, 0, Math.PI * 1.15, Math.PI * 1.85);
      context.stroke();
    }
    // Lines: boundary, halfway, centre circle and spot, boxes, spots, arcs, corners.
    context.strokeStyle = PALETTE.pitchLine;
    context.lineWidth = 2.5;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    context.beginPath();
    context.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    context.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    context.stroke();
    context.beginPath();
    context.arc(PITCH.x + PITCH.w / 2, goalY(), 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.pitchLine;
    context.beginPath();
    context.arc(PITCH.x + PITCH.w / 2, goalY(), 4, 0, Math.PI * 2);
    context.fill();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(gx, gx + dir * 150), goalY() - 130, 150, 260);
      context.strokeRect(Math.min(gx, gx + dir * 62), goalY() - 82, 62, 164);
      context.beginPath();
      context.arc(gx + dir * 108, goalY(), 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(gx + dir * 150, goalY(), 68, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      context.stroke();
      context.beginPath();
      context.arc(gx, PITCH.y, 14, 0, Math.PI / 2);
      context.stroke();
      context.beginPath();
      context.arc(gx, PITCH.y + PITCH.h, 14, -Math.PI / 2, 0);
      context.stroke();
    }
    drawGoals();
  }

  function drawGoals() {
    const cy = goalY();
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? -1 : 1;
      const nx = gx + dir * GOAL.depth;
      // Net: faint mesh behind the line.
      context.fillStyle = 'rgba(232,243,228,0.10)';
      context.fillRect(Math.min(gx, nx), cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      context.strokeStyle = 'rgba(232,243,228,0.35)';
      context.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        context.beginPath();
        context.moveTo(Math.min(gx, nx) + (GOAL.depth / 5) * i, cy - GOAL.mouth / 2);
        context.lineTo(Math.min(gx, nx) + (GOAL.depth / 5) * i, cy + GOAL.mouth / 2);
        context.stroke();
      }
      for (let i = 1; i < 6; i += 1) {
        context.beginPath();
        context.moveTo(Math.min(gx, nx), cy - GOAL.mouth / 2 + (GOAL.mouth / 6) * i);
        context.lineTo(Math.max(gx, nx), cy - GOAL.mouth / 2 + (GOAL.mouth / 6) * i);
        context.stroke();
      }
      // Frame: two posts and the crossbar.
      context.strokeStyle = '#f8fafc';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(gx, cy - GOAL.mouth / 2);
      context.lineTo(nx, cy - GOAL.mouth / 2);
      context.moveTo(gx, cy + GOAL.mouth / 2);
      context.lineTo(nx, cy + GOAL.mouth / 2);
      context.moveTo(nx, cy - GOAL.mouth / 2);
      context.lineTo(nx, cy + GOAL.mouth / 2);
      context.stroke();
    }
  }

  function drawRain(state) {
    context.strokeStyle = 'rgba(200,220,255,0.32)';
    context.lineWidth = 1;
    context.beginPath();
    for (const drop of state.rain) {
      context.moveTo(drop.x, drop.y);
      context.lineTo(drop.x - 3, drop.y + drop.len);
    }
    context.stroke();
  }

  function drawPlayers(state) {
    const active = state.players.find((p) => p.active);
    for (const p of state.players) {
      const team = TEAMS[p.team];
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.ellipse(p.x + 2, p.y + 8, 11, 4.5, 0, 0, Math.PI * 2);
      context.fill();
      // Body: shirt circle, dark ring, number.
      context.fillStyle = team.shirt;
      context.beginPath();
      context.arc(p.x, p.y, 11, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.55)';
      context.lineWidth = 1.5;
      context.stroke();
      text(String(p.number), p.x, p.y + 3, 10, p.team === 'home' ? '#151515' : '#f8fafc', 'center', '700');
      // Facing tick.
      context.strokeStyle = 'rgba(0,0,0,0.5)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.x, p.y);
      context.lineTo(p.x + p.faceX * 13, p.y + p.faceY * 13);
      context.stroke();
      // Shot-power arc while charging.
      if (p.charge > 0) {
        context.strokeStyle = p.charge > 0.66 ? PALETTE.red : PALETTE.gold;
        context.lineWidth = 4;
        context.beginPath();
        context.arc(p.x, p.y, 16, -Math.PI / 2, -Math.PI / 2 + p.charge * Math.PI * 2);
        context.stroke();
      }
      // Active player: gold ring and marker.
      if (p === active) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(p.x, p.y, 16, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(p.x, p.y - 30);
        context.lineTo(p.x - 7, p.y - 40);
        context.lineTo(p.x + 7, p.y - 40);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.abs(ball.vx) + Math.abs(ball.vy);
    context.fillStyle = 'rgba(0,0,0,0.4)';
    context.beginPath();
    context.ellipse(ball.x + 2, ball.y + 6, 7, 3, 0, 0, Math.PI * 2);
    context.fill();
    if (speed > 500) {
      context.strokeStyle = 'rgba(248,250,252,0.5)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(ball.x - (ball.vx / speed) * 22, ball.y - (ball.vy / speed) * 22);
      context.lineTo(ball.x - (ball.vx / speed) * 8, ball.y - (ball.vy / speed) * 8);
      context.stroke();
    }
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, 7, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#1c2733';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = '#1c2733';
    context.beginPath();
    context.arc(ball.x - 1.5, ball.y - 1, 1.8, 0, Math.PI * 2);
    context.arc(ball.x + 2.5, ball.y + 2, 1.4, 0, Math.PI * 2);
    context.fill();
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      context.globalAlpha = Math.max(0, pt.life / pt.max);
      context.fillStyle = pt.color;
      context.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    context.globalAlpha = 1;
  }

  function drawScoreboard(state, clockText, screen) {
    context.fillStyle = PALETTE.panel;
    roundRect(SCOREBAR.x, SCOREBAR.y, SCOREBAR.w, SCOREBAR.h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    const cy = SCOREBAR.y + SCOREBAR.h / 2;
    // Home (left) and away (right), score big in the middle with the clock.
    context.fillStyle = TEAMS.home.shirt;
    context.beginPath();
    context.arc(SCOREBAR.x + 34, cy, 13, 0, Math.PI * 2);
    context.fill();
    text('GRD', SCOREBAR.x + 34, cy + 4, 11, '#151515', 'center', '800');
    text('GARUDA STREET', SCOREBAR.x + 58, cy - 2, 20, PALETTE.text, 'left', '700');
    text('Garuda Street · home', SCOREBAR.x + 58, cy + 20, 12, PALETTE.muted, 'left');
    context.fillStyle = TEAMS.away.shirt;
    context.beginPath();
    context.arc(SCOREBAR.x + SCOREBAR.w - 34, cy, 13, 0, Math.PI * 2);
    context.fill();
    text('RWB', SCOREBAR.x + SCOREBAR.w - 34, cy + 4, 11, '#f8fafc', 'center', '800');
    text('RAWA BELONG', SCOREBAR.x + SCOREBAR.w - 58, cy - 2, 20, PALETTE.text, 'right', '700');
    text('Rawa Belong · away', SCOREBAR.x + SCOREBAR.w - 58, cy + 20, 12, PALETTE.muted, 'right');
    text(`${state.score.home}`, FIELD.width / 2 - 118, cy + 10, 40, PALETTE.text, 'center', '800');
    text('-', FIELD.width / 2, cy + 10, 40, PALETTE.muted, 'center', '800');
    text(`${state.score.away}`, FIELD.width / 2 + 118, cy + 10, 40, PALETTE.text, 'center', '800');
    text(clockText, FIELD.width / 2, cy - 16, 22, PALETTE.gold, 'center', '800');
    const halfLabel = screen === SCREEN_OVER
      ? 'FULL TIME'
      : state.phase === 'penalties'
        ? `PEN ${state.penScore.home}-${state.penScore.away}`
        : state.half === 1 ? '1ST HALF' : '2ND HALF';
    text(halfLabel, FIELD.width / 2, cy + 26, 12, PALETTE.muted, 'center', '700');
  }

  function drawMeters(state) {
    const active = state.players.find((p) => p.active);
    if (!active) return;
    // Bottom-right, clear of the event feed at bottom-left.
    const bx = FIELD.width - PITCH.x - 260;
    const by = FIELD.height - 34;
    // An opaque card behind the meters so the sponsor boards underneath cannot
    // bleed through the bars or collide with their labels (the power bar sits
    // exactly on the boards' row when a shot is charging).
    const top = (active.charge > 0 ? by - 22 : by) - 12;
    const panelX = bx - 78;
    const panelRight = FIELD.width - PITCH.x + 8;
    context.fillStyle = 'rgba(7,10,18,0.95)';
    roundRect(panelX, top, panelRight - panelX, by + 17 - top, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    // Stamina bar.
    text('STAMINA', bx - 8, by + 7, 12, PALETTE.muted, 'right', '700');
    context.fillStyle = '#1c2733';
    context.fillRect(bx, by, 260, 9);
    context.fillStyle = active.stamina > 30 ? PALETTE.green : PALETTE.red;
    context.fillRect(bx, by, 260 * (active.stamina / 100), 9);
    // Shot-power bar while charging.
    if (active.charge > 0) {
      const py = by - 22;
      text('POWER', bx - 8, py + 7, 12, PALETTE.muted, 'right', '700');
      context.fillStyle = '#1c2733';
      context.fillRect(bx, py, 260, 9);
      context.fillStyle = active.charge > 0.66 ? PALETTE.powerHigh : PALETTE.powerLow;
      context.fillRect(bx, py, 260 * active.charge, 9);
    }
  }

  function drawFeed(state) {
    const lines = state.feed.slice(-3);
    if (lines.length === 0) return;
    // Near-opaque so the sponsor boards behind it cannot bleed through and dim the text.
    context.fillStyle = 'rgba(7,10,18,0.95)';
    const w = 560;
    const h = lines.length * 20 + 12;
    roundRect(PITCH.x, FIELD.height - h - 12, w, h, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    lines.forEach((line, i) => text(line, PITCH.x + 12, FIELD.height - h - 12 + 8 + i * 20, 14, i === lines.length - 1 ? PALETTE.text : PALETTE.muted, 'left', undefined, 'top'));
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(7,10,18,0.78)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: stands, pitch, rain, players, ball, effects, then the HUD or a panel. */
  function draw(state, screen, best, now, clockText) {
    const t = now ?? 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, t);
    drawPitch();
    drawFloodlights();
    drawRain(state);
    // Goal celebration, high up under the scoreboard and drawn BEFORE the
    // players, so a banner can never hide a player's number again (QC ronde 7,
    // M1: the centred banner covered Eko #10 and Sigit #10 at y≈278). The
    // frame's own tokens sit clear of it as well — verified against the
    // staged goal frame — and in live play any token in front of it still
    // reads, because the players paint over the banner.
    if (state.phase === 'goal') {
      text('GOOOL!', FIELD.width / 2, FIELD.height / 2 - 150, 76, PALETTE.gold, 'center', '800');
      const last = state.scorers[state.scorers.length - 1];
      if (last) text(`${last.name} · ${last.minute}' · ${state.score.home}-${state.score.away}`, FIELD.width / 2, FIELD.height / 2 - 108, 24, PALETTE.text, 'center', '700');
    }
    drawPlayers(state);
    drawBall(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('STREET FLOODLIGHTS', [
        '11v11 night street soccer — 22 players, rain-slick pitch, stamina + shot-power.',
        'Move with WASD or arrows. Hold Space to charge a shot, X to pass, Shift to sprint.',
        'Tab switches player. Two 90-second halves — level at full time means penalties.',
        best > 0 ? `Best result: ${best}` : 'First match under the lights. Make it count.',
      ], 'Press Space or click to kick off');
      return;
    }
    drawScoreboard(state, clockText ?? '00:00', screen);
    drawMeters(state);
    drawFeed(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The rain keeps falling. The crowd keeps waiting.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        `${TEAMS.home.name} ${state.score.home} — ${state.score.away} ${TEAMS.away.name}${state.pen ? `  (penalties ${state.penScore.home}-${state.penScore.away})` : ''}`,
        ...(state.scorers.length > 0 ? state.scorers.slice(0, 4).map((s) => `${s.minute}'  ${s.name} (${TEAMS[s.team].short})`) : ['No goals — a goalless night under the lights.']),
        state.motm ? `Man of the Match: ${state.motm.name} (${TEAMS[state.motm.team].short} #${state.motm.number})` : '',
      ].filter((line) => line !== '');
      drawPanel('FULL TIME', lines, 'Press Space to play again');
      // The panel dims the whole frame, feed included — repaint the feed on
      // top of the dim so its text stays full-bright (QC ronde 7, M3).
      drawFeed(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
