import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Lock, Mail, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SludgeWiseLogo } from '../components/Layout';
import type { UserRole } from '../types';

export default function LoginPage() {
  const { login, register, demoLogin } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [employerCode, setEmployerCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('ETP Operator');
  const [department, setDepartment] = useState('ETP Operations');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [imgError, setImgError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(identifier, password);
      } else {
        await register({
          username,
          name,
          email: email.trim() || undefined,
          employerCode: employerCode.trim() || undefined,
          password,
          role,
          department,
        });
      }
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async (demoRole: UserRole) => {
    setError('');
    setSubmitting(true);
    try {
      await demoLogin(demoRole);
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F1F4F6] grid lg:grid-cols-12">
      {/* Left Industrial Plant Showcase Panel */}
      <div className="relative hidden lg:flex lg:col-span-7 flex-col justify-between p-12 bg-[#0B161C] text-white overflow-hidden border-r border-[#1E313B]">
        {!imgError && (
          <img
            src="./src/assets/images/login_etp_facility_1795527692397.jpg"
            alt="Industrial Effluent Treatment Plant Clarifiers"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#091318]/95 via-[#0F1D24]/70 to-[#091318]/80" />

        <div className="relative z-10">
          <SludgeWiseLogo tone="dark" />
        </div>

        <div className="relative z-10 max-w-xl space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-mono-num uppercase tracking-widest text-[#2DD4BF] font-semibold">
              Industrial Effluent Treatment Plant Operations
            </p>
            <h1 className="text-3xl xl:text-4xl font-bold tracking-tight text-white leading-tight text-balance">
              End-to-end ETP sludge intelligence, dewatering control, and manifest traceability.
            </h1>
            <p className="text-sm text-[#C4D1D8] leading-relaxed">
              Digitally monitor slurry moisture reduction from 95–98% clarifier underflow to
              filter-pressed cake, track physical & chemical parameters, and generate daily
              sludge management solutions with audit-ready CPCB / KSPCB compliance.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-6 pt-5 border-t border-white/15 text-xs">
            <div>
              <p className="font-mono-num text-xl font-bold text-white">95–98%</p>
              <p className="text-[#9AB0BC] mt-1">Influent moisture tracking</p>
            </div>
            <div>
              <p className="font-mono-num text-xl font-bold text-[#2DD4BF]">Physical & Chemical</p>
              <p className="text-[#9AB0BC] mt-1">Category & heatmap matrix</p>
            </div>
            <div>
              <p className="font-mono-num text-xl font-bold text-white">CPCB / KSPCB</p>
              <p className="text-[#9AB0BC] mt-1">Regulatory threshold audit</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-[#8CA0AC] border-t border-white/10 pt-4">
          <span>SludgeWise Environmental Operations Console</span>
          <span className="font-mono-num">ISO 14001 · Hazardous Waste Lifecycle</span>
        </div>
      </div>

      {/* Right Authentication Workstation Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12 bg-[#F1F4F6]">
        <div className="w-full max-w-md mx-auto bg-white border border-[#D8E1E6] rounded-lg shadow-sm p-6 sm:p-8 space-y-6">
          <div className="lg:hidden">
            <SludgeWiseLogo tone="light" />
          </div>

          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#17232B]">
              {mode === 'login' ? 'Sign in to SludgeWise' : 'First-Time Employer Registration'}
            </h2>
            <p className="mt-1 text-xs text-[#52636D] leading-relaxed">
              {mode === 'login'
                ? 'Enter your username (or work email) and password to access ETP dashboards.'
                : 'First-time user? Create the username and password as suggested by your employer.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F4F6] border border-[#D8E1E6] rounded-md">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded transition-colors ${
                mode === 'login'
                  ? 'bg-white text-[#17232B] shadow-xs'
                  : 'text-[#52636D] hover:text-[#17232B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`py-2 text-xs font-semibold rounded transition-colors ${
                mode === 'register'
                  ? 'bg-white text-[#17232B] shadow-xs'
                  : 'text-[#52636D] hover:text-[#17232B]'
              }`}
            >
              First-Time Register
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'login' ? (
              <div>
                <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                  Username or Work Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. etp_karthik or name@company.in"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                      Suggested Username
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={3}
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. etp_karthik01"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                      Employer Plant Code
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={employerCode}
                        onChange={(e) => setEmployerCode(e.target.value)}
                        placeholder="e.g. IND-KFC-01"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#17232B] mb-1.5">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Karthik Rao"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#17232B] mb-1.5">Role</label>
                    <div className="relative">
                      <Shield className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                      <select
                        value={role}
                        onChange={(e) => setRole(e.target.value as UserRole)}
                        className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                      >
                        <option value="ETP Operator">ETP Operator</option>
                        <option value="Environmental Officer">Environmental Officer</option>
                        <option value="Administrator">Administrator</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#17232B] mb-1.5">Department</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#17232B] mb-1.5">
                    Work Email <span className="text-[#52636D] font-normal">(optional)</span>
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.in"
                      className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#17232B] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#52636D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-[#F7F9FA] border border-[#D8E1E6] rounded-md"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-[#0A7B74] hover:bg-[#07635D] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span>{submitting ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Role-Based Quick Demo Workspace Access */}
          <div className="pt-4 border-t border-[#E6EDF1]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52636D] mb-2.5">
              Quick Role Access (Demo Workspace)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(['Administrator', 'ETP Operator', 'Environmental Officer'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemo(r)}
                  className="px-2.5 py-2 text-xs font-medium rounded-md border border-[#D8E1E6] bg-[#F7F9FA] hover:bg-[#E1F2EF] hover:border-[#0A7B74] text-[#17232B] transition-colors text-center"
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
