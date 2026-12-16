// The words of the feature guide, in one place: the Guide page (/guide), the lesson tour and the
// ? marks on lesson pages all read from here, so they never say different things.

import { ASSISTANT_NAME } from '../config';

export interface GuideCard {
  /** Where it is, e.g. "lesson · left column". */
  where: string;
  title: string;
  text: string;
  /** Small labels drawn like the real buttons or values. */
  chips: string[];
}

export interface GuideSection {
  id: string;
  title: string;
  lead: string;
  /** The page this section is about. */
  open: { label: string; to: string };
  cards: GuideCard[];
}

export const LOOP = [
  { title: 'Read the notes', text: "Your mentor's lines, word for word." },
  { title: 'See it', text: 'An animation of what the computer does.' },
  { title: 'Change the numbers', text: 'Try your own N and watch the work grow.' },
  { title: 'Practise', text: 'Questions, then your batch problem sheet.' },
  { title: 'Track it', text: 'Streak, progress and your batch leaderboard.' },
];

export const SECTIONS: GuideSection[] = [
  {
    id: 'lessons', title: 'Lessons', open: { label: 'Open Lessons', to: '/' },
    lead: 'Each class of the notes as chapters of small steps. One step = one idea, read top to bottom: the notes, then the animation, then Next.',
    cards: [
      { where: 'class page', title: 'Class page', text: "A class's intro (Today's content, from the notes) and its chapters in order, each with Start, Continue or Review. ← Class N on a lesson, or M, opens it.", chips: ['Intro', 'Chapter 1', 'Continue →', 'M'] },
      { where: 'lesson · top bar', title: 'Chapter and step', text: 'The chapter you are reading, one dot per step (✓ seen), and Step 4 of 9. Click a dot to jump.', chips: ['Chapter 1', '✓ ✓ 3', 'Step 3 of 4'] },
      { where: 'lesson · 1 Read and understand', title: "Your mentor's notes", text: 'Each step starts from the notes, word for word, then the explanation in simple words, tips and common mistakes.', chips: ['From the notes', 'In simple words'] },
      { where: 'lesson · 2 Watch it run', title: 'The animation', text: 'What the computer really does, move by move. The KEY says what each shape means; counters underneath add up the work.', chips: ['KEY', 'TOTAL 16'] },
      { where: 'lesson · above the animation', title: 'Play, beats and steps', text: 'The animation waits for you: press Play. ‹ 2 / 21 › moves one beat: one small change the code makes. The sentence on the left says what just happened.', chips: ['▶ Play', '‹ 2 / 21 ›'] },
      { where: 'lesson · 2 Watch it run', title: 'Pop out: big view', text: 'The same animation, big, with Change the numbers on top and the Code and Variables beside it. Esc brings you back to the same moment.', chips: ['⤢ Pop out', 'Esc'] },
      { where: 'lesson · 1× button', title: 'Speed and Step by step', text: '0.5×, 1× or 2×. Step by step: Play moves one beat at a time, so you dry-run at your own pace. Code steps start in it.', chips: ['0.5×', '1×', '2×', 'Step by step'] },
      { where: 'lesson · 2 Watch it run', title: 'See it · Notes view', text: 'Some steps also have a 3D scene. See it shows the scene, Notes view the drawing from the notes; switch any time.', chips: ['See it', 'Notes view'] },
      { where: 'lesson · on top of the animation', title: 'Change the numbers', text: 'Type a value or use − / +. The animation, counters and Variables re-run with your numbers. Back to the notes resets.', chips: ['N = − 4 +', 'Back to the notes'] },
      { where: 'lesson · under the animation', title: 'Variables', text: 'Every variable and what it means, updated beat by beat. The box below shows the check the loop is making.', chips: ['i = 4', 'j <= 3 ✓'] },
      { where: 'lesson · before the animation', title: 'Guess first', text: 'Some steps ask you to predict before you watch. Answer, or Show me the answer; the step remembers.', chips: ['Quick check'] },
      { where: 'lesson · under the code', title: 'Try it: edit & run', text: "Opens this step's code in the Playground with the same inputs, so you can change anything.", chips: ['Try it →'] },
      { where: 'lesson · end of the page', title: 'Next and Finish', text: "Next goes on; on a chapter's last step it goes to the next chapter. The last step of a class offers what comes next: practise this class, open its problem sheet, or start the next class.", chips: ['Practise', 'Sheet', 'Next class'] },
    ],
  },
  {
    id: 'practice', title: 'Practice', open: { label: 'Open Practice', to: '/practice' },
    lead: 'Check you understood, then solve the real problems from your batch sheet.',
    cards: [
      { where: 'practice', title: 'Questions per class', text: 'Pick a class and a level. Hints come one at a time; Show the solution when stuck; Learn it again jumps to the step.', chips: ['easy', 'medium', 'hard'] },
      { where: 'practice · problem sheet', title: 'Problem sheet', text: 'Your batch sheet, Prev Sem and This Sem, class by class: classwork and homework with links to GeeksforGeeks and LeetCode.', chips: ['CW', 'HW', 'GFG', 'LeetCode'] },
      { where: 'practice · my progress', title: 'My Progress', text: 'Solved by level, streak, a heatmap of your days and recent solves. Export or import to move devices.', chips: ['streak', 'heatmap'] },
      { where: 'profile · usernames', title: 'Solved problems tick themselves', text: 'Add your GFG and LeetCode usernames once; problems you solve there are found and ticked on the sheet.', chips: ['gfg.username', 'leetcode.username'] },
    ],
  },
  {
    id: 'playground', title: 'Playground', open: { label: 'Open Playground', to: '/playground' },
    lead: 'Run any code: from a lesson or your own. It draws the run and tells you how fast it is.',
    cards: [
      { where: 'playground · top', title: 'Load code', text: 'Load code from a lesson, or paste your own. Choose C or C++. Reset to the notes’ code brings the lesson’s version back.', chips: ['Load code ▾', 'C', 'C++'] },
      { where: 'playground · under the code', title: 'Inputs and Run', text: 'Pick the function and its inputs (quick buttons for 10, 10³, 10⁵), then ▶ Run. Output, Errors and Warnings sit under the code.', chips: ['N = 10³', '▶ Run'] },
      { where: 'playground · middle', title: 'Watch your run', text: 'Your code drawn as a scene, beat by beat, with its Variables on the right, the same way the lessons do it.', chips: ['Variables'] },
      { where: 'playground · right', title: 'Complexity', text: 'Time and space as O(…), with the iterations it really ran at N = 10, 100, 1000. How we know shows the reasons.', chips: ['O(N²)', 'O(1)'] },
      { where: 'playground · right', title: 'Explain, line by line, share', text: `Explain my code asks ${ASSISTANT_NAME} about it; Line by line walks through each line; Share link sends your code to a friend.`, chips: ['Explain my code', 'Share link'] },
    ],
  },
  {
    id: 'theory', title: 'Theory, My Notes and help', open: { label: 'Open Theory', to: '/concepts' },
    lead: 'Read the reasoning, keep what matters, and ask when stuck.',
    cards: [
      { where: 'theory', title: 'Theory', text: 'Short reads per topic, with small try-it widgets and links to the lesson steps that show the idea.', chips: ['6 min read', 'Try it'] },
      { where: 'my notes', title: 'My Notes', text: 'Your notes, bookmarked steps (★ on any step), a review queue and highlights. Kept on this device; export a backup.', chips: ['★', 'Review', 'Shift + N'] },
      { where: 'top bar · /', title: `Ask ${ASSISTANT_NAME}`, text: 'Ask about the step you are on. It knows the step and its code. Uses free Gemini; your own key stays in your browser.', chips: ['/'] },
      { where: 'top bar · moon', title: 'Night mode', text: 'The moon button switches to the dark theme. Every page, animation and code view follows it.', chips: ['☾'] },
    ],
  },
  {
    id: 'account', title: 'Account and Leaderboard', open: { label: 'Open Profile', to: '/profile' },
    lead: 'Optional: sign in to keep your progress on every device and see your batch.',
    cards: [
      { where: 'profile', title: 'Sign in with Google', text: 'Your progress is backed up and follows you to any device. What this browser already has is merged, nothing removed.', chips: ['Sign in'] },
      { where: 'profile', title: 'Profile and photo', text: 'edit() changes your name and usernames. + photo: pick one, drag and zoom it in the square, save.', chips: ['edit()', '+ photo'] },
      { where: 'profile', title: 'Join your batch', text: 'Enter the invite code from your class group to join your batch and its leaderboard.', chips: ['invite code'] },
      { where: 'profile', title: 'public: true', text: 'Off by default: nobody sees you. Turn it on to appear on your batch leaderboard and let classmates open your page.', chips: ['public: false', 'public: true'] },
      { where: 'leaderboard', title: 'The heap', text: 'Points from the sheet: easy +1, medium +3, hard +6, each problem once. This week, this month or all time; click a classmate to compare.', chips: ['pts', '.thisWeek()', '#1'] },
    ],
  },
];

