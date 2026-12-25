import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";
import { CIRCUIT_PRESETS } from "@/lib/sim/presets";
import { runCircuitSimulation } from "@/lib/sim/solver";
import type { CircuitComponent, CircuitWire, EnvironmentState } from "@/lib/sim/types";

const DEFAULT_ENV: EnvironmentState = {
  ambientTempC: 25,
  lightLux: 640,
  soilMoisturePct: 32,
  tiltPitch: 4.2,
  tiltRoll: -1.8,
  batteryPct: 78,
  beamBlocked: false,
  beamBlockPct: 0,
  activePianoKey: null,
  trafficPhase: "GREEN",
  reactionGo: false,
  soundEnabled: false,
  realisticFailures: true,
};

const MCP_TOOLS = [
  {
    name: "list_templates",
    description: "List built-in FluxBench circuit presets and Kids Academy quests.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "run_spice_check",
    description:
      "Execute Modified Nodal Analysis (MNA), thermal dissipation, DRC, and Bode cutoff analysis on a FluxBench netlist or preset.",
    inputSchema: {
      type: "object",
      properties: {
        presetId: { type: "string", description: "Optional preset ID if components/wires omitted" },
        components: { type: "array", description: "Optional array of CircuitComponent objects" },
        wires: { type: "array", description: "Optional array of CircuitWire objects" },
        environment: { type: "object", description: "Optional EnvironmentState overrides" },
      },
    },
  },
  {
    name: "propose_prototype_patch",
    description:
      "Synthesize an AI prototype addition (buzzer alarm, status LED, RC filter, or motor driver) and verify it via SPICE/thermal simulation.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "Natural language hardware request" },
        basePresetId: { type: "string", description: "Current preset ID" },
      },
      required: ["prompt"],
    },
  },
  {
    name: "read_oscilloscope",
    description: "Return sampled CH1 PWM, CH2 Analog, CH3 Current, and I2C frames from the simulation.",
    inputSchema: {
      type: "object",
      properties: {
        presetId: { type: "string" },
      },
    },
  },
];

export async function GET() {
  return NextResponse.json({
    name: "fluxbench-mcp",
    version: "1.1.0",
    protocol: "model-context-protocol/2025-03-26",
    transport: "streamable-http-jsonrpc",
    status: "connected",
    tools: MCP_TOOLS,
  });
}

