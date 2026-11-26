import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { type DashboardResetScope, useSimulation } from '../context/SimulationContext';
import { Modal } from './UI';

const ROUTE_RESET_MAP: Array<{
  path: string;
  title: string;
  scope: DashboardResetScope;
  scopeDesc: string;
}> = [
  {
    path: '/',
    title: 'Operations Dashboard',
    scope: 'simulation-records',
    scopeDesc:
      'Stops live calculations, clears auto-generated simulation records, restores storage bay levels, and resets plant scope & simulation inputs.',
  },
  {
    path: '/generation',
    title: 'Sludge Generation',
    scope: 'generation',
    scopeDesc:
      'Restores baseline 14-day sludge generation logs and resets period, search, and plant scope filters.',
  },
  {
    path: '/characterisation',
    title: 'Sludge Characterisation',
    scope: 'characterisation',
    scopeDesc:
      'Restores baseline laboratory physical & chemical characterisation records and resets plant scope.',
  },
  {
    path: '/processing',
    title: 'Sludge Processing',
    scope: 'processing',
    scopeDesc:
      'Restores baseline thickening, conditioning, dewatering, and drying batch records.',
  },
  {
    path: '/volume-reduction',
    title: 'Volume & Mass Reduction',
    scope: 'processing',
    scopeDesc:
      'Restores baseline processing batches used to compute mass, moisture, and volume reduction metrics.',
  },
  {
    path: '/storage',
    title: 'Storage Management',
    scope: 'storage',
    scopeDesc:
      'Restores baseline storage bay quantities, durations, leachate logs, and odour records.',
  },
  {
    path: '/transportation',
    title: 'Transportation',
    scope: 'transportation',
    scopeDesc:
      'Restores baseline Form-10 manifests and linked disposal traceability records.',
  },
  {
    path: '/disposal',
    title: 'Disposal Management',
    scope: 'disposal',
    scopeDesc:
      'Restores baseline TSDF / kiln disposal records and linked transport manifests.',
  },
  {
    path: '/compliance',
    title: 'Compliance & Safety',
    scope: 'compliance',
    scopeDesc:
      'Restores baseline CPCB / KSPCB consent records and EHS safety inspection logs.',
  },
  {
    path: '/problem-analysis',
    title: 'Problem & System Analysis',
    scope: 'simulation-records',
    scopeDesc:
      'Clears simulation-generated records, resets system selection priority weights (40/30/30), and resets live parameters.',
  },
  {
    path: '/analytics',
    title: 'Analytics & Reports',
    scope: 'simulation-records',
    scopeDesc:
      'Clears simulation-generated records and resets date filters and plant scope.',
  },
  {
    path: '/datasheet-compare',
    title: 'Data Sheet Compare',
    scope: 'simulation-records',
    scopeDesc:
      'Resets dataset comparison filters, clears live simulation runs, and restores live feed defaults.',
  },
  {
    path: '/notifications',
    title: 'Notifications',
    scope: 'notifications',
    scopeDesc:
      'Clears simulation alerts and restores baseline plant compliance & storage notifications.',
  },
  {
    path: '/settings',
    title: 'Settings & Configuration',
    scope: 'settings',
    scopeDesc:
      'Restores default storage thresholds, cost benchmark, and laboratory parameter limits.',
  },
];

export default function ResetDashboardModal() {
  const { pathname } = useLocation();
  const { resetModalOpen, closeResetModal, resetDashboards, resetting } = useSimulation();

  const current =
    ROUTE_RESET_MAP.find((r) => r.path === pathname) || ROUTE_RESET_MAP[0];

  const [selectedOption, setSelectedOption] = useState<'current' | 'view-only' | 'all'>('current');

  const handleConfirm = async () => {
    if (selectedOption === 'current') {
      await resetDashboards(current.scope, current.title);
    } else if (selectedOption === 'view-only') {
      await resetDashboards('view-only', 'Filters & simulation inputs');
    } else {
      await resetDashboards('all', 'All dashboards');
    }
  };

  return (
    <Modal
      open={resetModalOpen}
      onClose={closeResetModal}
      title="Reset Dashboard & Simulation Data"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-start gap-2.5 p-3 rounded-md bg-[#F7F9FA] border border-[#D8E1E6] text-[#334854]">
          <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
          <p className="leading-relaxed">
            Choose whether to reset only <span className="font-semibold text-[#17232B]">{current.title}</span>, reset filters and simulation inputs, or restore all SludgeWise dashboards to their clean baseline. Your user login session is preserved.
          </p>
        </div>

        <div className="space-y-2">
          <label
            className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
              selectedOption === 'current'
                ? 'border-[#0A7B74] bg-[#E1F2EF]/40'
                : 'border-[#D8E1E6] bg-white hover:bg-[#F7F9FA]'
            }`}
          >
            <input
              type="radio"
              name="resetScope"
              checked={selectedOption === 'current'}
              onChange={() => setSelectedOption('current')}
              className="mt-0.5 accent-[#0A7B74]"
            />
            <div>
              <div className="font-semibold text-[#17232B]">
                Reset Current Dashboard ({current.title})
              </div>
              <p className="text-[#52636D] mt-0.5 leading-relaxed">{current.scopeDesc}</p>
            </div>
          </label>

          <label
            className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
              selectedOption === 'view-only'
                ? 'border-[#0A7B74] bg-[#E1F2EF]/40'
                : 'border-[#D8E1E6] bg-white hover:bg-[#F7F9FA]'
            }`}
          >
            <input
              type="radio"
              name="resetScope"
              checked={selectedOption === 'view-only'}
              onChange={() => setSelectedOption('view-only')}
              className="mt-0.5 accent-[#0A7B74]"
            />
            <div>
              <div className="font-semibold text-[#17232B]">
                Reset View Filters & Live Inputs Only
              </div>
              <p className="text-[#52636D] mt-0.5 leading-relaxed">
                Stops the per-day live calculation timer, resets Plant Scope to All Industries, and resets search, date, weight, and simulation input parameters without deleting database logs.
              </p>
            </div>
          </label>

          <label
            className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors ${
              selectedOption === 'all'
                ? 'border-red-600 bg-red-50/40'
                : 'border-[#D8E1E6] bg-white hover:bg-[#F7F9FA]'
            }`}
          >
            <input
              type="radio"
              name="resetScope"
              checked={selectedOption === 'all'}
              onChange={() => setSelectedOption('all')}
              className="mt-0.5 accent-red-600"
            />
            <div>
              <div className="font-semibold text-[#17232B]">
                Reset All Dashboards to Factory Baseline
              </div>
              <p className="text-[#52636D] mt-0.5 leading-relaxed">
                Resets all 14 dashboards (Generation, Characterisation, Processing, Volume Reduction, Storage, Transportation, Disposal, Compliance, Problem Analysis, Analytics, Notifications, and Settings) and clears all simulation runs.
              </p>
            </div>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6EDF1]">
          <button
            type="button"
            disabled={resetting}
            onClick={closeResetModal}
            className="px-3.5 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] text-xs font-medium text-[#334854]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={handleConfirm}
            className={`px-4 py-2 rounded-md text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 ${
              selectedOption === 'all'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#0A7B74] hover:bg-[#07635D]'
            }`}
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
            <span>
              {resetting
                ? 'Resetting...'
                : selectedOption === 'all'
                ? 'Reset All Dashboards'
                : selectedOption === 'view-only'
                ? 'Reset Filters & Inputs'
                : `Reset ${current.title}`}
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
