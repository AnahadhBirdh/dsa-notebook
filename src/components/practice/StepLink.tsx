import { Link } from 'react-router';
import { findStep } from '../../lib/practice/steps';

/** A lesson step as a link: "Class 1 › Count Factors Optimization". */
export function StepLink({ stepKey }: { stepKey: string }) {
  const found = findStep(stepKey);
  if (!found) return null;
  return (
    <Link className="pr-steplink" to={`/lesson/${found.lesson.id}/${found.number}`}>
      Class {found.lesson.classNumber} › {found.step.title}
    </Link>
  );
}
