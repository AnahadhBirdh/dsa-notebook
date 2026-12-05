// Steps with code: the code panel and the Variables panel, kept right under the animation (the
// lesson "stage"), so the highlighted line, the Variables and the narration are seen together.
//   desktop / tablet  code (about 60%) and Variables (about 40%) side by side
//   phone             a 5-line code window around the highlighted line ("Show full code"), and the
//                     Variables as a row of chips under it
import { useCodeHighlight } from '../../lib/codeHighlight';
import type { CodeBlock as CodeBlockData } from '../../types/lesson';
import { CodeBlock } from './CodeBlock';
import { VariablesPanel } from './VariablesPanel';
import { usePlayerState } from '../../lib/playerBus';

export function CodeDock({ code, playgroundPath = null, withVariables = true }: { code: CodeBlockData; playgroundPath?: string | null; withVariables?: boolean }) {
  const { line, variables: vars } = useCodeHighlight();
  // UI v2.1: in the lane the Variables live in the step column's state panel instead
  const variables = withVariables ? vars : null;
  const running = usePlayerState()?.playing === true;
  return (
    <div className={`code-dock${variables ? ' has-vars' : ''}`}>
      <CodeBlock code={code} highlightLine={line} collapsible running={running} playgroundPath={playgroundPath} />
      {variables && <VariablesPanel rows={variables} />}
    </div>
  );
}
