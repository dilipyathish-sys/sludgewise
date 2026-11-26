import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Droplets,
  Recycle,
  Truck,
  Warehouse,
} from 'lucide-react';
import { SectionCard } from './UI';

interface EtpProcessFlowProps {
  kpis: {
    dailySludgeKg: number;
    monthlySludgeKg: number;
    avgMoisturePct: number;
    totalStoredKg: number;
    totalStorageCapacityKg: number;
    totalProcessedKg: number;
    totalDisposedKg: number;
    volumeReductionPct: number;
    estimatedCostInr: number;
  };
  activeAlertsCount: number;
}

export default function EtpProcessFlow({
  kpis,
  activeAlertsCount,
}: EtpProcessFlowProps) {
  const bayUtilPct =
    kpis.totalStorageCapacityKg > 0
      ? Math.min(100, Number(((kpis.totalStoredKg / kpis.totalStorageCapacityKg) * 100).toFixed(1)))
      : 0;

  const estimatedCakeMassKg = Math.round(
    kpis.totalProcessedKg * (1 - Math.max(0, Math.min(95, kpis.volumeReductionPct)) / 100)
  );

  const stages = [
    {
      step: '01',
      title: 'Clarifier & Generation',
      to: '/generation',
      icon: Droplets,
      primaryValue: `${kpis.dailySludgeKg.toLocaleString()} kg/d`,
      secondaryLabel: 'Slurry Moisture',
      secondaryValue: `${kpis.avgMoisturePct.toFixed(1)}% MC`,
      subLine: `Period Total: ${kpis.monthlySludgeKg.toLocaleString()} kg`,
      barPct: Math.min(100, Math.max(10, kpis.avgMoisturePct)),
      barTone: kpis.avgMoisturePct > 95 ? 'bg-amber-600' : 'bg-[#0A7B74]',
      statusText: kpis.avgMoisturePct > 95 ? 'High Moisture Feed' : 'Normal Feed',
      statusColor: kpis.avgMoisturePct > 95 ? 'text-amber-700' : 'text-[#0A7B74]',
    },
    {
      step: '02',
      title: 'Filter Press & Dewatering',
      to: '/processing',
      icon: Activity,
      primaryValue: `${kpis.totalProcessedKg.toLocaleString()} kg`,
      secondaryLabel: 'Mass Reduction',
      secondaryValue: `${kpis.volumeReductionPct.toFixed(1)}%`,
      subLine: `Est. Cake Mass: ${estimatedCakeMassKg.toLocaleString()} kg`,
      barPct: Math.min(100, Math.max(5, kpis.volumeReductionPct)),
      barTone: 'bg-[#0A7B74]',
      statusText: `${kpis.volumeReductionPct.toFixed(1)}% Reduced`,
      statusColor: 'text-[#0A7B74]',
    },
    {
      step: '03',
      title: 'Covered Storage Bays',
      to: '/storage',
      icon: Warehouse,
      primaryValue: `${kpis.totalStoredKg.toLocaleString()} kg`,
      secondaryLabel: 'Bay Capacity',
      secondaryValue: `${bayUtilPct}% Used`,
      subLine: `Max Limit: ${kpis.totalStorageCapacityKg.toLocaleString()} kg`,
      barPct: bayUtilPct,
      barTone: bayUtilPct >= 85 ? 'bg-red-600' : bayUtilPct >= 70 ? 'bg-amber-600' : 'bg-[#0A7B74]',
      statusText: bayUtilPct >= 80 ? 'Dispatch Recommended' : 'Within Capacity',
      statusColor: bayUtilPct >= 80 ? 'text-amber-700' : 'text-emerald-700',
    },
    {
      step: '04',
      title: 'Form-10 Transport',
      to: '/transportation',
      icon: Truck,
      primaryValue: `${kpis.totalDisposedKg.toLocaleString()} kg`,
      secondaryLabel: 'Manifest Status',
      secondaryValue: activeAlertsCount > 0 ? `${activeAlertsCount} Alerts` : 'Cleared',
      subLine: 'GPS & Form-10 Tracked',
      barPct:
        kpis.monthlySludgeKg > 0
          ? Math.min(
              100,
              Math.round((kpis.totalDisposedKg / Math.max(1, estimatedCakeMassKg + kpis.totalDisposedKg)) * 100)
            )
          : 50,
      barTone: 'bg-[#334854]',
      statusText: 'Manifest Active',
      statusColor: 'text-[#334854]',
    },
    {
      step: '05',
      title: 'TSDF / Kiln Disposal',
      to: '/disposal',
      icon: Recycle,
      primaryValue: `₹${kpis.estimatedCostInr.toLocaleString()}`,
      secondaryLabel: 'Disposed Mass',
      secondaryValue: `${kpis.totalDisposedKg.toLocaleString()} kg`,
      subLine: 'CPCB / KSPCB Verified Route',
      barPct: 100,
      barTone: 'bg-emerald-700',
      statusText: 'Audit Ready',
      statusColor: 'text-emerald-700',
    },
  ];

  return (
    <SectionCard
      title="ETP Sludge Process Train — Stage Mass Balance"
      subtitle="End-to-end physical flow from primary clarifier slurry generation through dewatering, covered bay storage, and TSDF manifest disposal"
      rightSlot={
        <Link to="/problem-analysis" className="text-[11px] font-semibold text-[#0A7B74] hover:underline">
          View Problem Analysis
        </Link>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-stretch">
        {stages.map((st, index) => {
          const Icon = st.icon;
          return (
            <div key={st.step} className="relative flex items-stretch">
              <Link
                to={st.to}
                className="flex-1 flex flex-col justify-between p-3.5 rounded-md border border-[#D8E1E6] bg-[#FAFBFB] hover:bg-white hover:border-[#0A7B74] transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6EDF1]">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-[10px] font-bold text-[#52636D]">
                        {st.step}
                      </span>
                      <span className="text-xs font-semibold text-[#17232B] group-hover:text-[#0A7B74] transition-colors">
                        {st.title}
                      </span>
                    </div>
                    <Icon className="w-3.5 h-3.5 text-[#0A7B74] shrink-0" />
                  </div>

                  <div className="mt-2.5">
                    <div className="font-mono-num text-base font-bold text-[#17232B]">
                      {st.primaryValue}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="text-[#52636D]">{st.secondaryLabel}</span>
                      <span className="font-mono-num font-semibold text-[#17232B]">
                        {st.secondaryValue}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  <div className="w-full h-1.5 bg-[#E6EDF1] rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${st.barTone} transition-all duration-300`}
                      style={{ width: `${st.barPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] gap-1">
                    <span className="text-[#52636D] truncate">{st.subLine}</span>
                    <span className={`font-semibold whitespace-nowrap ${st.statusColor}`}>
                      {st.statusText}
                    </span>
                  </div>
                </div>
              </Link>

              {index < stages.length - 1 && (
                <div
                  className="hidden md:flex items-center justify-center -mr-2.5 ml-0.5 z-10 text-[#8CA0AC]"
                  aria-hidden="true"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
