import { HashRouter, Route, Routes } from 'react-router-dom';
import { HomeScreen } from './HomeScreen';
import { UpdatePrompt } from '../pwa/UpdatePrompt';

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="*" element={<HomeScreen />} />
      </Routes>
      <UpdatePrompt />
    </HashRouter>
  );
}
