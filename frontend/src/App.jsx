import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';

import PublicLayout from './layouts/PublicLayout';
import JoinerLayout from './layouts/JoinerLayout';

import LandingPage from './features/public/LandingPage';
import LoginPage from './features/auth/LoginPage';
import RegisterPage from './features/auth/RegisterPage';
import ResetPasswordPage from './features/auth/ResetPasswordPage';

import JoinerHomePage from './features/joiner/JoinerHomePage';
import ProfilePage from './features/joiner/ProfilePage';
import ComingSoonPage from './features/joiner/ComingSoonPage';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Editorial Website */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          {/* Protected Joiner App */}
          <Route
            path="/app"
            element={
              <ProtectedRoute>
                <JoinerLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<JoinerHomePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route
              path="discover"
              element={
                <ComingSoonPage
                  title="Discover Communities"
                  phase="Coming in Phase 4"
                  description="Filter communities by your city, preferred language, category, and gender eligibility."
                />
              }
            />
            <Route
              path="communities"
              element={
                <ComingSoonPage
                  title="My Communities"
                  phase="Coming in Phase 4"
                  description="Manage the communities you have joined (up to 6 on the free plan) and the ones you created (up to 4)."
                />
              }
            />
            <Route
              path="messages"
              element={
                <ComingSoonPage
                  title="Private Messages"
                  phase="Coming in Phase 6"
                  description="Real-time WebSocket conversations unlocked once a help request is accepted."
                />
              }
            />
            <Route
              path="help-requests"
              element={
                <ComingSoonPage
                  title="Help Requests"
                  phase="Coming in Phase 6"
                  description="Send and review consent-based help requests from fellow community members."
                />
              }
            />
            <Route
              path="notifications"
              element={
                <ComingSoonPage
                  title="Notifications"
                  phase="Coming in Phase 6"
                  description="Live alerts for join approvals, replies, and help requests."
                />
              }
            />
            <Route
              path="saved"
              element={
                <ComingSoonPage
                  title="Saved Posts"
                  phase="Coming in Phase 5"
                  description="Bookmark useful local guides, housing tips, and answers."
                />
              }
            />
            <Route
              path="settings"
              element={
                <ComingSoonPage
                  title="Account Settings"
                  phase="Coming in Phase 7 & 8"
                  description="Manage account security, blocked users, and subscription entitlements."
                />
              }
            />
          </Route>

          {/* Catch-all */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}