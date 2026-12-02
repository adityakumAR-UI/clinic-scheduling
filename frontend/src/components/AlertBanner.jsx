import React from 'react';
import { AlertTriangle, CheckCircle, X } from 'lucide-react';

export default function AlertBanner({ alerts, onConfirm, onDismiss, onOpenAppointment }) {
  if (!alerts || alerts.length === 0) return null;

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-2 text-amber-900 font-semibold text-sm mb-2">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
          <span>Unconfirmed Appointments Within 24 Hours ({alerts.length})</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {alerts.map((appt) => {
            const minsLeft = Math.round((new Date(appt.scheduledAt).getTime() - Date.now()) / 60000);
            const isCritical = minsLeft <= 60;
            return (
              <div
                key={appt._id}
                className={`p-3 rounded-lg border flex items-center justify-between gap-2 bg-white ${
                  isCritical ? 'border-rose-400 ring-1 ring-rose-300' : 'border-amber-300'
                }`}
              >
                <div
                  className="cursor-pointer flex-1"
                  onClick={() => onOpenAppointment(appt._id)}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{appt.patientName}</span>
                    {isCritical && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 bg-rose-100 text-rose-700 rounded">
                        &lt; 1 hr left
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600">
                    {appt.date} at {appt.startTime} • {appt.provider?.name}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onConfirm(appt._id)}
                    className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded"
                    title="Confirm Appointment"
                  >
                    <CheckCircle className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onDismiss(appt._id)}
                    className="p-1.5 text-slate-400 hover:bg-slate-100 rounded"
                    title="Dismiss Alert (reappears 1h before start if still unconfirmed)"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
