import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';

export default function Appointments({ providers, onOpenAppointment }) {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [provider, setProvider] = useState('');
  const [status, setStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('dateTime');
  const [sortOrder, setSortOrder] = useState('asc');

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      const res = await api.get('/appointments', {
        params: {
          search,
          provider,
          status,
          startDate,
          endDate,
          sortBy,
          sortOrder,
          page,
          limit: 8,
        },
      });
      setAppointments(res.data.appointments);
      setTotal(res.data.total);
      setTotalPages(res.data.totalPages || 1);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppointments();
  }, [search, provider, status, startDate, endDate, sortBy, sortOrder, page]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Appointments Directory</h1>
        <span className="text-sm font-medium text-slate-600 bg-white px-3 py-1 rounded-full border border-slate-200">
          {total} total matches
        </span>
      </div>

      {/* Server-Side Filter & Search Controls */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search patient name..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="w-full pl-9 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          />
        </div>

        {user.role === 'front_desk' && (
          <select
            value={provider}
            onChange={(e) => {
              setPage(1);
              setProvider(e.target.value);
            }}
            className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          >
            <option value="">All Providers</option>
            {providers.map((p) => (
              <option key={p._id} value={p._id}>{p.name}</option>
            ))}
          </select>
        )}

        <select
          value={status}
          onChange={(e) => {
            setPage(1);
            setStatus(e.target.value);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
        >
          <option value="">All Statuses</option>
          {['Requested', 'Confirmed', 'Checked In', 'Completed', 'No Show', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setPage(1);
            setStartDate(e.target.value);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          title="From Date"
        />

        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setPage(1);
            setEndDate(e.target.value);
          }}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
          title="To Date"
        />
      </div>

      {/* Sort Row */}
      <div className="flex items-center gap-3 text-sm">
        <span className="text-slate-500">Sort by:</span>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white"
        >
          <option value="dateTime">Date & Time</option>
          <option value="status">Status</option>
          <option value="provider">Provider</option>
        </select>
        <select
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          className="border border-slate-300 rounded-lg px-2.5 py-1 bg-white"
        >
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="p-3.5 font-semibold">Date & Time</th>
              <th className="p-3.5 font-semibold">Patient</th>
              <th className="p-3.5 font-semibold">Primary Provider</th>
              <th className="p-3.5 font-semibold">Care Team</th>
              <th className="p-3.5 font-semibold">Status</th>
              <th className="p-3.5 font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">Loading appointments...</td>
              </tr>
            ) : appointments.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400">No appointments match your filters.</td>
              </tr>
            ) : (
              appointments.map((appt) => (
                <tr key={appt._id} className="hover:bg-slate-50">
                  <td className="p-3.5 font-medium text-slate-900">
                    {appt.date} <span className="text-slate-500">{appt.startTime}</span>
                  </td>
                  <td className="p-3.5">
                    <div className="font-semibold text-slate-800">{appt.patientName}</div>
                    <div className="text-xs text-slate-500">{appt.reasonForVisit}</div>
                  </td>
                  <td className="p-3.5 text-slate-700">{appt.provider?.name}</td>
                  <td className="p-3.5 text-xs text-slate-500">
                    {appt.supportingProviders?.length > 0
                      ? appt.supportingProviders.map((p) => p.name).join(', ')
                      : '—'}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-800">
                      {appt.status}
                    </span>
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => onOpenAppointment(appt._id)}
                      className="text-teal-700 font-semibold hover:underline"
                    >
                      Manage / Notes
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm text-slate-600">
        <span>
          Page {page} of {totalPages} ({total} matches)
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg disabled:opacity-40"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
