// The shop's pictures. Each is drawn from the part's own sizes, in millimetres, so a cassette has its real teeth and a
// tyre its real width. Nothing here is a photograph of a product, since the shop sells none.
import type { ReactNode } from 'react';

const PITCH = 12.7; // One chain link, the same on every bicycle chain drawn here.
const at = (radius: number, angle: number) => `${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
export const pitchRadius = (teeth: number) => PITCH / (2 * Math.sin(Math.PI / teeth));

export function sprocketPath(teeth: number): string {
  const radius = pitchRadius(teeth), root = radius - 3.6, tip = radius + 2.6, step = (2 * Math.PI) / teeth;
  const tooth = (i: number) => {
    const a = i * step;
    return `${i === 0 ? 'M' : 'L'}${at(root, a)} Q${at(root - .6, a + step * .14)} ${at(root + .8, a + step * .28)} L${at(tip, a + step * .44)} `
      + `Q${at(tip + .5, a + step * .5)} ${at(tip, a + step * .56)} L${at(root + .8, a + step * .72)} Q${at(root - .6, a + step * .86)} ${at(root, a + step)}`;
  };
  return `${Array.from({ length: teeth }, (_, i) => tooth(i)).join('')}Z`;
}
const circle = (radius: number, x = 0, y = 0) => `M${x + radius} ${y}A${radius} ${radius} 0 1 0 ${x - radius} ${y}A${radius} ${radius} 0 1 0 ${x + radius} ${y}Z`;
const around = (count: number, draw: (degrees: number, i: number) => ReactNode) =>
  Array.from({ length: count }, (_, i) => draw((360 / count) * i, i));

// Sprocket sizes as sold for these ranges.
const CASSETTES: Record<string, number[]> = {
  'CS-HG11R': [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28],
  'CS-MS12': [10, 12, 14, 16, 18, 21, 24, 28, 33, 39, 45, 51],
  'CS-XD12': [10, 12, 14, 16, 18, 21, 24, 28, 32, 36, 42, 50],
};
export const cassetteOf = (sku: string) => CASSETTES[sku];

function Cassette({ teeth }: { teeth: number[] }) {
  const large = [...teeth].reverse();
  return (
    <g className="turns">
      {large.map((count, i) => {
        const outer = pitchRadius(count) - 6, inner = i + 1 < large.length ? pitchRadius(large[i + 1]!) + 4 : 15;
        const holes = outer - inner > 5 ? Math.round(count / 3) : 0, middle = (outer + inner) / 2;
        return (
          <g key={count}>
            <path d={sprocketPath(count)} className={i % 2 ? 'steel' : 'steel-dark'} />
            {around(holes, (degrees) => <circle key={degrees} r={(outer - inner) / 2.6} cx={middle} transform={`rotate(${degrees})`} className="hole" />)}
          </g>
        );
      })}
      <circle r={14.6} className="steel" />
      {around(12, (degrees) => <rect key={degrees} x={10.4} y={-1.3} width={3.4} height={2.6} transform={`rotate(${degrees})`} className="ink" />)}
      <circle r={9.6} className="hole" />
    </g>
  );
}

// A closed chain of 28 links laid out as a loop: two straight runs and two half circles.
const LINKS = 28, RUN = 7 * PITCH, BEND = (LINKS * PITCH - 2 * RUN) / (2 * Math.PI);
function pin(i: number): [number, number] {
  const s = (i % LINKS) * PITCH, half = Math.PI * BEND;
  if (s < RUN) return [s - RUN / 2, -BEND];
  if (s < RUN + half) { const a = (s - RUN) / BEND - Math.PI / 2; return [RUN / 2 + BEND * Math.cos(a), BEND * Math.sin(a)]; }
  if (s < 2 * RUN + half) return [RUN / 2 - (s - RUN - half), BEND];
  const a = (s - 2 * RUN - half) / BEND + Math.PI / 2;
  return [-RUN / 2 + BEND * Math.cos(a), BEND * Math.sin(a)];
}
function Chain() {
  const link = (i: number) => {
    const [x, y] = pin(i), [u, v] = pin(i + 1), outer = i % 2 === 0, h = outer ? 5.2 : 4.5, w = Math.hypot(u - x, v - y);
    return <path key={i} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(Math.atan2(v - y, u - x) * 180 / Math.PI).toFixed(2)})`} className={outer ? 'steel' : 'steel-dark'}
      d={`M0 ${-h}C${(w * .3).toFixed(2)} ${-h} ${(w * .35).toFixed(2)} ${(-h * .55).toFixed(2)} ${(w / 2).toFixed(2)} ${(-h * .55).toFixed(2)}S${(w * .7).toFixed(2)} ${-h} ${w.toFixed(2)} ${-h}A${h} ${h} 0 0 1 ${w.toFixed(2)} ${h}C${(w * .7).toFixed(2)} ${h} ${(w * .65).toFixed(2)} ${(h * .55).toFixed(2)} ${(w / 2).toFixed(2)} ${(h * .55).toFixed(2)}S${(w * .3).toFixed(2)} ${h} 0 ${h}A${h} ${h} 0 0 1 0 ${-h}Z`} />;
  };
  const all = Array.from({ length: LINKS }, (_, i) => i);
  return (
    <g transform="rotate(-38)">
      {all.filter((i) => i % 2).map(link)}{all.filter((i) => i % 2 === 0).map(link)}
      {all.map((i) => { const [x, y] = pin(i); return <g key={i} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}><circle r={2.1} className="hole" /><circle r={1.1} className="ink" /></g>; })}
    </g>
  );
}

