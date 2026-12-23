import SampleReport from './pages/reports/SampleReport';
import Samples from './pages/samples/Samples';
import SampleForm from './pages/samples/SampleForm';
import DocumentNumbering from './pages/admin/DocumentNumbering';
import { useEffect } from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import './App.css';
import './Responsive.css';
import './assets/fontawesome/css/all.css';
import ProtectedRoute from './components/ProtectedRoute';
import PermissionRoute from './components/PermissionRoute';
import { usePermissionBootstrap } from './permissions/usePermissions';
import Toast from './components/Toast';
import SessionTimeoutManager from './components/SessionTimeoutManager';
import MfaOnboardingPrompt from './components/MfaOnboardingPrompt';
import Login from "./pages/auth/Login";
import PublicRoute from "./components/PublicRoute";
import Dashboard from "./pages/home/Dashboard";
import NotFound from "./components/NotFound";
import useThemeStore from "./stores/useThemeStore";
import useAuthStore from "./stores/useAuthStore";
import Clients from "./pages/clients/Clients";
import SingleClient from "./pages/clients/SingleClient";
import Products from "./pages/products/Products";
import SingleProduct from "./pages/products/SingleProduct";
import Categories from "./pages/products/Categories";
import ProductImport from "./pages/products/ProductImport";
import Quotations from "./pages/quotations/Quotations";
import CreateQuotation from "./pages/quotations/CreateQuotation";
import SingleQuotation from "./pages/quotations/SingleQuotation";
import EditQuotation from "./pages/quotations/EditQuotation";
import Proformas from "./pages/proformas/Proformas";
import CreateProforma from "./pages/proformas/CreateProforma";
import SingleProforma from "./pages/proformas/SingleProforma";
import EditProforma from "./pages/proformas/EditProforma";
import Invoices from "./pages/invoices/Invoices";
import CreateInvoice from "./pages/invoices/CreateInvoice";
import Payments from "./pages/invoices/Payments";
import PaymentLinks from "./pages/payments/PaymentLinks";
import PaymentRequestPublic from "./pages/payments/PaymentRequestPublic";
import CustomerPortalLinks from "./pages/customerPortal/CustomerPortalLinks";
import CustomerPortalPublic from "./pages/customerPortal/CustomerPortalPublic";
import SingleInvoice from "./pages/invoices/SingleInvoice";
import EditInvoice from "./pages/invoices/EditInvoice";
import CompanySettings from "./pages/settings/CompanySettings";
import Users from "./pages/users/Users";
import EditUser from "./pages/users/EditUser";
import Profile from "./pages/users/Profile";
import SalesSummary from "./pages/reports/SalesSummary";
import TopProducts from "./pages/reports/TopProducts";
import VatReport from "./pages/reports/VatReport";
import StaffPerformance from "./pages/reports/StaffPerformance";
import Outstanding from "./pages/reports/Outstanding";
import StockLevels from "./pages/reports/StockLevels";
import ClientStatement from "./pages/reports/ClientStatement";
import Notifications from "./pages/notifications/Notifications";
import PreviewInvoice from "./pages/invoices/PreviewInvoice";
import PreviewQuotation from "./pages/quotations/PreviewQuotation";
import PreviewProforma from "./pages/proformas/PreviewProforma";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import StockMovements from "./pages/inventory/StockMovements";
import AuditLogs from "./pages/admin/AuditLogs";
import MailDiagnostics from "./pages/admin/MailDiagnostics";
import MailSettings from "./pages/admin/MailSettings";
import SecuritySettings from "./pages/admin/SecuritySettings";
import DeliveryNotes from "./pages/deliveryNotes/DeliveryNotes";
import SingleDeliveryNote from "./pages/deliveryNotes/SingleDeliveryNote";
import PwaInstallPrompt from './components/pwa/PwaInstallPrompt';


