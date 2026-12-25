import type { ComponentKind } from "./types";

export type GuideChapterId =
  | "breadboard"
  | "batteries"
  | "resistors"
  | "leds"
  | "sensors"
  | "mcus";

export interface GuideChapter {
  id: GuideChapterId;
  number: number;
  title: string;
  shortTitle: string;
  tagline: string;
  audioPath: string;
  transcript: string;
  keyTakeaways: string[];
  tryItTip: string;
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: "breadboard",
    number: 1,
    title: "How a Breadboard Works",
    shortTitle: "Breadboard",
    tagline: "Hidden copper rails & vertical strips — zero soldering required",
    audioPath: "/audio/guide/01-breadboard.mp3",
    transcript:
      "Welcome to FluxBench! A breadboard lets you build circuits without soldering. The top red rail and bottom blue rail carry power horizontally, while each numbered column connects five vertical holes together under the hood, split down the middle by the center trench.",
    keyTakeaways: [
      "Top Red (+) & Bottom Blue (−) rails run HORIZONTALLY across all 22 columns.",
      "Numbered columns (a–e and f–j) connect 5 holes VERTICALLY underneath.",
      "The center trench isolates top rows (a–e) from bottom rows (f–j) so DIP ICs straddle it safely.",
    ],
    tryItTip: "Hover over any breadboard column to see its 5 connected holes glow green!",
  },
  {
    id: "batteries",
    number: 2,
    title: "Batteries & Power Sources",
    shortTitle: "Batteries",
    tagline: "Voltage pushes current from (+) around the loop back to (−)",
    audioPath: "/audio/guide/02-batteries.mp3",
    transcript:
      "Every circuit starts with a power source. Whether you choose a 1.5 volt AA cell, a 3 volt coin battery, a rechargeable LiPo pack, or a 9 volt battery, connect the red plus terminal to your top power rail and the blue minus terminal to ground.",
    keyTakeaways: [
      "AA (1.5V) & CR2032 Coin (3V) are gentle; CR2032 has ~15Ω internal resistance.",
      "LiPo (3.7V) powers ESP32/Pico projects; 9V Battery powers higher-voltage circuits.",
      "Electricity MUST have a complete return path back to the blue (−) terminal to flow!",
    ],
    tryItTip: "Click a battery's red (+) pad, then click the top red breadboard rail to energize it.",
  },
  {
    id: "resistors",
    number: 3,
    title: "Resistors & Ohm's Law",
    shortTitle: "Resistors",
    tagline: "Narrow pipes that limit current so parts stay safe and cool",
    audioPath: "/audio/guide/03-resistors.mp3",
    transcript:
      "Think of a resistor like a narrow pipe for electricity. It slows down current so delicate components never burn out. Read its color bands to see its resistance in ohms, and always place one in series with an LED.",
    keyTakeaways: [
      "Ohm's Law: Current (I) = Voltage (V) ÷ Resistance (R).",
      "Color bands encode the value in Ohms (e.g., Orange-Orange-Brown = 330Ω).",
      "Higher Ω = less current & dimmer LED; lower Ω = more current & more heat!",
    ],
    tryItTip: "Select any resistor and slide its Resistance (Ω) to watch live color bands and current update!",
  },
  {
    id: "leds",
    number: 4,
    title: "LEDs, Polarity & Diodes",
    shortTitle: "LEDs & Diodes",
    tagline: "One-way electrical valves that turn current into light",
    audioPath: "/audio/guide/04-leds.mp3",
    transcript:
      "LEDs and diodes are one-way streets for electricity. Current flows only from the positive anode to the negative cathode. Connect an LED backwards and it stays dark. Connect it forward with a 220 or 330 ohm resistor and watch it glow!",
    keyTakeaways: [
      "Polarized: Red (+) Anode goes toward positive voltage; Blue (−) Cathode goes toward ground.",
      "LEDs drop ~2.0V and run best around 10–20 mA (over 30 mA triggers an overcurrent warning).",
      "1N4148 diodes block reverse current with a 0.7V forward drop—great for flyback protection.",
    ],
    tryItTip: "Try wiring a 9V battery → 330Ω Resistor → Green LED → Ground for a crisp ~20 mA glow!",
  },
  {
    id: "sensors",
    number: 5,
    title: "Switches, Knobs & Sensors",
    shortTitle: "Sensors",
    tagline: "Interact with circuits and measure light, heat, and distance",
    audioPath: "/audio/guide/05-sensors.mp3",
    transcript:
      "Switches, knobs, and sensors bring your circuits to life. Flip a slide switch to open or close a path, twist a potentiometer to dial voltage smoothly, or use light, temperature, and ultrasonic sensors to react to the real world.",
    keyTakeaways: [
      "Slide Switches physically break or complete the circuit path (double-click to flip!).",
      "Potentiometers act as tunable voltage dividers (0% to 100%).",
      "LDRs change resistance with light; TMP36 outputs 0.5V + 10mV per °C.",
    ],
    tryItTip: "Open the 3D PCB tab's Environment Sandbox to slide Ambient Temp & Light Lux live!",
  },
  {
    id: "mcus",
    number: 6,
    title: "Microcontrollers & Transistors",
    shortTitle: "MCUs & Power",
    tagline: "Programmable brains + electronic switches for high-power loads",
    audioPath: "/audio/guide/06-mcus.mp3",
    transcript:
      "Microcontrollers like the Raspberry Pi Pico, Arduino Uno, and ESP32 are tiny programmable brains. Their pins output digital signals and PWM waves, while MOSFETs and transistors act as fast electronic switches to drive motors, buzzers, and pumps.",
    keyTakeaways: [
      "ESP32-S3, Pi Pico (RP2040), and Arduino Uno run C++, MicroPython, or Visual Blocks.",
      "PWM switches a pin ON/OFF rapidly to smoothly dim LEDs or control servo angles.",
      "MOSFETs let a tiny 3.3V GPIO pin safely control heavy 12V motors and water pumps.",
    ],
    tryItTip: "Switch to Schematic & Code to inspect live GPIO pins, breakpoints, and Serial Plotter!",
  },
];

