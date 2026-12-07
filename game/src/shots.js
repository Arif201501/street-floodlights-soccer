// STREET FLOODLIGHTS — the screenshot scenes behind ?shot=kickoff|action|goal|fulltime.
// Each one plays the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (chase the ball, dribble at the goal, charge a shot in
// range, pass when a defender is right on top), so the frame is what a short game really
// looks like and the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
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
 * Kick-off frame: the world was just reset, and reset() places a Law 8
 * kick-off (research file ~/workspace/makefun/soccer-research-rules.md) —
 * every player except the kicker in their own half, opponents outside the
 * centre circle — so this frame IS the game's kick-off, not a separate
 * arrangement. (An earlier version staged the positions here because the
 * game's own kick-off was illegal; that is fixed in world.js now, and the
 * staging was removed so there is exactly one kick-off shape.) The scene is
 * then played one step, exactly like before.
 */
function stageKickoff(world) {
  // Nothing to stage: world.reset() already put the Law 8 kick-off in place.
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
    // Play until the home active player is charging a shot (power ~1/3, so the
    // shot-power meter is visible) — at most ACTION_LIMIT_SECONDS and never
    // past the first goal, so the four shots still tell one match in order
    // (kick-off 00:00, action, goal, full time). (Seed 8: first charge
    // >= 0.30 at 05:46, 0-0, Eko lining up a shot. A two-pass "best charge"
    // replay does NOT work here: reset() does not rewind the seeded random
    // stream, so the replay diverges — do not reintroduce it.)
    for (let i = 0; i < ACTION_LIMIT_SECONDS / STEP; i += 1) {
      const events = stepOnce();
      if (events & EVENT_GOAL) break;
      if (events & EVENT_OVER) break;
      const active = world.state.players.find((p) => p.active && p.team === 'home');
      if (active && active.charge >= 0.3) break;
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