export async function POST(req: NextRequest) {
  const startedAt = performance.now();
  let method = "unknown";

  try {
    const body = await req.json();
    const id = body?.id ?? 1;
    method = String(body?.method ?? "unknown");

    if (method === "initialize") {
      metric("mcp.requests", 1, { method: "initialize", outcome: "success" });
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-03-26",
          serverInfo: { name: "fluxbench-mcp", version: "1.1.0" },
          capabilities: { tools: { listChanged: false } },
        },
      });
    }

    if (method === "tools/list") {
      metric("mcp.requests", 1, { method: "tools/list", outcome: "success" });
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (method === "tools/call") {
      const toolName = String(body?.params?.name ?? "");
      const args = (body?.params?.arguments ?? {}) as Record<string, unknown>;

      if (toolName === "list_templates") {
        metric("mcp.requests", 1, { method: "tools/call", outcome: "success" });
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  CIRCUIT_PRESETS.map((p) => ({
                    id: p.id,
                    name: p.name,
                    category: p.category,
                    difficulty: p.difficulty,
                    componentCount: p.components.length,
                  })),
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      if (toolName === "run_spice_check" || toolName === "read_oscilloscope") {
        const preset =
          CIRCUIT_PRESETS.find((p) => p.id === args.presetId) ?? CIRCUIT_PRESETS[0];
        const comps = (args.components as CircuitComponent[] | undefined) ?? preset.components;
        const wires = (args.wires as CircuitWire[] | undefined) ?? preset.wires;
        const env: EnvironmentState = {
          ...DEFAULT_ENV,
          ...((args.environment as Partial<EnvironmentState> | undefined) ?? {}),
        };

        const sim = runCircuitSimulation(comps, wires, env, 0.25);
        const maxTemp = Math.max(
          ...Object.values(sim.componentStats).map((s) => s.tempC),
          env.ambientTempC
        );

        metric("mcp.requests", 1, { method: "tools/call", outcome: "success" });
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  toolName === "read_oscilloscope"
                    ? {
                        supplyVoltageV: sim.supplyVoltageV,
                        cutoffFreqHz: sim.cutoffFreqHz,
                        i2cDecoded: sim.i2cDecoded,
                        ch1Sample: sim.waveforms.ch1Pwm.slice(0, 12),
                        ch2Sample: sim.waveforms.ch2Analog.slice(0, 12),
                      }
                    : {
                        status: sim.drcIssues.length === 0 ? "PASS" : "WARN",
                        supplyVoltageV: sim.supplyVoltageV,
                        totalCurrentMa: Number((sim.totalCurrentA * 1000).toFixed(1)),
                        totalPowerW: sim.totalPowerW,
                        maxTempC: Number(maxTemp.toFixed(1)),
                        estBatteryHours: sim.estBatteryHours,
                        drcIssues: sim.drcIssues,
                      },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      if (toolName === "propose_prototype_patch") {
        const prompt = String(args.prompt ?? "").toLowerCase();
        const preset =
          CIRCUIT_PRESETS.find((p) => p.id === args.basePresetId) ??
          CIRCUIT_PRESETS.find((p) => p.id === "smart-plant-mcp") ??
          CIRCUIT_PRESETS[0];

        const addedComponents: CircuitComponent[] = [];
        const addedWires: CircuitWire[] = [];
        let summary = "";
        let firmwareSnippet = "";
        const suffix = Date.now().toString().slice(-3);

        const src =
          preset.components.find((c) => c.kind === "mcu" || c.kind === "vsource") ??
          preset.components[0];
        const gnd = preset.components.find((c) => c.kind === "ground");

        if (prompt.includes("buzzer") || prompt.includes("alarm") || prompt.includes("water")) {
          const buzId = `buz_ai_${suffix}`;
          addedComponents.push({
            id: buzId,
            kind: "buzzer",
            label: "Piezo Buzzer (AI)",
            x: 635,
            y: 120,
            schX: 575,
            schY: 115,
            value: 3.3,
            unit: "V",
            pins: ["+", "-"],
            params: { coilOhms: 180 },
            highlightedByAi: true,
          });
          if (src) {
            addedWires.push({
              id: `w_ai_1_${suffix}`,
              fromComp: src.id,
              fromPin: src.pins.includes("D8") ? "D8" : src.pins[0],
              toComp: buzId,
              toPin: "+",
              color: "#8b5cf6",
              highlightedByAi: true,
            });
          }
          if (gnd) {
            addedWires.push({
              id: `w_ai_2_${suffix}`,
              fromComp: buzId,
              fromPin: "-",
              toComp: gnd.id,
              toPin: "GND",
              color: "#475569",
              highlightedByAi: true,
            });
          }
          summary = "Added low-water Piezo Buzzer wired to GPIO D8 & verified thermal/current budget.";
          firmwareSnippet = `\n// Added by FluxBench MCP\nif (soilPct < 20) tone(PIN_D8, 2400);`;
        } else if (prompt.includes("filter") || prompt.includes("rc") || prompt.includes("smooth")) {
          const rId = `r_flt_${suffix}`;
          const cId = `c_flt_${suffix}`;
          addedComponents.push(
            {
              id: rId,
              kind: "resistor",
              label: "R_flt (1kΩ)",
              x: 535,
              y: 130,
              schX: 465,
              schY: 295,
              value: 1000,
              unit: "Ω",
              pins: ["A", "B"],
              highlightedByAi: true,
            },
            {
              id: cId,
              kind: "capacitor",
              label: "C_flt (10µF)",
              x: 625,
              y: 130,
              schX: 555,
              schY: 295,
              value: 10,
              unit: "µF",
              pins: ["+", "-"],
              highlightedByAi: true,
            }
          );
          if (src) {
            addedWires.push({
              id: `w_flt_1_${suffix}`,
              fromComp: src.id,
              fromPin: src.pins.includes("PWM") ? "PWM" : src.pins[0],
              toComp: rId,
              toPin: "A",
              color: "#8b5cf6",
              highlightedByAi: true,
            });
          }
          addedWires.push({
            id: `w_flt_2_${suffix}`,
            fromComp: rId,
            fromPin: "B",
            toComp: cId,
            toPin: "+",
            color: "#22d3ee",
            highlightedByAi: true,
          });
          if (gnd) {
            addedWires.push({
              id: `w_flt_3_${suffix}`,
              fromComp: cId,
              fromPin: "-",
              toComp: gnd.id,
              toPin: "GND",
              color: "#475569",
              highlightedByAi: true,
            });
          }
          summary = "Added 1kΩ + 10µF RC Low-Pass Filter (fc ≈ 15.9 Hz) on PWM rail & verified Bode response.";
          firmwareSnippet = `\n// Added RC Filter Smoothing (fc = 15.9 Hz)\nanalogWrite(PIN_PWM, smoothDuty);`;
        } else {
          const rId = `r_ai_${suffix}`;
          const ledId = `led_ai_${suffix}`;
          addedComponents.push(
            {
              id: rId,
              kind: "resistor",
              label: "R_status (330Ω)",
              x: 545,
              y: 195,
              schX: 480,
              schY: 300,
              value: 330,
              unit: "Ω",
              pins: ["A", "B"],
              highlightedByAi: true,
            },
            {
              id: ledId,
              kind: "led",
              label: "Cyan Status LED",
              x: 645,
              y: 195,
              schX: 570,
              schY: 300,
              value: 2.2,
              unit: "V",
              pins: ["+", "-"],
              params: { ledColor: "cyan", forwardV: 2.2 },
              highlightedByAi: true,
            }
          );
          if (src) {
            addedWires.push({
              id: `w_ai_r_${suffix}`,
              fromComp: src.id,
              fromPin: src.pins[0],
              toComp: rId,
              toPin: "A",
              color: "#8b5cf6",
              highlightedByAi: true,
            });
          }
          addedWires.push({
            id: `w_ai_l_${suffix}`,
            fromComp: rId,
            fromPin: "B",
            toComp: ledId,
            toPin: "+",
            color: "#22d3ee",
            highlightedByAi: true,
          });
          if (gnd) {
            addedWires.push({
              id: `w_ai_g_${suffix}`,
              fromComp: ledId,
              fromPin: "-",
              toComp: gnd.id,
              toPin: "GND",
              color: "#475569",
              highlightedByAi: true,
            });
          }
          summary = "Added current-limited Cyan Status LED (330Ω) & verified SPICE operating point.";
          firmwareSnippet = `\n// Added by FluxBench MCP\ndigitalWrite(STATUS_LED, HIGH);`;
        }

        const mergedComps = [...preset.components, ...addedComponents];
        const mergedWires = [...preset.wires, ...addedWires];
        const sim = runCircuitSimulation(mergedComps, mergedWires, DEFAULT_ENV, 0.25);
        const maxTemp = Math.max(
          ...Object.values(sim.componentStats).map((s) => s.tempC),
          DEFAULT_ENV.ambientTempC
        );

        metric("mcp.requests", 1, { method: "tools/call", outcome: "success" });
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  summary,
                  addedComponents,
                  addedWires,
                  firmwareSnippet,
                  verification: {
                    drcErrors: sim.drcIssues.filter((d) => d.severity === "error").length,
                    maxTempC: Number(maxTemp.toFixed(1)),
                    totalCurrentMa: Number((sim.totalCurrentA * 1000).toFixed(1)),
                    estBatteryHours: sim.estBatteryHours,
                    cutoffFreqHz: sim.cutoffFreqHz,
                  },
                }),
              },
            ],
          },
        });
      }

      metric("mcp.requests", 1, { method: "tools/call", outcome: "error" });
      return NextResponse.json(
        { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool: ${toolName}` } },
        { status: 400 }
      );
    }

    metric("mcp.requests", 1, { method: "unknown", outcome: "error" });
    return NextResponse.json(
      { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } },
      { status: 400 }
    );
  } catch (err) {
    metric("mcp.requests", 1, { method: "parse_error", outcome: "error" });
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: err instanceof Error ? err.message : "Parse error" },
      },
      { status: 400 }
    );
  } finally {
    metric("mcp.duration_ms", performance.now() - startedAt, { method });
  }
}
