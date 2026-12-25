import type { CircuitComponent } from "./types";

export const BB_ORIGIN_X = 115;
export const BB_ORIGIN_Y = 58;
export const BB_COL_START = 34; // relative to BB_ORIGIN_X -> first col at 149
export const BB_COL_STEP = 20;
export const BB_COLS = 22;

export const BB_TOP_ROWS = [58, 74, 90, 106, 122]; // relative to BB_ORIGIN_Y -> 116..180
export const BB_BOT_ROWS = [158, 174, 190, 206, 222]; // relative to BB_ORIGIN_Y -> 216..280

export const BB_RAIL_YS = {
  RAIL_TOP_POS: 22, // world y = 80
  RAIL_TOP_NEG: 36, // world y = 94
  RAIL_BOT_POS: 240, // world y = 298
  RAIL_BOT_NEG: 254, // world y = 312
} as const;

export function getBreadboardHoleCoords(pinId: string): { x: number; y: number } {
  const [strip, slotStr] = pinId.split("@");
  const slot = Number(slotStr ?? 0);

  if (strip === "RAIL_TOP_POS") return { x: BB_ORIGIN_X + BB_COL_START + slot * BB_COL_STEP, y: BB_ORIGIN_Y + BB_RAIL_YS.RAIL_TOP_POS };
  if (strip === "RAIL_TOP_NEG") return { x: BB_ORIGIN_X + BB_COL_START + slot * BB_COL_STEP, y: BB_ORIGIN_Y + BB_RAIL_YS.RAIL_TOP_NEG };
  if (strip === "RAIL_BOT_POS") return { x: BB_ORIGIN_X + BB_COL_START + slot * BB_COL_STEP, y: BB_ORIGIN_Y + BB_RAIL_YS.RAIL_BOT_POS };
  if (strip === "RAIL_BOT_NEG") return { x: BB_ORIGIN_X + BB_COL_START + slot * BB_COL_STEP, y: BB_ORIGIN_Y + BB_RAIL_YS.RAIL_BOT_NEG };

  const match = strip.match(/^COL_(\d+)_(TOP|BOT)$/);
  if (match) {
    const col = Number(match[1]);
    const half = match[2];
    const ys = half === "TOP" ? BB_TOP_ROWS : BB_BOT_ROWS;
    const rowY = ys[Math.max(0, Math.min(ys.length - 1, slot))];
    return { x: BB_ORIGIN_X + BB_COL_START + col * BB_COL_STEP, y: BB_ORIGIN_Y + rowY };
  }
  return { x: BB_ORIGIN_X + BB_COL_START, y: BB_ORIGIN_Y + BB_RAIL_YS.RAIL_TOP_POS };
}

/**
 * Exact pin offsets relative to component center (c.x, c.y).
 * Multi-pin breadboard parts use 20px multiples so every pin seats cleanly on 20px columns!
 */
export function getPinOffset(comp: CircuitComponent, pin: string): { dx: number; dy: number } {
  const idx = Math.max(0, comp.pins.indexOf(pin));
  switch (comp.kind) {
    case "mcu":
    case "rpi_pico":
    case "arduino_uno": {
      const half = Math.ceil(comp.pins.length / 2);
      if (comp.pins.length <= 4) {
        return { dx: -48, dy: -36 + idx * 24 };
      }
      const isLeft = idx < half;
      const row = isLeft ? idx : idx - half;
      const step = 100 / Math.max(1, half - 1);
      return { dx: isLeft ? -48 : 48, dy: -46 + row * step };
    }
    case "vsource":
      return { dx: idx === 0 ? -44 : 44, dy: 0 };
    case "battery_aa":
      return { dx: idx === 0 ? 44 : -44, dy: 0 };
    case "battery_coin":
      return { dx: idx === 0 ? 32 : -32, dy: 0 };
    case "battery_lipo":
      return { dx: idx === 0 ? -18 : 18, dy: -38 };
    case "battery_9v":
      return { dx: idx === 0 ? -18 : 18, dy: -42 };
    case "mosfet":
    case "bjt":
    case "temp_sensor":
    case "potentiometer":
    case "oled":
    case "ultrasonic":
    case "servo":
      return { dx: -20 + idx * 20, dy: 32 };
    case "rgb_led":
      return { dx: -30 + idx * 20, dy: 24 };
    case "opamp":
      return idx < 2 ? { dx: -32, dy: -8 + idx * 16 } : { dx: 32, dy: 0 };
    case "motor":
      return { dx: idx === 0 ? -30 : 30, dy: 0 };
    case "switch":
    case "button":
    case "seven_seg":
    case "buzzer":
    case "resistor":
    case "capacitor":
    case "inductor":
    case "led":
    case "diode":
    case "ldr":
      return { dx: idx === 0 ? -30 : 30, dy: 0 };
    case "moisture":
      return { dx: idx === 0 ? -10 : 10, dy: -34 };
    case "ground":
      return { dx: 0, dy: -16 };
    default:
      return { dx: idx === 0 ? -30 : 30, dy: 0 };
  }
}

