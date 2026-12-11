import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import { DataProvider } from '@/lib/DataContext';
import { CommerceProvider } from '@/lib/CommerceContext';
import Layout from '@/components/Layout';

// Pages
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import SupplierPublicStatus from '@/pages/SupplierPublicStatus';
import OrderPublicStatus from '@/pages/OrderPublicStatus';
import Onboarding from '@/pages/Onboarding';
import Dashboard from '@/pages/Dashboard';
import Leads from '@/pages/Leads';
import Import from '@/pages/Import';
import Clients from '@/pages/Clients';
import ClientDetail from '@/pages/ClientDetail';
import Pipeline from '@/pages/Pipeline';
import Meetings from '@/pages/Meetings';
import Sales from '@/pages/Sales';
import Payments from '@/pages/Payments';
import Communication from '@/pages/Communication';
import Analytics from '@/pages/Analytics';
import Team from '@/pages/Team';
import SettingsPage from '@/pages/Settings';
import Profile from '@/pages/Profile';
import Products from '@/pages/Products';
import Suppliers from '@/pages/Suppliers';
import SupplierDetail from '@/pages/SupplierDetail';
import Costs from '@/pages/Costs';
import ReportProblem from '@/pages/ReportProblem';
import SuperAdmin from '@/pages/SuperAdmin';
import SuperAdminOrgDetail from '@/pages/SuperAdminOrgDetail';
import CalendarCallback from '@/pages/CalendarCallback';

const AuthenticatedApp = () => {
  // Only the very first auth check (before authChecked is ever set) should
  // block the whole app behind a spinner. A later re-check — e.g. Supabase
  // revalidating the session when the tab regains focus — sets
  // isLoadingAuth again too, and gating on that unmounted every open
  // modal/form in the app each time the user switched tabs and came back.
  const { authChecked } = useAuth();

  if (!authChecked) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <DataProvider>
      <CommerceProvider>
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/calendar/callback" element={<CalendarCallback />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/importar" element={<Import />} />
          <Route path="/clientes" element={<Clients />} />
          <Route path="/clientes/:id" element={<ClientDetail />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/reuniones" element={<Meetings />} />
          <Route path="/ventas" element={<Sales />} />
          <Route path="/cobros" element={<Payments />} />
          <Route path="/comunicacion" element={<Communication />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/equipo" element={<Team />} />
          <Route path="/configuracion" element={<SettingsPage />} />
          <Route path="/perfil" element={<Profile />} />
          <Route path="/reportar-problema" element={<ReportProblem />} />
          <Route path="/productos" element={<Products />} />
          <Route path="/proveedores" element={<Suppliers />} />
          <Route path="/proveedores/:id" element={<SupplierDetail />} />
          <Route path="/costos" element={<Costs />} />
          <Route path="/super-admin" element={<SuperAdmin />} />
          <Route path="/super-admin/organizaciones/:id" element={<SuperAdminOrgDetail />} />
        </Route>
        <Route path="*" element={<PageNotFound />} />
      </Routes>
      </CommerceProvider>
    </DataProvider>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/proveedor/:token" element={<SupplierPublicStatus />} />
            <Route path="/pedido/:token" element={<OrderPublicStatus />} />
            <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
              <Route path="/*" element={<AuthenticatedApp />} />
            </Route>
          </Routes>
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
