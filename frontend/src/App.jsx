import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';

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
import SavedPostsPage from './features/joiner/SavedPostsPage';
import ProfilePage from './features/joiner/ProfilePage';
import ComingSoonPage from './features/joiner/ComingSoonPage';

import CreatorOverviewPage from './features/creator/CreatorOverviewPage';
import CreateCommunityPage from './features/creator/CreateCommunityPage';
import ManageCommunityPage from './features/creator/ManageCommunityPage';
import CreatorDiscussionsPage from './features/creator/CreatorDiscussionsPage';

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
            <Route path="saved" element={<SavedPostsPage />} />
            <Route path="profile" element={<ProfilePage />} />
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
            <Route
              path="reports"
              element={
                <ComingSoonPage
                  title="Community Moderation Queue"
                  phase="Coming in Phase 7"
                  description="Review community-level content reports within your moderator permissions."
                />
              }
            />
            <Route
              path="analytics"
              element={
                <ComingSoonPage
                  title="Community Growth Analytics"
                  phase="Coming in Phase 9"
                  description="Track member growth, active contributors, and engagement trends with Pandas & NumPy."
                />
              }
            />
            <Route
              path="subscription"
              element={
                <ComingSoonPage
                  title="Creator & Joiner Subscriptions"
                  phase="Coming in Phase 8"
                  description="Expand beyond your 4 created and 6 joined community slots."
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