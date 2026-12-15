import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import App from './App';
import { UserProvider } from './user/UserProvider';
import './styles/tokens.css';
import './styles/global.css';
import './styles/layout.css';
import './styles/home.css';
import './styles/lesson.css';
import './styles/diagrams.css';
import './styles/review.css';
import './styles/animated.css';
import './styles/assistant.css';
import './styles/playground.css';
import './styles/scenes.css';
import './styles/mynotes.css';
import './styles/growth.css';
import './styles/stage.css';
import './styles/practice.css';
import './styles/explain.css';
import './styles/shell.css';
import './styles/stage-v2.css';
import './styles/iso.css';
import './styles/v22.css';
import './styles/panel-v24.css';
import './styles/stage-v24.css';
import './styles/home-v22.css';
import './styles/showcase.css';
import './styles/home-v3.css';
import './styles/scene-kinds.css';
import './styles/lesson-v25.css';
import './styles/pages-v25.css';
import './styles/scene-array.css';
import './styles/progress.css';

// Part 29: the Learn / Revise switch is gone; its stored setting is cleared once
try {
  localStorage.removeItem('dsa-notebook:mode:v1');
} catch {
  /* storage blocked: nothing to clear */
}

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

createRoot(root).render(
  <StrictMode>
    <HashRouter>
      <UserProvider>
        <App />
      </UserProvider>
    </HashRouter>
  </StrictMode>,
);
