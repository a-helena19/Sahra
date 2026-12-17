import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { HomeScreen } from './HomeScreen';
import { UpdatePrompt } from '../pwa/UpdatePrompt';
import { PlayersScreen } from '../features/players/PlayersScreen';
import { ScoresScreen } from '../features/scores/ScoresScreen';
import { SettingsScreen } from '../features/settings/SettingsScreen';
import { DemoScreen } from '../features/demo/DemoScreen';
import { ImpostorScreen } from '../features/impostor/ImpostorScreen';
import { MafiaScreen } from '../features/mafia/MafiaScreen';
import { HeadsUpScreen } from '../features/headsup/HeadsUpScreen';
import { FeudScreen } from '../features/feud/FeudScreen';
import { useGameStore } from './gameStore';

/** iOS relaunches an installed PWA at its start URL: jump straight back into a running game. */
function ResumeOnLaunch() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  useEffect(() => {
    const active = useGameStore.getState().active;
    if (active && pathname === '/') navigate(active.route, { replace: true });
    // Only on first mount (= app launch).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export function App() {
  return (
    <HashRouter>
      <ResumeOnLaunch />
      <Routes>
        <Route path="/" element={<HomeScreen />} />
        <Route path="/players" element={<PlayersScreen />} />
        <Route path="/scores" element={<ScoresScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/demo" element={<DemoScreen />} />
        <Route path="/impostor" element={<ImpostorScreen />} />
        <Route path="/mafia" element={<MafiaScreen />} />
        <Route path="/headsup" element={<HeadsUpScreen />} />
        <Route path="/feud" element={<FeudScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdatePrompt />
    </HashRouter>
  );
}
