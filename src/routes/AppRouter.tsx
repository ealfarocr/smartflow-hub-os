import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { MainLayout } from '@/components/layout/MainLayout'

// Auth & Guards (mantener livianos e inmediatos para primer render)
import { LoginView } from '@/modules/auth/LoginView'
import { PinAccessView } from '@/modules/auth/PinAccessView'
import { AuthLoadingGate } from '@/components/guards/AuthLoadingGate'
import { ProtectedRoute } from '@/components/guards/ProtectedRoute'
import { TenantResolvedGuard } from '@/components/guards/TenantResolvedGuard'
import { RoleGuard } from '@/components/guards/RoleGuard'
import { LandingRedirect } from '@/components/guards/LandingRedirect'
import { FeatureGuard } from '@/components/guards/FeatureGuard'
import { ToolGuard } from '@/components/guards/ToolGuard'
import { SuperAdminGuard } from '@/components/guards/SuperAdminGuard'
import { useAuthStore } from '@/stores/authStore'

// Code-splitting por rutas (reduce drásticamente el bundle inicial en /login, /acceso y /checkout)
const DashboardPageView = lazy(() => import('@/modules/dashboard/DashboardPageView').then((m) => ({ default: m.DashboardPageView })))
const ConversationsPageView = lazy(() => import('@/modules/conversations/ConversationsPageView').then((m) => ({ default: m.ConversationsPageView })))
const CRMPageView = lazy(() => import('@/modules/crm/CRMPageView').then((m) => ({ default: m.CRMPageView })))
const PackagesListView = lazy(() => import('@/modules/packages/PackagesListView').then((m) => ({ default: m.PackagesListView })))
const QuotesListView = lazy(() => import('@/modules/quotes/QuotesListView').then((m) => ({ default: m.QuotesListView })))
const CatalogPageView = lazy(() => import('@/modules/catalog/CatalogPageView').then((m) => ({ default: m.CatalogPageView })))
const AgendaPageView = lazy(() => import('@/modules/agenda/AgendaPageView').then((m) => ({ default: m.AgendaPageView })))
const UsersManagementView = lazy(() => import('@/modules/users/UsersManagementView').then((m) => ({ default: m.UsersManagementView })))
const SettingsView = lazy(() => import('@/modules/settings/SettingsView').then((m) => ({ default: m.SettingsView })))
const IntegrationsPlaceholderView = lazy(() => import('@/modules/integrations/IntegrationsPlaceholderView').then((m) => ({ default: m.IntegrationsPlaceholderView })))
const AIAgentView = lazy(() => import('@/modules/ai-agent/AIAgentView').then((m) => ({ default: m.AIAgentView })))
const MultiAgentView = lazy(() => import('@/modules/multi-agent/MultiAgentView').then((m) => ({ default: m.MultiAgentView })))
const QualityAuditorView = lazy(() => import('@/modules/auditor/QualityAuditorView').then((m) => ({ default: m.QualityAuditorView })))
const PaymentsView = lazy(() => import('@/modules/payments/PaymentsView').then((m) => ({ default: m.PaymentsView })))
const MarketplaceView = lazy(() => import('@/modules/marketplace/MarketplaceView').then((m) => ({ default: m.MarketplaceView })))
const SubscriptionView = lazy(() => import('@/modules/subscription/SubscriptionView').then((m) => ({ default: m.SubscriptionView })))
const TasksView = lazy(() => import('@/modules/tasks/TasksView').then((m) => ({ default: m.TasksView })))
const PublicPaymentView = lazy(() => import('@/modules/payments/PublicPaymentView').then((m) => ({ default: m.PublicPaymentView })))
const AdminMailView = lazy(() => import('@/modules/admin-mail/AdminMailView').then((m) => ({ default: m.AdminMailView })))
const AcademiaView = lazy(() => import('@/modules/academia/AcademiaView').then((m) => ({ default: m.AcademiaView })))
const PartnersView = lazy(() => import('@/modules/partners/PartnersView').then((m) => ({ default: m.PartnersView })))

const MyShiftView = lazy(() => import('@/modules/auth/MyShiftView').then((m) => ({ default: m.MyShiftView })))
const CheckoutView = lazy(() => import('@/modules/auth/CheckoutView').then((m) => ({ default: m.CheckoutView })))
const MagicOnboardingView = lazy(() => import('@/modules/auth/MagicOnboardingView').then((m) => ({ default: m.MagicOnboardingView })))
const TenantSwitcher = lazy(() => import('@/modules/auth/TenantSwitcher').then((m) => ({ default: m.TenantSwitcher })))
const AccessPendingView = lazy(() => import('@/modules/auth/AccessPendingView').then((m) => ({ default: m.AccessPendingView })))

const TenantsListView = lazy(() => import('@/modules/superadmin/TenantsListView').then((m) => ({ default: m.TenantsListView })))
const ToolsHubView = lazy(() => import('@/modules/superadmin/ToolsHubView').then((m) => ({ default: m.ToolsHubView })))
const MarketingView = lazy(() => import('@/modules/superadmin/MarketingView').then((m) => ({ default: m.MarketingView })))
const GlobalAgentView = lazy(() => import('@/modules/superadmin/GlobalAgentView').then((m) => ({ default: m.GlobalAgentView })))
const TenantEntryView = lazy(() => import('@/modules/superadmin/TenantEntryView').then((m) => ({ default: m.TenantEntryView })))

const RouteLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <Loader2 className="w-7 h-7 animate-spin text-[#1877F2]" />
  </div>
)

export const AppRouter = () => {
  const { initializeAuthListener } = useAuthStore();

  useEffect(() => {
    initializeAuthListener();
  }, [initializeAuthListener]);

  return (
    <BrowserRouter>
      <AuthLoadingGate>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            {/* Rutas Públicas / Accesos sin Tenant */}
            <Route path="/login" element={<LoginView />} />
            <Route path="/acceso" element={<PinAccessView />} />
            <Route path="/mi-turno" element={<ProtectedRoute><MyShiftView /></ProtectedRoute>} />
            <Route path="/checkout" element={<CheckoutView />} />
            <Route path="/onboarding" element={<ProtectedRoute><MagicOnboardingView /></ProtectedRoute>} />
            <Route path="/switch-tenant" element={<ProtectedRoute><TenantSwitcher /></ProtectedRoute>} />
            <Route path="/enter-tenant/:tenantId" element={<ProtectedRoute><TenantEntryView /></ProtectedRoute>} />
            <Route path="/access-pending" element={<ProtectedRoute><AccessPendingView /></ProtectedRoute>} />
            <Route path="/pay/:id" element={<PublicPaymentView />} />

            {/* Rutas Principales Protegidas a nivel Auth y Tenant */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <TenantResolvedGuard>
                    <MainLayout />
                  </TenantResolvedGuard>
                </ProtectedRoute>
              }
            >
              <Route index element={<LandingRedirect />} />
              <Route path="dashboard" element={<DashboardPageView />} />
              <Route element={<ToolGuard tool="conversaciones" />}>
                <Route path="conversaciones" element={<ConversationsPageView />} />
              </Route>

              {/* Super Admin Routes Integrated in MainLayout */}
              <Route element={<SuperAdminGuard children={<Outlet />} />}>
                <Route path="super-admin" element={<TenantsListView />} />
                <Route path="super-admin/tools" element={<ToolsHubView />} />
                <Route path="super-admin/agente-global" element={<GlobalAgentView />} />
                <Route path="super-admin/marketing" element={<MarketingView />} />
              </Route>

              {/* Rutas protegidas por Feature Flag (tenant) + ToolGuard (usuario) */}
              <Route element={<FeatureGuard feature="hasCrm" />}>
                <Route element={<ToolGuard tool="crm" />}>
                  <Route path="crm" element={<CRMPageView />} />
                </Route>
              </Route>
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route element={<FeatureGuard feature="hasQuotes" />}>
                  <Route element={<ToolGuard tool="cotizaciones" />}>
                    <Route path="cotizaciones" element={<QuotesListView />} />
                  </Route>
                </Route>
                <Route element={<FeatureGuard feature="hasCatalog" />}>
                  <Route element={<ToolGuard tool="catalogo" />}>
                    <Route path="catalogo" element={<CatalogPageView />} />
                  </Route>
                </Route>
                <Route path="paquetes" element={<PackagesListView />} />
              </Route>
              <Route element={<FeatureGuard feature="hasAgenda" />}>
                <Route element={<ToolGuard tool="agenda" />}>
                  <Route path="agenda" element={<AgendaPageView />} />
                </Route>
              </Route>
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route element={<FeatureGuard feature="hasAiAgent" />}>
                  <Route element={<ToolGuard tool="ai-agent" />}>
                    <Route path="ai-agent" element={<AIAgentView />} />
                  </Route>
                </Route>
                <Route element={<FeatureGuard feature="hasMultiAgentPanel" />}>
                  <Route element={<ToolGuard tool="multi-agent" />}>
                    <Route path="multi-agent" element={<MultiAgentView />} />
                  </Route>
                </Route>
                <Route element={<FeatureGuard feature="hasQualityAuditor" />}>
                  <Route element={<ToolGuard tool="auditoria" />}>
                    <Route path="auditoria" element={<QualityAuditorView />} />
                  </Route>
                </Route>
              </Route>
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route element={<FeatureGuard feature="hasPaymentLinks" />}>
                  <Route element={<ToolGuard tool="pagos" />}>
                    <Route path="pagos" element={<PaymentsView />} />
                  </Route>
                </Route>
              </Route>
              <Route path="tareas" element={<TasksView />} />
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route path="tienda" element={<MarketplaceView />} />
              </Route>
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route path="suscripcion" element={<SubscriptionView />} />
              </Route>
              <Route path="academia" element={<AcademiaView />} />
              <Route path="partners" element={<PartnersView />} />

              {/* Rutas Privilegiadas */}
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route path="admin-mail" element={<AdminMailView />} />
              </Route>
              <Route element={<RoleGuard allowedRoles={['Admin', 'Owner']} />}>
                <Route element={<ToolGuard tool="usuarios" />}>
                  <Route path="usuarios" element={<UsersManagementView />} />
                </Route>
                <Route element={<ToolGuard tool="configuracion" />}>
                  <Route path="configuracion" element={<SettingsView />} />
                </Route>
                <Route element={<FeatureGuard feature="hasIntegrations" />}>
                  <Route element={<ToolGuard tool="integraciones" />}>
                    <Route path="integraciones" element={<IntegrationsPlaceholderView />} />
                  </Route>
                </Route>
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </AuthLoadingGate>
    </BrowserRouter>
  )
}
