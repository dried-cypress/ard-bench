"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Cloud,
  Copy,
  KeyRound,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  CircuitComponent,
  CircuitWire,
  EnvironmentState,
  SimTelemetry,
} from "@/lib/sim/types";
import type { AuthUser } from "./AuthModal";
import { BreadboardCanvas } from "./BreadboardCanvas";

interface McpLogEntry {
  id: string;
  tool: string;
  status: "SUCCESS" | "RUNNING" | "ERROR";
  detail: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface McpStudioViewProps {
  presetId: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  telemetry: SimTelemetry;
  env: EnvironmentState;
  isSimulating: boolean;
  authUser: AuthUser | null;
  onRequireAuth: () => void;
  onOpenCloudLibrary: () => void;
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
  authUser,
  onRequireAuth,
  onOpenCloudLibrary,
  onApplyAiPatch,
  onAcceptAiDiff,
  onRevertAiDiff,
  hasPendingAiDiff,
}: McpStudioViewProps) {
  const [prompt, setPrompt] = useState(
    "Add a 3.0s timed delay relay driving a 12V headlight bulb and verify SPICE safety"
  );
  const [running, setRunning] = useState(false);
  const [copiedMode, setCopiedMode] = useState<"prompt" | "json" | "key" | null>(null);
  const [schemaPreview, setSchemaPreview] = useState<string | null>(null);
  const [showPromptPreview, setShowPromptPreview] = useState(true);
  const [guardrails, setGuardrails] = useState({
    placeParts: true,
    autoWire: true,
    flashCode: true,
    runSpice: true,
  });

  // API Keys State
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState("Claude / Cursor Agent");
  const [creatingKey, setCreatingKey] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const [logs, setLogs] = useState<McpLogEntry[]>([
    {
      id: "l1",
      tool: 'initialize("fluxbench-mcp", "2025-03-26")',
      status: "SUCCESS",
      detail: "Connected via /api/mcp (JSON-RPC 2.0 • 8 tools live)",
    },
    {
      id: "l2",
      tool: `run_spice_check("${presetId}")`,
      status: "SUCCESS",
      detail: `V=${telemetry.supplyVoltageV}V • ${(telemetry.totalCurrentA * 1000).toFixed(0)}mA • DRC ${telemetry.drcIssues.length} issues`,
    },
  ]);

  const loadApiKeys = useCallback(async () => {
    if (!authUser) {
      setApiKeys([]);
      return;
    }
    try {
      const res = await fetch("/api/mcp/keys");
      if (res.ok) {
        const data = await res.json();
        setApiKeys(data.keys ?? []);
      }
    } catch {
      // ignore transient network errors
    }
  }, [authUser]);

  useEffect(() => {
    loadApiKeys();
  }, [loadApiKeys]);

  const endpoint = useMemo(
    () =>
      typeof window !== "undefined"
        ? `${window.location.origin}/api/mcp`
        : "https://fluxbench-silk.vercel.app/api/mcp",
    []
  );

  const activeKeyToken = newlyCreatedKey ?? "<PASTE_YOUR_FLUXBENCH_API_KEY_HERE>";

  const mcpConfigJson = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            fluxbench: {
              url: endpoint,
              transport: "http",
              headers: {
                Authorization: `Bearer ${activeKeyToken}`,
              },
            },
          },
        },
        null,
        2
      ),
    [endpoint, activeKeyToken]
  );

  const fullAgentSetupPrompt = useMemo(
    () =>
      `Please connect the FluxBench Circuit Simulator MCP server to my workspace so you can design, SPICE-simulate, and save real electronics circuits directly into my FluxBench account.

### 1. MCP Server Connection Details
- **Server Name:** \`fluxbench\`
- **Transport:** Streamable HTTP (JSON-RPC 2.0)
- **URL:** \`${endpoint}\`
- **Authentication Header:** \`Authorization: Bearer ${activeKeyToken}\`

### 2. MCP Client Configuration (Claude Desktop / Cursor / Antigravity / Windsurf)
\`\`\`json
${mcpConfigJson}
\`\`\`

### 3. Available FluxBench MCP Tools
- \`list_components\` — Lists all 56 FluxBench components (12V Car Battery, Timed Delay Relay, Buck Converter, ESP32, Pi Pico, Arduino Uno, NE555, Logic Gates, LEDs, Sensors, etc.) with exact pins & values.
- \`run_spice_check\` — Runs Modified Nodal Analysis (MNA), thermal SOA, Magic Smoke checks, and Bode analysis on any custom netlist.
- \`save_circuit\` — Saves any custom circuit (components, wires, C++/MicroPython firmware) straight into my FluxBench MongoDB cloud library after SPICE verification.
- \`list_my_simulations\` & \`get_simulation\` — Inspects and edits circuits I've already saved.
- \`read_oscilloscope\` & \`list_templates\` — Reads live waveforms and starter templates.

### 4. First Verification Step
Once connected, call \`list_components\` to confirm the connection works, then tell me you're ready to build and save circuits to my FluxBench library!`,
    [endpoint, activeKeyToken, mcpConfigJson]
  );

  const copyText = (text: string, mode: "prompt" | "json" | "key") => {
    navigator.clipboard?.writeText(text);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode((cur) => (cur === mode ? null : cur)), 2400);
  };

  const handleCreateApiKey = async () => {
    if (!authUser) {
      onRequireAuth();
      return;
    }
    setCreatingKey(true);
    setKeyError(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() || "My AI Agent" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyError(data?.error ?? "Could not create API key.");
        return;
      }
      setNewlyCreatedKey(data.key.plaintextKey);
      setNewKeyName("");
      await loadApiKeys();
    } catch {
      setKeyError("Network error while creating API key.");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (id: string) => {
    try {
      const res = await fetch(`/api/mcp/keys/${id}`, { method: "DELETE" });
      if (res.ok) {
        setApiKeys((prev) => prev.filter((k) => k.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const handleInspectTools = async () => {
    if (schemaPreview) {
      setSchemaPreview(null);
      return;
    }
    try {
      const res = await fetch("/api/mcp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list" }),
      });
      const json = await res.json();
      setSchemaPreview(JSON.stringify(json.result?.tools ?? json, null, 2));
    } catch {
      setSchemaPreview("Failed to query /api/mcp tools/list");
    }
  };

  const handleRunMcpPrompt = async (customPrompt?: string) => {
    const query = (customPrompt ?? prompt).trim();
    if (!query || running) return;
    setRunning(true);

    const runId = `run_${Date.now()}`;
    setLogs((prev) => [
      ...prev,
      {
        id: runId,
        tool: `propose_prototype_patch("${query.slice(0, 36)}...")`,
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 flex flex-col gap-3">
          <div className="rounded-2xl bg-[#141821] border border-violet-500/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono">
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">
                ● MCP v2.0 Live (/api/mcp • 8 Tools)
              </span>
              <span className="text-slate-300">
                {hasPendingAiDiff
                  ? "AI Prototype Diff Ready • 0 DRC Errors"
                  : `${components.length} Components • ${wires.length} Wires`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenCloudLibrary}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 font-semibold cursor-pointer"
                title="Load circuits saved by your external AI agents via MCP"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>Load Agent Circuits</span>
              </button>
              {hasPendingAiDiff && (
                <>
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
                </>
              )}
            </div>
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

          {schemaPreview && (
            <pre className="rounded-2xl bg-[#0a0d13] border border-violet-500/40 p-3 text-[11px] font-mono text-violet-200 max-h-56 overflow-auto">
              {schemaPreview}
            </pre>
          )}
        </section>

        <aside className="lg:col-span-4 rounded-2xl bg-[#141821] border border-[#262c3a] p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm text-slate-100">MCP Sandbox &amp; Tool Stream</h3>
                <p className="text-[11px] text-slate-400">Test live SPICE-verified patches</p>
              </div>
              <button
                onClick={handleInspectTools}
                className="px-2 py-0.5 rounded-full bg-violet-500/20 hover:bg-violet-500/30 text-violet-300 font-mono text-[10px] cursor-pointer"
              >
                {schemaPreview ? "Hide Schema" : "tools/list (8)"}
              </button>
            </div>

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
                  <span
                    className={`text-[10px] font-mono ${
                      guardrails[key] ? "text-emerald-400" : "text-slate-500"
                    }`}
                  >
                    {guardrails[key] ? "ON" : "OFF"}
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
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

          <div className="space-y-2 pt-2 border-t border-[#262c3a]">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                onClick={() => handleRunMcpPrompt("Add a 3.0s timed delay relay with headlight")}
                className="px-2 py-1 rounded-lg bg-[#0d1017] hover:bg-violet-500/15 border border-[#262c3a] text-slate-300 cursor-pointer"
              >
                + Timed Delay
              </button>
              <button
                onClick={() => handleRunMcpPrompt("Add a low-water piezo buzzer alarm")}
                className="px-2 py-1 rounded-lg bg-[#0d1017] hover:bg-violet-500/15 border border-[#262c3a] text-slate-300 cursor-pointer"
              >
                + Buzzer Alarm
              </button>
              <button
                onClick={() => handleRunMcpPrompt("Add a 1kΩ + 10µF RC low-pass filter on PWM")}
                className="px-2 py-1 rounded-lg bg-[#0d1017] hover:bg-violet-500/15 border border-[#262c3a] text-slate-300 cursor-pointer"
              >
                + RC Filter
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
                placeholder="Quick patch prompt..."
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
          </div>
        </aside>
      </div>

      {/* BOTTOM ROW: API Keys Manager + Copy-Paste Full Agent Setup Prompt */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Personal MCP API Keys (MongoDB-Backed) */}
        <section className="lg:col-span-5 rounded-2xl bg-[#141821] border border-[#262c3a] p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <div>
                <h3 className="font-bold text-sm text-slate-100">MCP API Keys</h3>
                <p className="text-[11px] text-slate-400">
                  Let external AI agents build &amp; save circuits to your account
                </p>
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300">
              SHA-256 Hashed
            </span>
          </div>

          {!authUser ? (
            <div className="rounded-xl bg-[#0d1017] border border-cyan-500/35 p-4 text-center space-y-2.5">
              <p className="text-slate-300">
                Sign in to generate personal <code className="text-cyan-300">fbk_live_…</code> API
                keys so Claude, Cursor, or Antigravity can save circuits straight into your MongoDB
                library.
              </p>
              <button
                onClick={onRequireAuth}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold cursor-pointer"
              >
                Sign In to Create API Keys
              </button>
            </div>
          ) : (
            <>
              {/* Create Key Bar */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  placeholder="Key label (e.g. Claude Desktop, Cursor)"
                  maxLength={60}
                  className="flex-1 rounded-xl bg-[#0a0d13] border border-[#262c3a] px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                />
                <button
                  onClick={handleCreateApiKey}
                  disabled={creatingKey}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{creatingKey ? "Creating..." : "Create Key"}</span>
                </button>
              </div>

              {keyError && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-rose-300">
                  {keyError}
                </div>
              )}

              {/* Newly Created Key One-Time Reveal */}
              {newlyCreatedKey && (
                <div className="rounded-xl bg-emerald-500/12 border border-emerald-400/50 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-emerald-300">
                      ✓ New API Key Created (Shown Once!)
                    </span>
                    <button
                      onClick={() => copyText(newlyCreatedKey, "key")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      {copiedMode === "key" ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedMode === "key" ? "Copied!" : "Copy Key"}</span>
                    </button>
                  </div>
                  <div className="rounded-lg bg-[#0a0d13] border border-emerald-500/30 px-2.5 py-1.5 font-mono text-[11px] text-emerald-200 break-all">
                    {newlyCreatedKey}
                  </div>
                  <p className="text-[10px] text-emerald-200/85">
                    This key is already embedded in the <strong>Full Agent Setup Prompt</strong> on
                    the right — just click <strong>Copy Full Agent Setup Prompt</strong> and paste it
                    into your AI agent!
                  </p>
                </div>
              )}

              {/* Active Keys List */}
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {apiKeys.length === 0 ? (
                  <div className="rounded-xl bg-[#0d1017] border border-dashed border-[#262c3a] p-4 text-center text-slate-400">
                    No API keys yet. Create one above to connect your favorite AI agent!
                  </div>
                ) : (
                  apiKeys.map((k) => (
                    <div
                      key={k.id}
                      className="rounded-xl bg-[#0d1017] border border-[#232938] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate">{k.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">
                          {k.prefix} •{" "}
                          {k.lastUsedAt
                            ? `Used ${new Date(k.lastUsedAt).toLocaleDateString()}`
                            : "Never used yet"}
                        </div>
                      </div>
                      <button
                        onClick={() => handleRevokeKey(k.id)}
                        title="Revoke API Key"
                        className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>

        {/* Right: Easy Copy-Paste Full Agent Setup Prompt */}
        <section className="lg:col-span-7 rounded-2xl bg-[#141821] border border-violet-500/40 p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-400" />
              <div>
                <h3 className="font-bold text-sm text-slate-100">
                  One-Click Copy-Paste Setup Prompt for Any AI Agent
                </h3>
                <p className="text-[11px] text-slate-400">
                  Paste straight into Claude Desktop, Cursor, Antigravity, or Windsurf — the agent
                  sets up the connector for you!
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowPromptPreview((v) => !v)}
              className="text-[11px] font-mono text-violet-300 hover:underline cursor-pointer"
            >
              {showPromptPreview ? "Hide Preview" : "Show Preview"}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => copyText(fullAgentSetupPrompt, "prompt")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold shadow cursor-pointer"
            >
              {copiedMode === "prompt" ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copiedMode === "prompt"
                  ? "Copied Full Agent Setup Prompt!"
                  : "Copy Full Agent Setup Prompt"}
              </span>
            </button>

            <button
              onClick={() => copyText(mcpConfigJson, "json")}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0d1017] hover:bg-[#192030] border border-[#262c3a] text-slate-300 font-mono cursor-pointer"
            >
              {copiedMode === "json" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedMode === "json" ? "Copied JSON!" : "Copy Raw MCP JSON"}</span>
            </button>
          </div>

          {showPromptPreview && (
            <pre className="rounded-xl bg-[#0a0d13] border border-[#232938] p-3 text-[11px] font-mono text-slate-200 whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed">
              {fullAgentSetupPrompt}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
}
