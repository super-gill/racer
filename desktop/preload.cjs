/** What the game's page can ask of the desktop app: its saves, bringing over a browser career, and quitting. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('podRacerDesktop', {
  load: () => ipcRenderer.sendSync('saves:load'),
  // Waits for the file, so a race settled as the window closes is still kept.
  save: (key, value) => ipcRenderer.sendSync('saves:save', key, value),
  transfer: () => ipcRenderer.invoke('saves:transfer'),
  quit: () => ipcRenderer.send('quit'),
});
