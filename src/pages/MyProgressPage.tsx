// #/practice/progress: My Progress (PROMPTS-PART33.md, Phases 121–122). Opening it syncs GFG and
// LeetCode (at most once every 10 minutes). Progress lives only in this browser.
import { useEffect } from 'react';
import { Link } from 'react-router';
import { ProgressSettings } from '../components/progress/ProgressSettings';
import { runSync } from '../progress/sync';

export default function MyProgressPage() {
  useEffect(() => {
    void runSync();
  }, []);
  return (
    <div className="page pp">
      <p className="ps-back">
        <Link to="/practice/problems">← Problem sheet</Link>
      </p>
      <h1 className="ps-h1">My Progress</h1>
      <ProgressSettings />
    </div>
  );
}
