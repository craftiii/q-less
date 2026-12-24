import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../services/supabase.js'
import { getSignInState, signOut } from '../services/authService.js'
import { rememberLogin } from '../utils/lastLogin.js'
import { homePath } from '../utils/accountMenu.js'
import { getProvider } from '../services/providerService.js'
import { getMyAccess } from '../services/accessService.js'
import { getMyCustomer } from '../services/customerService.js'
import { getMyStaffProfile } from '../services/staffService.js'
import { SupportStrip } from '../components/support/SupportStrip.jsx'
import { useAuthStore } from '../store/authStore.js'
import { useProviderStore } from '../store/providerStore.js'
import { Spinner } from '../components/ui/Spinner.jsx'

import WelcomePage from '../pages/WelcomePage.jsx'
import CheckInPage from '../pages/customer/CheckInPage.jsx'
import SalonLoadPage from '../pages/customer/SalonLoadPage.jsx'
import QueueStatusPage from '../pages/customer/QueueStatusPage.jsx'
import NotificationPage from '../pages/customer/NotificationPage.jsx'
import NearbyPage from '../pages/customer/NearbyPage.jsx'
import SalonsPage from '../pages/customer/SalonsPage.jsx'
import ScanPage from '../pages/customer/ScanPage.jsx'
import JoinPage from '../pages/customer/JoinPage.jsx'
import UpgradePage from '../pages/customer/UpgradePage.jsx'
import CustomerProfilePage from '../pages/customer/CustomerProfilePage.jsx'
import AdminPage from '../pages/admin/AdminPage.jsx'
import DashboardPage from '../pages/provider/DashboardPage.jsx'
import CatalogPage from '../pages/provider/CatalogPage.jsx'
import LibraryPage from '../pages/provider/LibraryPage.jsx'
import StaffPage from '../pages/provider/StaffPage.jsx'
import StaffMemberPage from '../pages/provider/StaffMemberPage.jsx'
import SettingsPage from '../pages/provider/SettingsPage.jsx'
import AppointmentsPage from '../pages/appointments/AppointmentsPage.jsx'
import StatsPage from '../pages/stats/StatsPage.jsx'
import LoginPage from '../pages/auth/LoginPage.jsx'
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage.jsx'
import ResetPasswordPage from '../pages/auth/ResetPasswordPage.jsx'
import SecondFactorPage from '../pages/auth/SecondFactorPage.jsx'
import OnboardingPage from '../pages/auth/OnboardingPage.jsx'
import AccountPage from '../pages/auth/AccountPage.jsx'
import StaffDashboardPage from '../pages/staff/StaffDashboardPage.jsx'
import StaffProfilePage from '../pages/staff/StaffProfilePage.jsx'
import StaffPasswordPage from '../pages/staff/StaffPasswordPage.jsx'
import ImprintPage from '../pages/legal/ImprintPage.jsx'
import PrivacyPage from '../pages/legal/PrivacyPage.jsx'

const NO_ACCESS = { platform_admin: false, support: null }

function AuthLoader({ children }) {
  const navigate = useNavigate()
  const { setUser, setRole, setStaffProfile, setAccess, setNeedsCode, setRecovery, setLoading, loading, needsCode } = useAuthStore()
  const { setProvider } = useProviderStore()

  useEffect(() => {
    async function init(session) {
      if (!session) {
        // Signed out: clear everything, the next person may use the same tablet
        setUser(null); setRole(null); setStaffProfile(null); setAccess(NO_ACCESS); setProvider(null)
        setNeedsCode(false); setRecovery(false)
        setLoading(false)
        return
      }

      // Different user: hold the routes until the role is known
      if (useAuthStore.getState().user?.id !== session.user.id) {
        setRole(null)
        // The sign-up form goes on by itself after creating the login
        if (window.location.pathname !== '/join') setLoading(true)
      }
      // Reads the stored session only. If that is broken, start over at the login
      const signIn = await getSignInState().catch(() => null)
      if (!signIn) { await signOut(); return }
      if (signIn.needsCode) { setNeedsCode(true); setLoading(false); return }
      if (useAuthStore.getState().needsCode) { setLoading(true); setNeedsCode(false) }
      if (signIn.method) rememberLogin(signIn.method)
      setUser(session.user)

      const access = await getMyAccess().catch(() => NO_ACCESS)
      const staffRow = await getMyStaffProfile().catch(() => null)
      setAccess(access)

      // Owner of a salon, or platform admin who is in a salon with a support code
      try {
        const provider = await getProvider(access.support?.provider_id ?? session.user.id)
        setProvider(provider)
        setStaffProfile(!access.support && staffRow?.provider_id === provider.id ? staffRow : null)
        setRole('admin')
        setLoading(false)
        return
      } catch { /* not an owner */ }

      if (staffRow) {
        if (staffRow.is_suspended) {
          await supabase.auth.signOut()
          navigate('/login?error=suspended', { replace: true })
          setLoading(false)
          return
        }
        setStaffProfile(staffRow)
        setRole('staff')
        setLoading(false)
        return
      }

      const role = access.platform_admin ? 'platform' : await getMyCustomer().catch(() => null) ? 'customer' : null
      if (role) setRole(role) // without one, homePath leads to the sign-up, which only asks for the name then
      setLoading(false)
    }

    supabase.auth.getSession().then(({ data: { session } }) => init(session))

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // Password or e-mail changed: same person, same role — reloading could restore a stale profile
      if (event === 'USER_UPDATED') { setUser(session.user); return }
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      init(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner size="lg" />
      </div>
    )
  }

  if (needsCode) return <SecondFactorPage />
  return children
}

/** Every page starts at the top */
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}


