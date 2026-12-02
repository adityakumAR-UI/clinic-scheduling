import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { Plus, Layers, Download, Archive, RotateCcw, CalendarPlus } from 'lucide-react';

export default function Schedule({ providers, onOpenAppointment, onRefreshAlerts }) {
  const { user } = useAuth();
  const todayStr = new Date().toISOString().split('T')[0];

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [slots, setSlots] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Single slot form
  const [slotProvider, setSlotProvider] = useState('');
  const [slotTime, setSlotTime] = useState('09:00');
  const [slotDuration, setSlotDuration] = useState(30);

  // Booking modal inline
  const [bookingSlotId, setBookingSlotId] = useState(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [reasonForVisit, setReasonForVisit] = useState('');

  // Bulk generator state (Front desk)
  const [showBulk, setShowBulk] = useState(false);
  const [bulkProvider, setBulkProvider] = useState('');
  const [bulkStartDate, setBulkStartDate] = useState(todayStr);
  const [bulkEndDate, setBulkEndDate] = useState(todayStr);
  const [bulkDays, setBulkDays] = useState([1, 3, 5]); // Mon, Wed, Fri
  const [bulkTimeBlocks, setBulkTimeBlocks] = useState('09:00:30, 10:00:30, 14:00:45');
  const [bulkReport, setBulkReport] = useState(null);

  useEffect(() => {
    if (user.role === 'provider') {
      setSlotProvider(user._id);
    } else if (providers.length > 0 && !slotProvider) {
      setSlotProvider(providers[0]._id);
      setBulkProvider(providers[0]._id);
    }
  }, [providers, user]);

  const fetchSlots = async () => {
    try {
      const params = { date: selectedDate, includeArchived };
      if (selectedProvider) params.provider = selectedProvider;
      const res = await api.get('/slots', { params });
      setSlots(res.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load slots');
    }
  };

  useEffect(() => {
    fetchSlots();
  }, [selectedDate, selectedProvider, includeArchived]);

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    try {
      setError('');
      setMessage('');
      await api.post('/slots', {
        provider: user.role === 'provider' ? user._id : slotProvider,
        date: selectedDate,
        startTime: slotTime,
        durationMinutes: Number(slotDuration),
      });
      setMessage('Availability slot created.');
      fetchSlots();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not create slot');
    }
  };

  const handleBookSlot = async (e) => {
    e.preventDefault();
    try {
      setError('');
      await api.post(`/appointments/${bookingSlotId}/book`, {
        patientName,
        patientPhone,
        reasonForVisit,
      });
      setBookingSlotId(null);
      setPatientName('');
      setPatientPhone('');
      setReasonForVisit('');
      setMessage('Appointment requested successfully.');
      fetchSlots();
      onRefreshAlerts?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Booking failed');
    }
  };

  const handleArchiveToggle = async (slot) => {
    try {
      setError('');
      await api.patch(`/slots/${slot._id}/archive`, { isArchived: !slot.isArchived });
      fetchSlots();
    } catch (err) {
      setError(err.response?.data?.message || 'Archive action failed');
    }
  };

  const handleBulkGenerate = async (e) => {
    e.preventDefault();
    try {
      setError('');
      const parsedBlocks = bulkTimeBlocks
        .split(',')
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((chunk) => {
          const [startTime, dur] = chunk.split(':').length === 3
            ? [`${chunk.split(':')[0]}:${chunk.split(':')[1]}`, Number(chunk.split(':')[2])]
            : [chunk, 30];
          return { startTime, durationMinutes: dur || 30 };
        });

      const res = await api.post('/slots/bulk', {
        provider: bulkProvider,
        startDate: bulkStartDate,
        endDate: bulkEndDate,
        daysOfWeek: bulkDays,
        timeBlocks: parsedBlocks,
      });
      setBulkReport(res.data);
      fetchSlots();
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk generation failed');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get(`/slots/export/csv?date=${selectedDate}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `schedule-${selectedDate}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError('CSV export failed');
    }
  };

  const toggleDay = (d) => {
    setBulkDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Daily Schedule & Availability Slots</h1>
        <div className="flex flex-wrap gap-2">
          {user.role === 'front_desk' && (
            <button
              onClick={() => setShowBulk(!showBulk)}
              className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700"
            >
              <Layers className="w-4 h-4" />
              Bulk Generate Slots
            </button>
          )}
          <button
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            Export Day CSV
          </button>
        </div>
      </div>

      {error && <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">{error}</div>}
      {message && <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg">{message}</div>}

      {/* Bulk Availability Generator Drawer */}
      {showBulk && user.role === 'front_desk' && (
        <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-5 space-y-4">
          <h2 className="font-bold text-indigo-950">Recurring Bulk Availability Generator</h2>
          <form onSubmit={handleBulkGenerate} className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Provider</label>
              <select
                value={bulkProvider}
                onChange={(e) => setBulkProvider(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {providers.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={bulkStartDate}
                onChange={(e) => setBulkStartDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={bulkEndDate}
                onChange={(e) => setBulkEndDate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Time Blocks (HH:mm:mins)</label>
              <input
                type="text"
                value={bulkTimeBlocks}
                onChange={(e) => setBulkTimeBlocks(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              />
            </div>

            <div className="md:col-span-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Days:</span>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((label, idx) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => toggleDay(idx)}
                  className={`px-2.5 py-1 rounded text-xs font-medium ${
                    bulkDays.includes(idx) ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-300 text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white text-sm font-semibold rounded-lg hover:bg-indigo-700"
            >
              Generate Slots
            </button>
          </form>

          {bulkReport && (
            <div className="bg-white p-4 rounded-lg border border-indigo-200 text-sm space-y-2">
              <div className="font-semibold text-slate-900">
                Created: <span className="text-emerald-600">{bulkReport.createdCount}</span> slots • Skipped (Collisions):{' '}
                <span className="text-amber-600">{bulkReport.skippedCount}</span>
              </div>
              {bulkReport.skipped.length > 0 && (
                <ul className="text-xs text-amber-800 list-disc pl-5 max-h-32 overflow-y-auto">
                  {bulkReport.skipped.map((s, idx) => (
                    <li key={idx}>
                      {s.date} at {s.startTime}: {s.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* Filter Bar & Single Slot Creator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-xs text-slate-500">View Date</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
            />
          </div>

          {user.role === 'front_desk' && (
            <div>
              <label className="block text-xs text-slate-500">Provider Filter</label>
              <select
                value={selectedProvider}
                onChange={(e) => setSelectedProvider(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                <option value="">All Providers</option>
                {providers.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}

          <label className="flex items-center gap-1.5 text-xs text-slate-600 pt-4 cursor-pointer">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
            />
            Show Archived
          </label>
        </div>

        {/* Create Single Slot */}
        <form
          onSubmit={handleCreateSlot}
          className="lg:col-span-2 bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-end gap-3"
        >
          {user.role === 'front_desk' && (
            <div>
              <label className="block text-xs text-slate-500">Provider</label>
              <select
                value={slotProvider}
                onChange={(e) => setSlotProvider(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
              >
                {providers.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs text-slate-500">Start Time</label>
            <input
              type="time"
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Duration (mins)</label>
            <input
              type="number"
              min="10"
              step="5"
              value={slotDuration}
              onChange={(e) => setSlotDuration(e.target.value)}
              className="w-24 border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 px-4 py-1.5 bg-teal-600 text-white text-sm font-medium rounded-lg hover:bg-teal-700"
          >
            <Plus className="w-4 h-4" />
            Add Slot on {selectedDate}
          </button>
        </form>
      </div>

      {/* Inline Patient Booking Box */}
      {bookingSlotId && (
        <form
          onSubmit={handleBookSlot}
          className="bg-teal-50 border border-teal-200 p-4 rounded-xl flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-xs font-semibold text-teal-900">Patient Name *</label>
            <input
              type="text"
              required
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-teal-900">Phone</label>
            <input
              type="text"
              value={patientPhone}
              onChange={(e) => setPatientPhone(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-teal-900">Reason for Visit</label>
            <input
              type="text"
              value={reasonForVisit}
              onChange={(e) => setReasonForVisit(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
            />
          </div>
          <button type="submit" className="px-4 py-1.5 bg-teal-700 text-white text-sm rounded-lg">
            Confirm Request
          </button>
          <button
            type="button"
            onClick={() => setBookingSlotId(null)}
            className="px-3 py-1.5 bg-white border border-slate-300 text-sm rounded-lg"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Day Sheet Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {slots.length === 0 && (
          <div className="col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center text-slate-500">
            No slots scheduled for {selectedDate}.
          </div>
        )}
        {slots.map((slot) => (
          <div
            key={slot._id}
            className={`p-4 rounded-xl border shadow-sm space-y-3 ${
              slot.isArchived
                ? 'bg-slate-100 border-slate-300 opacity-75'
                : slot.isBooked
                ? 'bg-white border-teal-200'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="text-lg font-bold text-slate-900">
                  {slot.startTime}{' '}
                  <span className="text-xs font-normal text-slate-500">({slot.durationMinutes} mins)</span>
                </div>
                <div className="text-xs font-medium text-teal-700">{slot.provider?.name}</div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  slot.status === 'Open'
                    ? 'bg-emerald-100 text-emerald-800'
                    : slot.status === 'Cancelled'
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-blue-100 text-blue-800'
                }`}
              >
                {slot.status}
              </span>
            </div>

            {slot.isBooked ? (
              <div className="text-sm">
                <div className="font-semibold text-slate-800">{slot.patientName}</div>
                <div className="text-xs text-slate-500">{slot.reasonForVisit || 'Consultation'}</div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">Available for booking</div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              {!slot.isBooked && !slot.isArchived ? (
                <button
                  onClick={() => setBookingSlotId(slot._id)}
                  className="flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  Book Patient
                </button>
              ) : slot.isBooked ? (
                <button
                  onClick={() => onOpenAppointment(slot._id)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Open Visit & Timeline →
                </button>
              ) : (
                <span className="text-xs text-slate-400">Archived</span>
              )}

              <button
                onClick={() => handleArchiveToggle(slot)}
                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                title={slot.isArchived ? 'Restore Slot' : 'Archive Slot'}
              >
                {slot.isArchived ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </>
                ) : (
                  <>
                    <Archive className="w-3.5 h-3.5" /> Archive
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
