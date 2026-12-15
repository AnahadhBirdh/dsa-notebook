// The course roadmap is the first module-map diagram in the Class 0 lesson, or its `roadmap` field
// (the notes' page 5 map, kept there since the overview chapter is not a lesson chapter). Never hard-coded.
import type { Lesson, ModuleMapDiagram } from '../types/lesson';

export interface Roadmap {
  diagram: ModuleMapDiagram;
  classNumber: number;
  page: number;
}

export function findRoadmap(lessons: Lesson[]): Roadmap | null {
  const intro = lessons.find((lesson) => lesson.classNumber === 0);
  if (!intro) return null;
  for (const section of intro.sections) {
    for (const step of section.steps) {
      if (step.diagram.type === 'module-map') {
        return { diagram: step.diagram, classNumber: intro.classNumber, page: step.source.page };
      }
    }
  }
  if (intro.roadmap) return { diagram: intro.roadmap.diagram, classNumber: intro.classNumber, page: intro.roadmap.page };
  return null;
}
