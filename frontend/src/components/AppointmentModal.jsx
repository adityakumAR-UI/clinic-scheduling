import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { X, Clock, UserPlus, Trash2, FileText, History, Edit2 } from 'lucide-react';

export default function AppointmentModal({ appointmentId, providers = [], onClose, onUpdated }) {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [cancelReason, setCancelReason] = useState('');
  const [showCancelInput, setShowCancelInput] = useState(false);

  const [reassignProviderId, setReassignProviderId] = useState('');
  const [supportingProviderId, setSupportingProviderId] = useState('');

  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  const fetchDetails = async () => {
    try {
      setLoading(true);
      const res = await api.get(`/appointments/${appointmentId}`);
      setData(res.data);
      setReassignProviderId(res.data.appointment.provider?._id || '');
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load appointment details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (appointmentId) fetchDetails();
  }, [appointmentId]);

  const handleStatusChange = async (nextStatus) => {
    try {
      setError('');
      await api.patch(`/appointments/${appointmentId}/status`, {
        status: nextStatus,
        cancellationReason: nextStatus === 'Cancelled' ? cancelReason : undefined,
      });
      setShowCancelInput(false);
      setCancelReason('');
      await fetchDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Status update failed');
    }
  };

  const handleReassign = async () => {
    try {
      setError('');
      await api.patch(`/appointments/${appointmentId}/reassign`, {
        newProviderId: reassignProviderId,
      });
      await fetchDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Reassignment failed');
    }
  };

  const handleAddSupporting = async () => {
    if (!supportingProviderId) return;
    try {
      setError('');
      await api.post(`/appointments/${appointmentId}/supporting-providers`, {
        providerId: supportingProviderId,
      });
      setSupportingProviderId('');
      await fetchDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add supporting provider');
    }
  };

  const handleRemoveSupporting = async (provId) => {
    try {
      setError('');
      await api.delete(`/appointments/${appointmentId}/supporting-providers/${provId}`);
      await fetchDetails();
      onUpdated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove supporting provider');
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    try {
      setError('');
      await api.post(`/notes/${appointmentId}`, { content: noteContent });
      setNoteContent('');
      await fetchDetails();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add visit note');
    }
  };

  const handleSaveEditedNote = async (noteId) => {
    try {
      setError('');
      await api.patch(`/notes/${noteId}`, { content: editingNoteText });
      setEditingNoteId(null);
      setEditingNoteText('');
      await fetchDetails();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to edit note');
    }
  };

  if (!appointmentId) return null;

  const appt = data?.appointment;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-xl border border-slate-200">
        <div className="flex items-center justify-between p-5 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {loading ? 'Loading...' : appt?.patientName || 'Unbooked Slot'}
            </h2>
            {appt && (
              <p className="text-sm text-slate-500">
                {appt.date} • {appt.startTime} ({appt.durationMinutes} mins) • Primary: {appt.provider?.name}
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-sm rounded-lg">
              {error}
            </div>
          )}

          {!loading && appt && (
            <>
              {/* Status & Workflow Controls */}
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs uppercase font-semibold text-slate-500 block">Current Status</span>
                    <span className="inline-block mt-1 px-3 py-1 rounded-full text-sm font-semibold bg-teal-100 text-teal-800">
                      {appt.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {user.role === 'front_desk' && appt.status === 'Requested' && (
                      <button
                        onClick={() => handleStatusChange('Confirmed')}
                        className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
                      >
                        Confirm Appointment
                      </button>
                    )}

                    {appt.status === 'Confirmed' && (
                      <>
                        <button
                          onClick={() => handleStatusChange('Checked In')}
                          className="px-3 py-1.5 bg-indigo-600 text-white text-sm rounded-lg hover:bg-indigo-700"
                        >
                          Check In Patient
                        </button>
                        <button
                          onClick={() => handleStatusChange('No Show')}
                          className="px-3 py-1.5 bg-amber-600 text-white text-sm rounded-lg hover:bg-amber-700"
                        >
                          Mark No Show
                        </button>
                      </>
                    )}

                    {appt.status === 'Checked In' && (
                      <button
                        onClick={() => handleStatusChange('Completed')}
                        className="px-3 py-1.5 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700"
                      >
                        Complete Visit
                      </button>
                    )}

                    {user.role === 'front_desk' && ['Requested', 'Confirmed'].includes(appt.status) && (
                      <button
                        onClick={() => setShowCancelInput(!showCancelInput)}
                        className="px-3 py-1.5 bg-rose-600 text-white text-sm rounded-lg hover:bg-rose-700"
                      >
                        Cancel Appointment
                      </button>
                    )}
                  </div>
                </div>

                {showCancelInput && (
                  <div className="flex gap-2 pt-2">
                    <input
                      type="text"
                      placeholder="Mandatory cancellation reason..."
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm"
                    />
                    <button
                      onClick={() => handleStatusChange('Cancelled')}
                      className="px-4 py-1.5 bg-rose-700 text-white text-sm rounded-lg"
                    >
                      Confirm Cancel
                    </button>
                  </div>
                )}

                {appt.cancellationReason && (
                  <p className="text-sm text-rose-700">
                    <strong>Cancellation Reason:</strong> {appt.cancellationReason}
                  </p>
                )}

                {appt.reasonForVisit && (
                  <p className="text-sm text-slate-700">
                    <strong>Reason for Visit:</strong> {appt.reasonForVisit} {appt.patientPhone ? `• Phone: ${appt.patientPhone}` : ''}
                  </p>
                )}
              </div>

              {/* Provider Reassignment & Care Team */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {user.role === 'front_desk' && (
                  <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                    <h3 className="font-semibold text-sm text-slate-800">Reassign Primary Provider</h3>
                    <div className="flex gap-2">
                      <select
                        value={reassignProviderId}
                        onChange={(e) => setReassignProviderId(e.target.value)}
                        className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                      >
                        {providers.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} ({p.specialty})
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={handleReassign}
                        className="px-3 py-1.5 bg-slate-800 text-white text-sm rounded-lg hover:bg-slate-900"
                      >
                        Reassign
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <h3 className="font-semibold text-sm text-slate-800 flex items-center gap-1.5">
                    <UserPlus className="w-4 h-4 text-teal-600" />
                    Supporting Care Team
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {appt.supportingProviders?.length === 0 && (
                      <span className="text-xs text-slate-400">No supporting providers assigned.</span>
                    )}
                    {appt.supportingProviders?.map((sp) => (
                      <span
                        key={sp._id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-teal-50 text-teal-800 text-xs rounded-full border border-teal-200"
                      >
                        {sp.name}
                        {(user.role === 'front_desk' || appt.provider?._id === user._id) && (
                          <button
                            onClick={() => handleRemoveSupporting(sp._id)}
                            className="text-teal-600 hover:text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>

                  {(user.role === 'front_desk' || appt.provider?._id === user._id) && (
                    <div className="flex gap-2 pt-1">
                      <select
                        value={supportingProviderId}
                        onChange={(e) => setSupportingProviderId(e.target.value)}
                        className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm"
                      >
                        <option value="">Select provider to add...</option>
                        {providers
                          .filter(
                            (p) =>
                              p._id !== appt.provider?._id &&
                              !appt.supportingProviders?.some((sp) => sp._id === p._id)
                          )
                          .map((p) => (
                            <option key={p._id} value={p._id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                      <button
                        onClick={handleAddSupporting}
                        className="px-3 py-1.5 bg-teal-600 text-white text-sm rounded-lg hover:bg-teal-700"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Visit Notes & Immutable Timeline */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Visit Notes */}
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-teal-600" />
                    Visit Notes ({data.notes.length})
                  </h3>

                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {data.notes.length === 0 && (
                      <p className="text-sm text-slate-400">No visit notes recorded yet.</p>
                    )}
                    {data.notes.map((note) => (
                      <div key={note._id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                        <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                          <span className="font-semibold text-slate-700">{note.author?.name}</span>
                          <span>{new Date(note.createdAt).toLocaleString()}</span>
                        </div>

                        {editingNoteId === note._id ? (
                          <div className="space-y-2">
                            <textarea
                              value={editingNoteText}
                              onChange={(e) => setEditingNoteText(e.target.value)}
                              className="w-full border border-slate-300 rounded p-2 text-sm"
                              rows={2}
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleSaveEditedNote(note._id)}
                                className="px-2.5 py-1 bg-teal-600 text-white text-xs rounded"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingNoteId(null)}
                                className="px-2.5 py-1 bg-slate-200 text-slate-700 text-xs rounded"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-slate-800 whitespace-pre-wrap">{note.content}</p>
                            {note.author?._id === user._id && (
                              <button
                                onClick={() => {
                                  setEditingNoteId(note._id);
                                  setEditingNoteText(note.content);
                                }}
                                className="text-slate-400 hover:text-teal-600 shrink-0"
                                title="Edit your note"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {user.role === 'provider' && (
                    <form onSubmit={handleAddNote} className="space-y-2 pt-2">
                      <textarea
                        placeholder="Write clinical observations for this visit..."
                        value={noteContent}
                        onChange={(e) => setNoteContent(e.target.value)}
                        rows={3}
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm"
                      />
                      <button
                        type="submit"
                        className="px-4 py-1.5 bg-teal-600 text-white text-sm font-medium rounded-lg hover:bg-teal-700"
                      >
                        Add Visit Note
                      </button>
                    </form>
                  )}
                </div>

                {/* Immutable Audit Timeline */}
                <div className="space-y-3">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-600" />
                    Immutable History Timeline
                  </h3>

                  <div className="space-y-2 max-h-80 overflow-y-auto border-l-2 border-slate-200 pl-3">
                    {data.timeline.map((item) => (
                      <div key={item._id} className="text-xs space-y-0.5 pb-2">
                        <div className="font-semibold text-slate-800">
                          {item.actionType.replace(/_/g, ' ')}
                          {item.oldValue && item.newValue ? `: ${item.oldValue} → ${item.newValue}` : ''}
                        </div>
                        {item.details && <div className="text-slate-600">{item.details}</div>}
                        <div className="text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(item.createdAt).toLocaleString()} • by {item.actor?.name}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
