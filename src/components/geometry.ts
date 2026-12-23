import type { ReactNode } from 'react';

// Rounded, so the server and the browser write the same number.
export const circlePoint = (radius: number, angle: number): [number, number] =>
  [Number((radius * Math.cos(angle)).toFixed(2)), Number((radius * Math.sin(angle)).toFixed(2))];
export const around = (count: number, draw: (angle: number, i: number) => ReactNode) =>
  Array.from({ length: count }, (_, i) => draw((2 * Math.PI * i) / count, i));
