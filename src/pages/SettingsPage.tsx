import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import AddIndustryModal from '../components/AddIndustryModal';
import { LoadingSkeleton, Modal, PageHeader, SectionCard } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { AuthUser, ETPUnit, Industry, SystemSettings, UserRole } from '../types';

export default function SettingsPage() {
  const { user, notify, industryVersion, refreshIndustries } = useAuth();
  const { simulationVersion } = useSimulation();
  const isAdmin = user?.role === 'Administrator';
  const canAddIndustry = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [units, setUnits] = useState<ETPUnit[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [indModal, setIndModal] = useState(false);
  const [userModal, setUserModal] = useState(false);

  // User form
  const [uName, setUName] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<UserRole>('ETP Operator');
  const [uDept, setUDept] = useState('ETP Operations');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [setRes, indRes, unitRes] = await Promise.all([
        api.get<SystemSettings>('/api/settings'),
        api.get<Industry[]>('/api/industries'),
        api.get<ETPUnit[]>('/api/etp-units'),
      ]);
      setSettings(setRes.data);
      setIndustries(indRes.data);
      setUnits(unitRes.data);
      if (isAdmin) {
        const usersRes = await api.get<AuthUser[]>('/api/users');
        setUsers(usersRes.data);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, notify]);

  useEffect(() => {
    loadData();
  }, [loadData, industryVersion, simulationVersion]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await api.put<SystemSettings>('/api/settings', settings);
      setSettings(res.data);
      notify('success', 'System thresholds and compliance limits updated.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteIndustry = async (id: string, name: string) => {
    try {
      await api.delete(`/api/industries/${id}`);
      refreshIndustries();
      notify('success', `Removed industry ${name}.`);
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/users', {
        name: uName,
        email: uEmail,
        password: uPassword,
        role: uRole,
        department: uDept,
      });
      notify('success', 'User created.');
      setUserModal(false);
      setUName('');
      setUEmail('');
      setUPassword('');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleRoleUpdate = async (id: string, role: UserRole) => {
    try {
      await api.put(`/api/users/${id}`, { role });
      notify('success', 'User role updated.');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await api.delete(`/api/users/${id}`);
      notify('success', 'User removed.');
      await loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Settings & Configuration" subtitle="Manage industries, ETP units, user roles, and configurable regulatory limits." />
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Configuration"
        subtitle="Configure applicable laboratory limits, storage duration alerts, disposal cost benchmarks, industries, and RBAC users."
      />

      {!isAdmin && (
        <div className="p-4 rounded-xl bg-white border border-[#D8E1E6] text-xs text-[#52636D]">
          You are signed in as <span className="font-semibold text-[#17232B]">{user?.role}</span>. Thresholds, industries, and user management can be viewed in read-only mode; Administrator role is required to modify system configuration.
        </div>
      )}

      {settings && (
        <SectionCard
          title="Configurable Thresholds & Laboratory Limits"
          subtitle={`Last configured by ${settings.configuredBy}. These values govern operational alerts and characterisation flags.`}
        >
          <form onSubmit={handleSaveSettings} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Storage Duration Alert (days)</label>
                <input
                  type="number"
                  disabled={!isAdmin}
                  value={settings.storageDurationWarningDays}
                  onChange={(e) =>
                    setSettings({ ...settings, storageDurationWarningDays: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Storage Capacity Alert (%)</label>
                <input
                  type="number"
                  disabled={!isAdmin}
                  value={settings.storageCapacityAlertPct}
                  onChange={(e) =>
                    setSettings({ ...settings, storageCapacityAlertPct: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Moisture Alert (%)</label>
                <input
                  type="number"
                  step="0.1"
                  disabled={!isAdmin}
                  value={settings.moistureAlertThresholdPct}
                  onChange={(e) =>
                    setSettings({ ...settings, moistureAlertThresholdPct: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Daily Spike Alert (kg)</label>
                <input
                  type="number"
                  disabled={!isAdmin}
                  value={settings.dailySludgeSpikeKg}
                  onChange={(e) =>
                    setSettings({ ...settings, dailySludgeSpikeKg: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg disabled:opacity-70"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Disposal Benchmark (₹/kg)</label>
                <input
                  type="number"
                  step="0.1"
                  disabled={!isAdmin}
                  value={settings.baselineDisposalCostPerKgInr}
                  onChange={(e) =>
                    setSettings({ ...settings, baselineDisposalCostPerKgInr: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 text-xs font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg disabled:opacity-70"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E6EDF1]">
              <div className="text-xs font-semibold text-[#17232B] mb-3">
                Characterisation Parameter Limits
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-[#52636D] mb-1">Max COD (mg/L)</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={settings.characterisationLimits.codMgL.max ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        characterisationLimits: {
                          ...settings.characterisationLimits,
                          codMgL: { ...settings.characterisationLimits.codMgL, max: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52636D] mb-1">Max Oil & Grease (mg/kg)</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={settings.characterisationLimits.oilAndGreaseMgKg.max ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        characterisationLimits: {
                          ...settings.characterisationLimits,
                          oilAndGreaseMgKg: {
                            ...settings.characterisationLimits.oilAndGreaseMgKg,
                            max: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52636D] mb-1">Max Phenol (mg/kg)</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={settings.characterisationLimits.phenolMgKg.max ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        characterisationLimits: {
                          ...settings.characterisationLimits,
                          phenolMgKg: { ...settings.characterisationLimits.phenolMgKg, max: Number(e.target.value) },
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52636D] mb-1">Max Sulphide (mg/kg)</label>
                  <input
                    type="number"
                    disabled={!isAdmin}
                    value={settings.characterisationLimits.sulphideMgKg.max ?? 0}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        characterisationLimits: {
                          ...settings.characterisationLimits,
                          sulphideMgKg: {
                            ...settings.characterisationLimits.sulphideMgKg,
                            max: Number(e.target.value),
                          },
                        },
                      })
                    }
                    className="w-full px-2.5 py-1.5 font-mono-num bg-[#F7F9FA] border border-[#D8E1E6] rounded"
                  />
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-medium"
                >
                  {saving ? 'Saving...' : 'Save Threshold Configuration'}
                </button>
              </div>
            )}
          </form>
        </SectionCard>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Registered Industries"
          subtitle={`${industries.length} industries · ${units.length} active ETP units configured across facilities`}
          rightSlot={
            canAddIndustry && (
              <button
                type="button"
                onClick={() => setIndModal(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0A7B74] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Industry</span>
              </button>
            )
          }
        >
          <div className="divide-y divide-[#E6EDF1] text-xs">
            {industries.map((ind) => {
              const indUnits = units.filter((u) => u.industryId === ind._id);
              return (
                <div key={ind._id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#17232B]">{ind.name}</span>
                      <span className="font-mono-num text-[#0A7B74]">{ind.code}</span>
                    </div>
                    <div className="text-[#52636D] mt-0.5">{ind.sector} · {ind.location}</div>
                    <div className="text-[#52636D] font-mono-num mt-0.5">
                      Consent: {ind.pcbConsentNo} · Units:{' '}
                      {indUnits.length > 0 ? indUnits.map((u) => u.unitCode).join(', ') : 'None'}
                    </div>
                  </div>
                  {isAdmin && industries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteIndustry(ind._id, ind.name)}
                      className="p-1 text-[#52636D] hover:text-red-700 shrink-0"
                      title="Remove industry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>

        {isAdmin && (
          <SectionCard
            title="User & Role Management"
            subtitle="Role-based access control across Administrator, ETP Operator, and Environmental Officer"
            rightSlot={
              <button
                type="button"
                onClick={() => setUserModal(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#0A7B74] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add User</span>
              </button>
            }
          >
            <div className="divide-y divide-[#E6EDF1] text-xs">
              {users.map((u) => (
                <div key={u._id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#17232B]">{u.name}</div>
                    <div className="text-[#52636D]">{u.email} · {u.department}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleUpdate(u._id, e.target.value as UserRole)}
                      className="text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded px-2 py-1"
                    >
                      <option value="Administrator">Administrator</option>
                      <option value="ETP Operator">ETP Operator</option>
                      <option value="Environmental Officer">Environmental Officer</option>
                    </select>
                    {u._id !== user?._id && (
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u._id)}
                        className="p-1 text-[#52636D] hover:text-red-700"
                        title="Remove user"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        )}
      </div>

      <AddIndustryModal
        open={indModal}
        onClose={() => setIndModal(false)}
        onCreated={() => {
          void loadData();
        }}
      />

      <Modal open={userModal} title="Create User Account" onClose={() => setUserModal(false)} maxWidth="max-w-md">
        <form onSubmit={handleAddUser} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input type="text" required value={uName} onChange={(e) => setUName(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email</label>
            <input type="email" required value={uEmail} onChange={(e) => setUEmail(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password (min 8 chars)</label>
            <input type="password" required minLength={8} value={uPassword} onChange={(e) => setUPassword(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Role</label>
            <select value={uRole} onChange={(e) => setURole(e.target.value as UserRole)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg">
              <option value="ETP Operator">ETP Operator</option>
              <option value="Environmental Officer">Environmental Officer</option>
              <option value="Administrator">Administrator</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Department</label>
            <input type="text" value={uDept} onChange={(e) => setUDept(e.target.value)} className="w-full px-3 py-2 text-xs bg-[#F7F9FA] border border-[#D8E1E6] rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 text-xs rounded-lg border border-[#D8E1E6]">Cancel</button>
            <button type="submit" className="px-4 py-2 text-xs rounded-lg bg-[#0A7B74] text-white">Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
