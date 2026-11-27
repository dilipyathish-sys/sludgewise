import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Database,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Radio,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import LiveCalculationPanel from '../components/LiveCalculationPanel';
import {
  EmptyState,
  KpiCard,
  PageHeader,
  SectionCard,
  StatusIndicator,
} from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { formatCycleCountdown, useSimulation } from '../context/SimulationContext';
import { api, getApiToken } from '../services/api';

type CompareDataset =
  | 'sludge-generation'
  | 'characterisation'
  | 'processing'
  | 'storage'
  | 'disposal';

interface FieldDiff {
  field: string;
  label: string;
  type: 'string' | 'number';
  dbValue: string | number;
  sheetValue: string | number;
  delta?: number;
  deltaPct?: number | null;
}

interface ComparisonRow {
  rowIndex: number;
  matchKey: string;
  status: 'New Record' | 'Modified' | 'Matched (Unchanged)' | 'Missing in Sheet';
  dbId?: string;
  sheetRow?: Record<string, string | number>;
  dbRow?: Record<string, string | number>;
  fieldDiffs: FieldDiff[];
}

interface CompareResult {
  dataset: CompareDataset;
  datasetLabel: string;
  keyHeader: string;
  fields: Array<{ key: string; label: string; type: 'string' | 'number' }>;
  summary: {
    sheetRowCount: number;
    dbRecordCount: number;
    matchedCount: number;
    modifiedCount: number;
    newCount: number;
    missingInSheetCount: number;
  };
  numericComparison: Array<{
    metric: string;
    dbTotal: number;
    sheetTotal: number;
    variance: number;
  }>;
  rows: ComparisonRow[];
}

const DATASETS: Array<{ id: CompareDataset; label: string; keyDesc: string }> = [
  { id: 'sludge-generation', label: 'Sludge Generation', keyDesc: 'Matched by ETP Unit Code + Date' },
  { id: 'characterisation', label: 'Sludge Characterisation', keyDesc: 'Matched by Sample ID' },
  { id: 'processing', label: 'Sludge Processing', keyDesc: 'Matched by Batch ID' },
  { id: 'storage', label: 'Storage Management', keyDesc: 'Matched by Bay Code' },
  { id: 'disposal', label: 'Disposal Management', keyDesc: 'Matched by Disposal Ref No' },
];

