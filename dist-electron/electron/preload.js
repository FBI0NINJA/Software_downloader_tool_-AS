"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const on = (ch, cb) => { const h = (_, ...a) => cb(...a); electron_1.ipcRenderer.on(ch, h); return () => electron_1.ipcRenderer.removeListener(ch, h); };
electron_1.contextBridge.exposeInMainWorld('hub', {
    getConfig: () => electron_1.ipcRenderer.invoke('config:get'),
    setConfig: (patch) => electron_1.ipcRenderer.invoke('config:set', patch),
    systemInfo: () => electron_1.ipcRenderer.invoke('system:info'),
    appInfo: () => electron_1.ipcRenderer.invoke('app:info'),
    chooseFolder: () => electron_1.ipcRenderer.invoke('dialog:folder'),
    openExternal: (url) => electron_1.ipcRenderer.invoke('shell:openExternal', url),
    notify: (title, body) => electron_1.ipcRenderer.invoke('notify', title, body),
    saveFile: (name, data) => electron_1.ipcRenderer.invoke('file:save', name, data),
    openFile: (filters) => electron_1.ipcRenderer.invoke('file:open', filters),
    downloads: {
        list: () => electron_1.ipcRenderer.invoke('dl:list'),
        add: (p) => electron_1.ipcRenderer.invoke('dl:add', p),
        pause: (id) => electron_1.ipcRenderer.invoke('dl:pause', id),
        resume: (id) => electron_1.ipcRenderer.invoke('dl:resume', id),
        cancel: (id) => electron_1.ipcRenderer.invoke('dl:cancel', id),
        retry: (id) => electron_1.ipcRenderer.invoke('dl:retry', id),
        remove: (id) => electron_1.ipcRenderer.invoke('dl:remove', id),
        clear: () => electron_1.ipcRenderer.invoke('dl:clear'),
        showInFolder: (id) => electron_1.ipcRenderer.invoke('dl:showInFolder', id),
        open: (id) => electron_1.ipcRenderer.invoke('dl:open', id),
        onUpdate: (cb) => on('dl:update', cb),
        onCleared: (cb) => on('dl:cleared', cb)
    }
});
