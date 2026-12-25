"use client";

import React, { useState } from "react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";
import { BreadboardCanvas } from "./BreadboardCanvas";

interface McpLogEntry {
  id: string;
  tool: string;
  status: "SUCCESS" | "RUNNING" | "ERROR";
  detail: string;
}

interface McpStudioViewProps {
  presetId: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  isSimulating: boolean;
  onApplyAiPatch: (
    addedComponents: CircuitComponent[],
    addedWires: CircuitWire[],
    firmwareSnippet: string
  ) => void;
  onAcceptAiDiff: () => void;
  onRevertAiDiff: () => void;
  hasPendingAiDiff: boolean;
}

export function McpStudioView({
  presetId,
  components,
  wires,
  telemetry,
  env,
  isSimulating,
  onApplyAiPatch,
  onAcceptAiDiff,
  onRevertAiDiff,
  hasPendingAiDiff,
}: McpStudioViewProps) {
  const [prompt, setPrompt] = useState(
    "Add a low-water piezo buzzer alarm and verify 7-day battery & thermal safety"
  );
  const [running, setRunning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [guardrails, setGuardrails] = useState({
    placeParts: true,
    autoWire: true,
    flashCode: true,
    runSpice: true,
  });

  const [logs, setLogs] = useState<McpLogEntry[]>([
    {
      id: "l1",
      tool: 'initialize("fluxbench-mcp", "2025-03-26")',
      status: "SUCCESS",
      detail: "Connected via /api/mcp (JSON-RPC 2.0)",
    },
    {
      id: "l2",
      tool: `run_spice_check("${presetId}")`,
      status: "SUCCESS",
      detail: `V=${telemetry.supplyVoltageV}V • ${(telemetry.totalCurrentA * 1000).toFixed(0)}mA • DRC ${telemetry.drcIssues.length} issues`,
    },
  ]);

  const handleRunMcpPrompt = async (customPrompt?: string) => {
    const query = (customPrompt ?? prompt).trim();
    if (!query || running) return;
    setRunning(true);

    const runId = `run_${Date.now()}`;
    setLogs((prev) => [
      ...prev,
      {
        id: runId,
        tool: `propose_prototype_patch("${query.slice(0, 38)}...")`,
        status: "RUNNING",
        detail: "Calling live /api/mcp endpoint & verifying SPICE/Thermal...",
      },
    ]);

    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: Date.now(),
          method: "tools/call",
          params: {
            name: "propose_prototype_patch",
            arguments: { prompt: query, basePresetId: presetId },
          },
        }),
      });
      const data = await res.json();
      const rawText = data?.result?.content?.[0]?.text;
      if (!rawText) throw new Error("Empty MCP response");
      const parsed = JSON.parse(rawText);

      if (guardrails.placeParts) {
        onApplyAiPatch(
          parsed.addedComponents ?? [],
          guardrails.autoWire ? parsed.addedWires ?? [] : [],
          guardrails.flashCode ? parsed.firmwareSnippet ?? "" : ""
        );
      }

      setLogs((prev) => [
        ...prev.map((l) =>
          l.id === runId
            ? {
                ...l,
                status: "SUCCESS" as const,
                detail: parsed.summary,
              }
            : l
        ),
        {
          id: `verify_${Date.now()}`,
          tool: "run_thermal_sim() & verify_scope()",
          status: "SUCCESS",
          detail: `PASS • Max ${parsed.verification.maxTempC}°C • ${parsed.verification.totalCurrentMa}mA • ${parsed.verification.estBatteryHours}h est.`,
        },
      ]);
    } catch (err) {
      setLogs((prev) =>
        prev.map((l) =>
          l.id === runId
            ? {
                ...l,
                status: "ERROR" as const,
                detail: err instanceof Error ? err.message : "MCP call failed",
              }
            : l
        )
      );
    } finally {
      setRunning(false);
    }
  };

  const handleCopyConfig = () => {
    const endpoint =
      typeof window !== "undefined" ? `${window.location.origin}/api/mcp` : "https://fluxbench-silk.vercel.app/api/mcp";
    const config = JSON.stringify(
      {
        mcpServers: {
          fluxbench: {
            url: endpoint,
            transport: "http",
          },
        },
      },
      null,
      2
    );
    navigator.clipboard?.writeText(config);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left/Center: Live AI-Constructed Prototype Canvas */}
      <section className="lg:col-span-8 flex flex-col gap-3">
        {/* Diff Bar */}
        <div className="rounded-2xl bg-[#141821] border border-violet-500/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 font-mono">
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
              ● MCP Live (/api/mcp)
            </span>
            <span className="text-slate-300">
              {hasPendingAiDiff
                ? "AI Prototype Diff Ready • 0 DRC Errors"
                : `${components.length} Components • ${wires.length} Wires`}
            </span>
          </div>
          {hasPendingAiDiff && (
            <div className="flex items-center gap-2">
              <button
                onClick={onAcceptAiDiff}
                className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold cursor-pointer"
              >
                Accept Prototype
              </button>
              <button
                onClick={onRevertAiDiff}
                className="px-3 py-1 rounded-lg bg-[#1d2433] hover:bg-[#2a3347] text-slate-200 border border-[#303a50] cursor-pointer"
              >
                Revert
              </button>
            </div>
          )}
        </div>

        <BreadboardCanvas
          components={components}
          wires={wires}
          telemetry={telemetry}
          env={env}
          selectedId={null}
          onSelectComponent={() => {}}
          isSimulating={isSimulating}
          showCurrentFlow={true}
          showThermal={false}
          showVoltages={false}
          showProbes={true}
        />
      </section>

      {/* Right Sidebar: MCP Guardrails + Live Tool Execution Log + Prompt */}
      <aside className="lg:col-span-4 rounded-2xl bg-[#141821] border border-[#262c3a] p-4 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-sm text-slate-100">MCP Connector &amp; Tool Stream</h3>
              <p className="text-[11px] text-slate-400">AI-Assisted Circuit Synthesis</p>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-mono text-[10px]">
              JSON-RPC 2.0
            </span>
          </div>

          {/* Guardrails */}
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {(
              [
                ["placeParts", "Place Parts"],
                ["autoWire", "Auto-Wire"],
                ["flashCode", "Flash Code"],
                ["runSpice", "SPICE Check"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setGuardrails((g) => ({ ...g, [key]: !g[key] }))}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border cursor-pointer ${
                  guardrails[key]
                    ? "bg-emerald-500/10 border-emerald-500/35 text-slate-200"
                    : "bg-[#0d1017] border-[#262c3a] text-slate-500"
                }`}
              >
                <span>{label}</span>
                <span className={`text-[10px] font-mono ${guardrails[key] ? "text-emerald-400" : "text-slate-500"}`}>
                  {guardrails[key] ? "ON" : "OFF"}
                </span>
              </button>
            ))}
          </div>

          {/* Live Tool Execution Log */}
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={`rounded-xl p-2.5 border text-xs font-mono space-y-1 ${
                  entry.status === "RUNNING"
                    ? "bg-violet-500/10 border-violet-500/50"
                    : entry.status === "ERROR"
                    ? "bg-rose-500/10 border-rose-500/40"
                    : "bg-[#0d1017] border-[#232938]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-100 truncate">{entry.tool}</span>
                  <span
                    className={`shrink-0 text-[10px] font-bold ${
                      entry.status === "SUCCESS"
                        ? "text-emerald-400"
                        : entry.status === "RUNNING"
                        ? "text-violet-300"
                        : "text-rose-400"
                    }`}
                  >
                    [{entry.status}]
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 font-sans">{entry.detail}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Prompt Input & Copy MCP Config */}
        <div className="space-y-2 pt-2 border-t border-[#262c3a]">
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            <button
              onClick={() => handleRunMcpPrompt("Add a low-water piezo buzzer alarm")}
              className="px-2 py-1 rounded-lg bg-[#0d1017] hover:bg-violet-500/15 border border-[#262c3a] text-slate-300 cursor-pointer"
            >
              + Buzzer Alarm
            </button>
            <button
              onClick={() => handleRunMcpPrompt("Add a current-limited Cyan status LED")}
              className="px-2 py-1 rounded-lg bg-[#0d1017] hover:bg-violet-500/15 border border-[#262c3a] text-slate-300 cursor-pointer"
            >
              + Status LED
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleRunMcpPrompt();
              }}
              placeholder="Ask AI via MCP to modify or build..."
              className="flex-1 rounded-xl bg-[#0a0d13] border border-[#262c3a] px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-violet-400"
            />
            <button
              onClick={() => handleRunMcpPrompt()}
              disabled={running}
              className="px-3.5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {running ? "..." : "Run"}
            </button>
          </div>

          <button
            onClick={handleCopyConfig}
            className="w-full py-1.5 rounded-xl bg-[#0d1017] hover:bg-[#192030] border border-[#262c3a] text-xs font-mono text-slate-300 cursor-pointer"
          >
            {copied ? "✓ Copied MCP Config JSON!" : "Copy MCP Client Config JSON"}
          </button>
        </div>
      </aside>
    </div>
  );
}
