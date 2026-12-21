import { useCallback, useState } from 'react';
import Sidebar from './components/Sidebar';
import SettingsDialog from './components/ai/SettingsDialog';
import { loadAiSettings } from './lib/aiSettings';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  const [aiSettings, setAiSettings] = useState(loadAiSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  return (
    <div className="flex min-h-screen">
      <Sidebar onAskAi={() => setAiOpen(true)} onOpenSettings={openSettings} />
      <DashboardPage aiSettings={aiSettings} aiOpen={aiOpen} setAiOpen={setAiOpen} onOpenSettings={openSettings} />
      <SettingsDialog open={settingsOpen} settings={aiSettings} onClose={closeSettings} onSaved={setAiSettings} />
    </div>
  );
}
