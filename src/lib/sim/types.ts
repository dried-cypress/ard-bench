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
  | "button"
  | "ground";

export interface CircuitComponent {
  id: string;
  kind: ComponentKind;
  label: string;
  x: number; // Breadboard canvas coordinates (0..820)
  y: number; // Breadboard canvas coordinates (0..400)
  schX: number; // Schematic coordinates (0..640)
  schY: number; // Schematic coordinates (0..380)
  value: number;
  unit: string;
  pins: string[];
  params?: {
    ledColor?: "emerald" | "amber" | "rose" | "cyan";
    forwardV?: number;
    maxPowerW?: number;
    rThetaJa?: number;
    pwmDuty?: number;
    pwmFreqHz?: number;
    wiperPct?: number;
    rdsOn?: number;
    coilOhms?: number;
    currentLimitA?: number;
    noteHz?: number;
    pressed?: boolean;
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
  beamBlockPct: number; // 0..100 continuous hand position
  activePianoKey: number | null; // 0..3 for Banana Piano
  trafficPhase: "GREEN" | "YELLOW" | "RED";
  reactionGo: boolean;
  soundEnabled: boolean;
}

export interface ComponentTelemetry {
  voltageDrop: number;
  nodeVPos: number;
  nodeVNeg: number;
  currentA: number;
  powerW: number;
  tempC: number;
  thermalRatio: number;
  soaWarning: boolean;
  litIntensity: number;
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
  buzzerActiveHz: number;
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
    thresholdValue?: number;
    actions: { color: string; icon: string; text: string }[];
  };
  questSteps?: {
    id: string;
    title: string;
    hint: string;
    checkType: "placed" | "beamBlocked" | "simRunning" | "alwaysDone" | "pianoPlayed" | "soilWatered" | "coolMosfet";
    targetComponentId?: string;
  }[];
  kidExplainer?: string;
}
