import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from './components/layout/AppShell';
import { HomePage } from './pages/HomePage';
import { LessonPage } from './pages/LessonPage';
import { NotFound } from './pages/NotFound';

// Dev-only diagram gallery: import.meta.env.DEV is false in `npm run build`, so this page
// (and the later/ lesson data it reads) is left out of the production site entirely.
const DevDiagramsPage = import.meta.env.DEV ? lazy(() => import('./pages/DevDiagramsPage')) : null;

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        <Route path="lesson/:lessonId/:stepNumber" element={<LessonPage />} />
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
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
