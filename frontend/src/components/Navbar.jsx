import React, { useState } from 'react';
import { Droplets, MapPin, PlusCircle, ShieldAlert, Award, LogIn, LogOut, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import LoginModal from './LoginModal';

export default function Navbar({
  activeTab,
  setActiveTab,
  onOpenReportModal,
  unreadAlertsCount = 0,
}) {
  const { user, isOfficer, logout } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);

  const roleBadgeColors = {
    citizen: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    tester: 'bg-sky-50 text-sky-700 border-sky-200',
    ngo: 'bg-teal-50 text-teal-700 border-teal-200',
    authority: 'bg-amber-50 text-amber-800 border-amber-200',
    admin: 'bg-purple-50 text-purple-700 border-purple-200',
  };

  const roleLabels = {
    citizen: 'Citizen',
    tester: 'Field Tester',
    ngo: 'NGO Partner',
    authority: 'PHED Officer',
    admin: 'Admin',
  };

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md">
      <div className="max-w-[1600px] mx-auto px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand Identity (Click to return to Live Risk Map) */}
        <button
          type="button"
          onClick={() => setActiveTab('map')}
          title="Go to Live Risk Map"
          className="flex items-center gap-3 text-left cursor-pointer group focus:outline-none"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 to-blue-600 flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform">
            <Droplets className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-lg tracking-tight text-white group-hover:text-sky-300 transition-colors">
                JalSuraksha
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30">
                Group G315 · SDG 6 & 3
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:block">
              Community Water Contamination Reporting & Live Risk-Mapping Portal (Greater Noida / GB Nagar)
            </p>
          </div>
        </button>

        {/* Navigation Links */}
        <nav className="flex items-center gap-1.5 bg-slate-800/80 p-1 rounded-xl border border-slate-700/70">
          <button
            onClick={() => setActiveTab('map')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'map'
                ? 'bg-sky-500 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            <MapPin className="w-4 h-4" />
            Live Risk Map
          </button>

          {!isOfficer && (
            <button
              onClick={() => onOpenReportModal(null)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition shadow"
            >
              <PlusCircle className="w-4 h-4" />
              Report Source / Test
            </button>
          )}

          {isOfficer && (
            <button
              onClick={() => setActiveTab('dashboard')}
              className={`relative flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'dashboard'
                  ? 'bg-sky-500 text-white shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              PHED Authority Dashboard
              {unreadAlertsCount > 0 && (
                <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-red-500 text-white">
                  {unreadAlertsCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => setActiveTab('standards')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              activeTab === 'standards'
                ? 'bg-sky-500 text-white shadow'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            <Award className="w-4 h-4" />
            BIS IS 10500 Guide
          </button>
        </nav>

        {/* Login / Active User Profile */}
        <div className="flex items-center gap-2.5">
          {!user ? (
            <button
              onClick={() => setLoginOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow"
            >
              <LogIn className="w-4 h-4" />
              Login with Phone OTP
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
                <UserCheck className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-[11px] text-slate-300 font-semibold hidden md:inline">{user.name}</span>
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                    roleBadgeColors[user.role] || 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {roleLabels[user.role] || user.role}
                </span>
              </div>
              <button
                onClick={() => {
                  logout();
                  setActiveTab('map');
                }}
                title="Log out"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </header>
  );
}