function BottomBracket({ threaded }: { threaded: boolean }) {
  return (
    <g>
      {threaded ? around(16, (degrees) => <rect key={degrees} x={19.5} y={-2.4} width={5} height={4.8} rx={1} transform={`rotate(${degrees})`} className="steel-dark" />) : null}
      <circle r={threaded ? 21.5 : 23} className="steel-dark" />
      <circle r={threaded ? 19 : 20.5} className="steel" />
      <circle r={15.4} className="ink" /><circle r={14} className="steel" />
      {around(11, (degrees) => <circle key={degrees} r={2.1} cx={14.2} transform={`rotate(${degrees})`} className="hole" />)}
      <circle r={12} className="hole" />
    </g>
  );
}

function Caliper() {
  return (
    <g>
      <path className="steel-dark" d="M-38 -14Q-38 -22 -30 -22H30Q38 -22 38 -14V4Q38 10 32 12L20 24Q16 28 10 28H-10Q-16 28 -20 24L-32 12Q-38 10 -38 4Z" />
      <path className="steel" d="M-30 -16H30V0L16 18H-16L-30 0Z" />
      <circle r={9.5} cy={-1} className="steel-dark" /><circle r={7} cy={-1} className="hole" /><path d="M-4 -1H4M0 -5V3" className="line" />
      {[-31, 31].map((x) => <g key={x} transform={`translate(${x} -13)`}><circle r={4.6} className="steel" /><circle r={2.3} className="ink" /></g>)}
      <path d="M22 -22V-34Q22 -40 30 -41L58 -46" className="hose" /><rect x={-13} y={22} width={11} height={13} className="ink" /><rect x={2} y={22} width={11} height={13} className="ink" />
    </g>
  );
}

function Tyre({ width, knobs }: { width: number; knobs: boolean }) {
  const r = width / 2;
  return (
    <g transform="translate(0 3)">
      {knobs ? [-64, -42, -21, 0, 21, 42, 64].map((degrees) => <rect key={degrees} x={-2.6} y={-r - 3} width={5.2} height={5} rx={.8} transform={`rotate(${degrees})`} className="ink" />) : null}
      <path className="ink" d={`M-9 ${r * .82}A${r} ${r} 0 1 1 9 ${r * .82}L7 ${r * .62}A${r - 4} ${r - 4} 0 1 0 -7 ${r * .62}Z`} />
      <path className="dimension" d={`M${-r} ${-r - 9}H${r}M${-r} ${-r - 12}V${-r - 6}M${r} ${-r - 12}V${-r - 6}`} /><text y={-r - 12} className="size">{width} mm</text>
      <path className="steel" d={`M-12 ${r * .62}V${r * .82 + 8}L-6 ${r * .82 + 22}H6L12 ${r * .82 + 8}V${r * .62}H9.4V${r * .82 + 4}H-9.4V${r * .62}Z`} />
    </g>
  );
}

