import { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { YearProvider } from './context/YearContext';
import { LoginPage } from './pages/LoginPage';
import { AppLayout } from './components/layout/AppLayout';

const DashboardPage = lazy(() =>
  import('./modules/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const PeoplePage = lazy(() =>
  import('./modules/people/PeoplePage').then((m) => ({ default: m.PeoplePage }))
);
const StockPage = lazy(() =>
  import('./modules/stock/StockPage').then((m) => ({ default: m.StockPage }))
);
const SalesPage = lazy(() =>
  import('./modules/sales/SalesPage').then((m) => ({ default: m.SalesPage }))
);
const MoneyPage = lazy(() =>
  import('./modules/money/MoneyPage').then((m) => ({ default: m.MoneyPage }))
);
const ReportsPage = lazy(() =>
  import('./modules/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const SettingsPage = lazy(() =>
  import('./modules/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

function PageLoader() {
  return (
    <div className="py-20 flex items-center justify-center">
      <Loader2 className="w-7 h-7 animate-spin text-emerald-700" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
      </div>
    );
  }

  if (!user || !profile) {
    return <Navigate to="/login" replace />;
  }

  return <YearProvider>{children}</YearProvider>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Suspense fallback={<PageLoader />}><DashboardPage /></Suspense>} />
        <Route path="people" element={<Suspense fallback={<PageLoader />}><PeoplePage /></Suspense>} />
        <Route path="stock" element={<Suspense fallback={<PageLoader />}><StockPage /></Suspense>} />
        <Route path="sales" element={<Suspense fallback={<PageLoader />}><SalesPage /></Suspense>} />
        <Route path="money" element={<Suspense fallback={<PageLoader />}><MoneyPage /></Suspense>} />
        <Route path="reports" element={<Suspense fallback={<PageLoader />}><ReportsPage /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<PageLoader />}><SettingsPage /></Suspense>} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}