// the pieces on your shelf, kept on this device
const K = 'pour-and-polish'; let d = { items: [] }; try { d = { ...d, ...JSON.parse(localStorage.getItem(K) || '{}') }; } catch { /* private window */ }
export const save = d; export const keep = () => { try { localStorage.setItem(K, JSON.stringify(d)); } catch { /* full or private */ } };
