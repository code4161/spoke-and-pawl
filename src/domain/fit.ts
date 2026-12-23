// Decides whether a part fits a bike. Every rule compares one measured property of the bike with the values the part
// accepts. A property nobody has measured gives "unknown" with the way to measure it, never a guess.

export const PROPERTIES = {
  speeds: 'Count the sprockets on the rear wheel.',
  freehub: 'Read the name on the freehub body, or send a photo of it with the cassette off.',
  bbShell: 'Read the marking on the bottom bracket, or measure the inside of the frame shell.',
  brakeMount: 'Send a photo of where the brake bolts to the frame.',
  padShape: 'Send a photo of the old pad from the front.',
  rimDiameterMm: 'Read the second number of the tyre size, such as 622 in 28-622.',
  maxTyreMm: 'Measure the narrowest gap in the frame, then take off 8 mm.',
} as const;

export const LABELS: Record<keyof typeof PROPERTIES, string> = {
  speeds: 'Speeds', freehub: 'Freehub', bbShell: 'Frame shell', brakeMount: 'Brake mount', padShape: 'Pad shape',
  rimDiameterMm: 'Rim diameter (mm)', maxTyreMm: 'Widest tyre the frame takes (mm)',
};
export const CHOICES = {
  freehub: ['HG 11-speed road', 'Micro Spline', 'XD', 'XDR'], bbShell: ['BSA', 'BB86', 'BB30', 'PF30', 'T47'],
  brakeMount: ['Flat mount', 'Post mount', 'IS'],
} as const;

export type Property = keyof typeof PROPERTIES;
export type Bike = Partial<Record<Property, string | number>>;

export type Rule =
  | { property: Property; oneOf: readonly (string | number)[] }
  | { property: Property; atLeast: number };

export interface Check { property: Property; wanted: string; found: string | number | null; result: 'pass' | 'fail' | 'unknown' }
export interface FitResult { verdict: 'fits' | 'does_not_fit' | 'unknown'; checks: Check[]; measureNext: string[] }

function checkRule(rule: Rule, bike: Bike): Check {
  const found = bike[rule.property] ?? null;
  const wanted = 'oneOf' in rule ? rule.oneOf.join(' or ') : `${rule.atLeast} or more`;
  if (found === null) {
    return { property: rule.property, wanted, found, result: 'unknown' };
  }
  const holds = 'oneOf' in rule
    ? rule.oneOf.includes(found)
    : typeof found === 'number' && Number.isFinite(found) && found >= rule.atLeast;
  return { property: rule.property, wanted, found, result: holds ? 'pass' : 'fail' };
}

// One failed check settles it. A part with no rules is unknown, since nothing shows that it fits.
export function checkFit(rules: readonly Rule[], bike: Bike): FitResult {
  const checks = rules.map((rule) => checkRule(rule, bike));
  const missing = checks.filter((check) => check.result === 'unknown');
  const failed = checks.some((check) => check.result === 'fail');
  const verdict = failed ? 'does_not_fit' : missing.length > 0 || checks.length === 0 ? 'unknown' : 'fits';
  return { verdict, checks, measureNext: failed ? [] : missing.map((check) => PROPERTIES[check.property]) };
}
