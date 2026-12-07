// STREET FLOODLIGHTS — the game's rules and state, with no drawing and no browser in it:
// 22 players (4-4-2 each side), ball physics on a rain-slick pitch, goals, stamina, shot
// power, two 90-second halves, penalties if level, and a full-time result. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns,
// and every random choice comes from the seeded generator, so one seed always replays the
// same match — which is what makes the screenshot scenes repeatable.
import {
  BALL, CONFETTI, CROWD_DOTS, FIELD, FORMATION, GOAL, GOAL_FREEZE, HALF_SECONDS,
  PENALTY_ROUNDS, PITCH, PLAYER, PUDDLES, RAIN_DROPS, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_HALF = 2;
export const EVENT_OVER = 4;
export const EVENT_SAVE = 8;
export const EVENT_PENALTY = 16;

/** Goal-line x for the goal a team defends. */
function ownGoalX(team) {
  return TEAMS[team].attack > 0 ? PITCH.x : PITCH.x + PITCH.w;
}
/** Goal-line x for the goal a team attacks. */
function attackGoalX(team) {
  return TEAMS[team].attack > 0 ? PITCH.x + PITCH.w : PITCH.x;
}
function goalCentreY() {
  return PITCH.y + PITCH.h / 2;
}
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function approach(v, target, maxDelta) {
  return v < target - maxDelta ? v + maxDelta : v > target + maxDelta ? v - maxDelta : target;
}
function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createWorld(random) {
  const players = [];
  for (const team of ['home', 'away']) {
    for (let index = 0; index < 11; index += 1) {
      players.push({
        team, index, role: FORMATION[index].role, name: TEAMS[team].names[index], number: index + 1,
        x: 0, y: 0, vx: 0, vy: 0, faceX: TEAMS[team].attack, faceY: 0,
        stamina: PLAYER.staminaMax, charge: 0, goals: 0, touches: 0, active: false,
      });
    }
  }
  const ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, lastTouch: null };
  const rain = [];
  for (let i = 0; i < RAIN_DROPS; i += 1) {
    rain.push({ x: random() * FIELD.width, y: random() * FIELD.height, speed: 520 + random() * 260, len: 9 + random() * 8 });
  }
  const crowd = [];
  for (let i = 0; i < CROWD_DOTS; i += 1) {
    const side = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    // Top stand: this band used to start at y=18, under the scoreboard
    // (y18-90), so dots near its top edge bounced above the scoreboard's
    // top edge as specks (QC ronde 8). Worst-case dot top is y - 3 (max
    // bounce, excitement<=1) - 4.0 (max size); y>=32 clears y=18 with
    // margin, rounded corners included. Same random() call count/order,
    // so the seeded match replay is unchanged.
    if (side === 0) { x = 24 + random() * (FIELD.width - 48); y = 32 + random() * (PITCH.y - 34 - 32); }
    else if (side === 1) { x = 24 + random() * (FIELD.width - 48); y = PITCH.y + PITCH.h + 14 + random() * 52; }
    else if (side === 2) { x = 14 + random() * 36; y = PITCH.y + random() * PITCH.h; }
    else { x = FIELD.width - 50 + random() * 36; y = PITCH.y + random() * PITCH.h; }
    // Size varies by index, not by random(): the seeded stream — and so the
    // match each seed replays — stays exactly as it was.
    crowd.push({ x, y, color: random() < 0.5 ? '#f5c518' : random() < 0.5 ? '#d8402c' : '#e8eef5', phase: random() * Math.PI * 2, size: 2.2 + (i % 4) * 0.6 });
  }
  const particles = [];
  const state = {
    players, ball,
    score: { home: 0, away: 0 },
    penScore: { home: 0, away: 0 },
    clock: 0, half: 1, phase: 'play', phaseTimer: 0,
    scorers: [], feed: [], rain, crowd, particles,
    excitement: 0.25, lastSteal: -10, elapsed: 0,
    pen: null, motm: null, winner: null,
    stats: { shots: 0, saves: 0, tackles: 0, passes: 0 },
  };

  /** Match minute shown on the clock: each half runs 0–45. */
  function matchMinute() {
    const base = state.half === 1 ? 0 : 45;
    return base + Math.floor((state.clock / HALF_SECONDS) * 45);
  }
  function clockText() {
    const m = matchMinute();
    const frac = ((state.clock / HALF_SECONDS) * 45) % 1;
    const s = Math.floor(frac * 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  function pushFeed(text) {
    state.feed.push(text);
    if (state.feed.length > 5) state.feed.shift();
  }
  function spawnFireworks(x, y) {
    for (let i = 0; i < CONFETTI; i += 1) {
      const a = random() * Math.PI * 2;
      const sp = 60 + random() * 320;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
        life: 0.9 + random() * 1.1, max: 2, size: 2 + random() * 3,
        color: ['#f5c518', '#e5484d', '#46c26a', '#f8fafc', '#4fc3f7'][i % 5],
      });
    }
  }

  function formationPos(p) {
    const f = FORMATION[p.index];
    const t = TEAMS[p.team];
    let u = t.attack > 0 ? f.u : 1 - f.u;
    const v = f.v;
    const ballU = (state.ball.x - PITCH.x) / PITCH.w;
    const shift = (ballU - 0.5) * 0.34 * (f.role === 'GK' ? 0.15 : 1);
    u = clamp(u + shift * t.attack, 0.03, 0.97);
    return { x: PITCH.x + u * PITCH.w, y: PITCH.y + v * PITCH.h };
  }

  /**
   * Law 8 kick-off positions (research file
   * ~/workspace/makefun/soccer-research-rules.md): the ball is centred FIRST —
   * formationPos() shifts with the ball, so it must be on the centre mark
   * before any player is placed — then every player except the kicker stands
   * in their own half, and opponents stand outside the centre circle
   * (9.15 m = 78 px here; the closest opponent ends up ~113 px away). The
   * formation's forwards stand at u=0.62, in the opponents' half, so they are
   * mirrored into their own half (u=0.38 / 0.62). Applies to every kick-off:
   * match start, after a goal, and the second half.
   */
  function placeKickoff(kickoffTeam) {
    ball.x = PITCH.x + PITCH.w / 2;
    ball.y = PITCH.y + PITCH.h / 2;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = null;
    ball.lastTouch = null;
    for (const p of players) {
      const pos = formationPos(p);
      p.x = pos.x;
      p.y = pos.y;
      p.vx = 0;
      p.vy = 0;
      p.charge = 0;
      p.faceX = TEAMS[p.team].attack;
      p.faceY = 0;
      if (p.role === 'FW') {
        p.x = PITCH.x + (TEAMS[p.team].attack > 0 ? 0.38 : 0.62) * PITCH.w;
      }
    }
    state.phase = 'play';
    state.phaseTimer = 0;
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    if (kicker) {
      kicker.x = ball.x - TEAMS[kickoffTeam].attack * 26;
      kicker.y = ball.y;
      ball.owner = kicker;
      kicker.touches += 1;
    }
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.penScore.home = 0;
    state.penScore.away = 0;
    state.clock = 0;
    state.half = 1;
    state.elapsed = 0;
    state.scorers = [];
    state.feed = [];
    state.particles.length = 0;
    state.excitement = 0.25;
    state.lastSteal = -10;
    state.pen = null;
    state.motm = null;
    state.winner = null;
    for (const p of players) {
      p.goals = 0;
      p.touches = 0;
      p.stamina = PLAYER.staminaMax;
      p.active = false;
    }
    placeKickoff('home');
    pushFeed("Kick-off at Lapangan Becek Senayan — Garuda Street vs Rawa Belong.");
  }

  function nearestToBall(team, exclude) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team || p === exclude) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
  function activePlayer(team) {
    return players.find((p) => p.team === team && p.active) ?? null;
  }
  function setActive(p) {
    for (const q of players) if (q.team === p.team) q.active = false;
    p.active = true;
  }
  function inPuddle(x, y) {
    for (const pud of PUDDLES) {
      const cx = PITCH.x + pud.u * PITCH.w;
      const cy = PITCH.y + pud.v * PITCH.h;
      if (dist(x, y, cx, cy) < pud.r) return true;
    }
    return false;
  }

  function kickBall(p, power, aimY) {
    const gx = attackGoalX(p.team);
    const gy = goalCentreY() + (aimY ?? 0);
    const dx = gx - ball.x;
    const dy = gy - ball.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = BALL.kickMin + (BALL.kickMax - BALL.kickMin) * power;
    // Hard shots are wilder: a spread across the mouth, wider the harder the shot.
    const spread = (random() - 0.5) * 72 * (0.4 + power);
    const nx = -dy / len;
    const ny = dx / len;
    ball.vx = (dx / len) * speed + nx * spread;
    ball.vy = (dy / len) * speed + ny * spread;
    ball.owner = null;
    ball.lastTouch = p;
    p.charge = 0;
    state.stats.shots += 1;
    pushFeed(`${p.name} shoots at goal!`);
  }
  function passBall(p, mx, my) {
    let best = null;
    let bestScore = -Infinity;
    for (const q of players) {
      if (q.team !== p.team || q === p) continue;
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const align = (dx * mx + dy * my) / len;
      const score = align * 2 - len / 500;
      if (score > bestScore) { bestScore = score; best = q; }
    }
    if (!best) return;
    const dx = best.x - p.x;
    const dy = best.y - p.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    ball.vx = (dx / len) * BALL.passSpeed;
    ball.vy = (dy / len) * BALL.passSpeed;
    ball.owner = null;
    ball.lastTouch = p;
    state.stats.passes += 1;
    // Feed records every real pass: the commentary must show what actually
    // happened, so the kick-off line ages out of the last 3 once play is
    // under way (a feed still showing kick-off at 05:46 is a stale line).
    pushFeed(`${p.name} passes to ${best.name}!`);
  }

  function movePlayer(p, tx, ty, dt, sprint) {
    const base = p.role === 'GK' ? PLAYER.keeperSpeed : PLAYER.speed;
    const want = sprint && p.stamina > 1 ? PLAYER.sprintSpeed : base;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const vx = len > 1 ? (dx / len) * want : 0;
    const vy = len > 1 ? (dy / len) * want : 0;
    p.vx = approach(p.vx, vx, PLAYER.accel * dt);
    p.vy = approach(p.vy, vy, PLAYER.accel * dt);
    p.x = clamp(p.x + p.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.w - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.h - PLAYER.radius);
    if (len > 1) { p.faceX = dx / len; p.faceY = dy / len; }
    if (sprint && len > 1 && p.stamina > 0) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
    else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  }

  function aiMove(p, dt) {
    if (p.role === 'GK') {
      const gx = ownGoalX(p.team) + (TEAMS[p.team].attack > 0 ? 26 : -26);
      // Dive: a fast ball heading for our goal — sprint to where it will cross the line.
      // The read is imperfect: the keeper guesses a few pixels either side.
      if (ball.owner === null && Math.abs(ball.vx) > 350) {
        const toward = TEAMS[p.team].attack > 0 ? ball.vx < 0 : ball.vx > 0;
        const t = (gx - ball.x) / ball.vx;
        if (toward && t > 0 && t < 1.2 && Math.abs(ball.x - gx) < 430) {
          const py = clamp(ball.y + ball.vy * t + (random() - 0.5) * 60, goalCentreY() - 85, goalCentreY() + 85);
          movePlayer(p, gx, py, dt, true);
          return;
        }
      }
      const ballNear = Math.abs(ball.x - gx) < PITCH.w * 0.32;
      const ty = ballNear ? clamp(ball.y, goalCentreY() - 90, goalCentreY() + 90) : goalCentreY();
      movePlayer(p, gx, ty, dt, false);
      return;
    }
    const chaser = nearestToBall(p.team, null);
    if (chaser === p && ball.owner?.team !== p.team) {
      movePlayer(p, ball.x, ball.y, dt, dist(p.x, p.y, ball.x, ball.y) > 240);
      return;
    }
    if (ball.owner === p) {
      const gx = attackGoalX(p.team);
      movePlayer(p, gx, goalCentreY() + (p.y - goalCentreY()) * 0.4, dt, true);
      return;
    }
    const pos = formationPos(p);
    movePlayer(p, pos.x, pos.y, dt, false);
  }

  function startPenalties() {
    state.phase = 'penalties';
    state.phaseTimer = 0;
    state.pen = {
      round: 1, turn: 'home', stage: 'setup', timer: 0.7,
      shooter: null, keeper: null, corner: 0, keeperSide: 0, scored: false,
    };
    pushFeed(`Full time ${state.score.home}-${state.score.away} — penalties decide it.`);
  }
  function finishMatch() {
    state.phase = 'over';
    let best = null;
    for (const p of players) {
      if (!best || p.goals > best.goals || (p.goals === best.goals && p.touches > best.touches)) best = p;
    }
    state.motm = best;
    state.winner = state.score.home > state.score.away ? 'home' : state.score.away > state.score.home ? 'away'
      : state.penScore.home > state.penScore.away ? 'home' : 'away';
    const w = TEAMS[state.winner].name;
    pushFeed(`Full time: ${state.score.home}-${state.score.away}. ${w} take it — Man of the Match: ${best.name}.`);
  }

  function scoreGoal(scoringTeam, scorer) {
    state.score[scoringTeam] += 1;
    const minute = matchMinute();
    const name = scorer ? scorer.name : 'Own goal';
    if (scorer) scorer.goals += 1;
    state.scorers.push({ team: scoringTeam, name, minute });
    pushFeed(`GOOOL! ${minute}' — ${name} (${TEAMS[scoringTeam].short})! ${state.score.home}-${state.score.away}.`);
    state.excitement = 1;
    spawnFireworks(scoringTeam === 'home' ? PITCH.x + PITCH.w - 20 : PITCH.x + 20, goalCentreY());
    state.phase = 'goal';
    state.phaseTimer = GOAL_FREEZE;
    // The ball rests INSIDE the net it just entered. The goal is only
    // registered once the ball is past the line + GOAL.depth, so without this
    // the ball froze behind the back of the net, floating over the stands
    // (QC ronde 7, F1: ball at x≈35, net at x 44–70). Law 10: the goal counts
    // once the whole ball crosses the line — the celebration frame must show
    // it in the net. The ball is not used again until the next kick-off
    // resets it to the centre, so this cannot change the replay.
    const gx = scoringTeam === 'away' ? PITCH.x : PITCH.x + PITCH.w;
    const dir = scoringTeam === 'away' ? -1 : 1;
    ball.x = gx + dir * 13;
    ball.y = clamp(ball.y, goalCentreY() - GOAL.mouth / 2 + BALL.radius + 1, goalCentreY() + GOAL.mouth / 2 - BALL.radius - 1);
    ball.vx = 0;
    ball.vy = 0;
  }

  /**
   * One fixed step. `input` drives the home side's active player:
   * {mx, my} move (-1..1), shoot held, shootRelease on release, pass on press,
   * sprint held, switchPlayer on press, aimY for the shot's height.
   * With `harmless` set (the title backdrop) players hold formation, the ball sits
   * at the centre and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    for (const r of rain) {
      r.y += r.speed * dt;
      r.x -= r.speed * 0.22 * dt;
      if (r.y > FIELD.height) { r.y = -12; r.x = random() * FIELD.width; }
    }
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }
    state.excitement = Math.max(0.25, state.excitement - dt * 0.12);

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        if (state.clock >= HALF_SECONDS) {
          if (state.half === 1) {
            state.half = 2; state.clock = 0;
            pushFeed(`Half time ${state.score.home}-${state.score.away}. Second half under the lights.`);
            placeKickoff('away');
            events |= EVENT_HALF;
          } else if (state.score.home === state.score.away) startPenalties();
          else { finishMatch(); events |= EVENT_OVER; }
        } else placeKickoff(state.score.home > state.score.away ? 'away' : 'home');
      }
      return events;
    }
    if (state.phase === 'half') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.half = 2; state.clock = 0;
        pushFeed(`Second half — ${state.score.home}-${state.score.away}.`);
        placeKickoff('away');
      }
      return events;
    }
    if (state.phase === 'over') return events;
    if (state.phase === 'penalties') {
      stepPenalties(dt);
      if (state.phase === 'over') events |= EVENT_OVER;
      return events;
    }

    // --- play ---
    state.clock += dt;
    const inputSafe = input ?? { mx: 0, my: 0, shoot: false, shootRelease: false, pass: false, sprint: false, switchPlayer: false };

    // Active player: the carrier owns the controls; otherwise the home player nearest the ball.
    let active = activePlayer('home');
    if (harmless) {
      for (const p of players) {
        const pos = formationPos(p);
        p.x = pos.x; p.y = pos.y; p.vx = 0; p.vy = 0;
      }
      ball.x = PITCH.x + PITCH.w / 2;
      ball.y = PITCH.y + PITCH.h / 2;
      ball.vx = 0; ball.vy = 0;
      return events;
    }
    if (ball.owner?.team === 'home') {
      if (ball.owner !== active) setActive(ball.owner);
    } else {
      const near = nearestToBall('home', null);
      if (near && near !== active) setActive(near);
    }
    active = activePlayer('home');
    if (inputSafe.switchPlayer) {
      const cands = players.filter((p) => p.team === 'home' && p.role !== 'GK').sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      if (cands[1]) setActive(cands[1]);
      active = activePlayer('home');
    }

    // Move everyone: the human's active player, the rest by AI.
    for (const p of players) {
      if (p === active) {
        const mx = inputSafe.mx || 0;
        const my = inputSafe.my || 0;
        movePlayer(p, p.x + mx * 100, p.y + my * 100, dt, !!inputSafe.sprint);
      } else aiMove(p, dt);
    }

    // The carrier dribbles: the ball rides at their feet.
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * 15;
      ball.y = o.y + o.faceY * 15;
      ball.vx = o.vx;
      ball.vy = o.vy;
      if (o === active) {
        if (inputSafe.shoot && o.charge === 0) pushFeed(`${o.name} lines up a shot!`);
        if (inputSafe.shoot) o.charge = Math.min(1, o.charge + dt / PLAYER.chargeTime);
        if (inputSafe.shootRelease && o.charge > 0.08) kickBall(o, o.charge, (inputSafe.aimY ?? 0) * 46);
        else if (inputSafe.shootRelease) o.charge = 0;
        if (inputSafe.pass) passBall(o, inputSafe.mx || o.faceX, inputSafe.my || o.faceY);
      } else if (o.team === 'away' && o.charge === 0) {
        // Away AI shoots when it smells the goal, dribbles otherwise.
        const gx = attackGoalX('away');
        if (dist(o.x, o.y, gx, goalCentreY()) < 260 && random() < 0.006) kickBall(o, 0.55 + random() * 0.4, (random() - 0.5) * 60);
      }
    } else {
      // Loose ball: friction, puddles, boards, posts, and pickups.
      const fr = inPuddle(ball.x, ball.y) ? BALL.puddleFriction : BALL.friction;
      ball.vx *= fr;
      ball.vy *= fr;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const cy = goalCentreY();
      const inMouth = Math.abs(ball.y - cy) < GOAL.mouth / 2;
      if (!inMouth) {
        if (ball.x < PITCH.x + BALL.radius) { ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.82; }
        if (ball.x > PITCH.x + PITCH.w - BALL.radius) { ball.x = PITCH.x + PITCH.w - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.82; }
      }
      if (ball.y < PITCH.y + BALL.radius) { ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.82; }
      if (ball.y > PITCH.y + PITCH.h - BALL.radius) { ball.y = PITCH.y + PITCH.h - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.82; }
      // Goal posts: the two mouth corners bounce the ball.
      for (const py of [cy - GOAL.mouth / 2, cy + GOAL.mouth / 2]) {
        for (const px of [PITCH.x, PITCH.x + PITCH.w]) {
          if (dist(ball.x, ball.y, px, py) < BALL.radius + GOAL.post) {
            ball.vx = -ball.vx * 0.7;
            ball.vy = -ball.vy * 0.7 + (ball.y < py ? -60 : 60);
          }
        }
      }
      // Goals: the ball fully past the line inside the mouth.
      if (ball.x < PITCH.x - GOAL.depth && inMouth) {
        scoreGoal('away', ball.lastTouch?.team === 'away' ? ball.lastTouch : null);
        return EVENT_GOAL;
      }
      if (ball.x > PITCH.x + PITCH.w + GOAL.depth && inMouth) {
        scoreGoal('home', ball.lastTouch?.team === 'home' ? ball.lastTouch : null);
        return EVENT_GOAL;
      }
      // Keeper save: a fast ball flying at the keeper's goal, into the keeper's reach,
      // is parried away. Only balls still travelling toward the goal count, so one parry
      // cannot chain into another off the rebound.
      for (const p of players) {
        if (p.role !== 'GK') continue;
        const toward = TEAMS[p.team].attack > 0 ? ball.vx < 0 : ball.vx > 0;
        if (toward && dist(p.x, p.y, ball.x, ball.y) < 26 && Math.abs(ball.vx) + Math.abs(ball.vy) > 260) {
          ball.vx = -ball.vx * 0.35;
          ball.vy = (random() - 0.5) * 420 + (ball.y < goalCentreY() ? -120 : 120);
          ball.lastTouch = p;
          state.stats.saves += 1;
          pushFeed(`Saved by ${p.name}!`);
          break;
        }
      }
      // A slow ball near a player is theirs.
      if (Math.abs(ball.vx) + Math.abs(ball.vy) < 260) {
        for (const p of players) {
          if (dist(p.x, p.y, ball.x, ball.y) < BALL.controlRadius) {
            ball.owner = p;
            ball.lastTouch = p;
            p.touches += 1;
            break;
          }
        }
      }
    }
    // Tackles: an opponent right on the carrier can win it — a chance per step, not a
    // certainty, so a dribbler who rides a challenge keeps the ball (once a second at most).
    if (ball.owner && state.elapsed - state.lastSteal > 0.8) {
      for (const p of players) {
        if (p.team === ball.owner.team || p === ball.owner) continue;
        if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius && random() < 0.02) {
          ball.owner = p;
          ball.lastTouch = p;
          p.touches += 1;
          state.lastSteal = state.elapsed;
          state.stats.tackles += 1;
          break;
        }
      }
    }

    // Half time / full time.
    if (state.clock >= HALF_SECONDS) {
      if (state.half === 1) {
        state.phase = 'half';
        state.phaseTimer = 2.5;
        events |= EVENT_HALF;
      } else if (state.score.home === state.score.away) startPenalties();
      else { finishMatch(); events |= EVENT_OVER; }
    }
    return events;
  }

  /**
   * Law 10.3: every kick is taken by a different player — the kick order is the
   * two forwards, then midfield, then defence, then the goalkeeper; sudden death
   * keeps going down the order (and only wraps past all eleven). `nth` is the
   * team's 1-based kick number in the shootout.
   */
  function penKicker(team, nth) {
    const rank = { FW: 0, MF: 1, DF: 2, GK: 3 };
    const n = ((nth - 1) % 11) + 1;
    let seen = 0;
    for (let r = 0; r < 4; r += 1) {
      for (const p of players) {
        if (p.team !== team || rank[p.role] !== r) continue;
        seen += 1;
        if (seen === n) return p;
      }
    }
    return null;
  }

  function stepPenalties(dt) {
    const pen = state.pen;
    if (!pen) return;
    pen.timer -= dt;
    const gkHome = players.find((p) => p.team === 'home' && p.role === 'GK');
    const gkAway = players.find((p) => p.team === 'away' && p.role === 'GK');
    const shooterTeam = pen.turn;
    const keeperTeam = shooterTeam === 'home' ? 'away' : 'home';
    const keeper = keeperTeam === 'home' ? gkHome : gkAway;
    const gx = ownGoalX(keeperTeam);
    if (pen.stage === 'setup') {
      // Law 10.3: a different kicker every kick; the ball on the penalty spot
      // (11 m — 108 px, the spot the renderer draws); the defending keeper on
      // the goal line between the posts; the other keeper on the goal line where
      // it meets the penalty area (130 px out); everyone else inside the centre
      // circle (78 px) until the ball is kicked.
      const shooter = penKicker(shooterTeam, pen.round);
      pen.shooter = shooter;
      pen.keeper = keeper;
      pen.corner = Math.floor(random() * 4);
      pen.keeperSide = Math.floor(random() * 4);
      const goalX = attackGoalX(shooterTeam);
      const dir = shooterTeam === 'home' ? -1 : 1;
      ball.x = goalX + dir * 108;
      ball.y = goalCentreY();
      ball.vx = 0; ball.vy = 0; ball.owner = null;
      if (shooter) {
        shooter.x = goalX + dir * 150;
        shooter.y = goalCentreY();
        shooter.vx = 0; shooter.vy = 0; shooter.charge = 0;
      }
      keeper.x = gx + (keeperTeam === 'home' ? 30 : -30);
      keeper.y = goalCentreY();
      keeper.vx = 0; keeper.vy = 0;
      const otherKeeper = shooterTeam === 'home' ? gkHome : gkAway;
      if (otherKeeper) {
        otherKeeper.x = gx;
        otherKeeper.y = goalCentreY() + 130;
        otherKeeper.vx = 0; otherKeeper.vy = 0;
      }
      const cx = PITCH.x + PITCH.w / 2;
      const cy = goalCentreY();
      let slot = 0;
      for (const p of players) {
        if (p === shooter || p.role === 'GK') continue;
        p.x = cx + ((slot % 5) - 2) * 25;
        p.y = cy + (Math.floor(slot / 5) - 1.5) * 27;
        p.vx = 0; p.vy = 0;
        slot += 1;
      }
      if (pen.timer <= 0) { pen.stage = 'kick'; pen.timer = 0.55; }
    } else if (pen.stage === 'kick') {
      const cy = goalCentreY();
      const tx = gx + (keeperTeam === 'home' ? 14 : -14);
      const ty = cy + (pen.corner % 2 === 0 ? -1 : 1) * (GOAL.mouth / 2 - 14);
      ball.x += (tx - ball.x) * 0.2;
      ball.y += (ty - ball.y) * 0.2;
      keeper.y += (((pen.keeperSide % 2 === 0 ? -1 : 1) * (GOAL.mouth / 2 - 10)) - (keeper.y - cy)) * 0.12;
      if (pen.timer <= 0) {
        pen.scored = pen.corner !== pen.keeperSide || random() > 0.65;
        if (pen.scored) {
          state.penScore[shooterTeam] += 1;
          pushFeed(`Penalty ${pen.round} — ${TEAMS[shooterTeam].short} scores! (${state.penScore.home}-${state.penScore.away})`);
          spawnFireworks(tx, ty);
        } else {
          pushFeed(`Penalty ${pen.round} — saved by ${keeper.name}! (${state.penScore.home}-${state.penScore.away})`);
        }
        pen.stage = 'result';
        pen.timer = 0.9;
      }
    } else if (pen.stage === 'result' && pen.timer <= 0) {
      // Kicks taken so far: home always kicks first in a round.
      const homeTaken = pen.round;
      const awayTaken = pen.turn === 'away' ? pen.round : pen.round - 1;
      const homeLeft = Math.max(0, PENALTY_ROUNDS - homeTaken);
      const awayLeft = Math.max(0, PENALTY_ROUNDS - awayTaken);
      const decided = state.penScore.home > state.penScore.away + awayLeft || state.penScore.away > state.penScore.home + homeLeft;
      const roundsDone = homeTaken >= PENALTY_ROUNDS && awayTaken >= PENALTY_ROUNDS;
      if ((decided && homeTaken >= 3 && awayTaken >= 3) || (roundsDone && state.penScore.home !== state.penScore.away)) {
        finishMatch();
        return;
      }
      if (pen.turn === 'home') pen.turn = 'away';
      else { pen.turn = 'home'; pen.round += 1; }
      pen.stage = 'setup';
      pen.timer = 0.7;
    }
  }

  reset();
  return {
    state, reset, step, matchMinute, clockText,
    ownGoalX, attackGoalX, goalCentreY,
  };
}
