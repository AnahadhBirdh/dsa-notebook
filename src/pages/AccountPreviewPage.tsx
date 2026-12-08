import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import profile from '../account-preview/Main.dc.html?raw';
import leaderboard from '../account-preview/Leaderboard.dc.html?raw';
import classmate from '../account-preview/Classmate.dc.html?raw';
import states from '../account-preview/States.dc.html?raw';
import runtime from '../account-preview/render.js?raw';
import { useTheme } from '../lib/theme';
import '../styles/account-preview.css';

const screens = {
  '/account-preview/profile': { title: 'My profile', source: profile },
  '/account-preview/leaderboard': { title: 'Leaderboard', source: leaderboard },
  '/u/meera': { title: 'Classmate profile', source: classmate },
  '/account-preview': { title: 'Sign-in, menu and account states', source: states },
};

export type PreviewRoute = keyof typeof screens;
const nightColors: Record<string, string> = {
  '#F5F3EE': '#1C1928',
  '#E5E1D8': '#514962',
  '#ECE8DF': '#514962',
  '#1E1B2E': '#F4F0FD',
  '#3B3850': '#E0D8F0',
  '#565B73': '#CBC1DF',
  '#7A7F96': '#C3B8DA',
  '#EFEDFB': '#352B50',
  '#EFEDF8': '#352B50',
};

function buildPreview(source: string, night: boolean) {
  const hook = /<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/;
  const logic = source.match(hook)?.[1] ?? '';
  const markup = source
    .replace(/<script src="\.\/support\.js"><\/script>/, '')
    .replace(/<header\b[\s\S]*?<\/header>/, '')
    .replace(hook, '');
  const responsive = `<meta name="viewport" content="width=device-width, initial-scale=1"><style>
    x-dc{display:flow-root;overflow-wrap:anywhere}
    button:focus-visible,a:focus-visible,input:focus-visible{outline:3px solid #8d80fa;outline-offset:2px}
    @media(max-width:600px){main{padding-left:14px!important;padding-right:14px!important}
    section{max-width:100%;box-sizing:border-box}
    .ruled{background-image:none!important}}
  </style>`;
  const themed = night ? markup
    .replace(/(background(?:-color)?\s*:\s*)#(?:ffffff|fff)\b/gi, '$1#292538')
    .replace(/#[\da-f]{6}\b|#[\da-f]{3}\b/gi, (color) => nightColors[color.toUpperCase()] ?? color) : markup;
  return themed
    .replace('</head>', responsive + '</head>')
    .replace('</body>', `<script>${runtime.replace('const component = new Component();', () => logic + '\nconst component = new Component();')}</script></body>`);
}

export default function AccountPreviewPage({ route }: { route: PreviewRoute }) {
  const navigate = useNavigate();
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(600);
  const theme = useTheme();
  const screen = screens[route];
  const srcDoc = useMemo(() => buildPreview(screen.source, theme === 'night'), [screen, theme]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow || !event.data) return;
      const { type, route: next, height: measured } = event.data;
      if (type === 'account-preview:height' && typeof measured === 'number' && Number.isFinite(measured)) {
        setHeight(Math.min(12000, Math.max(280, measured)));
      }
      if (type === 'account-preview:navigate' && typeof next === 'string' && Object.hasOwn(screens, next)) {
        navigate(next);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [navigate]);

  return (
    <section className="account-preview" aria-label={screen.title}>
      <div className="account-preview__notice">
        <span>Design preview · Sample data. Edits are temporary. Sign-in is disabled.</span>
        <nav aria-label="Account previews">
          {Object.entries(screens).map(([path, item]) => (
            <Link key={path} to={path} aria-current={path === route ? 'page' : undefined}>{item.title}</Link>
          ))}
        </nav>
      </div>
      <iframe ref={frame} title={screen.title} srcDoc={srcDoc} sandbox="allow-scripts" style={{ height }} />
    </section>
  );
}
