# FluxBench

Next-generation circuit simulation studio combining tactile breadboarding, SPICE-grade analog/digital analysis, thermal heatmaps, virtual instruments, a native **Model Context Protocol (MCP)** connector for AI-driven prototyping, and **FluxBench Academy** for kids, makers, and guided lessons.

## Stack
- **Next.js (App Router)** + **React 19** + **TypeScript** + **Tailwind CSS v4**
- **Built-in Simulation Engine**: Modified Nodal Analysis (MNA) DC/transient solver, thermal power-dissipation estimator, AC frequency response (Bode), Monte Carlo sweeps, and virtual oscilloscope/logic analyzer.
- **Native MCP Server Endpoint**: `/api/mcp` (JSON-RPC 2.0) for AI agents to create, wire, simulate, and verify prototypes.
- **FluxBench Academy**: Adaptive `Kids Mode ⇄ Pro Dark` experience with visual `Blocks ⇄ Python/C++` coding and interactive guided quests.

## Local Development
```bash
npm install
npm run dev
```
