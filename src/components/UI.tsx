import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  RotateCcw,
  X,
  XCircle,
} from 'lucide-react';
import type { ToastItem } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';

export function PageHeader({
  title,
  subtitle,
  action,
  hideReset = false,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  hideReset?: boolean;
}) {
  const { openResetModal } = useSimulation();

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-4 border-b border-[#D8E1E6]">
      <div>
        <h1 className="text-[22px] sm:text-2xl font-bold tracking-tight text-[#17232B] text-balance">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[#52636D] max-w-3xl leading-relaxed">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {!hideReset && (
          <button
            type="button"
            onClick={openResetModal}
            className="px-3 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] hover:border-[#0A7B74] text-xs font-medium text-[#334854] hover:text-[#17232B] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            title="Reset this dashboard or all dashboards"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#52636D]" />
            <span>Reset</span>
          </button>
        )}
        {action}
      </div>
    </div>
  );
}

export function KpiCard({
  label,
  value,
  unit,
  detail,
  basis,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  unit?: string;
  detail?: string;
  basis?: 'Measured' | 'Calculated' | 'Estimate';
  tone?: 'neutral' | 'teal' | 'amber' | 'red';
}) {
  const accentText =
    tone === 'teal'
      ? 'text-[#0A7B74]'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : 'text-[#17232B]';

  const basisTextColor =
    basis === 'Measured'
      ? 'text-[#0A7B74]'
      : basis === 'Calculated'
      ? 'text-[#334854]'
      : 'text-[#52636D]';

  return (
    <div className="bg-white border border-[#D8E1E6] rounded-lg shadow-[0_1px_2px_rgba(15,29,36,0.04)] flex flex-col justify-between overflow-hidden">
      <div className="px-4 pt-4 pb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D]">
            {label}
          </span>
          {basis && (
            <span className={`text-[10px] font-mono-num uppercase tracking-wide font-semibold ${basisTextColor}`}>
              {basis}
            </span>
          )}
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className={`text-2xl font-bold font-mono-num tracking-tight ${accentText}`}>
            {value}
          </span>
          {unit && <span className="text-xs font-medium text-[#52636D]">{unit}</span>}
        </div>
      </div>
      {detail && (
        <div className="px-4 py-2 bg-[#F7F9FA] border-t border-[#E6EDF1]">
          <p className="text-[11px] text-[#52636D] leading-snug">{detail}</p>
        </div>
      )}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  rightSlot,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`bg-white border border-[#D8E1E6] rounded-lg shadow-[0_1px_2px_rgba(15,29,36,0.04)] overflow-hidden ${className}`}
    >
      <div className="px-5 py-3.5 bg-[#F8FAFB] border-b border-[#E6EDF1] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-[#17232B] tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-[#52636D] mt-0.5">{subtitle}</p>}
        </div>
        {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function StatusIndicator({
  status,
}: {
  status: string;
}) {
  const normalized = status.toLowerCase();
  if (
    normalized.includes('verified') ||
    normalized.includes('normal') ||
    normalized.includes('within') ||
    normalized.includes('operational') ||
    normalized.includes('active') ||
    normalized.includes('delivered')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  if (
    normalized.includes('critical') ||
    normalized.includes('attention') ||
    normalized.includes('severe') ||
    normalized.includes('exceeded')
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
      {normalized.includes('pending') || normalized.includes('transit') || normalized.includes('scheduled') ? (
        <Clock className="w-3.5 h-3.5 shrink-0" />
      ) : (
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{status}</span>
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center border border-dashed border-[#C4D0D7] rounded-lg bg-[#F7F9FA]">
      <p className="text-sm font-semibold text-[#17232B]">{title}</p>
      <p className="mt-1 text-xs text-[#52636D] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 bg-[#E6EDF1] rounded-md w-full" />
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1D24]/50 backdrop-blur-[2px]">
      <div
        className={`bg-white border border-[#D8E1E6] rounded-lg w-full ${maxWidth} max-h-[90vh] flex flex-col shadow-xl overflow-hidden`}
        role="dialog"
        aria-modal="true"
      >
        <div className="px-5 py-3.5 bg-[#F8FAFB] border-b border-[#D8E1E6] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#17232B] tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#52636D] hover:text-[#17232B] hover:bg-[#E6EDF1] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pointer-events-auto bg-[#0F1D24] border border-[#243B47] rounded-lg px-4 py-3 shadow-lg flex items-start gap-2.5 text-sm text-white"
        >
          {t.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />}
          {t.type === 'error' && <XCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />}
          {t.type === 'info' && <Info className="w-4 h-4 text-[#2DD4BF] mt-0.5 shrink-0" />}
          <span className="flex-1 text-xs font-medium leading-relaxed text-[#E8EEF2]">{t.message}</span>
          <button
            type="button"
            onClick={() => onDismiss(t.id)}
            className="text-[#8CA0AC] hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
