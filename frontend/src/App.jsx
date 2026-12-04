import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import ImageBackground from "./components/ui/ImageBackground";
import { AuthProvider } from "./context/AuthContext";
import EventDetails from "./routes/organizer/EventDetails";
import OrganizerDashboard from "./routes/organizer/OrganizerDashboard";
import HomePage from "./routes/protected/HomePage";
import ProfilePage from "./routes/protected/ProfilePage";
import EventGalleryPage from "./routes/public/EventGalleryPage";
import JoinEventPage from "./routes/public/JoinEventPage";
import LoginPage from "./routes/public/LoginPage";
import RequestAccessPage from "./routes/public/RequestAccessPage";
import SignupPage from "./routes/public/SignupPage";
import SuperAdminDashboard from "./routes/superadmin/SuperAdminDashboard";
import { ProtectedRoute, RoleGuard, SuperAdminGuard } from "./utils/roleGuards";
import "./App.css";

export default function App() {
  return (
    <AuthProvider>
      <ImageBackground>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/join" element={<JoinEventPage />} />
            <Route path="/join/:code" element={<JoinEventPage />} />
            <Route path="/request-access" element={<RequestAccessPage />} />

            {/* Protected Attendee Routes */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/events/:id/gallery"
              element={
                <ProtectedRoute>
                  <EventGalleryPage />
                </ProtectedRoute>
              }
            />

            {/* Organizer Routes */}
            <Route
              path="/organizer"
              element={
                <RoleGuard allowedRoles={["organizer", "super_admin"]}>
                  <OrganizerDashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/organizer/events/:id"
              element={
                <RoleGuard allowedRoles={["organizer", "super_admin"]}>
                  <EventDetails />
                </RoleGuard>
              }
            />

            {/* Super Admin Routes */}
            <Route
              path="/super-admin"
              element={
                <SuperAdminGuard>
                  <SuperAdminDashboard />
                </SuperAdminGuard>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ImageBackground>
    </AuthProvider>
  );
}

