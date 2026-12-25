import type { EnvironmentState, LiveCodeOverrides } from "./types";

/**
 * Lightweight, safe in-browser firmware interpreter for Arduino C++ and MicroPython.
 * Evaluates user-edited values (analogWrite / duty_pct, tone, delay / sleep,
 * digitalWrite, oled/lcd.print, and threshold conditions) and feeds them straight
 * into the live MNA simulation loop!
 */
export function evaluateFirmwareCode(
  code: string,
  lang: "cpp" | "python",
  env: EnvironmentState
): LiveCodeOverrides {
  const errors: string[] = [];
  const actions: string[] = [];
  let pwmDutyOverride: number | undefined;
  let toneHzOverride: number | undefined;
  let delayMsOverride: number | undefined;
  let d8Override: boolean | null = null;
  let lcdLineOverride: string | undefined;

  if (!code.trim()) {
    return { parsedSummary: "Idle (empty firmware)", errors };
  }

  // Basic syntax sanity check for unmatched braces in C++
  if (lang === "cpp") {
    const opens = (code.match(/\{/g) || []).length;
    const closes = (code.match(/\}/g) || []).length;
    if (opens !== closes) {
      errors.push(`Unbalanced braces: ${opens} '{' vs ${closes} '}'`);
    }
  }

  // 1. Parse explicit PWM duty values: analogWrite(pin, 128) or duty_pct(75)
  const analogWriteMatch = code.match(/analogWrite\s*\([^,]+,\s*(\d+)\s*\)/i);
  if (analogWriteMatch) {
    const raw = Number(analogWriteMatch[1]);
    pwmDutyOverride = Math.max(5, Math.min(98, Math.round((raw / 255) * 100)));
    actions.push(`PWM=${pwmDutyOverride}%`);
  }
  const pyDutyMatch = code.match(/duty_pct\s*\(\s*(\d+)\s*\)/i);
  if (pyDutyMatch) {
    pwmDutyOverride = Math.max(5, Math.min(98, Number(pyDutyMatch[1])));
    actions.push(`PWM=${pwmDutyOverride}%`);
  }

  // 2. Parse timing delays: delay(500) or sleep(0.5)
  const delayMatch = code.match(/delay\s*\(\s*(\d+)\s*\)/i);
  if (delayMatch) {
    delayMsOverride = Math.max(150, Math.min(6000, Number(delayMatch[1])));
    actions.push(`Cycle=${delayMsOverride}ms`);
  } else {
    const sleepMatch = code.match(/sleep\s*\(\s*([\d.]+)\s*\)/i);
    if (sleepMatch) {
      delayMsOverride = Math.max(150, Math.min(6000, Math.round(Number(sleepMatch[1]) * 1000)));
      actions.push(`Cycle=${delayMsOverride}ms`);
    }
  }

  // 3. Parse tone frequency: tone(8, 1200) or buzzer.tone(pin=8, hz=660)
  const toneCpp = code.match(/tone\s*\([^,]+,\s*(\d+)\s*\)/i);
  const tonePy = code.match(/hz\s*=\s*(\d+)/i);
  if (toneCpp) {
    toneHzOverride = Math.max(120, Math.min(4000, Number(toneCpp[1])));
    actions.push(`Tone=${toneHzOverride}Hz`);
  } else if (tonePy) {
    toneHzOverride = Math.max(120, Math.min(4000, Number(tonePy[1])));
    actions.push(`Tone=${toneHzOverride}Hz`);
  }

  // 4. Parse explicit threshold conditions against live EnvironmentState
  const lightIf = code.match(/(?:lightLevel|light_level)\s*<\s*(\d+)/i);
  if (lightIf) {
    const thresh = Number(lightIf[1]);
    const simAdc = env.beamBlocked ? 80 : Math.min(1023, Math.round(env.lightLux * 1.3));
    d8Override = simAdc < thresh;
    actions.push(`LDR ${simAdc}<${thresh} ⇒ ${d8Override ? "HIGH" : "LOW"}`);
  }

  const soilIf = code.match(/(?:soilPct|soil)\s*<\s*(\d+)/i);
  if (soilIf) {
    const thresh = Number(soilIf[1]);
    d8Override = env.soilMoisturePct < thresh;
    actions.push(`Soil ${Math.round(env.soilMoisturePct)}%<${thresh}% ⇒ ${d8Override ? "ON" : "OFF"}`);
  }

  // Direct digitalWrite override if no conditional sensor matched
  if (d8Override === null) {
    const directHigh = /digitalWrite\s*\(\s*(?:8|D8|PIN_D8|PIN_GPIO12)\s*,\s*HIGH\s*\)/i.test(code);
    const directLow = /digitalWrite\s*\(\s*(?:8|D8|PIN_D8|PIN_GPIO12)\s*,\s*LOW\s*\)/i.test(code);
    if (directHigh && !directLow) {
      d8Override = true;
      actions.push("D8=HIGH");
    } else if (directLow && !directHigh) {
      d8Override = false;
      actions.push("D8=LOW");
    }
  }

  // 5. Parse custom LCD / OLED text: lcd.print("Hello!") or oled.print("...")
  const printMatch = code.match(/(?:lcd|oled)\.(?:print|show)\s*\(\s*["']([^"']{2,24})["']\s*\)/i);
  if (printMatch) {
    lcdLineOverride = printMatch[1];
    actions.push(`Display="${lcdLineOverride}"`);
  }

  return {
    pwmDutyOverride,
    toneHzOverride,
    delayMsOverride,
    d8Override,
    lcdLineOverride,
    parsedSummary:
      errors.length > 0
        ? `Syntax issue: ${errors[0]}`
        : actions.length > 0
        ? `Live Executed: ${actions.join(" • ")}`
        : "Firmware parsed & synced to clock",
    errors,
  };
}
