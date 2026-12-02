import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { Calendar, UserCheck, AlertCircle, CheckCircle2 } from 'lucide-react';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard')
      .then((res) => setStats(res.data))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-center text-slate-500">Loading dashboard metrics...</div>;
  if (!stats) return null;

  const { headlines, byProvider, byStatus, weeklyNoShowTrend } = stats;

  const cards = [
    { label: 'Appointments Today', value: headlines.appointmentsToday, icon: Calendar, color: 'text-teal-600 bg-teal-50' },
    { label: 'Checked In Right Now', value: headlines.checkedInNow, icon: UserCheck, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'No-Shows This Week', value: headlines.noShowsThisWeek, icon: AlertCircle, color: 'text-rose-600 bg-rose-50' },
    { label: 'Confirmed Upcoming', value: headlines.confirmedUpcoming, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
  ];

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Clinic Operations Dashboard</h1>

      {/* Headline KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex items-center gap-4">
              <div className={`p-3 rounded-xl ${c.color}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-900">{c.value}</div>
                <div className="text-xs font-medium text-slate-500">{c.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Breakdowns by Provider and Status */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800">Appointments by Provider</h2>
          <div className="space-y-3">
            {byProvider.map((p) => (
              <div key={p.providerId} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-slate-700">{p.providerName}</span>
                  <span className="font-bold text-slate-900">{p.count}</span>
                </div>
                <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-teal-600 h-full rounded-full"
                    style={{ width: `${Math.min(100, p.count * 12)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-800">Appointments by Status</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {byStatus.map((s) => (
              <div key={s.status} className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="text-xs text-slate-500">{s.status}</div>
                <div className="text-xl font-bold text-slate-900">{s.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 8-Week No-Show Rate Chart */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div>
          <h2 className="font-bold text-slate-800">No-Show Rate Per Week (Last 8 Weeks)</h2>
          <p className="text-xs text-slate-500">Percentage of scheduled visits resulting in No Show</p>
        </div>

        <div className="grid grid-cols-8 gap-3 items-end h-48 pt-6 border-b border-slate-200 pb-2">
          {weeklyNoShowTrend.map((w) => (
            <div key={w.startDate} className="flex flex-col items-center h-full justify-end gap-1">
              <span className="text-xs font-semibold text-slate-700">{w.noShowRate}%</span>
              <div
                className="w-full max-w-[44px] bg-rose-500 rounded-t-md transition-all"
                style={{ height: `${Math.max(4, w.noShowRate)}%` }}
                title={`Week of ${w.startDate}: ${w.noShows}/${w.total} no-shows`}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-8 gap-3 text-center text-xs text-slate-500">
          {weeklyNoShowTrend.map((w) => (
            <div key={w.startDate}>{w.weekLabel}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
