export type AppMode =
  | "breadboard"
  | "schematic"
  | "analysis"
  | "pcb3d"
  | "mcp"
  | "academy";

export type ComponentKind =
  | "vsource"
  | "resistor"
  | "capacitor"
  | "inductor"
  | "led"
  | "mosfet"
  | "potentiometer"
  | "mcu"
  | "ldr"
  | "buzzer"
  | "oled"
  | "motor"
  | "moisture"
  | "ground";

export interface CircuitComponent {
  id: string;
  kind: ComponentKind;
  label: string;
  x: number; // Breadboard canvas coordinates (0..820)
  y: number; // Breadboard canvas coordinates (0..400)
  schX: number; // Schematic coordinates (0..640)
  schY: number; // Schematic coordinates (0..380)
  value: number; // Primary numeric value (Ohms, Volts, uF, uH, etc.)
  unit: string;
  pins: string[];
  params?: {
    ledColor?: "emerald" | "amber" | "rose" | "cyan";
    forwardV?: number;
    maxPowerW?: number;
    rThetaJa?: number; // °C / W
    pwmDuty?: number; // 0..100
    pwmFreqHz?: number;
    wiperPct?: number; // 0..100 for potentiometer
    rdsOn?: number; // MOSFET on-resistance
    coilOhms?: number; // Motor / buzzer resistance
    currentLimitA?: number; // Bench PSU current limit
  };
  highlightedByAi?: boolean;
  optionalDropZone?: boolean;
  placed?: boolean;
}

export interface CircuitWire {
  id: string;
  fromComp: string;
  fromPin: string;
  toComp: string;
  toPin: string;
  color: string;
  netName?: string;
  highlightedByAi?: boolean;
}

export interface EnvironmentState {
  ambientTempC: number;
  lightLux: number;
  soilMoisturePct: number;
  tiltPitch: number;
  tiltRoll: number;
  batteryPct: number;
  beamBlocked: boolean;
}

export interface ComponentTelemetry {
  voltageDrop: number;
  nodeVPos: number;
  nodeVNeg: number;
  currentA: number;
  powerW: number;
  tempC: number;
  thermalRatio: number; // 0..1+
  soaWarning: boolean;
  litIntensity: number; // 0..1
  stateLabel: string;
}

export interface DrcIssue {
  id: string;
  severity: "error" | "warning";
  message: string;
  componentId?: string;
}

export interface BodePoint {
  freqHz: number;
  gainDb: number;
  phaseDeg: number;
}

export interface SimTelemetry {
  nodeVoltages: Record<string, number>;
  componentStats: Record<string, ComponentTelemetry>;
  wireCurrents: Record<string, { currentA: number; direction: 1 | -1 }>;
  totalCurrentA: number;
  totalPowerW: number;
  supplyVoltageV: number;
  estBatteryHours: number;
  cutoffFreqHz: number;
  drcIssues: DrcIssue[];
  bodeData: BodePoint[];
  monteCarloCurves: number[][];
  waveforms: {
    timeMs: number[];
    ch1Pwm: number[];
    ch2Analog: number[];
    ch3Current: number[];
    ch4Logic: number[];
  };
  i2cDecoded: { addr: string; reg: string; data: string }[];
  mcuPins: { pin: string; mode: string; value: string; level: number }[];
}

export interface CircuitProject {
  id: string;
  name: string;
  subtitle: string;
  category: "pro" | "kids" | "mcp";
  difficulty?: "Starter" | "Beginner" | "Intermediate" | "Pro";
  durationMin?: number;
  tags: string[];
  components: CircuitComponent[];
  wires: CircuitWire[];
  firmwareCpp: string;
  firmwarePython: string;
  blocks: {
    trigger: string;
    condition: string;
    actions: { color: string; icon: string; text: string }[];
  };
  questSteps?: {
    id: string;
    title: string;
    hint: string;
    checkType: "placed" | "beamBlocked" | "simRunning" | "alwaysDone";
    targetComponentId?: string;
  }[];
  kidExplainer?: string;
}