// The box each drawing is seen through, close enough that the part fills it.
export function PartDrawing({ sku, label }: { sku: string; label?: string }) {
  const teeth = cassetteOf(sku);
  const tyre = /^TY-\d+-(\d+)$/.exec(sku);
  const half = teeth ? pitchRadius(teeth.at(-1)!) + 7 : tyre ? Number(tyre[1]) / 2 + 20 : sku.startsWith('CH-') ? 74 : sku === 'BR-FM' ? 48 : 30;
  const box = `${-half} ${-half} ${half * 2} ${half * 2}`;
  return (
    <svg className="drawing" viewBox={box} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {teeth ? <Cassette teeth={teeth} /> : tyre ? <Tyre width={Number(tyre[1])} knobs={sku === 'TY-584-47'} />
        : sku.startsWith('CH-') ? <Chain /> : sku.startsWith('BB-') ? <BottomBracket threaded={sku === 'BB-BSA'} />
          : sku === 'BR-FM' ? <Caliper /> : <circle r={18} className="line" />}
    </svg>
  );
}

// Where to look for each measurement: the feature in ink, what is measured in the accent colour.
export function MeasureDrawing({ property }: { property: string }) {
  const drawings: Record<string, ReactNode> = {
    speeds: <>{[14, 18, 22, 26, 30].map((h, i) => <rect key={h} x={-20 + i * 9} y={-h} width={3} height={h * 2} className="ink" />)}<path d="M-24 36H24M-24 32V40M24 32V40" className="mark" /></>,
    freehub: <><circle r={26} className="line" />{around(9, (degrees, i) => <rect key={degrees} x={20} y={i === 0 ? -5 : -3} width={9} height={i === 0 ? 10 : 6} transform={`rotate(${degrees})`} className={i === 0 ? 'accent' : 'ink'} />)}<circle r={9} className="line" /></>,
    bbShell: <><circle r={30} className="ink" /><circle r={21} className="hole" /><path d="M-21 0H21M-21 -5V5M21 -5V5" className="mark" /></>,
    brakeMount: <><path d="M-14 -40L-4 40H12L4 -40Z" className="ink" />{[-16, 14].map((y) => <circle key={y} cx={y / 8} cy={y} r={5} className="accent" />)}<path d="M8 -26H28V24H10" className="line" /></>,
    rimDiameterMm: <><circle r={36} className="tyre" /><circle r={28} className="line" /><path d="M-28 0H28M-28 -5V5M28 -5V5" className="mark" /></>,
    maxTyreMm: <><path d="M-30 -40L-22 40M30 -40L22 40" className="tube" /><rect x={-13} y={-34} width={26} height={74} rx={13} className="ink" /><path d="M-23 4H-15M15 4H23" className="mark" /></>,
  };
  return <svg className="drawing" viewBox="-46 -46 92 92" aria-hidden="true">{drawings[property] ?? null}</svg>;
}

export function Mark() {
  return <svg className="mark-logo" viewBox="-32 -32 64 64" aria-hidden="true"><path d={sprocketPath(13)} className="ink" transform="scale(.98)" /><circle r={13} className="hole" /><path d="M4 -8L27 -27L22 -6Z" className="accent" /></svg>;
}

// The account's picture: a key whose head is a 36 tooth chainring round a fingerprint, with the shop's red pawl on its bit.
const RIDGES = [9, 17, 25, 33, 41];
export function PasskeyDrawing() {
  return (
    <svg className="passkey" viewBox="-100 -92 420 184" aria-hidden="true">
      <path className="ink" d="M70 -13H296L308 0L296 13H70Z" />
      <path className="ink" d="M206 10H222V44H206Z M232 10H248V34H232Z M282 10H296V38H282Z" />
      <path className="accent" d="M254 10H276L265 50Z" />
      <path className="ink" d="M84 -21H98V21H84Z" />
      <path className="ink" d={sprocketPath(36)} />
      <circle r={58} className="face" />
      {RIDGES.map((r, i) => <path key={r} className="ridge" d={`M${-r} ${i % 2 ? 30 - r * .35 : 34 - r * .3}V0A${r} ${r} 0 0 1 ${r} 0V${i % 2 ? 36 - r * .3 : 24 - r * .35}`} />)}
    </svg>
  );
}
