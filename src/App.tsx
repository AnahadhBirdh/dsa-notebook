import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { LessonPage } from './pages/LessonPage';
import { NotFound } from './pages/NotFound';

// Dev-only diagram gallery: import.meta.env.DEV is false in `npm run build`, so this page
// (and the later/ lesson data it reads) is left out of the production site entirely.
const DevDiagramsPage = import.meta.env.DEV ? lazy(() => import('./pages/DevDiagramsPage')) : null;
// The playground (code editor + interpreter) loads only when it is opened.
const PlaygroundPage = lazy(() => import('./pages/PlaygroundPage'));
const MyNotesPage = lazy(() => import('./pages/MyNotesPage'));
const PracticePage = lazy(() => import('./pages/PracticePage'));
const PracticeQuestionPage = lazy(() => import('./pages/PracticeQuestionPage'));
const ProblemSheetPage = lazy(() => import('./pages/ProblemSheetPage'));
const ClassmatePage = lazy(() => import('./pages/ClassmatePage'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const AccountPreviewPage = lazy(() => import('./pages/AccountPreviewPage'));
const accountPreviewRoutes = ['/account-preview/profile', '/account-preview/leaderboard', '/u/meera', '/account-preview'] as const;
const MyProgressPage = lazy(() => import('./pages/MyProgressPage'));
const ExplainPage = lazy(() => import('./pages/ExplainPage'));
const ConceptPage = lazy(() => import('./pages/ConceptPage'));
const ConceptsIndexPage = lazy(() => import('./pages/ConceptsIndexPage'));
const practiceLoading = <p className="pg-loading">Loading practice…</p>;
const playground = (
  <Suspense fallback={<p className="pg-loading">Loading the playground…</p>}>
    <PlaygroundPage />
  </Suspense>
);

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={new URLSearchParams(window.location.search).get('account') === '1'
          ? <Navigate replace to="/profile" />
          : <HomePage />} />
        <Route path="classmate" element={
          <Suspense fallback={<p className="pg-loading">Loading classmate…</p>}>
            <ClassmatePage />
          </Suspense>
        } />
        <Route path="leaderboard" element={
          <Suspense fallback={<p className="pg-loading">Loading the leaderboard…</p>}>
            <LeaderboardPage />
          </Suspense>
        } />
        <Route path="profile" element={
          <Suspense fallback={<p className="pg-loading">Loading your account…</p>}>
            <ProfilePage />
          </Suspense>
        } />
        <Route path="lesson/:lessonId/:stepNumber" element={<LessonPage />} />
        <Route path="playground" element={playground} />
        <Route
          path="my"
          element={
            <Suspense fallback={<p className="pg-loading">Loading your notes…</p>}>
              <MyNotesPage />
            </Suspense>
          }
        />
        <Route path="playground/:lessonId/:stepNumber" element={playground} />
        <Route
          path="practice"
          element={
            <Suspense fallback={practiceLoading}>
              <PracticePage />
            </Suspense>
          }
        />
        <Route
          path="practice/problems"
          element={
            <Suspense fallback={practiceLoading}>
              <ProblemSheetPage />
            </Suspense>
          }
        />
        <Route
          path="practice/progress"
          element={
            <Suspense fallback={practiceLoading}>
              <MyProgressPage />
            </Suspense>
          }
        />
        <Route
          path="practice/:id"
          element={
            <Suspense fallback={practiceLoading}>
              <PracticeQuestionPage />
            </Suspense>
          }
        />
        <Route
          path="explain"
          element={
            <Suspense fallback={<p className="pg-loading">Loading Explain my code…</p>}>
              <ExplainPage />
            </Suspense>
          }
        />
        {DevDiagramsPage && (
          <Route
            path="dev/diagrams"
            element={
              <Suspense fallback={null}>
                <DevDiagramsPage />
              </Suspense>
            }
          />
        )}
        <Route
          path="concept/:id"
          element={
            <Suspense fallback={<p className="page">Loading…</p>}>
              <ConceptPage />
            </Suspense>
          }
        />
        <Route
          path="concepts"
          element={
            <Suspense fallback={<p className="page">Loading…</p>}>
              <ConceptsIndexPage />
            </Suspense>
          }
        />
        {accountPreviewRoutes.map((path) => (
          <Route key={path} path={path} element={
            <Suspense fallback={<p className="pg-loading">Loading account preview…</p>}>
              <AccountPreviewPage route={path} />
            </Suspense>
          } />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
