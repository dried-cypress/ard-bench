"use client";

import React, { useMemo, useRef, useState } from "react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";

interface PinRef {
  compId: string;
  pin: string;
}

interface BreadboardCanvasProps {
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  selectedId: string | null;
  selectedWireId?: string | null;
  onSelectComponent: (id: string | null) => void;
  onSelectWire?: (id: string | null) => void;
  onMoveComponent?: (id: string, x: number, y: number) => void;
  onPlaceDropZone?: (id: string) => void;
  onConnectPins?: (from: PinRef, to: PinRef) => void;
  onToggleInteractive?: (id: string) => void;
  isSimulating: boolean;
  showCurrentFlow: boolean;
  showThermal: boolean;
  showVoltages: boolean;
  showProbes: boolean;
  kidsTheme?: boolean;
  wireMode?: boolean;
  activeWireColor?: string;
}

function getResistorBands(ohms: number): [string, string, string] {
  const colors = [
    "#1e293b",
    "#78350f",
    "#dc2626",
    "#f97316",
    "#eab308",
    "#16a34a",
    "#2563eb",
    "#7c3aed",
    "#64748b",
    "#f8fafc",
  ];
  const val = Math.max(10, Math.round(ohms));
  const digits = String(val);
  const d1 = Number(digits[0]) || 1;
  const d2 = Number(digits[1]) || 0;
  const mult = Math.min(6, Math.max(0, digits.length - 2));
  return [colors[d1], colors[d2], colors[mult]];
}

export function getBreadboardHoleCoords(pinId: string): { x: number; y: number } {
  const [strip, slotStr] = pinId.split("@");
  const slot = Number(slotStr ?? 0);
  const bx = 115;
  const by = 58;

  if (strip === "RAIL_TOP_POS") return { x: bx + 34 + slot * 20, y: by + 22 };
  if (strip === "RAIL_TOP_NEG") return { x: bx + 34 + slot * 20, y: by + 36 };
  if (strip === "RAIL_BOT_POS") return { x: bx + 34 + slot * 20, y: by + 240 };
  if (strip === "RAIL_BOT_NEG") return { x: bx + 34 + slot * 20, y: by + 254 };

  const match = strip.match(/^COL_(\d+)_(TOP|BOT)$/);
  if (match) {
    const col = Number(match[1]);
    const half = match[2];
    const rowY = half === "TOP" ? 58 + slot * 16 : 158 + slot * 16;
    return { x: bx + 34 + col * 20, y: by + rowY };
  }
  return { x: bx + 34, y: by + 22 };
}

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
      return { dx: -16 + idx * 16, dy: 30 };
    case "rgb_led":
      return { dx: -18 + idx * 12, dy: 24 };
    case "opamp":
      return idx < 2 ? { dx: -32, dy: -10 + idx * 20 } : { dx: 32, dy: 0 };
    case "potentiometer":
    case "oled":
    case "ultrasonic":
    case "servo":
      return { dx: -18 + idx * 18, dy: 32 };
    case "motor":
      return { dx: idx === 0 ? -32 : 32, dy: 0 };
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
      return { dx: idx === 0 ? -28 : 28, dy: 0 };
  }
}

function getProbeOffsetY(comp: CircuitComponent): number {
  switch (comp.kind) {
    case "mcu":
    case "rpi_pico":
    case "arduino_uno":
      return -78;
    case "battery_9v":
      return -64;
    case "battery_lipo":
      return -60;
    case "moisture":
      return -54;
    case "vsource":
    case "oled":
    case "seven_seg":
      return -44;
    default:
      return -38;
  }
}

function getPinBadgeColor(pin: string): { fill: string; stroke: string } {
  const upper = pin.toUpperCase();
  if (upper === "+" || upper === "VCC" || upper === "3V3" || upper === "5V" || upper === "A") {
    return { fill: "#ef4444", stroke: "#fecaca" };
  }
  if (upper === "-" || upper === "GND" || upper === "K") {
    return { fill: "#3b82f6", stroke: "#bfdbfe" };
  }
  return { fill: "#f59e0b", stroke: "#fef08a" };
}

