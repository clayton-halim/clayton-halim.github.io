export const initialFraction = .16;
export const desktop = { height: 250, scale: 105 / 270 };
export const mobile = { height: 240, scale: 90 / 270 };

// Shared by the static SVG and drawRail(). Coordinates are in unscaled artwork units.
export function railGeometry(height: number, scale: number, fraction: number) {
  const top = 20, bottom = height / scale - 10;
  const y = height * fraction / scale;
  const open = Math.max(0, Math.min(1, (fraction - .14) / .60));
  const bulge = open * 68;
  const controlY = top + (y - top) * .4;
  const darkness = `M 0 ${top} Q ${-bulge} ${controlY} -1 ${y} H 1 Q ${bulge} ${controlY} 0 ${top} Z`;
  const tape = (sign: number) =>
    `M ${sign} ${bottom} V ${y} Q ${sign * bulge} ${controlY} 0 ${top} H ${sign * 18} Q ${sign * (bulge + 18)} ${controlY} ${sign * 19} ${y} V ${bottom - 4} Q ${sign * 19} ${bottom} ${sign * 15} ${bottom} H ${sign * 5} Q ${sign} ${bottom} ${sign} ${bottom - 4} Z`;

  // A 2-unit stroke with round caps is the same 5 × 3 capsule as a rounded tooth.
  // Repeat both staggered rows in one path instead of creating ~150 SVG nodes.
  const first = Math.max(top + 4, y + 8);
  const pairs = Math.max(0, Math.ceil((bottom - 3 - first) / 7));
  const teeth = `M-3.5 ${first + 1.5}` + 'h2m3 3.5h2m-7 3.5'.repeat(pairs);
  return { darkness, left: tape(-1), right: tape(1), teeth, top, bottom };
}
