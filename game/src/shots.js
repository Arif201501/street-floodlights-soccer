// STREET FLOODLIGHTS — the screenshot scenes behind ?shot=kickoff|action|goal|fulltime.
// Each one plays the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (chase the ball, dribble at the goal, charge a shot in
// range, pass when a defender is right on top), so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { FORMATION, PITCH, STEP, TEAMS } from './config.js';
import { EVENT_GOAL, EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const ACTION_LIMIT_SECONDS = 75;
const GOAL_LIMIT_SECONDS = 240;
const FULLTIME_LIMIT_SECONDS = 420;
const GOAL_HOLD_SECONDS = 1.4;
const SHOOT_RANGE = 310;
const CHARGE_SECONDS = 0.5;

function goalTarget() {
  return { x: PITCH.x + PITCH.w, y: PITCH.y + PITCH.h / 2 };
}
function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

/** The pilot: one input object per step for whoever the home active player is. */
function createPilot() {
  let charging = false;
  let chargeTime = 0;
  return function pilot(state, dt) {
    const input = { mx: 0, my: 0, shoot: false, shootRelease: false, pass: false, sprint: false, switchPlayer: false, aimY: 0 };
    const active = state.players.find((p) => p.active && p.team === 'home');
    if (!active) return input;
    const ball = state.ball;
    const goal = goalTarget();
    if (ball.owner === active) {
      const dGoal = dist(active.x, active.y, goal.x, goal.y);
      if (dGoal < SHOOT_RANGE) {
        if (!charging) { charging = true; chargeTime = 0; }
        chargeTime += dt;
        input.shoot = true;
        if (chargeTime >= CHARGE_SECONDS) {
          input.shoot = false;
          input.shootRelease = true;
          charging = false;
          chargeTime = 0;
        }
        return input;
      }
      charging = false;
      chargeTime = 0;
      const dx = goal.x - active.x;
      const dy = goal.y - active.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      input.mx = dx / len;
      input.my = dy / len;
      input.sprint = true;
      const pressed = state.players.some((p) => p.team === 'away' && dist(p.x, p.y, active.x, active.y) < 26);
      if (pressed) input.pass = true;
      return input;
    }
    charging = false;
    chargeTime = 0;
    const dx = ball.x - active.x;
    const dy = ball.y - active.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    input.mx = dx / len;
    input.my = dy / len;
    input.sprint = len > 200;
    return input;
  };
}

/**
 * Law 8 kick-off shape for the staged kick-off frame (research file
 * ~/workspace/makefun/soccer-research-rules.md): every player except the kicker
 * in their own half, opponents outside the centre circle (78 px) — the two
 * forwards wait just behind the halfway line instead of upfield. Applied to the
 * kick-off scene only, so the seeded match the other shots replay is untouched;
 * the scene is then played one step, exactly like before.
 */
function stageKickoff(world) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const ball = world.state.ball;
  for (const p of world.state.players) {
    const f = FORMATION[p.index];
    const t = TEAMS[p.team];
    let u = t.attack > 0 ? f.u : 1 - f.u;
    if (f.role === 'FW') u = t.attack > 0 ? 0.47 : 0.53;
    else u = Math.min(Math.max(u, t.attack > 0 ? 0.03 : 0.53), t.attack > 0 ? 0.47 : 0.97);
    let x = PITCH.x + u * PITCH.w;
    let y = PITCH.y + f.v * PITCH.h;
    if (p.team !== 'home') { // home takes the kick-off in this scene
      const dx = x - cx;
      const dy = y - cy;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      if (d < 92) { x = cx + (dx / d) * 92; y = cy + (dy / d) * 92; }
    }
    p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.charge = 0;
    p.faceX = t.attack; p.faceY = 0;
  }
  ball.x = cx; ball.y = cy; ball.vx = 0; ball.vy = 0;
  const kicker = world.state.players.find((p) => p.team === 'home' && p.role === 'FW');
  if (kicker) {
    kicker.x = ball.x - 26;
    kicker.y = ball.y;
    ball.owner = kicker;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * kickoff: formation set, ball at the centre, 0-0. action: 25 seconds of real play.
 * goal: play until a goal, then hold the celebration frame. fulltime: the whole match
 * (two halves, penalties if level) through to the result screen.
 */
export function stageShot(name, world) {
  world.reset();
  const pilot = createPilot();
  const stepOnce = () => world.step(STEP, pilot(world.state, STEP), false);
  if (name === 'kickoff') {
    // Law 8 shape first, then exactly one step: the clock still reads 00:00
    // (two seconds shows 00:59 — 120 steps of 1/60 s sum to just under 2.0 in
    // floating point) and the kick-off taker is already the active player.
    stageKickoff(world);
    stepOnce();
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'action') {
    // Play until the home active player is mid-charge (about half power, so the
    // shot-power meter is visible) — at most ACTION_LIMIT_SECONDS, so the frame
    // stays before the first goal and the four shots tell one match in order.
    for (let i = 0; i < ACTION_LIMIT_SECONDS / STEP; i += 1) {
      const events = stepOnce();
      if (events & EVENT_OVER) break;
      const active = world.state.players.find((p) => p.active && p.team === 'home');
      if (active && active.charge >= 0.45) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    let goalSeen = false;
    for (let i = 0; i < GOAL_LIMIT_SECONDS / STEP; i += 1) {
      const events = stepOnce();
      if (events & EVENT_GOAL) { goalSeen = true; break; }
      if (events & EVENT_OVER) break;
    }
    if (goalSeen) {
      for (let i = 0; i < GOAL_HOLD_SECONDS / STEP; i += 1) stepOnce();
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  for (let i = 0; i < FULLTIME_LIMIT_SECONDS / STEP; i += 1) {
    if (stepOnce() & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: 0 };
}
