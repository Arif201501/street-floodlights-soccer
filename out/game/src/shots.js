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

/** Token diameter is 22 px (PLAYER.radius 11, render.js): two tokens closer than
 * 24 px visibly overlap and one number hides behind the other. */
const TOKEN_MIN_GAP = 24;

/**
 * Visual-only separation for a staged frame: push apart any two players closer
 * than TOKEN_MIN_GAP until every pair is at least that far apart. Runs AFTER
 * staging finished and no further step follows in this shot, so it cannot change
 * the replay, score, scorers, MOTM, feed or clock — it only moves where tokens
 * are drawn. Deterministic (fixed pair order, no randomness) and players stay
 * inside the pitch. Used for the goal celebration and action frames, where a
 * goalmouth scramble / tackle can leave two tokens on top of each other.
 */
function separatePlayers(world) {
  const players = world.state.players;
  // If the ball is owned, it rides with its owner so the dribble keeps the
  // exact offset the simulation produced (the ball is not a token, so it is
  // not part of the gap check — it just must not be left behind).
  const ball = world.state.ball;
  const owner = ball && ball.owner ? ball.owner : null;
  const ownerX0 = owner ? owner.x : 0;
  const ownerY0 = owner ? owner.y : 0;
  const minX = PITCH.x + 11;
  const maxX = PITCH.x + PITCH.w - 11;
  const minY = PITCH.y + 11;
  const maxY = PITCH.y + PITCH.h - 11;
  for (let iter = 0; iter < 100; iter += 1) {
    let moved = false;
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= TOKEN_MIN_GAP) continue;
        if (d === 0) { dx = 1; dy = 0; d = 1; }
        const push = (TOKEN_MIN_GAP - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x = Math.min(Math.max(a.x - ux * push, minX), maxX);
        a.y = Math.min(Math.max(a.y - uy * push, minY), maxY);
        b.x = Math.min(Math.max(b.x + ux * push, minX), maxX);
        b.y = Math.min(Math.max(b.y + uy * push, minY), maxY);
        moved = true;
      }
    }
    if (!moved) break;
  }
  if (owner) {
    ball.x += owner.x - ownerX0;
    ball.y += owner.y - ownerY0;
  }
}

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
    // M1 (QC ronde 10): that one step dribbles the ball 11 px off the centre
    // mark — the carrier's ball rides at their feet (world.js: ball = owner
    // + face*15). A frame labelled 00:00 must show the ball exactly on the
    // centre mark (Law 8, DESIGN.md §5), so put it back where placeKickoff
    // left it. Visual-only: no step follows, the replay is untouched.
    const ball = world.state.ball;
    const centreX = ball.x;
    const centreY = ball.y;
    stepOnce();
    ball.x = centreX;
    ball.y = centreY;
    ball.vx = 0;
    ball.vy = 0;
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
    // Tackle frame: the pressing defender can end up on top of the carrier's
    // token (seed 8: Eko vs Ilham 11.3 px). Visual-only separation, no step
    // follows, so the replay is untouched.
    separatePlayers(world);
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
    // Celebration frame: the goalmouth scramble can leave two tokens on top of
    // each other (seed 8: Agus #4 vs Dimas #5, 13.8 px). Visual-only
    // separation, no step follows, so the replay is untouched.
    separatePlayers(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  for (let i = 0; i < FULLTIME_LIMIT_SECONDS / STEP; i += 1) {
    if (stepOnce() & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: 0 };
}
