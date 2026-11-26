import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { Industry } from '../types';
import { Modal } from './UI';

interface AddIndustryModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (created: Industry) => void;
}

export default function AddIndustryModal({ open, onClose, onCreated }: AddIndustryModalProps) {
  const { user, notify, refreshIndustries, setSelectedIndustryId } = useAuth();

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [sector, setSector] = useState('Specialty Chemicals');
  const [location, setLocation] = useState('Bengaluru Industrial Area');
  const [pcbConsentNo, setPcbConsentNo] = useState('');
  const [consentValidUntil, setConsentValidUntil] = useState(() =>
    new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10)
  );
  const [contactOfficer, setContactOfficer] = useState(user?.name || '');

  // Starter ETP Unit & Storage Bay provisioning
  const [etpUnitCode, setEtpUnitCode] = useState('');
  const [designCapacityM3Day, setDesignCapacityM3Day] = useState('350');
  const [treatmentProcess, setTreatmentProcess] = useState(
    'Physico-Chemical + Biological + Filter Press'
  );
  const [storageBayCode, setStorageBayCode] = useState('');
  const [storageCapacityKg, setStorageCapacityKg] = useState('12000');
  const [switchScope, setSwitchScope] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleCodeChange = (val: string) => {
    const upper = val.toUpperCase();
    setCode(upper);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post<Industry & { etpUnit?: { unitCode: string }; storageBay?: { bayCode: string } }>(
        '/api/industries',
        {
          name,
          code,
          sector,
          location,
          pcbConsentNo,
          consentValidUntil,
          contactOfficer,
          etpUnitCode: etpUnitCode.trim() || undefined,
          designCapacityM3Day: Number(designCapacityM3Day) || 350,
          treatmentProcess,
          storageBayCode: storageBayCode.trim() || undefined,
          storageCapacityKg: Number(storageCapacityKg) || 12000,
        }
      );

      const created = res.data;
      refreshIndustries();
      if (switchScope) {
        setSelectedIndustryId(created._id);
      }
      notify(
        'success',
        `Registered ${created.name} (${created.code}) with ${created.etpUnit?.unitCode || 'ETP unit'} & ${created.storageBay?.bayCode || 'storage bay'}.`
      );
      setName('');
      setCode('');
      setPcbConsentNo('');
      setEtpUnitCode('');
      setStorageBayCode('');
      onCreated?.(created);
      onClose();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const previewSlug = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'NEW';

  return (
    <Modal open={open} title="Create & Register New Industry" onClose={onClose} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Industry Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Narmada Pharma & API Ltd."
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Industry Code</label>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              placeholder="e.g. IND-NRM-04"
              className="w-full px-3 py-2 text-xs font-mono-num uppercase bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Industrial Sector</label>
            <input
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Plant Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">
              CPCB / KSPCB Consent #
            </label>
            <input
              type="text"
              value={pcbConsentNo}
              onChange={(e) => setPcbConsentNo(e.target.value)}
              placeholder={`KSPCB/CFO/${previewSlug}/2026`}
              className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">Consent Valid Until</label>
            <input
              type="date"
              value={consentValidUntil}
              onChange={(e) => setConsentValidUntil(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#17232B] mb-1">EHS Contact Officer</label>
            <input
              type="text"
              value={contactOfficer}
              onChange={(e) => setContactOfficer(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
            />
          </div>
        </div>

        {/* Auto-provisioned ETP Unit & Storage Bay */}
        <div className="p-3.5 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] space-y-3">
          <div className="text-xs font-semibold text-[#17232B]">
            Starter ETP Unit & Storage Bay (Auto-Provisioned)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#52636D] mb-1">ETP Unit Code</label>
              <input
                type="text"
                value={etpUnitCode}
                onChange={(e) => setEtpUnitCode(e.target.value)}
                placeholder={`ETP-${previewSlug}-01`}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num uppercase bg-white border border-[#D8E1E6] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#52636D] mb-1">Design Flow (m³/day)</label>
              <input
                type="number"
                min="10"
                value={designCapacityM3Day}
                onChange={(e) => setDesignCapacityM3Day(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#52636D] mb-1">Storage Bay Code</label>
              <input
                type="text"
                value={storageBayCode}
                onChange={(e) => setStorageBayCode(e.target.value)}
                placeholder={`STOR-${previewSlug}-01`}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num uppercase bg-white border border-[#D8E1E6] rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-[#52636D] mb-1">Treatment Process</label>
              <input
                type="text"
                value={treatmentProcess}
                onChange={(e) => setTreatmentProcess(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D8E1E6] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#52636D] mb-1">Storage Bay Capacity (kg)</label>
              <input
                type="number"
                min="500"
                value={storageCapacityKg}
                onChange={(e) => setStorageCapacityKg(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono-num bg-white border border-[#D8E1E6] rounded-md"
              />
            </div>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#17232B] cursor-pointer">
          <input
            type="checkbox"
            checked={switchScope}
            onChange={(e) => setSwitchScope(e.target.checked)}
            className="rounded border-[#C4D0D7] text-[#0A7B74] focus:ring-[#0A7B74]"
          />
          <span>Immediately switch Plant Scope to this newly created industry</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border border-[#D8E1E6] text-[#52636D] hover:bg-[#F7F9FA]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white disabled:opacity-60"
          >
            {saving ? 'Creating...' : 'Create Industry'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
