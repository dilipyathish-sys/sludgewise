import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Plus, Upload } from 'lucide-react';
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
import type { DisposalRecord, Industry, TransportationRecord } from '../types';

export default function DisposalManagementPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canVerify = user?.role === 'Administrator' || user?.role === 'Environmental Officer';

  const [records, setRecords] = useState<DisposalRecord[]>([]);
  const [transports, setTransports] = useState<TransportationRecord[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [industryId, setIndustryId] = useState('');
  const [transportationId, setTransportationId] = useState('');
  const [manifestNumber, setManifestNumber] = useState('');
  const [disposalFacilityName, setDisposalFacilityName] = useState('Dabaspet TSDF Secured Landfill (Ramky Enviro)');
  const [facilityAuthDetails, setFacilityAuthDetails] = useState('CPCB/KSPCB TSDF Auth #TSDF-KA-01/2024');
  const [disposalMethod, setDisposalMethod] = useState('TSDF Secured Landfill');
  const [quantityDisposedKg, setQuantityDisposedKg] = useState('2650');
  const [disposalDate, setDisposalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [certFile, setCertFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [dispRes, trRes, indRes] = await Promise.all([
        api.get<DisposalRecord[]>(`/api/disposal?industryId=${selectedIndustryId}`),
        api.get<TransportationRecord[]>(`/api/transportation?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
      ]);
      setRecords(dispRes.data);
      setTransports(trRes.data);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('industryId', industryId);
      if (transportationId) fd.append('transportationId', transportationId);
      fd.append('manifestNumber', manifestNumber || 'UNLINKED');
      fd.append('disposalFacilityName', disposalFacilityName);
      fd.append('facilityAuthDetails', facilityAuthDetails);
      fd.append('disposalMethod', disposalMethod);
      fd.append('quantityDisposedKg', quantityDisposedKg);
      fd.append('disposalDate', disposalDate);
      fd.append('remarks', remarks);
      if (certFile) fd.append('certificate', certFile);

      await api.post('/api/disposal', fd);
      notify('success', 'Disposal record created and queued for Environmental Officer verification.');
      setModalOpen(false);
      setCertFile(null);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async (id: string, status: 'Verified' | 'Attention Required') => {
    try {
      await api.patch(`/api/disposal/${id}/verify`, { verificationStatus: status });
      notify('success', `Disposal record marked ${status}.`);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Disposal Management"
        subtitle="Record final sludge disposal, link transport manifests for end-to-end traceability, upload TSDF certificates, and verify disposal compliance."
        action={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Record Disposal</span>
          </button>
        }
      />

      <SectionCard title="Final Disposal & Certificate Verification Log" subtitle="Complete traceability from transport manifest to authorised TSDF or kiln disposal">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : records.length === 0 ? (
          <EmptyState title="No disposal records logged" description="Link completed transportation manifests with final disposal certificates." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Disposal Ref & Date</th>
                  <th className="py-2.5 px-3 font-medium">Manifest Traceability</th>
                  <th className="py-2.5 px-3 font-medium">Facility & Authorisation</th>
                  <th className="py-2.5 px-3 font-medium">Method</th>
                  <th className="py-2.5 px-3 font-medium text-right">Quantity (kg)</th>
                  <th className="py-2.5 px-3 font-medium">Verification</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Certificate / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F7F9FA] align-top">
                    <td className="py-3 pr-3">
                      <div className="font-mono-num font-semibold text-[#17232B]">{r.disposalRefNo}</div>
                      <div className="text-[#52636D]">{r.disposalDate}</div>
                      <div className="text-[#52636D]">{r.industryName}</div>
                    </td>
                    <td className="py-3 px-3 font-mono-num text-[#0A7B74] font-medium">{r.manifestNumber}</td>
                    <td className="py-3 px-3 max-w-[230px]">
                      <div className="text-[#17232B] font-medium">{r.disposalFacilityName}</div>
                      <div className="text-[#52636D]">{r.facilityAuthDetails}</div>
                    </td>
                    <td className="py-3 px-3 text-[#17232B]">{r.disposalMethod}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold">{r.quantityDisposedKg.toLocaleString()}</td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={r.verificationStatus} />
                      {r.verifiedBy && (
                        <div className="text-[11px] text-[#52636D] mt-0.5">By {r.verifiedBy}</div>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right space-y-1.5">
                      {canVerify && r.verificationStatus !== 'Verified' && (
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleVerify(r._id, 'Verified')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0A7B74] hover:bg-[#07635D] text-white text-[11px] font-medium"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Verify</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVerify(r._id, 'Attention Required')}
                            className="px-2 py-1 rounded border border-amber-300 text-amber-800 text-[11px] font-medium hover:bg-amber-50"
                          >
                            Flag
                          </button>
                        </div>
                      )}
                      {r.certificateUrl && (
                        <button
                          type="button"
                          onClick={() => api.downloadFile(r.certificateUrl!, r.certificateName || 'disposal-cert.pdf')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0A7B74] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>Certificate</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal open={modalOpen} title="Record Final Sludge Disposal" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className="block text-xs font-medium mb-1">Link Transportation Manifest</label>
              <select
                value={transportationId}
                onChange={(e) => {
                  const tr = transports.find((t) => t._id === e.target.value);
                  setTransportationId(e.target.value);
                  if (tr) {
                    setManifestNumber(tr.manifestNumber);
                    setQuantityDisposedKg(String(tr.sludgeQuantityKg));
                    setDisposalFacilityName(tr.destinationFacility);
                  }
                }}
                className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg"
              >
                <option value="">Manual Manifest Entry</option>
                {transports.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.manifestNumber} ({t.sludgeQuantityKg} kg)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Manifest Number</label>
              <input type="text" required value={manifestNumber} onChange={(e) => setManifestNumber(e.target.value)} placeholder="FORM10-KA-2026-..." className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Disposal Method</label>
              <select value={disposalMethod} onChange={(e) => setDisposalMethod(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
                <option>TSDF Secured Landfill</option>
                <option>Co-processing in Cement Kiln</option>
                <option>Incineration</option>
                <option>Resource Recovery</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Disposal Facility Name</label>
              <input type="text" required value={disposalFacilityName} onChange={(e) => setDisposalFacilityName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Facility Authorisation Details</label>
              <input type="text" required value={facilityAuthDetails} onChange={(e) => setFacilityAuthDetails(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Quantity Disposed (kg)</label>
              <input type="number" required value={quantityDisposedKg} onChange={(e) => setQuantityDisposedKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Disposal Date</label>
              <input type="date" required value={disposalDate} onChange={(e) => setDisposalDate(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Disposal Certificate Upload (PDF / Image)</label>
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[#0A7B74]/50 bg-[#F7F9FA] cursor-pointer text-xs">
              <Upload className="w-4 h-4 text-[#0A7B74]" />
              <span>{certFile ? certFile.name : 'Upload TSDF / Co-processing disposal certificate'}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => setCertFile(e.target.files?.[0] || null)} />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Remarks</label>
            <input type="text" value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">Save Disposal</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
