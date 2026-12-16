// The last judge verdict per code question, in memory (for "Ask Notebook AI for a hint").
const last = new Map<string, string>();
export const setLastVerdict = (id: string, text: string) => last.set(id, text);
export const lastVerdict = (id: string) => last.get(id);
