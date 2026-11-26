import { contextBridge, ipcRenderer } from 'electron';

const on = (ch: string, cb: (...a: any[]) => void) => { const h = (_: unknown, ...a: any[]) => cb(...a); ipcRenderer.on(ch, h); return () => ipcRenderer.removeListener(ch, h); };

contextBridge.exposeInMainWorld('hub', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: (patch: Record<string, unknown>) => ipcRenderer.invoke('config:set', patch),
  systemInfo: () => ipcRenderer.invoke('system:info'),
  appInfo: () => ipcRenderer.invoke('app:info'),
  chooseFolder: () => ipcRenderer.invoke('dialog:folder'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  notify: (title: string, body: string) => ipcRenderer.invoke('notify', title, body),
  saveFile: (name: string, data: ArrayBuffer) => ipcRenderer.invoke('file:save', name, data),
  openFile: (filters: string[]) => ipcRenderer.invoke('file:open', filters),
  downloads: {
    list: () => ipcRenderer.invoke('dl:list'),
    add: (p: unknown) => ipcRenderer.invoke('dl:add', p),
    pause: (id: string) => ipcRenderer.invoke('dl:pause', id),
    resume: (id: string) => ipcRenderer.invoke('dl:resume', id),
    cancel: (id: string) => ipcRenderer.invoke('dl:cancel', id),
    retry: (id: string) => ipcRenderer.invoke('dl:retry', id),
    remove: (id: string) => ipcRenderer.invoke('dl:remove', id),
    clear: () => ipcRenderer.invoke('dl:clear'),
    showInFolder: (id: string) => ipcRenderer.invoke('dl:showInFolder', id),
    open: (id: string) => ipcRenderer.invoke('dl:open', id),
    onUpdate: (cb: (item: unknown) => void) => on('dl:update', cb),
    onCleared: (cb: () => void) => on('dl:cleared', cb)
  }
});
