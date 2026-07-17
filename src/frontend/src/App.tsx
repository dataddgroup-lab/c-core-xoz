import { useAuth } from "@/contexts/AuthContext";
import { MasterDataProvider } from "@/contexts/MasterDataContext";
import { ModulesProvider } from "@/contexts/ModulesContext";
import LoginPage from "@/pages/LoginPage";
import { RouterProvider } from "@tanstack/react-router";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { router } from "./router";

function AppContent() {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated || !user) {
    return <LoginPage />;
  }

  return <RouterProvider router={router} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ModulesProvider>
        <MasterDataProvider>
          <AppContent />
        </MasterDataProvider>
      </ModulesProvider>
    </ErrorBoundary>
  );
}