const App = () => {
  usePermissionBootstrap();
  const initializeAuth = useAuthStore((state) => state.initialize);

  useEffect(() => {
    useThemeStore.getState().init();
    initializeAuth();
  }, [initializeAuth]);

  return (
    <>
      <Toast />
      <SessionTimeoutManager />
      <MfaOnboardingPrompt />
      <PwaInstallPrompt />
      <Routes>

        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
        <Route path="/reset-password" element={<PublicRoute><ResetPassword /></PublicRoute>} />
        <Route path="/payment-request/:reference" element={<PaymentRequestPublic />} />
        <Route path="/customer-portal/:token" element={<CustomerPortalPublic />} />

        {/* Dashboard is already protected, that's good */}
        <Route path="/" element={<ProtectedRoute><PermissionRoute path="/"><Dashboard /></PermissionRoute></ProtectedRoute>} />

        {/* Client Routes - Protected */}
        <Route path="/clients" element={<ProtectedRoute><PermissionRoute path="/clients"><Clients /></PermissionRoute></ProtectedRoute>} />
        <Route path="/clients/:id" element={<ProtectedRoute><PermissionRoute path="/clients/:id"><SingleClient /></PermissionRoute></ProtectedRoute>} />

        {/* Products Routes - Protected */}
        <Route path="/products" element={<ProtectedRoute><PermissionRoute path="/products"><Products /></PermissionRoute></ProtectedRoute>} />
        <Route path="/products/import" element={<ProtectedRoute><PermissionRoute path="/products/import"><ProductImport /></PermissionRoute></ProtectedRoute>} />
        <Route path="/products/categories" element={<ProtectedRoute><PermissionRoute path="/products/categories"><Categories /></PermissionRoute></ProtectedRoute>} />
        <Route path="/products/:id" element={<ProtectedRoute><PermissionRoute path="/products/:id"><SingleProduct /></PermissionRoute></ProtectedRoute>} />

        <Route path="/samples" element={<ProtectedRoute><PermissionRoute path="/samples"><Samples /></PermissionRoute></ProtectedRoute>} />
        <Route path="/samples/new" element={<ProtectedRoute><PermissionRoute path="/samples/new"><SampleForm key="new" /></PermissionRoute></ProtectedRoute>} />
        <Route path="/samples/:id" element={<ProtectedRoute><PermissionRoute path="/samples/:id"><SampleForm key="view" readOnly /></PermissionRoute></ProtectedRoute>} />
        <Route path="/samples/:id/edit" element={<ProtectedRoute><PermissionRoute path="/samples/:id/edit"><SampleForm key="edit" /></PermissionRoute></ProtectedRoute>} />

        {/* Quotations Routes - NEEDS PROTECTION */}
        <Route path="/quotations" element={<ProtectedRoute><PermissionRoute path="/quotations"><Quotations/></PermissionRoute></ProtectedRoute>} />
        <Route path="/quotations/new" element={<ProtectedRoute><PermissionRoute path="/quotations/new"><CreateQuotation /></PermissionRoute></ProtectedRoute>} />
        <Route path="/quotations/:id" element={<ProtectedRoute><PermissionRoute path="/quotations/:id"><SingleQuotation /></PermissionRoute></ProtectedRoute>} />
        <Route path="/quotations/:id/edit" element={<ProtectedRoute><PermissionRoute path="/quotations/:id/edit"><EditQuotation /></PermissionRoute></ProtectedRoute>} />
        <Route path="/quotations/:id/preview" element={<ProtectedRoute><PermissionRoute path="/quotations/:id/preview"><PreviewQuotation /></PermissionRoute></ProtectedRoute>} />

        {/* Proformas Routes - NEEDS PROTECTION */}
        <Route path="/proformas"          element={<ProtectedRoute><PermissionRoute path="/proformas"><Proformas /></PermissionRoute></ProtectedRoute>} />
        <Route path="/proformas/new"      element={<ProtectedRoute><PermissionRoute path="/proformas/new"><CreateProforma /></PermissionRoute></ProtectedRoute>} />
        <Route path="/proformas/:id"      element={<ProtectedRoute><PermissionRoute path="/proformas/:id"><SingleProforma /></PermissionRoute></ProtectedRoute>} />
        <Route path="/proformas/:id/edit" element={<ProtectedRoute><PermissionRoute path="/proformas/:id/edit"><EditProforma /></PermissionRoute></ProtectedRoute>} />
        <Route path="/proformas/:id/preview" element={<ProtectedRoute><PermissionRoute path="/proformas/:id/preview"><PreviewProforma /></PermissionRoute></ProtectedRoute>} />

        {/* Invoices - NEEDS PROTECTION */}
        <Route path="/invoices"            element={<ProtectedRoute><PermissionRoute path="/invoices"><Invoices /></PermissionRoute></ProtectedRoute>} />
        <Route path="/invoices/new"        element={<ProtectedRoute><PermissionRoute path="/invoices/new"><CreateInvoice /></PermissionRoute></ProtectedRoute>} />
        <Route path="/payments" element={<ProtectedRoute><PermissionRoute path="/payments"><Payments /></PermissionRoute></ProtectedRoute>} />
        <Route path="/payment-links" element={<ProtectedRoute><PermissionRoute path="/payment-links"><PaymentLinks /></PermissionRoute></ProtectedRoute>} />
        <Route path="/customer-portal-links" element={<ProtectedRoute><PermissionRoute path="/customer-portal-links"><CustomerPortalLinks /></PermissionRoute></ProtectedRoute>} />
        <Route path="/invoices/payments" element={<Navigate to="/payments" replace />} />
        <Route path="/delivery-notes" element={<ProtectedRoute><PermissionRoute path="/delivery-notes"><DeliveryNotes /></PermissionRoute></ProtectedRoute>} />
        <Route path="/delivery-notes/:id" element={<ProtectedRoute><PermissionRoute path="/delivery-notes/:id"><SingleDeliveryNote /></PermissionRoute></ProtectedRoute>} />
        <Route path="/invoices/:id"        element={<ProtectedRoute><PermissionRoute path="/invoices/:id"><SingleInvoice /></PermissionRoute></ProtectedRoute>} />
        <Route path="/invoices/:id/edit"   element={<ProtectedRoute><PermissionRoute path="/invoices/:id/edit"><EditInvoice /></PermissionRoute></ProtectedRoute>} />
        <Route path="/invoices/:id/preview" element={<ProtectedRoute><PermissionRoute path="/invoices/:id/preview"><PreviewInvoice /></PermissionRoute></ProtectedRoute>} />

        {/* Inventory control */}
        <Route path="/inventory/stock-movements" element={<ProtectedRoute><PermissionRoute path="/inventory/stock-movements"><StockMovements /></PermissionRoute></ProtectedRoute>} />

        {/* Administration controls */}
        <Route path="/admin/document-numbering" element={<ProtectedRoute><PermissionRoute path="/admin/document-numbering"><DocumentNumbering /></PermissionRoute></ProtectedRoute>} />
        <Route path="/admin/audit-logs" element={<ProtectedRoute><PermissionRoute path="/admin/audit-logs"><AuditLogs /></PermissionRoute></ProtectedRoute>} />
        <Route path="/admin/mail-diagnostics" element={<ProtectedRoute><PermissionRoute path="/admin/mail-diagnostics"><MailDiagnostics /></PermissionRoute></ProtectedRoute>} />
        <Route path="/admin/mail-settings" element={<ProtectedRoute><PermissionRoute path="/admin/mail-settings"><MailSettings /></PermissionRoute></ProtectedRoute>} />
        <Route path="/admin/security-settings" element={<ProtectedRoute><PermissionRoute path="/admin/security-settings"><SecuritySettings /></PermissionRoute></ProtectedRoute>} />
        <Route path="/settings/company" element={<ProtectedRoute><PermissionRoute path="/settings/company"><CompanySettings /></PermissionRoute></ProtectedRoute>} />
        <Route path="/settings/users"   element={<ProtectedRoute><PermissionRoute path="/settings/users"><Users /></PermissionRoute></ProtectedRoute>} />
        <Route path="/settings/users/:id/edit" element={<ProtectedRoute><PermissionRoute path="/settings/users/:id/edit"><EditUser /></PermissionRoute></ProtectedRoute>} />
        <Route path="/profile"          element={<ProtectedRoute><PermissionRoute path="/profile"><Profile /></PermissionRoute></ProtectedRoute>} />

        {/* Reports - NEEDS PROTECTION */}
        <Route path="/reports/samples" element={<ProtectedRoute><PermissionRoute path="/reports/samples"><SampleReport/></PermissionRoute></ProtectedRoute>}/>
        <Route path="/reports/sales"         element={<ProtectedRoute><PermissionRoute path="/reports/sales"><SalesSummary /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/top-products"  element={<ProtectedRoute><PermissionRoute path="/reports/top-products"><TopProducts /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/vat"           element={<ProtectedRoute><PermissionRoute path="/reports/vat"><VatReport /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/staff"         element={<ProtectedRoute><PermissionRoute path="/reports/staff"><StaffPerformance /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/outstanding"   element={<ProtectedRoute><PermissionRoute path="/reports/outstanding"><Outstanding /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/stock-levels"  element={<ProtectedRoute><PermissionRoute path="/reports/stock-levels"><StockLevels /></PermissionRoute></ProtectedRoute>} />
        <Route path="/reports/client-statement" element={<ProtectedRoute><PermissionRoute path="/reports/client-statement"><ClientStatement /></PermissionRoute></ProtectedRoute>} />

        <Route path="/notifications" element={<ProtectedRoute><PermissionRoute path="/notifications"><Notifications /></PermissionRoute></ProtectedRoute>} />


        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
};

export default App;
