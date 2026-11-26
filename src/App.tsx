import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SimulationProvider } from './context/SimulationContext';
import AnalyticsReportsPage from './pages/AnalyticsReportsPage';
import CharacterisationPage from './pages/CharacterisationPage';
import ComplianceSafetyPage from './pages/ComplianceSafetyPage';
import DashboardPage from './pages/DashboardPage';
import DataSheetComparePage from './pages/DataSheetComparePage';
import DisposalManagementPage from './pages/DisposalManagementPage';
import LoginPage from './pages/LoginPage';
import NotificationsPage from './pages/NotificationsPage';
import ProblemAnalysisPage from './pages/ProblemAnalysisPage';
import ProcessingPage from './pages/ProcessingPage';
import SettingsPage from './pages/SettingsPage';
import SludgeGenerationPage from './pages/SludgeGenerationPage';
import StorageManagementPage from './pages/StorageManagementPage';
import TransportationPage from './pages/TransportationPage';
import VolumeReductionPage from './pages/VolumeReductionPage';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#F1F4F6] text-[#17232B] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#D8E1E6] rounded-lg p-6 space-y-3 shadow-sm">
            <h1 className="text-base font-bold text-[#17232B]">Unable to render view</h1>
            <p className="text-xs text-[#52636D] leading-relaxed">
              {this.state.error.message || 'An unexpected UI error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-xs font-semibold"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ProtectedRoutes() {
  const { user, token } = useAuth();
  if (!user || !token) {
    return <Navigate to="/login" replace />;
  }
  return <Layout />;
}

function LoginRedirect() {
  const { user, token } = useAuth();
  if (user && token) {
    return <Navigate to="/" replace />;
  }
  return <LoginPage />;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <SimulationProvider>
          <HashRouter>
            <Routes>
              <Route path="/login" element={<LoginRedirect />} />
              <Route element={<ProtectedRoutes />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/generation" element={<SludgeGenerationPage />} />
                <Route path="/characterisation" element={<CharacterisationPage />} />
                <Route path="/processing" element={<ProcessingPage />} />
                <Route path="/volume-reduction" element={<VolumeReductionPage />} />
                <Route path="/storage" element={<StorageManagementPage />} />
                <Route path="/transportation" element={<TransportationPage />} />
                <Route path="/disposal" element={<DisposalManagementPage />} />
                <Route path="/compliance" element={<ComplianceSafetyPage />} />
                <Route path="/analytics" element={<AnalyticsReportsPage />} />
                <Route path="/problem-analysis" element={<ProblemAnalysisPage />} />
                <Route path="/datasheet-compare" element={<DataSheetComparePage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </SimulationProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
