import Navbar from "./components/Navbar";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import HackathonExplorer from "./pages/HackathonExplorer";
import Register from "./pages/Register";
import { OtpVerification } from "./pages/OtpVerification";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import Profile from "./pages/Profile";
import HackathonManagement from "./pages/HackathonManagement";
import CreateHackathon from "./pages/CreateHackathon";
import EditHackathon from "./pages/EditHackathon";
import HackathonDetails from "./pages/HackathonDetails";
import HackathonTeam from "./pages/HackathonTeam";
import Friends from "./pages/Friends";
import UserProfile from "./pages/UserProfile";
import AdminUsers from "./pages/AdminUsers";
import AdminUserEdit from "./pages/AdminUserEdit";
import { useQuery } from "@tanstack/react-query";
import { getMe } from "./api/auth";
import { useSocket } from "./hooks/useSocket";
import { usePresence } from "./hooks/usePresence";
import ForgotPassword from "@/pages/ForgotPassword";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import Footer from "./components/Footer";
import NotFound from "./pages/NotFound";

function App() {
  const { data: user } = useQuery({
    queryKey: ["me"],
    queryFn: getMe,
    retry: false,
  });

  const { isConnected, connectionError } = useSocket(user?.id);
  usePresence();
  return (
    <BrowserRouter>
      <div className="flex min-h-dvh flex-col">
        <Navbar />

        <main className="w-full flex-1">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route
              path="/hackathon-explorer"
              element={
                <ProtectedRoute>
                  <HackathonExplorer />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hackathons"
              element={
                <ProtectedRoute>
                  <HackathonManagement />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hackathons/new"
              element={
                <ProtectedRoute>
                  <CreateHackathon />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hackathons/:id"
              element={
                <ProtectedRoute>
                  <HackathonDetails />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hackathons/:id/team"
              element={
                <ProtectedRoute>
                  <HackathonTeam
                    isConnected={isConnected}
                    connectionError={connectionError}
                  />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hackathons/:id/edit"
              element={
                <ProtectedRoute>
                  <EditHackathon />
                </ProtectedRoute>
              }
            />
            <Route path="/register" element={<Register />} />
            <Route path="/verify-otp" element={<OtpVerification />} />
            <Route path="/login" element={<Login />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/friends"
              element={
                <ProtectedRoute>
                  <Friends
                    isConnected={isConnected}
                    connectionError={connectionError}
                  />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute requiredRole="ROLE_ADMIN">
                  <AdminUsers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users/:id/edit"
              element={
                <ProtectedRoute requiredRole="ROLE_ADMIN">
                  <AdminUserEdit />
                </ProtectedRoute>
              }
            />
            <Route
              path="/users/:id"
              element={
                <ProtectedRoute>
                  <UserProfile />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
