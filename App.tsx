
import React, { useCallback, useEffect, useState } from 'react';
import Home from './components/Home';
import Editor from './components/Editor';
import { getProjectIdFromPath, getProjectRouteById } from './services/storageService';

const App: React.FC = () => {
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return getProjectIdFromPath(window.location.pathname);
  });

  const handleOpenProject = useCallback((id: string) => {
    const nextPath = getProjectRouteById(id);
    if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
      window.history.pushState({ projectId: id }, '', nextPath);
    }
    setCurrentProjectId(id);
  }, []);

  const handleBackToHome = useCallback(() => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setCurrentProjectId(null);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const syncFromLocation = () => {
      const resolvedProjectId = getProjectIdFromPath(window.location.pathname);
      if (!resolvedProjectId && window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }
      setCurrentProjectId(resolvedProjectId);
    };

    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  return (
    <>
      {!currentProjectId && <Home onOpenProject={handleOpenProject} />}
      {currentProjectId && (
        <Editor projectId={currentProjectId} onBack={handleBackToHome} />
      )}
    </>
  );
};

export default App;
