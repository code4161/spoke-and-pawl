'use client';
import { around, circlePoint } from './geometry.ts';
import { useLanguage } from './Language.tsx';

export type Known = Partial<Record<string, string>>;
// One unit is about 1.77 mm: the frame, wheels and gears keep the proportions of a medium road bike.
const MM = 1 / 1.77;
const REAR = { x: 340, y: 470 }, FRONT = { x: 900, y: 470 }, CRANK = { x: 572, y: 512 };
// Where each label stands, and the spot on the bike it speaks of.
export const POINTS: { property: string; x: number; y: number; to: [number, number] }[] = [
  { property: 'maxTyreMm', x: 150, y: 150, to: [398, 312] },
  { property: 'freehub', x: 96, y: 330, to: [334, 468] },
  { property: 'speeds', x: 262, y: 716, to: [334, 492] },
  { property: 'bbShell', x: 560, y: 716, to: [572, 524] },
  { property: 'brakeMount', x: 1040, y: 190, to: [886, 424] },
  { property: 'rimDiameterMm', x: 1130, y: 640, to: [1042, 566] },
];
const within = (value: string | undefined, low: number, high: number, other: number) => {
  const number = Number(value);
  return value && number >= low && number <= high ? number : other;
};

function Wheel({ x, y, rim, tyre }: { x: number; y: number; rim: number; tyre: number }) {
  const radius = (rim / 2) * MM, width = tyre * MM;
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={radius + width / 2} strokeWidth={width} className="ring" />
      <circle r={radius - 7} strokeWidth={5} className="ring soft" />
      {around(24, (angle, i) => { const [a, b] = circlePoint(radius - 9, angle), [c, d] = circlePoint(9, angle + (i % 2 ? 1.2 : -1.2)); return <path key={i} d={`M${c} ${d}L${a} ${b}`} className="spoke" />; })}
      <circle r={9} className="ink" />
    </g>
  );
}

// The drawing follows what the rider fills in: as many sprockets as speeds, the wheel's diameter, the widest tyre.
export function BikeFigure({ known, active, onPick }: { known: Known; active: string | null; onPick: (property: string) => void }) {
  const { words } = useLanguage();
  const speeds = within(known.speeds, 1, 14, 0), rim = within(known.rimDiameterMm, 400, 640, 622), tyre = within(known.maxTyreMm, 15, 80, 30);
  const sprockets = Array.from({ length: speeds || 1 }, (_, i) => 13 + (speeds > 1 ? (i * 24) / (speeds - 1) : 8));
  return (
    <div className="bike">
      <svg viewBox="0 0 1240 760" role="img" aria-label={words.drawnBike}>
        <Wheel {...REAR} rim={rim} tyre={tyre} /><Wheel {...FRONT} rim={rim} tyre={tyre} />
        <g className="frame">
          <path d="M340 470L494 250" strokeWidth={8} /><path d="M340 470L572 512" strokeWidth={10} />
          <path d="M572 512L488 232" strokeWidth={16} /><path d="M572 512L806 290" strokeWidth={22} /><path d="M494 250L786 226" strokeWidth={14} />
          <path d="M812 306L783 212" strokeWidth={24} /><path d="M812 306Q838 392 900 470" strokeWidth={13} />
          <path d="M488 232L467 160" strokeWidth={11} />
        </g>
        <path d="M414 158Q440 140 476 150L528 152Q540 154 530 160L470 168Q440 174 414 158Z" className="ink" />
        <path d="M783 212L777 192L832 182" className="cockpit" /><path d="M832 182Q886 172 890 204Q892 244 838 248" className="cockpit thin" />
        <path d="M872 184Q894 158 884 144" className="cockpit" />
        <circle cx={900} cy={470} r={39} className="rotor" /><path d="M874 408L896 418L888 446L866 434Z" className="ink" />
        <path d="M338 434L568 454M342 508L560 570" className="chain" />
        <g transform="translate(340 470)">{[...sprockets].reverse().map((radius) => <circle key={radius} r={radius} className={speeds ? 'sprocket known' : 'sprocket'} />)}</g>
        <g transform={`translate(${CRANK.x} ${CRANK.y})`}><circle r={57} className="chainring" /><circle r={44} className="chainring inner" />
          {around(5, (angle) => { const [a, b] = circlePoint(42, angle); return <path key={angle} d={`M0 0L${a} ${b}`} className="arm" />; })}
          <path d="M0 0L66 72" className="crank" /><rect x={48} y={70} width={40} height={10} rx={3} className="ink" /><circle r={13} className="ink" /><circle r={5} className="hole" /></g>
        <path d="M344 500L356 540L342 566" className="cockpit thin" />
        {POINTS.map(({ property, x, y, to }) => (
          <g key={property} className={`leader${known[property] ? ' known' : ''}${active === property ? ' active' : ''}`}>
            <path d={`M${x} ${y}L${to[0]} ${to[1]}`} /><circle cx={to[0]} cy={to[1]} r={7} /></g>))}
      </svg>
      {POINTS.map(({ property, x, y }) => (
        <button key={property} type="button" onClick={() => onPick(property)} style={{ left: `${(x / 1240) * 100}%`, top: `${(y / 760) * 100}%` }}
          data-known={known[property] ? '' : undefined} data-active={active === property ? '' : undefined}>
          <span>{words.labels[property as keyof typeof words.labels]}</span>{known[property] ? <b data-word={/^\d+$/.test(known[property]!) ? undefined : ''}><bdi>{known[property]}</bdi></b> : null}
        </button>))}
    </div>
  );
}
