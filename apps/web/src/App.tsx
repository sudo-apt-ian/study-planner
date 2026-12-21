import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AppShell } from '@/components/AppShell';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { AuthPage } from '@/features/auth/AuthPage';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { DecksPage } from '@/features/decks/DecksPage';
import { AdminPage } from '@/features/admin/AdminPage';
import { PomodoroProvider } from '@/features/pomodoro/PomodoroProvider';

const GroupDetailPage = lazy(() =>
  import('@/features/groups/GroupDetailPage').then((module) => ({
    default: module.GroupDetailPage,
  })),
);
const GroupsPage = lazy(() =>
  import('@/features/groups/GroupsPage').then((module) => ({
    default: module.GroupsPage,
  })),
);
const CramPageLazy = lazy(() =>
  import('@/features/cram/CramModePage').then((module) => ({
    default: module.CramModePage,
  })),
);
const ReviewPageLazy = lazy(() =>
  import('@/features/reviews/ReviewPage').then((module) => ({
    default: module.ReviewPage,
  })),
);
const PomodoroPageLazy = lazy(() =>
  import('@/features/pomodoro/PomodoroPage').then((module) => ({
    default: module.PomodoroPage,
  })),
);
const StatsPageLazy = lazy(() =>
  import('@/features/stats/StatsPage').then((module) => ({
    default: module.StatsPage,
  })),
);
const FeynmanPageLazy = lazy(() =>
  import('@/features/feynman/FeynmanPage').then((module) => ({
    default: module.FeynmanPage,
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
            <Route path="/review" element={<ReviewPageLazy />} />
            <Route path="/cram" element={<CramPageLazy />} />
            <Route path="/feynman" element={<FeynmanPageLazy />} />
            <Route path="/pomodoro" element={<PomodoroPageLazy />} />
            <Route path="/stats" element={<StatsPageLazy />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/auth" element={<Navigate to="/decks" replace />} />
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
