import React, { useState, useEffect, useCallback } from 'react';
import Layout, { PageId, NAV_TABS } from './components/Layout';
import OverviewPage from './pages/OverviewPage';
import PcsPortalPage from './pages/PcsPortalPage';
import TasGatePage from './pages/TasGatePage';
import QueueKpiLabPage from './pages/QueueKpiLabPage';
import EvaluationPage from './pages/EvaluationPage';
import RoadmapQaPage from './pages/RoadmapQaPage';

const VALID_TABS = new Set<PageId>(NAV_TABS.map((t) => t.id));

function getTabFromHash(): PageId {
  try {
    const raw = window.location.hash.replace(/^#\/?/, '').trim() as PageId;
    if (VALID_TABS.has(raw)) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'overview';
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<PageId>(getTabFromHash);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(null);

  const handleSelectTab = useCallback((tab: PageId, containerId?: string) => {
    setActiveTab(tab);
    if (containerId) {
      setSelectedContainerId(containerId);
    }
    try {
      window.history.replaceState(null, '', `#${tab}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(getTabFromHash());
    };
    const onCustomNavigate = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: PageId; containerId?: string }>).detail;
      if (detail?.tab && VALID_TABS.has(detail.tab)) {
        handleSelectTab(detail.tab, detail.containerId);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('catlai:navigate', onCustomNavigate);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('catlai:navigate', onCustomNavigate);
    };
  }, [handleSelectTab]);

  const handleDemoReset = useCallback(() => {
    setRefreshTick((prev) => prev + 1);
  }, []);

  return (
    <Layout
      activeTab={activeTab}
      onSelectTab={(tab) => handleSelectTab(tab)}
      onDemoReset={handleDemoReset}
    >
      {activeTab === 'overview' && (
        <OverviewPage onNavigate={handleSelectTab} />
      )}
      {activeTab === 'pcs' && (
        <PcsPortalPage
          key={`pcs-${refreshTick}`}
          onNavigate={handleSelectTab}
          initialContainerId={selectedContainerId}
        />
      )}
      {activeTab === 'tas' && (
        <TasGatePage
          key={`tas-${refreshTick}`}
          onNavigate={handleSelectTab}
          initialContainerId={selectedContainerId}
        />
      )}
      {activeTab === 'queue-lab' && <QueueKpiLabPage key={`lab-${refreshTick}`} />}
      {activeTab === 'evaluation' && <EvaluationPage key={`eval-${refreshTick}`} />}
      {activeTab === 'roadmap-qa' && <RoadmapQaPage key={`qa-${refreshTick}`} />}
    </Layout>
  );
};

export default App;