export default function DataSheetComparePage() {
  const { selectedIndustryId, notify, refreshIndustries } = useAuth();
  const {
    status: simStatus,
    secondsUntilNextTick,
    simulationVersion,
    resetSignal,
    ticking,
    triggerTickNow,
  } = useSimulation();

  const [dataset, setDataset] = useState<CompareDataset>('sludge-generation');
  const [inputMode, setInputMode] = useState<'live-sim' | 'file' | 'paste'>('live-sim');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [csvText, setCsvText] = useState('');
  const [comparing, setComparing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [pieFieldKey, setPieFieldKey] = useState<string>('');

  const currentDatasetInfo = DATASETS.find((d) => d.id === dataset)!;

  const fetchLiveSimComparison = useCallback(async () => {
    setComparing(true);
    try {
      const res = await api.get<{
        simulationMeta: { tickCount: number; lastTickAt: string | null; scenarioMode: string };
        comparison: CompareResult;
      }>(`/api/simulation/live-compare?dataset=${dataset}&industryId=${selectedIndustryId}`);
      const comparison = res.data.comparison;
      setResult(comparison);
      const autoSelectable = new Set<string>(
        (comparison?.rows ?? [])
          .filter((r) => r.status === 'New Record' || r.status === 'Modified')
          .map((r) => r.matchKey)
      );
      setSelectedKeys(autoSelectable);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setComparing(false);
    }
  }, [dataset, selectedIndustryId, notify]);

  useEffect(() => {
    if (resetSignal > 0) {
      setDataset('sludge-generation');
      setInputMode('live-sim');
      setFilterStatus('all');
      setSelectedFile(null);
      setCsvText('');
      setPieFieldKey('');
    }
  }, [resetSignal]);

  useEffect(() => {
    if (inputMode === 'live-sim') {
      void fetchLiveSimComparison();
    }
  }, [inputMode, simulationVersion, fetchLiveSimComparison]);

  const runComparison = async (overrideCsv?: string) => {
    if (inputMode === 'live-sim' && overrideCsv === undefined) {
      await fetchLiveSimComparison();
      return;
    }
    setComparing(true);
    try {
      let res;
      if (overrideCsv !== undefined) {
        res = await api.post<CompareResult>('/api/datasheet/compare', {
          dataset,
          industryId: selectedIndustryId,
          csvText: overrideCsv,
        });
      } else if (inputMode === 'file') {
        if (!selectedFile) {
          notify('error', 'Please select an Excel (.xlsx) or CSV file first.');
          setComparing(false);
          return;
        }
        const fd = new FormData();
        fd.append('dataset', dataset);
        fd.append('industryId', selectedIndustryId);
        fd.append('file', selectedFile);
        res = await api.post<CompareResult>('/api/datasheet/compare', fd);
      } else {
        if (!csvText.trim()) {
          notify('error', 'Please paste CSV data with a header row first.');
          setComparing(false);
          return;
        }
        res = await api.post<CompareResult>('/api/datasheet/compare', {
          dataset,
          industryId: selectedIndustryId,
          csvText,
        });
      }

      setResult(res.data);
      const autoSelectable = new Set<string>(
        (res.data?.rows ?? [])
          .filter((r) => r.status === 'New Record' || r.status === 'Modified')
          .map((r) => r.matchKey)
      );
      setSelectedKeys(autoSelectable);
      setFilterStatus('all');
      notify(
        'success',
        `Comparison complete: ${res.data.summary.modifiedCount} modified, ${res.data.summary.newCount} new, ${res.data.summary.matchedCount} matched.`
      );
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setComparing(false);
    }
  };

  const handleLoadSampleAndCompare = async () => {
    setComparing(true);
    try {
      const headers = new Headers();
      const token = getApiToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const resp = await fetch(`/api/datasheet/template?dataset=${dataset}&format=csv`, { headers });
      if (!resp.ok) throw new Error('Failed to load sample sheet');
      const text = await resp.text();
      setInputMode('paste');
      setCsvText(text);
      await runComparison(text);
    } catch (err) {
      notify('error', (err as Error).message);
      setComparing(false);
    }
  };

  const toggleSelect = (matchKey: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(matchKey)) next.delete(matchKey);
      else next.add(matchKey);
      return next;
    });
  };

  const handleSyncSelected = async () => {
    if (!result) return;
    const rowsToSync = result.rows.filter(
      (r) =>
        selectedKeys.has(r.matchKey) &&
        (r.status === 'New Record' || r.status === 'Modified') &&
        r.sheetRow
    );
    if (rowsToSync.length === 0) {
      notify('error', 'Select at least one New or Modified row to apply to the database.');
      return;
    }

    setSyncing(true);
    try {
      const res = await api.post<{ inserted: number; updated: number; industriesCreated?: number }>('/api/datasheet/sync', {
        dataset: result.dataset,
        rows: rowsToSync.map((r) => ({
          status: r.status,
          dbId: r.dbId,
          sheetRow: r.sheetRow,
        })),
      });
      if (res.data.industriesCreated && res.data.industriesCreated > 0) {
        refreshIndustries();
      }
      notify(
        'success',
        res.message || `Synced ${res.data.inserted} new and ${res.data.updated} updated records.`
      );
      if (inputMode === 'live-sim') {
        await fetchLiveSimComparison();
      } else {
        await runComparison(inputMode === 'paste' ? csvText : undefined);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const handleExportDiff = async () => {
    if (!result) return;
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      const token = getApiToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      const resp = await fetch('/api/datasheet/export-diff', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          datasetLabel: result.datasetLabel,
          rows: result.rows,
        }),
      });
      if (!resp.ok) throw new Error('Failed to export diff workbook');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sludgewise_${result.dataset}_comparison_diff.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', 'Comparison diff exported (.xlsx).');
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const resultRows = Array.isArray(result?.rows) ? result!.rows : [];
  const filteredRows = resultRows.filter(
    (r) => filterStatus === 'all' || r.status === filterStatus
  );

  const numericFields = Array.isArray(result?.fields)
    ? result!.fields.filter((f) => f.type === 'number')
    : [];
  const numericComparison = Array.isArray(result?.numericComparison)
    ? result!.numericComparison
    : [];
  const defaultPieKey =
    numericFields.find((f) =>
      ['sludgeGeneratedKg', 'outputSludgeKg', 'currentQuantityKg', 'quantityDisposedKg', 'codMgL'].includes(
        f.key
      )
    )?.key ||
    numericFields[0]?.key ||
    '';
  const activePieKey =
    pieFieldKey && numericFields.some((f) => f.key === pieFieldKey) ? pieFieldKey : defaultPieKey;
  const activePieField = numericFields.find((f) => f.key === activePieKey);

  const PIE_COLORS = ['#0A7B74', '#D97706', '#334854', '#9AAAB3'];
  const TOOLTIP_STYLE: React.CSSProperties = {
    backgroundColor: '#0F1D24',
    border: '1px solid #243B47',
    borderRadius: '6px',
    color: '#F1F4F6',
    fontSize: '12px',
    fontFamily: "'JetBrains Mono', monospace",
    padding: '8px 10px',
  };
  const aggregatePieData = result && activePieKey
    ? [
        {
          name: 'Matched DB Rows',
          value: Number(
            resultRows
              .filter((r) => r.status === 'Matched (Unchanged)')
              .reduce((acc, r) => acc + (Number(r.sheetRow?.[activePieKey]) || 0), 0)
              .toFixed(2)
          ),
        },
        {
          name: 'Modified Sheet Rows',
          value: Number(
            resultRows
              .filter((r) => r.status === 'Modified')
              .reduce((acc, r) => acc + (Number(r.sheetRow?.[activePieKey]) || 0), 0)
              .toFixed(2)
          ),
        },
        {
          name: 'New Sheet Rows',
          value: Number(
            resultRows
              .filter((r) => r.status === 'New Record')
              .reduce((acc, r) => acc + (Number(r.sheetRow?.[activePieKey]) || 0), 0)
              .toFixed(2)
          ),
        },
        {
          name: 'DB-Only (Missing)',
          value: Number(
            resultRows
              .filter((r) => r.status === 'Missing in Sheet')
              .reduce((acc, r) => acc + (Number(r.dbRow?.[activePieKey]) || 0), 0)
              .toFixed(2)
          ),
        },
      ].filter((d) => d.value > 0)
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Sheet Comparison"
        subtitle="Upload an Excel (.xlsx) or CSV data sheet—or paste CSV rows—to compare side-by-side against existing plant database records."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                api.downloadFile(
                  `/api/datasheet/template?dataset=${dataset}&format=xlsx`,
                  `sludgewise_${dataset}_template.xlsx`
                )
              }
              className="px-3 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0A7B74]" />
              <span>Template (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSampleAndCompare}
              disabled={comparing}
              className="px-3.5 py-2 rounded-md bg-[#E1F2EF] hover:bg-[#C6ECE2] text-[#065D58] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span>Load Sample CSV</span>
            </button>
          </div>
        }
      />

      {/* Source Selector & Upload Card */}
      <SectionCard
        title="1. Select Target Database Collection & Data Sheet Source"
        subtitle={currentDatasetInfo.keyDesc}
        rightSlot={
          <div className="flex items-center gap-1 p-1 bg-[#F1F4F6] rounded-md">
            <button
              type="button"
              onClick={() => setInputMode('live-sim')}
              className={`px-3 py-1 text-xs font-medium rounded inline-flex items-center gap-1.5 ${
                inputMode === 'live-sim' ? 'bg-white text-[#0A7B74] shadow-xs' : 'text-[#52636D]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Live Simulation Feed</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                inputMode === 'file' ? 'bg-white text-[#17232B] shadow-xs' : 'text-[#52636D]'
              }`}
            >
              Upload Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`px-3 py-1 text-xs font-medium rounded ${
                inputMode === 'paste' ? 'bg-white text-[#17232B] shadow-xs' : 'text-[#52636D]'
              }`}
            >
              Paste CSV
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                Database Module to Compare Against
              </label>
              <select
                value={dataset}
                onChange={(e) => {
                  setDataset(e.target.value as CompareDataset);
                  setResult(null);
                }}
                className="w-full px-3 py-2 text-xs font-medium bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
              >
                {DATASETS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label} ({d.keyDesc})
                  </option>
                ))}
              </select>
            </div>

            {inputMode === 'live-sim' ? (
              <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6]">
                <div className="text-xs">
                  <div className="font-semibold text-[#17232B]">
                    Connected Simulation Feed ({simStatus?.linkedAppId.slice(0, 8) || '06ee2e14'})
                  </div>
                  <div className="text-[#52636D] mt-0.5 font-mono-num">
                    Scenario: {simStatus?.scenarioMode || 'Steady ETP Operations'} · Day #{simStatus?.tickCount ?? 0} · {simStatus?.running ? `Next day cycle in ${formatCycleCountdown(secondsUntilNextTick)}` : 'Loop Paused'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={ticking || comparing}
                  onClick={triggerTickNow}
                  className="px-4 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ticking || comparing ? 'animate-spin' : ''}`} />
                  <span>{ticking ? 'Running Day Cycle...' : 'Run +1 Day Cycle & Compare'}</span>
                </button>
              </div>
            ) : inputMode === 'file' ? (
              <div className="md:col-span-2 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                <label className="flex-1 flex items-center gap-2.5 px-4 py-2 rounded-md border border-dashed border-[#0A7B74]/50 bg-[#F7F9FA] hover:bg-[#E1F2EF]/35 cursor-pointer text-xs text-[#17232B]">
                  <Upload className="w-4 h-4 text-[#0A7B74] shrink-0" />
                  <span className="truncate">
                    {selectedFile
                      ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                      : 'Choose .xlsx or .csv spreadsheet (max 10 MB)'}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.csv"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </label>
                <button
                  type="button"
                  disabled={comparing}
                  onClick={() => runComparison()}
                  className="px-5 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 disabled:opacity-60"
                >
                  <GitCompareArrows className="w-4 h-4" />
                  <span>{comparing ? 'Comparing...' : 'Compare with Database'}</span>
                </button>
              </div>
            ) : (
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="button"
                  disabled={comparing}
                  onClick={() => runComparison()}
                  className="px-5 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
                >
                  <GitCompareArrows className="w-4 h-4" />
                  <span>{comparing ? 'Comparing...' : 'Compare CSV with Database'}</span>
                </button>
              </div>
            )}
          </div>

          {inputMode === 'paste' && (
            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                CSV Content (Row 1 = Column Headers)
              </label>
              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV rows here or click 'Load Sample CSV' above to test..."
                className="w-full p-3 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
              />
            </div>
          )}
        </div>
      </SectionCard>

      {/* Input Parameters & Start Live Calculation */}
      <LiveCalculationPanel />

      {/* Results View */}
      {!result ? (
        <EmptyState
          title="No data sheet compared yet"
          description="Upload an Excel/CSV spreadsheet, paste CSV rows, or click Load Sample CSV to compare against existing database records."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <KpiCard
              label="Sheet Rows"
              value={result.summary.sheetRowCount}
              basis="Measured"
              detail={`Compared vs ${result.summary.dbRecordCount} DB records`}
            />
            <KpiCard
              label="Matched (Unchanged)"
              value={result.summary.matchedCount}
              basis="Calculated"
              tone="teal"
            />
            <KpiCard
              label="Modified Values"
              value={result.summary.modifiedCount}
              basis="Calculated"
              tone={result.summary.modifiedCount > 0 ? 'amber' : 'teal'}
              detail="Existing records with changed values"
            />
            <KpiCard
              label="New Records in Sheet"
              value={result.summary.newCount}
              basis="Calculated"
              tone="teal"
              detail="Not yet present in database"
            />
            <KpiCard
              label="In DB Only (Missing)"
              value={result.summary.missingInSheetCount}
              basis="Calculated"
              detail="Database rows absent from sheet"
            />
          </div>

          {numericComparison.length > 0 && (
            <SectionCard
              title="Aggregate Totals: Existing Database vs Uploaded Sheet"
              subtitle="Summed numeric metrics with Aggregate Total distribution pie chart"
              rightSlot={
                numericFields.length > 0 && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[#52636D]">Pie Metric:</span>
                    <select
                      value={activePieKey}
                      onChange={(e) => setPieFieldKey(e.target.value)}
                      className="px-2.5 py-1 text-xs font-medium bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                    >
                      {numericFields.map((nf) => (
                        <option key={nf.key} value={nf.key}>
                          {nf.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )
              }
            >
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-center">
                <div className="h-64 w-full">
                  <div className="text-xs font-semibold text-[#17232B] mb-2">
                    DB vs Sheet Metric Totals
                  </div>
                  <ResponsiveContainer width="100%" height="90%">
                    <BarChart data={numericComparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF1" />
                      <XAxis dataKey="metric" tick={{ fontSize: 10, fill: '#52636D' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#52636D' }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="dbTotal" name="Existing DB Total" fill="#64748B" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="sheetTotal" name="Sheet Total" fill="#0A7B74" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="h-64 w-full">
                  <div className="text-xs font-semibold text-[#17232B] mb-2">
                    Aggregate Total Pie Chart ({activePieField?.label || 'Total'})
                  </div>
                  {aggregatePieData.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-xs text-[#52636D]">
                      No positive aggregate values for this metric.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="90%">
                      <PieChart>
                        <Pie
                          data={aggregatePieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={78}
                          innerRadius={40}
                          paddingAngle={3}
                        >
                          {aggregatePieData.map((entry, idx) => (
                            <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={TOOLTIP_STYLE}
                          formatter={(val) => Number(val ?? 0).toLocaleString()}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="space-y-2.5">
                  {numericComparison.map((nc) => (
                    <div key={nc.metric} className="p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] text-xs">
                      <div className="font-medium text-[#17232B]">{nc.metric}</div>
                      <div className="mt-1 flex items-center justify-between font-mono-num">
                        <span className="text-[#52636D]">DB: {nc.dbTotal.toLocaleString()}</span>
                        <span className="text-[#0A7B74] font-semibold">Sheet: {nc.sheetTotal.toLocaleString()}</span>
                      </div>
                      <div className={`mt-0.5 font-mono-num text-[11px] ${nc.variance === 0 ? 'text-[#52636D]' : 'text-amber-700 font-semibold'}`}>
                        Variance: {nc.variance > 0 ? '+' : ''}{nc.variance.toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SectionCard>
          )}

          <SectionCard
            title="Row-by-Row Comparison & Sync Controls"
            subtitle={`Match key: ${result.keyHeader}. Select New or Modified rows to apply into the ${result.datasetLabel} collection.`}
            rightSlot={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportDiff}
                  className="px-3 py-1.5 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#17232B] inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#0A7B74]" />
                  <span>Export Diff (.xlsx)</span>
                </button>
                <button
                  type="button"
                  disabled={syncing || selectedKeys.size === 0}
                  onClick={handleSyncSelected}
                  className="px-3.5 py-1.5 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>
                    {syncing
                      ? 'Syncing...'
                      : `Apply Selected (${selectedKeys.size}) to DB`}
                  </span>
                </button>
              </div>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1F4F6] rounded-md">
                {(
                  [
                    'all',
                    'Modified',
                    'New Record',
                    'Matched (Unchanged)',
                    'Missing in Sheet',
                  ] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilterStatus(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                      filterStatus === st
                        ? 'bg-white text-[#17232B] shadow-xs'
                        : 'text-[#52636D] hover:text-[#17232B]'
                    }`}
                  >
                    {st === 'all' ? 'All Rows' : st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => runComparison(inputMode === 'paste' ? csvText : undefined)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0A7B74] hover:underline"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Re-run Comparison</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                    <th className="py-2.5 pr-2 font-medium w-8">Sync</th>
                    <th className="py-2.5 px-3 font-medium">Match Key</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Side-by-Side Field Differences (Database → New Sheet)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EDF1]">
                  {filteredRows.map((row) => {
                    const syncable = row.status === 'New Record' || row.status === 'Modified';
                    const checked = selectedKeys.has(row.matchKey);
                    return (
                      <tr key={`${row.matchKey}-${row.rowIndex}`} className="hover:bg-[#F7F9FA] align-top">
                        <td className="py-3 pr-2">
                          {syncable ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelect(row.matchKey)}
                              aria-label={`Select ${row.matchKey} for sync`}
                              className="rounded border-[#C4D0D7] text-[#0A7B74] focus:ring-[#0A7B74]"
                            />
                          ) : (
                            <span className="text-[#C4D0D7]">—</span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-mono-num font-semibold text-[#17232B] whitespace-nowrap">
                            {row.matchKey}
                          </div>
                          {row.rowIndex > 0 && (
                            <div className="text-[11px] text-[#52636D]">Sheet row #{row.rowIndex}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {row.status === 'Matched (Unchanged)' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <Check className="w-3.5 h-3.5" />
                              <span>Matched</span>
                            </span>
                          ) : (
                            <StatusIndicator status={row.status} />
                          )}
                        </td>
                        <td className="py-3 px-3">
                          {row.status === 'Modified' && (
                            <div className="space-y-1.5">
                              {row.fieldDiffs.map((diff) => (
                                <div
                                  key={diff.field}
                                  className="flex flex-wrap items-center gap-2 text-xs"
                                >
                                  <span className="font-medium text-[#17232B] min-w-[160px]">
                                    {diff.label}:
                                  </span>
                                  <span className="font-mono-num text-[#52636D] line-through">
                                    {String(diff.dbValue)}
                                  </span>
                                  <ArrowRight className="w-3 h-3 text-[#0A7B74]" />
                                  <span className="font-mono-num font-semibold text-[#0A7B74]">
                                    {String(diff.sheetValue)}
                                  </span>
                                  {diff.delta !== undefined && (
                                    <span className="font-mono-num text-[11px] text-amber-700 font-medium">
                                      ({diff.delta > 0 ? '+' : ''}
                                      {diff.delta}
                                      {diff.deltaPct !== null && diff.deltaPct !== undefined
                                        ? ` / ${diff.deltaPct > 0 ? '+' : ''}${diff.deltaPct}%`
                                        : ''}
                                      )
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {row.status === 'New Record' && row.sheetRow && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#52636D]">
                              {result.fields.slice(0, 6).map((f) => (
                                <span key={f.key}>
                                  <span className="font-medium text-[#17232B]">{f.label}:</span>{' '}
                                  <span className="font-mono-num">{String(row.sheetRow?.[f.key] ?? '—')}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {row.status === 'Matched (Unchanged)' && (
                            <span className="text-[#52636D]">
                              All compared fields match the existing database record.
                            </span>
                          )}

                          {row.status === 'Missing in Sheet' && row.dbRow && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#52636D]">
                              <span>Present in database only:</span>
                              {result.fields.slice(1, 5).map((f) => (
                                <span key={f.key}>
                                  <span className="font-medium text-[#17232B]">{f.label}:</span>{' '}
                                  <span className="font-mono-num">{String(row.dbRow?.[f.key] ?? '—')}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
