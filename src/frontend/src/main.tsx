import { InternetIdentityProvider } from "@caffeineai/core-infrastructure";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReactDOM from "react-dom/client";
import App from "./App";
import { ArchiveProvider } from "./contexts/ArchiveContext";
import { AuditProvider } from "./contexts/AuditContext";
import { AuthProvider } from "./contexts/AuthContext";
import { HRProvider } from "./contexts/HRContext";
import { TeamProvider } from "./contexts/TeamContext";
import { ProjectDetailProvider } from "./hooks/useProjectDetail";
import "./index.css";

BigInt.prototype.toJSON = function () {
  return this.toString();
};

declare global {
  interface BigInt {
    toJSON(): string;
  }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <InternetIdentityProvider>
      <AuthProvider>
        <AuditProvider>
          <ArchiveProvider>
            <TeamProvider>
              <HRProvider>
                <ProjectDetailProvider>
                  <App />
                </ProjectDetailProvider>
              </HRProvider>
            </TeamProvider>
          </ArchiveProvider>
        </AuditProvider>
      </AuthProvider>
    </InternetIdentityProvider>
  </QueryClientProvider>,
);
