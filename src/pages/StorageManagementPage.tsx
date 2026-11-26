import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Droplets, Plus, Wind } from 'lucide-react';
import {
  EmptyState,
  KpiCard,
  LoadingSkeleton,
  Modal,
  PageHeader,
  SectionCard,
  StatusIndicator,
} from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { Industry, StorageRecord } from '../types';

export default function StorageManagementPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canEdit = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [bays, setBays] = useState<StorageRecord[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [loading, setLoading] = useState(true);
  const [bayModalOpen, setBayModalOpen] = useState(false);
  const [logModal, setLogModal] = useState<{ bay: StorageRecord; type: 'leachate' | 'odour' } | null>(null);

  // Bay form
  const [industryId, setIndustryId] = useState('');
  const [bayCode, setBayCode] = useState('');
  const [storageLocation, setStorageLocation] = useState('Covered Hazardous Shed C');
  const [capacityKg, setCapacityKg] = useState('10000');
  const [currentQuantityKg, setCurrentQuantityKg] = useState('4200');
  const [sludgeCategory, setSludgeCategory] = useState('Chemical ETP Cake');
  const [moistureContentPct, setMoistureContentPct] = useState('68');
  const [maxAllowedDurationDays, setMaxAllowedDurationDays] = useState('90');

  // Leachate / Odour form
  const [leachateDetected, setLeachateDetected] = useState(false);
  const [leachatePh, setLeachatePh] = useState('7.2');
  const [leachateAction, setLeachateAction] = useState('Sump dry; secondary containment intact');
  const [odourIntensity, setOdourIntensity] = useState<'None' | 'Mild' | 'Moderate' | 'Severe'>('None');
  const [odourNotes, setOdourNotes] = useState('Routine perimeter inspection completed');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [storRes, indRes] = await Promise.all([
        api.get<StorageRecord[]>(`/api/storage?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
      ]);
      setBays(storRes.data);
      setIndustries(indRes.data);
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

  const handleAddBay = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/api/storage', {
        industryId,
        bayCode,
        storageLocation,
        capacityKg: Number(capacityKg),
        currentQuantityKg: Number(currentQuantityKg),
        sludgeCategory,
        moistureContentPct: Number(moistureContentPct),
        maxAllowedDurationDays: Number(maxAllowedDurationDays),
      });
      notify('success', 'Storage facility bay registered.');
      setBayModalOpen(false);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logModal) return;
    setSaving(true);
    try {
      if (logModal.type === 'leachate') {
        await api.post(`/api/storage/${logModal.bay._id}/leachate`, {
          detected: leachateDetected,
          phLevel: Number(leachatePh),
          actionTaken: leachateAction,
        });
        notify('success', `Leachate check recorded for ${logModal.bay.bayCode}.`);
      } else {
        await api.post(`/api/storage/${logModal.bay._id}/odour`, {
          intensity: odourIntensity,
          notes: odourNotes,
        });
        notify('success', `Odour monitoring log recorded for ${logModal.bay.bayCode}.`);
      }
      setLogModal(null);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const totalCap = bays.reduce((a, b) => a + b.capacityKg, 0);
  const totalStored = bays.reduce((a, b) => a + b.currentQuantityKg, 0);
  const overallUtil = totalCap > 0 ? ((totalStored / totalCap) * 100).toFixed(1) : '0.0';
  const alertBays = bays.filter((b) => b.status !== 'Normal').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Storage Management"
        subtitle="Monitor sludge storage bays, utilisation capacity, duration limits, leachate containment, and odour logs."
        action={
          canEdit && (
            <button
              type="button"
              onClick={() => setBayModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Storage Bay</span>
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Total Stored Sludge" value={totalStored.toLocaleString()} unit="kg" basis="Measured" />
        <KpiCard
          label="Overall Storage Utilisation"
          value={`${overallUtil}%`}
          basis="Calculated"
          tone={Number(overallUtil) >= 80 ? 'amber' : 'teal'}
          detail={`Across ${bays.length} monitored storage bays (${totalCap.toLocaleString()} kg capacity)`}
        />
        <KpiCard
          label="Bays Requiring Attention"
          value={alertBays}
          basis="Calculated"
          tone={alertBays > 0 ? 'amber' : 'teal'}
          detail="Approaching capacity or statutory storage duration limit"
        />
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : bays.length === 0 ? (
        <EmptyState title="No storage bays configured" description="Add a covered hazardous sludge storage bay to track capacity, duration, leachate, and odour." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {bays.map((bay) => (
            <SectionCard
              key={bay._id}
              title={`${bay.bayCode} — ${bay.storageLocation}`}
              subtitle={`${bay.industryName} · ${bay.sludgeCategory}`}
              rightSlot={<StatusIndicator status={bay.status} />}
            >
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#52636D]">Storage Utilisation</span>
                    <span className="font-mono-num font-semibold text-[#17232B]">
                      {bay.currentQuantityKg.toLocaleString()} / {bay.capacityKg.toLocaleString()} kg ({bay.utilisationPct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-[#E6EDF1] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        bay.utilisationPct >= 90
                          ? 'bg-red-600'
                          : bay.utilisationPct >= 80
                          ? 'bg-amber-600'
                          : 'bg-[#0A7B74]'
                      }`}
                      style={{ width: `${Math.min(100, bay.utilisationPct)}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs pt-1">
                  <div>
                    <div className="text-[#52636D]">Stored Since</div>
                    <div className="font-mono-num font-medium text-[#17232B] mt-0.5">{bay.storageDate}</div>
                  </div>
                  <div>
                    <div className="text-[#52636D]">Storage Duration</div>
                    <div className={`font-mono-num font-semibold mt-0.5 ${bay.storageDurationDays >= 75 ? 'text-amber-700' : 'text-[#17232B]'}`}>
                      {bay.storageDurationDays} / {bay.maxAllowedDurationDays} days
                    </div>
                  </div>
                  <div>
                    <div className="text-[#52636D]">Cake Moisture</div>
                    <div className="font-mono-num font-medium text-[#17232B] mt-0.5">{bay.moistureContentPct}%</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E6EDF1] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#17232B]">Latest Leachate Check</span>
                      <button
                        type="button"
                        onClick={() => setLogModal({ bay, type: 'leachate' })}
                        className="inline-flex items-center gap-1 text-[#0A7B74] font-medium hover:underline"
                      >
                        <Droplets className="w-3 h-3" />
                        <span>Log</span>
                      </button>
                    </div>
                    {bay.leachateLogs?.[0] ? (
                      <p className="text-[#52636D]">
                        {bay.leachateLogs[0].detected ? 'Seepage Detected' : 'Dry'} · pH {bay.leachateLogs[0].phLevel ?? '—'} — {bay.leachateLogs[0].actionTaken}
                      </p>
                    ) : (
                      <p className="text-[#52636D]">No leachate checks logged.</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold text-[#17232B]">Latest Odour Check</span>
                      <button
                        type="button"
                        onClick={() => setLogModal({ bay, type: 'odour' })}
                        className="inline-flex items-center gap-1 text-[#0A7B74] font-medium hover:underline"
                      >
                        <Wind className="w-3 h-3" />
                        <span>Log</span>
                      </button>
                    </div>
                    {bay.odourLogs?.[0] ? (
                      <p className="text-[#52636D]">
                        {bay.odourLogs[0].intensity} — {bay.odourLogs[0].notes}
                      </p>
                    ) : (
                      <p className="text-[#52636D]">No odour checks logged.</p>
                    )}
                  </div>
                </div>
              </div>
            </SectionCard>
          ))}
        </div>
      )}

      {/* Add Bay Modal */}
      <Modal open={bayModalOpen} title="Register Storage Facility Bay" onClose={() => setBayModalOpen(false)}>
        <form onSubmit={handleAddBay} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Industry</label>
              <select value={industryId} onChange={(e) => setIndustryId(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
                {industries.map((ind) => (
                  <option key={ind._id} value={ind._id}>{ind.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bay Code</label>
              <input type="text" required value={bayCode} onChange={(e) => setBayCode(e.target.value)} placeholder="STOR-BAY-04" className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Storage Location</label>
            <input type="text" required value={storageLocation} onChange={(e) => setStorageLocation(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Capacity (kg)</label>
              <input type="number" required value={capacityKg} onChange={(e) => setCapacityKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Current Qty (kg)</label>
              <input type="number" required value={currentQuantityKg} onChange={(e) => setCurrentQuantityKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Moisture (%)</label>
              <input type="number" step="0.1" value={moistureContentPct} onChange={(e) => setMoistureContentPct(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Max Days</label>
              <input type="number" value={maxAllowedDurationDays} onChange={(e) => setMaxAllowedDurationDays(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Sludge Category</label>
            <select value={sludgeCategory} onChange={(e) => setSludgeCategory(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
              <option>Chemical ETP Cake</option>
              <option>Biological Dewatered</option>
              <option>Oily Sludge</option>
              <option>Heavy Metal Sludge</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBayModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">Save Bay</button>
          </div>
        </form>
      </Modal>

      {/* Leachate / Odour Log Modal */}
      <Modal
        open={Boolean(logModal)}
        title={logModal?.type === 'leachate' ? `Log Leachate Check — ${logModal.bay.bayCode}` : `Log Odour Check — ${logModal?.bay.bayCode}`}
        onClose={() => setLogModal(null)}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleLogSubmit} className="space-y-4">
          {logModal?.type === 'leachate' ? (
            <>
              <label className="flex items-center gap-2 text-xs font-medium text-[#17232B]">
                <input type="checkbox" checked={leachateDetected} onChange={(e) => setLeachateDetected(e.target.checked)} />
                <span>Leachate seepage detected in sump</span>
              </label>
              <div>
                <label className="block text-xs font-medium mb-1">Sump / Runoff pH</label>
                <input type="number" step="0.1" value={leachatePh} onChange={(e) => setLeachatePh(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Action Taken</label>
                <textarea rows={2} value={leachateAction} onChange={(e) => setLeachateAction(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium mb-1">Odour Intensity</label>
                <select value={odourIntensity} onChange={(e) => setOdourIntensity(e.target.value as 'None' | 'Mild' | 'Moderate' | 'Severe')} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
                  <option value="None">None</option>
                  <option value="Mild">Mild</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Severe">Severe</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Observation & Mitigation Notes</label>
                <textarea rows={2} value={odourNotes} onChange={(e) => setOdourNotes(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
              </div>
            </>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLogModal(null)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">Save Log</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
