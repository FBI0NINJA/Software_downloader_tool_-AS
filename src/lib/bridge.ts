export interface DlItem {
  id: string; serverDownloadId: number | null; softwareId: number; name: string; version: string; url: string; fileName: string; dir: string; filePath: string;
  status: 'queued' | 'downloading' | 'paused' | 'verifying' | 'completed' | 'failed' | 'cancelled'; received: number; total: number | null; speed: number; eta: number | null;
  resumable: boolean; error?: string; hashOk?: boolean | null; createdAt: string; finishedAt?: string;
}
export interface HubConfig { serverUrl: string; downloadDir: string; maxConcurrent: number; speedLimitKBps: number; autoUpdateCheck: boolean; startWithWindows: boolean; notifications: boolean; language: 'en' | 'ar'; theme: 'dark' | 'light' | 'system'; apiBase: string; restartRequired?: boolean }
export interface Bridge {
  getConfig(): Promise<HubConfig>; setConfig(p: Partial<HubConfig>): Promise<HubConfig>;
  systemInfo(): Promise<{ windows: string; cpu: string; cores: number; ramGB: number; arch: string; freeStorageGB: number | null; build: number }>;
  appInfo(): Promise<{ name: string; version: string; electron: string; node: string; userData: string }>;
  chooseFolder(): Promise<string | null>; openExternal(url: string): Promise<void>; notify(t: string, b: string): Promise<void>;
  saveFile(name: string, data: ArrayBuffer): Promise<string | null>; openFile(exts: string[]): Promise<{ name: string; data: ArrayBuffer } | null>;
  downloads: {
    list(): Promise<DlItem[]>; add(p: { serverDownloadId: number; softwareId: number; name: string; version: string; url: string; sha256: string | null }): Promise<DlItem>;
    pause(id: string): Promise<void>; resume(id: string): Promise<void>; cancel(id: string): Promise<void>; retry(id: string): Promise<void>; remove(id: string): Promise<void>; clear(): Promise<void>;
    showInFolder(id: string): Promise<void>; open(id: string): Promise<boolean>;
    onUpdate(cb: (i: DlItem) => void): () => void; onCleared(cb: () => void): () => void;
  };
}
declare global { interface Window { hub?: Bridge } }

export const isDesktop = !!window.hub;
const LS = 'hub.browserConfig';
const read = (): HubConfig => ({ serverUrl: '', downloadDir: '', maxConcurrent: 3, speedLimitKBps: 0, autoUpdateCheck: true, startWithWindows: false, notifications: true, language: 'en', theme: 'dark', apiBase: '/api', ...JSON.parse(localStorage.getItem(LS) || '{}') });

/** Browser fallback so the UI can be developed/tested outside Electron. Downloads open the official link instead. */
const fallback: Bridge = {
  getConfig: async () => read(),
  setConfig: async (p) => { const c = { ...read(), ...p }; localStorage.setItem(LS, JSON.stringify(c)); return c; },
  systemInfo: async () => ({ windows: navigator.userAgent.includes('Windows NT 10') ? 'Windows 10/11' : navigator.platform, cpu: `${navigator.hardwareConcurrency} logical cores`, cores: navigator.hardwareConcurrency, ramGB: (navigator as any).deviceMemory ?? 0, arch: 'unknown', freeStorageGB: null, build: 0 }),
  appInfo: async () => ({ name: 'AHMED SOFTWARE HUB', version: '1.0.0 (web preview)', electron: '-', node: '-', userData: '-' }),
  chooseFolder: async () => null,
  openExternal: async (u) => { window.open(u, '_blank', 'noopener,noreferrer'); },
  notify: async () => {},
  saveFile: async (name, data) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = name; a.click(); return name; },
  openFile: async (exts) => new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = exts.map((e) => '.' + e).join(','); i.onchange = async () => { const f = i.files?.[0]; res(f ? { name: f.name, data: await f.arrayBuffer() } : null); }; i.click(); }),
  downloads: {
    list: async () => [], add: async (p) => { window.open(p.url, '_blank', 'noopener,noreferrer'); throw new Error('The in-app download manager is only available in the Windows desktop app. The link was opened in your browser.'); },
    pause: async () => {}, resume: async () => {}, cancel: async () => {}, retry: async () => {}, remove: async () => {}, clear: async () => {}, showInFolder: async () => {}, open: async () => false,
    onUpdate: () => () => {}, onCleared: () => () => {}
  }
};
export const hub: Bridge = window.hub ?? fallback;
