// A one-time flag: the next lesson page opens with its map card open ("Press M anywhere").
export const OPEN_MAP_KEY = 'dsa-notebook:open-map';

export function takeOpenMapFlag(): boolean {
  try {
    const on = sessionStorage.getItem(OPEN_MAP_KEY) === '1';
    sessionStorage.removeItem(OPEN_MAP_KEY);
    return on;
  } catch {
    return false;
  }
}
