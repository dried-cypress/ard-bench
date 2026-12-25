export default function HomePage() {
  return (
    <main className="min-h-screen dot-grid flex flex-col items-center justify-center p-6 text-slate-100">
      <div className="max-w-2xl w-full rounded-2xl bg-[#161a23]/95 border border-[#262c3a] p-8 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-400 font-bold text-xl">
            ∿
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">FluxBench</h1>
            <p className="text-sm text-slate-400">
              Next-Generation Circuit Simulation Studio • MCP Enabled • Kids Academy
            </p>
          </div>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          Deployment pipeline verified on Vercel. Full interactive SPICE simulation workbench,
          4-channel oscilloscope, thermal heatmap lab, synchronized schematic &amp; debugger,
          3D PCB sensor sandbox, MCP server, and FluxBench Academy are being initialized.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-cyan-400">
            SPICE + MNA Engine
          </div>
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-amber-400">
            Thermal &amp; Bode Lab
          </div>
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-violet-400">
            MCP Endpoint: /api/mcp
          </div>
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-emerald-400">
            4-Ch Scope &amp; Logic
          </div>
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-sky-400">
            Kids Academy Mode
          </div>
          <div className="rounded-xl bg-[#0f1117] border border-[#262c3a] px-3 py-2 text-rose-400">
            3D PCB Sandbox
          </div>
        </div>
      </div>
    </main>
  );
}