export const KEYS = [
  { key: 'Space', what: 'Play or pause' },
  { key: '← →', what: 'One beat back or forward' },
  { key: 'Shift ← →', what: 'Previous or next step' },
  { key: 'R', what: 'Restart the animation' },
  { key: 'M', what: "Your class's chapters" },
  { key: 'Shift N', what: 'My Notes' },
  { key: '/', what: `Ask ${ASSISTANT_NAME}` },
  { key: '?', what: 'This guide' },
  { key: 'Esc', what: 'Close a pop-up or menu' },
];

/** One feature of the lesson page, for the tour and its ? mark. `target`: CSS selectors on the
 *  lesson page, the first one that is on screen is used; a feature the step does not have is skipped. */
export interface TourStop {
  id: string;
  title: string;
  does: string;
  use: string;
  key?: string;
  target: string;
}

export const TOUR: TourStop[] = [
  { id: 'chapter', title: 'Class, chapter and step', key: 'M', target: '.v3-bar__in',
    does: 'Says where you are: the class, the chapter you are reading and its steps (✓ seen, the number on this one), and Step 4 of 9.',
    use: '← Class opens the Class page with every chapter of the class (M opens it from anywhere). Click a dot to jump to that step.' },
  { id: 'title', title: 'Step title and goal', target: '.v3-head',
    does: 'Names the step and says what it shows. The Goal line says what you should be able to do after this chapter.',
    use: 'Read the Goal first: it is the one idea to take from this step.' },
  { id: 'notebook', title: '1 · Read and understand', target: '.v3-read .notebook',
    does: "Your mentor's notes for this step, word for word, then the explanation in simple words, tips and common mistakes.",
    use: 'Read this first, top to bottom. Save a step with ★, mark it for review with ⟳, or write your own notes with ✎ (Shift + N).' },
  { id: 'guess', title: 'Guess first', target: '.v3-guess .qpop__card',
    does: 'A question about what the code will do, before you watch it run. After your guess it shows the answer and why.',
    use: 'Pick an answer (or Show me the answer), then press Watch it run ▶.' },
  { id: 'try', title: 'Change the numbers', target: '.v3-watch__try .try',
    does: 'Lets you change N or the loop limits. The animation, counters and Variables re-run with your numbers; the notes stay as they are.',
    use: 'Press − / + or type a value. The line beside it gives the new result, and Back to the notes brings the original back.' },
  { id: 'controls', title: 'Play, beats and speed', key: 'Space', target: '.v3-watch .anim-controls',
    does: 'The animation waits for you: Play runs it, ‹ 2 / 21 › moves one beat (one small change the code makes). 1× opens the speed (0.5×, 1×, 2×) and Step by step.',
    use: 'Press Play, or dry-run with ‹ › at your own pace. Space plays or pauses; the ← → keys move one beat.' },
  { id: 'say', title: 'What just happened', target: '.v3-watch .v24-bubble__say, .v3-watch .bubble.narration',
    does: 'One sentence for each beat of the animation, saying in plain words what the code did and why.',
    use: 'Read it each time the picture changes. Words in colour are values from the code.' },
  { id: 'views', title: 'See it · Notes view', target: '.v3-watch .view-switch',
    does: 'This step has two pictures: See it is a 3D scene, Notes view is the drawing from the notes.',
    use: 'Switch any time; both show the same idea and the same numbers.' },
  { id: 'pop', title: 'Pop out: big view', target: '.v3-pop-btn',
    does: 'Opens the same animation big, with Change the numbers on top and the Code and Variables beside it.',
    use: 'It is the same player: close it (Esc) and the page shows the same moment.' },
  { id: 'stage', title: 'The animation', target: '.v3-watch .v24-scene',
    does: 'Draws what the computer really does, move by move: values, loops and memory as shapes you can follow.',
    use: 'Watch which part moves when the code line changes. Pause on anything you want to look at.' },
  { id: 'key', title: 'KEY', target: '.v3-watch .v24-key',
    does: 'Explains what each shape, colour and number in the animation stands for.',
    use: 'Check it whenever a picture is new to you.' },
  { id: 'tiles', title: 'Counters', target: '.v3-watch .v24-tiles',
    does: 'Add up the work while it runs (rounds, iterations, bytes…), with the final answer beside each.',
    use: 'Compare the total with your own calculation: that is how complexity is counted in class.' },
  { id: 'code', title: 'Code', target: '.v25-code > .v25-card__body',
    does: "The code from your mentor's notes, word for word. The highlighted line is the one running in this beat.",
    use: 'Follow the highlight as you step through the beats.' },
  { id: 'vars', title: 'Variables', target: '.v3-watch .v25-vars, .v3-watch .v25-live',
    does: 'Shows every variable right now, what it means and its value, updated beat by beat.',
    use: 'Pause on a beat and compare the values with the code line: a dry run done for you.' },
  { id: 'run', title: 'Try it: edit & run', target: '.v3-watch .v25-try',
    does: "Opens this step's code in the Playground with the same inputs, so you can change anything at all.",
    use: 'Edit the code, press ▶ Run, and see the output, the animation and its complexity.' },
  { id: 'foot', title: 'Back and Next', key: 'Shift →', target: '.v3-foot',
    does: "Moves to the previous or next step. On a chapter's last step Next goes to the next chapter; the last step of the class offers practice, the problem sheet and the next class.",
    use: 'Go on when the Goal makes sense.' },
  { id: 'ask', title: `Ask ${ASSISTANT_NAME}`, key: '/', target: '.ask-fab',
    does: 'An AI helper that knows the step you are on and its code.',
    use: 'Press / and ask in your own words, for example "why is it 16 and not 12?".' },
];