export function BreadboardCanvas({
  components,
  wires,
  telemetry,
  env,
  selectedId,
  selectedWireId = null,
  onSelectComponent,
  onSelectWire,
  onMoveComponent,
  onPlaceDropZone,
  onConnectPins,
  onToggleInteractive,
  isSimulating,
  showCurrentFlow,
  showThermal,
  showVoltages,
  showProbes,
  kidsTheme = false,
  wireMode = false,
  activeWireColor = "#22d3ee",
}: BreadboardCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [snapGrid, setSnapGrid] = useState(true);
  const [dragging, setDragging] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [wireStart, setWireStart] = useState<PinRef | null>(null);
  const [mouseSvg, setMouseSvg] = useState<{ x: number; y: number } | null>(null);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);
  const [hoveredStrip, setHoveredStrip] = useState<string | null>(null);

  const compMap = useMemo(
    () => new Map(components.map((c) => [c.id, c])),
    [components]
  );

  const toSvgCoords = (clientX: number, clientY: number): { x: number; y: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const transformed = pt.matrixTransform(ctm.inverse());
    return { x: transformed.x, y: transformed.y };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pos = toSvgCoords(e.clientX, e.clientY);
    if (wireStart) setMouseSvg(pos);
    if (dragging && onMoveComponent) {
      let nx = pos.x - dragging.offsetX;
      let ny = pos.y - dragging.offsetY;
      if (snapGrid) {
        nx = Math.round(nx / 10) * 10;
        ny = Math.round(ny / 10) * 10;
      }
      nx = Math.max(58, Math.min(762, nx));
      ny = Math.max(56, Math.min(355, ny));
      onMoveComponent(dragging.id, nx, ny);
    }
  };

  const handlePointerUp = () => {
    if (dragging) setDragging(null);
  };

  const resolvePinPos = (compId: string, pin: string): { x: number; y: number } | null => {
    if (compId === "__breadboard__") return getBreadboardHoleCoords(pin);
    const c = compMap.get(compId);
    if (!c || c.placed === false) return null;
    const off = getPinOffset(c, pin);
    return { x: c.x + off.dx, y: c.y + off.dy };
  };

  const handlePinClick = (e: React.MouseEvent, compId: string, pin: string) => {
    e.stopPropagation();
    if (!onConnectPins) return;
    if (!wireStart) {
      setWireStart({ compId, pin });
      const pt = resolvePinPos(compId, pin);
      if (pt) setMouseSvg(pt);
      return;
    }
    if (wireStart.compId === compId && wireStart.pin === pin) {
      setWireStart(null);
      return;
    }
    onConnectPins(wireStart, { compId, pin });
    setWireStart(null);
  };

  const hottestComponent = useMemo(() => {
    let hottest: { comp: CircuitComponent; tempC: number; powerW: number; warn: boolean } | null =
      null;
    for (const c of components) {
      if (c.placed === false) continue;
      const st = telemetry.componentStats[c.id];
      if (!st) continue;
      if (!hottest || st.tempC > hottest.tempC) {
        hottest = { comp: c, tempC: st.tempC, powerW: st.powerW, warn: st.soaWarning };
      }
    }
    return hottest;
  }, [components, telemetry]);

  const hasLdr = components.some((c) => c.kind === "ldr");
  const isBeamBroken = env.beamBlocked || env.beamBlockPct >= 50;
  const handY = 58 + (env.beamBlocked ? 48 : (env.beamBlockPct / 100) * 52);

  const wireStartCoords = useMemo(() => {
    if (!wireStart) return null;
    return resolvePinPos(wireStart.compId, wireStart.pin);
  }, [wireStart, compMap]);

  return (
    <div
      className={`relative w-full h-full rounded-2xl border overflow-hidden select-none ${
        kidsTheme
          ? "bg-slate-50 border-slate-200 dot-grid-light"
          : "bg-[#0d1017] border-[#262c3a] dot-grid"
      }`}
    >
      {/* Top-Right Canvas Zoom & Grid Controls */}
      <div
        className={`absolute top-2.5 right-2.5 z-10 flex items-center gap-1 px-2 py-1 rounded-xl border text-[11px] font-mono backdrop-blur ${
          kidsTheme
            ? "bg-white/90 border-slate-200 text-slate-700"
            : "bg-[#111520]/90 border-[#262c3a] text-slate-300"
        }`}
      >
        <button
          onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
          className="px-1.5 py-0.5 rounded hover:bg-cyan-500/15 cursor-pointer"
          title="Zoom Out"
        >
          −
        </button>
        <button
          onClick={() => setZoom(1)}
          className="px-1.5 py-0.5 rounded hover:bg-cyan-500/15 cursor-pointer"
          title="Reset Zoom"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
          className="px-1.5 py-0.5 rounded hover:bg-cyan-500/15 cursor-pointer"
          title="Zoom In"
        >
          +
        </button>
        <span className="opacity-30">|</span>
        <button
          onClick={() => setSnapGrid((s) => !s)}
          className={`px-1.5 py-0.5 rounded cursor-pointer ${
            snapGrid ? "text-cyan-400 font-semibold" : "opacity-55"
          }`}
          title="Toggle Snap to Breadboard Grid"
        >
          Snap
        </button>
      </div>

      {/* Empty Blank Board Guide Overlay */}
      {components.length === 0 && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-[#111520]/90 border border-cyan-500/35 px-5 py-3.5 text-center backdrop-blur shadow-xl max-w-md space-y-1">
            <div className="text-sm font-semibold text-cyan-300">Clean Breadboard Ready</div>
            <p className="text-xs text-slate-300">
              Click any <strong>Battery</strong> (AA, CR2032, LiPo, 9V) and components on the left,
              then click any glowing <strong>+ / − terminal</strong> to connect wires!
            </p>
          </div>
        </div>
      )}

      {/* Helpful Micro-Tip */}
      <div className="absolute bottom-2 left-3 z-10 text-[10px] font-mono pointer-events-none text-slate-500">
        {wireStart
          ? `Wiring from ${
              wireStart.compId === "__breadboard__"
                ? `Breadboard ${wireStart.pin.split("@")[0]}`
                : `${wireStart.compId}:${wireStart.pin}`
            } — click destination pin or breadboard hole (Esc to cancel)`
          : wireMode
          ? "Wire Tool: Click any component pin OR breadboard hole/rail to draw a wire"
          : "Drag parts • Click any pin OR breadboard hole/rail to wire • Double-click switches to flip"}
      </div>

      {/* Thermal Scale Legend */}
      {showThermal && (
        <div className="absolute left-3 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-1.5 px-2 py-3 rounded-xl bg-[#111520]/90 border border-[#2a3142] backdrop-blur text-[10px] font-mono text-slate-300">
          <span className="text-[9px] text-slate-400">°C</span>
          <span>100°</span>
          <div
            className="w-3 h-36 rounded-full"
            style={{
              background:
                "linear-gradient(to top, #1e1b4b 0%, #581c87 30%, #db2777 55%, #f97316 80%, #fef08a 100%)",
            }}
          />
          <span>20°</span>
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox={`${410 - 410 / zoom} ${200 - 200 / zoom} ${820 / zoom} ${400 / zoom}`}
        className={`w-full h-full min-h-[350px] ${dragging ? "cursor-grabbing" : ""}`}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={() => {
          onSelectComponent(null);
          onSelectWire?.(null);
          if (wireStart) setWireStart(null);
        }}
      >
        <defs>
          <filter id="glowCyan" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glowThermal" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="14" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id="heatHot">
            <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
            <stop offset="32%" stopColor="#f97316" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#db2777" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#4c1d95" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="heatWarm">
            <stop offset="0%" stopColor="#f97316" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#9333ea" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0" />
          </radialGradient>
          <style>{`
            @keyframes flowAnim {
              to { stroke-dashoffset: -32; }
            }
            .current-stream {
              stroke-dasharray: 5 11;
              animation: flowAnim 0.85s linear infinite;
            }
            @keyframes pulseZone {
              0%, 100% { opacity: 0.95; }
              50% { opacity: 0.4; }
            }
            .drop-pulse {
              animation: pulseZone 1.4s ease-in-out infinite;
            }
            @keyframes spinMotor {
              to { transform: rotate(360deg); }
            }
            .motor-spin {
              transform-origin: 0px 0px;
              animation: spinMotor 0.7s linear infinite;
            }
          `}</style>
        </defs>

        {/* LAYER 1: Realistic Tactile Breadboard Base */}
        <g transform="translate(115, 58)">
          <rect
            width="500"
            height="276"
            rx="16"
            fill={showThermal ? "#161c33" : kidsTheme ? "#ffffff" : "#e7edf5"}
            stroke={showThermal ? "#334155" : kidsTheme ? "#cbd5e1" : "#94a3b8"}
            strokeWidth="2"
          />
          <line
            x1="22"
            y1="22"
            x2="478"
            y2="22"
            stroke={hoveredStrip === "RAIL_TOP_POS" ? "#22d3ee" : "#ef4444"}
            strokeWidth={hoveredStrip === "RAIL_TOP_POS" ? 4 : 2.5}
            opacity={showThermal ? 0.35 : 0.85}
          />
          <line
            x1="22"
            y1="36"
            x2="478"
            y2="36"
            stroke={hoveredStrip === "RAIL_TOP_NEG" ? "#22d3ee" : "#3b82f6"}
            strokeWidth={hoveredStrip === "RAIL_TOP_NEG" ? 4 : 2.5}
            opacity={showThermal ? 0.35 : 0.85}
          />
          <line
            x1="22"
            y1="240"
            x2="478"
            y2="240"
            stroke={hoveredStrip === "RAIL_BOT_POS" ? "#22d3ee" : "#ef4444"}
            strokeWidth={hoveredStrip === "RAIL_BOT_POS" ? 4 : 2.5}
            opacity={showThermal ? 0.35 : 0.85}
          />
          <line
            x1="22"
            y1="254"
            x2="478"
            y2="254"
            stroke={hoveredStrip === "RAIL_BOT_NEG" ? "#22d3ee" : "#3b82f6"}
            strokeWidth={hoveredStrip === "RAIL_BOT_NEG" ? 4 : 2.5}
            opacity={showThermal ? 0.35 : 0.85}
          />
          <rect x="22" y="131" width="456" height="14" rx="4" fill={showThermal ? "#0f172a" : "#cbd5e1"} />

          {/* Interactive Breadboard Power Rail Sockets (+ and −, top & bottom) */}
          {Array.from({ length: 22 }).map((_, col) => {
            const rails: { strip: string; ry: number; color: string }[] = [
              { strip: "RAIL_TOP_POS", ry: 22, color: "#ef4444" },
              { strip: "RAIL_TOP_NEG", ry: 36, color: "#3b82f6" },
              { strip: "RAIL_BOT_POS", ry: 240, color: "#ef4444" },
              { strip: "RAIL_BOT_NEG", ry: 254, color: "#3b82f6" },
            ];
            return rails.map((rl) => {
              const pinId = `${rl.strip}@${col}`;
              const isStripHot = hoveredStrip === rl.strip;
              return (
                <g
                  key={pinId}
                  transform={`translate(${34 + col * 20}, ${rl.ry})`}
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoveredStrip(rl.strip)}
                  onMouseLeave={() => setHoveredStrip(null)}
                  onClick={(e) => handlePinClick(e, "__breadboard__", pinId)}
                >
                  <circle r="7" fill="transparent" />
                  <circle
                    r={isStripHot ? 3.8 : 2.6}
                    fill={isStripHot ? "#10b981" : "#1e293b"}
                    stroke={isStripHot ? "#6ee7b7" : rl.color}
                    strokeWidth="1.2"
                  />
                </g>
              );
            });
          })}

          {["a", "b", "c", "d", "e"].map((ch, idx) => (
            <text key={ch} x="16" y={61 + idx * 16} fill={showThermal ? "#475569" : "#64748b"} fontSize="8.5" fontFamily="monospace">
              {ch}
            </text>
          ))}
          {["f", "g", "h", "i", "j"].map((ch, idx) => (
            <text key={ch} x="16" y={161 + idx * 16} fill={showThermal ? "#475569" : "#64748b"} fontSize="8.5" fontFamily="monospace">
              {ch}
            </text>
          ))}
          {[1, 5, 10, 15, 20].map((num) => (
            <text key={num} x={34 + (num - 1) * 20} y="50" textAnchor="middle" fill={showThermal ? "#475569" : "#64748b"} fontSize="8" fontFamily="monospace">
              {num}
            </text>
          ))}

          {/* Interactive Breadboard Column Tie-Points (5 connected holes per half-column, live green hover highlight!) */}
          {Array.from({ length: 22 }).map((_, col) =>
            [
              { half: "TOP" as const, ys: [58, 74, 90, 106, 122] },
              { half: "BOT" as const, ys: [158, 174, 190, 206, 222] },
            ].map(({ half, ys }) => {
              const stripId = `COL_${col}_${half}`;
              const isStripHot = hoveredStrip === stripId;
              return (
                <g key={stripId}>
                  {isStripHot && (
                    <rect
                      x={28 + col * 20}
                      y={ys[0] - 5}
                      width="12"
                      height={ys[4] - ys[0] + 10}
                      rx="5"
                      fill="#10b981"
                      fillOpacity="0.22"
                      stroke="#10b981"
                      strokeWidth="1.2"
                      style={{ pointerEvents: "none" }}
                    />
                  )}
                  {ys.map((ry, slotIdx) => {
                    const pinId = `${stripId}@${slotIdx}`;
                    return (
                      <g
                        key={pinId}
                        transform={`translate(${34 + col * 20}, ${ry})`}
                        className="cursor-crosshair"
                        onMouseEnter={() => setHoveredStrip(stripId)}
                        onMouseLeave={() => setHoveredStrip(null)}
                        onClick={(e) => handlePinClick(e, "__breadboard__", pinId)}
                      >
                        <circle r="6.5" fill="transparent" />
                        <rect
                          x="-2.4"
                          y="-2.4"
                          width="4.8"
                          height="4.8"
                          rx="1.2"
                          fill={isStripHot ? "#10b981" : showThermal ? "#334155" : "#475569"}
                          opacity={isStripHot ? 1 : showThermal ? 0.6 : 0.5}
                        />
                      </g>
                    );
                  })}
                </g>
              );
            })
          )}
          <text x="10" y="25" fill="#ef4444" fontSize="12" fontWeight="700">+</text>
          <text x="10" y="40" fill="#3b82f6" fontSize="12" fontWeight="700">−</text>
          <text x="10" y="244" fill="#ef4444" fontSize="12" fontWeight="700">+</text>
          <text x="10" y="258" fill="#3b82f6" fontSize="12" fontWeight="700">−</text>
        </g>

        {/* Laser Emitter & Sliding Hand */}
        {hasLdr && (
          <g>
            <g transform="translate(185, 113)">
              <rect width="38" height="34" rx="7" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
              <rect x="34" y="9" width="10" height="16" rx="2" fill="#dc2626" />
              <text x="19" y="50" textAnchor="middle" fill={kidsTheme ? "#334155" : "#94a3b8"} fontSize="10" fontWeight="700">
                LASER
              </text>
            </g>
            <line x1="230" y1="130" x2={isBeamBroken ? "280" : "326"} y2="130" stroke="#f43f5e" strokeWidth="4" filter="url(#glowCyan)" />
            {(env.beamBlocked || env.beamBlockPct > 5) && (
              <g transform={`translate(282, ${handY.toFixed(1)})`}>
                <rect x="-14" y="0" width="28" height="50" rx="10" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
                <text x="0" y="33" textAnchor="middle" fontSize="18">🖐️</text>
              </g>
            )}
          </g>
        )}

        {/* LAYER 2: Thermal Heatmap Layer */}
        {showThermal &&
          components.map((c) => {
            if (c.placed === false) return null;
            const st = telemetry.componentStats[c.id];
            if (!st || st.tempC < env.ambientTempC + 3) return null;
            const r = Math.min(115, 36 + st.thermalRatio * 70);
            return (
              <circle
                key={`heat-${c.id}`}
                cx={c.x}
                cy={c.y}
                r={r}
                fill={st.tempC > 60 ? "url(#heatHot)" : "url(#heatWarm)"}
                filter="url(#glowThermal)"
              />
            );
          })}

        {/* LAYER 3: Component Bodies (Rendered BEFORE Wires & Pins so wires/terminals are NEVER hidden behind batteries!) */}
        {components.map((c) => {
          const st = telemetry.componentStats[c.id];
          const isSelected = selectedId === c.id;

          if (c.optionalDropZone && c.placed === false) {
            return (
              <g
                key={c.id}
                transform={`translate(${c.x}, ${c.y})`}
                className="cursor-pointer drop-pulse"
                onClick={(e) => {
                  e.stopPropagation();
                  onPlaceDropZone?.(c.id);
                }}
              >
                <rect x="-36" y="-22" width="72" height="44" rx="10" fill="#10b981" fillOpacity="0.18" stroke="#10b981" strokeWidth="2.5" strokeDasharray="5 4" />
                <text x="0" y="4" textAnchor="middle" fill="#059669" fontSize="11" fontWeight="700">
                  + {c.label}
                </text>
              </g>
            );
          }

          return (
            <g
              key={c.id}
              transform={`translate(${c.x}, ${c.y})`}
              className={wireMode ? "cursor-crosshair" : "cursor-grab"}
              onPointerDown={(e) => {
                if (wireMode || !onMoveComponent) return;
                e.stopPropagation();
                const pos = toSvgCoords(e.clientX, e.clientY);
                setDragging({ id: c.id, offsetX: pos.x - c.x, offsetY: pos.y - c.y });
                onSelectWire?.(null);
                onSelectComponent(c.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                if (c.kind === "switch" || c.kind === "button") {
                  onToggleInteractive?.(c.id);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (wireMode && onConnectPins) {
                  handlePinClick(e, c.id, c.pins[0]);
                } else {
                  onSelectWire?.(null);
                  onSelectComponent(c.id);
                }
              }}
            >
              {c.highlightedByAi && (
                <rect x="-42" y="-34" width="84" height="68" rx="12" fill="#8b5cf6" fillOpacity="0.12" stroke="#a855f7" strokeWidth="2" strokeDasharray="4 3" />
              )}

              {isSelected && (
                <rect x="-48" y="-42" width="96" height="82" rx="14" fill="none" stroke="#22d3ee" strokeWidth="2.5" />
              )}

              {/* === BATTERIES & POWER (WITH CLEAR EXTERNAL LEADS & POLARITY) === */}
              {c.kind === "battery_aa" && (
                <g>
                  <line x1="-44" y1="0" x2="-30" y2="0" stroke="#3b82f6" strokeWidth="3.5" />
                  <line x1="30" y1="0" x2="44" y2="0" stroke="#ef4444" strokeWidth="3.5" />
                  <rect x="-32" y="-14" width="60" height="28" rx="5" fill="#18181b" stroke="#52525b" strokeWidth="1.5" />
                  <rect x="8" y="-14" width="20" height="28" rx="4" fill="#d97706" />
                  <rect x="28" y="-6" width="6" height="12" rx="1.5" fill="#cbd5e1" />
                  <text x="-8" y="4" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="700" fontFamily="monospace">
                    AA 1.5V
                  </text>
                  <text x="18" y="4" textAnchor="middle" fill="#0f172a" fontSize="10" fontWeight="900">+</text>
                </g>
              )}

              {c.kind === "battery_coin" && (
                <g>
                  <line x1="-32" y1="0" x2="-19" y2="0" stroke="#3b82f6" strokeWidth="3.5" />
                  <line x1="19" y1="0" x2="32" y2="0" stroke="#ef4444" strokeWidth="3.5" />
                  <circle cx="0" cy="0" r="20" fill="#cbd5e1" stroke="#64748b" strokeWidth="2.2" />
                  <circle cx="0" cy="0" r="15" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
                  <text x="0" y="-2" textAnchor="middle" fill="#334155" fontSize="7.5" fontWeight="700" fontFamily="monospace">CR2032</text>
                  <text x="0" y="9" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="800">3V +</text>
                </g>
              )}

              {c.kind === "battery_lipo" && (
                <g>
                  {/* External Red (+) & Blue/Black (−) JST Leads */}
                  <path d="M -10 -24 C -10 -32, -18 -30, -18 -38" fill="none" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
                  <path d="M 10 -24 C 10 -32, 18 -30, 18 -38" fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" />
                  <rect x="-24" y="-24" width="48" height="48" rx="6" fill="#cbd5e1" stroke="#64748b" strokeWidth="1.8" />
                  <rect x="-24" y="-24" width="48" height="9" rx="3" fill="#eab308" opacity="0.85" />
                  <text x="0" y="2" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="800" fontFamily="monospace">LiPo 3.7V</text>
                  <text x="0" y="14" textAnchor="middle" fill="#475569" fontSize="7.5" fontFamily="monospace">2000mAh</text>
                </g>
              )}

              {c.kind === "battery_9v" && (
                <g>
                  {/* External Red (+) & Blue/Black (−) Snap-Clip Wire Leads */}
                  <path d="M -10 -30 C -10 -36, -18 -35, -18 -42" fill="none" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
                  <path d="M 10 -30 C 10 -36, 18 -35, 18 -42" fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" />
                  <rect x="-22" y="-26" width="44" height="54" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="1.8" />
                  <rect x="-22" y="-26" width="44" height="17" rx="5" fill="#ca8a04" />
                  <circle cx="-10" cy="-30" r="4.5" fill="#cbd5e1" stroke="#475569" />
                  <rect x="6" y="-34" width="9" height="8" rx="2" fill="#94a3b8" stroke="#475569" />
                  <text x="0" y="10" textAnchor="middle" fill="#fef08a" fontSize="12" fontWeight="800" fontFamily="monospace">9V</text>
                  <text x="0" y="21" textAnchor="middle" fill="#94a3b8" fontSize="7" fontFamily="monospace">ALKALINE</text>
                </g>
              )}

              {c.kind === "vsource" && (
                <g>
                  <line x1="-44" y1="0" x2="-34" y2="0" stroke="#ef4444" strokeWidth="3.5" />
                  <line x1="34" y1="0" x2="44" y2="0" stroke="#3b82f6" strokeWidth="3.5" />
                  <rect x="-34" y="-26" width="68" height="52" rx="10" fill="#1e293b" stroke="#22d3ee" strokeWidth="2" />
                  <text x="0" y="-4" textAnchor="middle" fill="#22d3ee" fontSize="12" fontWeight="700" fontFamily="monospace">
                    {c.value.toFixed(1)}V
                  </text>
                  <text x="0" y="14" textAnchor="middle" fill="#94a3b8" fontSize="9">
                    BENCH PSU
                  </text>
                </g>
              )}

              {/* === PASSIVES & SWITCHES === */}
              {c.kind === "resistor" &&
                (() => {
                  const [b1, b2, b3] = getResistorBands(c.value);
                  return (
                    <g>
                      <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="3" />
                      <rect x="-18" y="-8" width="36" height="16" rx="6" fill="#e6cfa5" stroke="#92400e" strokeWidth="1.2" />
                      <rect x="-11" y="-8" width="4" height="16" fill={b1} />
                      <rect x="-3" y="-8" width="4" height="16" fill={b2} />
                      <rect x="5" y="-8" width="4" height="16" fill={b3} />
                      <rect x="12" y="-8" width="2.5" height="16" fill="#eab308" />
                    </g>
                  );
                })()}

              {c.kind === "capacitor" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="-13" y="-18" width="26" height="36" rx="7" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.5" />
                  <rect x="5" y="-18" width="5" height="36" fill="#dbeafe" opacity="0.6" />
                  <text x="-2" y="4" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontFamily="monospace">
                    {c.value}µ
                  </text>
                </g>
              )}

              {c.kind === "inductor" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <circle cx="0" cy="0" r="22" fill="#334155" stroke="#b45309" strokeWidth="5" strokeDasharray="5 3" />
                  <circle cx="0" cy="0" r="10" fill={showThermal ? "#161c33" : "#0f172a"} />
                </g>
              )}

              {c.kind === "switch" &&
                (() => {
                  const closed = c.params?.closed !== false;
                  return (
                    <g>
                      <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                      <rect x="-24" y="-14" width="48" height="28" rx="8" fill="#1e293b" stroke={closed ? "#10b981" : "#64748b"} strokeWidth="2" />
                      <rect x="-16" y="-6" width="32" height="12" rx="6" fill="#0f172a" />
                      <rect x={closed ? "0" : "-15"} y="-7" width="15" height="14" rx="4" fill={closed ? "#10b981" : "#94a3b8"} />
                    </g>
                  );
                })()}

              {c.kind === "button" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="-22" y="-18" width="44" height="36" rx="8" fill="#1e293b" stroke="#eab308" strokeWidth="2" />
                  <circle cx="0" cy="0" r="11" fill={c.params?.pressed || env.activePianoKey !== null ? "#22d3ee" : "#f59e0b"} stroke="#fef08a" strokeWidth="2" />
                </g>
              )}

              {c.kind === "potentiometer" && (
                <g>
                  <line x1="-18" y1="20" x2="-18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="0" y1="20" x2="0" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="18" y1="20" x2="18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <rect x="-20" y="-20" width="40" height="40" rx="8" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" />
                  <circle cx="0" cy="0" r="14" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
                  <line
                    x1="0"
                    y1="0"
                    x2={Math.cos((((c.params?.wiperPct ?? 50) / 100) * 260 - 220) * (Math.PI / 180)) * 11}
                    y2={Math.sin((((c.params?.wiperPct ?? 50) / 100) * 260 - 220) * (Math.PI / 180)) * 11}
                    stroke="#0f172a"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* === SEMICONDUCTORS & ICS === */}
              {c.kind === "diode" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="-15" y="-7" width="30" height="14" rx="3" fill="#18181b" stroke="#52525b" strokeWidth="1.2" />
                  <rect x="6" y="-7" width="4" height="14" fill="#e2e8f0" />
                </g>
              )}

              {c.kind === "mosfet" && (
                <g>
                  <rect x="-18" y="-28" width="36" height="16" rx="2" fill="#94a3b8" stroke="#64748b" />
                  <circle cx="0" cy="-20" r="4" fill="#1e293b" />
                  <rect x="-18" y="-12" width="36" height="28" rx="3" fill="#1e293b" stroke={st?.soaWarning ? "#f59e0b" : "#475569"} strokeWidth="1.8" />
                  <text x="0" y="6" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">MOS</text>
                  <line x1="-16" y1="16" x2="-16" y2="30" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="0" y1="16" x2="0" y2="30" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="16" y1="16" x2="16" y2="30" stroke="#cbd5e1" strokeWidth="2.5" />
                </g>
              )}

              {c.kind === "bjt" && (
                <g>
                  <path d="M -16 10 A 16 16 0 1 1 16 10 Z" fill="#18181b" stroke="#64748b" strokeWidth="1.8" />
                  <text x="0" y="3" textAnchor="middle" fill="#cbd5e1" fontSize="7.5" fontFamily="monospace">NPN</text>
                  <line x1="-16" y1="10" x2="-16" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                  <line x1="0" y1="10" x2="0" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                  <line x1="16" y1="10" x2="16" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                </g>
              )}

              {c.kind === "opamp" && (
                <g>
                  <line x1="-32" y1="-10" x2="-26" y2="-10" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="-32" y1="10" x2="-26" y2="10" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="26" y1="0" x2="32" y2="0" stroke="#cbd5e1" strokeWidth="2.5" />
                  <rect x="-26" y="-18" width="52" height="36" rx="4" fill="#18181b" stroke="#475569" strokeWidth="1.8" />
                  <path d="M -26 -5 A 5 5 0 0 1 -26 5" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
                  <text x="0" y="3" textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontFamily="monospace">LM358</text>
                </g>
              )}

              {(c.kind === "mcu" || c.kind === "rpi_pico" || c.kind === "arduino_uno") && (() => {
                const isPi = c.kind === "rpi_pico";
                const isUno = c.kind === "arduino_uno";
                const boardFill = isPi ? "#065f46" : isUno ? "#0e7490" : kidsTheme ? "#0f766e" : "#181d27";
                const boardStroke = isPi ? "#10b981" : isUno ? "#22d3ee" : kidsTheme ? "#14b8a6" : "#475569";
                const half = Math.ceil(c.pins.length / 2);
                return (
                  <g>
                    <rect x="-44" y="-62" width="88" height="124" rx="10" fill={boardFill} stroke={boardStroke} strokeWidth="2.2" />
                    {/* USB Port at Top or Bottom */}
                    <rect x="-14" y={isPi ? -68 : 48} width="28" height="16" rx="3" fill="#cbd5e1" stroke="#64748b" />
                    {/* Main Chip Silicon */}
                    <rect x="-24" y="-22" width="48" height="40" rx="5" fill={isPi ? "#0f172a" : "#cbd5e1"} stroke="#64748b" />
                    <text x="0" y="-4" textAnchor="middle" fill={isPi ? "#34d399" : "#0f172a"} fontSize="8.5" fontWeight="800" fontFamily="monospace">
                      {isPi ? "RP2040" : isUno ? "ATmega" : "ESP32"}
                    </text>
                    <text x="0" y="9" textAnchor="middle" fill={isPi ? "#a7f3d0" : "#334155"} fontSize="7" fontFamily="monospace">
                      {isPi ? "Pi Pico" : isUno ? "UNO 5V" : "S3 Core"}
                    </text>
                    {/* Power Status LED */}
                    <circle cx="0" cy="34" r="4.5" fill={isSimulating ? "#22d3ee" : "#475569"} filter={isSimulating ? "url(#glowCyan)" : undefined} />
                    {/* Clear Pin Labels on Left & Right Headers */}
                    {c.pins.map((p, i) => {
                      const off = getPinOffset(c, p);
                      const isLeft = off.dx < 0;
                      const showLabel = c.pins.length <= 4 || i < half || i >= half;
                      return (
                        showLabel && (
                          <text
                            key={p}
                            x={isLeft ? -38 : 38}
                            y={off.dy + 3}
                            textAnchor={isLeft ? "start" : "end"}
                            fill="#f1f5f9"
                            fontSize="7.5"
                            fontWeight="600"
                            fontFamily="monospace"
                          >
                            {p}
                          </text>
                        )
                      );
                    })}
                  </g>
                );
              })()}

              {/* === SENSORS === */}
              {c.kind === "ldr" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <circle cx="0" cy="0" r="16" fill="#fef3c7" stroke="#d97706" strokeWidth="2.2" />
                  <path d="M -8 -4 Q 0 -9, 8 -4 Q 0 1, -8 5 Q 0 9, 8 5" fill="none" stroke="#b45309" strokeWidth="2" />
                </g>
              )}

              {c.kind === "temp_sensor" && (
                <g>
                  <path d="M -16 10 A 16 16 0 1 1 16 10 Z" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.8" />
                  <text x="0" y="3" textAnchor="middle" fill="#fde047" fontSize="7" fontFamily="monospace">TMP36</text>
                  <line x1="-16" y1="10" x2="-16" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                  <line x1="0" y1="10" x2="0" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                  <line x1="16" y1="10" x2="16" y2="30" stroke="#cbd5e1" strokeWidth="2" />
                </g>
              )}

              {c.kind === "ultrasonic" && (
                <g>
                  <line x1="-18" y1="18" x2="-18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="0" y1="18" x2="0" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="18" y1="18" x2="18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <rect x="-32" y="-18" width="64" height="36" rx="6" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.6" />
                  <circle cx="-15" cy="0" r="11" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
                  <circle cx="15" cy="0" r="11" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
                  <circle cx="-15" cy="0" r="5" fill="#334155" />
                  <circle cx="15" cy="0" r="5" fill="#334155" />
                </g>
              )}

              {c.kind === "moisture" && (
                <g>
                  <line x1="-10" y1="-34" x2="-10" y2="-26" stroke="#ef4444" strokeWidth="3" />
                  <line x1="10" y1="-34" x2="10" y2="-26" stroke="#eab308" strokeWidth="3" />
                  <rect x="-18" y="-26" width="36" height="22" rx="4" fill="#1e293b" stroke="#64748b" />
                  <rect x="-12" y="-4" width="8" height="32" rx="3" fill="#cbd5e1" />
                  <rect x="4" y="-4" width="8" height="32" rx="3" fill="#cbd5e1" />
                </g>
              )}

              {/* === OUTPUTS & DISPLAYS === */}
              {c.kind === "led" &&
                (() => {
                  const colorHex =
                    c.params?.ledColor === "rose"
                      ? "#f43f5e"
                      : c.params?.ledColor === "amber"
                      ? "#f59e0b"
                      : c.params?.ledColor === "cyan"
                      ? "#22d3ee"
                      : c.params?.ledColor === "violet"
                      ? "#a855f7"
                      : "#10b981";
                  const intensity = isSimulating ? st?.litIntensity ?? 0 : 0.1;
                  return (
                    <g>
                      <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                      {intensity > 0.2 && (
                        <circle cx="0" cy="-4" r={16 + intensity * 12} fill={colorHex} opacity={intensity * 0.48} filter="url(#glowCyan)" />
                      )}
                      <circle cx="0" cy="-4" r="12" fill={colorHex} opacity={0.25 + intensity * 0.75} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.5" />
                      <circle cx="-4" cy="-8" r="3" fill="#ffffff" opacity="0.65" />
                    </g>
                  );
                })()}

              {c.kind === "rgb_led" && (
                <g>
                  {isSimulating && (st?.litIntensity ?? 0) > 0.1 && (
                    <circle cx="0" cy="-4" r="24" fill="#a855f7" opacity="0.38" filter="url(#glowCyan)" />
                  )}
                  <circle cx="0" cy="-4" r="13" fill="#e2e8f0" stroke="#a855f7" strokeWidth="2" />
                  <circle cx="-4" cy="-6" r="3.5" fill="#f43f5e" />
                  <circle cx="4" cy="-6" r="3.5" fill="#10b981" />
                  <circle cx="0" cy="1" r="3.5" fill="#38bdf8" />
                </g>
              )}

              {c.kind === "oled" && (
                <g>
                  <line x1="-18" y1="24" x2="-18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="0" y1="24" x2="0" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="18" y1="24" x2="18" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
                  <rect x="-36" y="-28" width="72" height="54" rx="7" fill="#1d4ed8" stroke="#3b82f6" strokeWidth="1.5" />
                  <rect x="-30" y="-21" width="60" height="40" rx="3" fill="#020617" />
                  {isSimulating && (st?.litIntensity ?? 1) > 0.2 ? (
                    <>
                      <path d="M -24 6 Q -18 -10, -12 6 T 0 6 T 12 6 T 24 6" fill="none" stroke="#22d3ee" strokeWidth="2" />
                      <text x="0" y="-10" textAnchor="middle" fill="#67e8f9" fontSize="7.5" fontFamily="monospace">
                        {telemetry.supplyVoltageV.toFixed(1)}V • {env.ambientTempC.toFixed(0)}°C
                      </text>
                    </>
                  ) : (
                    <text x="0" y="3" textAnchor="middle" fill="#475569" fontSize="8" fontFamily="monospace">OLED OFF</text>
                  )}
                </g>
              )}

              {c.kind === "seven_seg" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="-22" y="-28" width="44" height="56" rx="6" fill="#0f172a" stroke="#475569" strokeWidth="2" />
                  <text
                    x="0"
                    y="12"
                    textAnchor="middle"
                    fill={isSimulating && (st?.litIntensity ?? 0) > 0.2 ? "#f43f5e" : "#334155"}
                    fontSize="30"
                    fontWeight="800"
                    fontFamily="monospace"
                    filter={isSimulating && (st?.litIntensity ?? 0) > 0.2 ? "url(#glowCyan)" : undefined}
                  >
                    {Math.min(9, Math.max(0, Math.round(telemetry.supplyVoltageV)))}
                  </text>
                </g>
              )}

              {c.kind === "motor" && (
                <g>
                  <line x1="-32" y1="0" x2="32" y2="0" stroke="#94a3b8" strokeWidth="3" />
                  <circle cx="0" cy="0" r="24" fill="#64748b" stroke="#cbd5e1" strokeWidth="2" />
                  <g className={isSimulating && (st?.litIntensity ?? 0) > 0.1 ? "motor-spin" : ""}>
                    <line x1="-14" y1="0" x2="14" y2="0" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
                    <line x1="0" y1="-14" x2="0" y2="14" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
                  </g>
                  <circle cx="0" cy="0" r="5" fill="#0f172a" />
                </g>
              )}

              {c.kind === "servo" &&
                (() => {
                  const angle = st?.servoAngleDeg ?? 90;
                  return (
                    <g>
                      <line x1="-18" y1="18" x2="-18" y2="32" stroke="#ef4444" strokeWidth="2.5" />
                      <line x1="0" y1="18" x2="0" y2="32" stroke="#f59e0b" strokeWidth="2.5" />
                      <line x1="18" y1="18" x2="18" y2="32" stroke="#3b82f6" strokeWidth="2.5" />
                      <rect x="-26" y="-18" width="52" height="36" rx="5" fill="#2563eb" stroke="#93c5fd" strokeWidth="1.6" />
                      <g transform={`translate(8, 0) rotate(${angle - 90})`}>
                        <rect x="-4" y="-24" width="8" height="28" rx="4" fill="#f8fafc" stroke="#94a3b8" />
                        <circle cx="0" cy="0" r="5" fill="#cbd5e1" />
                      </g>
                    </g>
                  );
                })()}

              {c.kind === "buzzer" && (
                <g>
                  <line x1="-30" y1="0" x2="30" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  {isSimulating && (st?.litIntensity ?? 0) > 0.5 && (
                    <circle cx="0" cy="0" r="29" fill="none" stroke="#22d3ee" strokeWidth="2.5" opacity="0.75" />
                  )}
                  <circle cx="0" cy="0" r="20" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
                  <circle cx="0" cy="0" r="6" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
                </g>
              )}

              {c.kind === "ground" && (
                <g>
                  <line x1="0" y1="-16" x2="0" y2="0" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-14" y1="0" x2="14" y2="0" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-9" y1="6" x2="9" y2="6" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-4" y1="12" x2="4" y2="12" stroke="#64748b" strokeWidth="2.5" />
                </g>
              )}

              {/* Component Label */}
              <text
                x="0"
                y={c.kind === "mcu" || c.kind === "rpi_pico" || c.kind === "arduino_uno" ? 78 : 44}
                textAnchor="middle"
                fill={kidsTheme ? "#334155" : "#cbd5e1"}
                fontSize="10.5"
                fontWeight="600"
              >
                {c.label}
              </text>
            </g>
          );
        })}

        {/* LAYER 4: Curved Color-Coded Jumper Wires (Supports both components and breadboard rails/holes!) */}
        {wires.map((w) => {
          const p1 = resolvePinPos(w.fromComp, w.fromPin);
          const p2 = resolvePinPos(w.toComp, w.toPin);
          if (!p1 || !p2) return null;

          const x1 = p1.x;
          const y1 = p1.y;
          const x2 = p2.x;
          const y2 = p2.y;

          const midX = (x1 + x2) / 2;
          const curveLift = Math.abs(x2 - x1) > 120 ? -34 : -16;
          const pathD = `M ${x1} ${y1} Q ${midX} ${(y1 + y2) / 2 + curveLift}, ${x2} ${y2}`;

          const wc = telemetry.wireCurrents[w.id];
          const hasFlow = isSimulating && showCurrentFlow && (wc?.currentA ?? 0) > 0.002;
          const isWireSelected = selectedWireId === w.id;

          return (
            <g
              key={w.id}
              className="cursor-pointer"
              onClick={(e) => {
                e.stopPropagation();
                onSelectComponent(null);
                onSelectWire?.(w.id);
              }}
            >
              <path d={pathD} fill="none" stroke="transparent" strokeWidth="14" />
              {(w.highlightedByAi || isWireSelected) && (
                <path
                  d={pathD}
                  fill="none"
                  stroke={isWireSelected ? "#22d3ee" : "#a855f7"}
                  strokeWidth="8.5"
                  strokeLinecap="round"
                  opacity="0.45"
                />
              )}
              <path
                d={pathD}
                fill="none"
                stroke={showThermal ? "#6366f1" : w.color}
                strokeWidth={isWireSelected ? 4.5 : 3.5}
                strokeLinecap="round"
                opacity={showThermal ? 0.65 : 0.94}
              />
              {hasFlow && (
                <path
                  d={pathD}
                  fill="none"
                  stroke="#67e8f9"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  className="current-stream"
                  filter="url(#glowCyan)"
                />
              )}
            </g>
          );
        })}

        {/* Rubber-Band Wire Preview */}
        {wireStartCoords && mouseSvg && (
          <path
            d={`M ${wireStartCoords.x} ${wireStartCoords.y} Q ${(wireStartCoords.x + mouseSvg.x) / 2} ${
              (wireStartCoords.y + mouseSvg.y) / 2 - 20
            }, ${mouseSvg.x} ${mouseSvg.y}`}
            fill="none"
            stroke={activeWireColor}
            strokeWidth="3"
            strokeDasharray="6 4"
            strokeLinecap="round"
            style={{ pointerEvents: "none" }}
          />
        )}

        {/* LAYER 5: Always-On-Top Interactive Terminal Pads (NEVER buried behind batteries, wires, or probes!) */}
        {onConnectPins &&
          components.map((c) => {
            if (c.placed === false) return null;
            const isSelected = selectedId === c.id;
            const isPowerPart =
              c.kind === "vsource" ||
              c.kind === "battery_aa" ||
              c.kind === "battery_coin" ||
              c.kind === "battery_lipo" ||
              c.kind === "battery_9v";
            const isBoardPart =
              c.kind === "mcu" || c.kind === "rpi_pico" || c.kind === "arduino_uno";

            return (
              <g key={`pins-${c.id}`} transform={`translate(${c.x}, ${c.y})`}>
                {c.pins.map((p) => {
                  const off = getPinOffset(c, p);
                  const pk = `${c.id}:${p}`;
                  const isActiveStart = wireStart?.compId === c.id && wireStart?.pin === p;
                  const isHovered = hoveredPin === pk;
                  const colors = getPinBadgeColor(p);
                  const r = isActiveStart
                    ? 8.5
                    : isHovered
                    ? 8
                    : isPowerPart || isBoardPart || wireMode || isSelected
                    ? 6.2
                    : 5;

                  return (
                    <g
                      key={pk}
                      transform={`translate(${off.dx}, ${off.dy})`}
                      className="cursor-crosshair"
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseEnter={() => setHoveredPin(pk)}
                      onMouseLeave={() => setHoveredPin(null)}
                      onClick={(e) => handlePinClick(e, c.id, p)}
                    >
                      {/* Invisible generous click hitbox */}
                      <circle r="11" fill="transparent" />
                      {/* Visible terminal ring */}
                      <circle
                        r={r}
                        fill={isActiveStart ? "#22d3ee" : colors.fill}
                        stroke={isHovered || isActiveStart ? "#ffffff" : colors.stroke}
                        strokeWidth={isHovered || isActiveStart ? 2.2 : 1.5}
                      />
                      {/* Permanent crisp + / - glyph on battery & power terminals */}
                      {(isPowerPart || p === "+" || p === "-") && (
                        <text
                          x="0"
                          y="3"
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="8.5"
                          fontWeight="900"
                          style={{ pointerEvents: "none" }}
                        >
                          {p === "-" ? "−" : p}
                        </text>
                      )}
                      {isHovered && (
                        <g transform="translate(0, -16)" style={{ pointerEvents: "none" }}>
                          <rect x="-20" y="-8" width="40" height="15" rx="4" fill="#020617" stroke="#22d3ee" strokeWidth="1" />
                          <text x="0" y="2.5" textAnchor="middle" fill="#67e8f9" fontSize="8.5" fontFamily="monospace" fontWeight="700">
                            {p}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

        {/* LAYER 6: Non-Blocking Floating Voltage / Current Probe Pills (Safely offset above terminals!) */}
        {(showProbes || showVoltages) &&
          components.map((c) => {
            if (c.placed === false || c.kind === "ground") return null;
            const st = telemetry.componentStats[c.id];
            if (!st) return null;
            const probeY = getProbeOffsetY(c);
            return (
              <g
                key={`probe-${c.id}`}
                transform={`translate(${c.x}, ${c.y + probeY})`}
                style={{ pointerEvents: "none" }}
              >
                <rect
                  x="-46"
                  y="-11"
                  width="92"
                  height="19"
                  rx="6"
                  fill="#0f172a"
                  fillOpacity="0.9"
                  stroke={st.soaWarning ? "#f59e0b" : "#22d3ee"}
                  strokeWidth="1.1"
                />
                <text
                  x="0"
                  y="1.5"
                  textAnchor="middle"
                  fill={st.soaWarning ? "#fbbf24" : "#67e8f9"}
                  fontSize="9"
                  fontFamily="monospace"
                  fontWeight="700"
                >
                  {showVoltages
                    ? `${st.nodeVPos.toFixed(2)} V`
                    : ["mcu", "buzzer", "switch", "servo", "temp_sensor", "ultrasonic"].includes(c.kind)
                    ? st.stateLabel
                    : `${(st.currentA * 1000).toFixed(1)} mA`}
                </text>
              </g>
            );
          })}

        {/* Thermal SOA Callout Card */}
        {showThermal && hottestComponent && (
          <g
            transform={`translate(${Math.min(545, hottestComponent.comp.x + 36)}, ${Math.max(
              24,
              hottestComponent.comp.y - 64
            )})`}
            style={{ pointerEvents: "none" }}
          >
            <rect width="228" height="68" rx="10" fill="#111827" fillOpacity="0.94" stroke={hottestComponent.warn ? "#f59e0b" : "#38bdf8"} strokeWidth="1.8" />
            <text x="12" y="21" fill="#f8fafc" fontSize="11.5" fontWeight="700">
              {hottestComponent.comp.label} — {hottestComponent.tempC.toFixed(1)} °C
            </text>
            <text x="12" y="38" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
              Power: {hottestComponent.powerW.toFixed(2)} W
            </text>
            <text x="12" y="55" fill={hottestComponent.warn ? "#fbbf24" : "#34d399"} fontSize="10" fontWeight="600">
              {hottestComponent.warn ? "⚠ Approaching Thermal SOA Limit" : "✓ Within Safe Operating Area"}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
