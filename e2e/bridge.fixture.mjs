// Test-only Vite alias. Production builds import the real @forge/bridge.
export const view = {
  getContext: async () => ({extension:{issue:{key:'LB-1'}}}),
  theme: { enable: async () => {} },
};
export const requestJira = path => fetch(path);
