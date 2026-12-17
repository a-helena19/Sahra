import { useEffect, useRef } from 'react';
import { readTilt, type TiltAction } from './tilt';

type OrientationCtor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

/** iOS asks for motion access; this must run inside a tap. Returns false when not allowed or unsupported. */
export async function requestTiltPermission(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const ctor = DeviceOrientationEvent as OrientationCtor;
  if (typeof ctor.requestPermission !== 'function') return true;
  try {
    return (await ctor.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export function useTilt(enabled: boolean, onAction: (a: TiltAction) => void): void {
  const cb = useRef(onAction);
  useEffect(() => {
    cb.current = onAction;
  });
  useEffect(() => {
    if (!enabled) return;
    let state = { armed: false };
    const onOrient = (e: DeviceOrientationEvent) => {
      const r = readTilt(e.beta, state);
      state = r.state;
      if (r.action) cb.current(r.action);
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [enabled]);
}
