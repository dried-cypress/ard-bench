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

export function getPinOffset(comp: CircuitComponent, pin: string): { dx: number; dy: number } {
  const idx = Math.max(0, comp.pins.indexOf(pin));
  if (comp.kind === "mcu") {
    return { dx: -44, dy: -36 + idx * 24 };
  }
  if (comp.kind === "mosfet") {
    return { dx: -16 + idx * 16, dy: 26 };
  }
  if (comp.kind === "potentiometer") {
    return { dx: -18 + idx * 18, dy: 28 };
  }
  if (comp.kind === "ground") {
    return { dx: 0, dy: -14 };
  }
  if (comp.kind === "oled") {
    return { dx: -20 + idx * 20, dy: 28 };
  }
  return { dx: idx === 0 ? -24 : 24, dy: 0 };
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
  const [dragging, setDragging] = useState<{ id: string; offsetX: number; offsetY: number } | null>(
    null
  );
  const [wireStart, setWireStart] = useState<PinRef | null>(null);
  const [mouseSvg, setMouseSvg] = useState<{ x: number; y: number } | null>(null);
  const [hoveredPin, setHoveredPin] = useState<string | null>(null);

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
      nx = Math.max(52, Math.min(768, nx));
      ny = Math.max(46, Math.min(358, ny));
      onMoveComponent(dragging.id, nx, ny);
    }
  };

  const handlePointerUp = () => {
    if (dragging) setDragging(null);
  };

  const handlePinClick = (e: React.MouseEvent, compId: string, pin: string) => {
    e.stopPropagation();
    if (!onConnectPins) return;
    if (!wireStart) {
      setWireStart({ compId, pin });
      const c = compMap.get(compId);
      if (c) {
        const off = getPinOffset(c, pin);
        setMouseSvg({ x: c.x + off.dx, y: c.y + off.dy });
      }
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

  // Rubber-band start coordinates
  const wireStartCoords = useMemo(() => {
    if (!wireStart) return null;
    const c = compMap.get(wireStart.compId);
    if (!c) return null;
    const off = getPinOffset(c, wireStart.pin);
    return { x: c.x + off.dx, y: c.y + off.dy };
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

      {/* Helpful Micro-Tip */}
      <div
        className={`absolute bottom-2 left-3 z-10 text-[10px] font-mono pointer-events-none ${
          kidsTheme ? "text-slate-500" : "text-slate-500"
        }`}
      >
        {wireStart
          ? `Wiring from ${wireStart.compId}:${wireStart.pin} — click destination pin (Esc to cancel)`
          : wireMode
          ? "Wire Tool: Click any glowing pin dot to start a jumper wire"
          : "Drag parts to move • Click pin dot to wire • Click wire to inspect/delete"}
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

        {/* Realistic Tactile Breadboard Base with Row/Column Coordinates */}
        <g transform="translate(115, 58)">
          <rect
            width="500"
            height="276"
            rx="16"
            fill={showThermal ? "#161c33" : kidsTheme ? "#ffffff" : "#e7edf5"}
            stroke={showThermal ? "#334155" : kidsTheme ? "#cbd5e1" : "#94a3b8"}
            strokeWidth="2"
          />
          <line x1="22" y1="22" x2="478" y2="22" stroke="#ef4444" strokeWidth="2.5" opacity={showThermal ? 0.35 : 0.75} />
          <line x1="22" y1="36" x2="478" y2="36" stroke="#3b82f6" strokeWidth="2.5" opacity={showThermal ? 0.35 : 0.75} />
          <line x1="22" y1="240" x2="478" y2="240" stroke="#ef4444" strokeWidth="2.5" opacity={showThermal ? 0.35 : 0.75} />
          <line x1="22" y1="254" x2="478" y2="254" stroke="#3b82f6" strokeWidth="2.5" opacity={showThermal ? 0.35 : 0.75} />

          {/* Center IC trench */}
          <rect x="22" y="131" width="456" height="14" rx="4" fill={showThermal ? "#0f172a" : "#cbd5e1"} />

          {/* Row letters a-e / f-j */}
          {["a", "b", "c", "d", "e"].map((ch, idx) => (
            <text
              key={ch}
              x="16"
              y={61 + idx * 16}
              fill={showThermal ? "#475569" : "#64748b"}
              fontSize="8.5"
              fontFamily="monospace"
            >
              {ch}
            </text>
          ))}
          {["f", "g", "h", "i", "j"].map((ch, idx) => (
            <text
              key={ch}
              x="16"
              y={161 + idx * 16}
              fill={showThermal ? "#475569" : "#64748b"}
              fontSize="8.5"
              fontFamily="monospace"
            >
              {ch}
            </text>
          ))}

          {/* Column numbers (every 5 columns) */}
          {[1, 5, 10, 15, 20].map((num) => (
            <text
              key={num}
              x={34 + (num - 1) * 20}
              y="50"
              textAnchor="middle"
              fill={showThermal ? "#475569" : "#64748b"}
              fontSize="8"
              fontFamily="monospace"
            >
              {num}
            </text>
          ))}

          {/* Breadboard Tie-Point Grid Dots */}
          {Array.from({ length: 22 }).map((_, col) =>
            [56, 72, 88, 104, 120, 156, 172, 188, 204, 220].map((ry) => (
              <rect
                key={`${col}-${ry}`}
                x={32 + col * 20}
                y={ry}
                width="4"
                height="4"
                rx="1"
                fill={showThermal ? "#334155" : "#475569"}
                opacity={showThermal ? 0.6 : 0.45}
              />
            ))
          )}

          <text x="10" y="25" fill="#ef4444" fontSize="12" fontWeight="700">+</text>
          <text x="10" y="40" fill="#3b82f6" fontSize="12" fontWeight="700">−</text>
          <text x="10" y="244" fill="#ef4444" fontSize="12" fontWeight="700">+</text>
          <text x="10" y="258" fill="#3b82f6" fontSize="12" fontWeight="700">−</text>
        </g>

        {/* Playful Laser Emitter & Continuous Sliding Hand when LDR is present */}
        {hasLdr && (
          <g>
            <g transform="translate(185, 113)">
              <rect width="38" height="34" rx="7" fill="#1e293b" stroke="#64748b" strokeWidth="1.5" />
              <rect x="34" y="9" width="10" height="16" rx="2" fill="#dc2626" />
              <text x="19" y="50" textAnchor="middle" fill={kidsTheme ? "#334155" : "#94a3b8"} fontSize="10" fontWeight="700">
                LASER
              </text>
            </g>
            <line
              x1="230"
              y1="130"
              x2={isBeamBroken ? "280" : "326"}
              y2="130"
              stroke="#f43f5e"
              strokeWidth="4"
              filter="url(#glowCyan)"
            />
            {(env.beamBlocked || env.beamBlockPct > 5) && (
              <g transform={`translate(282, ${handY.toFixed(1)})`}>
                <rect x="-14" y="0" width="28" height="50" rx="10" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
                <text x="0" y="33" textAnchor="middle" fontSize="18">🖐️</text>
              </g>
            )}
          </g>
        )}

        {/* Thermal Heatmap Layer */}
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

        {/* Curved Color-Coded Jumper Wires (Clickable!) */}
        {wires.map((w) => {
          const fromC = compMap.get(w.fromComp);
          const toC = compMap.get(w.toComp);
          if (!fromC || !toC || fromC.placed === false || toC.placed === false) return null;

          const o1 = getPinOffset(fromC, w.fromPin);
          const o2 = getPinOffset(toC, w.toPin);
          const x1 = fromC.x + o1.dx;
          const y1 = fromC.y + o1.dy;
          const x2 = toC.x + o2.dx;
          const y2 = toC.y + o2.dy;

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
              {/* Wide invisible hit target for easy clicking */}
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
              <circle cx={x1} cy={y1} r="3.5" fill="#0f172a" stroke={w.color} strokeWidth="1.5" />
              <circle cx={x2} cy={y2} r="3.5" fill="#0f172a" stroke={w.color} strokeWidth="1.5" />
            </g>
          );
        })}

        {/* Live Rubber-Band Wire Preview while Wiring */}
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
          />
        )}

        {/* Interactive Draggable Components */}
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
                <rect
                  x="-36"
                  y="-22"
                  width="72"
                  height="44"
                  rx="10"
                  fill="#10b981"
                  fillOpacity="0.18"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeDasharray="5 4"
                />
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
                <rect
                  x="-42"
                  y="-34"
                  width="84"
                  height="68"
                  rx="12"
                  fill="#8b5cf6"
                  fillOpacity="0.12"
                  stroke="#a855f7"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                />
              )}

              {isSelected && (
                <rect
                  x="-46"
                  y="-38"
                  width="92"
                  height="76"
                  rx="14"
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="2.5"
                />
              )}

              {c.kind === "mcu" && (
                <g>
                  <rect
                    x="-44"
                    y="-62"
                    width="88"
                    height="124"
                    rx="10"
                    fill={kidsTheme ? "#0f766e" : "#181d27"}
                    stroke={kidsTheme ? "#14b8a6" : "#475569"}
                    strokeWidth="2"
                  />
                  <rect x="-26" y="-44" width="52" height="40" rx="4" fill="#cbd5e1" stroke="#64748b" />
                  <text x="0" y="-20" textAnchor="middle" fill="#0f172a" fontSize="9" fontWeight="700" fontFamily="monospace">
                    {c.label}
                  </text>
                  <rect x="-14" y="48" width="28" height="16" rx="3" fill="#94a3b8" />
                  <circle cx="24" cy="24" r="4.5" fill={isSimulating ? "#22d3ee" : "#475569"} filter={isSimulating ? "url(#glowCyan)" : undefined} />
                  {c.pins.map((p, i) => (
                    <g key={p} transform={`translate(-44, ${-36 + i * 24})`}>
                      <text x="8" y="3" fill="#e2e8f0" fontSize="8.5" fontFamily="monospace">
                        {p}
                      </text>
                    </g>
                  ))}
                </g>
              )}

              {c.kind === "vsource" && (
                <g>
                  <rect x="-34" y="-26" width="68" height="52" rx="10" fill="#1e293b" stroke="#22d3ee" strokeWidth="2" />
                  <text x="0" y="-4" textAnchor="middle" fill="#22d3ee" fontSize="12" fontWeight="700" fontFamily="monospace">
                    {c.value.toFixed(1)}V
                  </text>
                  <text x="0" y="14" textAnchor="middle" fill="#94a3b8" fontSize="9">
                    BENCH PSU
                  </text>
                </g>
              )}

              {c.kind === "resistor" &&
                (() => {
                  const [b1, b2, b3] = getResistorBands(c.value);
                  return (
                    <g>
                      <line x1="-28" y1="0" x2="28" y2="0" stroke="#94a3b8" strokeWidth="3" />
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
                  <line x1="-24" y1="0" x2="24" y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                  <rect x="-13" y="-18" width="26" height="36" rx="7" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.5" />
                  <rect x="5" y="-18" width="5" height="36" fill="#dbeafe" opacity="0.6" />
                  <text x="-2" y="4" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontFamily="monospace">
                    {c.value}µ
                  </text>
                </g>
              )}

              {c.kind === "inductor" && (
                <g>
                  <circle cx="0" cy="0" r="22" fill="#334155" stroke="#b45309" strokeWidth="5" strokeDasharray="5 3" />
                  <circle cx="0" cy="0" r="10" fill={showThermal ? "#161c33" : "#0f172a"} />
                </g>
              )}

              {c.kind === "button" && (
                <g>
                  <rect x="-24" y="-18" width="48" height="36" rx="8" fill="#1e293b" stroke="#eab308" strokeWidth="2" />
                  <circle
                    cx="0"
                    cy="0"
                    r="11"
                    fill={env.activePianoKey !== null ? "#22d3ee" : "#f59e0b"}
                    stroke="#fef08a"
                    strokeWidth="2"
                  />
                  <text x="0" y="4" textAnchor="middle" fontSize="11">
                    🍌
                  </text>
                </g>
              )}

              {c.kind === "led" &&
                (() => {
                  const colorHex =
                    c.params?.ledColor === "rose"
                      ? "#f43f5e"
                      : c.params?.ledColor === "amber"
                      ? "#f59e0b"
                      : c.params?.ledColor === "cyan"
                      ? "#22d3ee"
                      : "#10b981";
                  const intensity = isSimulating ? st?.litIntensity ?? 0 : 0.1;
                  return (
                    <g>
                      <line x1="-22" y1="0" x2="22" y2="0" stroke="#94a3b8" strokeWidth="2" />
                      {intensity > 0.2 && (
                        <circle
                          cx="0"
                          cy="-4"
                          r={16 + intensity * 12}
                          fill={colorHex}
                          opacity={intensity * 0.48}
                          filter="url(#glowCyan)"
                        />
                      )}
                      <circle
                        cx="0"
                        cy="-4"
                        r="12"
                        fill={colorHex}
                        opacity={0.25 + intensity * 0.75}
                        stroke="#ffffff"
                        strokeOpacity="0.55"
                        strokeWidth="1.5"
                      />
                      <circle cx="-4" cy="-8" r="3" fill="#ffffff" opacity="0.65" />
                    </g>
                  );
                })()}

              {c.kind === "mosfet" && (
                <g>
                  <rect x="-18" y="-28" width="36" height="16" rx="2" fill="#94a3b8" stroke="#64748b" />
                  <circle cx="0" cy="-20" r="4" fill="#1e293b" />
                  <rect
                    x="-18"
                    y="-12"
                    width="36"
                    height="28"
                    rx="3"
                    fill="#1e293b"
                    stroke={st?.soaWarning ? "#f59e0b" : "#475569"}
                    strokeWidth="1.8"
                  />
                  <text x="0" y="6" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace">
                    Q1
                  </text>
                  <line x1="-12" y1="16" x2="-12" y2="28" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="0" y1="16" x2="0" y2="28" stroke="#cbd5e1" strokeWidth="2.5" />
                  <line x1="12" y1="16" x2="12" y2="28" stroke="#cbd5e1" strokeWidth="2.5" />
                </g>
              )}

              {c.kind === "potentiometer" && (
                <g>
                  <rect x="-20" y="-20" width="40" height="40" rx="8" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="1.5" />
                  <circle cx="0" cy="0" r="14" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
                  <line
                    x1="0"
                    y1="0"
                    x2={
                      Math.cos((((c.params?.wiperPct ?? 50) / 100) * 260 - 220) * (Math.PI / 180)) *
                      11
                    }
                    y2={
                      Math.sin((((c.params?.wiperPct ?? 50) / 100) * 260 - 220) * (Math.PI / 180)) *
                      11
                    }
                    stroke="#0f172a"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {c.kind === "oled" && (
                <g>
                  <rect x="-36" y="-28" width="72" height="56" rx="7" fill="#1d4ed8" stroke="#3b82f6" strokeWidth="1.5" />
                  <rect x="-30" y="-21" width="60" height="40" rx="3" fill="#020617" />
                  {isSimulating && (st?.litIntensity ?? 1) > 0.2 ? (
                    <>
                      <path
                        d="M -24 6 Q -18 -10, -12 6 T 0 6 T 12 6 T 24 6"
                        fill="none"
                        stroke="#22d3ee"
                        strokeWidth="2"
                      />
                      <text x="0" y="-10" textAnchor="middle" fill="#67e8f9" fontSize="7.5" fontFamily="monospace">
                        {telemetry.supplyVoltageV.toFixed(1)}V • {env.ambientTempC.toFixed(0)}°C
                      </text>
                    </>
                  ) : (
                    <text x="0" y="3" textAnchor="middle" fill="#475569" fontSize="8" fontFamily="monospace">
                      OLED OFF
                    </text>
                  )}
                </g>
              )}

              {c.kind === "motor" && (
                <g>
                  <circle cx="0" cy="0" r="24" fill="#64748b" stroke="#cbd5e1" strokeWidth="2" />
                  <g className={isSimulating && (st?.litIntensity ?? 0) > 0.1 ? "motor-spin" : ""}>
                    <line x1="-14" y1="0" x2="14" y2="0" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
                    <line x1="0" y1="-14" x2="0" y2="14" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
                  </g>
                  <circle cx="0" cy="0" r="5" fill="#0f172a" />
                </g>
              )}

              {c.kind === "buzzer" && (
                <g>
                  {isSimulating && (st?.litIntensity ?? 0) > 0.5 && (
                    <circle cx="0" cy="0" r="29" fill="none" stroke="#22d3ee" strokeWidth="2.5" opacity="0.75" />
                  )}
                  <circle cx="0" cy="0" r="20" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
                  <circle cx="0" cy="0" r="6" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
                </g>
              )}

              {c.kind === "ldr" && (
                <g>
                  <circle cx="0" cy="0" r="16" fill="#fef3c7" stroke="#d97706" strokeWidth="2.2" />
                  <path d="M -8 -4 Q 0 -9, 8 -4 Q 0 1, -8 5 Q 0 9, 8 5" fill="none" stroke="#b45309" strokeWidth="2" />
                </g>
              )}

              {c.kind === "moisture" && (
                <g>
                  <rect x="-18" y="-26" width="36" height="22" rx="4" fill="#1e293b" stroke="#64748b" />
                  <rect x="-12" y="-4" width="8" height="32" rx="3" fill="#cbd5e1" />
                  <rect x="4" y="-4" width="8" height="32" rx="3" fill="#cbd5e1" />
                </g>
              )}

              {c.kind === "ground" && (
                <g>
                  <line x1="0" y1="-14" x2="0" y2="0" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-14" y1="0" x2="14" y2="0" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-9" y1="6" x2="9" y2="6" stroke="#64748b" strokeWidth="2.5" />
                  <line x1="-4" y1="12" x2="4" y2="12" stroke="#64748b" strokeWidth="2.5" />
                </g>
              )}

              {/* Interactive Pin Targets (always clickable to wire exact pins!) */}
              {onConnectPins &&
                c.pins.map((p) => {
                  const off = getPinOffset(c, p);
                  const pk = `${c.id}:${p}`;
                  const isActiveStart = wireStart?.compId === c.id && wireStart?.pin === p;
                  const isHovered = hoveredPin === pk;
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
                      <circle
                        r={wireMode || isHovered || isActiveStart ? 6.5 : 4.2}
                        fill={isActiveStart ? "#f59e0b" : isHovered ? "#22d3ee" : "#eab308"}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                        opacity={wireMode || isHovered || isActiveStart || isSelected ? 0.95 : 0.45}
                      />
                      {isHovered && (
                        <g transform="translate(0, -14)">
                          <rect x="-18" y="-8" width="36" height="14" rx="4" fill="#020617" stroke="#22d3ee" strokeWidth="1" />
                          <text x="0" y="2" textAnchor="middle" fill="#67e8f9" fontSize="8" fontFamily="monospace">
                            {p}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

              {/* Component Label */}
              <text
                x="0"
                y={c.kind === "mcu" ? 78 : 38}
                textAnchor="middle"
                fill={kidsTheme ? "#334155" : "#cbd5e1"}
                fontSize="10.5"
                fontWeight="600"
              >
                {c.label}
              </text>

              {/* Floating Live Voltage / Current Probe Pill */}
              {(showProbes || showVoltages) && st && c.kind !== "ground" && (
                <g transform={`translate(0, ${c.kind === "mcu" ? -78 : -34})`}>
                  <rect
                    x="-44"
                    y="-12"
                    width="88"
                    height="20"
                    rx="6"
                    fill="#0f172a"
                    fillOpacity="0.92"
                    stroke={st.soaWarning ? "#f59e0b" : "#22d3ee"}
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="1"
                    textAnchor="middle"
                    fill={st.soaWarning ? "#fbbf24" : "#67e8f9"}
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="700"
                  >
                    {showVoltages
                      ? `${st.nodeVPos.toFixed(2)} V`
                      : c.kind === "mcu" || c.kind === "buzzer"
                      ? st.stateLabel
                      : `${(st.currentA * 1000).toFixed(1)} mA`}
                  </text>
                </g>
              )}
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
          >
            <rect
              width="228"
              height="68"
              rx="10"
              fill="#111827"
              fillOpacity="0.94"
              stroke={hottestComponent.warn ? "#f59e0b" : "#38bdf8"}
              strokeWidth="1.8"
            />
            <text x="12" y="21" fill="#f8fafc" fontSize="11.5" fontWeight="700">
              {hottestComponent.comp.label} — {hottestComponent.tempC.toFixed(1)} °C
            </text>
            <text x="12" y="38" fill="#cbd5e1" fontSize="10.5" fontFamily="monospace">
              Power: {hottestComponent.powerW.toFixed(2)} W
            </text>
            <text
              x="12"
              y="55"
              fill={hottestComponent.warn ? "#fbbf24" : "#34d399"}
              fontSize="10"
              fontWeight="600"
            >
              {hottestComponent.warn ? "⚠ Approaching Thermal SOA Limit" : "✓ Within Safe Operating Area"}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
