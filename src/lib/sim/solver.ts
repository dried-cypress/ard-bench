import type {
  BodePoint,
  CircuitComponent,
  CircuitWire,
  ComponentTelemetry,
  DrcIssue,
  EnvironmentState,
  SimTelemetry,
} from "./types";

class DisjointSet {
  private parent = new Map<string, string>();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  if (n === 0) return [];
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (Math.abs(factor) < 1e-15) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    const diag = M[i][i];
    x[i] = Math.abs(diag) > 1e-12 ? sum / diag : 0;
  }
  return x;
}

function pinKey(compId: string, pin: string): string {
  return `${compId}:${pin}`;
}

export function runCircuitSimulation(
  components: CircuitComponent[],
  wires: CircuitWire[],
  env: EnvironmentState,
  simTimeSec: number
): SimTelemetry {
  const activeComponents = components.filter((c) => c.placed !== false);
  const compMap = new Map(activeComponents.map((c) => [c.id, c]));
  const ds = new DisjointSet();

  for (const c of activeComponents) {
    for (const p of c.pins) {
      ds.find(pinKey(c.id, p));
    }
  }

  for (const w of wires) {
    if (compMap.has(w.fromComp) && compMap.has(w.toComp)) {
      ds.union(pinKey(w.fromComp, w.fromPin), pinKey(w.toComp, w.toPin));
    }
  }

  // Ground net resolution
  let gndRoot: string | null = null;
  for (const c of activeComponents) {
    if (c.kind === "ground") {
      const r = ds.find(pinKey(c.id, c.pins[0] ?? "GND"));
      if (!gndRoot) gndRoot = r;
      else ds.union(gndRoot, r);
    } else if (c.pins.includes("GND")) {
      const r = ds.find(pinKey(c.id, "GND"));
      if (!gndRoot) gndRoot = r;
      else ds.union(gndRoot, r);
    } else if (c.kind === "vsource" && c.pins.includes("-")) {
      const r = ds.find(pinKey(c.id, "-"));
      if (!gndRoot) gndRoot = r;
      else ds.union(gndRoot, r);
    }
  }
  if (gndRoot) gndRoot = ds.find(gndRoot);

  const netToIndex = new Map<string, number>();
  const allRoots = new Set<string>();
  for (const c of activeComponents) {
    for (const p of c.pins) {
      allRoots.add(ds.find(pinKey(c.id, p)));
    }
  }
  for (const r of allRoots) {
    if (r !== gndRoot) {
      netToIndex.set(r, netToIndex.size);
    }
  }

  const numNodes = netToIndex.size;

  type VBranch = {
    compId: string;
    posNet: string;
    negNet: string;
    voltage: number;
    currentLimitA: number;
  };
  const vBranches: VBranch[] = [];

  const batteryFactor = 0.82 + (env.batteryPct / 100) * 0.22;
  let primarySupplyV = 5.0;
  let primaryPwmDuty = 62;
  let primaryPwmFreqHz = 1000;

  const isBeamBroken = env.beamBlocked || env.beamBlockPct >= 50;
  const hasTrafficPins = activeComponents.some(
    (c) => c.kind === "mcu" && c.pins.includes("RED") && c.pins.includes("GRN")
  );
  const hasPianoKey = env.activePianoKey !== null;

  for (const c of activeComponents) {
    if (c.kind === "vsource") {
      const posNet = ds.find(pinKey(c.id, c.pins[0] ?? "+"));
      const negNet = ds.find(pinKey(c.id, c.pins[1] ?? "-"));
      const v = c.value * batteryFactor;
      primarySupplyV = v;
      vBranches.push({
        compId: c.id,
        posNet,
        negNet,
        voltage: v,
        currentLimitA: c.params?.currentLimitA ?? 3.0,
      });
    } else if (c.kind === "mcu") {
      const vccPin = c.pins.includes("3V3") ? "3V3" : c.pins.includes("5V") ? "5V" : null;
      const gndPin = c.pins.includes("GND") ? "GND" : c.pins[c.pins.length - 1];
      const railV = (c.value || 3.3) * Math.min(1.02, batteryFactor);
      primarySupplyV = railV;
      primaryPwmDuty = c.params?.pwmDuty ?? 62;
      primaryPwmFreqHz = c.params?.pwmFreqHz ?? 1000;

      if (vccPin) {
        vBranches.push({
          compId: `${c.id}_rail`,
          posNet: ds.find(pinKey(c.id, vccPin)),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: railV,
          currentLimitA: 0.6,
        });
      }
      if (c.pins.includes("PWM")) {
        const effectiveV = railV * (primaryPwmDuty / 100);
        vBranches.push({
          compId: `${c.id}_pwm`,
          posNet: ds.find(pinKey(c.id, "PWM")),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: effectiveV,
          currentLimitA: 0.04,
        });
      }
      if (c.pins.includes("D8")) {
        const alarmOn =
          isBeamBroken ||
          env.lightLux < 150 ||
          env.soilMoisturePct < 35 ||
          hasPianoKey ||
          env.reactionGo;
        vBranches.push({
          compId: `${c.id}_d8`,
          posNet: ds.find(pinKey(c.id, "D8")),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: alarmOn ? railV : 0.02,
          currentLimitA: 0.04,
        });
      }
      // Traffic Light real dynamic pin switching!
      if (c.pins.includes("RED")) {
        vBranches.push({
          compId: `${c.id}_red`,
          posNet: ds.find(pinKey(c.id, "RED")),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: env.trafficPhase === "RED" ? railV : 0.02,
          currentLimitA: 0.04,
        });
      }
      if (c.pins.includes("YEL")) {
        vBranches.push({
          compId: `${c.id}_yel`,
          posNet: ds.find(pinKey(c.id, "YEL")),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: env.trafficPhase === "YELLOW" ? railV : 0.02,
          currentLimitA: 0.04,
        });
      }
      if (c.pins.includes("GRN")) {
        vBranches.push({
          compId: `${c.id}_grn`,
          posNet: ds.find(pinKey(c.id, "GRN")),
          negNet: ds.find(pinKey(c.id, gndPin)),
          voltage: env.trafficPhase === "GREEN" ? railV : 0.02,
          currentLimitA: 0.04,
        });
      }
    }
  }

  const size = numNodes + vBranches.length;
  let nodeV = new Array<number>(numNodes).fill(0);
  let branchI = new Array<number>(vBranches.length).fill(0);

  for (let iter = 0; iter < 3; iter++) {
    const A: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    const b = new Array<number>(size).fill(0);

    for (let i = 0; i < numNodes; i++) {
      A[i][i] += 1e-7;
    }

    const stampResistor = (netA: string, netB: string, ohms: number) => {
      const g = 1 / Math.max(0.05, ohms);
      const ia = netToIndex.get(netA);
      const ib = netToIndex.get(netB);
      if (ia !== undefined) A[ia][ia] += g;
      if (ib !== undefined) A[ib][ib] += g;
      if (ia !== undefined && ib !== undefined) {
        A[ia][ib] -= g;
        A[ib][ia] -= g;
      }
    };

    const stampCurrentSource = (fromNet: string, toNet: string, amps: number) => {
      const ia = netToIndex.get(fromNet);
      const ib = netToIndex.get(toNet);
      if (ia !== undefined) b[ia] -= amps;
      if (ib !== undefined) b[ib] += amps;
    };

    const getNetV = (net: string) => {
      const idx = netToIndex.get(net);
      return idx === undefined ? 0 : nodeV[idx];
    };

    for (const c of activeComponents) {
      const p0 = c.pins[0] ? ds.find(pinKey(c.id, c.pins[0])) : null;
      const p1 = c.pins[1] ? ds.find(pinKey(c.id, c.pins[1])) : null;
      const p2 = c.pins[2] ? ds.find(pinKey(c.id, c.pins[2])) : null;

      if (c.kind === "resistor" && p0 && p1) {
        stampResistor(p0, p1, Math.max(1, c.value));
      } else if (c.kind === "inductor" && p0 && p1) {
        stampResistor(p0, p1, 0.35);
      } else if (c.kind === "capacitor" && p0 && p1) {
        stampResistor(p0, p1, 2_000_000);
      } else if (c.kind === "button" && p0 && p1) {
        const closed = c.params?.pressed || hasPianoKey || env.reactionGo;
        stampResistor(p0, p1, closed ? 0.5 : 5_000_000);
      } else if (c.kind === "potentiometer" && p0 && p1) {
        const wiper = Math.max(0.02, Math.min(0.98, (c.params?.wiperPct ?? 50) / 100));
        const totalR = Math.max(100, c.value || 10000);
        if (p2) {
          stampResistor(p0, p1, totalR * wiper);
          stampResistor(p1, p2, totalR * (1 - wiper));
        } else {
          stampResistor(p0, p1, totalR * wiper);
        }
      } else if (c.kind === "ldr" && p0 && p1) {
        const effLux = isBeamBroken ? 12 : Math.max(20, env.lightLux * (1 - env.beamBlockPct / 130));
        const ldrOhms = Math.max(350, Math.min(80_000, 180_000 / Math.max(4, effLux)));
        stampResistor(p0, p1, ldrOhms);
      } else if (c.kind === "moisture" && p0 && p1) {
        const ohms = 45_000 - (env.soilMoisturePct / 100) * 43_000;
        stampResistor(p0, p1, Math.max(1000, ohms));
      } else if (c.kind === "led" && p0 && p1) {
        const vf = c.params?.forwardV ?? 2.0;
        const vd = getNetV(p0) - getNetV(p1);
        if (iter === 0 || vd >= vf * 0.72) {
          const rOn = 18;
          stampResistor(p0, p1, rOn);
          stampCurrentSource(p1, p0, vf / rOn);
        } else {
          stampResistor(p0, p1, 5_000_000);
        }
      } else if (c.kind === "mosfet" && p0 && p1 && p2) {
        const vgs = getNetV(p0) - getNetV(p2);
        const vth = 1.6;
        const rdsOn = c.params?.rdsOn ?? 0.65;
        stampResistor(p0, p2, 10_000_000);
        if (iter === 0 || vgs > vth) {
          const overdrive = Math.max(0.25, vgs - vth);
          const channelR = Math.min(500, rdsOn * (2.6 / overdrive));
          stampResistor(p1, p2, channelR);
        } else {
          stampResistor(p1, p2, 5_000_000);
        }
      } else if (c.kind === "motor" && p0 && p1) {
        const coilR = c.params?.coilOhms ?? 11.5;
        stampResistor(p0, p1, coilR);
      } else if (c.kind === "buzzer" && p0 && p1) {
        const coilR = c.params?.coilOhms ?? 180;
        stampResistor(p0, p1, coilR);
      } else if (c.kind === "oled" && p0 && p1) {
        stampResistor(p0, p1, 185);
      }
    }

    vBranches.forEach((vb, k) => {
      const row = numNodes + k;
      const ip = netToIndex.get(vb.posNet);
      const ineg = netToIndex.get(vb.negNet);
      if (ip !== undefined) {
        A[ip][row] += 1;
        A[row][ip] += 1;
      }
      if (ineg !== undefined) {
        A[ineg][row] -= 1;
        A[row][ineg] -= 1;
      }
      A[row][row] -= 0.08;
      b[row] = vb.voltage;
    });

    const sol = solveLinearSystem(A, b);
    const nextNodeV = sol.slice(0, numNodes);
    nodeV = nodeV.map((oldV, idx) =>
      iter === 0 ? nextNodeV[idx] : oldV * 0.35 + nextNodeV[idx] * 0.65
    );
    branchI = sol.slice(numNodes);
  }

  const getSolvedNetV = (net: string): number => {
    const idx = netToIndex.get(net);
    return idx === undefined ? 0 : nodeV[idx];
  };

  const componentStats: Record<string, ComponentTelemetry> = {};
  const drcIssues: DrcIssue[] = [];
  let totalCurrentA = 0;
  let totalPowerW = 0;
  let buzzerActiveHz = 0;

  let sampleR = 1000;
  let sampleC = 10e-6;

  for (const c of activeComponents) {
    const p0 = c.pins[0] ? ds.find(pinKey(c.id, c.pins[0])) : "";
    const p1 = c.pins[1] ? ds.find(pinKey(c.id, c.pins[1])) : "";
    const p2 = c.pins[2] ? ds.find(pinKey(c.id, c.pins[2])) : "";
    const v0 = p0 ? getSolvedNetV(p0) : 0;
    const v1 = p1 ? getSolvedNetV(p1) : 0;
    const v2 = p2 ? getSolvedNetV(p2) : 0;

    let vDrop = Math.abs(v0 - v1);
    let currentA = 0;
    let powerW = 0;
    let litIntensity = 0;
    let stateLabel = "OK";

    if (c.kind === "resistor") {
      sampleR = Math.max(10, c.value);
      currentA = vDrop / Math.max(1, c.value);
      powerW = vDrop * currentA;
      stateLabel = `${(currentA * 1000).toFixed(1)} mA`;
    } else if (c.kind === "capacitor") {
      sampleC = Math.max(1e-9, (c.value || 10) * 1e-6);
      currentA = vDrop / 2_000_000;
      powerW = 0;
      stateLabel = `${vDrop.toFixed(2)} V`;
    } else if (c.kind === "inductor") {
      currentA = vDrop / 0.35;
      powerW = vDrop * currentA;
      stateLabel = `${(currentA * 1000).toFixed(0)} mA`;
    } else if (c.kind === "button") {
      const closed = c.params?.pressed || hasPianoKey || env.reactionGo;
      currentA = closed ? vDrop / 0.5 : 0;
      litIntensity = closed ? 1 : 0;
      stateLabel = closed ? "PRESSED" : "OPEN";
    } else if (c.kind === "potentiometer") {
      const totalR = Math.max(100, c.value || 10000);
      const wiper = Math.max(0.02, Math.min(0.98, (c.params?.wiperPct ?? 50) / 100));
      currentA = vDrop / (totalR * wiper);
      powerW = vDrop * currentA;
      stateLabel = `${Math.round(wiper * 100)}% • ${v1.toFixed(2)} V`;
    } else if (c.kind === "ldr") {
      const effLux = isBeamBroken ? 12 : Math.max(20, env.lightLux * (1 - env.beamBlockPct / 130));
      const ldrOhms = Math.max(350, Math.min(80_000, 180_000 / Math.max(4, effLux)));
      currentA = vDrop / ldrOhms;
      powerW = vDrop * currentA;
      stateLabel = isBeamBroken ? "BLOCKED!" : `${Math.round(effLux)} lx`;
    } else if (c.kind === "moisture") {
      const ohms = Math.max(1000, 45_000 - (env.soilMoisturePct / 100) * 43_000);
      currentA = vDrop / ohms;
      powerW = vDrop * currentA;
      stateLabel = `${Math.round(env.soilMoisturePct)}% Wet`;
    } else if (c.kind === "led") {
      const vf = c.params?.forwardV ?? 2.0;
      const forward = v0 - v1;
      if (forward > vf * 0.72) {
        currentA = Math.max(0, (forward - vf) / 18);
        powerW = forward * currentA;
        litIntensity = Math.min(1, currentA / 0.015);
        stateLabel = `${(currentA * 1000).toFixed(1)} mA ON`;
        if (currentA > 0.032) {
          drcIssues.push({
            id: `overcurrent-${c.id}`,
            severity: "warning",
            message: `${c.label} drawing ${(currentA * 1000).toFixed(0)} mA (>30 mA rated) — increase series resistor.`,
            componentId: c.id,
          });
        }
      } else {
        stateLabel = "OFF";
      }
    } else if (c.kind === "mosfet") {
      const vgs = v0 - v2;
      const vds = Math.abs(v1 - v2);
      vDrop = vds;
      const rdsOn = c.params?.rdsOn ?? 0.65;
      if (vgs > 1.6) {
        const overdrive = Math.max(0.25, vgs - 1.6);
        const channelR = Math.min(500, rdsOn * (2.6 / overdrive));
        currentA = vds / channelR;
        powerW = vds * currentA + currentA * currentA * 0.42;
        litIntensity = Math.min(1, currentA / 1.0);
        stateLabel = `ON • Vgs ${vgs.toFixed(1)}V`;
      } else {
        stateLabel = `CUTOFF • Vgs ${vgs.toFixed(1)}V`;
      }
    } else if (c.kind === "motor") {
      const coilR = c.params?.coilOhms ?? 11.5;
      currentA = vDrop / coilR;
      powerW = vDrop * currentA;
      litIntensity = Math.min(1, currentA / 0.9);
      stateLabel = `${Math.round(litIntensity * 2400)} RPM`;
    } else if (c.kind === "buzzer") {
      const coilR = c.params?.coilOhms ?? 180;
      currentA = vDrop / coilR;
      powerW = vDrop * currentA;
      litIntensity = vDrop > 1.2 ? 1 : 0;
      if (litIntensity > 0.5) {
        const pianoNotes = [261.63, 329.63, 392.0, 523.25];
        buzzerActiveHz =
          env.activePianoKey !== null ? pianoNotes[env.activePianoKey] ?? 440 : 880;
      }
      stateLabel = litIntensity > 0.5 ? (env.activePianoKey !== null ? `NOTE ${Math.round(buzzerActiveHz)}Hz` : "SIREN ON") : "SILENT";
    } else if (c.kind === "oled") {
      currentA = vDrop / 185;
      powerW = vDrop * currentA;
      litIntensity = vDrop > 2.2 ? 1 : 0;
      stateLabel = litIntensity > 0.5 ? "I2C 0x3C OK" : "NO PWR";
    } else if (c.kind === "vsource") {
      const idx = vBranches.findIndex((vb) => vb.compId === c.id);
      currentA = idx >= 0 ? Math.abs(branchI[idx]) : 0;
      powerW = vDrop * currentA;
      totalCurrentA += currentA;
      totalPowerW += powerW;
      stateLabel = `${vDrop.toFixed(2)} V / ${currentA.toFixed(2)} A`;
    } else if (c.kind === "mcu") {
      const idx = vBranches.findIndex((vb) => vb.compId === `${c.id}_rail`);
      const railI = idx >= 0 ? Math.abs(branchI[idx]) : 0.045;
      currentA = railI + 0.038;
      powerW = (c.value || 3.3) * currentA;
      totalCurrentA += currentA;
      totalPowerW += powerW;
      litIntensity = 1;
      stateLabel = hasTrafficPins
        ? `SIGNAL: ${env.trafficPhase}`
        : `PWM ${c.params?.pwmDuty ?? 62}%`;
    } else if (c.kind === "ground") {
      stateLabel = "0.00 V REF";
    }

    const maxPowerW =
      c.params?.maxPowerW ?? (c.kind === "mosfet" ? 1.6 : c.kind === "resistor" ? 0.25 : 2.5);
    const rThetaJa =
      c.params?.rThetaJa ?? (c.kind === "mosfet" ? 34 : c.kind === "resistor" ? 95 : 22);
    const tempC = env.ambientTempC + powerW * rThetaJa;
    const thermalRatio = Math.min(1.5, Math.max(0, (tempC - env.ambientTempC) / 68));
    const soaWarning =
      tempC >= 75 || (c.kind !== "vsource" && c.kind !== "motor" && powerW > maxPowerW);

    if (soaWarning) {
      drcIssues.push({
        id: `thermal-${c.id}`,
        severity: tempC >= 95 ? "error" : "warning",
        message: `${c.label} at ${tempC.toFixed(1)} °C (${powerW.toFixed(2)} W) — approaching thermal SOA limit.`,
        componentId: c.id,
      });
    }

    componentStats[c.id] = {
      voltageDrop: Number(vDrop.toFixed(3)),
      nodeVPos: Number(v0.toFixed(3)),
      nodeVNeg: Number(v1.toFixed(3)),
      currentA: Number(currentA.toFixed(4)),
      powerW: Number(powerW.toFixed(3)),
      tempC: Number(tempC.toFixed(1)),
      thermalRatio,
      soaWarning,
      litIntensity,
      stateLabel,
    };
  }

  if (totalCurrentA === 0) {
    totalCurrentA = Object.values(componentStats).reduce((acc, s) => Math.max(acc, s.currentA), 0);
    totalPowerW = Object.values(componentStats).reduce((acc, s) => acc + s.powerW, 0);
  }

  const wireCurrents: Record<string, { currentA: number; direction: 1 | -1 }> = {};
  for (const w of wires) {
    const sFrom = componentStats[w.fromComp];
    const sTo = componentStats[w.toComp];
    const netFrom = ds.find(pinKey(w.fromComp, w.fromPin));
    const vNet = getSolvedNetV(netFrom);
    const estI = Math.max(sFrom?.currentA ?? 0, sTo?.currentA ?? 0, vNet > 0.2 ? 0.012 : 0);
    wireCurrents[w.id] = {
      currentA: estI,
      direction: vNet >= 0.05 ? 1 : -1,
    };
  }

  const nodeVoltages: Record<string, number> = {};
  for (const c of activeComponents) {
    for (const p of c.pins) {
      nodeVoltages[pinKey(c.id, p)] = Number(getSolvedNetV(ds.find(pinKey(c.id, p))).toFixed(2));
    }
  }

  const fc = Math.max(120, Math.min(250_000, 1 / (2 * Math.PI * sampleR * sampleC)));
  const bodeData: BodePoint[] = [];
  const freqSteps = 32;
  for (let i = 0; i < freqSteps; i++) {
    const exp = 1 + (i / (freqSteps - 1)) * 5;
    const f = Math.pow(10, exp);
    const ratio = f / fc;
    const mag = 1 / Math.sqrt(1 + ratio * ratio);
    const gainDb = 20 * Math.log10(Math.max(1e-4, mag));
    const phaseDeg = -Math.atan(ratio) * (180 / Math.PI);
    bodeData.push({
      freqHz: f,
      gainDb: Number(gainDb.toFixed(2)),
      phaseDeg: Number(phaseDeg.toFixed(1)),
    });
  }

  const tolerances = [-0.18, -0.13, -0.09, -0.05, -0.02, 0.02, 0.06, 0.1, 0.14, 0.19];
  const monteCarloCurves = tolerances.map((delta, idx) => {
    const fcVar = fc * (1 + delta);
    const passbandOffset = (idx - 4.5) * 0.45;
    return bodeData.map((pt) => {
      const ratio = pt.freqHz / fcVar;
      const mag = 1 / Math.sqrt(1 + ratio * ratio);
      return Number((passbandOffset + 20 * Math.log10(Math.max(1e-4, mag))).toFixed(2));
    });
  });

  const samples = 120;
  const timeMs: number[] = [];
  const ch1Pwm: number[] = [];
  const ch2Analog: number[] = [];
  const ch3Current: number[] = [];
  const ch4Logic: number[] = [];

  const dutyFrac = primaryPwmDuty / 100;
  const periodMs = 1000 / Math.max(100, primaryPwmFreqHz);
  const phaseShift = (simTimeSec * 1.4) % periodMs;
  let rcState = primarySupplyV * dutyFrac;
  const alpha = Math.min(0.45, Math.max(0.06, 0.16 * (1000 / Math.max(200, sampleR))));

  for (let i = 0; i < samples; i++) {
    const tm = (i / (samples - 1)) * 4.0;
    timeMs.push(Number(tm.toFixed(3)));
    const cyc = ((tm + phaseShift) % periodMs) / periodMs;
    const pwmV = cyc < dutyFrac ? primarySupplyV : 0;
    rcState = rcState + alpha * (pwmV - rcState);
    const rippleI = totalCurrentA * (0.78 + 0.35 * (cyc < dutyFrac ? 1 : 0.2));
    const bit = ((Math.floor(i / 4) * 7 + 3) % 5) < 2 ? 1 : 0;

    ch1Pwm.push(Number(pwmV.toFixed(3)));
    ch2Analog.push(Number(rcState.toFixed(3)));
    ch3Current.push(Number(rippleI.toFixed(3)));
    ch4Logic.push(bit);
  }

  const usableMah = 2000 * (env.batteryPct / 100);
  const estBatteryHours = totalCurrentA > 0.002 ? usableMah / (totalCurrentA * 1000) : 99.9;

  return {
    nodeVoltages,
    componentStats,
    wireCurrents,
    totalCurrentA: Number(totalCurrentA.toFixed(3)),
    totalPowerW: Number(totalPowerW.toFixed(2)),
    supplyVoltageV: Number(primarySupplyV.toFixed(2)),
    estBatteryHours: Number(Math.min(999, estBatteryHours).toFixed(1)),
    cutoffFreqHz: Number(fc.toFixed(0)),
    drcIssues,
    bodeData,
    monteCarloCurves,
    waveforms: { timeMs, ch1Pwm, ch2Analog, ch3Current, ch4Logic },
    i2cDecoded: [
      { addr: "0x3C", reg: "OLED_FRAME", data: `V=${primarySupplyV.toFixed(2)}V` },
      { addr: "0x48", reg: "TEMP_REG", data: `${env.ambientTempC.toFixed(1)}°C` },
      { addr: "0x23", reg: "LUX_DATA", data: `${Math.round(isBeamBroken ? 12 : env.lightLux)} lx` },
    ],
    mcuPins: [
      { pin: "GPIO4", mode: "PWM", value: `${primaryPwmDuty}%`, level: primaryPwmDuty / 100 },
      {
        pin: "GPIO12",
        mode: "OUT",
        value: isBeamBroken || env.soilMoisturePct < 35 ? "HIGH 3.3V" : "LOW 0.0V",
        level: isBeamBroken || env.soilMoisturePct < 35 ? 1 : 0,
      },
      {
        pin: "ADC0",
        mode: "ANALOG",
        value: `${(primarySupplyV * (isBeamBroken ? 0.18 : 0.76)).toFixed(2)} V`,
        level: isBeamBroken ? 0.18 : 0.76,
      },
      { pin: "I2C_SDA", mode: "BUS", value: "0x3C ACK", level: 0.85 },
    ],
    buzzerActiveHz,
  };
}
