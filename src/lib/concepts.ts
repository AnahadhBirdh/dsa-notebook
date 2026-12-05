// The theory pages (src/concepts/*.md, docs/LEARN_MODE.md "Theory pages"), read once.
import { parseConcept, type ConceptPage } from './conceptMarkdown';

const raw = import.meta.glob<string>('../concepts/*.md', { eager: true, query: '?raw', import: 'default' });

const pages = new Map<string, ConceptPage>(
  Object.entries(raw).map(([path, text]) => {
    const page = parseConcept(text);
    return [page.meta.id || (path.split('/').pop() ?? '').replace(/\.md$/, ''), page];
  }),
);

export const conceptPage = (id: string): ConceptPage | null => pages.get(id) ?? null;
export const allConcepts = (): ConceptPage[] => [...pages.values()];
