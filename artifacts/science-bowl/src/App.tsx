import { type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isRefusal } from '@workspace/api-client-react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { PlayerProvider } from '@/lib/player';
import { Shell } from '@/components/shell';
import { applyTheme, getPrefs } from '@/lib/prefs';
import PlayPage from '@/pages/play';
import ArenaPage from '@/pages/arena';
import BankPage from '@/pages/bank';
import DailyPage from '@/pages/daily';
import AchievementsPage from '@/pages/achievements';
import CollectionPage from '@/pages/collection';
import PerformancePage from '@/pages/performance';
import SkillsPage from '@/pages/skills';
import SettingsPage from '@/pages/settings';
import VersionPage from '@/pages/version';
import TeamPage from '@/pages/team';
import MultiplayerPage from '@/pages/multiplayer';
import MultiplayerRoomPage from '@/pages/multiplayer-room';

applyTheme(getPrefs().theme);

const queryClient = new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: (n, e) => !isRefusal(e) && n < 3 } } });

function Router() {
  const [loc] = useLocation();
  if (loc.startsWith('/arena/')) {
    return (
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/arena/:matchId" component={ArenaPage} />
        </Switch>
      </RoutedErrorBoundary>
    );
  }
  if (loc.startsWith('/multiplayer/')) {
    return (
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/multiplayer/:code">{({ code }) => <MultiplayerRoomPage key={code} />}</Route>
        </Switch>
      </RoutedErrorBoundary>
    );
  }
  return (
    <Shell>
      <RoutedErrorBoundary>
        <Switch>
          <Route path="/" component={PlayPage} />
          <Route path="/bank" component={BankPage} />
          <Route path="/daily" component={DailyPage} />
          <Route path="/achievements" component={AchievementsPage} />
          <Route path="/collection" component={CollectionPage} />
          <Route path="/performance" component={PerformancePage} />
          <Route path="/skills" component={SkillsPage} />
          <Route path="/settings" component={SettingsPage} />
          <Route path="/version" component={VersionPage} />
          <Route path="/team" component={TeamPage} />
          <Route path="/multiplayer" component={MultiplayerPage} />
          <Route component={NotFound} />
        </Switch>
      </RoutedErrorBoundary>
    </Shell>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <PlayerProvider>
            <Router />
          </PlayerProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
