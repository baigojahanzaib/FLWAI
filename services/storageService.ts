
import { NodeData, Connection, NodeVersion } from '../types';
import { v4 as uuidv4 } from 'uuid';

export interface ProjectMetadata {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
  nodeCount: number;
  thumbnail?: string;
}

export interface ProjectData {
  nodes: NodeData[];
  connections: Connection[];
  viewport: { x: number; y: number; zoom: number };
}

export interface ResolvedProjectData {
  data: ProjectData;
  objectUrls: string[];
}

export interface ProjectViewState {
  // View state is currently empty after chat removal
}

interface AssetRecord {
  id: string;
  projectId: string;
  blob: Blob;
  updatedAt: number;
}

const STORAGE_PREFIX = 'flw_project_';
const INDEX_KEY = 'flw_projects_index';
const VIEW_STATE_PREFIX = 'flw_project_view_';
const ASSET_DB_NAME = 'flw_assets_db';
const ASSET_STORE_NAME = 'assets';
const ASSET_REF_PREFIX = 'asset://';
const DEFAULT_PROJECT_NAME = 'Untitled Project';
const PROJECT_CODE_LENGTH = 6;
const PROJECT_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PROJECT_PATH_PATTERN = /^\/[a-z0-9-]+-([a-z0-9]{4,12})$/i;
const DEFAULT_PROJECT_VIEW_STATE: ProjectViewState = {};

let assetDbPromise: Promise<IDBDatabase> | null = null;
const mediaUrlAssetIdCache = new Map<string, string>();

const normalizeProjectName = (value?: string): string => {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed || DEFAULT_PROJECT_NAME;
};

const normalizeProjectCode = (value?: string): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!cleaned || cleaned.length < 4 || cleaned.length > 12) return undefined;
  return cleaned;
};

const generateProjectCode = (usedCodes: Set<string>): string => {
  let code = '';
  do {
    code = Array.from({ length: PROJECT_CODE_LENGTH }, () => {
      const randomIndex = Math.floor(Math.random() * PROJECT_CODE_CHARS.length);
      return PROJECT_CODE_CHARS[randomIndex];
    }).join('');
  } while (usedCodes.has(code.toLowerCase()));
  return code;
};

const normalizeProjectPathname = (pathname: string): string => {
  const [withoutQuery] = pathname.split('?');
  const [withoutHash] = withoutQuery.split('#');
  const trimmed = withoutHash.trim();
  if (!trimmed) return '/';
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, '') : withLeadingSlash;
};

export const projectNameToSlug = (name: string): string => {
  const normalizedName = normalizeProjectName(name).toLowerCase();
  const slug = normalizedName
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'untitled-project';
};

export const buildProjectPath = (project: Pick<ProjectMetadata, 'name' | 'code'>): string => {
  return `/${projectNameToSlug(project.name)}-${project.code.toLowerCase()}`;
};

const canUseIndexedDb = () => typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
const isAssetRef = (value?: string) => Boolean(value && value.startsWith(ASSET_REF_PREFIX));
const assetRefFromId = (id: string) => `${ASSET_REF_PREFIX}${id}`;
const assetIdFromRef = (value?: string): string | undefined => {
  if (!isAssetRef(value)) return undefined;
  return value!.slice(ASSET_REF_PREFIX.length);
};

const requestToPromise = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const transactionDone = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