function RequireAdmin({ children }) {
  const { user, role, loading } = useAuthStore()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  if (role !== 'admin') return <Navigate to={homePath({ role })} replace />
  return <><SupportStrip />{children}</>
}

/** Staff members, and owners who serve customers themselves */
function RequireStaff({ children, allowStartPassword = false }) {
  const { user, role, loading, staffProfile } = useAuthStore()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  if (!staffProfile) return <Navigate to={homePath({ role })} replace />
  if (role === 'staff' && staffProfile.must_change_password && !allowStartPassword) return <Navigate to="/staff/password" replace />
  return children
}

function RequirePlatformAdmin({ children }) {
  const { user, role, loading, isPlatformAdmin } = useAuthStore()
  if (loading) return null
  if (!user) return <Navigate to="/login" replace />
  if (!isPlatformAdmin) return <Navigate to={homePath({ role })} replace />
  return children
}

function RequireLogin({ children }) {
  const { user, loading } = useAuthStore()
  if (loading) return null
  return user ? children : <Navigate to="/join" replace />
}

function RootRedirect() {
  const { user, role, isPlatformAdmin, support, loading } = useAuthStore()
  if (loading) return null
  return user ? <Navigate to={homePath({ role, isPlatformAdmin, support })} replace /> : <WelcomePage />
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* Always open: also while signing in, with an unconfirmed second factor or a start password */}
        <Route path="/impressum" element={<ImprintPage />} />
        <Route path="/datenschutz" element={<PrivacyPage />} />
        <Route path="*" element={<AppRoutes />} />
      </Routes>
    </BrowserRouter>
  )
}

function AppRoutes() {
  return (
    <AuthLoader>
      <Routes>
        {/* Customer — no auth */}
        <Route path="/check-in/:qrToken" element={<CheckInPage />} />
        <Route path="/salon/:qrToken" element={<SalonLoadPage />} />
        <Route path="/status/:customerToken" element={<QueueStatusPage />} />
        <Route path="/notify/:customerToken" element={<NotificationPage />} />

        <Route path="/nearby" element={<NearbyPage />} />
        <Route path="/scan" element={<ScanPage />} />
        <Route path="/salons" element={<RequireLogin><SalonsPage /></RequireLogin>} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/upgrade/:target" element={<RequireLogin><UpgradePage /></RequireLogin>} />
        <Route path="/me" element={<RequireLogin><CustomerProfilePage /></RequireLogin>} />

        {/* Platform admin */}
        <Route path="/admin" element={<RequirePlatformAdmin><AdminPage /></RequirePlatformAdmin>} />

        {/* Auth */}
        <Route path="/login" element={<LoginPage />} />
        {/* Old links: there is one sign-up for everyone now */}
        <Route path="/signup" element={<Navigate to="/join" replace />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/onboarding" element={<RequireLogin><OnboardingPage /></RequireLogin>} />

        {/* Admin */}
        <Route path="/provider" element={<RequireAdmin><DashboardPage /></RequireAdmin>} />
        <Route path="/provider/catalog" element={<RequireAdmin><CatalogPage /></RequireAdmin>} />
        <Route path="/provider/library" element={<RequireAdmin><LibraryPage /></RequireAdmin>} />
        <Route path="/provider/staff" element={<RequireAdmin><StaffPage /></RequireAdmin>} />
        <Route path="/provider/staff/:staffId" element={<RequireAdmin><StaffMemberPage /></RequireAdmin>} />
        <Route path="/provider/settings" element={<RequireAdmin><SettingsPage /></RequireAdmin>} />
        <Route path="/provider/appointments" element={<RequireAdmin><AppointmentsPage /></RequireAdmin>} />
        <Route path="/provider/stats" element={<RequireAdmin><StatsPage /></RequireAdmin>} />
        <Route path="/account" element={<RequireAdmin><AccountPage /></RequireAdmin>} />

        {/* Staff */}
        <Route path="/staff" element={<RequireStaff><StaffDashboardPage /></RequireStaff>} />
        <Route path="/staff/appointments" element={<RequireStaff><AppointmentsPage /></RequireStaff>} />
        <Route path="/staff/stats" element={<RequireStaff><StatsPage /></RequireStaff>} />
        <Route path="/staff/password" element={<RequireStaff allowStartPassword><StaffPasswordPage /></RequireStaff>} />
        <Route path="/staff/profile" element={<RequireStaff><StaffProfilePage /></RequireStaff>} />

        <Route path="/" element={<RootRedirect />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </AuthLoader>
  )
}
