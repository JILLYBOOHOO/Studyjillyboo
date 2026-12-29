import { useMemo, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  Code2,
  Cpu,
  FlaskConical,
  HeartPulse,
  Network,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { AdaptiveDnaModality, SmartNoteCard } from '../types';

type SimDomainId =
  | 'nursing'
  | 'networking'
  | 'cybersecurity'
  | 'chemistry'
  | 'electronics'
  | 'programming';

interface VirtualSimulationLabsPanelProps {
  onSaveSmartNote: (note: Omit<SmartNoteCard, 'id' | 'createdAt'>) => Promise<string | void>;
  onRecordDnaSignal?: (
    modality: AdaptiveDnaModality,
    topic: string,
    correct: boolean,
  ) => void;
}

const LAB_DOMAINS: Array<{
  id: SimDomainId;
  label: string;
  courseTag: string;
  icon: typeof HeartPulse;
}> = [
  { id: 'nursing', label: 'Nursing Triage', courseTag: 'NURS-201', icon: HeartPulse },
  { id: 'networking', label: 'Packet Routing', courseTag: 'NET-110', icon: Network },
  { id: 'cybersecurity', label: 'SOC Firewall Defense', courseTag: 'SEC-220', icon: ShieldCheck },
  { id: 'chemistry', label: 'Acid-Base Titration', courseTag: 'CHEM-105', icon: FlaskConical },
  { id: 'electronics', label: 'Ohm & RC Circuit', courseTag: 'EE-102', icon: Cpu },
  { id: 'programming', label: 'Algorithm Trace', courseTag: 'CS-201', icon: Code2 },
];

export function VirtualSimulationLabsPanel({
  onSaveSmartNote,
  onRecordDnaSignal,
}: VirtualSimulationLabsPanelProps) {
  const [domain, setDomain] = useState<SimDomainId>('nursing');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // 1. Nursing Scenario State
  const [o2Liters, setO2Liters] = useState(2);
  const [hobElevated, setHobElevated] = useState(false);
  const [bronchodilatorGiven, setBronchodilatorGiven] = useState(false);
  const [fluidBolusMl, setFluidBolusMl] = useState(0);

  const nursingVitals = useMemo(() => {
    const spo2 = Math.min(99, Math.round(86 + o2Liters * 1.4 + (hobElevated ? 3 : 0) + (bronchodilatorGiven ? 4 : 0)));
    const rr = Math.max(14, Math.round(28 - (bronchodilatorGiven ? 6 : 0) - (hobElevated ? 3 : 0) - o2Liters * 0.4));
    const hr = Math.max(72, Math.round(118 - (fluidBolusMl >= 500 ? 14 : 0) - (spo2 >= 92 ? 10 : 0)));
    const systolic = Math.min(126, Math.round(88 + fluidBolusMl / 35));
    const status =
      spo2 >= 92 && systolic >= 100 && rr <= 22
        ? 'Stabilized (Target range reached)'
        : spo2 < 90
          ? 'Hypoxemic Alert — Improve oxygenation & airway position'
          : 'Unstable — Continue targeted triage interventions';
    return { spo2, rr, hr, systolic, status };
  }, [o2Liters, hobElevated, bronchodilatorGiven, fluidBolusMl]);

  // 2. Networking Lab State
  const [bandwidthMbps, setBandwidthMbps] = useState(50);
  const [hopCount, setHopCount] = useState(6);
  const [lossPct, setLossPct] = useState(1.2);
  const [mtuBytes, setMtuBytes] = useState(1500);

  const netTelemetry = useMemo(() => {
    const serializationMs = (mtuBytes * 8) / (bandwidthMbps * 1000);
    const propagationMs = hopCount * 4.5;
    const rttMs = Number((propagationMs * 2 + serializationMs + lossPct * 18).toFixed(1));
    const effectiveThroughput = Number(
      Math.max(0.5, bandwidthMbps * (1 - lossPct * 0.08) * Math.min(1, mtuBytes / 1500)).toFixed(1),
    );
    return { rttMs, effectiveThroughput, congestionWindow: lossPct > 2 ? 'Backoff (Halved)' : 'Additive Increase' };
  }, [bandwidthMbps, hopCount, lossPct, mtuBytes]);

  // 3. Cybersecurity Lab State
  const [wafEnabled, setWafEnabled] = useState(false);
  const [rateLimitRpm, setRateLimitRpm] = useState(600);
  const [mfaEnforced, setMfaEnforced] = useState(false);

  const cyberTelemetry = useMemo(() => {
    const blockedAttacks =
      (wafEnabled ? 42 : 5) +
      (rateLimitRpm <= 120 ? 35 : 8) +
      (mfaEnforced ? 22 : 0);
    const riskScore = Math.max(4, 100 - blockedAttacks);
    return {
      riskScore,
      sqliStatus: wafEnabled ? 'Mitigated by WAF signature rules' : 'EXPOSED (Union SELECT payload succeeded)',
      bruteForceStatus:
        rateLimitRpm <= 120 && mfaEnforced
          ? 'Blocked (Rate limit + MFA active)'
          : 'AT RISK (Credential stuffing active)',
    };
  }, [wafEnabled, rateLimitRpm, mfaEnforced]);

  // 4. Chemistry Titration State
  const [naohMl, setNaohMl] = useState(15); // titrating 25mL of 0.1M HCl with 0.1M NaOH
  const chemTelemetry = useMemo(() => {
    const molesAcid = 0.025 * 0.1;
    const molesBase = (naohMl / 1000) * 0.1;
    const totalVol = (25 + naohMl) / 1000;
    const diff = molesAcid - molesBase;
    let ph = 7.0;
    if (Math.abs(diff) < 1e-6) {
      ph = 7.0;
    } else if (diff > 0) {
      ph = -Math.log10(diff / totalVol);
    } else {
      const pOH = -Math.log10(Math.abs(diff) / totalVol);
      ph = 14 - pOH;
    }
    const clampedPh = Number(Math.max(0.5, Math.min(13.5, ph)).toFixed(2));
    const indicator = clampedPh < 6.2 ? 'Colorless (Acidic)' : clampedPh <= 8.2 ? 'Pale Pink (Equivalence!)' : 'Magenta (Basic)';
    return { ph: clampedPh, indicator };
  }, [naohMl]);

  // 5. Electronics Lab State
  const [voltageV, setVoltageV] = useState(9);
  const [resistanceOhm, setResistanceOhm] = useState(330);
  const [capacitanceUf, setCapacitanceUf] = useState(100);

  const eeTelemetry = useMemo(() => {
    const currentMa = Number(((voltageV / resistanceOhm) * 1000).toFixed(1));
    const powerMw = Number(((voltageV * voltageV) / resistanceOhm * 1000).toFixed(1));
    const tauMs = Number(((resistanceOhm * (capacitanceUf * 1e-6)) * 1000).toFixed(1));
    return { currentMa, powerMw, tauMs };
  }, [voltageV, resistanceOhm, capacitanceUf]);

  // 6. Programming Algorithm Trace State
  const [algoArray, setAlgoArray] = useState<number[]>([38, 14, 52, 9, 27, 41]);
  const [algoStep, setAlgoStep] = useState(0);
  const [algoSwaps, setAlgoSwaps] = useState(0);

  const stepBubbleSort = () => {
    const arr = [...algoArray];
    const i = algoStep % Math.max(1, arr.length - 1);
    let swapped = false;
    if (arr[i] > arr[i + 1]) {
      [arr[i], arr[i + 1]] = [arr[i + 1], arr[i]];
      swapped = true;
    }
    setAlgoArray(arr);
    setAlgoStep((s) => s + 1);
    if (swapped) setAlgoSwaps((c) => c + 1);
    onRecordDnaSignal?.('sim_labs', 'Bubble Sort Execution', true);
  };

  const resetCurrentLab = () => {
    setO2Liters(2);
    setHobElevated(false);
    setBronchodilatorGiven(false);
    setFluidBolusMl(0);
    setBandwidthMbps(50);
    setHopCount(6);
    setLossPct(1.2);
    setMtuBytes(1500);
    setWafEnabled(false);
    setRateLimitRpm(600);
    setMfaEnforced(false);
    setNaohMl(15);
    setVoltageV(9);
    setResistanceOhm(330);
    setCapacitanceUf(100);
    setAlgoArray([38, 14, 52, 9, 27, 41]);
    setAlgoStep(0);
    setAlgoSwaps(0);
  };

  const handleSaveObservation = async () => {
    const current = LAB_DOMAINS.find((d) => d.id === domain)!;
    const summaryByDomain: Record<SimDomainId, string> = {
      nursing: `SpO2 ${nursingVitals.spo2}%, HR ${nursingVitals.hr}, BP ${nursingVitals.systolic} systolic, RR ${nursingVitals.rr} -> ${nursingVitals.status}`,
      networking: `RTT ${netTelemetry.rttMs}ms, Effective throughput ${netTelemetry.effectiveThroughput} Mbps across ${hopCount} hops`,
      cybersecurity: `Risk score ${cyberTelemetry.riskScore}/100. SQLi: ${cyberTelemetry.sqliStatus}`,
      chemistry: `${naohMl} mL NaOH into 25 mL 0.1M HCl -> pH ${chemTelemetry.ph} (${chemTelemetry.indicator})`,
      electronics: `${voltageV}V / ${resistanceOhm}Ω -> Current ${eeTelemetry.currentMa} mA, Power ${eeTelemetry.powerMw} mW, RC τ=${eeTelemetry.tauMs} ms`,
      programming: `Array state [${algoArray.join(', ')}] after ${algoStep} step(s), ${algoSwaps} swap(s)`,
    };
    await onSaveSmartNote({
      title: `Sim Lab Log: ${current.label}`,
      courseCode: current.courseTag,
      cardType: 'note',
      colorTag: 'emerald',
      pinned: false,
      taxonomyFolder: 'School',
      content: summaryByDomain[domain],
      codeLanguage: '',
      codeSettings: { theme: 'dark', showLineNumbers: true, wordWrap: true, fontSize: 'sm' },
      checklistItems: [],
      keywords: ['simulation-lab', domain],
      reminderAt: '',
      sourceLabel: `Virtual Simulation Lab (${current.label})`,
    });
    onRecordDnaSignal?.('sim_labs', current.label, true);
    setSavedMsg('Observation saved to Smart Notes');
    setTimeout(() => setSavedMsg(null), 2500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/85 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-400" />
              Virtual Simulation Labs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Manipulate real parameters and observe live system response across 6 disciplines.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {savedMsg && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ {savedMsg}
              </span>
            )}
            <button
              type="button"
              onClick={resetCurrentLab}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleSaveObservation}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save Lab Log
            </button>
          </div>
        </div>

        {/* 6 Domain Switcher */}
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Simulation disciplines">
          {LAB_DOMAINS.map((d) => {
            const Icon = d.icon;
            const selected = domain === d.id;
            return (
              <button
                key={d.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setDomain(d.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  selected
                    ? 'bg-slate-900 dark:bg-cyan-500/20 text-white dark:text-cyan-200 border-slate-900 dark:border-cyan-400/60'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{d.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Simulation Workspace */}
        {domain === 'nursing' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Case: 64yo Acute COPD Exacerbation + Hypotension
              </p>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Supplemental O2 Flow: <strong className="tabular-nums">{o2Liters} L/min</strong>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={o2Liters}
                  onChange={(e) => setO2Liters(Number(e.target.value))}
                  className="w-full accent-cyan-500 mt-1"
                />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                IV Normal Saline Bolus: <strong className="tabular-nums">{fluidBolusMl} mL</strong>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={250}
                  value={fluidBolusMl}
                  onChange={(e) => setFluidBolusMl(Number(e.target.value))}
                  className="w-full accent-cyan-500 mt-1"
                />
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setHobElevated((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    hobElevated
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {hobElevated ? '✓ Head of Bed Elevated 45°' : 'Elevate Head of Bed 45°'}
                </button>
                <button
                  type="button"
                  onClick={() => setBronchodilatorGiven((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    bronchodilatorGiven
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {bronchodilatorGiven ? '✓ Albuterol Nebulizer Administered' : 'Give Albuterol Nebulizer'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800 space-y-3">
              <p className="text-xs font-mono text-cyan-300">LIVE PATIENT MONITOR</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <p className="text-[11px] text-slate-400">SpO2</p>
                  <p className="text-2xl font-bold text-cyan-300 tabular-nums">{nursingVitals.spo2}%</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Heart Rate</p>
                  <p className="text-2xl font-bold text-emerald-400 tabular-nums">{nursingVitals.hr}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Systolic BP</p>
                  <p className="text-2xl font-bold text-amber-300 tabular-nums">{nursingVitals.systolic}</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Resp Rate</p>
                  <p className="text-2xl font-bold text-slate-100 tabular-nums">{nursingVitals.rr}</p>
                </div>
              </div>
              <p className="text-xs font-semibold text-slate-200 pt-2 border-t border-slate-800">
                Clinical Assessment: {nursingVitals.status}
              </p>
            </div>
          </div>
        )}

        {domain === 'networking' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Link Bandwidth: <strong className="tabular-nums">{bandwidthMbps} Mbps</strong>
                <input type="range" min={5} max={500} step={5} value={bandwidthMbps} onChange={(e) => setBandwidthMbps(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Router Hops: <strong className="tabular-nums">{hopCount} hops</strong>
                <input type="range" min={1} max={20} step={1} value={hopCount} onChange={(e) => setHopCount(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Packet Loss: <strong className="tabular-nums">{lossPct}%</strong>
                <input type="range" min={0} max={8} step={0.4} value={lossPct} onChange={(e) => setLossPct(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Packet MTU: <strong className="tabular-nums">{mtuBytes} bytes</strong>
                <input type="range" min={500} max={1500} step={100} value={mtuBytes} onChange={(e) => setMtuBytes(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
            </div>
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800 space-y-3">
              <p className="text-xs font-mono text-cyan-300">PACKET TELEMETRY</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-slate-400">Round-Trip Time (RTT)</p>
                  <p className="text-2xl font-bold text-cyan-300 tabular-nums">{netTelemetry.rttMs} ms</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Effective Goodput</p>
                  <p className="text-2xl font-bold text-emerald-400 tabular-nums">{netTelemetry.effectiveThroughput} Mbps</p>
                </div>
              </div>
              <p className="text-xs text-slate-300 pt-2 border-t border-slate-800">
                TCP Congestion Window State: {netTelemetry.congestionWindow}
              </p>
            </div>
          </div>
        )}

        {domain === 'cybersecurity' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Incident: /api/login Credential Stuffing + SQL Injection Probe
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setWafEnabled((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    wafEnabled
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {wafEnabled ? '✓ WAF SQLi Rule Active' : 'Enable WAF SQLi Inspection'}
                </button>
                <button
                  type="button"
                  onClick={() => setMfaEnforced((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    mfaEnforced
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {mfaEnforced ? '✓ Hardware/TOTP MFA Enforced' : 'Enforce MFA'}
                </button>
              </div>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                API Rate Limit: <strong className="tabular-nums">{rateLimitRpm} req/min</strong>
                <input type="range" min={30} max={600} step={30} value={rateLimitRpm} onChange={(e) => setRateLimitRpm(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
            </div>
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800 space-y-2.5">
              <p className="text-xs font-mono text-cyan-300">SOC POSTURE</p>
              <p className="text-2xl font-bold tabular-nums text-amber-300">
                Exposure Risk: {cyberTelemetry.riskScore}/100
              </p>
              <p className="text-xs text-slate-200">SQL Injection Vector: {cyberTelemetry.sqliStatus}</p>
              <p className="text-xs text-slate-200">Auth Endpoint: {cyberTelemetry.bruteForceStatus}</p>
            </div>
          </div>
        )}

        {domain === 'chemistry' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                25.0 mL of 0.10 M HCl + Burette 0.10 M NaOH
              </p>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                NaOH Added: <strong className="tabular-nums">{naohMl.toFixed(1)} mL</strong>
                <input type="range" min={0} max={45} step={0.5} value={naohMl} onChange={(e) => setNaohMl(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Hint: Watch pH jump sharply right through the equivalence point at 25.0 mL.
              </p>
            </div>
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800 space-y-2.5">
              <p className="text-xs font-mono text-cyan-300">PH METER &amp; PHENOLPHTHALEIN</p>
              <p className="text-3xl font-bold tabular-nums text-cyan-300">pH {chemTelemetry.ph}</p>
              <p className="text-xs text-slate-200">Flask Indicator: {chemTelemetry.indicator}</p>
            </div>
          </div>
        )}

        {domain === 'electronics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Source Voltage (V): <strong className="tabular-nums">{voltageV} V</strong>
                <input type="range" min={1} max={24} step={0.5} value={voltageV} onChange={(e) => setVoltageV(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Series Resistor (R): <strong className="tabular-nums">{resistanceOhm} Ω</strong>
                <input type="range" min={50} max={2000} step={10} value={resistanceOhm} onChange={(e) => setResistanceOhm(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
              <label className="block text-xs text-slate-700 dark:text-slate-300">
                Capacitor (C): <strong className="tabular-nums">{capacitanceUf} µF</strong>
                <input type="range" min={10} max={1000} step={10} value={capacitanceUf} onChange={(e) => setCapacitanceUf(Number(e.target.value))} className="w-full accent-cyan-500 mt-1" />
              </label>
            </div>
            <div className="lg:col-span-6 p-4 rounded-xl bg-slate-950 text-slate-100 border border-slate-800 space-y-2.5">
              <p className="text-xs font-mono text-cyan-300">OHM&apos;S LAW &amp; RC RESPONSE (V = IR, τ = RC)</p>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[11px] text-slate-400">Current (I)</p>
                  <p className="text-xl font-bold text-cyan-300 tabular-nums">{eeTelemetry.currentMa} mA</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">Power (P)</p>
                  <p className="text-xl font-bold text-amber-300 tabular-nums">{eeTelemetry.powerMw} mW</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">RC Tau (τ)</p>
                  <p className="text-xl font-bold text-emerald-400 tabular-nums">{eeTelemetry.tauMs} ms</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {domain === 'programming' && (
          <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Step-by-Step In-Place Bubble Sort Visualizer · Step {algoStep} · Swaps {algoSwaps}
              </p>
              <button
                type="button"
                onClick={stepBubbleSort}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800"
              >
                Step Next Comparison
              </button>
            </div>
            <div className="flex items-end gap-2 h-36 pt-2">
              {algoArray.map((val, idx) => {
                const activeIdx = algoStep % Math.max(1, algoArray.length - 1);
                const highlighted = idx === activeIdx || idx === activeIdx + 1;
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {val}
                    </span>
                    <div
                      style={{ height: `${Math.max(18, val * 2)}px` }}
                      className={`w-full rounded-t-md transition-all ${
                        highlighted ? 'bg-cyan-500' : 'bg-slate-400 dark:bg-slate-700'
                      }`}
                    />
                    <span className="text-[10px] font-mono text-slate-500">[{idx}]</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
