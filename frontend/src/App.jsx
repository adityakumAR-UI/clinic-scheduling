import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import api from './api/axios';
import Navbar from './components/Navbar';
import AlertBanner from './components/AlertBanner';
import AppointmentModal from './components/AppointmentModal';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Schedule from './pages/Schedule';
import Appointments from './pages/Appointments';

function ProtectedShell() {
  const { user } = useAuth();
  const [providers, setProviders] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [showAlertBanner, setShowAlertBanner] = useState(true);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(null);

  const loadProviders = async () => {
    const res = await api.get('/auth/providers');
    setProviders(res.data);
  };

  const loadAlerts = async () => {
    if (user?.role === 'front_desk') {
      const res = await api.get('/appointments/alerts');
      setAlerts(res.data.alerts || []);
    }
  };

  useEffect(() => {
    if (user) {
      loadProviders();
      loadAlerts();
      const timer = setInterval(loadAlerts, 60000);
      return () => clearInterval(timer);
    }
  }, [user]);

  if (!user) return <Navigate to="/login" replace />;

  const handleConfirmAlert = async (id) => {
    await api.patch(`/appointments/${id}/status`, { status: 'Confirmed' });
    loadAlerts();
  };

  const handleDismissAlert = async (id) => {
    await api.post(`/appointments/${id}/dismiss-alert`);
    loadAlerts();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar
        alertCount={alerts.length}
        onToggleAlerts={() => setShowAlertBanner((prev) => !prev)}
      />

      {user.role === 'front_desk' && showAlertBanner && (
        <AlertBanner
          alerts={alerts}
          onConfirm={handleConfirmAlert}
          onDismiss={handleDismissAlert}
          onOpenAppointment={(id) => setSelectedAppointmentId(id)}
        />
      )}

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route
            path="/schedule"
            element={
              <Schedule
                providers={providers}
                onOpenAppointment={(id) => setSelectedAppointmentId(id)}
                onRefreshAlerts={loadAlerts}
              />
            }
          />
          <Route
            path="/appointments"
            element={
              <Appointments
                providers={providers}
                onOpenAppointment={(id) => setSelectedAppointmentId(id)}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      {selectedAppointmentId && (
        <AppointmentModal
          appointmentId={selectedAppointmentId}
          providers={providers}
          onClose={() => setSelectedAppointmentId(null)}
          onUpdated={loadAlerts}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={<ProtectedShell />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
