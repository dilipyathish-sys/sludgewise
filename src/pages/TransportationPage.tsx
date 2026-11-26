import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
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
import type { Industry, TransportationRecord } from '../types';

export default function TransportationPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canCreate = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [records, setRecords] = useState<TransportationRecord[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [industryId, setIndustryId] = useState('');
  const [manifestNumber, setManifestNumber] = useState('');
  const [vehicleRegistration, setVehicleRegistration] = useState('KA-01-HG-5120');
  const [transporterName, setTransporterName] = useState('GreenHaul HazWaste Logistics Pvt Ltd');
  const [transporterAuthNo, setTransporterAuthNo] = useState('KSPCB/TRANS/2025/092');
  const [driverName, setDriverName] = useState('Ramesh Gowda');
  const [driverPhone, setDriverPhone] = useState('+91 98451 10942');
  const [dispatchDateTime, setDispatchDateTime] = useState(() => new Date().toISOString().slice(0, 16));
  const [sludgeQuantityKg, setSludgeQuantityKg] = useState('3500');
  const [destinationFacility, setDestinationFacility] = useState('Dabaspet TSDF Secured Landfill (Ramky Enviro)');
  const [docFile, setDocFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [trRes, indRes] = await Promise.all([
        api.get<TransportationRecord[]>(`/api/transportation?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
      ]);
      setRecords(trRes.data);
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('industryId', industryId);
      if (manifestNumber.trim()) fd.append('manifestNumber', manifestNumber.trim());
      fd.append('vehicleRegistration', vehicleRegistration);
      fd.append('transporterName', transporterName);
      fd.append('transporterAuthNo', transporterAuthNo);
      fd.append('driverName', driverName);
      fd.append('driverPhone', driverPhone);
      fd.append('dispatchDateTime', dispatchDateTime);
      fd.append('sludgeQuantityKg', sludgeQuantityKg);
      fd.append('destinationFacility', destinationFacility);
      if (docFile) fd.append('document', docFile);

      await api.post('/api/transportation', fd);
      notify('success', 'Transportation manifest dispatched and logged.');
      setModalOpen(false);
      setDocFile(null);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    id: string,
    shipmentStatus: 'Scheduled' | 'In Transit' | 'Delivered' | 'Verified'
  ) => {
    try {
      await api.patch(`/api/transportation/${id}/status`, { shipmentStatus });
      notify('success', `Shipment status updated to ${shipmentStatus}.`);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transportation"
        subtitle="Track hazardous sludge dispatches, Form-10 manifests, transporter credentials, and delivery confirmations."
        action={
          canCreate && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Dispatch Shipment</span>
            </button>
          )
        }
      />

      <SectionCard title="Transport Manifest & Shipment Log" subtitle="End-to-end chain of custody from ETP bay to treatment facility">
        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : records.length === 0 ? (
          <EmptyState title="No shipments dispatched" description="Create a Form-10 transport manifest when dispatching dewatered sludge." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Manifest & Dispatch</th>
                  <th className="py-2.5 px-3 font-medium">Vehicle & Transporter</th>
                  <th className="py-2.5 px-3 font-medium">Driver</th>
                  <th className="py-2.5 px-3 font-medium">Destination Facility</th>
                  <th className="py-2.5 px-3 font-medium text-right">Quantity (kg)</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Document / Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {records.map((r) => (
                  <tr key={r._id} className="hover:bg-[#F7F9FA] align-top">
                    <td className="py-3 pr-3">
                      <div className="font-mono-num font-semibold text-[#17232B]">{r.manifestNumber}</div>
                      <div className="text-[#52636D]">{new Date(r.dispatchDateTime).toLocaleString()}</div>
                      <div className="text-[#52636D]">{r.industryName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono-num font-medium text-[#17232B]">{r.vehicleRegistration}</div>
                      <div className="text-[#52636D]">{r.transporterName}</div>
                      <div className="text-[11px] text-[#52636D]">{r.transporterAuthNo}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-[#17232B]">{r.driverName}</div>
                      <div className="text-[#52636D] font-mono-num">{r.driverPhone}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[210px] text-[#17232B]">{r.destinationFacility}</td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold">{r.sludgeQuantityKg.toLocaleString()}</td>
                    <td className="py-3 px-3">
                      <StatusIndicator status={r.shipmentStatus} />
                      {r.deliveryConfirmedAt && (
                        <div className="text-[11px] text-[#52636D] mt-0.5">
                          Delivered {r.deliveryConfirmedAt.slice(0, 10)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right space-y-1.5">
                      <div>
                        <select
                          value={r.shipmentStatus}
                          onChange={(e) =>
                            handleStatusChange(
                              r._id,
                              e.target.value as 'Scheduled' | 'In Transit' | 'Delivered' | 'Verified'
                            )
                          }
                          className="text-[11px] bg-[#F7F9FA] border border-[#D8E1E6] rounded px-2 py-1"
                        >
                          <option value="Scheduled">Scheduled</option>
                          <option value="In Transit">In Transit</option>
                          <option value="Delivered">Delivered</option>
                          <option value="Verified">Verified</option>
                        </select>
                      </div>
                      {r.documentUrl && (
                        <button
                          type="button"
                          onClick={() => api.downloadFile(r.documentUrl!, r.documentName || 'manifest.pdf')}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0A7B74] hover:underline"
                        >
                          <Download className="w-3 h-3" />
                          <span>Manifest Doc</span>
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

      <Modal open={modalOpen} title="Dispatch Hazardous Sludge Shipment" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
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
              <label className="block text-xs font-medium mb-1">Transport Manifest # (Form-10)</label>
              <input type="text" value={manifestNumber} onChange={(e) => setManifestNumber(e.target.value)} placeholder="Auto-generated if blank" className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Vehicle Registration</label>
              <input type="text" required value={vehicleRegistration} onChange={(e) => setVehicleRegistration(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Transporter Name</label>
              <input type="text" required value={transporterName} onChange={(e) => setTransporterName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Transporter Auth #</label>
              <input type="text" required value={transporterAuthNo} onChange={(e) => setTransporterAuthNo(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Driver Name</label>
              <input type="text" required value={driverName} onChange={(e) => setDriverName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Driver Phone</label>
              <input type="text" value={driverPhone} onChange={(e) => setDriverPhone(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Quantity (kg)</label>
              <input type="number" required value={sludgeQuantityKg} onChange={(e) => setSludgeQuantityKg(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Dispatch Date & Time</label>
              <input type="datetime-local" required value={dispatchDateTime} onChange={(e) => setDispatchDateTime(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Destination Facility</label>
              <input type="text" required value={destinationFacility} onChange={(e) => setDestinationFacility(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Supporting Manifest / Weighbridge Upload</label>
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[#0A7B74]/50 bg-[#F7F9FA] cursor-pointer text-xs">
              <Upload className="w-4 h-4 text-[#0A7B74]" />
              <span>{docFile ? docFile.name : 'Attach signed Form-10 or weighbridge slip (PDF/Image)'}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">
              {saving ? 'Dispatching...' : 'Create Dispatch'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
