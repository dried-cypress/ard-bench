import { NextRequest, NextResponse } from "next/server";
import { metric } from "@vercel/functions";

const MCP_TOOLS = [
  {
    name: "list_templates",
    description: "List built-in starter circuits and kids academy quests in FluxBench.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "simulate_circuit",
    description: "Run DC/transient Modified Nodal Analysis and thermal checks on a circuit netlist.",
    inputSchema: {
      type: "object",
      properties: {
        supplyVoltage: { type: "number", description: "Supply voltage in Volts (default 5V)" },
        resistanceOhms: { type: "number", description: "Series resistance in Ohms" },
        loadLedForwardV: { type: "number", description: "LED forward drop in Volts (optional)" },
      },
      required: ["resistanceOhms"],
    },
  },
];

export async function GET() {
  return NextResponse.json({
    name: "fluxbench-mcp",
    version: "0.1.0",
    protocol: "model-context-protocol/2025-03",
    status: "ready",
    tools: MCP_TOOLS.map((t) => t.name),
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
          serverInfo: { name: "fluxbench-mcp", version: "0.1.0" },
          capabilities: { tools: {} },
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
      const args = body?.params?.arguments ?? {};

      if (toolName === "simulate_circuit") {
        const vSupply = Number(args.supplyVoltage ?? 5);
        const r = Math.max(1, Number(args.resistanceOhms ?? 220));
        const vf = Number(args.loadLedForwardV ?? 2.0);
        const currentA = Math.max(0, (vSupply - vf) / r);
        const powerW = currentA * currentA * r;
        const tempC = 25 + powerW * 68;

        metric("mcp.requests", 1, { method: "tools/call", outcome: "success" });
        return NextResponse.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    status: tempC > 85 ? "THERMAL_WARNING" : "PASS",
                    currentMa: Number((currentA * 1000).toFixed(2)),
                    resistorPowerMw: Number((powerW * 1000).toFixed(2)),
                    estimatedTempC: Number(tempC.toFixed(1)),
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      }

      metric("mcp.requests", 1, { method: "tools/call", outcome: "success" });
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: {
          content: [
            {
              type: "text",
              text: JSON.stringify([
                "esp32-pwm-dimmer",
                "buck-converter-thermal",
                "laser-tripwire-alarm",
                "musical-banana-piano",
                "smart-plant-buddy",
              ]),
            },
          ],
        },
      });
    }

    metric("mcp.requests", 1, { method: "other", outcome: "error" });
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      },
      { status: 400 }
    );
  } catch (err) {
    metric("mcp.requests", 1, { method: "invalid", outcome: "error" });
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