const openAssetDb = async (): Promise<IDBDatabase | null> => {
  if (!canUseIndexedDb()) return null;

  if (!assetDbPromise) {
    assetDbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(ASSET_DB_NAME, 1);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(ASSET_STORE_NAME)) {
          const store = db.createObjectStore(ASSET_STORE_NAME, { keyPath: 'id' });
          store.createIndex('projectId', 'projectId', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  try {
    return await assetDbPromise;
  } catch (error) {
    console.warn('IndexedDB unavailable; media persistence will fallback to URL-only storage.', error);
    assetDbPromise = null;
    return null;
  }
};

const getProjectAssetIds = async (projectId: string): Promise<string[]> => {
  const db = await openAssetDb();
  if (!db) return [];

  const transaction = db.transaction(ASSET_STORE_NAME, 'readonly');
  const store = transaction.objectStore(ASSET_STORE_NAME);
  const index = store.index('projectId');
  const keys = await requestToPromise(index.getAllKeys(projectId));
  await transactionDone(transaction);
  return keys.map(key => String(key));
};

const putAssetBlob = async (projectId: string, blob: Blob, existingId?: string): Promise<string | undefined> => {
  const db = await openAssetDb();
  if (!db) return undefined;

  const id = existingId || uuidv4();
  const transaction = db.transaction(ASSET_STORE_NAME, 'readwrite');
  const store = transaction.objectStore(ASSET_STORE_NAME);

  store.put({
    id,
    projectId,
    blob,
    updatedAt: Date.now(),
  } as AssetRecord);

  await transactionDone(transaction);
  return id;
};

const getAssetBlob = async (id: string): Promise<Blob | null> => {
  const db = await openAssetDb();
  if (!db) return null;

  const transaction = db.transaction(ASSET_STORE_NAME, 'readonly');
  const store = transaction.objectStore(ASSET_STORE_NAME);
  const record = (await requestToPromise(store.get(id))) as AssetRecord | undefined;
  await transactionDone(transaction);
  return record?.blob || null;
};

const deleteAssetIds = async (assetIds: string[]) => {
  if (assetIds.length === 0) return;
  const db = await openAssetDb();
  if (!db) return;

  const transaction = db.transaction(ASSET_STORE_NAME, 'readwrite');
  const store = transaction.objectStore(ASSET_STORE_NAME);
  assetIds.forEach(id => store.delete(id));
  await transactionDone(transaction);
};

const deleteAllProjectAssets = async (projectId: string) => {
  const allAssetIds = await getProjectAssetIds(projectId);
  await deleteAssetIds(allAssetIds);
};

const collectAssetIdsFromData = (data: ProjectData): Set<string> => {
  const used = new Set<string>();

  data.nodes.forEach(node => {
    const nodeAssetId = node.contentAssetId || assetIdFromRef(node.contentUrl);
    if (nodeAssetId) used.add(nodeAssetId);
    const nodePreviewAssetId = assetIdFromRef(node.previewImageUrl);
    if (nodePreviewAssetId) used.add(nodePreviewAssetId);
    (node.history || []).forEach(version => {
      const versionAssetId = version.contentAssetId || assetIdFromRef(version.contentUrl);
      if (versionAssetId) used.add(versionAssetId);
      const versionPreviewAssetId = assetIdFromRef(version.previewImageUrl);
      if (versionPreviewAssetId) used.add(versionPreviewAssetId);
    });
  });

  return used;
};

const cleanupProjectAssets = async (projectId: string, usedAssetIds: Set<string>) => {
  try {
    const storedAssetIds = await getProjectAssetIds(projectId);
    const staleAssetIds = storedAssetIds.filter(id => !usedAssetIds.has(id));
    await deleteAssetIds(staleAssetIds);
  } catch (error) {
    console.warn('Failed to cleanup stale project assets.', error);
  }
};

const normalizeMediaUrlForStorage = async (
  projectId: string,
  contentUrl?: string,
  existingAssetId?: string
): Promise<{ contentUrl?: string; contentAssetId?: string }> => {
  if (!contentUrl) return { contentUrl: undefined, contentAssetId: undefined };

  if (isAssetRef(contentUrl)) {
    const currentAssetId = assetIdFromRef(contentUrl);
    if (currentAssetId) mediaUrlAssetIdCache.set(contentUrl, currentAssetId);
    return { contentUrl, contentAssetId: currentAssetId };
  }

  const cachedAssetId = mediaUrlAssetIdCache.get(contentUrl);
  if (cachedAssetId) {
    return { contentUrl: assetRefFromId(cachedAssetId), contentAssetId: cachedAssetId };
  }

  if (existingAssetId && (contentUrl.startsWith('blob:') || contentUrl.startsWith('data:'))) {
    mediaUrlAssetIdCache.set(contentUrl, existingAssetId);
    return { contentUrl: assetRefFromId(existingAssetId), contentAssetId: existingAssetId };
  }

  try {
    const response = await fetch(contentUrl);
    const blob = await response.blob();
    const assetId = await putAssetBlob(projectId, blob, existingAssetId);
    if (assetId) {
      mediaUrlAssetIdCache.set(contentUrl, assetId);
      return {
        contentUrl: assetRefFromId(assetId),
        contentAssetId: assetId,
      };
    }
  } catch (error) {
    console.warn('Failed to persist media asset, storing URL fallback only.', error);
  }

  return { contentUrl, contentAssetId: existingAssetId };
};

const normalizeVersionForStorage = async (
  projectId: string,
  version: NodeVersion
): Promise<NodeVersion> => {
  const normalized = await normalizeMediaUrlForStorage(projectId, version.contentUrl, version.contentAssetId);
  const normalizedPreview = await normalizeMediaUrlForStorage(projectId, version.previewImageUrl);
  return {
    ...version,
    contentUrl: normalized.contentUrl || version.contentUrl,
    contentAssetId: normalized.contentAssetId,
    previewImageUrl: normalizedPreview.contentUrl || version.previewImageUrl,
  };
};

const normalizeNodeForStorage = async (projectId: string, node: NodeData): Promise<NodeData> => {
  const normalized = await normalizeMediaUrlForStorage(projectId, node.contentUrl, node.contentAssetId);
  const normalizedPreview = await normalizeMediaUrlForStorage(projectId, node.previewImageUrl);
  const normalizedHistory = await Promise.all((node.history || []).map(v => normalizeVersionForStorage(projectId, v)));

  return {
    ...node,
    contentUrl: normalized.contentUrl || node.contentUrl,
    contentAssetId: normalized.contentAssetId,
    previewImageUrl: normalizedPreview.contentUrl || node.previewImageUrl,
    history: normalizedHistory,
  };
};

export const resolveStoredMediaUrl = async (
  value?: string
): Promise<{ url?: string; objectUrl?: string }> => {
  if (!value) return { url: undefined, objectUrl: undefined };
  if (!isAssetRef(value)) return { url: value, objectUrl: undefined };

  const assetId = assetIdFromRef(value);
  if (!assetId) return { url: undefined, objectUrl: undefined };

  try {
    const blob = await getAssetBlob(assetId);
    if (!blob) return { url: undefined, objectUrl: undefined };
    const objectUrl = URL.createObjectURL(blob);
    return { url: objectUrl, objectUrl };
  } catch (error) {
    console.warn('Failed to resolve stored media asset.', error);
    return { url: undefined, objectUrl: undefined };
  }
};

const parseProjectIndex = (): { projects: ProjectMetadata[]; migrated: boolean } => {
  const index = localStorage.getItem(INDEX_KEY);
  if (!index) return { projects: [], migrated: false };

  const parsed = JSON.parse(index);
  if (!Array.isArray(parsed)) return { projects: [], migrated: true };

  let migrated = false;
  const usedCodes = new Set<string>();

  const projects = parsed
    .map((rawProject): ProjectMetadata | null => {
      if (!rawProject || typeof rawProject !== 'object') return null;
      if (typeof rawProject.id !== 'string' || !rawProject.id.trim()) return null;

      const nextName = normalizeProjectName((rawProject as Partial<ProjectMetadata>).name);
      if (nextName !== (rawProject as Partial<ProjectMetadata>).name) migrated = true;

      let nextCode = normalizeProjectCode((rawProject as Partial<ProjectMetadata>).code);
      if (!nextCode || usedCodes.has(nextCode.toLowerCase())) {
        nextCode = generateProjectCode(usedCodes);
        migrated = true;
      }
      usedCodes.add(nextCode.toLowerCase());

      const nextUpdatedAt =
        typeof (rawProject as Partial<ProjectMetadata>).updatedAt === 'number'
          ? (rawProject as Partial<ProjectMetadata>).updatedAt
          : Date.now();
      if (nextUpdatedAt !== (rawProject as Partial<ProjectMetadata>).updatedAt) migrated = true;

      const nextNodeCount =
        typeof (rawProject as Partial<ProjectMetadata>).nodeCount === 'number'
          ? (rawProject as Partial<ProjectMetadata>).nodeCount
          : 0;
      if (nextNodeCount !== (rawProject as Partial<ProjectMetadata>).nodeCount) migrated = true;

      const thumbnailValue = (rawProject as Partial<ProjectMetadata>).thumbnail;
      const nextThumbnail = typeof thumbnailValue === 'string' ? thumbnailValue : undefined;
      if (nextThumbnail !== thumbnailValue) migrated = true;

      return {
        id: rawProject.id,
        name: nextName,
        code: nextCode,
        updatedAt: nextUpdatedAt,
        nodeCount: nextNodeCount,
        thumbnail: nextThumbnail,
      };
    })
    .filter((project): project is ProjectMetadata => project !== null);

  return { projects, migrated };
};

export const getProjects = (): ProjectMetadata[] => {
  try {
    const { projects, migrated } = parseProjectIndex();
    if (migrated) {
      localStorage.setItem(INDEX_KEY, JSON.stringify(projects));
    }
    return projects;
  } catch (e) {
    console.error('Failed to load project index', e);
    return [];
  }
};

export const createProject = (): string => {
  const id = uuidv4();
  const projects = getProjects();
  const usedCodes = new Set(projects.map(project => project.code.toLowerCase()));
  const newProject: ProjectMetadata = {
    id,
    name: DEFAULT_PROJECT_NAME,
    code: generateProjectCode(usedCodes),
    updatedAt: Date.now(),
    nodeCount: 0,
  };

  localStorage.setItem(INDEX_KEY, JSON.stringify([newProject, ...projects]));

  const initialData: ProjectData = { nodes: [], connections: [], viewport: { x: 0, y: 0, zoom: 1 } };
  localStorage.setItem(`${STORAGE_PREFIX}${id}`, JSON.stringify(initialData));
  localStorage.setItem(`${VIEW_STATE_PREFIX}${id}`, JSON.stringify(DEFAULT_PROJECT_VIEW_STATE));

  return id;
};

export const getProjectViewState = (id: string): ProjectViewState => {
  try {
    const raw = localStorage.getItem(`${VIEW_STATE_PREFIX}${id}`);
    if (!raw) return { ...DEFAULT_PROJECT_VIEW_STATE };

    const parsed = JSON.parse(raw) as Partial<ProjectViewState>;
    return {};
  } catch (e) {
    console.error('Failed to load project view state', e);
    return { ...DEFAULT_PROJECT_VIEW_STATE };
  }
};

export const saveProjectViewState = (id: string, updates: Partial<ProjectViewState>) => {
  try {
    const existing = getProjectViewState(id);
    const next: ProjectViewState = {
      ...existing,
      ...updates,
    };
    localStorage.setItem(`${VIEW_STATE_PREFIX}${id}`, JSON.stringify(next));
  } catch (e) {
    console.error('Failed to save project view state', e);
  }
};

export const loadProjectData = (id: string): ProjectData | null => {
  try {
    const data = localStorage.getItem(`${STORAGE_PREFIX}${id}`);
    return data ? JSON.parse(data) : null;
  } catch (e) {
    console.error('Failed to load project data', e);
    return null;
  }
};

export const loadProjectDataResolved = async (id: string): Promise<ResolvedProjectData | null> => {
  const data = loadProjectData(id);
  if (!data) return null;

  const objectUrls: string[] = [];
  const nodes = await Promise.all(
    data.nodes.map(async node => {
      const resolvedContent = await resolveStoredMediaUrl(node.contentUrl);
      if (resolvedContent.objectUrl) objectUrls.push(resolvedContent.objectUrl);
      const resolvedPreview = await resolveStoredMediaUrl(node.previewImageUrl);
      if (resolvedPreview.objectUrl) objectUrls.push(resolvedPreview.objectUrl);

      const history = await Promise.all(
        (node.history || []).map(async version => {
          const resolvedVersion = await resolveStoredMediaUrl(version.contentUrl);
          if (resolvedVersion.objectUrl) objectUrls.push(resolvedVersion.objectUrl);
          const resolvedVersionPreview = await resolveStoredMediaUrl(version.previewImageUrl);
          if (resolvedVersionPreview.objectUrl) objectUrls.push(resolvedVersionPreview.objectUrl);
          return {
            ...version,
            contentUrl: resolvedVersion.url || version.contentUrl,
            contentAssetId: version.contentAssetId || assetIdFromRef(version.contentUrl),
            previewImageUrl: resolvedVersionPreview.url || version.previewImageUrl,
          };
        })
      );

      return {
        ...node,
        contentUrl: resolvedContent.url || node.contentUrl,
        contentAssetId: node.contentAssetId || assetIdFromRef(node.contentUrl),
        previewImageUrl: resolvedPreview.url || node.previewImageUrl,
        history,
      };
    })
  );

  return {
    data: {
      ...data,
      nodes,
    },
    objectUrls,
  };
};

export const getProjectMetadata = (id: string): ProjectMetadata | undefined => {
  return getProjects().find(p => p.id === id);
};

export const getProjectRouteById = (id: string): string => {
  const project = getProjectMetadata(id);
  if (!project) return '/';
  return buildProjectPath(project);
};

export const getProjectIdFromPath = (pathname: string): string | null => {
  const normalizedPath = normalizeProjectPathname(pathname);
  if (normalizedPath === '/') return null;
  const matchedPath = normalizedPath.match(PROJECT_PATH_PATTERN);
  if (!matchedPath) return null;

  const requestedCode = matchedPath[1].toLowerCase();
  const project = getProjects().find(item => item.code.toLowerCase() === requestedCode);
  return project?.id || null;
};

export const saveProjectData = async (id: string, data: ProjectData, thumbnailOverride?: string) => {
  try {
    const normalizedNodes = await Promise.all(data.nodes.map(node => normalizeNodeForStorage(id, node)));
    const normalizedData: ProjectData = {
      ...data,
      nodes: normalizedNodes,
    };

    localStorage.setItem(`${STORAGE_PREFIX}${id}`, JSON.stringify(normalizedData));

    const projects = getProjects();
    const projectIndex = projects.findIndex(p => p.id === id);
    const existingThumbnail = projectIndex >= 0 ? projects[projectIndex].thumbnail : undefined;

    let thumbnailFromCanvas: string | undefined;
    if (thumbnailOverride) {
      const normalizedThumbnail = await normalizeMediaUrlForStorage(id, thumbnailOverride);
      if (normalizedThumbnail.contentUrl && !normalizedThumbnail.contentUrl.startsWith('data:')) {
        thumbnailFromCanvas = normalizedThumbnail.contentUrl;
      }
    }

    const thumbnailNode = normalizedData.nodes.find(n => n.contentUrl);
    const thumbnailFromNode = thumbnailNode ? thumbnailNode.contentUrl : undefined;
    const thumbnail = thumbnailFromCanvas || thumbnailFromNode || existingThumbnail;

    if (projectIndex >= 0) {
      projects[projectIndex] = {
        ...projects[projectIndex],
        updatedAt: Date.now(),
        nodeCount: normalizedData.nodes.length,
        thumbnail,
      };
      localStorage.setItem(INDEX_KEY, JSON.stringify(projects));
    }

    const usedAssetIds = collectAssetIdsFromData(normalizedData);
    const thumbnailAssetId = assetIdFromRef(thumbnail);
    if (thumbnailAssetId) usedAssetIds.add(thumbnailAssetId);
    void cleanupProjectAssets(id, usedAssetIds);
  } catch (e) {
    console.error('Failed to save project', e);
  }
};

export const deleteProject = (id: string) => {
  const projects = getProjects().filter(p => p.id !== id);
  localStorage.setItem(INDEX_KEY, JSON.stringify(projects));
  localStorage.removeItem(`${STORAGE_PREFIX}${id}`);
  localStorage.removeItem(`${VIEW_STATE_PREFIX}${id}`);
  void deleteAllProjectAssets(id);
};

export const renameProject = (id: string, newName: string) => {
  const projects = getProjects();
  const project = projects.find(p => p.id === id);
  if (project) {
    project.name = normalizeProjectName(newName);
    project.updatedAt = Date.now();
    localStorage.setItem(INDEX_KEY, JSON.stringify(projects));
  }
};