export interface PluggedHoleMatch {
  strip: string;
  pinId: string;
  holeX: number;
  holeY: number;
}

/**
 * Checks whether a world coordinate (px, py) sits directly inside a breadboard hole or power rail socket.
 */
export function findPluggedBreadboardHole(
  px: number,
  py: number,
  tolX = 8.5,
  tolY = 7.5
): PluggedHoleMatch | null {
  const relX = px - BB_ORIGIN_X;
  const relY = py - BB_ORIGIN_Y;

  const colFloat = (relX - BB_COL_START) / BB_COL_STEP;
  const col = Math.round(colFloat);
  if (col < 0 || col >= BB_COLS) return null;

  const holeRelX = BB_COL_START + col * BB_COL_STEP;
  if (Math.abs(relX - holeRelX) > tolX) return null;
  const holeX = BB_ORIGIN_X + holeRelX;

  // Check Power Rails first
  for (const [strip, ry] of Object.entries(BB_RAIL_YS)) {
    if (Math.abs(relY - ry) <= tolY) {
      return { strip, pinId: `${strip}@${col}`, holeX, holeY: BB_ORIGIN_Y + ry };
    }
  }

  // Check Top Half Rows (a..e)
  for (let r = 0; r < BB_TOP_ROWS.length; r++) {
    const ry = BB_TOP_ROWS[r];
    if (Math.abs(relY - ry) <= tolY) {
      const strip = `COL_${col}_TOP`;
      return { strip, pinId: `${strip}@${r}`, holeX, holeY: BB_ORIGIN_Y + ry };
    }
  }

  // Check Bottom Half Rows (f..j)
  for (let r = 0; r < BB_BOT_ROWS.length; r++) {
    const ry = BB_BOT_ROWS[r];
    if (Math.abs(relY - ry) <= tolY) {
      const strip = `COL_${col}_BOT`;
      return { strip, pinId: `${strip}@${r}`, holeX, holeY: BB_ORIGIN_Y + ry };
    }
  }

  return null;
}

/**
 * Returns whether this component type can plug directly into breadboard holes by placement.
 * External power packs (9V, AA, LiPo, Bench PSU) and large dev boards connect via jumper wires.
 */
export function canAutoPlugIntoBreadboard(kind: CircuitComponent["kind"]): boolean {
  return ![
    "vsource",
    "battery_aa",
    "battery_lipo",
    "battery_9v",
    "mcu",
    "rpi_pico",
    "arduino_uno",
    "ground",
    "motor",
    "moisture",
  ].includes(kind);
}

/**
 * Snaps a dragged component's center (cx, cy) so its pins land DEAD-CENTER on breadboard holes
 * whenever it is dragged over the breadboard.
 */
export function snapComponentToBreadboard(
  comp: CircuitComponent,
  cx: number,
  cy: number
): { x: number; y: number } {
  if (!canAutoPlugIntoBreadboard(comp.kind) || comp.pins.length === 0) {
    return {
      x: Math.max(58, Math.min(762, Math.round(cx / 10) * 10)),
      y: Math.max(56, Math.min(355, Math.round(cy / 10) * 10)),
    };
  }

  const p0 = getPinOffset(comp, comp.pins[0]);
  const pinX = cx + p0.dx;
  const pinY = cy + p0.dy;

  const relX = pinX - BB_ORIGIN_X;
  const relY = pinY - BB_ORIGIN_Y;

  // Inside breadboard tie-point zone? Snap pin0 directly onto nearest hole!
  if (relX >= 18 && relX <= 482 && relY >= 12 && relY <= 264) {
    const col = Math.max(0, Math.min(BB_COLS - 1, Math.round((relX - BB_COL_START) / BB_COL_STEP)));
    const targetPinX = BB_ORIGIN_X + BB_COL_START + col * BB_COL_STEP;

    const allRowYs = [
      BB_RAIL_YS.RAIL_TOP_POS,
      BB_RAIL_YS.RAIL_TOP_NEG,
      ...BB_TOP_ROWS,
      ...BB_BOT_ROWS,
      BB_RAIL_YS.RAIL_BOT_POS,
      BB_RAIL_YS.RAIL_BOT_NEG,
    ];
    let bestRowY = allRowYs[0];
    let bestDist = Infinity;
    for (const ry of allRowYs) {
      const d = Math.abs(relY - ry);
      if (d < bestDist) {
        bestDist = d;
        bestRowY = ry;
      }
    }
    const targetPinY = BB_ORIGIN_Y + bestRowY;
    return {
      x: targetPinX - p0.dx,
      y: targetPinY - p0.dy,
    };
  }

  return {
    x: Math.max(58, Math.min(762, Math.round(cx / 10) * 10)),
    y: Math.max(56, Math.min(355, Math.round(cy / 10) * 10)),
  };
}