export interface ComponentKnowledge {
  title: string;
  summary: string;
  howToUse: string;
  analogy: string;
  typicalSpec: string;
  guideChapter: GuideChapterId;
}

export const COMPONENT_KNOWLEDGE: Record<ComponentKind, ComponentKnowledge> = {
  battery_aa: {
    title: "AA Alkaline Battery (1.5V)",
    summary: "Single cylindrical 1.5V cell providing steady low-voltage DC power for simple circuits.",
    howToUse: "Wire Red (+) to the top red breadboard rail and Blue (−) to the bottom blue ground rail. Stack multiple in series for 3V or 4.5V.",
    analogy: "A gentle water pump pushing electricity with 1.5V of pressure.",
    typicalSpec: "1.5 V • ~2400 mAh • 0.25 Ω ESR",
    guideChapter: "batteries",
  },
  battery_coin: {
    title: "CR2032 Coin Cell (3.0V)",
    summary: "Compact lithium coin battery with high internal resistance (~15Ω) that naturally limits current for wearable LEDs.",
    howToUse: "Connect (+) to an LED anode and (−) to cathode—ideal for pocket badges and low-power sensors.",
    analogy: "A tiny pocket-sized battery that's safe for small LEDs without melting them.",
    typicalSpec: "3.0 V • 225 mAh • 15 Ω ESR",
    guideChapter: "batteries",
  },
  battery_lipo: {
    title: "LiPo Battery Pack (3.7V)",
    summary: "Rechargeable high-discharge lithium-polymer pouch widely used in ESP32, Pi Pico, and portable robotics.",
    howToUse: "Connect Red (+) to your 3.3V/VBAT rail and Blue (−) to GND. Watch live estimated battery runtime in the 3D PCB Sandbox.",
    analogy: "A high-energy rechargeable backpack powering portable smart gadgets.",
    typicalSpec: "3.7 V nominal • 2000 mAh • 0.09 Ω ESR",
    guideChapter: "batteries",
  },
  battery_9v: {
    title: "9V Alkaline Battery",
    summary: "Classic rectangular 9V snap-top battery great for breadboard experiments, op-amps, buzzers, and motors.",
    howToUse: "Always pair with a 330Ω–470Ω series resistor when driving a standard 2V LED so current stays safely near 20 mA.",
    analogy: "A strong water tower giving plenty of voltage pressure for longer circuits.",
    typicalSpec: "9.0 V • ~550 mAh • 1.5 Ω ESR",
    guideChapter: "batteries",
  },
  vsource: {
    title: "Adjustable Bench Power Supply",
    summary: "Regulated DC supply with tunable voltage (3V–20V) and current limiting for testing circuits safely.",
    howToUse: "Dial voltage in the Inspector or Analysis Lab to test thermal behavior, SOA limits, and CC/CV protection.",
    analogy: "A precision lab faucet where you control both water pressure (V) and max flow (A).",
    typicalSpec: "3–20 V DC • Adjustable Current Limit",
    guideChapter: "batteries",
  },
  ground: {
    title: "Ground Reference (GND / 0V)",
    summary: "Defines the shared 0.00V reference node that completes the return path of a circuit.",
    howToUse: "Tie negative battery leads, MCU GND pins, and component return paths to the same ground rail.",
    analogy: "Sea level (0 meters) — every voltage is measured relative to Ground.",
    typicalSpec: "0.00 V Reference Node",
    guideChapter: "breadboard",
  },
  resistor: {
    title: "Fixed Resistor (Ω)",
    summary: "Limits electrical current and divides voltages according to Ohm's Law (V = I × R).",
    howToUse: "Not polarized—plug either direction across two different breadboard columns in series with an LED or sensor.",
    analogy: "A narrow section in a water pipe that slows down the flow.",
    typicalSpec: "10 Ω – 10 kΩ • 0.25 W rated • Live 4-band colors",
    guideChapter: "resistors",
  },
  capacitor: {
    title: "Electrolytic Capacitor (µF)",
    summary: "Stores electrical charge temporarily to smooth noisy voltage rails and build RC low-pass filters.",
    howToUse: "Place (+) to the signal or power rail and (−) to GND; check the Analysis Lab Bode Plot to see its cutoff frequency.",
    analogy: "A mini rechargeable water tank that smooths out splashes and pulses.",
    typicalSpec: "1 µF – 470 µF • Polarized (+ / −)",
    guideChapter: "resistors",
  },
  inductor: {
    title: "Toroidal Inductor (µH)",
    summary: "Coil of wire that stores energy in a magnetic field and resists sudden changes in current.",
    howToUse: "Used in buck converters, motor filters, and power stages to smooth switching current ripple.",
    analogy: "A heavy flywheel that resists sudden speed changes.",
    typicalSpec: "47 µH • Low DC ESR (0.35 Ω)",
    guideChapter: "resistors",
  },
  potentiometer: {
    title: "Rotary Potentiometer (10kΩ)",
    summary: "Three-terminal variable resistor whose center wiper pin outputs an adjustable fraction of the input voltage.",
    howToUse: "Wire Pin 1 to +V, Pin 3 to GND, and read variable voltage from center Wiper (W) to dim LEDs or feed an ADC.",
    analogy: "A dimmer knob or volume dial that smoothly splits voltage.",
    typicalSpec: "10 kΩ linear taper • 3 pins (1, W, 3)",
    guideChapter: "sensors",
  },
  switch: {
    title: "Slide Switch (SPST)",
    summary: "Mechanical toggle switch that physically opens (breaks) or closes (completes) an electrical path.",
    howToUse: "Wire in series with your battery or load. Double-click directly on the switch on the breadboard to flip ON/OFF live!",
    analogy: "A drawbridge — when lowered (Closed), cars (electrons) cross; when raised (Open), flow stops.",
    typicalSpec: "0.15 Ω Closed • Open Circuit OFF",
    guideChapter: "sensors",
  },
  button: {
    title: "Tactile Pushbutton",
    summary: "Momentary switch that connects its two terminals while pressed—great for games, pianos, and MCU inputs.",
    howToUse: "Wire between power/input and a pull-down resistor or LED. Double-click or use the Inspector to press.",
    analogy: "A doorbell button that rings only while you push it.",
    typicalSpec: "Momentary SPST • Low contact resistance",
    guideChapter: "sensors",
  },
  diode: {
    title: "Signal Diode (1N4148)",
    summary: "Allows current to flow in one direction (Anode → Cathode silver band) while blocking reverse current.",
    howToUse: "Use for reverse-polarity protection, rectifiers, and clamping inductive kickback from motors.",
    analogy: "A one-way check valve in a water pipe.",
    typicalSpec: "0.7 V Forward Drop • Fast Switching",
    guideChapter: "leds",
  },
  led: {
    title: "Light-Emitting Diode (LED)",
    summary: "Semiconductor diode that emits bright light when forward current flows from Anode (+) to Cathode (−).",
    howToUse: "Always put a 220Ω–470Ω resistor in series! Select the LED to switch between Red, Green, Amber, Cyan, or Violet.",
    analogy: "A tiny one-way lightbulb that needs a resistor bodyguard.",
    typicalSpec: "~2.0 V Vf • 10–20 mA optimal (30 mA max)",
    guideChapter: "leds",
  },
  rgb_led: {
    title: "Common-Cathode RGB LED",
    summary: "Combines Red, Green, and Blue LEDs inside one lens to mix millions of colors via PWM.",
    howToUse: "Connect GND to ground and drive R, G, and B pins through individual 220Ω resistors.",
    analogy: "Three mini colored spotlights shining through one frosted bulb.",
    typicalSpec: "4 Pins (R, G, B, GND) • 2.0–3.2 V",
    guideChapter: "leds",
  },
  mosfet: {
    title: "N-Channel Power MOSFET",
    summary: "Voltage-controlled high-speed electronic switch capable of driving heavy loads like motors and pumps.",
    howToUse: "Apply >2V to Gate (G) to connect Drain (D) to Source (S). Watch its live temperature in Thermal Camera mode!",
    analogy: "A power steering valve where a feather-light tap on the Gate opens a huge river of current.",
    typicalSpec: "TO-220 • Vth ≈ 1.6 V • Live Thermal SOA",
    guideChapter: "mcus",
  },
  bjt: {
    title: "NPN Transistor (2N2222)",
    summary: "Current-controlled bipolar transistor used as a small-signal switch or amplifier.",
    howToUse: "Feed a small current into Base (B) above 0.65V to allow larger current from Collector (C) to Emitter (E).",
    analogy: "A tiny lever that lets a weak signal switch a bigger load.",
    typicalSpec: "TO-92 NPN • Vbe ≈ 0.65 V",
    guideChapter: "mcus",
  },
  opamp: {
    title: "Dual Op-Amp (LM358)",
    summary: "High-gain analog amplifier & comparator that amplifies tiny sensor differences between IN+ and IN−.",
    howToUse: "Feed reference and sensor voltages to IN+ / IN− and read the amplified/compared signal at OUT.",
    analogy: "A precision balance scale that shouts HIGH if IN+ outweighs IN−.",
    typicalSpec: "8-Pin DIP • Comparator / Amplifier",
    guideChapter: "mcus",
  },
  mcu: {
    title: "ESP32-S3 Microcontroller",
    summary: "Dual-core 3.3V Wi-Fi/BLE microcontroller running C++ or MicroPython with PWM, ADC, and I2C buses.",
    howToUse: "Power via 3V3/GND (or let it supply 3.3V standalone) and wire PWM/D8/SDA pins to sensors and drivers.",
    analogy: "The programmable brain of modern smart IoT gadgets.",
    typicalSpec: "3.3 V Logic • PWM · ADC · I2C · Dual-Side Headers",
    guideChapter: "mcus",
  },
  rpi_pico: {
    title: "Raspberry Pi Pico (RP2040)",
    summary: "Popular dual-core ARM Cortex-M0+ board with MicroPython & C++ support and rich 3.3V GPIO headers.",
    howToUse: "Wire 3V3 or VBUS (5V) & GND to the breadboard rails, and connect GP0/GP2/PWM/D8 to LEDs, buzzers, or servos.",
    analogy: "A super-friendly tiny computer built for learning electronics and robotics.",
    typicalSpec: "RP2040 • 3.3 V Logic • 5V VBUS • 10 Active Pins",
    guideChapter: "mcus",
  },
  arduino_uno: {
    title: "Arduino Uno (ATmega328P)",
    summary: "Classic 5V maker & classroom microcontroller compatible with thousands of beginner tutorials and shields.",
    howToUse: "Use 5V & GND to power breadboard rails and drive LEDs, buzzers, and servos via PWM/D8 pins.",
    analogy: "The legendary starter microcontroller for makers and classrooms.",
    typicalSpec: "5.0 V Logic • AVR Core • Beginner Friendly",
    guideChapter: "mcus",
  },
  ldr: {
    title: "Light-Dependent Resistor (LDR)",
    summary: "Photoresistor whose resistance drops dramatically in bright light (~450Ω) and rises in darkness (~45kΩ).",
    howToUse: "Pair with a 10kΩ pull-down resistor to form a light-sensing voltage divider for nightlights or laser alarms.",
    analogy: "An electric eye that opens wider when bright light shines on it.",
    typicalSpec: "450 Ω (Bright) – 45 kΩ (Dark)",
    guideChapter: "sensors",
  },
  temp_sensor: {
    title: "Temperature Sensor (TMP36)",
    summary: "Precision analog sensor outputting a linear voltage of 0.5V + 10mV per °C.",
    howToUse: "Connect VCC & GND, read OUT voltage, and test across 5°C–55°C in the Environment Sandbox.",
    analogy: "An electronic thermometer that speaks in millivolts.",
    typicalSpec: "10 mV/°C • 0.75 V @ 25 °C",
    guideChapter: "sensors",
  },
  ultrasonic: {
    title: "Ultrasonic Distance Sensor (HC-SR04)",
    summary: "Bounces ultrasonic sound pulses off nearby objects to measure distance from 2 cm to 200 cm.",
    howToUse: "Power with 5V/GND and adjust the Object Distance slider in the Inspector to test obstacle detection.",
    analogy: "Bat echolocation in a tiny blue circuit board.",
    typicalSpec: "5 V • 2–200 cm Range",
    guideChapter: "sensors",
  },
  moisture: {
    title: "Soil Moisture Probe",
    summary: "Measures conductivity between two metal prongs to detect when a plant's soil is dry or watered.",
    howToUse: "Connect VCC and read SIG voltage—dry soil has high resistance, wet soil conducts easily.",
    analogy: "A thirsty-plant detector for automated watering.",
    typicalSpec: "1 kΩ (Wet) – 45 kΩ (Dry)",
    guideChapter: "sensors",
  },
  buzzer: {
    title: "Piezo Buzzer / Speaker",
    summary: "Vibrates a piezoelectric disc to generate clear tones, alarms, and musical melodies.",
    howToUse: "Wire (+) to a digital/PWM pin or battery and (−) to GND. Enable Sound 🔊 in the top toolbar to hear it live!",
    analogy: "A miniature electronic drum that buzzes at any pitch you send it.",
    typicalSpec: "3–5 V • Real Web Audio Synthesizer",
    guideChapter: "sensors",
  },
  motor: {
    title: "Brushed DC Motor",
    summary: "Converts electrical current into continuous spinning motion—speed increases with voltage and current.",
    howToUse: "Drive through a MOSFET or transistor (never directly from a weak MCU pin!) and check thermal load.",
    analogy: "The spinning muscle behind wheels, fans, and water pumps.",
    typicalSpec: "3–12 V • ~11.5 Ω Coil",
    guideChapter: "mcus",
  },
  servo: {
    title: "Micro Servo Motor (SG90)",
    summary: "Geared motor with built-in position feedback that rotates precisely between 0° and 180°.",
    howToUse: "Connect VCC (5V), GND, and PWM—slide the MCU PWM duty cycle to sweep the servo arm smoothly!",
    analogy: "A robotic wrist that turns to the exact angle you command.",
    typicalSpec: "5 V • 0°–180° PWM Angle Control",
    guideChapter: "mcus",
  },
  oled: {
    title: "I2C OLED Display (0x3C)",
    summary: "Crisp monochrome organic LED screen displaying live telemetry, waveforms, and sensor text over 2 I2C wires.",
    howToUse: "Connect VCC (3.3V), GND, and SDA—inspect decoded `0x3C` I2C packets live in the Oscilloscope dock!",
    analogy: "A tiny glowing dashboard for your electronics project.",
    typicalSpec: "3.3 V • I2C Addr 0x3C • ~18 mA",
    guideChapter: "mcus",
  },
  seven_seg: {
    title: "7-Segment LED Display",
    summary: "Displays bright glowing numeric digits (0–9) using seven individual LED bar segments.",
    howToUse: "Power (+) and (−) to light up a live voltage readout digit right on your breadboard.",
    analogy: "A classic digital alarm-clock number display.",
    typicalSpec: "3–5 V • High-Contrast Digit",
    guideChapter: "leds",
  },
};
