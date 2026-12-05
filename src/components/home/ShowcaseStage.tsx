// The animation area of showcase scenes 2–5 (520 × 300, the same box as the tray).
import type { ShowcaseScene } from '../../lib/showcase';

export function ShowcaseStage({ scene, beat, reduced }: { scene: ShowcaseScene; beat: number; reduced: boolean }) {
  void reduced;
  return <svg className="home-tray__svg showcase__svg" viewBox="0 0 520 300" role="img" aria-label={`${scene.tab}, beat ${beat + 1} of ${scene.beats}`} />;
}
