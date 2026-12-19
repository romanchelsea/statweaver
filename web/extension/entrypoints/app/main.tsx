import { createRoot } from 'react-dom/client';
import '@/app/globals.css';
import ActivityPage from '@/app/activity/page';
import MatchesPage from '@/app/matches/page';
import OverviewPage from '@/app/page';
import { Providers } from '@/app/providers';
import { usePathname } from '@/platform';

const ROUTES: Record<string, () => React.JSX.Element> = {
  '/': OverviewPage,
  '/matches': MatchesPage,
  '/activity': ActivityPage,
};

function App() {
  const Page = ROUTES[usePathname()] ?? OverviewPage;
  return <Page />;
}

createRoot(document.getElementById('root')!).render(
  <Providers>
    <App />
  </Providers>,
);
