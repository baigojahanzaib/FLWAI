
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { getProjects, createProject, deleteProject, ProjectMetadata, renameProject, resolveStoredMediaUrl } from '../services/storageService';
import BrandLogo from './BrandLogo';
import SettingsModal from './SettingsModal';

interface HomeProps {
  onOpenProject: (id: string) => void;
}

const Home: React.FC<HomeProps> = ({ onOpenProject }) => {
  const [projects, setProjects] = useState<ProjectMetadata[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const thumbnailObjectUrlsRef = useRef<string[]>([]);

  const releaseThumbnailObjectUrls = useCallback(() => {
    thumbnailObjectUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
    thumbnailObjectUrlsRef.current = [];
  }, []);

  const refreshProjects = useCallback(async () => {
    releaseThumbnailObjectUrls();
    const rawProjects = getProjects();
    const resolvedProjects = await Promise.all(
      rawProjects.map(async project => {
        if (!project.thumbnail) return project;
        const resolved = await resolveStoredMediaUrl(project.thumbnail);
        if (resolved.objectUrl) thumbnailObjectUrlsRef.current.push(resolved.objectUrl);
        return {
          ...project,
          thumbnail: resolved.url || project.thumbnail,
        };
      })
    );
    setProjects(resolvedProjects);
  }, [releaseThumbnailObjectUrls]);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = () => setActiveMenuId(null);
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    void refreshProjects();
    return () => releaseThumbnailObjectUrls();
  }, [refreshProjects, releaseThumbnailObjectUrls]);

  const handleCreate = () => {
    const id = createProject();
    onOpenProject(id);
  };

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this project?')) {
      deleteProject(id);
      void refreshProjects();
    }
  };

  const startRenaming = (e: React.MouseEvent, project: ProjectMetadata) => {
    e.stopPropagation();
    setEditingId(project.id);
    setEditName(project.name);
    setActiveMenuId(null);
  };

  const saveRename = () => {
    if (editingId && editName.trim()) {
      renameProject(editingId, editName);
      void refreshProjects();
    }
    setEditingId(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') saveRename();
  };

  const toggleMenu = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setActiveMenuId(activeMenuId === id ? null : id);
  };

  return (
    <div className="min-h-screen bg-black text-white font-sans p-8 md:p-12 overflow-y-auto">
      <div className="max-w-7xl mx-auto space-y-10 animate-in fade-in duration-500">

        {/* Header */}
        <div className="flex items-center justify-between sticky top-0 z-50 bg-black/80 backdrop-blur-md py-4 -my-4">
          <div className="flex items-center justify-start gap-1">
            <BrandLogo
              className="h-10 md:h-11 w-[75px] shrink-0"
              imageClassName="h-full w-auto object-contain object-left"
              fallbackClassName="text-2xl font-bold tracking-tighter"
            />
            <div className="h-6 w-px bg-white/10 ml-0.5 mr-1"></div>
            <h1 className="text-lg font-medium text-white/60 tracking-tight">Projects</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSettings(true)}
              className="p-2.5 text-white/60 hover:text-white rounded-full hover:bg-white/10 transition-colors"
              title="Settings"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
            </button>
            <button
              onClick={handleCreate}
              className="group relative inline-flex items-center justify-center px-5 py-2.5 bg-white text-black rounded-full font-medium text-sm transition-transform hover:scale-105 active:scale-95 shadow-lg shadow-white/5"
            >
              <span className="mr-2">New Canvas</span>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            </button>
          </div>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12">

          {/* Create New Card */}
          <div onClick={handleCreate} className="group cursor-pointer">
            <div className="aspect-[16/10] w-full rounded-2xl border border-dashed border-white/10 hover:border-white/30 bg-white/5 hover:bg-white/10 transition-all flex flex-col items-center justify-center gap-3 text-white/30 hover:text-white mb-4">
              <div className="w-12 h-12 rounded-full bg-white/5 group-hover:bg-white/10 flex items-center justify-center transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              </div>
              <span className="text-sm font-medium">Create New</span>
            </div>
          </div>

          {projects.map(project => (
            <div
              key={project.id}
              onClick={() => onOpenProject(project.id)}
              className="group flex flex-col cursor-pointer"
            >
              {/* Thumbnail Card */}
              <div className="aspect-[16/10] w-full rounded-2xl bg-[#121212] border border-white/5 group-hover:border-accent/30 relative overflow-hidden transition-all hover:shadow-2xl hover:shadow-black/50 mb-4">
                {project.thumbnail ? (
                  <div className="absolute inset-0 bg-contain bg-center bg-no-repeat opacity-80 group-hover:opacity-100 transition-opacity" style={{ backgroundImage: `url(${project.thumbnail})`, backgroundColor: '#000' }}></div>
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent flex items-center justify-center">
                    <div className="opacity-20 text-4xl font-bold text-white/20 select-none">FLW</div>
                  </div>
                )}

                {/* Hover Overlay */}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />

                {/* Three Dots Menu Button */}
                <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => toggleMenu(e, project.id)}
                    className={`p-1.5 rounded-full hover:bg-black/50 text-white backdrop-blur-md transition-colors ${activeMenuId === project.id ? 'bg-black/50 opacity-100' : ''}`}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" /></svg>
                  </button>
                </div>

                {/* Menu Dropdown */}
                {activeMenuId === project.id && (
                  <div className="absolute top-10 right-3 w-32 bg-[#1e1e1e] border border-white/10 rounded-lg shadow-xl py-1 z-20 animate-in fade-in zoom-in-95 duration-100">
                    <button
                      onClick={(e) => startRenaming(e, project)}
                      className="w-full text-left px-4 py-2 text-xs text-white hover:bg-white/10 flex items-center gap-2"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                      Rename
                    </button>
                    <button
                      onClick={(e) => handleDelete(e, project.id)}
                      className="w-full text-left px-4 py-2 text-xs text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      Delete
                    </button>
                  </div>
                )}
              </div>

              {/* Details Below Card */}
              <div className="flex items-start justify-between px-1">
                <div className="flex-1 min-w-0 mr-2">
                  {editingId === project.id ? (
                    <input
                      autoFocus
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onBlur={saveRename}
                      onKeyDown={handleKeyDown}
                      onClick={(e) => e.stopPropagation()}
                      className="w-full bg-transparent text-white font-medium text-base outline-none border-b border-accent pb-0.5"
                    />
                  ) : (
                    <div className="flex items-center gap-2 group/title">
                      <h3 className="text-base font-medium text-gray-200 truncate group-hover:text-white transition-colors">
                        {project.name}
                      </h3>
                      <span className="text-[10px] font-mono uppercase tracking-wide px-2 py-0.5 rounded-full bg-white/5 text-white/40 border border-white/10">
                        {project.code}
                      </span>
                      <button
                        onClick={(e) => startRenaming(e, project)}
                        className="opacity-0 group-hover/title:opacity-100 text-white/20 hover:text-white transition-opacity"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                      </button>
                    </div>
                  )}
                  <p className="text-xs text-gray-500 mt-1">
                    Edited {new Date(project.updatedAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {showSettings && <SettingsModal onClose={() => setShowSettings(false)} />}
    </div>
  );
};

export default Home;
