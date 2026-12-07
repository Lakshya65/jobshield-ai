import { lazy, Suspense } from 'react'
import { Toaster } from 'react-hot-toast'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppLayout, { FullPageLoader, ProtectedRoute } from './components/AppLayout'
import { AuthProvider } from './context/AuthContext'
import { ForgotPassword, Login, Register, ResetPassword } from './pages/Auth'
import InfoPage, { NotFound } from './pages/InfoPage'
import Landing from './pages/Landing'

const Admin = lazy(() => import('./pages/Admin'))
const Community = lazy(() => import('./pages/Community'))
const Companies = lazy(() => import('./pages/Companies'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const History = lazy(() => import('./pages/History'))
const JobBoards = lazy(() => import('./pages/JobBoards'))
const Jobs = lazy(() => import('./pages/Jobs'))
const Notifications = lazy(() => import('./pages/Notifications'))
const OfferLetter = lazy(() => import('./pages/OfferLetter'))
const ReportPage = lazy(() => import('./pages/ReportPage'))
const Scanner = lazy(() => import('./pages/Scanner'))
const Settings = lazy(() => import('./pages/Settings'))

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense fallback={<FullPageLoader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/about" element={<InfoPage page="about" />} />
          <Route path="/contact" element={<InfoPage page="contact" />} />
          <Route path="/privacy" element={<InfoPage page="privacy" />} />
          <Route path="/terms" element={<InfoPage page="terms" />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/scan" element={<Scanner />} />
              <Route path="/reports/:id" element={<ReportPage />} />
              <Route path="/history" element={<History />} />
              <Route path="/jobs" element={<Jobs />} />
              <Route path="/job-boards" element={<JobBoards />} />
              <Route path="/offer-letter" element={<OfferLetter />} />
              <Route path="/companies" element={<Companies />} />
              <Route path="/community" element={<Community />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/profile" element={<Navigate to="/settings" replace />} />
              <Route element={<ProtectedRoute admin />}>
                <Route path="/admin" element={<Admin />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Route>
        </Routes>
        </Suspense>
      </BrowserRouter>
      <Toaster
        position="top-center"
        toastOptions={{
          style: { background: 'rgba(255,255,255,.92)', color: '#1d1d1f', backdropFilter: 'saturate(180%) blur(20px)', boxShadow: '0 10px 40px rgba(0,0,0,.14)', borderRadius: 14, fontSize: 14, padding: '10px 14px' },
          success: { iconTheme: { primary: '#34C759', secondary: '#fff' } },
          error: { iconTheme: { primary: '#FF3B30', secondary: '#fff' } },
        }}
      />
    </AuthProvider>
  )
}
