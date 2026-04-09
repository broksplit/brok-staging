import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import NewProject from './pages/NewProject';
import ProjectDetail from './pages/ProjectDetail';
import EditProject from './pages/EditProject';
import ExpressNew from './pages/ExpressNew';
import ExpressDetail from './pages/ExpressDetail';
import PaymentSuccess from './pages/PaymentSuccess';
import StripeCallback from './pages/StripeCallback';
import StripeRefresh from './pages/StripeRefresh';
import Profile from './pages/Profile';
import SearchProfessionals from './pages/SearchProfessionals';
import Chat from './pages/Chat';
import PublicProfile from './pages/PublicProfile';
import Onboarding from './pages/Onboarding';
import Invitations from './pages/Invitations';
import { getMyProfileOrNull } from './services/api';

function ProtectedRoute() {
  const token = localStorage.getItem('access_token');
  if (!token) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function OnboardingGate() {
  const location = useLocation();
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    if (location.pathname === '/onboarding') {
      setNeedsOnboarding(false);
      return;
    }
    // Non bloccare l'accesso al dettaglio progetto (es. dopo creazione)
    const projectDetailMatch = location.pathname.match(/^\/projects\/([a-f0-9-]{36})$/i);
    if (projectDetailMatch) {
      setNeedsOnboarding(false);
      return;
    }
    // Express routes: skip full onboarding (skills not needed for quick split)
    if (location.pathname.startsWith('/express')) {
      setNeedsOnboarding(false);
      return;
    }
    if (localStorage.getItem('onboarding_completed') === 'true') {
      setNeedsOnboarding(false);
      return;
    }
    getMyProfileOrNull()
      .then((p) => setNeedsOnboarding(!p || (p?.skills?.length ?? 0) === 0))
      .catch(() => setNeedsOnboarding(true));
  }, [location.pathname]);

  if (needsOnboarding === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse text-brok-muted">Caricamento...</div>
      </div>
    );
  }
  if (needsOnboarding && location.pathname !== '/onboarding') {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('access_token');
  if (token) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <Login />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <Register />
            </PublicOnlyRoute>
          }
        />
        <Route path="/" element={<ProtectedRoute />}>
          <Route path="stripe/callback" element={<StripeCallback />} />
          <Route path="stripe/refresh" element={<StripeRefresh />} />
          <Route element={<OnboardingGate />}>
            <Route path="onboarding" element={<Onboarding />} />
            <Route element={<AppLayout />}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="express/new" element={<ExpressNew />} />
              <Route path="express/:id" element={<ExpressDetail />} />
              <Route path="projects/new" element={<NewProject />} />
              <Route path="projects/:id" element={<ProjectDetail />} />
              <Route path="projects/:id/edit" element={<EditProject />} />
              <Route path="profile" element={<Profile />} />
              <Route path="search" element={<SearchProfessionals />} />
              <Route path="chat" element={<Chat />} />
              <Route path="invitations" element={<Invitations />} />
            </Route>
          </Route>
        </Route>
        <Route path="/profile/:slug" element={<PublicProfile />} />
        <Route path="/payment-success" element={<PaymentSuccess />} />
      </Routes>
    </BrowserRouter>
  );
}
