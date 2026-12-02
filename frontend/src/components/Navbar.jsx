import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Bell, Calendar, ClipboardList, LayoutDashboard, LogOut, Activity } from 'lucide-react';

export default function Navbar({ alertCount = 0, onToggleAlerts }) {
  const { user, logout } = useAuth();
  const location = useLocation();

  if (!user) return null;

  const navClass = (path) =>
    `flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition ${
      location.pathname === path
        ? 'bg-teal-600 text-white'
        : 'text-slate-600 hover:bg-slate-100'
    }`;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-teal-700">
            <Activity className="w-6 h-6" />
            <span>ClinicFlow</span>
          </Link>

          <nav className="flex items-center gap-2">
            <Link to="/" className={navClass('/')}>
              <LayoutDashboard className="w-4 h-4" />
              Dashboard
            </Link>
            <Link to="/schedule" className={navClass('/schedule')}>
              <Calendar className="w-4 h-4" />
              Schedule & Slots
            </Link>
            <Link to="/appointments" className={navClass('/appointments')}>
              <ClipboardList className="w-4 h-4" />
              Appointments
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          {user.role === 'front_desk' && (
            <button
              onClick={onToggleAlerts}
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              title="Unconfirmed Appointments Within 24 Hours"
            >
              <Bell className="w-5 h-5" />
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                  {alertCount}
                </span>
              )}
            </button>
          )}

          <div className="text-right hidden sm:block">
            <div className="text-sm font-semibold text-slate-800">{user.name}</div>
            <div className="text-xs text-slate-500 capitalize">
              {user.role === 'front_desk' ? 'Front Desk Staff' : `Provider • ${user.specialty || 'Clinician'}`}
            </div>
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
