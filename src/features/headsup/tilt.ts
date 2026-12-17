/**
 * Tilt control for the phone held upright on the forehead, screen facing the team.
 * DeviceOrientation beta: ~90° upright, ±180° screen to the floor (nod down), 0° screen to the ceiling.
 * Down = correct, up = skip. After a tilt the phone must come back upright before the next one counts.
 */
export type TiltAction = 'correct' | 'skip';

export interface TiltState {
  armed: boolean;
}

export const TILT = { neutralMin: 55, neutralMax: 125, down: 150, up: 30 } as const;

export function readTilt(beta: number | null, s: TiltState): { state: TiltState; action: TiltAction | null } {
  if (beta === null || Number.isNaN(beta)) return { state: s, action: null };
  const a = Math.abs(beta);
  if (a >= TILT.neutralMin && a <= TILT.neutralMax) return { state: { armed: true }, action: null };
  if (!s.armed) return { state: s, action: null };
  if (a >= TILT.down) return { state: { armed: false }, action: 'correct' };
  if (a <= TILT.up) return { state: { armed: false }, action: 'skip' };
  return { state: s, action: null };
}
