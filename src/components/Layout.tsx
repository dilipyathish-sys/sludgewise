import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Droplets,
  FileBarChart2,
  FlaskConical,
  GitCompareArrows,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Recycle,
  Settings,
  ShieldCheck,
  TrendingDown,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSimulation } from '../context/SimulationContext';
import { api } from '../services/api';
import type { AppNotification, Industry } from '../types';
import AddIndustryModal from './AddIndustryModal';
import ResetDashboardModal from './ResetDashboardModal';
import { ToastContainer } from './UI';

const NAV_GROUPS = [
  {
    group: 'Operations',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/generation', label: 'Sludge Generation', icon: Droplets },
      { to: '/characterisation', label: 'Sludge Characterisation', icon: FlaskConical },
    ],
  },
  {
    group: 'Treatment & Storage',
    items: [
      { to: '/processing', label: 'Sludge Processing', icon: Activity },
      { to: '/volume-reduction', label: 'Volume Reduction', icon: TrendingDown },
      { to: '/storage', label: 'Storage Management', icon: Warehouse },
    ],
  },
  {
    group: 'Logistics & Compliance',
    items: [
      { to: '/transportation', label: 'Transportation', icon: Truck },
      { to: '/disposal', label: 'Disposal Management', icon: Recycle },
      { to: '/compliance', label: 'Compliance & Safety', icon: ShieldCheck },
    ],
  },
  {
    group: 'Analytics & System',
    items: [
      { to: '/problem-analysis', label: 'Problem & System Analysis', icon: ClipboardList },
      { to: '/analytics', label: 'Analytics & Reports', icon: FileBarChart2 },
      { to: '/datasheet-compare', label: 'Data Sheet Compare', icon: GitCompareArrows },
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function SludgeWiseLogo({
  compact = false,
  tone = 'light',
}: {
  compact?: boolean;
  tone?: 'light' | 'dark';
}) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div className="w-8 h-8 rounded-md bg-[#0A7B74] border border-[#149B92]/40 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 text-white" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2.5C12 2.5 6 9.5 6 14a6 6 0 0 0 12 0c0-4.5-6-11.5-6-11.5Z" />
          <path d="M8.5 14.5h7" strokeLinecap="round" />
          <path d="M9.5 17h5" strokeLinecap="round" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <span
            className={`font-display font-bold text-base tracking-tight whitespace-nowrap block ${
              tone === 'dark' ? 'text-white' : 'text-[#17232B]'
            }`}
          >
            SludgeWise
          </span>
          <span
            className={`text-[10px] font-mono-num uppercase tracking-wider block ${
              tone === 'dark' ? 'text-[#8CA0AC]' : 'text-[#52636D]'
            }`}
          >
            ETP Control
          </span>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { user, logout, selectedIndustryId, setSelectedIndustryId, industryVersion, toasts, dismissToast } = useAuth();
  const { simulationVersion } = useSimulation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [industries, setIndustries] = useState<Industry[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [avatarError, setAvatarError] = useState(false);
  const [addIndOpen, setAddIndOpen] = useState(false);
  const navigate = useNavigate();
  const canAddIndustry = user?.role === 'Administrator' || user?.role === 'ETP Operator';

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get<Industry[]>('/api/industries'),
      api.get<AppNotification[]>('/api/notifications'),
    ])
      .then(([indRes, notifRes]) => {
        if (!active) return;
        const inds = Array.isArray(indRes.data) ? indRes.data : [];
        const notifs = Array.isArray(notifRes.data) ? notifRes.data : [];
        setIndustries(inds);
        setUnreadCount(notifs.filter((n) => !n.read).length);
      })
      .catch(() => {
        // Non-blocking header hydration
      });
    return () => {
      active = false;
    };
  }, [simulationVersion, industryVersion]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#F1F4F6] text-[#17232B] flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0F1D24]/60 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed Collapsible Industrial Slate Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 bg-[#0F1D24] border-r border-[#1E313B] flex flex-col transition-all duration-200 ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-[254px]'
        } ${mobileOpen ? 'translate-x-0 w-[254px]' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="h-16 px-4 border-b border-[#1E313B] flex items-center justify-between shrink-0">
          <SludgeWiseLogo compact={collapsed && !mobileOpen} tone="dark" />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-md text-[#8CA0AC] hover:text-white hover:bg-[#1B2F3A] transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-[#8CA0AC] hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {NAV_GROUPS.map((section) => (
            <div key={section.group} className="space-y-1">
              {(!collapsed || mobileOpen) && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#6D8390]">
                  {section.group}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#0A7B74] text-white shadow-sm'
                          : 'text-[#B5C4CD] hover:bg-[#192C36] hover:text-white'
                      } ${collapsed && !mobileOpen ? 'justify-center px-2' : ''}`
                    }
                  >
                    <Icon className="w-[17px] h-[17px] shrink-0" />
                    {(!collapsed || mobileOpen) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {(!collapsed || mobileOpen) && (
          <div className="px-4 py-3 border-t border-[#1E313B] bg-[#0B161C] text-[11px] text-[#8CA0AC]">
            <div className="flex items-center gap-1.5 font-medium text-[#E2EBF0]">
              <BarChart3 className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>ETP Sludge Lifecycle</span>
            </div>
            <p className="mt-0.5 text-[10px]">
              CPCB / KSPCB Hazardous Waste Control
            </p>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'lg:pl-[74px]' : 'lg:pl-[254px]'
        }`}
      >
        {/* Top Engineering Utility Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#D8E1E6] px-4 lg:px-6 flex items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,29,36,0.03)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-md text-[#17232B] hover:bg-[#F1F4F6]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <label
                htmlFor="industry-scope"
                className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-[#52636D] whitespace-nowrap"
              >
                Plant Scope
              </label>
              <select
                id="industry-scope"
                value={selectedIndustryId}
                onChange={(e) => setSelectedIndustryId(e.target.value)}
                className="text-xs font-medium bg-[#F7F9FA] border border-[#D8E1E6] rounded-md px-3 py-2 text-[#17232B] max-w-[220px] truncate"
              >
                <option value="all">All Registered Industries</option>
                {industries.map((ind) => (
                  <option key={ind._id} value={ind._id}>
                    {ind.name}
                  </option>
                ))}
              </select>
              {canAddIndustry && (
                <button
                  type="button"
                  onClick={() => setAddIndOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-md border border-[#D8E1E6] bg-white hover:bg-[#F7F9FA] hover:border-[#0A7B74] text-xs font-medium text-[#0A7B74] transition-colors whitespace-nowrap"
                  title="Create and register a new industry"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">New Industry</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative p-2 rounded-md text-[#334854] hover:text-[#0A7B74] hover:bg-[#F1F4F6] transition-colors"
              aria-label="Notifications"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-sm bg-red-600 text-white text-[10px] font-mono-num font-semibold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-[#D8E1E6]">
              {!avatarError ? (
                <img
                  src="./src/assets/images/avatar_operator_profile_1795527692598.jpg"
                  alt={user?.name || 'User profile'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-md object-cover border border-[#D8E1E6]"
                />
              ) : (
                <div className="w-8 h-8 rounded-md bg-[#E1F2EF] text-[#0A7B74] flex items-center justify-center text-xs font-semibold">
                  {user?.name?.slice(0, 2).toUpperCase() || 'SW'}
                </div>
              )}
              <div className="leading-tight">
                <div className="text-xs font-semibold text-[#17232B] whitespace-nowrap">
                  {user?.name}
                </div>
                <div className="text-[11px] text-[#0A7B74] font-medium whitespace-nowrap">
                  {user?.role}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium text-[#334854] border border-[#D8E1E6] hover:bg-[#F7F9FA] hover:text-red-700 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Main Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <AddIndustryModal open={addIndOpen} onClose={() => setAddIndOpen(false)} />
      <ResetDashboardModal />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
