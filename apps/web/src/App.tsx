import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppShell } from '@/components/AppShell';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { AuthPage } from '@/features/auth/AuthPage';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { DecksPage } from '@/features/decks/DecksPage';
import { GroupsPage } from '@/features/groups/GroupsPage';
import { PomodoroPage } from '@/features/pomodoro/PomodoroPage';
import { PomodoroProvider } from '@/features/pomodoro/PomodoroProvider';
import { ReviewPage } from '@/features/reviews/ReviewPage';
import { StatsPage } from '@/features/stats/StatsPage';

const GroupDetailPage = lazy(() =>
  import('@/features/groups/GroupDetailPage').then((module) => ({
    default: module.GroupDetailPage,
  })),
);

function AppRoutes() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[var(--color-ink-muted)]">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <PomodoroProvider>
      <Suspense
        fallback={
          <div className="p-6 text-sm text-[var(--color-ink-muted)]">
            Loading page...
          </div>
        }
      >
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<Navigate to="/decks" replace />} />
            <Route path="/decks" element={<DecksPage />} />
            <Route path="/groups" element={<GroupsPage />} />
            <Route path="/groups/:groupId" element={<GroupDetailPage />} />
            <Route path="/groups/:groupId/quizzes/:quizId" element={<GroupDetailPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/pomodoro" element={<PomodoroPage />} />
            <Route path="/stats" element={<StatsPage />} />
          </Route>
        </Routes>
      </Suspense>
    </PomodoroProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
