const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aihub', {
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  openDetachedWindow: (params) => ipcRenderer.invoke('window:openDetached', params),
  onWindowMaximized: (cb) => {
    const handler = (_e, isMax) => cb(isMax);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },
  onWindowBoundsChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('window:boundsChanged', handler);
    return () => ipcRenderer.removeListener('window:boundsChanged', handler);
  },
  onWebviewOpenSubpage: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('webview:open-subpage', handler);
    return () => ipcRenderer.removeListener('webview:open-subpage', handler);
  },
  onGoogleAuthDetected: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('webview:google-auth-detected', handler);
    return () => ipcRenderer.removeListener('webview:google-auth-detected', handler);
  },
  onMcpCommand: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('mcp:command', handler);
    return () => ipcRenderer.removeListener('mcp:command', handler);
  },
  onStateSynced: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on('state:synced', handler);
    return () => ipcRenderer.removeListener('state:synced', handler);
  },
  inspectFingerprints: () => ipcRenderer.invoke('fingerprint:inspectAll'),
  singboxStatus: () => ipcRenderer.invoke('singbox:status'),
  singboxStart: (params) => ipcRenderer.invoke('singbox:start', params),
  singboxStop: () => ipcRenderer.invoke('singbox:stop'),
  mcpStatus: () => ipcRenderer.invoke('mcp:status'),
  mcpStart: (params) => ipcRenderer.invoke('mcp:start', params),
  mcpStop: () => ipcRenderer.invoke('mcp:stop'),
  mcpRotateToken: (params) => ipcRenderer.invoke('mcp:rotateToken', params),
  mcpRevokeTokens: () => ipcRenderer.invoke('mcp:revokeTokens'),
  mcpSetPolicy: (patch) => ipcRenderer.invoke('mcp:setPolicy', patch),
  mcpGetAuditLogs: (params) => ipcRenderer.invoke('mcp:getAuditLogs', params),
  getMeta: () => ipcRenderer.invoke('app:getMeta'),
  loadState: () => ipcRenderer.invoke('storage:load'),
  saveState: (payload) => ipcRenderer.invoke('storage:save', payload),
  exportBackup: (payload) => ipcRenderer.invoke('storage:exportBackup', payload),
  importBackup: (params) => ipcRenderer.invoke('storage:importBackup', params),
  getDiagnostics: () => ipcRenderer.invoke('system:getDiagnostics'),
  exportDiagnostics: () => ipcRenderer.invoke('system:exportDiagnostics'),
  applyProxy: (params) => ipcRenderer.invoke('proxy:apply', params),
  detectLocalPorts: () => ipcRenderer.invoke('proxy:detectLocalPorts'),
  checkLocalProxyAlive: (params) => ipcRenderer.invoke('proxy:checkLocalProxyAlive', params),
  testAccountProxy: (params) => ipcRenderer.invoke('proxy:testAccount', params),
  checkIpPurity: (params) => ipcRenderer.invoke('purity:checkIp', params),
  scanVpnGate: (params) => ipcRenderer.invoke('vpngate:scan', params),
  exportVpnGateMihomo: (params) => ipcRenderer.invoke('vpngate:exportMihomo', params),
  radarGetStatus: () => ipcRenderer.invoke('radar:getStatus'),
  radarSaveConfig: (patch) => ipcRenderer.invoke('radar:saveConfig', patch),
  radarPickOvpnDir: () => ipcRenderer.invoke('radar:pickOvpnDir'),
  radarImportOvpnDir: (params) => ipcRenderer.invoke('radar:importOvpnDir', params),
  radarSyncRemote: (params) => ipcRenderer.invoke('radar:syncRemote', params),
  radarStartMihomo: (params) => ipcRenderer.invoke('radar:startMihomo', params),
  radarVerifyMappings: () => ipcRenderer.invoke('radar:verifyMappings'),
  radarStopMihomo: () => ipcRenderer.invoke('radar:stopMihomo'),
  radarPatrolNow: () => ipcRenderer.invoke('radar:patrolNow'),
  radarRefreshPool: (params) => ipcRenderer.invoke('radar:refreshPool', params),
  radarTogglePin: (params) => ipcRenderer.invoke('radar:togglePin', params),
  radarRemovePoolNode: (params) => ipcRenderer.invoke('radar:removePoolNode', params),
  clearAccountStorage: (params) => ipcRenderer.invoke('proxy:clearStorage', params),
  fetchSubscription: (params) => ipcRenderer.invoke('proxy:fetchSubscription', params),
  getCookies: (params) => ipcRenderer.invoke('cookie:get', params),
  setCookies: (params) => ipcRenderer.invoke('cookie:setMany', params),
  clearCookies: (params) => ipcRenderer.invoke('cookie:clear', params),
  scanSkills: (params) => ipcRenderer.invoke('skills:scan', params),
  saveSkill: (params) => ipcRenderer.invoke('skills:save', params),
  fetchGithubSkill: (params) => ipcRenderer.invoke('skills:fetchGithub', params),
  previewGithubSkill: (params) => ipcRenderer.invoke('skills:previewGithub', params),
  confirmGithubSkillImport: (params) => ipcRenderer.invoke('skills:confirmGithubImport', params),
  pickSkillDir: () => ipcRenderer.invoke('skills:pickDir'),
  detectApps: () => ipcRenderer.invoke('launcher:detectApps'),
  launchApp: (params) => ipcRenderer.invoke('launcher:launch', params),
  openPath: (targetPath) => ipcRenderer.invoke('system:openPath', targetPath),
  openExternal: (url) => ipcRenderer.invoke('system:openExternal', url),
  openInIsolatedChrome: (params) => ipcRenderer.invoke('account:openInIsolatedChrome', params),
  syncDockedChrome: (params) => ipcRenderer.invoke('account:syncDockedChrome', params),
  hideAllDockedChrome: () => ipcRenderer.invoke('account:hideAllDockedChrome'),
  closeDockedChrome: (params) => ipcRenderer.invoke('account:closeDockedChrome', params),
  protocolChat: (params) => ipcRenderer.invoke('ai:protocolChat', params),
  copyText: (text) => ipcRenderer.invoke('system:copyText', text),
  readClipboardText: () => ipcRenderer.invoke('system:readClipboardText'),
  fetchSiteMeta: (params) => ipcRenderer.invoke('system:fetchSiteMeta', params),
  captureWebview: (params) => ipcRenderer.invoke('webview:captureToClipboard', params),
  getSystemMemory: () => ipcRenderer.invoke('system:getMemory'),
  createDesktopShortcut: () => ipcRenderer.invoke('system:createDesktopShortcut'),
  translateText: (params) => ipcRenderer.invoke('system:translate', params),
  translateBatch: (params) => ipcRenderer.invoke('system:translateBatch', params),
  setAutoTranslateEnabled: (enabled) => ipcRenderer.invoke('system:setAutoTranslateEnabled', { enabled }),
  fetchAvatarDataUrl: (params) => ipcRenderer.invoke('account:fetchAvatarDataUrl', params),
  checkUpdate: () => ipcRenderer.invoke('app:checkUpdate'),
  downloadAndInstallUpdate: (params) => ipcRenderer.invoke('app:downloadAndInstallUpdate', params),
  cancelUpdateDownload: () => ipcRenderer.invoke('app:cancelUpdateDownload'),
  onIpAlert: (cb) => {
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on('network:ipAlert', fn);
    return () => ipcRenderer.removeListener('network:ipAlert', fn);
  },
  onUpdateProgress: (cb) => {
    const fn = (_e, payload) => cb(payload);
    ipcRenderer.on('app:updateProgress', fn);
    return () => ipcRenderer.removeListener('app:updateProgress', fn);
  }
});
