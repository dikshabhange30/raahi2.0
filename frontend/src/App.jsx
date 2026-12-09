import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './routes/ProtectedRoute';
import PlatformStaffRoute from './routes/PlatformStaffRoute';

import {
  TermsPage,
  PrivacyPage,
  RefundPolicyPage,
  GuidelinesPage,
  ContactPage,
} from './features/public/LegalPages';

import PublicLayout from './layouts/PublicLayout';
import JoinerLayout from './layouts/JoinerLayout';
import CreatorLayout from './layouts/CreatorLayout';

import LandingPage from './features/public/LandingPage';
import LoginPage from './features/auth/LoginPage';
import RegisterPage from './features/auth/RegisterPage';
import ResetPasswordPage from './features/auth/ResetPasswordPage';

import JoinerHomePage from './features/joiner/JoinerHomePage';
import DiscoverCommunitiesPage from './features/joiner/DiscoverCommunitiesPage';
import MyCommunitiesPage from './features/joiner/MyCommunitiesPage';
import CommunityDetailPage from './features/joiner/CommunityDetailPage';
import MessagesPage from './features/joiner/MessagesPage';
import HelpRequestsPage from './features/joiner/HelpRequestsPage';
import NotificationsPage from './features/joiner/NotificationsPage';
import SavedPostsPage from './features/joiner/SavedPostsPage';
import ProfilePage from './features/joiner/ProfilePage';
import SettingsPage from './features/joiner/SettingsPage';

import CreatorOverviewPage from './features/creator/CreatorOverviewPage';
import CreateCommunityPage from './features/creator/CreateCommunityPage';
import ManageCommunityPage from './features/creator/ManageCommunityPage';
import CreatorDiscussionsPage from './features/creator/CreatorDiscussionsPage';
import CreatorReportsPage from './features/creator/CreatorReportsPage';
import CreatorAnalyticsPage from './features/creator/CreatorAnalyticsPage';

import SubscriptionPage from './features/billing/SubscriptionPage';

// Lazy-loaded so ordinary users never download Platform Control code
const PlatformControlLayout = lazy(() =>
  import('./layouts/PlatformControlLayout')
);
const PlatformControlPage = lazy(() =>
  import('./features/platform/PlatformControlPage')
);

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Editorial Website */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/refund-policy" element={<RefundPolicyPage />} />
              <Route path="/guidelines" element={<GuidelinesPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            {/* Protected Joiner Workspace */}
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <JoinerLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<JoinerHomePage />} />
              <Route path="discover" element={<DiscoverCommunitiesPage />} />
              <Route path="communities" element={<MyCommunitiesPage />} />
              <Route
                path="communities/:communityId"
                element={<CommunityDetailPage />}
              />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="help-requests" element={<HelpRequestsPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="saved" element={<SavedPostsPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="subscription" element={<SubscriptionPage />} />
            </Route>

            {/* Protected Community Creator Workspace */}
            <Route
              path="/creator"
              element={
                <ProtectedRoute>
                  <CreatorLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<CreatorOverviewPage />} />
              <Route path="communities" element={<CreatorOverviewPage />} />
              <Route path="create" element={<CreateCommunityPage />} />
              <Route
                path="communities/:communityId"
                element={<ManageCommunityPage />}
              />
              <Route path="discussions" element={<CreatorDiscussionsPage />} />
              <Route path="reports" element={<CreatorReportsPage />} />
              <Route path="analytics" element={<CreatorAnalyticsPage />} />
              <Route path="subscription" element={<SubscriptionPage />} />
            </Route>

            {/* Strictly Isolated Platform Owner & Staff Control Center */}
            <Route
              path="/platform-control"
              element={
                <PlatformStaffRoute>
                  <Suspense
                    fallback={
                      <div className="min-h-screen bg-old-paper flex items-center justify-center">
                        <p className="font-display text-lg text-deep-jamun">
                          Loading Platform Control...
                        </p>
                      </div>
                    }
                  >
                    <PlatformControlLayout />
                  </Suspense>
                </PlatformStaffRoute>
              }
            >
              <Route index element={<PlatformControlPage />} />
            </Route>

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </SocketProvider>
    </AuthProvider>
  );
}