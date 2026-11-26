import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Plus, Upload } from 'lucide-react';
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
import type {
  AuditLog,
  ComplianceRecord,
  Industry,
  SafetyInspection,
  SystemSettings,
} from '../types';

export default function ComplianceSafetyPage() {
  const { user, selectedIndustryId, notify } = useAuth();
  const { simulationVersion } = useSimulation();
  const hasLoadedRef = useRef(false);
  const canManageCompliance = user?.role === 'Administrator' || user?.role === 'Environmental Officer';

  const [tab, setTab] = useState<'compliance' | 'safety' | 'audit'>('compliance');
  const [compliance, setCompliance] = useState<ComplianceRecord[]>([]);
  const [inspections, setInspections] = useState<SafetyInspection[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [compModal, setCompModal] = useState(false);
  const [safeModal, setSafeModal] = useState(false);

  // Compliance form
  const [industryId, setIndustryId] = useState('');
  const [authority, setAuthority] = useState<'CPCB' | 'KSPCB' | 'MOEFCC' | 'Internal EHS'>('KSPCB');
  const [category, setCategory] = useState('Hazardous Waste Authorisation');
  const [title, setTitle] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [checklistCompleted, setChecklistCompleted] = useState(false);
  const [compFile, setCompFile] = useState<File | null>(null);

  // Safety form
  const [areaInspected, setAreaInspected] = useState('Filter Press & Chemical Conditioning Bay');
  const [ppeCompliancePct, setPpeCompliancePct] = useState('96');
  const [ppeVerified, setPpeVerified] = useState(true);
  const [leachateContainmentOk, setLeachateContainmentOk] = useState(true);
  const [ventilationOdourControlOk, setVentilationOdourControlOk] = useState(true);
  const [incidentReported, setIncidentReported] = useState(false);
  const [incidentSummary, setIncidentSummary] = useState('');
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [compRes, safeRes, indRes, setRes] = await Promise.all([
        api.get<ComplianceRecord[]>(`/api/compliance?industryId=${selectedIndustryId}`),
        api.get<SafetyInspection[]>(`/api/safety-inspections?industryId=${selectedIndustryId}`),
        api.get<Industry[]>('/api/industries'),
        api.get<SystemSettings>('/api/settings'),
      ]);
      setCompliance(compRes.data);
      setInspections(safeRes.data);
      setIndustries(indRes.data);
      setSettings(setRes.data);
      if (!industryId && indRes.data.length > 0) setIndustryId(indRes.data[0]._id);

      if (canManageCompliance) {
        const auditRes = await api.get<AuditLog[]>('/api/audit-logs');
        setAuditLogs(auditRes.data);
      }
      hasLoadedRef.current = true;
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIndustryId, notify, canManageCompliance, industryId]);

  useEffect(() => {
    loadData(hasLoadedRef.current);
  }, [loadData, simulationVersion]);

  const handleCreateCompliance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('industryId', industryId);
      fd.append('authority', authority);
      fd.append('category', category);
      fd.append('title', title);
      fd.append('referenceNumber', referenceNumber);
      fd.append('issueDate', issueDate);
      fd.append('expiryDate', expiryDate);
      fd.append('checklistCompleted', String(checklistCompleted));
      if (compFile) fd.append('document', compFile);

      await api.post('/api/compliance', fd);
      notify('success', 'Compliance record saved.');
      setCompModal(false);
      setTitle('');
      setCompFile(null);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyCompliance = async (rec: ComplianceRecord) => {
    try {
      await api.patch(`/api/compliance/${rec._id}/status`, {
        status: 'Verified',
        checklistCompleted: true,
        requiredDocumentsPresent: rec.requiredDocumentsPresent,
      });
      notify('success', `${rec.recordCode} marked Verified.`);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleCreateSafety = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/api/safety-inspections', {
        industryId,
        areaInspected,
        ppeCompliancePct: Number(ppeCompliancePct),
        ppeVerified,
        leachateContainmentOk,
        ventilationOdourControlOk,
        incidentReported,
        incidentSummary,
        correctiveAction,
      });
      notify('success', 'Safety & PPE inspection logged.');
      setSafeModal(false);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const verifiedCount = compliance.filter((c) => c.status === 'Verified').length;
  const attentionCount =
    compliance.filter((c) => c.status === 'Attention Required').length +
    inspections.filter((s) => s.status === 'Attention Required').length;
  const pendingCount = compliance.filter((c) => c.status === 'Pending').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Compliance & Safety"
        subtitle="CPCB / KSPCB hazardous waste compliance, authorisation expiry tracking, configurable checklists, PPE inspections, and incident audit logs."
        action={
          <div className="flex items-center gap-2">
            {canManageCompliance && (
              <button
                type="button"
                onClick={() => setCompModal(true)}
                className="px-3.5 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Compliance Record</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSafeModal(true)}
              className="px-3.5 py-2 rounded-lg border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-[#17232B] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Safety Inspection</span>
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Verified Compliance Records" value={`${verifiedCount} / ${compliance.length}`} basis="Measured" tone="teal" />
        <KpiCard label="Pending Verification" value={pendingCount} basis="Measured" tone={pendingCount > 0 ? 'amber' : 'teal'} detail="Incomplete checklists or missing documents cannot auto-verify" />
        <KpiCard label="Attention Required (Compliance & EHS)" value={attentionCount} basis="Measured" tone={attentionCount > 0 ? 'red' : 'teal'} />
      </div>

      {/* Checklist Overview */}
      {settings?.complianceChecklistItems && (
        <SectionCard title="Configured Regulatory Checklist Requirements" subtitle="Required items before any compliance record can transition to Verified">
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-[#17232B]">
            {settings.complianceChecklistItems.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-mono-num text-[#0A7B74] font-semibold">0{idx + 1}.</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* Segmented Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#E6EDF1] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('compliance')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${tab === 'compliance' ? 'bg-white text-[#17232B] shadow-sm' : 'text-[#52636D]'}`}
        >
          CPCB / KSPCB Records
        </button>
        <button
          type="button"
          onClick={() => setTab('safety')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${tab === 'safety' ? 'bg-white text-[#17232B] shadow-sm' : 'text-[#52636D]'}`}
        >
          Safety & PPE Inspections
        </button>
        {canManageCompliance && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${tab === 'audit' ? 'bg-white text-[#17232B] shadow-sm' : 'text-[#52636D]'}`}
          >
            Audit History
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : tab === 'compliance' ? (
        <SectionCard title="Regulatory Authorisations & Filings" subtitle="Tracks document completeness, expiry dates, and review status">
          {compliance.length === 0 ? (
            <EmptyState title="No compliance records" description="Add CPCB/KSPCB consent authorisations, Form-4 returns, or manifest records." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                    <th className="py-2.5 pr-3 font-medium">Code & Authority</th>
                    <th className="py-2.5 px-3 font-medium">Title & Reference</th>
                    <th className="py-2.5 px-3 font-medium">Checklist / Docs</th>
                    <th className="py-2.5 px-3 font-medium">Expiry Date</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6EDF1]">
                  {compliance.map((c) => {
                    const daysLeft = Math.ceil((new Date(c.expiryDate).getTime() - Date.now()) / 86400000);
                    return (
                      <tr key={c._id} className="hover:bg-[#F7F9FA] align-top">
                        <td className="py-3 pr-3">
                          <div className="font-mono-num font-semibold text-[#17232B]">{c.recordCode}</div>
                          <div className="text-[#0A7B74] font-medium">{c.authority}</div>
                          <div className="text-[#52636D]">{c.industryName}</div>
                        </td>
                        <td className="py-3 px-3 max-w-[260px]">
                          <div className="font-medium text-[#17232B]">{c.title}</div>
                          <div className="font-mono-num text-[#52636D]">{c.referenceNumber}</div>
                          {c.notes && <div className="text-[#52636D] mt-0.5">{c.notes}</div>}
                        </td>
                        <td className="py-3 px-3">
                          <div className={c.checklistCompleted ? 'text-emerald-700' : 'text-amber-700'}>
                            Checklist: {c.checklistCompleted ? 'Complete' : 'Incomplete'}
                          </div>
                          <div className={c.requiredDocumentsPresent ? 'text-emerald-700' : 'text-red-700'}>
                            Docs: {c.requiredDocumentsPresent ? 'On file' : 'Missing'}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num">
                          <div>{c.expiryDate}</div>
                          <div className={`text-[11px] ${daysLeft <= 30 ? 'text-red-700 font-semibold' : 'text-[#52636D]'}`}>
                            {daysLeft <= 0 ? 'Expired' : `${daysLeft}d remaining`}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <StatusIndicator status={c.status} />
                        </td>
                        <td className="py-3 pl-3 text-right space-y-1.5">
                          {canManageCompliance && c.status !== 'Verified' && (
                            <button
                              type="button"
                              onClick={() => handleVerifyCompliance(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0A7B74] hover:bg-[#07635D] text-white text-[11px] font-medium"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                          )}
                          {c.documentUrl && (
                            <button
                              type="button"
                              onClick={() => api.downloadFile(c.documentUrl!, c.documentName || 'compliance-doc.pdf')}
                              className="block ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#0A7B74] hover:underline"
                            >
                              <Download className="w-3 h-3" />
                              <span>Document</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      ) : tab === 'safety' ? (
        <SectionCard title="Safety Inspections, PPE Compliance & Incident Log" subtitle="Operational EHS verification across ETP and storage zones">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Code & Date</th>
                  <th className="py-2.5 px-3 font-medium">Area & Inspector</th>
                  <th className="py-2.5 px-3 font-medium text-right">PPE (%)</th>
                  <th className="py-2.5 px-3 font-medium">Containment & Ventilation</th>
                  <th className="py-2.5 px-3 font-medium">Incidents / Actions</th>
                  <th className="py-2.5 pl-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {inspections.map((s) => (
                  <tr key={s._id} className="hover:bg-[#F7F9FA] align-top">
                    <td className="py-3 pr-3 font-mono-num">
                      <div className="font-semibold text-[#17232B]">{s.inspectionCode}</div>
                      <div className="text-[#52636D]">{s.inspectionDate}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-[#17232B]">{s.areaInspected}</div>
                      <div className="text-[#52636D]">{s.industryName} · {s.inspectorName}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-num font-semibold">{s.ppeCompliancePct}%</td>
                    <td className="py-3 px-3">
                      <div>Leachate Sump: {s.leachateContainmentOk ? 'OK' : 'Issue'}</div>
                      <div>Ventilation/Odour: {s.ventilationOdourControlOk ? 'OK' : 'Issue'}</div>
                    </td>
                    <td className="py-3 px-3 max-w-[260px]">
                      {s.incidentReported ? (
                        <div>
                          <div className="text-red-700 font-medium">{s.incidentSummary}</div>
                          <div className="text-[#52636D] mt-0.5">Action: {s.correctiveAction}</div>
                        </div>
                      ) : (
                        <span className="text-[#52636D]">No incidents reported</span>
                      )}
                    </td>
                    <td className="py-3 pl-3">
                      <StatusIndicator status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : (
        <SectionCard title="Compliance & Operations Audit Trail" subtitle="Immutable log of authentication, data entries, verifications, and report exports">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#D8E1E6] text-[#52636D]">
                  <th className="py-2.5 pr-3 font-medium">Timestamp</th>
                  <th className="py-2.5 px-3 font-medium">Actor & Role</th>
                  <th className="py-2.5 px-3 font-medium">Module</th>
                  <th className="py-2.5 px-3 font-medium">Action</th>
                  <th className="py-2.5 pl-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6EDF1]">
                {auditLogs.map((log) => (
                  <tr key={log._id} className="hover:bg-[#F7F9FA]">
                    <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap text-[#52636D]">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-[#17232B]">{log.actorName}</span> ·{' '}
                      <span className="text-[#0A7B74]">{log.actorRole}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[#17232B]">{log.module}</td>
                    <td className="py-2.5 px-3 font-mono-num text-[#17232B]">{log.action}</td>
                    <td className="py-2.5 pl-3 text-[#52636D]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {/* Compliance Modal */}
      <Modal open={compModal} title="Add Regulatory Compliance Record" onClose={() => setCompModal(false)}>
        <form onSubmit={handleCreateCompliance} className="space-y-4">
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
              <label className="block text-xs font-medium mb-1">Authority</label>
              <select value={authority} onChange={(e) => setAuthority(e.target.value as 'CPCB' | 'KSPCB' | 'MOEFCC' | 'Internal EHS')} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
                <option value="KSPCB">KSPCB</option>
                <option value="CPCB">CPCB</option>
                <option value="MOEFCC">MOEFCC</option>
                <option value="Internal EHS">Internal EHS</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
                <option>Hazardous Waste Authorisation</option>
                <option>Annual Return (Form-4)</option>
                <option>Transport Manifest (Form-10)</option>
                <option>Storage & Leachate Control</option>
                <option>Disposal Certificate Verification</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Reference Number</label>
              <input type="text" required value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Title / Description</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Issue Date</label>
              <input type="date" required value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Expiry / Renewal Date</label>
              <input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={checklistCompleted} onChange={(e) => setChecklistCompleted(e.target.checked)} />
            <span>All checklist verification steps completed</span>
          </label>
          <div>
            <label className="block text-xs font-medium mb-1">Authorisation Document Upload</label>
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed border-[#0A7B74]/50 bg-[#F7F9FA] cursor-pointer text-xs">
              <Upload className="w-4 h-4 text-[#0A7B74]" />
              <span>{compFile ? compFile.name : 'Upload PDF / scanned authorisation'}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg" className="hidden" onChange={(e) => setCompFile(e.target.files?.[0] || null)} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCompModal(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">Save Record</button>
          </div>
        </form>
      </Modal>

      {/* Safety Inspection Modal */}
      <Modal open={safeModal} title="Log Safety & PPE Inspection" onClose={() => setSafeModal(false)}>
        <form onSubmit={handleCreateSafety} className="space-y-4">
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
              <label className="block text-xs font-medium mb-1">Area Inspected</label>
              <input type="text" required value={areaInspected} onChange={(e) => setAreaInspected(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">PPE Compliance (%)</label>
            <input type="number" min="0" max="100" value={ppeCompliancePct} onChange={(e) => setPpeCompliancePct(e.target.value)} className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2"><input type="checkbox" checked={ppeVerified} onChange={(e) => setPpeVerified(e.target.checked)} /><span>Operators wearing chemical-resistant PPE & respirators</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={leachateContainmentOk} onChange={(e) => setLeachateContainmentOk(e.target.checked)} /><span>Secondary containment & leachate bunds intact</span></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={ventilationOdourControlOk} onChange={(e) => setVentilationOdourControlOk(e.target.checked)} /><span>Ventilation & H₂S / odour scrubbers operational</span></label>
            <label className="flex items-center gap-2 text-red-700 font-medium"><input type="checkbox" checked={incidentReported} onChange={(e) => setIncidentReported(e.target.checked)} /><span>Report safety incident or spill</span></label>
          </div>
          {incidentReported && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">Incident Summary</label>
                <textarea rows={2} required value={incidentSummary} onChange={(e) => setIncidentSummary(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Corrective Action</label>
                <textarea rows={2} required value={correctiveAction} onChange={(e) => setCorrectiveAction(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSafeModal(false)} className="px-4 py-2 text-xs font-medium rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-medium rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white">Save Inspection</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
