import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  EmptyState,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SectionCard,
  StatusIndicator,
} from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { CharacterisationRecord, Industry, SystemSettings } from '../types';

export default function CharacterisationPage() {
  const { selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const [records, setRecords] = useState<CharacterisationRecord[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Form fields
  const [industryId, setIndustryId] = useState('');
  const [sampleId, setSampleId] = useState('');
  const [etpUnitCode, setEtpUnitCode] = useState('ETP-KFC-A1');
  const [sampleDate, setSampleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [laboratoryName, setLaboratoryName] = useState('NABL Accredited EnviroLab Bengaluru');
  const [wetSludgeMassKg, setWetSludgeMassKg] = useState('1.0');
  const [drySolidsMassKg, setDrySolidsMassKg] = useState('0.29');
  const [sludgeDensityKgM3, setSludgeDensityKgM3] = useState('1190');
  const [colour, setColour] = useState('Dark Grey-Brown');
  const [texture, setTexture] = useState('Semi-solid Filter Cake');
  const [odour, setOdour] = useState('Mild Organic');
  const [pH, setPH] = useState('7.3');
  const [codMgL, setCodMgL] = useState('1920');
  const [oilAndGreaseMgKg, setOilAndGreaseMgKg] = useState('2850');
  const [phenolMgKg, setPhenolMgKg] = useState('28');
  const [sulphideMgKg, setSulphideMgKg] = useState('74');
  const [chromiumMgKg, setChromiumMgKg] = useState('120');
  const [leadMgKg, setLeadMgKg] = useState('35');
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [charRes, indRes, setRes] = await Promise.all([
        api.get<CharacterisationRecord[]>(`/api/characterisation?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
        api.get<SystemSettings>('/api/settings'),
      ]);
      setRecords(charRes.data);
      setIndustries(indRes.data);
      setSettings(setRes.data);
      if (!industryId && indRes.data.length > 0) setIndustryId(indRes.data[0]._id);
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIndustryId, notify, industryId]);

  useEffect(() => {
    loadData(hasLoadedRef.current);
  }, [loadData, simulationVersion]);

  const wet = Number(wetSludgeMassKg);
  const dry = Number(drySolidsMassKg);
  const calcTS = wet > 0 && dry >= 0 && dry <= wet ? ((dry / wet) * 100).toFixed(2) : null;
  const calcMC = calcTS !== null ? (100 - Number(calcTS)).toFixed(2) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('industryId', industryId);
      if (sampleId.trim()) formData.append('sampleId', sampleId.trim());
      formData.append('etpUnitCode', etpUnitCode);
      formData.append('sampleDate', sampleDate);
      formData.append('laboratoryName', laboratoryName);
      formData.append('wetSludgeMassKg', wetSludgeMassKg);
      formData.append('drySolidsMassKg', drySolidsMassKg);
      formData.append('sludgeDensityKgM3', sludgeDensityKgM3);
      formData.append('colour', colour);
      formData.append('texture', texture);
      formData.append('odour', odour);
      formData.append('pH', pH);
      formData.append('codMgL', codMgL);
      formData.append('oilAndGreaseMgKg', oilAndGreaseMgKg);
      formData.append('phenolMgKg', phenolMgKg);
      formData.append('sulphideMgKg', sulphideMgKg);
      formData.append('chromiumMgKg', chromiumMgKg);
      formData.append('leadMgKg', leadMgKg);
      if (reportFile) formData.append('reportFile', reportFile);

      await api.post('/api/characterisation', formData);
      notify('success', 'Sludge characterisation sample logged and evaluated against configured limits.');
      setModalOpen(false);
      setReportFile(null);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const chartData = [...records]
    .reverse()
    .map((r) => ({
      sampleId: r.sampleId,
      codMgL: r.codMgL,
      oilAndGreaseMgKg: r.oilAndGreaseMgKg,
      totalSolidsPct: r.totalSolidsPct,
      moisturePct: r.moistureContentPct,
    }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sludge Characterisation"
        subtitle="Physical and chemical laboratory analysis with configurable regulatory limits, report uploads, and parameter alerts."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Lab Sample</span>
          </button>
        }
      />

      {settings && (
        <SectionCard
          title="Active Configured Evaluation Limits"
          subtitle={`Configured by ${settings.configuredBy} — Administrators can update thresholds in Settings`}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">pH Range</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.pH.min} – {settings.characterisationLimits.pH.max}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Max COD</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.codMgL.max} mg/L
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Oil & Grease</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.oilAndGreaseMgKg.max} mg/kg
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Max Phenol</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.phenolMgKg.max} mg/kg
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Max Sulphide</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.sulphideMgKg.max} mg/kg
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Chromium</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.chromiumMgKg.max} mg/kg
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6]">
              <div className="text-[#52636D]">Lead</div>
              <div className="font-mono-num font-semibold text-[#17232B] mt-0.5">
                {settings.characterisationLimits.leadMgKg.max} mg/kg
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {chartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <SectionCard title="Historical COD & Oil/Grease Comparison" subtitle="Pollutant load across lab samples">
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                  <XAxis dataKey="sampleId" tick={{ fontSize: 11, fill: '#52636D' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="codMgL" name="COD (mg/L)" fill="#0A7B74" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="oilAndGreaseMgKg" name="Oil & Grease (mg/kg)" fill="#D97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard title="Total Solids vs Moisture Content" subtitle="Solids fraction (%) per characterised sample">
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                  <XAxis dataKey="sampleId" tick={{ fontSize: 11, fill: '#52636D' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#52636D' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="totalSolidsPct" name="Total Solids (%)" fill="#0A7B74" stackId="a" />
                  <Bar dataKey="moisturePct" name="Moisture (%)" fill="#A3DDD3" stackId="a" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        </div>
      )}

      <SectionCard title="Laboratory Characterisation Records" subtitle="Physical & chemical test results">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : records.length === 0 ? (
          <EmptyState
            title="No laboratory characterisation records"
            description="Submit physical and chemical test parameters along with laboratory PDF certificates."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Sample & Lab</th>
                  <th className="py-2.5 px-3 font-medium">Physical Profile</th>
                  <th className="py-2.5 px-3 font-medium text-right">TS / Moisture</th>
                  <th className="py-2.5 px-3 font-medium text-right">pH / COD</th>
                  <th className="py-2.5 px-3 font-medium text-right">Oil / Phenol / Sulphide</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cr / Pb (mg/kg)</th>
                  <th className="py-2.5 px-3 font-medium">Evaluation</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F7F9FA] align-top">
                    <td className="py-3 pr-3">
                      <div className="font-mono-num font-semibold text-[#17232B]">{r.sampleId}</div>
                      <div className="text-[#52636D]">{r.sampleDate} · {r.etpUnitCode}</div>
                      <div className="text-[#52636D] truncate max-w-[180px]">{r.laboratoryName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-[#17232B]">{r.colour} · {r.texture}</div>
                      <div className="text-[#52636D]">Odour: {r.odour} · {r.sludgeDensityKgM3} kg/m³</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div className="font-medium text-[#17232B]">{r.totalSolidsPct.toFixed(1)}% TS</div>
                      <div className="text-[#52636D]">{r.moistureContentPct.toFixed(1)}% MC</div>
                      <div className="text-[10px] text-[#0A7B74]">{r.solidsCalculationBasis}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>pH {r.pH}</div>
                      <div className="text-[#52636D]">{r.codMgL} mg/L</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>O&G: {r.oilAndGreaseMgKg}</div>
                      <div className="text-[#52636D]">Ph: {r.phenolMgKg} · S: {r.sulphideMgKg}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num">
                      <div>Cr: {r.heavyMetals?.chromiumMgKg ?? 0}</div>
                      <div className="text-[#52636D]">Pb: {r.heavyMetals?.leadMgKg ?? 0}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[220px]">
                      <StatusIndicator status={r.attentionRequired ? 'Attention Required' : 'Within Limits'} />
                      {(r.flaggedParameters ?? []).length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-[11px] text-red-700">
                          {(r.flaggedParameters ?? []).map((fp) => (
                            <li key={fp}>{fp}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {r.reportFileUrl ? (
                        <button
                          type="button"
                          onClick={() => api.downloadFile(r.reportFileUrl!, r.reportFileName || 'lab-report.pdf')}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0A7B74] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </button>
                      ) : (
                        <span className="text-[#52636D]">No file</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal open={modalOpen} title="Record Lab Characterisation Sample" onClose={() => setModalOpen(false)} maxWidth="max-w-3xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Industry</label>
              <select
                required
                value={industryId}
                onChange={(e) => setIndustryId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                {industries.map((ind) => (
                  <option key={ind._id} value={ind._id}>{ind.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Sample ID (Optional)</label>
              <input
                type="text"
                value={sampleId}
                onChange={(e) => setSampleId(e.target.value)}
                placeholder="Auto-generated if blank"
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">ETP Unit Code</label>
              <input
                type="text"
                required
                value={etpUnitCode}
                onChange={(e) => setEtpUnitCode(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Sample Collection Date</label>
              <input
                type="date"
                required
                value={sampleDate}
                onChange={(e) => setSampleDate(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1">Laboratory Name</label>
              <input
                type="text"
                required
                value={laboratoryName}
                onChange={(e) => setLaboratoryName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6] space-y-3">
            <div className="text-xs font-semibold text-[#17232B]">
              Physical Parameters & Solids Calculation
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Wet Sludge Mass (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  value={wetSludgeMassKg}
                  onChange={(e) => setWetSludgeMassKg(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Dry Solids Mass (kg)</label>
                <input
                  type="number"
                  step="0.01"
                  value={drySolidsMassKg}
                  onChange={(e) => setDrySolidsMassKg(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Density (kg/m³)</label>
                <input
                  type="number"
                  value={sludgeDensityKgM3}
                  onChange={(e) => setSludgeDensityKgM3(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded"
                />
              </div>
              <div className="flex flex-col justify-center text-xs">
                <span className="text-[#52636D]">Calculated TS / MC</span>
                <span className="font-mono-num font-semibold text-[#0A7B74]">
                  {calcTS ? `${calcTS}% TS · ${calcMC}% MC` : 'Invalid mass'}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Colour</label>
                <input type="text" value={colour} onChange={(e) => setColour(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Texture</label>
                <input type="text" value={texture} onChange={(e) => setTexture(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Odour</label>
                <input type="text" value={odour} onChange={(e) => setOdour(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded" />
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#F7F9FA] border border-[#D8E1E6] space-y-3">
            <div className="text-xs font-semibold text-[#17232B]">Chemical & Heavy Metal Parameters</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">pH</label>
                <input type="number" step="0.1" value={pH} onChange={(e) => setPH(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">COD (mg/L)</label>
                <input type="number" value={codMgL} onChange={(e) => setCodMgL(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Oil & Grease (mg/kg)</label>
                <input type="number" value={oilAndGreaseMgKg} onChange={(e) => setOilAndGreaseMgKg(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Phenol (mg/kg)</label>
                <input type="number" value={phenolMgKg} onChange={(e) => setPhenolMgKg(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Sulphide (mg/kg)</label>
                <input type="number" value={sulphideMgKg} onChange={(e) => setSulphideMgKg(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Chromium (mg/kg)</label>
                <input type="number" value={chromiumMgKg} onChange={(e) => setChromiumMgKg(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
              <div>
                <label className="block text-[11px] text-[#52636D] mb-1">Lead (mg/kg)</label>
                <input type="number" value={leadMgKg} onChange={(e) => setLeadMgKg(e.target.value)} className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Upload Lab Test Report (PDF / Image)</label>
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[#0A7B74]/50 bg-[#F7F9FA] cursor-pointer text-xs text-[#17232B] hover:bg-[#E1F2EF]/40">
              <Upload className="w-4 h-4 text-[#0A7B74]" />
              <span>{reportFile ? reportFile.name : 'Choose PDF, PNG, or JPG laboratory report (max 10 MB)'}</span>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="hidden"
                onChange={(e) => setReportFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6] text-[#52636D]">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white disabled:opacity-60">
              {saving ? 'Uploading...' : 'Save Lab Sample'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
