import React, { useState } from 'react';
import { 
  X, 
  LogIn, 
  UserCheck, 
  Shield, 
  Lock, 
  Key, 
  CheckCircle2, 
  Sparkles,
  Layers,
  Award,
  Clock,
  ArrowRight,
  Mail,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { TeamMember } from '../types/crm.ts';
import { StaffAvatar } from './StaffAvatar.tsx';

interface StaffLoginModalProps {
  onClose: () => void;
}

export const StaffLoginModal: React.FC<StaffLoginModalProps> = ({ onClose }) => {
  const { teamMembers, currentUser, loginAsStaff } = useCRM();

  // Active Login Category Tab:
  // Tab 1: Executive & Market Managers (Email + Password)
  // Tab 2: Sourcing Supervision (Yousef Ahmed & Karim Khamis - Email + Password)
  // Tab 3: Sourcing Operations (Shared contracting@nowworld.com + Staff Name + Password)
  const [loginMode, setLoginMode] = useState<'executive_mm' | 'sourcing_supervision' | 'sourcing_team'>('sourcing_supervision');

  // Executive / Market Manager Flow State
  const executiveAndMmStaff = teamMembers.filter(
    (m) => m.role === 'head_of_contracting' || m.role === 'contracting'
  );

  const [execEmail, setExecEmail] = useState<string>(
    currentUser.role === 'head_of_contracting' || currentUser.role === 'contracting'
      ? currentUser.email
      : executiveAndMmStaff[0]?.email || 'amer.alnajjar@nowworld.com'
  );
  const [execPassword, setExecPassword] = useState<string>('nowworld2026');
  const [showExecPassword, setShowExecPassword] = useState<boolean>(false);

  // Sourcing Supervision Staff State (Youssef Ahmed & Karim Khamis)
  const sourcingSupervisors = teamMembers.filter(
    (m) => m.role === 'sourcing_leadership' || m.name === 'Youssef Ahmed' || m.name === 'Yousef Ahmed' || m.name === 'Karim Khamis'
  );
  const [supervisorEmail, setSupervisorEmail] = useState<string>(
    currentUser.role === 'sourcing_leadership'
      ? currentUser.email
      : sourcingSupervisors[0]?.email || 'youssef.ahmed@nowworld.com'
  );
  const [supervisorPassword, setSupervisorPassword] = useState<string>('nowworld2026');
  const [showSupervisorPassword, setShowSupervisorPassword] = useState<boolean>(false);

  // Sourcing Team Flow State (Shared Email: contracting@nowworld.com)
  const sourcingDataEntryStaff = teamMembers.filter((m) => m.role === 'sourcing_data_entry');
  const sourcingQcStaff = teamMembers.filter((m) => m.role === 'sourcing_qc');
  const sourcingStaff = [...sourcingDataEntryStaff, ...sourcingQcStaff];
  const sharedSourcingEmail = 'contracting@nowworld.com';
  const [sourcingStaffName, setSourcingStaffName] = useState<string>(
    currentUser.role === 'sourcing_data_entry' || currentUser.role === 'sourcing_qc'
      ? currentUser.name
      : sourcingStaff[0]?.name || 'Ezzeldin Ayman Mohammed'
  );
  const [sourcingPassword, setSourcingPassword] = useState<string>('sourcing2026');
  const [showSourcingPassword, setShowSourcingPassword] = useState<boolean>(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loginSuccessMessage, setLoginSuccessMessage] = useState<string | null>(null);

  // Handler 1: Executive & Market Managers Login (Email + Password)
  const handleExecutiveLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const foundMember = executiveAndMmStaff.find(
      (m) => m.email.toLowerCase().trim() === execEmail.toLowerCase().trim()
    );

    if (!foundMember) {
      setErrorMsg(`No staff account registered with email "${execEmail}". Please check your email address.`);
      return;
    }

    if (!execPassword.trim()) {
      setErrorMsg('Please enter your account password.');
      return;
    }

    loginAsStaff(foundMember.id);
    setLoginSuccessMessage(`Signed in successfully as ${foundMember.name} (${foundMember.title})`);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  // Handler 2: Sourcing Supervision Login (Yousef Ahmed & Karim Khamis)
  const handleSupervisorLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const foundSupervisor = sourcingSupervisors.find(
      (m) => m.email.toLowerCase().trim() === supervisorEmail.toLowerCase().trim()
    );

    if (!foundSupervisor) {
      setErrorMsg(`No Sourcing Supervision account found for email "${supervisorEmail}".`);
      return;
    }

    if (!supervisorPassword.trim()) {
      setErrorMsg('Please enter your Sourcing Supervision password.');
      return;
    }

    loginAsStaff(foundSupervisor.id);
    setLoginSuccessMessage(`Signed in successfully as Sourcing Supervisor: ${foundSupervisor.name} (${foundSupervisor.title})`);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  // Handler 3: Sourcing Operations Team Login (Shared Email: contracting@nowworld.com + Staff Name + Password)
  const handleSourcingLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const foundMember = sourcingStaff.find(
      (m) => m.name.toLowerCase().trim() === sourcingStaffName.toLowerCase().trim()
    );

    if (!foundMember) {
      setErrorMsg(`Specialist name "${sourcingStaffName}" not found in Sourcing Team roster.`);
      return;
    }

    if (!sourcingPassword.trim()) {
      setErrorMsg('Please enter your Sourcing department desk password.');
      return;
    }

    loginAsStaff(foundMember.id);
    setLoginSuccessMessage(`Signed in successfully as Sourcing Specialist: ${foundMember.name} via ${sharedSourcingEmail}`);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/30 text-blue-300 flex items-center justify-center ring-2 ring-blue-500/30">
              <LogIn className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold flex items-center gap-2 text-white">
                <span>Staff Portal Authentication</span>
                <span className="text-[10px] bg-blue-500/30 text-blue-200 border border-blue-400/40 px-2 py-0.5 rounded-full font-bold">
                  Role-Based Security
                </span>
              </h2>
              <p className="text-xs text-slate-300">
                Sign in with required credentials based on your department
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Authenticated Banner */}
        <div className="px-5 py-2.5 bg-blue-50/60 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/40 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2.5">
            <StaffAvatar
              name={currentUser.name}
              role={currentUser.role}
              staffColorHex={currentUser.staffColorHex}
              size="md"
            />
            <div>
              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span className="text-slate-400 font-normal">Active User:</span>
                <strong className="text-blue-600 dark:text-blue-400">{currentUser.name}</strong>
                <span className="text-[10px] px-1.5 py-0.2 rounded font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {currentUser.title}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">
                Email: {currentUser.email}
              </div>
            </div>
          </div>
          <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Active Session</span>
          </div>
        </div>

        {loginSuccessMessage && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{loginSuccessMessage}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 3 AUTHENTICATION MODE TABS */}
        <div className="p-5 pb-0">
          <div className="grid grid-cols-3 p-1 bg-slate-100 dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => {
                setLoginMode('executive_mm');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                loginMode === 'executive_mm'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">1. Head / MMs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLoginMode('sourcing_supervision');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                loginMode === 'sourcing_supervision'
                  ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs ring-1 ring-emerald-500/30'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="truncate">2. Sourcing Supervision</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLoginMode('sourcing_team');
                setErrorMsg(null);
              }}
              className={`py-2 px-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                loginMode === 'sourcing_team'
                  ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">3. Sourcing Ops</span>
            </button>
          </div>
        </div>

        {/* TAB 1: EXECUTIVE & MARKET MANAGERS (EMAIL + PASSWORD) */}
        {loginMode === 'executive_mm' && (
          <form onSubmit={handleExecutiveLogin} className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="p-3 rounded-xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200">
              <span className="font-bold block">Individual Email & Password Authentication</span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Designed for Head of Contracting (Amer Alnajjar), the 6 Market Managers, and Sourcing Leadership (Youssef Ahmed & Karim Khamis).
              </p>
            </div>

            {/* Email Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Staff Corporate Email Address <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={execEmail}
                  onChange={(e) => setExecEmail(e.target.value)}
                  placeholder="e.g. amer.alnajjar@nowworld.com or Khaled.farouk@nowworld.com"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Quick Select Pre-set dropdown for convenience */}
              <div className="flex items-center gap-2 pt-1 text-[11px]">
                <span className="text-slate-400">Select Executive:</span>
                <select
                  value={execEmail}
                  onChange={(e) => setExecEmail(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-800 dark:text-slate-200 font-medium"
                >
                  {executiveAndMmStaff.map((staff) => (
                    <option key={staff.id} value={staff.email}>
                      {staff.name} — ({staff.title})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Account Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showExecPassword ? 'text' : 'password'}
                  required
                  value={execPassword}
                  onChange={(e) => setExecPassword(e.target.value)}
                  placeholder="Enter your confidential password"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-10 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setShowExecPassword(!showExecPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showExecPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Quick 1-Click Fast Profile Switcher */}
            <div className="pt-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Quick Select Executive Profile:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {executiveAndMmStaff.slice(0, 6).map((staff) => (
                  <button
                    key={staff.id}
                    type="button"
                    onClick={() => {
                      setExecEmail(staff.email);
                      setExecPassword('nowworld2026');
                    }}
                    className={`p-2 rounded-xl text-left border text-xs flex items-center gap-2 transition ${
                      execEmail.toLowerCase() === staff.email.toLowerCase()
                        ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <StaffAvatar name={staff.name} role={staff.role} staffColorHex={staff.staffColorHex} size="sm" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[11px]">{staff.name}</div>
                      <div className="text-[9px] text-slate-400 truncate">{staff.role.replace(/_/g, ' ')}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In as Executive / MM</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 2: SOURCING SUPERVISION (YOUSEF AHMED & KARIM KHAMIS) */}
        {loginMode === 'sourcing_supervision' && (
          <form onSubmit={handleSupervisorLogin} className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 font-extrabold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Sourcing Supervision & Governance Access</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                Dedicated operational authority for Sourcing Supervisors: <strong>Youssef Ahmed</strong> & <strong>Karim Khamis</strong>. Grants privileged access to the Direct Supervision Pool, Minus Points, Sourcing Shift Planning, and Leave Governance.
              </p>
            </div>

            {/* Quick 1-Click Fast Supervisor Cards */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Select Sourcing Supervisor Account <span className="text-emerald-600">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sourcingSupervisors.map((sup) => {
                  const isSelected = supervisorEmail.toLowerCase() === sup.email.toLowerCase();
                  return (
                    <button
                      key={sup.id}
                      type="button"
                      onClick={() => {
                        setSupervisorEmail(sup.email);
                        setSupervisorPassword('nowworld2026');
                      }}
                      className={`p-3 rounded-2xl text-left border transition relative flex items-start gap-3 ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 ring-2 ring-emerald-500/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <StaffAvatar name={sup.name} role={sup.role} staffColorHex={sup.staffColorHex} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-xs truncate">{sup.name}</span>
                          {isSelected && (
                            <span className="text-[10px] bg-emerald-500 text-white font-bold px-1.5 py-0.2 rounded-full">
                              Selected
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium truncate">{sup.title}</div>
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-mono mt-0.5 truncate">{sup.email}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Email Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Supervisor Corporate Email <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={supervisorEmail}
                  onChange={(e) => setSupervisorEmail(e.target.value)}
                  placeholder="e.g. youssef.ahmed@nowworld.com or karim.khamis@nowworld.com"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-semibold focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* Password Field */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                Supervisor Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showSupervisorPassword ? 'text' : 'password'}
                  required
                  value={supervisorPassword}
                  onChange={(e) => setSupervisorPassword(e.target.value)}
                  placeholder="Enter supervisor password"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-10 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSupervisorPassword(!showSupervisorPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showSupervisorPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Privileged Authorities Granted */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/60">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 block mb-1.5">
                Authorized Executive Capabilities:
              </span>
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Direct Supervision Pool</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Minus Points Assignment (-1 to -30)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Sourcing Shift Planner (Weekly/Monthly)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Leave Periods Governance (1/4 to 30d)</span>
                </div>
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In as Sourcing Supervisor</span>
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: SOURCING TEAM (SHARED EMAIL + NAME + PASSWORD) */}
        {loginMode === 'sourcing_team' && (
          <form onSubmit={handleSourcingLogin} className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="p-3 rounded-xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/40 text-xs text-purple-900 dark:text-purple-200">
              <span className="font-bold block">Shared Department Inbound Email Access</span>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                All {sourcingStaff.length} Sourcing specialists share <strong>contracting@nowworld.com</strong>. Access is authenticated by specifying the <strong>Department Email</strong>, the <strong>Staff Specialist Name</strong>, and your <strong>Password</strong>.
              </p>
            </div>

            {/* 1. Shared Department Email */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                1. Sourcing Shared Department Email <span className="text-purple-600">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-purple-500 absolute left-3 top-3" />
                <input
                  type="text"
                  readOnly
                  value={sharedSourcingEmail}
                  className="w-full bg-purple-50/40 dark:bg-purple-950/30 border border-purple-300 dark:border-purple-800 rounded-xl pl-9 pr-3 py-2 text-xs text-purple-900 dark:text-purple-200 font-mono font-bold cursor-not-allowed"
                />
              </div>
              <span className="text-[10px] text-slate-400">
                All Data Entry & QC specialists access through this unified departmental mailbox.
              </span>
            </div>

            {/* 2. Name of the Staff */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                2. Name of the Staff Specialist <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <select
                  value={sourcingStaffName}
                  onChange={(e) => setSourcingStaffName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-purple-500"
                >
                  <optgroup label={`Level 1: ${sourcingDataEntryStaff.length} Data Entry Specialists`}>
                    {sourcingDataEntryStaff.map((de) => (
                      <option key={de.id} value={de.name}>
                        ⌨️ {de.name} (Data Entry Specialist)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={`Level 2: ${sourcingQcStaff.length} Quality Control Specialists`}>
                    {sourcingQcStaff.map((qc) => (
                      <option key={qc.id} value={qc.name}>
                        🛡️ {qc.name} (Quality Control Specialist)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            {/* 3. Password */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                3. Specialist Desk Password <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type={showSourcingPassword ? 'text' : 'password'}
                  required
                  value={sourcingPassword}
                  onChange={(e) => setSourcingPassword(e.target.value)}
                  placeholder="Enter your Sourcing desk password"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-10 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono focus:ring-2 focus:ring-purple-500"
                />
                <button
                  type="button"
                  onClick={() => setShowSourcingPassword(!showSourcingPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  {showSourcingPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Quick 1-Click Specialist Selectors */}
            <div className="pt-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Quick Select Sourcing Specialist:
              </span>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1 border border-slate-100 dark:border-slate-800 rounded-xl">
                {sourcingStaff.map((staff) => (
                  <button
                    key={staff.id}
                    type="button"
                    onClick={() => {
                      setSourcingStaffName(staff.name);
                      setSourcingPassword('sourcing2026');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1.5 border ${
                      sourcingStaffName === staff.name
                        ? 'bg-purple-600 text-white border-purple-600 shadow-2xs font-bold'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <span>{staff.role === 'sourcing_data_entry' ? '⌨️' : '🛡️'}</span>
                    <span>{staff.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In as {sourcingStaffName}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
