export type MasteryDomain =
  | 'coding'
  | 'language'
  | 'calculus'
  | 'academics'
  | 'professions';

export type CalculusPresetId =
  | 'quadratic'
  | 'sine'
  | 'cubic'
  | 'exponential'
  | 'bell';

export interface MasterySourceLink {
  title: string;
  url: string;
  domain: string;
  sourceType:
    | 'Official Docs'
    | 'University (.edu)'
    | 'Federal Agency (.gov)'
    | 'Cultural Institute'
    | 'Textbook / Peer-Reviewed'
    | 'Interactive Visual Media';
  verified: boolean;
  whyBest: string;
}

export interface MasteryFlashcard {
  id: string;
  front: string;
  back: string;
  hint: string;
  speakText?: string;
}

export interface MasteryQuickChallenge {
  id: string;
  prompt: string;
  snippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface MasteryTrack {
  id: string;
  domain: MasteryDomain;
  name: string;
  subtitleTag: string;
  speechLang: string;
  difficulty: 'Beginner Friendly' | 'Core Track' | 'Intermediate+';
  oneLineHook: string;
  funMemoryTrick: string;
  quickCheatSheet: string;
  bestSources: MasterySourceLink[];
  flashcards: MasteryFlashcard[];
  challenges: MasteryQuickChallenge[];
  calculusPresetId?: CalculusPresetId;
}

export const MASTERY_LIBRARY_TRACKS: MasteryTrack[] = [
  // =========================================================================
  // PROGRAMMING LANGUAGES (18 TRACKS)
  // =========================================================================
  {
    id: 'code-python',
    domain: 'coding',
    name: 'Python',
    subtitleTag: 'AI, Data & Backend · .py',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Reads like executable plain English—lists, dicts, and clean indentation replace noisy punctuation.',
    funMemoryTrick: 'Think of Python list comprehensions `[x*2 for x in nums if x > 0]` as reading a sentence backwards: "Give me double x, for every x in nums, whenever x is positive."',
    quickCheatSheet: `\`\`\`python
# 1. Functions + f-strings + List Comprehension
def top_scores(scores: list[int], cutoff: int = 80) -> list[int]:
    return [s for s in scores if s >= cutoff]

# 2. Dictionary Lookup (O(1) speed)
grades = {"Ada": 98, "Linus": 91}
print(f"Ada scored {grades.get('Ada', 0)}%")
\`\`\`
- **When to use:** AI/ML, automation scripts, FastAPI backends, data analysis.`,
    bestSources: [
      {
        title: 'Official Python 3 Tutorial (python.org)',
        url: 'https://docs.python.org/3/tutorial/',
        domain: 'docs.python.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Canonical reference straight from Python core maintainers with concise examples.',
      },
      {
        title: 'Harvard CS50P: Programming with Python',
        url: 'https://cs50.harvard.edu/python/',
        domain: 'cs50.harvard.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full university lectures & problem sets with zero prerequisites.',
      },
      {
        title: 'Kaggle Python Micro-Course (4 Hours)',
        url: 'https://www.kaggle.com/learn/python',
        domain: 'kaggle.com',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Fastest hands-on browser notebooks focused on real coding puzzles.',
      },
    ],
    flashcards: [
      {
        id: 'py-fc-1',
        front: 'What is `[x**2 for x in range(4)]`?',
        back: '`[0, 1, 4, 9]` — squares each number from `0` up to `3`.',
        hint: 'range(4) stops before 4.',
        speakText: 'List comprehension squares each number from zero to three: zero, one, four, nine.',
      },
      {
        id: 'py-fc-2',
        front: 'Why use `dict.get("key", default)` instead of `dict["key"]`?',
        back: '`.get()` safely returns the fallback value instead of crashing with a `KeyError`.',
        hint: 'Prevents runtime exceptions on missing keys.',
      },
      {
        id: 'py-fc-3',
        front: 'Tuple `(1, 2)` vs List `[1, 2]`?',
        back: 'Tuples are **immutable** (cannot add/edit items after creation); lists are **mutable**.',
        hint: 'Parentheses lock data in place.',
      },
      {
        id: 'py-fc-4',
        front: 'What does `with open("data.txt") as f:` guarantee?',
        back: 'Automatically closes the file cleanly even if an error happens inside the block.',
        hint: 'Context manager cleanup.',
      },
    ],
    challenges: [
      {
        id: 'py-q1',
        prompt: 'What does this slice output?',
        snippet: `word = "PYTHON"\nprint(word[1:4])`,
        options: ['"PYT"', '"YTH"', '"YTHO"', '"HON"'],
        correctIndex: 1,
        explanation: 'Python slicing `[start:stop]` includes index `1` (`Y`) and stops right before index `4` (`O`), giving `"YTH"`.',
      },
      {
        id: 'py-q2',
        prompt: 'Which line builds a dictionary mapping each word to its length?',
        options: [
          '{w: len(w) for w in words}',
          '[w = len(w) in words]',
          'dict(words.length)',
          '{for w in words => len(w)}',
        ],
        correctIndex: 0,
        explanation: 'Dictionary comprehensions use `{key: value for item in iterable}`.',
      },
    ],
  },
  {
    id: 'code-html-css',
    domain: 'coding',
    name: 'HTML & CSS',
    subtitleTag: 'Web Structure & Styling · .html / .css',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'HTML is the skeleton (meaningful tags like `<main>`, `<button>`); CSS is the layout & skin (Flexbox + Grid).',
    funMemoryTrick: 'Flexbox = 1 dimension (a single row OR column shelf). CSS Grid = 2 dimensions (both rows AND columns like a chessboard).',
    quickCheatSheet: `\`\`\`html
<article class="card">
  <h2>Fast Semantic HTML</h2>
  <button type="button">Enroll Now</button>
</article>
\`\`\`
\`\`\`css
.card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}
\`\`\``,
    bestSources: [
      {
        title: 'MDN Web Docs: Learn HTML & CSS',
        url: 'https://developer.mozilla.org/en-US/docs/Learn',
        domain: 'developer.mozilla.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Industry standard web docs with accessibility and live interactive sandboxes.',
      },
      {
        title: 'web.dev Learn HTML & Learn CSS (Google)',
        url: 'https://web.dev/learn/css',
        domain: 'web.dev',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Visual Google engineering lessons covering Flexbox, Grid, and responsive design.',
      },
      {
        title: 'CSS-Tricks Complete Guide to Flexbox',
        url: 'https://css-tricks.com/snippets/css/a-guide-to-flexbox/',
        domain: 'css-tricks.com',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Visual cheat-sheet diagrams used daily by frontend engineers.',
      },
    ],
    flashcards: [
      {
        id: 'html-fc-1',
        front: 'Why prefer `<button>` over `<div onClick>`?',
        back: '`<button>` comes with keyboard Tab focus, Enter/Space triggers, and screen-reader semantics automatically.',
        hint: 'Built-in accessibility & focus.',
      },
      {
        id: 'html-fc-2',
        front: 'CSS Specificity winner: `#hero` vs `.card` vs `div`?',
        back: '`#hero` (ID) > `.card` (Class) > `div` (Element).',
        hint: 'ID = 100, Class = 10, Tag = 1 mental model.',
      },
      {
        id: 'html-fc-3',
        front: 'What does `box-sizing: border-box` fix?',
        back: 'Makes `width` include padding and border so boxes stop overflowing their containers.',
        hint: 'Total width stays predictable.',
      },
      {
        id: 'html-fc-4',
        front: 'Flexbox rule to center children both horizontally and vertically?',
        back: '`display: flex; justify-content: center; align-items: center;`',
        hint: 'justify = main axis, align = cross axis.',
      },
    ],
    challenges: [
      {
        id: 'html-q1',
        prompt: 'Which CSS Grid rule creates 3 equal responsive columns?',
        options: [
          'grid-template-columns: repeat(3, minmax(0, 1fr));',
          'flex-columns: 3 equal;',
          'display: grid-3;',
          'grid-rows: 33% 33% 33%;',
        ],
        correctIndex: 0,
        explanation: '`repeat(3, minmax(0, 1fr))` divides available width into three equal fractional tracks without overflow.',
      },
      {
        id: 'html-q2',
        prompt: 'Which HTML attribute gives screen readers a text description of a chart image?',
        options: ['title', 'alt', 'src', 'href'],
        correctIndex: 1,
        explanation: 'The `alt` attribute provides accessible alternative text when images fail or are read aloud.',
      },
    ],
  },
  {
    id: 'code-javascript',
    domain: 'coding',
    name: 'JavaScript',
    subtitleTag: 'Web Logic & Async · .js',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'The universal language of every browser—transform arrays with `.map`/`.filter` and fetch APIs cleanly with `async/await`.',
    funMemoryTrick: '`===` checks BOTH value and type (`5 === "5"` is false). Always use `const` first, `let` only when reassigning, never `var`.',
    quickCheatSheet: `\`\`\`javascript
const prices = [12, 25, 8];
const discounted = prices
  .filter((p) => p >= 10)
  .map((p) => Number((p * 0.8).toFixed(2)));

async function loadLesson(url) {
  const res = await fetch(url);
  return res.json();
}
\`\`\``,
    bestSources: [
      {
        title: 'MDN JavaScript Guide',
        url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
        domain: 'developer.mozilla.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Authoritative specification-aligned guide for modern ES6+ JavaScript.',
      },
      {
        title: 'JavaScript.info (The Modern JS Tutorial)',
        url: 'https://javascript.info/',
        domain: 'javascript.info',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Crystal-clear explanations of closures, prototypes, promises, and event loops.',
      },
    ],
    flashcards: [
      {
        id: 'js-fc-1',
        front: 'Difference between `.map()` and `.forEach()`?',
        back: '`.map()` returns a **new transformed array**; `.forEach()` returns `undefined`.',
        hint: 'Use .map() when building UI lists or transformed arrays.',
      },
      {
        id: 'js-fc-2',
        front: 'What does `await` do inside an `async` function?',
        back: 'Pauses that function until the Promise settles without blocking the browser UI thread.',
        hint: 'Clean alternative to nested `.then()` chains.',
      },
      {
        id: 'js-fc-3',
        front: 'What is object destructuring `const { name, role } = user`?',
        back: 'Unpacks `user.name` and `user.role` directly into standalone variables.',
        hint: 'Saves repetitive `user.` lookups.',
      },
      {
        id: 'js-fc-4',
        front: 'What does optional chaining `user?.profile?.email` prevent?',
        back: 'Returns `undefined` instead of throwing a TypeError if `user` or `profile` is null/undefined.',
        hint: 'Safe nested access.',
      },
    ],
    challenges: [
      {
        id: 'js-q1',
        prompt: 'What does `[1, 2, 3].filter(n => n > 1).map(n => n * 10)` return?',
        options: ['[10, 20, 30]', '[20, 30]', '[2, 3]', '50'],
        correctIndex: 1,
        explanation: '`.filter(n => n > 1)` keeps `[2, 3]`, then `.map(n => n * 10)` yields `[20, 30]`.',
      },
      {
        id: 'js-q2',
        prompt: 'What is `typeof null` in JavaScript (famous quirk)?',
        options: ['"null"', '"undefined"', '"object"', '"boolean"'],
        correctIndex: 2,
        explanation: 'Due to a legacy JS engine tag from 1995, `typeof null === "object"`; check `val === null` directly.',
      },
    ],
  },
  {
    id: 'code-typescript',
    domain: 'coding',
    name: 'TypeScript',
    subtitleTag: 'Typed JS for Apps · .ts',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'JavaScript plus compile-time contracts (`interface`, union types) so typos and missing fields get caught before the browser runs.',
    funMemoryTrick: 'TypeScript types vanish when compiled—zero runtime overhead, 100% editor autocomplete and bug shielding.',
    quickCheatSheet: `\`\`\`typescript
type Status = 'idle' | 'loading' | 'ready';

interface CourseCard {
  id: string;
  title: string;
  credits?: number; // optional
}

function formatBadge<T extends { title: string }>(item: T): string {
  return item.title.trim();
}
\`\`\``,
    bestSources: [
      {
        title: 'TypeScript Official Handbook',
        url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
        domain: 'typescriptlang.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official Microsoft TypeScript guide covering narrowing, generics, and utility types.',
      },
      {
        title: 'Microsoft Learn: Build JS Apps with TypeScript',
        url: 'https://learn.microsoft.com/en-us/training/paths/build-javascript-applications-typescript/',
        domain: 'learn.microsoft.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Interactive free modules with guided exercises.',
      },
    ],
    flashcards: [
      {
        id: 'ts-fc-1',
        front: 'When should you prefer `unknown` over `any`?',
        back: '`unknown` forces you to verify/narrow the type before using properties; `any` turns off all safety checks.',
        hint: 'Safe dynamic inputs = unknown.',
      },
      {
        id: 'ts-fc-2',
        front: 'What does `Partial<User>` utility type do?',
        back: 'Makes every property on `User` optional—great for patch/update forms.',
        hint: 'Opposite of `Required<T>`.',
      },
      {
        id: 'ts-fc-3',
        front: 'What is a Discriminated Union?',
        back: 'Union types sharing a literal tag field (e.g., `kind: "ok" | "err"`) so `switch` exhaustively narrows fields.',
        hint: 'Cleanest state machine pattern in TS.',
      },
      {
        id: 'ts-fc-4',
        front: 'What does `<T>` mean in `function wrap<T>(val: T): T[]`?',
        back: 'A Generic type parameter preserving whatever exact type the caller passes in.',
        hint: 'Reusable type-safe blueprint.',
      },
    ],
    challenges: [
      {
        id: 'ts-q1',
        prompt: 'Which type allows `"pending"` or `"done"` and rejects `"invalid"`?',
        options: [
          'type State = "pending" | "done";',
          'type State = string;',
          'type State = "pending" & "done";',
          'const State = ["pending", "done"];',
        ],
        correctIndex: 0,
        explanation: 'A string literal union (`|`) restricts values strictly to the allowed literals at compile time.',
      },
      {
        id: 'ts-q2',
        prompt: 'Which utility type removes `password` from `User`?',
        options: ['Pick<User, "password">', 'Omit<User, "password">', 'Extract<User, "password">', 'Partial<User>'],
        correctIndex: 1,
        explanation: '`Omit<T, Keys>` constructs a type with all properties of `T` except the specified keys.',
      },
    ],
  },
  {
    id: 'code-angular',
    domain: 'coding',
    name: 'Angular',
    subtitleTag: 'Modern Signals & Enterprise Web · .component.ts',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Google’s batteries-included TypeScript framework: Standalone Components, reactive `signal()` state, built-in Routing & HTTP.',
    funMemoryTrick: 'Modern Angular (v17+) ditched heavy boilerplate: think `@Component`, `signal()`, `computed()`, and `@if / @for` straight in templates!',
    quickCheatSheet: `\`\`\`typescript
import { Component, signal, computed } from '@angular/core';

@Component({
  selector: 'app-counter',
  standalone: true,
  template: \`
    <button (click)="count.update(n => n + 1)">
      XP: {{ count() }} (Double: {{ doubled() }})
    </button>
    @if (count() >= 5) { <span>Level Up!</span> }
  \`
})
export class CounterComponent {
  count = signal(1);
  doubled = computed(() => this.count() * 2);
}
\`\`\``,
    bestSources: [
      {
        title: 'Angular.dev Official Interactive Tutorials',
        url: 'https://angular.dev/tutorials',
        domain: 'angular.dev',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Google’s modern interactive Angular browser tutorials covering Signals, Control Flow, and Routing.',
      },
      {
        title: 'Angular Signals & Essentials Guide',
        url: 'https://angular.dev/essentials/signals',
        domain: 'angular.dev',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official fast-start guide to Angular’s reactive Signals API.',
      },
      {
        title: 'Microsoft / Google TypeScript Foundations for Angular',
        url: 'https://www.typescriptlang.org/docs/',
        domain: 'typescriptlang.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Decorators, dependency injection types, and strict templates rely on TypeScript.',
      },
    ],
    flashcards: [
      {
        id: 'ng-fc-1',
        front: 'How do you read vs update an Angular `signal(0)`?',
        back: 'Read by calling it `count()`, replace via `count.set(5)`, or derive via `count.update(n => n + 1)`.',
        hint: 'Signals are getter functions.',
      },
      {
        id: 'ng-fc-2',
        front: 'What does `inject(HttpClient)` replace in modern Angular?',
        back: 'Verbose `constructor(private http: HttpClient)` dependency injection.',
        hint: 'Cleaner functional DI.',
      },
      {
        id: 'ng-fc-3',
        front: 'What syntax replaced `*ngIf` and `*ngFor` in modern Angular?',
        back: 'Built-in control flow blocks: `@if (cond) { ... }` and `@for (item of items; track item.id) { ... }`.',
        hint: 'Mandatory `track` keeps DOM updates super fast.',
      },
      {
        id: 'ng-fc-4',
        front: 'What does `standalone: true` mean on an Angular `@Component`?',
        back: 'The component declares its own `imports` directly without needing an `NgModule` wrapper.',
        hint: 'Default since Angular v17–19.',
      },
    ],
    challenges: [
      {
        id: 'ng-q1',
        prompt: 'In modern Angular `@for`, what clause is required to optimize list diffing?',
        options: ['key=', 'track item.id', 'ngKey', 'memo()'],
        correctIndex: 1,
        explanation: 'Angular requires `track <expression>` (e.g. `@for (item of list; track item.id)`) so the DOM only updates changed rows.',
      },
      {
        id: 'ng-q2',
        prompt: 'Which Angular Signal helper automatically recalculates when a dependency signal changes?',
        options: ['watch()', 'computed(() => ...)', 'reducer()', 'subscribe()'],
        correctIndex: 1,
        explanation: '`computed()` creates a memoized derived signal that updates automatically when signals read inside it change.',
      },
    ],
  },
  {
    id: 'code-react',
    domain: 'coding',
    name: 'React',
    subtitleTag: 'Declarative UI Components · .tsx',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'UI is simply a pure function of state (`UI = f(state)`); change `useState` and React updates the screen cleanly.',
    funMemoryTrick: 'Never mutate React state arrays in place (`arr.push`). Always pass a fresh copy (`setItems([...items, next])`) so React spots the change!',
    quickCheatSheet: `\`\`\`tsx
import { useState } from 'react';

export function StreakButton() {
  const [streak, setStreak] = useState(1);
  return (
    <button onClick={() => setStreak((s) => s + 1)}>
      Day {streak}
    </button>
  );
}
\`\`\``,
    bestSources: [
      {
        title: 'React Official Docs (react.dev/learn)',
        url: 'https://react.dev/learn',
        domain: 'react.dev',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Hooks-first visual mental models created by the Meta React team.',
      },
      {
        title: 'Meta Engineering Front-End Curriculum',
        url: 'https://developers.facebook.com/',
        domain: 'developers.facebook.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Built by Meta engineers who maintain React.',
      },
    ],
    flashcards: [
      {
        id: 'rx-fc-1',
        front: 'Why use functional updates `setCount(c => c + 1)`?',
        back: 'Guarantees you compute from the **latest queued state**, even when multiple updates happen in one render.',
        hint: 'Avoids stale closure bugs.',
      },
      {
        id: 'rx-fc-2',
        front: 'Why should list `key` props use stable IDs instead of array indexes?',
        back: 'Reordering or deleting rows breaks component state and animations when index keys shift.',
        hint: 'Use `item.id`.',
      },
      {
        id: 'rx-fc-3',
        front: 'What does an empty dependency array `useEffect(fn, [])` mean?',
        back: 'Run the effect once after the initial mount (and clean up on unmount).',
        hint: '[] = mount only.',
      },
    ],
    challenges: [
      {
        id: 'rx-q1',
        prompt: 'Which correctly adds `newTask` to React state array `tasks`?',
        options: [
          'tasks.push(newTask); setTasks(tasks);',
          'setTasks((prev) => [...prev, newTask]);',
          'tasks[tasks.length] = newTask;',
          'useEffect(() => tasks.push(newTask));',
        ],
        correctIndex: 1,
        explanation: 'Spread `[...prev, newTask]` creates a new array reference so React triggers a re-render reliably.',
      },
      {
        id: 'rx-q2',
        prompt: 'What triggers a React component to re-render?',
        options: [
          'Changing a local `let x = 1` variable',
          'Calling a `useState` setter with a new value or receiving new props',
          'Adding a comment in JSX',
          'Calling `console.log`',
        ],
        correctIndex: 1,
        explanation: 'React schedules re-renders when state setters update state or parent props change.',
      },
    ],
  },
  {
    id: 'code-sql',
    domain: 'coding',
    name: 'SQL',
    subtitleTag: 'Relational Databases · .sql',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Ask any database clear set-based questions: `SELECT` columns `FROM` tables `JOIN` related rows `WHERE` rules match.',
    funMemoryTrick: 'Remember SQL execution order: **F**rom -> **W**here -> **G**roup By -> **H**aving -> **S**elect -> **O**rder By ("Funny Whales Grow Huge Sea Otters").',
    quickCheatSheet: `\`\`\`sql
SELECT c.code, COUNT(t.id) AS due_tasks
FROM courses c
LEFT JOIN tasks t ON t.course_id = c.id AND t.done = FALSE
GROUP BY c.code
HAVING COUNT(t.id) > 0
ORDER BY due_tasks DESC;
\`\`\``,
    bestSources: [
      {
        title: 'PostgreSQL Official Documentation & Tutorial',
        url: 'https://www.postgresql.org/docs/current/tutorial.html',
        domain: 'postgresql.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Authoritative relational database guide covering joins, window functions, and indexes.',
      },
      {
        title: 'SQLBolt Interactive SQL Exercises',
        url: 'https://sqlbolt.com/',
        domain: 'sqlbolt.com',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Instant browser sandbox testing SELECT, JOIN, and GROUP BY live.',
      },
    ],
    flashcards: [
      {
        id: 'sql-fc-1',
        front: 'Difference between `WHERE` and `HAVING`?',
        back: '`WHERE` filters individual rows **before** grouping; `HAVING` filters grouped aggregates (e.g., `COUNT(*) > 3`) **after** `GROUP BY`.',
        hint: 'Row filter vs Group filter.',
      },
      {
        id: 'sql-fc-2',
        front: '`INNER JOIN` vs `LEFT JOIN`?',
        back: '`INNER JOIN` keeps only matching pairs; `LEFT JOIN` keeps every row from the left table even when the right side has `NULL`.',
        hint: 'Left keeps unmatched left rows.',
      },
      {
        id: 'sql-fc-3',
        front: 'Why add a SQL `INDEX` on `email` or `user_id`?',
        back: 'Turns slow full-table scans ($O(N)$) into fast B-tree lookups ($O(\\log N)$).',
        hint: 'Like a book index.',
      },
    ],
    challenges: [
      {
        id: 'sql-q1',
        prompt: 'Which clause removes duplicate rows in a SQL query result?',
        options: ['UNIQUE ROWS', 'SELECT DISTINCT', 'FILTER ONCE', 'GROUP ONLY'],
        correctIndex: 1,
        explanation: '`SELECT DISTINCT column_name` deduplicates identical values in the returned result set.',
      },
      {
        id: 'sql-q2',
        prompt: 'Which query counts students per major having at least 10 students?',
        options: [
          'SELECT major, COUNT(*) FROM students WHERE COUNT(*) >= 10 GROUP BY major;',
          'SELECT major, COUNT(*) FROM students GROUP BY major HAVING COUNT(*) >= 10;',
          'SELECT major, SUM(*) FROM students GROUP BY major;',
          'COUNT(major) FROM students IF >= 10;',
        ],
        correctIndex: 1,
        explanation: 'Aggregate conditions like `COUNT(*) >= 10` must use `HAVING` after `GROUP BY`.',
      },
    ],
  },
  {
    id: 'code-java',
    domain: 'coding',
    name: 'Java',
    subtitleTag: 'OOP, Android & Enterprise · .java',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Strongly typed object-oriented powerhouse running everywhere on the JVM—clean `record`, `interface`, and Streams API.',
    funMemoryTrick: 'Modern Java (`record Point(int x, int y) {}`) replaces 40 lines of getters/equals boilerplate with ONE single line!',
    quickCheatSheet: `\`\`\`java
public record Lesson(String title, int minutes) {}

var quick = lessons.stream()
    .filter(l -> l.minutes() <= 15)
    .map(Lesson::title)
    .toList();
\`\`\``,
    bestSources: [
      {
        title: 'Dev.java Official Java Learning Portal (Oracle)',
        url: 'https://dev.java/learn/',
        domain: 'dev.java',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official modern Java tutorials including Streams, Lambdas, and Records.',
      },
      {
        title: 'University of Helsinki Java MOOC',
        url: 'https://java-programming.mooc.fi/',
        domain: 'java-programming.mooc.fi',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'World-renowned free university OOP course with automated coding exercises.',
      },
    ],
    flashcards: [
      {
        id: 'java-fc-1',
        front: 'Why use `.equals()` instead of `==` on Java Strings?',
        back: '`==` checks if two variables point to the same memory object; `.equals()` checks if the text characters match.',
        hint: 'Reference vs Content.',
      },
      {
        id: 'java-fc-2',
        front: '`ArrayList` vs `HashMap`?',
        back: '`ArrayList` stores ordered items by numeric index; `HashMap` stores fast key-value pairs.',
        hint: 'Index list vs Key lookup.',
      },
    ],
    challenges: [
      {
        id: 'java-q1',
        prompt: 'Which keyword prevents a subclass from overriding a Java method or prevents inheritance?',
        options: ['const', 'static', 'final', 'sealed'],
        correctIndex: 2,
        explanation: 'Marking a method or class `final` prevents overriding or subclassing in Java.',
      },
    ],
  },
  {
    id: 'code-c-cpp',
    domain: 'coding',
    name: 'C & C++',
    subtitleTag: 'Systems, Games & Speed · .c / .cpp',
    speechLang: 'en-US',
    difficulty: 'Intermediate+',
    oneLineHook: 'Direct control over CPU & RAM—zero hidden overhead, powering operating systems, game engines, AI kernels, and embedded chips.',
    funMemoryTrick: 'In C++: **RAII** means wrap resources in `std::vector` or `std::unique_ptr` so memory cleans itself automatically when variables leave scope (like C without leaks!).',
    quickCheatSheet: `\`\`\`cpp
#include <iostream>
#include <vector>

int main() {
    std::vector<int> nums = {2, 4, 6};
    for (int n : nums) {
        std::cout << n * n << "\\n";
    }
}
\`\`\``,
    bestSources: [
      {
        title: 'Harvard CS50x Weeks 1–5 (C, Memory & Pointers)',
        url: 'https://cs50.harvard.edu/x/',
        domain: 'cs50.harvard.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Makes pointers, stack vs heap, and memory allocation visually click.',
      },
      {
        title: 'LearnCpp.com & cppreference.com',
        url: 'https://en.cppreference.com/w/',
        domain: 'en.cppreference.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Complete standard library & modern C++20/23 reference.',
      },
    ],
    flashcards: [
      {
        id: 'cpp-fc-1',
        front: 'What do `&x` and `*ptr` mean in C/C++?',
        back: '`&x` gets the **memory address** of `x`; `*ptr` **dereferences** (reads the value at) that address.',
        hint: '& = Address-of, * = Follow pointer.',
      },
      {
        id: 'cpp-fc-2',
        front: 'Why pass large objects as `const std::string& s`?',
        back: 'Avoids copying the entire string while guaranteeing the function cannot modify it.',
        hint: 'Const reference = zero-copy read.',
      },
    ],
    challenges: [
      {
        id: 'cpp-q1',
        prompt: 'What happens if `int* p` points to freed memory and you dereference `*p`?',
        options: [
          'It returns 0 safely',
          'Undefined behavior / dangling pointer bug',
          'C++ automatically reallocates it',
          'Compiler always auto-fixes it at runtime',
        ],
        correctIndex: 1,
        explanation: 'Accessing freed memory is a dangling pointer (undefined behavior). Modern C++ prevents this using smart pointers (`std::unique_ptr`).',
      },
    ],
  },
  {
    id: 'code-csharp',
    domain: 'coding',
    name: 'C# (.NET)',
    subtitleTag: 'Games (Unity), Web & Cloud · .cs',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Clean Microsoft language combining Java-grade safety with LINQ queries, `async/await`, and Unity game dev.',
    funMemoryTrick: 'LINQ lets you filter C# collections with SQL-like clarity: `items.Where(x => x.Score > 90).OrderByDescending(...)`.',
    quickCheatSheet: `\`\`\`csharp
record Topic(string Name, int Xp);
var top = topics.Where(t => t.Xp >= 50).Select(t => t.Name);
Console.WriteLine(string.Join(", ", top));
\`\`\``,
    bestSources: [
      {
        title: 'Microsoft Learn: C# Free Interactive Training',
        url: 'https://learn.microsoft.com/en-us/dotnet/csharp/',
        domain: 'learn.microsoft.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official Microsoft interactive tutorials, browser code runner, and .NET guide.',
      },
    ],
    flashcards: [
      {
        id: 'cs-fc-1',
        front: 'What is `??` (Null-Coalescing Operator) in C#?',
        back: '`name ?? "Guest"` returns `name` if non-null, otherwise falls back to `"Guest"`.',
        hint: 'Compact null fallback.',
      },
    ],
    challenges: [
      {
        id: 'cs-q1',
        prompt: 'Which LINQ method transforms every item in a C# collection?',
        options: ['.Filter()', '.Select()', '.Map()', '.Collect()'],
        correctIndex: 1,
        explanation: 'In C# LINQ, `.Select()` projects/maps elements and `.Where()` filters them.',
      },
    ],
  },
  {
    id: 'code-go',
    domain: 'coding',
    name: 'Go (Golang)',
    subtitleTag: 'Fast Cloud APIs & Concurrency · .go',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Google’s minimalist systems language—25 keywords, lightning-fast compiles, and effortless `go fn()` concurrency.',
    funMemoryTrick: 'Go has no `try/catch` drama—functions return `(result, err)` and you check `if err != nil { return err }` right on the spot.',
    quickCheatSheet: `\`\`\`go
package main
import "fmt"

func main() {
    ch := make(chan string, 1)
    go func() { ch <- "Fast concurrent Go!" }()
    fmt.Println(<-ch)
}
\`\`\``,
    bestSources: [
      {
        title: 'A Tour of Go (go.dev/tour)',
        url: 'https://go.dev/tour/welcome/1',
        domain: 'go.dev',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official interactive in-browser Go sandbox from Google.',
      },
    ],
    flashcards: [
      {
        id: 'go-fc-1',
        front: 'How do you launch a lightweight concurrent thread in Go?',
        back: 'Prefix any function call with `go`, e.g., `go processJob()` (a goroutine).',
        hint: 'Thousands run on a few OS threads.',
      },
    ],
    challenges: [
      {
        id: 'go-q1',
        prompt: 'In Go, how is a function or struct exported (public outside its package)?',
        options: [
          'Prefix with `export`',
          'Capitalize its first letter',
          'Prefix with `public`',
          'Add `@Public`',
        ],
        correctIndex: 1,
        explanation: 'Any identifier starting with an uppercase letter (like `fmt.Println`) is exported in Go.',
      },
    ],
  },
  {
    id: 'code-rust',
    domain: 'coding',
    name: 'Rust',
    subtitleTag: 'Memory-Safe Systems & WebAssembly · .rs',
    speechLang: 'en-US',
    difficulty: 'Intermediate+',
    oneLineHook: 'C++-level speed with zero segfaults or data races—the compiler enforces Ownership & Borrowing before your program ever runs.',
    funMemoryTrick: '3 Ownership rules: Every value has 1 owner; you can have MANY readers (`&T`) **OR** ONE writer (`&mut T`), never both at once!',
    quickCheatSheet: `\`\`\`rust
fn main() {
    let name = String::from("Rust");
    greet(&name); // borrow immutably without moving ownership
    println!("Still own {name}!");
}
fn greet(s: &str) { println!("Hello, {s}"); }
\`\`\``,
    bestSources: [
      {
        title: 'The Rust Programming Language ("The Book")',
        url: 'https://doc.rust-lang.org/book/',
        domain: 'doc.rust-lang.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Widely praised as one of the clearest official programming books ever written.',
      },
      {
        title: 'Rustlings Interactive Small Exercises',
        url: 'https://github.com/rust-lang/rustlings',
        domain: 'github.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Bite-sized compiler-guided puzzles teaching Rust in minutes.',
      },
    ],
    flashcards: [
      {
        id: 'rs-fc-1',
        front: 'What two variants does Rust `Option<T>` have instead of `null`?',
        back: '`Some(value)` or `None`.',
        hint: 'Forces explicit handling of missing data.',
      },
    ],
    challenges: [
      {
        id: 'rs-q1',
        prompt: 'What does `let mut x = 5;` allow that `let x = 5;` forbids?',
        options: ['Multi-threading', 'Reassigning `x = 6` later', 'Heap allocation', 'Using integers'],
        correctIndex: 1,
        explanation: 'Variables in Rust are immutable by default unless marked `mut`.',
      },
    ],
  },
  {
    id: 'code-swift-kotlin',
    domain: 'coding',
    name: 'Swift & Kotlin',
    subtitleTag: 'Modern iOS & Android Native · .swift / .kt',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Expressive, null-safe mobile languages: Kotlin powers modern Android & Jetpack Compose; Swift powers iOS & SwiftUI.',
    funMemoryTrick: 'Both use `let`/`val` for constants and `?` optional types so null-pointer crashes become compile errors.',
    quickCheatSheet: `\`\`\`kotlin
// Kotlin
val greeting = name?.uppercase() ?: "GUEST"
\`\`\`
\`\`\`swift
// Swift
let greeting = name?.uppercased() ?? "GUEST"
\`\`\``,
    bestSources: [
      {
        title: 'Kotlin Official Docs & Koans',
        url: 'https://kotlinlang.org/docs/getting-started.html',
        domain: 'kotlinlang.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'JetBrains official Kotlin reference and interactive playground.',
      },
      {
        title: 'Swift.org Official Guided Tour',
        url: 'https://docs.swift.org/swift-book/documentation/the-swift-programming-language/guidedtour/',
        domain: 'docs.swift.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official Apple & Swift open-source book.',
      },
    ],
    flashcards: [
      {
        id: 'sk-fc-1',
        front: 'In Kotlin, `val` vs `var` (and Swift `let` vs `var`)?',
        back: '`val` / `let` = immutable constant; `var` = mutable variable.',
        hint: 'Always start with val / let.',
      },
    ],
    challenges: [
      {
        id: 'sk-q1',
        prompt: 'In Kotlin, what does the Elvis operator `title ?: "Untitled"` do?',
        options: [
          'Throws an error if title is empty',
          'Returns `"Untitled"` if `title` is `null`',
          'Converts title to uppercase',
          'Loops over characters',
        ],
        correctIndex: 1,
        explanation: 'The `?:` operator provides a concise default fallback when the left expression evaluates to `null`.',
      },
    ],
  },
  {
    id: 'code-php-ruby-r',
    domain: 'coding',
    name: 'PHP, Ruby & R',
    subtitleTag: 'Web Backends & Statistical Science · .php / .rb / .R',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Specialized classics: **PHP** powers 75%+ of CMS/Laravel web backends, **Ruby** excels at developer joy (Rails), **R** dominates statistics.',
    funMemoryTrick: 'In R, `x <- c(10, 20, 30)` creates a vector and operations like `x * 2` automatically apply to every element at once!',
    quickCheatSheet: `\`\`\`r
# R Statistical Vector Pipeline
scores <- c(82, 91, 76, 95)
mean(scores[scores >= 80]) # 89.33
\`\`\`
\`\`\`php
<?php // Modern PHP 8.3
$label = match($grade) { 'A' => 'Mastered', default => 'Review' };
\`\`\``,
    bestSources: [
      {
        title: 'R for Data Science (2e Free Official Book)',
        url: 'https://r4ds.hadley.nz/',
        domain: 'r4ds.hadley.nz',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Gold-standard modern tidyverse & R textbook free online.',
      },
      {
        title: 'PHP Official Manual & Ruby in 20 Minutes',
        url: 'https://www.php.net/manual/en/',
        domain: 'php.net',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official references for modern typed PHP 8+ and Ruby.',
      },
    ],
    flashcards: [
      {
        id: 'prr-fc-1',
        front: 'What does `c(1, 2, 3)` stand for in R?',
        back: '`combine` — builds an atomic vector of values.',
        hint: 'Foundation of all R vectors & columns.',
      },
    ],
    challenges: [
      {
        id: 'prr-q1',
        prompt: 'What does `scores <- c(10, 20); scores + 5` return in R?',
        options: ['Error', 'c(15, 25)', '35', 'c(10, 20, 5)'],
        correctIndex: 1,
        explanation: 'R operations are vectorized: adding `5` adds `5` to each element (`15, 25`).',
      },
    ],
  },

  // =========================================================================
  // WORLD LANGUAGES (ALL 9 REQUESTED BY USER)
  // =========================================================================
  {
    id: 'lang-spanish',
    domain: 'language',
    name: 'Spanish',
    subtitleTag: 'Español · Romance · 500M+ Speakers',
    speechLang: 'es-ES',
    difficulty: 'Beginner Friendly',
    oneLineHook: '100% phonetic spelling—every vowel ALWAYS sounds the same (`a=ah, e=eh, i=ee, o=oh, u=oo`), plus hundreds of English `-tion -> -ción` cognates!',
    funMemoryTrick: 'Instant 1,000-word hack: Change English `-tion` -> `-ción` (*nation -> nación*, *information -> información*) and `-ty` -> `-dad` (*university -> universidad*)!',
    quickCheatSheet: `| Phrase / Pattern | Pronunciation | Meaning & Smart Hack |
|---|---|---|
| **¿Cómo estás?** / **Estoy bien** | *KOH-moh ehs-TAHS* | How are you? ('estar' = temporary states / locations!) |
| **Soy estudiante** | *soy ehs-too-DYAHN-teh* | I am a student ('ser' = permanent identity) |
| **Quiero aprender rápido** | *KYEH-roh ah-prehn-DEHR* | I want to learn fast |
| **Necesito ayuda, por favor** | *neh-seh-SEE-toh ah-YOO-dah* | I need help, please |

- **SER vs ESTAR rhyme:** *"How you feel and where you are, always use the verb ESTAR!"*`,
    bestSources: [
      {
        title: 'Instituto Cervantes (Centro Virtual Cervantes)',
        url: 'https://cvc.cervantes.es/ensenanza/default.htm',
        domain: 'cvc.cervantes.es',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Official Spanish government & Cervantes language curriculum from A1 to C2.',
      },
      {
        title: 'Open Yale & Carnegie Mellon OLI Free Spanish',
        url: 'https://open.umn.edu/opentextbooks/subjects/languages',
        domain: 'open.umn.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Peer-reviewed university Open Textbooks & grammar workbooks.',
      },
      {
        title: 'Real Academia Española (RAE Official Dictionary)',
        url: 'https://dle.rae.es/',
        domain: 'dle.rae.es',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Authoritative Spanish dictionary and verb conjugation tables.',
      },
    ],
    flashcards: [
      {
        id: 'es-fc-1',
        front: 'Estoy cansado vs Soy alto — Why different "to be" verbs?',
        back: '**Estoy** (`estar`) = temporary feeling/location; **Soy** (`ser`) = permanent trait/identity.',
        hint: 'Feelings & locations = ESTAR.',
        speakText: 'Estoy cansado. Soy alto.',
      },
      {
        id: 'es-fc-2',
        front: 'Quiero + [infinitive verb]: "Quiero hablar español"',
        back: '"I want to speak Spanish" — memorize **Quiero** once and attach ANY verb ending in `-ar/-er/-ir`!',
        hint: 'Power connector phrase.',
        speakText: 'Quiero hablar español todos los días.',
      },
      {
        id: 'es-fc-3',
        front: '¿Dónde está el baño / la biblioteca?',
        back: 'Where is the restroom / the library?',
        hint: 'Uses ESTAR because it asks for location.',
        speakText: '¿Dónde está la biblioteca?',
      },
      {
        id: 'es-fc-4',
        front: 'No entiendo — ¿puedes repetir más despacio?',
        back: 'I do not understand — can you repeat more slowly?',
        hint: 'Your #1 real conversation survival line.',
        speakText: 'No entiendo, ¿puedes repetir más despacio?',
      },
    ],
    challenges: [
      {
        id: 'es-q1',
        prompt: 'Complete: "I am in Madrid right now" -> Yo ___ en Madrid.',
        options: ['soy', 'estoy', 'tengo', 'voy'],
        correctIndex: 1,
        explanation: 'Physical location ALWAYS uses **estar** (`estoy`), never `ser`.',
      },
      {
        id: 'es-q2',
        prompt: 'Which Spanish word correctly applies the `-tion -> -ción` cognate rule to "Education"?',
        options: ['Educamento', 'Educación', 'Educaridad', 'Educando'],
        correctIndex: 1,
        explanation: 'English `-tion` words convert almost 1-to-1 into `-ción` (`la educación`, feminine).',
      },
    ],
  },
  {
    id: 'lang-greek',
    domain: 'language',
    name: 'Greek',
    subtitleTag: 'Ελληνικά · Modern & Classical Roots',
    speechLang: 'el-GR',
    difficulty: 'Core Track',
    oneLineHook: 'You ALREADY know hundreds of Greek roots (*bio-, psycho-, micro-, cardio-, logy*)! Mastering the 24-letter alphabet takes 20 minutes and unlocks every Greek word aloud.',
    funMemoryTrick: 'Careful lookalikes! **Ρ ρ** (*Rho*) sounds like **R** (not P), **Β β** (*Beta*) sounds like **V** in Modern Greek, and **Η η** (*Eta*) sounds like **ee**!',
    quickCheatSheet: `| Greek Phrase | Pronunciation | Meaning |
|---|---|---|
| **Γεια σου** / **Καλημέρα** | *YAH-soo* / *kah-lee-MEH-rah* | Hello / Good morning |
| **Ευχαριστώ πολύ** | *ef-khah-ree-STOH po-LEE* | Thank you very much |
| **Παρακαλώ** | *pah-rah-kah-LOH* | Please / You are welcome |
| **Δεν καταλαβαίνω** | *then kah-tah-lah-VEH-no* | I don't understand |

- **Scientific / Medical Bonus:** *καρδία (kardía)* = heart · *νεῦρον (neûron)* = nerve · *λέξις (léxis)* = word.`,
    bestSources: [
      {
        title: 'Greek-Language.gr (Centre for the Greek Language)',
        url: 'https://www.greek-language.gr/greekLang/en/index.html',
        domain: 'greek-language.gr',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Official Greek Ministry-backed portal for Modern & Ancient Greek courses and lexicons.',
      },
      {
        title: 'Perseus Digital Library (Tufts University)',
        url: 'https://www.perseus.tufts.edu/hopper/',
        domain: 'perseus.tufts.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Premier free Classical Greek & Latin corpus with click-any-word grammar lookups.',
      },
    ],
    flashcards: [
      {
        id: 'el-fc-1',
        front: 'How do you pronounce "Καλημέρα" (Kaliméra)?',
        back: '**Good morning!** (*kah-lee-MEH-rah*) — the accent mark `΄` tells you exactly which syllable to stress.',
        hint: 'Greek accents always mark the stressed vowel!',
        speakText: 'Καλημέρα! Γεια σου!',
      },
      {
        id: 'el-fc-2',
        front: 'What sound does the Greek letter `Ρ ρ` (Rho) make?',
        back: '**R** (rolled/tapped R) — NOT P! For P, Greek uses `Π π` (Pi).',
        hint: 'False friend from Cyrillic/Latin shapes.',
        speakText: 'Ευχαριστώ πολύ',
      },
      {
        id: 'el-fc-3',
        front: 'Ναι (Nai / Né) vs Όχι (Óchi)',
        back: '**Ναι** = YES (sounds like "neh", don’t confuse with English "nay"!), **Όχι** = NO.',
        hint: 'Famous trap for travelers!',
        speakText: 'Ναι, ευχαριστώ. Όχι, παρακαλώ.',
      },
      {
        id: 'el-fc-4',
        front: 'Modern Greek "Θέλω να μάθω ελληνικά"',
        back: '"I want to learn Greek" (*THÉ-lo na MÁ-tho el-ee-nee-KÁ*).',
        hint: 'Theta (θ) sounds like "th" in think.',
        speakText: 'Θέλω να μάθω ελληνικά.',
      },
    ],
    challenges: [
      {
        id: 'el-q1',
        prompt: 'What does **Ναι** (*Né*) mean in Greek?',
        options: ['No', 'Yes', 'Hello', 'Water'],
        correctIndex: 1,
        explanation: 'In Greek, **Ναι** (*né*) means **Yes**, while **Όχι** (*ókhi*) means **No**!',
      },
      {
        id: 'el-q2',
        prompt: 'Which Greek letter makes the **P** sound (like in "πρώτος" / prototype)?',
        options: ['Ρ ρ', 'Π π', 'Β β', 'Η η'],
        correctIndex: 1,
        explanation: '**Π π (Pi)** makes the P sound; **Ρ ρ (Rho)** makes the R sound.',
      },
    ],
  },
  {
    id: 'lang-latin',
    domain: 'language',
    name: 'Latin',
    subtitleTag: 'Lingua Latina · Law, Medicine & Root Master',
    speechLang: 'it-IT',
    difficulty: 'Core Track',
    oneLineHook: 'The master key to **Law**, **Medicine/Anatomy**, **Spanish/French/Italian/Portuguese**, and 60% of English academic vocabulary!',
    funMemoryTrick: 'Word endings—not word order—show who did what! *-us/-a* = subject (doer); *-m* = object (receiver). Think *"m" = target on the receiving end!*',
    quickCheatSheet: `| Latin Expression / Root | Meaning & Field |
|---|---|
| **Salve! / Vale!** | Hello! / Farewell! (spoken *SAHL-weh*, v like w in Classical!) |
| **Carpe diem** | Seize the day |
| **Habeas corpus / Bona fide** | Law: "Produce the body" / "In good faith" |
| **Dorsum / Cranium / Femur** | Anatomy: Back / Skull / Thigh |

- **Case Hack:** *Puella librum legit* = The girl (*-a* subject) reads the book (*-um* direct object).`,
    bestSources: [
      {
        title: 'Dickinson College Commentaries (Latin Core Vocab & Grammar)',
        url: 'https://dcc.dickinson.edu/latin-core-list1',
        domain: 'dcc.dickinson.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Free university rank-ordered top 1,000 Latin words (covers 80%+ of classical texts!) plus Allen & Greenough grammar.',
      },
      {
        title: 'Perseus Digital Library (Tufts University)',
        url: 'https://www.perseus.tufts.edu/hopper/',
        domain: 'perseus.tufts.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Every Latin word links instantly to Lewis & Short dictionary definitions and declension parsing.',
      },
    ],
    flashcards: [
      {
        id: 'la-fc-1',
        front: 'What does the ending `-m` (`librum`, `aquam`) signal in a Latin noun?',
        back: '**Accusative case (Direct Object)** — the thing receiving the action of the verb.',
        hint: 'Subject reads -> Object ends in -m.',
        speakText: 'Salve! Lingua Latina.',
      },
      {
        id: 'la-fc-2',
        front: 'Three legal Latin phrases every law student knows: `Habeas corpus`, `Mens rea`, `Pro bono`',
        back: '**Habeas corpus** (unlawful detention check), **Mens rea** (guilty mind/intent), **Pro bono** (for the public good/free).',
        hint: 'Core Law vocabulary directly from Latin.',
      },
      {
        id: 'la-fc-3',
        front: 'Latin Anatomy directional pairs: `Anterior/Posterior`, `Superior/Inferior`, `Dexter/Sinister`',
        back: 'Front/Back · Above/Below · Right/Left.',
        hint: 'Instant nursing/medical terminology boost.',
      },
    ],
    challenges: [
      {
        id: 'la-q1',
        prompt: 'In *"Magister discipulum docet"* (The teacher teaches the student), who is receiving the teaching?',
        options: ['Magister', 'discipulum', 'docet', 'Cannot tell without English word order'],
        correctIndex: 1,
        explanation: '**discipulum** ends in `-um` (Accusative direct object), so the student is being taught regardless of word order!',
      },
      {
        id: 'la-q2',
        prompt: 'What does **Cogito, ergo sum** translate to?',
        options: ['Seize the day', 'I think, therefore I am', 'Know thyself', 'Always faithful'],
        correctIndex: 1,
        explanation: 'Descartes’ famous Latin maxim: *cogito* (I think), *ergo* (therefore), *sum* (I am).',
      },
    ],
  },
  {
    id: 'lang-italian',
    domain: 'language',
    name: 'Italian',
    subtitleTag: 'Italiano · Musical, Crisp & Expressive',
    speechLang: 'it-IT',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Ultra-regular rhythm and crystal-clear vowels—what you see written is almost always what you pronounce, plus shared roots with Spanish & French!',
    funMemoryTrick: 'C and G rule in 5 seconds: Before **E or I**, C is soft like **"ch"** (*ciao, cento*) and G is soft like **"j"** (*gelato*). Add **H** (`che`, `chi`, `ghe`) to make it hard **K/G**!',
    quickCheatSheet: `| Italian Phrase | Pronunciation | Meaning |
|---|---|---|
| **Ciao / Buongiorno** | *CHOW / bwohn-JOHR-noh* | Hi / Good morning |
| **Come stai? / Sto bene** | *KOH-meh STAH-ee* | How are you? / I am well |
| **Vorrei imparare veloce** | *vohr-RAY eem-pah-RAH-reh* | I would like to learn fast |
| **Quanto costa? / Grazie mille** | *KWAHN-toh KOH-stah* | How much? / Thanks a thousand |`,
    bestSources: [
      {
        title: 'Treccani Enciclopedia & Dizionario Italiano',
        url: 'https://www.treccani.it/vocabolario/',
        domain: 'treccani.it',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Authoritative Italian cultural dictionary and grammar portal.',
      },
      {
        title: 'Wellesley College Free Italian Open Course (edX Archive / Open)',
        url: 'https://open.umn.edu/opentextbooks/subjects/languages',
        domain: 'open.umn.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Open university textbooks and audio-assisted grammar modules.',
      },
    ],
    flashcards: [
      {
        id: 'it-fc-1',
        front: 'Pronounce `ciao` vs `chiave` (key) vs `chiesa` (church)',
        back: '`ciao` = **ch** (*chow*), `chiave` = hard **k** (*KYAH-veh*), `chiesa` = hard **k** (*KYEH-zah*).',
        hint: 'H keeps C/G hard!',
        speakText: 'Ciao! Buongiorno! Grazie mille!',
      },
      {
        id: 'it-fc-2',
        front: 'How do most Italian masculine `-o` and feminine `-a` nouns become plural?',
        back: '**`-o` -> `-i`** (*libro -> libri*), **`-a` -> `-e`** (*casa -> case*).',
        hint: 'No -s at the end like English/Spanish!',
        speakText: 'Un libro, due libri. Una casa, due case.',
      },
    ],
    challenges: [
      {
        id: 'it-q1',
        prompt: 'How is Italian **gnocchi** (`gn` + `o` + `cch`) pronounced?',
        options: ['guh-NO-chi', 'NYOHK-kee', 'NO-chee', 'ZNO-kee'],
        correctIndex: 1,
        explanation: '`gn` sounds like the Spanish `ñ` (*ny*), and `cch` stays a hard `k` sound before `i`!',
      },
    ],
  },
  {
    id: 'lang-french',
    domain: 'language',
    name: 'French',
    subtitleTag: 'Français · Global Diplomacy & 30%+ English Overlap',
    speechLang: 'fr-FR',
    difficulty: 'Core Track',
    oneLineHook: 'Nearly one-third of all English vocabulary came straight from French—just master nasal vowels and linking words (`liaison`) smoothly!',
    funMemoryTrick: 'In French, final consonants (**S, T, D, P, X, Z**) are usually **silent** unless followed by a vowel word (`CaReFuL` letters C, R, F, L are usually pronounced!).',
    quickCheatSheet: `| French Phrase | Pronunciation | Meaning |
|---|---|---|
| **Bonjour / Comment ça va ?** | *bohn-ZHOOR / koh-mahn sah VAH* | Hello / How is it going? |
| **Je voudrais... / Merci beaucoup** | *zhuh voo-DREH / mehr-SEE* | I would like... / Thank you very much |
| **Parlez-vous anglais ?** | *par-lay voo ahn-GLEH* | Do you speak English? |
| **C'est très utile** | *seh treh zoo-TEEL* | That is very useful |`,
    bestSources: [
      {
        title: 'TV5MONDE Apprendre le français (Official Free A1–B2)',
        url: 'https://apprendre.tv5monde.com/en',
        domain: 'apprendre.tv5monde.com',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Thousands of free interactive video exercises graded by CEFR level.',
      },
      {
        title: 'Carnegie Mellon OLI Free Elementary French',
        url: 'https://oli.cmu.edu/',
        domain: 'oli.cmu.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Research-backed open university modules with native dialogues.',
      },
    ],
    flashcards: [
      {
        id: 'fr-fc-1',
        front: 'What makes a French negation sandwich?',
        back: 'Wrap the verb with **`ne ... pas`**: *Je **ne** sais **pas*** ("I don’t know").',
        hint: 'Bread around the verb.',
        speakText: 'Bonjour, je ne sais pas. Merci beaucoup.',
      },
      {
        id: 'fr-fc-2',
        front: 'Why are `les amis` pronounced *"lay zah-mee"* instead of *"lay ah-mee"*?',
        back: '**Liaison**: a normally silent `-s` connects as a soft `z` sound before a word starting with a vowel.',
        hint: 'Keeps French flowing smoothly.',
        speakText: 'Les amis sont ici.',
      },
    ],
    challenges: [
      {
        id: 'fr-q1',
        prompt: 'Which letters at the end of a French word are most commonly PRONOUNCED?',
        options: ['S, T, D, X', 'C, R, F, L ("CaReFuL")', 'P, Z, G, H', 'All final letters are spoken'],
        correctIndex: 1,
        explanation: 'The "CaReFuL" mnemonic (`C, R, F, L`) helps learners spot final consonants that usually stay audible!',
      },
    ],
  },
  {
    id: 'lang-chinese',
    domain: 'language',
    name: 'Chinese (Mandarin)',
    subtitleTag: '中文 (普通话) · 4 Tones + Logic Lego Grammar',
    speechLang: 'zh-CN',
    difficulty: 'Core Track',
    oneLineHook: 'Zero verb conjugations, zero tense endings, zero plurals—Mandarin grammar combines building blocks like **Lego** (*"today + I + go"*), paired with 4 clean pitch tones!',
    funMemoryTrick: 'Visualize the 4 tones on a music staff: **1st (`mā`)** high flat robot · **2nd (`má`)** rising "Huh?!" question · **3rd (`mǎ`)** low dip-then-up · **4th (`mà`)** sharp karate chop down!',
    quickCheatSheet: `| Hanzi · Pinyin | Tone / Meaning | Lego Grammar Hack |
|---|---|---|
| **你好 · Nǐ hǎo** | 3rd+3rd (*Ní hǎo*) | Hello |
| **谢谢 · Xièxie** | 4th+neutral | Thank you |
| **我想学中文 · Wǒ xiǎng xué Zhōngwén** | *I + want + study + Chinese* | **No conjugations ever!** |
| **明天见 · Míngtiān jiàn** | *Tomorrow + see* | See you tomorrow |`,
    bestSources: [
      {
        title: 'MIT OpenCourseWare Chinese Courses (Free)',
        url: 'https://ocw.mit.edu/search/?q=Chinese',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Structured MIT Chinese syllabi, character sheets, and listening drills.',
      },
      {
        title: 'MDBG Chinese Dictionary & Radical Breakdown',
        url: 'https://www.mdbg.net/chinese/dictionary',
        domain: 'mdbg.net',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Free Pinyin, stroke-order animations, and character component decomposition.',
      },
    ],
    flashcards: [
      {
        id: 'zh-fc-1',
        front: 'Why are `wǒ qù` (I go), `zuótiān wǒ qù` (I went), and `míngtiān wǒ qù` (I will go) so fast to learn?',
        back: 'Mandarin verbs **never change form for tense or person** — you just drop a time word (`yesterday`/`tomorrow`) in front!',
        hint: 'Zero conjugation tables!',
        speakText: '你好，我想学中文。谢谢！',
      },
      {
        id: 'zh-fc-2',
        front: 'What does putting **吗 (ma)** at the end of ANY statement do?',
        back: 'Turns it instantly into a Yes/No question! (*Nǐ hǎo* = You good -> *Nǐ hǎo ma?* = How are you?)',
        hint: 'Verbal question mark.',
        speakText: '你好吗？我很好。',
      },
    ],
    challenges: [
      {
        id: 'zh-q1',
        prompt: 'Which character turns any Mandarin statement into a Yes/No question?',
        options: ['的 (de)', '吗 (ma)', '很 (hěn)', '是 (shì)'],
        correctIndex: 1,
        explanation: 'Adding **吗 (ma)** at the end transforms any sentence into a yes/no question instantly.',
      },
    ],
  },
  {
    id: 'lang-japanese',
    domain: 'language',
    name: 'Japanese',
    subtitleTag: '日本語 · Hiragana, Katakana & Polite Flow',
    speechLang: 'ja-JP',
    difficulty: 'Core Track',
    oneLineHook: 'Learn **Hiragana** (46 phonetic sounds, ~2 days) + particles (**は wa** topic, **を o** object, **か ka** question mark) and every sentence unlocks cleanly!',
    funMemoryTrick: 'Japanese puts the **verb LAST** and tags every noun with a 1-syllable particle sticker (`watashi WA` = as for me, `nihongo O` = Japanese [object], `benkyou shimasu` = study).',
    quickCheatSheet: `| Japanese · Romaji | Meaning | Quick Tip |
|---|---|---|
| **こんにちは · Konnichiwa** | Hello / Good afternoon | Polite everyday opener |
| **ありがとうございます · Arigatō gozaimasu** | Thank you politely | Always safe in any setting |
| **わかりました · Wakarimashita** | I understood / Got it! | '-masu' = present/future, '-mashita' = past |
| **これは何ですか · Kore wa nan desu ka?** | What is this? | **か (ka)** at end = spoken question mark! |`,
    bestSources: [
      {
        title: 'NHK World Easy Japanese (Free Audio & Video Lessons)',
        url: 'https://www.nhk.or.jp/lesson/en/',
        domain: 'nhk.or.jp',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Japan’s public broadcaster offers 48 completely free audio/script survival lessons.',
      },
      {
        title: 'Tae Kim’s Guide to Learning Japanese',
        url: 'https://guidetojapanese.org/learn/',
        domain: 'guidetojapanese.org',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Direct, logical Japanese grammar breakdown without textbook fluff.',
      },
    ],
    flashcards: [
      {
        id: 'ja-fc-1',
        front: 'What do the 3 Japanese scripts each do?',
        back: '**Hiragana** (あいう) = native grammar/endings · **Katakana** (アイウ) = foreign loanwords (*coffee = コーヒー*) · **Kanji** = meaning roots.',
        hint: 'Start with Hiragana first!',
        speakText: 'こんにちは！日本語を勉強しています。ありがとうございます！',
      },
      {
        id: 'ja-fc-2',
        front: 'Where does the verb ALWAYS sit in standard Japanese?',
        back: 'At the **very end** of the sentence, with particles marking nouns earlier.',
        hint: 'Subject + Object + VERB.',
        speakText: 'これは何ですか。わかりました。',
      },
    ],
    challenges: [
      {
        id: 'ja-q1',
        prompt: 'Which particle turns a polite Japanese `-masu` or `desu` sentence into a question?',
        options: ['は (wa)', 'か (ka)', 'の (no)', 'と (to)'],
        correctIndex: 1,
        explanation: 'Adding **か (ka)** at the end functions just like a question mark (`...desu ka?`).',
      },
    ],
  },
  {
    id: 'lang-portuguese',
    domain: 'language',
    name: 'Portuguese',
    subtitleTag: 'Português · Brazil & Portugal · 260M+ Speakers',
    speechLang: 'pt-BR',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Shares nearly 90% vocabulary overlap with Spanish, plus rich nasal vowels (`-ão`, like *coração*) and warm rhythmic cadence!',
    funMemoryTrick: 'Instant Portuguese converter from Spanish/English: `-ción` / `-tion` becomes **`-ção`** (*information -> informação*, *nation -> nação*)!',
    quickCheatSheet: `| Portuguese Phrase | Pronunciation (Brazil) | Meaning |
|---|---|---|
| **Olá / Tudo bem?** | *oh-LAH / TOO-doo beng* | Hello / Everything good? |
| **Muito obrigado / obrigada** | *MWEEN-too oh-bree-GAH-doo* | Thank you (m. speaker / f. speaker) |
| **Eu quero aprender rápido** | *eh-oo KEH-roo ah-prehn-DEHR* | I want to learn fast |
| **Com licença / Desculpa** | *kohn lee-SEN-sah* | Excuse me / Sorry |`,
    bestSources: [
      {
        title: 'Tá Falado — University of Texas Portuguese (Free Audio)',
        url: 'https://coerll.utexas.edu/coerll/project/ta-falado/',
        domain: 'coerll.utexas.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Free University of Texas pronunciation & grammar podcasts comparing Portuguese vs Spanish.',
      },
      {
        title: 'Instituto Camões Learn Portuguese Portal',
        url: 'https://www.instituto-camoes.pt/en',
        domain: 'instituto-camoes.pt',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Official Portuguese cultural language institute.',
      },
    ],
    flashcards: [
      {
        id: 'pt-fc-1',
        front: 'When do you say `obrigado` vs `obrigada`?',
        back: 'Matches the **speaker’s** gender: men say *obrigado*, women say *obrigada* ("much obliged").',
        hint: 'Reflects who is speaking!',
        speakText: 'Olá! Tudo bem? Muito obrigado!',
      },
      {
        id: 'pt-fc-2',
        front: 'What English ending matches Portuguese **`-ção`** (*ação, educação*)?',
        back: 'English **`-tion`** (and Spanish `-ción`).',
        hint: 'Instant vocabulary multiplier.',
        speakText: 'Educação, informação, programação.',
      },
    ],
    challenges: [
      {
        id: 'pt-q1',
        prompt: 'What is the most common casual greeting in Brazil meaning "All good?"',
        options: ['Tudo bem?', 'Muchas gracias', 'Bon appétit', 'Buonasera'],
        correctIndex: 0,
        explanation: '**Tudo bem?** ("Everything good?") — and the reply is almost always **"Tudo ótimo!"** or **"Tudo bem!"**.',
      },
    ],
  },
  {
    id: 'lang-korean',
    domain: 'language',
    name: 'Korean',
    subtitleTag: '한국어 · Hangul Alphabet in 60 Minutes',
    speechLang: 'ko-KR',
    difficulty: 'Beginner Friendly',
    oneLineHook: '**Hangul** was scientifically engineered so consonant shapes mimic your tongue/lips (`ㅁ` looks like lips for M, `ㄴ` like your tongue for N)—you can learn to read Korean signs in ONE sitting!',
    funMemoryTrick: 'Every Korean syllable packs 2–4 letters into a neat square block (Left-to-Right or Top-to-Bottom): **ㅎ+ㅏ+ㄴ = 한 (han)**, **ㄱ+ㅡ+ㄹ = 글 (geul)**!',
    quickCheatSheet: `| Korean · Romanization | Meaning | Smart Tip |
|---|---|---|
| **안녕하세요 · Annyeonghaseyo** | Hello (polite) | Classic all-day polite greeting |
| **감사합니다 · Gamsahamnida** | Thank you (formal) | 'ㅂ' before 'ㄴ' sounds like **m**! |
| **네 / 아니요 · Ne / Aniyo** | Yes / No | Short, crisp polite replies |
| **이거 뭐예요? · Igeo mwoyeyo?** | What is this? | Add '-요 (-yo)' at the end for instant politeness! |`,
    bestSources: [
      {
        title: 'King Sejong Institute (Nuri-Sejonghakdang Official Free Korean)',
        url: 'https://nuri.iksi.or.kr/front/main/main.do',
        domain: 'nuri.iksi.or.kr',
        sourceType: 'Cultural Institute',
        verified: true,
        whyBest: 'Official South Korean government-backed free textbooks, audio & interactive Hangul lessons.',
      },
      {
        title: 'HowToStudyKorean & MIT / Yonsei Open Resources',
        url: 'https://www.howtostudykorean.com/',
        domain: 'howtostudykorean.com',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Step-by-step Hangul reading guide and structured particle lessons.',
      },
    ],
    flashcards: [
      {
        id: 'ko-fc-1',
        front: 'What does `ㅇ` do at the START of a Hangul syllable like `아 (a)` vs the END like `방 (bang)`?',
        back: 'At the start, `ㅇ` is **silent** (vowel placeholder); at the bottom (`받침`), it sounds like **`-ng`**!',
        hint: 'Silent on top, "ng" on bottom.',
        speakText: '안녕하세요! 한국어 정말 재미있어요. 감사합니다!',
      },
      {
        id: 'ko-fc-2',
        front: 'What does ending a verb/noun with **`-요 (-yo)`** do in Korean?',
        back: 'Makes it **polite everyday Korean** — safe for teachers, shops, and new friends.',
        hint: 'Universal polite ending.',
        speakText: '네, 이해했어요. 이거 뭐예요?',
      },
    ],
    challenges: [
      {
        id: 'ko-q1',
        prompt: 'What sound does `ㅇ` make when placed at the TOP/LEFT start of a syllable block (`안`)?',
        options: ['G', 'M', 'Silent (holds place for vowel)', 'R/L'],
        correctIndex: 2,
        explanation: 'In Hangul, an initial `ㅇ` is silent so the syllable simply starts with the vowel sound (e.g. `아` = *a*, `안` = *an*).',
      },
    ],
  },

  // =========================================================================
  // CALCULUS (5 COMPLETE VISUAL INTERACTIVE TRACKS)
  // =========================================================================
  {
    id: 'calc-limits',
    domain: 'calculus',
    name: 'Calculus 1: Limits & Continuity',
    subtitleTag: 'Approaching Values & Asymptotes · $\\lim_{x \\to a} f(x)$',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Limits ignore what happens *at* $x=a$ and only ask: **"Where is the curve heading as $x$ creeps infinitesimally close to $a$ from BOTH sides?"**',
    funMemoryTrick: 'If plugging $x=a$ gives $\\frac{0}{0}$ (*indeterminate*), **Factor & Cancel** or rationalize with the conjugate—then plug in again!',
    quickCheatSheet: `$$\\lim_{x \\to a} f(x) = L \\iff \\lim_{x \\to a^-} f(x) = \\lim_{x \\to a^+} f(x) = L$$
- **Famous Trig Limit:** $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$
- **Continuity 3-Step Checklist at $x=a$:**
  1. $f(a)$ exists (no hole)
  2. $\\lim_{x \\to a} f(x)$ exists (left = right)
  3. $\\lim_{x \\to a} f(x) = f(a)$`,
    calculusPresetId: 'sine',
    bestSources: [
      {
        title: 'MIT OCW 18.01 Single Variable Calculus',
        url: 'https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full MIT lectures, recitation videos, and exam PDFs with worked solutions.',
      },
      {
        title: 'OpenStax Calculus Volume 1 (Peer-Reviewed Free Book)',
        url: 'https://openstax.org/details/books/calculus-volume-1',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Complete peer-reviewed textbook covering Limits, Continuity & Derivatives.',
      },
      {
        title: 'Paul’s Online Math Notes (Lamar University .edu)',
        url: 'https://tutorial.math.lamar.edu/Classes/CalcI/CalcI.aspx',
        domain: 'tutorial.math.lamar.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Student-favorite university cheat sheets with every algebraic limit trick worked step by step.',
      },
    ],
    flashcards: [
      {
        id: 'cl-fc-1',
        front: 'Evaluate $\\lim_{x \\to 2} \\frac{x^2 - 4}{x - 2}$',
        back: '**4** — Factor numerator $(x-2)(x+2)$, cancel $(x-2)$, then plug in $2 + 2 = 4$.',
        hint: 'Never stop at 0/0—factor first!',
      },
      {
        id: 'cl-fc-2',
        front: 'What is $\\lim_{x \\to 0} \\frac{\\sin(5x)}{x}$?',
        back: '**5** — Rewrite as $5 \\cdot \\frac{\\sin(5x)}{5x} \\to 5(1) = 5$.',
        hint: 'Use $\\lim_{u \\to 0} \\frac{\\sin u}{u} = 1$.',
      },
    ],
    challenges: [
      {
        id: 'cl-q1',
        prompt: 'What is $\\lim_{x \\to 3} \\frac{x^2 - 9}{x - 3}$?',
        options: ['0', 'Undefined (DNE)', '6', '9'],
        correctIndex: 2,
        explanation: '$\\frac{(x-3)(x+3)}{x-3} = x + 3 \\to 3 + 3 = 6$.',
      },
      {
        id: 'cl-q2',
        prompt: 'When does a jump discontinuity make a limit fail to exist at $x=a$?',
        options: [
          'When left-hand limit $\\neq$ right-hand limit',
          'Whenever $f(0) = 0$',
          'When the derivative is positive',
          'Only for quadratic functions',
        ],
        correctIndex: 0,
        explanation: 'A two-sided limit only exists if the curve approaches the exact same height from left and right.',
      },
    ],
  },
  {
    id: 'calc-derivatives',
    domain: 'calculus',
    name: 'Calculus 1: Derivatives & Chain Rule',
    subtitleTag: 'Instant Rate of Change & Slope · $f\'(x) = \\frac{dy}{dx}$',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'A derivative $f\'(x)$ is just the **instant speedometer & tangent slope** at one zoomed-in point on a curve.',
    funMemoryTrick: '**Chain Rule = Russian Dolls!** Differentiate the **OUTSIDE** wrapper leaving the inside untouched, then **MULTIPLY** by the derivative of the **INSIDE**.',
    quickCheatSheet: `- **Power Rule:** $\\frac{d}{dx}[x^n] = n x^{n-1}$
- **Product Rule:** $(fg)' = f'g + fg'$
- **Quotient Rule:** *"Low d-High minus High d-Low, square the bottom and away we go!"* $\\left(\\frac{f}{g}\\right)' = \\frac{g f' - f g'}{g^2}$
- **Chain Rule:** $\\frac{d}{dx}[f(g(x))] = f'(g(x)) \\cdot g'(x)$
- **Quick Hits:** $(e^x)' = e^x$, $(\\ln x)' = \\frac{1}{x}$, $(\\sin x)' = \\cos x$, $(\\cos x)' = -\\sin x$`,
    calculusPresetId: 'cubic',
    bestSources: [
      {
        title: 'Paul’s Online Math Notes: Derivatives',
        url: 'https://tutorial.math.lamar.edu/Classes/CalcI/DerivIntro.aspx',
        domain: 'tutorial.math.lamar.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Crystal-clear Chain Rule, Product Rule, and Implicit Differentiation walkthroughs.',
      },
      {
        title: 'MIT OCW 18.01 Differentiation Lectures',
        url: 'https://ocw.mit.edu/courses/18-01sc-single-variable-calculus-fall-2010/',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Geometric intuition plus rigorous exam problems.',
      },
    ],
    flashcards: [
      {
        id: 'cd-fc-1',
        front: 'Find $\\frac{d}{dx}[(3x^2 + 1)^5]$ using the Chain Rule',
        back: '$5(3x^2+1)^4 \\cdot (6x) = 30x(3x^2+1)^4$',
        hint: 'Derivative of outside $(\\cdot)^5$ times derivative of inside $3x^2+1$.',
      },
      {
        id: 'cd-fc-2',
        front: 'Why is the derivative of $e^{kx}$ equal to $k e^{kx}$?',
        back: 'Outer $(e^u)\' = e^u$ multiplied by inner $(kx)\' = k$.',
        hint: 'Exponential curves grow proportional to their own height!',
      },
    ],
    challenges: [
      {
        id: 'cd-q1',
        prompt: 'What is $\\frac{d}{dx}[\\sin(4x)]$?',
        options: ['$\\cos(4x)$', '$4\\cos(4x)$', '$-4\\cos(4x)$', '$4\\sin(4x)$'],
        correctIndex: 1,
        explanation: 'Outer derivative of $\\sin(u)$ is $\\cos(u)$, multiplied by inner $(4x)\' = 4$.',
      },
      {
        id: 'cd-q2',
        prompt: 'Where is a smooth curve horizontal (local peak or valley)?',
        options: ['Where $f(x) = 0$', 'Where $f\'(x) = 0$', 'Where $f\'\'(x) = 1$', 'At $x = 1$ always'],
        correctIndex: 1,
        explanation: 'A horizontal tangent line has slope $0$, so critical points occur where $f\'(x) = 0$ (or is undefined).',
      },
    ],
  },
  {
    id: 'calc-integrals',
    domain: 'calculus',
    name: 'Calculus 1 & 2: Integrals & FTC',
    subtitleTag: 'Area Under Curve & Antiderivatives · $\\int_a^b f(x)\\,dx$',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Integration slices area into ultra-thin rectangles and adds them up—and the **Fundamental Theorem** proves integration is the exact reverse of derivatives!',
    funMemoryTrick: '**LIATE** picks `u` for Integration by Parts ($\\int u\\,dv = uv - \\int v\\,du$): **L**ogs, **I**nverse trig, **A**lgebraic ($x^2$), **T**rig, **E**xponential!',
    quickCheatSheet: `$$\\int x^n\\,dx = \\frac{x^{n+1}}{n+1} + C \\quad (n \\neq -1)$$
$$\\text{Fundamental Theorem: } \\int_a^b f'(x)\\,dx = f(b) - f(a)$$
- **U-Substitution:** Spot an inside function $u = g(x)$ whose derivative $du = g'(x)\\,dx$ is sitting right next to it!`,
    calculusPresetId: 'quadratic',
    bestSources: [
      {
        title: 'OpenStax Calculus Volume 2 (Integration & Applications)',
        url: 'https://openstax.org/details/books/calculus-volume-2',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Free complete textbook on U-Substitution, Integration by Parts, and Volumes.',
      },
      {
        title: 'Paul’s Online Math Notes: Calculus II',
        url: 'https://tutorial.math.lamar.edu/Classes/CalcII/CalcII.aspx',
        domain: 'tutorial.math.lamar.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Best worked library of integration techniques anywhere.',
      },
    ],
    flashcards: [
      {
        id: 'ci-fc-1',
        front: 'What is $\\int \\frac{1}{x}\\,dx$ (watch out for the $n=-1$ trap!)?',
        back: '$\\ln|x| + C$ (Power rule fails because dividing by $n+1 = 0$ is impossible!).',
        hint: 'Reverse of $(\\ln x)\' = 1/x$.',
      },
      {
        id: 'ci-fc-2',
        front: 'In the Fundamental Theorem, why does adding $+C$ cancel in $\\int_a^b f(x)\\,dx$?',
        back: '$(F(b) + C) - (F(a) + C) = F(b) - F(a)$.',
        hint: 'Definite integrals give a single net signed area number!',
      },
    ],
    challenges: [
      {
        id: 'ci-q1',
        prompt: 'Evaluate $\\int_0^2 3x^2\\,dx$',
        options: ['6', '8', '12', '4'],
        correctIndex: 1,
        explanation: 'Antiderivative of $3x^2$ is $x^3$. Evaluate $2^3 - 0^3 = 8$.',
      },
      {
        id: 'ci-q2',
        prompt: 'Which choice of $u$ works cleanly for $\\int 2x e^{x^2}\\,dx$?',
        options: ['$u = e$', '$u = x^2$', '$u = 2x$', '$u = e^x$'],
        correctIndex: 1,
        explanation: 'Set $u = x^2$, so $du = 2x\\,dx$, turning the integral immediately into $\\int e^u\\,du = e^{x^2} + C$!',
      },
    ],
  },
  {
    id: 'calc-series-multivar',
    domain: 'calculus',
    name: 'Calculus 2 & 3: Series, Taylor & Multivariable',
    subtitleTag: 'Infinite Series, Gradients & Partial Derivatives · $\\nabla f$',
    speechLang: 'en-US',
    difficulty: 'Intermediate+',
    oneLineHook: '**Taylor Series** rebuilds curved functions out of infinite polynomials; **Multivariable Calculus** extends slope ($\\nabla f$ Gradient) to 3D hills & surfaces!',
    funMemoryTrick: '**Partial Derivative $\\frac{\\partial f}{\\partial x}$** is effortless: pretend every OTHER letter ($y, z$) is just a boring constant number like `5`, then differentiate $x$ normally!',
    quickCheatSheet: `$$e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!} = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots$$
$$\\text{Gradient Vector: } \\nabla f(x, y) = \\left\\langle \\frac{\\partial f}{\\partial x}, \\frac{\\partial f}{\\partial y} \\right\\rangle \\text{ (points steepest uphill!)}$$
- **Geometric Series Convergence:** $\\sum r^n$ converges to $\\frac{a}{1-r}$ whenever $|r| < 1$.`,
    calculusPresetId: 'exponential',
    bestSources: [
      {
        title: 'MIT OCW 18.02 Multivariable Calculus (Prof. Denis Auroux)',
        url: 'https://ocw.mit.edu/courses/18-02sc-multivariable-calculus-fall-2010/',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Legendary visual 3D multivariable lectures covering vectors, gradients, and Stokes’ Theorem.',
      },
      {
        title: 'OpenStax Calculus Volume 3',
        url: 'https://openstax.org/details/books/calculus-volume-3',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Complete peer-reviewed textbook for 3D vectors, partial derivatives, and multiple integrals.',
      },
    ],
    flashcards: [
      {
        id: 'cm-fc-1',
        front: 'In AI/Machine Learning, why does Gradient Descent move in direction $-\\nabla L$?',
        back: 'Because $+\\nabla L$ points steeply **uphill**, so $-\\nabla L$ points **steepest downhill** toward minimum loss!',
        hint: 'Calculus powers every neural network.',
      },
      {
        id: 'cm-fc-2',
        front: 'If $f(x,y) = x^3 y^2$, find $\\frac{\\partial f}{\\partial x}$',
        back: '$3x^2 y^2$ — treat $y^2$ like a frozen constant multiplier!',
        hint: 'Freeze all other variables.',
      },
    ],
    challenges: [
      {
        id: 'cm-q1',
        prompt: 'What is the partial derivative $\\frac{\\partial}{\\partial y}(5x^2 + 3xy + y^4)$?',
        options: ['$10x + 3y$', '$3x + 4y^3$', '$10x + 3x + 4y^3$', '$3xy + 4y^3$'],
        correctIndex: 1,
        explanation: 'Treating $x$ as a constant: $(5x^2)\' = 0$, $(3xy)\' = 3x$, $(y^4)\' = 4y^3$, giving $3x + 4y^3$.',
      },
    ],
  },

  // =========================================================================
  // TECH, AI, DATA SCIENCE & CYBERSECURITY
  // =========================================================================
  {
    id: 'tech-ai-ml',
    domain: 'coding',
    name: 'Artificial Intelligence & ML',
    subtitleTag: 'Neural Nets, Transformers, RAG & Evaluation',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Machine Learning learns weights via **Gradient Descent** to minimize error ($L(\\theta)$); **Transformers** power modern LLMs via parallel **Self-Attention** across tokens.',
    funMemoryTrick: '**Bias vs Variance:** **High Bias** = underfitting (too simple, misses the trend). **High Variance** = overfitting (memorizes noise, fails new exam questions)!',
    quickCheatSheet: `$$\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t) \\qquad \\text{Attention}(Q,K,V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V$$
- **F1 Score:** Harmonic mean balancing **Precision** (when it flags positive, is it right?) & **Recall** (did it catch all real positives?).
- **RAG (Retrieval-Augmented Generation):** Embed docs -> Vector top-K search -> Ground LLM answers in real citations.`,
    bestSources: [
      {
        title: 'Google Machine Learning Crash Course (Free)',
        url: 'https://developers.google.com/machine-learning/crash-course',
        domain: 'developers.google.com',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Google’s hands-on interactive ML curriculum with TensorFlow/PyTorch and Gemini modules.',
      },
      {
        title: 'NIST AI Risk Management Framework (AI RMF .gov)',
        url: 'https://www.nist.gov/itl/ai-risk-management-framework',
        domain: 'nist.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Federal U.S. standard for trustworthy, explainable, and secure AI engineering.',
      },
      {
        title: 'Stanford CS229 / Online Free AI Courses',
        url: 'https://online.stanford.edu/free-courses',
        domain: 'online.stanford.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'University foundations of supervised, unsupervised, and deep reinforcement learning.',
      },
    ],
    flashcards: [
      {
        id: 'ai-fc-1',
        front: 'Train/Validation/Test split — why NEVER tune hyperparameters on the Test set?',
        back: 'Tuning on the Test set leaks answers and hides overfitting, inflating reported accuracy.',
        hint: 'Test set = unseen final exam.',
      },
      {
        id: 'ai-fc-2',
        front: 'When is **Recall** more critical than Precision (e.g. cancer screening or fraud)?',
        back: 'When **False Negatives** (missing a real sick patient or breach) are far costlier than False Alarms.',
        hint: 'Recall catches every real positive.',
      },
    ],
    challenges: [
      {
        id: 'ai-q1',
        prompt: 'Your model scores 99% accuracy on training data but 62% on new validation data. What is happening?',
        options: ['Underfitting (High Bias)', 'Overfitting (High Variance)', 'Gradient explosion fixed', 'Perfect generalization'],
        correctIndex: 1,
        explanation: 'A huge gap between train and validation accuracy means the model memorized training noise (**overfitting**). Add regularization, dropout, or more data.',
      },
    ],
  },
  {
    id: 'tech-data-science',
    domain: 'coding',
    name: 'Data Science & Analytics',
    subtitleTag: 'Pandas, Tidy Data, EDA & Feature Pipelines',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: '80% of winning data work is **clean tidy tables** (1 variable per column, 1 observation per row), SQL joins, and asking unbiased questions.',
    funMemoryTrick: '**Simpson’s Paradox trap:** A trend visible in every separate subgroup can completely **flip** when lumped together—always check confounding variables!',
    quickCheatSheet: `\`\`\`python
import pandas as pd
summary = (
    df.dropna(subset=["revenue"])
      .groupby("segment", as_index=False)
      .agg(avg_rev=("revenue", "mean"), orders=("id", "count"))
      .sort_values("avg_rev", ascending=False)
)
\`\`\`
- **Mean vs Median:** Skewed salaries/prices -> always report **Median & IQR** (not Mean!).`,
    bestSources: [
      {
        title: 'Kaggle Free Data Science & Pandas Courses',
        url: 'https://www.kaggle.com/learn',
        domain: 'kaggle.com',
        sourceType: 'Interactive Visual Media',
        verified: false,
        whyBest: 'Hands-on browser notebooks for Pandas, Data Cleaning, Feature Engineering & Visualization.',
      },
      {
        title: 'MIT OCW Introduction to Computational Thinking & Data Science',
        url: 'https://ocw.mit.edu/courses/6-0002-introduction-to-computational-thinking-and-data-science-fall-2016/',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full MIT curriculum covering Monte Carlo simulation, regression, and clustering.',
      },
    ],
    flashcards: [
      {
        id: 'ds-fc-1',
        front: 'Median vs Mean when housing prices include one $50M mansion?',
        back: 'Use the **Median** — extreme outliers pull the Mean sharply upward while Median stays robust.',
        hint: '50th percentile ignores outliers.',
      },
    ],
    challenges: [
      {
        id: 'ds-q1',
        prompt: 'What are the 3 rules of **Tidy Data** (Hadley Wickham)?',
        options: [
          'Every file has JSON only',
          'Each variable is a column, each observation is a row, each value is a cell',
          'All numbers are rounded to integers',
          'No nulls allowed anywhere',
        ],
        correctIndex: 1,
        explanation: 'Tidy Data ensures columns = variables and rows = observations, making filtering, grouping, and plotting trivial.',
      },
    ],
  },
  {
    id: 'tech-cybersecurity',
    domain: 'coding',
    name: 'Cybersecurity & CS Systems',
    subtitleTag: 'CIA Triad, Zero Trust, OWASP & Algorithms',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Every security control protects **Confidentiality** (secrets), **Integrity** (no tampering), or **Availability** (uptime) under **Zero Trust: Never trust, always verify**.',
    funMemoryTrick: '**Hash vs Encrypt:** **Hashing** (SHA-256, Argon2) is a **1-way blender** for passwords—cannot reverse it! **Encryption** (AES, TLS) uses a key so authorized people can unlock it back.',
    quickCheatSheet: `- **CIA Triad:** Confidentiality (Encryption/IAM) · Integrity (HMAC/SHA-256) · Availability (Redundancy/DDoS protection)
- **Top Web Defenses:** Parameterized SQL queries (stops SQLi) · Escaped DOM output + CSP (stops XSS) · MFA + least privilege
- **Big-O Speed Order:** $O(1) < O(\\log n) < O(n) < O(n\\log n) < O(n^2)$`,
    bestSources: [
      {
        title: 'CISA Free Cybersecurity Training (.gov)',
        url: 'https://www.cisa.gov/cybersecurity-training-exercises',
        domain: 'cisa.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official federal defense playbooks, Zero Trust architecture, and NICE cybersecurity roles.',
      },
      {
        title: 'Harvard CS50 Cybersecurity (Free University Course)',
        url: 'https://cs50.harvard.edu/cybersecurity/',
        domain: 'cs50.harvard.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Explains encryption, 2FA, SQL injection, and network defense with crisp clarity.',
      },
      {
        title: 'OWASP Top 10 Web Security Risks',
        url: 'https://owasp.org/www-project-top-ten/',
        domain: 'owasp.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Global industry standard for securing web apps and APIs.',
      },
    ],
    flashcards: [
      {
        id: 'sec-fc-1',
        front: 'What prevents **SQL Injection** cleanly in backend code?',
        back: '**Parameterized queries / prepared statements**—SQL treats user input strictly as data, never executable code.',
        hint: 'Never concatenate raw strings into SQL.',
      },
      {
        id: 'sec-fc-2',
        front: 'Symmetric (AES-256) vs Asymmetric (RSA/ECDSA) encryption?',
        back: '**Symmetric** uses 1 shared secret key (super fast for bulk data); **Asymmetric** uses Public/Private key pairs (key exchange & digital signatures).',
        hint: 'TLS uses both together!',
      },
    ],
    challenges: [
      {
        id: 'sec-q1',
        prompt: 'Which cryptographic tool should verify that a downloaded software file was NOT tampered with?',
        options: ['Base64 encoding', 'SHA-256 cryptographic hash', 'ZIP compression', 'URL shortener'],
        correctIndex: 1,
        explanation: 'A cryptographic hash (SHA-256) changes completely if even 1 bit of the file is altered, verifying **Integrity**.',
      },
    ],
  },

  // =========================================================================
  // ADDITIONAL MATHEMATICS: ALGEBRA & STATISTICS
  // =========================================================================
  {
    id: 'math-algebra',
    domain: 'calculus',
    name: 'Algebra & Linear Systems',
    subtitleTag: 'Quadratics, Logs, Exponents & Matrices · $ax^2+bx+c=0$',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Algebra tracks balance across `=`: invert operations cleanly (`+` <-> `-`, `\\times` <-> `\\div`, `b^x` <-> `\\log_b`) and use matrices to solve many equations at once.',
    funMemoryTrick: '**Logarithms ask ONE question:** *"What exponent turns base $b$ into $y$?"* So $\\log_2(8) = 3$ literally just means $2^3 = 8$!',
    quickCheatSheet: `$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} \\qquad \\text{Vertex: } h = -\\frac{b}{2a}$$
- **Discriminant $\\Delta = b^2 - 4ac$:** $>0$ gives 2 real roots · $=0$ gives 1 repeated root · $<0$ gives complex roots
- **Log Rules:** $\\log(AB) = \\log A + \\log B$ · $\\log(A^k) = k\\log A$`,
    calculusPresetId: 'quadratic',
    bestSources: [
      {
        title: 'OpenStax College Algebra 2e (Free Peer-Reviewed Book)',
        url: 'https://openstax.org/details/books/college-algebra-2e',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Complete college algebra textbook with worked examples and practice sets.',
      },
      {
        title: 'Paul’s Online Math Notes: Algebra',
        url: 'https://tutorial.math.lamar.edu/Classes/Alg/Alg.aspx',
        domain: 'tutorial.math.lamar.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Fast reference sheets for factoring, logarithms, systems of equations, and inequalities.',
      },
    ],
    flashcards: [
      {
        id: 'alg-fc-1',
        front: 'What is $\\log_{10}(1000)$?',
        back: '**3** — because $10^3 = 1000$.',
        hint: 'Logs solve for the exponent.',
      },
      {
        id: 'alg-fc-2',
        front: 'Slope-intercept line equation $y = mx + b$ — what are $m$ and $b$?',
        back: '$m$ is **slope (rise/run)** and $b$ is the **y-intercept** where $x=0$.',
        hint: 'm moves, b begins on the y-axis.',
      },
    ],
    challenges: [
      {
        id: 'alg-q1',
        prompt: 'What are the solutions to $x^2 - 5x + 6 = 0$?',
        options: ['$x = -2, -3$', '$x = 2, 3$', '$x = 1, 6$', '$x = -1, 6$'],
        correctIndex: 1,
        explanation: 'Factor into $(x - 2)(x - 3) = 0$, giving $x = 2$ and $x = 3$.',
      },
    ],
  },
  {
    id: 'math-statistics',
    domain: 'calculus',
    name: 'Statistics & Probability',
    subtitleTag: 'Z-Scores, Bayes Theorem, p-Values & Regression',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Statistics separates **real signal** from **random noise** using distributions, confidence intervals, and Bayes updates.',
    funMemoryTrick: '**Empirical 68-95-99.7 Rule:** In a Bell Curve, **68%** fall within $\\pm 1\\sigma$, **95%** within $\\pm 2\\sigma$, and **99.7%** within $\\pm 3\\sigma$!',
    quickCheatSheet: `$$z = \\frac{x - \\mu}{\\sigma} \\qquad P(A|B) = \\frac{P(B|A)\\,P(A)}{P(B)}$$
- **95% Confidence Interval:** Estimate $\\pm 1.96 \\cdot SE$
- **p-value Meaning:** Probability of seeing data at least this extreme *if the Null Hypothesis ($H_0$) were true*. ($p < 0.05$ rejects $H_0$ — NOT "proof $H_0$ is 95% true"!)`,
    calculusPresetId: 'bell',
    bestSources: [
      {
        title: 'OpenStax Introductory Statistics 2e (Free Peer-Reviewed Book)',
        url: 'https://openstax.org/details/books/introductory-statistics-2e',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Full college statistics textbook covering probability, ANOVA, chi-square, and regression.',
      },
      {
        title: 'NIST Engineering Statistics Handbook (.gov)',
        url: 'https://www.itl.nist.gov/div898/handbook/',
        domain: 'itl.nist.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Authoritative U.S. government handbook on experimental design and statistical inference.',
      },
    ],
    flashcards: [
      {
        id: 'stat-fc-1',
        front: 'What does a correlation $r = 0.85$ NOT prove?',
        back: '**Causation!** Hidden confounding variables or reverse causality can drive $r$ high.',
        hint: 'Ice cream sales & drowning both rise in summer.',
      },
      {
        id: 'stat-fc-2',
        front: 'Type I Error vs Type II Error?',
        back: '**Type I ($\\alpha$)** = False Positive (convicting innocent $H_0$); **Type II ($\\beta$)** = False Negative (missing real effect).',
        hint: 'Alpha = False Alarm.',
      },
    ],
    challenges: [
      {
        id: 'stat-q1',
        prompt: 'In a normal distribution ($\\mu = 70, \\sigma = 10$), roughly what % of scores fall between 60 and 80?',
        options: ['50%', '68%', '95%', '99.7%'],
        correctIndex: 1,
        explanation: '60 to 80 is $\\mu \\pm 1\\sigma$, which captures ~68% of a normal bell curve.',
      },
    ],
  },

  // =========================================================================
  // GRAMMAR, CITATIONS & EDUCATION (ACADEMICS DOMAIN)
  // =========================================================================
  {
    id: 'acad-grammar-citations',
    domain: 'academics',
    name: 'Grammar, Rhetoric & Citations (APA / MLA / Chicago)',
    subtitleTag: 'Scholarly Writing, Mechanics & Zero-Plagiarism Referencing',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'Great academic writing balances **crisp active verbs**, **clean punctuation** (semicolons join full sentences; commas never splice two!), and exact **APA 7 / MLA 9 / Chicago / IEEE** citations.',
    funMemoryTrick: '**FANBOYS Comma Rule:** To join two full sentences, use **comma + FANBOYS** (*For, And, Nor, But, Or, Yet, So*) OR a **semicolon `;`** alone—NEVER a bare comma alone!',
    quickCheatSheet: `| Style | In-Text Citation | Reference / Works Cited Template |
|---|---|---|
| **APA 7th** *(Nursing/Psych/Biz)* | (Author, 2026, p. 14) | Author, A. A. (2026). *Title of book or article*. Publisher / *Journal*, 12(2), 14–22. https://doi.org/... |
| **MLA 9th** *(English/Humanities)* | (Author 14) | Author Last, First. "Article Title." *Journal*, vol. 12, no. 2, 2026, pp. 14–22. |
| **IEEE** *(Engineering/CS)* | [1] | [1] A. Author, "Paper title," *IEEE Trans.*, vol. 8, pp. 10–18, 2026. |

- **Grammar Quick Fixes:**
  - *Affect* = Verb (Action) · *Effect* = Noun (Result)
  - *Active Voice:* **"Researchers measured cortisol"** beats passive *"Cortisol was measured."*`,
    bestSources: [
      {
        title: 'Purdue OWL (Online Writing Lab — APA, MLA, Chicago, Grammar)',
        url: 'https://owl.purdue.edu/owl/research_and_citation/resources.html',
        domain: 'owl.purdue.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'University gold standard for APA 7th, MLA 9th, Chicago, IEEE, and grammar mechanics.',
      },
      {
        title: 'Official APA Style Guidelines (apastyle.apa.org)',
        url: 'https://apastyle.apa.org/style-grammar-guidelines',
        domain: 'apastyle.apa.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Authoritative APA 7th bias-free language, citations, and formatting examples.',
      },
      {
        title: 'Official MLA Style Center (style.mla.org)',
        url: 'https://style.mla.org/',
        domain: 'style.mla.org',
        sourceType: 'Official Docs',
        verified: true,
        whyBest: 'Official Modern Language Association Works Cited container templates.',
      },
    ],
    flashcards: [
      {
        id: 'gram-fc-1',
        front: 'Fix the comma splice: "I read the chapter, I aced the quiz."',
        back: 'Use a semicolon (`chapter; I aced`), period, or FANBOYS conjunction (`chapter, so I aced`).',
        hint: 'Never join two independent clauses with just a comma.',
      },
      {
        id: 'gram-fc-2',
        front: 'APA 7th vs MLA 9th in-text citation for a quote by Lee in 2025 on page 8?',
        back: '**APA:** `(Lee, 2025, p. 8)` · **MLA:** `(Lee 8)` (no comma, no year, no "p.").',
        hint: 'APA emphasizes year; MLA emphasizes page number.',
      },
      {
        id: 'gram-fc-3',
        front: 'When do you use `it’s` vs `its`?',
        back: '**`it’s`** ONLY means *"it is"* or *"it has"*. **`its`** shows possession (*"The AI updated its weights"*).',
        hint: 'Expand it to "it is" to test!',
      },
    ],
    challenges: [
      {
        id: 'gram-q1',
        prompt: 'Which in-text citation follows official **APA 7th** rules for two authors (Patel and Diaz, 2026)?',
        options: [
          '(Patel and Diaz 24)',
          '(Patel & Diaz, 2026)',
          '(Patel, Diaz: 2026)',
          '[Patel & Diaz]',
        ],
        correctIndex: 1,
        explanation: 'Inside parentheses, APA 7th uses an ampersand `&` plus a comma and year: `(Patel & Diaz, 2026)`.',
      },
      {
        id: 'gram-q2',
        prompt: 'Choose the sentence WITHOUT a dangling modifier:',
        options: [
          'Walking into the lab, the microscope fell off the table.',
          'Walking into the lab, Maya noticed the microscope near the edge.',
          'After studying all night, the exam felt easier to the coffee.',
          'Having written the code, the bug disappeared by itself.',
        ],
        correctIndex: 1,
        explanation: 'The subject immediately following the introductory phrase ("Walking into the lab") must be the person doing the walking (**Maya**).',
      },
    ],
  },
  {
    id: 'acad-special-ed',
    domain: 'academics',
    name: 'Special Education (IDEA, IEPs & UDL)',
    subtitleTag: 'FAPE, LRE, Accommodations vs Modifications & Behavior Supports',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: '**IDEA** guarantees every eligible student a **Free Appropriate Public Education (FAPE)** in the **Least Restrictive Environment (LRE)** guided by measurable **IEP** goals and **Universal Design for Learning (UDL)**.',
    funMemoryTrick: '**Accommodation vs Modification:** **Accommodation** changes **HOW** a student learns/shows mastery (extra time, text-to-speech, same grade standard). **Modification** changes **WHAT** is expected (reduced/altered curriculum standard).',
    quickCheatSheet: `- **IDEA Core Pillars:** Child Find · Evaluation · IEP (measurable annual goals) · FAPE · LRE · Procedural Safeguards
- **UDL 3 Principles (CAST):** Multiple Means of **Engagement** (Why) · **Representation** (What) · **Action & Expression** (How)
- **PBIS & FBA/BIP:** Identify Antecedent -> Behavior -> Consequence (**ABC data**) to teach replacement skills, not just punish.`,
    bestSources: [
      {
        title: 'U.S. Dept. of Education: Individuals with Disabilities Education Act (IDEA .gov)',
        url: 'https://sites.ed.gov/idea/',
        domain: 'sites.ed.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official federal special education statute, IEP regulations, and parent/educator guides.',
      },
      {
        title: 'IRIS Center — Vanderbilt University (Free Evidence-Based Modules)',
        url: 'https://iris.peabody.vanderbilt.edu/',
        domain: 'iris.peabody.vanderbilt.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Nationally funded free modules on IEPs, Differentiated Instruction, RTI/MTSS, and PBIS.',
      },
      {
        title: 'What Works Clearinghouse (IES .gov)',
        url: 'https://ies.ed.gov/ncee/wwc/',
        domain: 'ies.ed.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Federal peer-reviewed evidence ratings for classroom interventions.',
      },
    ],
    flashcards: [
      {
        id: 'sped-fc-1',
        front: 'IEP (IDEA) vs Section 504 Plan — Key Difference?',
        back: '**IEP** requires specialized instruction under 13 IDEA categories; **Section 504** provides accommodations for any disability substantially limiting a major life activity.',
        hint: 'Specialized instruction vs Equal access.',
      },
      {
        id: 'sped-fc-2',
        front: 'What does **LRE (Least Restrictive Environment)** mean?',
        back: 'Educating students with disabilities alongside peers **without** disabilities to the maximum extent appropriate.',
        hint: 'Default to inclusion first with supports.',
      },
    ],
    challenges: [
      {
        id: 'sped-q1',
        prompt: 'Providing a student with dyslexia audio narration for the exact same 5th-grade history test is an example of:',
        options: ['A Curriculum Modification', 'An Accommodation', 'Restrictive Placement', 'Expulsion'],
        correctIndex: 1,
        explanation: 'Audio narration changes **how** the student accesses the material while holding the exact same grade-level learning standard (**Accommodation**).',
      },
    ],
  },
  {
    id: 'acad-stem-ece',
    domain: 'academics',
    name: 'STEM Teaching & Early Childhood / Elementary Ed',
    subtitleTag: '5E Inquiry, Science of Reading, Phonics & Developmental Play',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: 'In **Early Childhood**, **Science of Reading** pairs phonemic awareness + explicit phonics + rich comprehension; in **STEM Teaching**, the **5E Model** turns memorization into hands-on discovery.',
    funMemoryTrick: '**Bloom + 5E STEM Hook:** Engage -> Explore -> Explain -> Elaborate -> Evaluate! Always let kids **Explore before Explain** so formulas answer a curiosity they just felt!',
    quickCheatSheet: `- **Science of Reading (Scarborough’s Rope):** Word Recognition (Phonological Awareness, Decoding, Sight) $\\times$ Language Comprehension (Background, Vocab, Reasoning)
- **Child Development Foundations:** Piaget (Sensorimotor -> Preoperational -> Concrete -> Formal) & Vygotsky (**Zone of Proximal Development + Scaffolding**)
- **STEM NGSS 3 Dimensions:** Disciplinary Core Ideas + Science/Engineering Practices + Crosscutting Concepts.`,
    bestSources: [
      {
        title: 'STEM Teaching Tools (University of Washington / NSF)',
        url: 'https://stemteachingtools.org/',
        domain: 'stemteachingtools.org',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Concise NSF-backed research briefs on equitable, phenomenon-based STEM & NGSS teaching.',
      },
      {
        title: 'Institute of Education Sciences (IES) Reading & Early Childhood Guides (.gov)',
        url: 'https://ies.ed.gov/ncee/wwc/PracticeGuides',
        domain: 'ies.ed.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Free evidence-backed federal educator practice guides for foundational literacy & math.',
      },
    ],
    flashcards: [
      {
        id: 'ece-fc-1',
        front: 'What is Vygotsky’s **Zone of Proximal Development (ZPD)**?',
        back: 'The sweet spot of tasks a learner cannot yet solve alone—but **can master with targeted teacher scaffolding**.',
        hint: 'Too easy = boredom, ZPD = growth with a bridge.',
      },
    ],
    challenges: [
      {
        id: 'ece-q1',
        prompt: 'In the **5E STEM Instructional Model**, which phase comes BEFORE formal teacher vocabulary definitions?',
        options: ['Evaluate', 'Explore (hands-on phenomenon trial)', 'Final Exam', 'Silently copying notes'],
        correctIndex: 1,
        explanation: 'Students first **Engage & Explore** the phenomenon with hands-on models so formal **Explain** concepts stick deeply.',
      },
    ],
  },

  // =========================================================================
  // BUSINESS, ENGINEERING & HEALTHCARE (PROFESSIONS DOMAIN)
  // =========================================================================
  {
    id: 'biz-accounting-finance',
    domain: 'professions',
    name: 'Accounting & Finance',
    subtitleTag: 'Balance Sheet, Debits/Credits, Cash Flow & DCF Valuation',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Everything balances on ONE golden identity: **Assets = Liabilities + Equity**. Finance simply asks: **"What are future cash flows worth today?"**',
    funMemoryTrick: '**DEAD CLIC** locks Debits & Credits forever! **D**ebits increase **E**xpenses, **A**ssets, **D**ividends. **C**redits increase **L**iabilities, **I**ncome (Revenue), **C**apital (Equity)!',
    quickCheatSheet: `$$\\text{Assets} = \\text{Liabilities} + \\text{Equity} \\qquad NPV = \\sum_{t=1}^{n} \\frac{CF_t}{(1+r)^t} - CF_0$$
- **3 Financial Statements Link:** Net Income flows from Income Statement -> Retained Earnings (Balance Sheet) -> Operating Cash Flow (Cash Flow Statement).
- **WACC / Time Value of Money:** A dollar today beats a dollar tomorrow because of opportunity cost & inflation.`,
    bestSources: [
      {
        title: 'OpenStax Principles of Accounting & Finance (Free Textbooks)',
        url: 'https://openstax.org/subjects/business',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Full peer-reviewed textbooks covering Financial Accounting, Managerial Accounting & Corporate Finance.',
      },
      {
        title: 'SEC EDGAR Real Public Company 10-K Filings (.gov)',
        url: 'https://www.sec.gov/edgar/searchedgar/companysearch',
        domain: 'sec.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official U.S. government filings of real Balance Sheets, Income Statements, and Cash Flows.',
      },
      {
        title: 'MIT OCW Finance Theory (Sloan School of Management)',
        url: 'https://ocw.mit.edu/courses/15-401-finance-theory-i-fall-2008/',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full MIT Sloan valuation, CAPM, and capital markets lectures.',
      },
    ],
    flashcards: [
      {
        id: 'acc-fc-1',
        front: 'If you buy $5,000 of equipment with cash, what happens to Total Assets?',
        back: '**Unchanged!** Equipment (Asset) increases +$5,000 and Cash (Asset) decreases -$5,000.',
        hint: 'Check the A = L + E equation.',
      },
      {
        id: 'acc-fc-2',
        front: 'Why can a profitable company still go bankrupt?',
        back: '**Negative Cash Flow!** Accrual revenue booked before customers pay leaves zero cash for payroll/rent.',
        hint: 'Cash is king—check Cash Flow from Operations.',
      },
    ],
    challenges: [
      {
        id: 'acc-q1',
        prompt: 'Using DEAD CLIC, how do you record $1,200 Cash received for consulting Revenue earned?',
        options: [
          'Credit Cash $1,200 / Debit Revenue $1,200',
          'Debit Cash $1,200 / Credit Revenue $1,200',
          'Credit Assets / Debit Equity',
          'Debit Liabilities / Credit Cash',
        ],
        correctIndex: 1,
        explanation: 'Cash is an **Asset** (increases with **Debit**); Revenue is **Income** (increases with **Credit**).',
      },
    ],
  },
  {
    id: 'biz-economics',
    domain: 'professions',
    name: 'Economics (Micro & Macro)',
    subtitleTag: 'Supply/Demand, Elasticity, GDP, Inflation & Monetary Policy',
    speechLang: 'en-US',
    difficulty: 'Beginner Friendly',
    oneLineHook: '**Microeconomics** studies incentives & prices at the edge (*marginal benefit >= marginal cost*); **Macroeconomics** steers whole-economy growth, jobs & inflation.',
    funMemoryTrick: '**Shift vs Slide:** A change in the good’s OWN price **slides** along the existing Demand curve. Income, tastes, or competitor prices **SHIFT** the entire curve left or right!',
    quickCheatSheet: `$$GDP = C + I + G + (X - M) \\qquad \\text{Price Elasticity } E_d = \\frac{\\%\\Delta Q_d}{\\%\\Delta P}$$
- **Fiscal Policy (Congress/Gov):** Taxes & government spending ($G$).
- **Monetary Policy (Federal Reserve):** Interest rates & money supply to balance **low unemployment** + **stable ~2% inflation**.`,
    bestSources: [
      {
        title: 'Federal Reserve Economic Data (FRED .gov / St. Louis Fed)',
        url: 'https://fred.stlouisfed.org/',
        domain: 'fred.stlouisfed.org',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Over 800,000 live real-world charts on inflation (CPI), GDP, Fed Funds rate & unemployment.',
      },
      {
        title: 'OpenStax Principles of Economics 3e (Free Textbook)',
        url: 'https://openstax.org/details/books/principles-economics-3e',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Complete peer-reviewed Micro & Macro university textbook.',
      },
      {
        title: 'U.S. Bureau of Labor Statistics (BLS.gov)',
        url: 'https://www.bls.gov/',
        domain: 'bls.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Primary official U.S. inflation, CPI, and wage/occupation datasets.',
      },
    ],
    flashcards: [
      {
        id: 'econ-fc-1',
        front: 'What happens if the government sets a binding **Price Ceiling** BELOW market equilibrium (e.g. rent cap)?',
        back: '**Shortage** — Quantity demanded exceeds quantity supplied at the artificially low price.',
        hint: 'Ceiling keeps price artificially low.',
      },
      {
        id: 'econ-fc-2',
        front: 'To cool down high inflation, does the Federal Reserve raise or cut interest rates?',
        back: '**Raise rates** (contractionary monetary policy) to slow borrowing and aggregate demand.',
        hint: 'Higher borrowing cost cools spending.',
      },
    ],
    challenges: [
      {
        id: 'econ-q1',
        prompt: 'What is **Opportunity Cost**?',
        options: [
          'Only the dollar price printed on a receipt',
          'The value of the next best alternative given up when making a choice',
          'Total sunk cost from last year',
          'Corporate income tax rate',
        ],
        correctIndex: 1,
        explanation: 'Every choice costs whatever next-best option you sacrificed (time, money, or career path).',
      },
    ],
  },
  {
    id: 'biz-ops-supply-analytics',
    domain: 'professions',
    name: 'Supply Chain, Operations & Business Analytics / IS',
    subtitleTag: 'Little’s Law, Lean Six Sigma, ERP, BI Dashboards & Strategy',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'Operations turns inputs into customer value with minimal **wait time, defects & inventory**; Information Systems & Business Analytics turn ERP/SQL data into real-time decisions.',
    funMemoryTrick: '**Bullwhip Effect:** Tiny 5% retail demand ripples amplify into massive 40% swings upstream at suppliers—fix it by **sharing live POS data & smaller frequent orders**!',
    quickCheatSheet: `$$\\text{Little's Law: } L = \\lambda \\cdot W \\quad (\\text{WIP Inventory} = \\text{Throughput Rate} \\times \\text{Lead Time})$$
- **Lean 7 Wastes (TIMWOOD):** Transport · Inventory · Motion · Waiting · Overproduction · Overprocessing · Defects
- **Information Systems Core:** ERP (SAP/NetSuite single source of truth) -> ETL -> Cloud Warehouse -> BI KPIs (OTIF, Inventory Turns, CAC/LTV).`,
    bestSources: [
      {
        title: 'MIT OCW Supply Chain & Operations Management (MIT Sloan)',
        url: 'https://ocw.mit.edu/search/?q=supply+chain',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'MIT’s top-ranked logistics, forecasting, and inventory optimization courses free online.',
      },
      {
        title: 'OpenStax Organizational Behavior & Business Ethics / Intro to Business',
        url: 'https://openstax.org/subjects/business',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Authoritative business operations, management, and information systems textbooks.',
      },
    ],
    flashcards: [
      {
        id: 'ops-fc-1',
        front: 'By **Little’s Law ($L = \\lambda W$)**, if a warehouse holds 600 orders ($L$) and ships 100/day ($\\lambda$), what is average Lead Time ($W$)?',
        back: '**6 days** ($W = L / \\lambda = 600 / 100 = 6$).',
        hint: 'Divide Work-in-Process by Throughput.',
      },
    ],
    challenges: [
      {
        id: 'ops-q1',
        prompt: 'What primarily causes the **Bullwhip Effect** in global supply chains?',
        options: [
          'Distorted forecasts & large batch ordering without shared real-time demand data',
          'Too much transparency between factories and stores',
          'Having zero safety stock everywhere',
          'Daily electric truck deliveries',
        ],
        correctIndex: 0,
        explanation: 'Each tier pads forecasts and batches orders independently; sharing real-time demand flattens the whip.',
      },
    ],
  },
  {
    id: 'eng-elec-mech-robotics',
    domain: 'professions',
    name: 'Electrical, Mechanical & Robotics Engineering',
    subtitleTag: 'Circuits ($V=IR$), Statics, Dynamics, Thermodynamics & PID Control',
    speechLang: 'en-US',
    difficulty: 'Intermediate+',
    oneLineHook: '**Electrical** moves energy/signals ($V=IR$, Kirchhoff); **Mechanical** handles forces, torque & heat ($\\Sigma F=ma$); **Robotics** fuses sensors + **PID control loops** to act cleanly in the physical world.',
    funMemoryTrick: '**PID Robot Control in 1 Sentence:** **P** fixes *current error* (how far off), **I** fixes *past accumulated drift*, and **D** damps *future overshoot* like shock absorbers!',
    quickCheatSheet: `$$V = I R \\qquad P = V I \\qquad \\Sigma F = m a \\qquad \\tau = r \\times F$$
- **Kirchhoff’s Laws:** Current into a junction = Current out (**KCL**) · Voltage around any closed loop sums to 0 (**KVL**).
- **Robot Forward Kinematics:** Joint angles $(\\theta_1, \\theta_2)$ -> exact $(x, y, z)$ gripper pose via transformation matrices.`,
    bestSources: [
      {
        title: 'MIT OCW Electrical, Mechanical & Robotics Courses',
        url: 'https://ocw.mit.edu/search/?q=robotics+circuits+mechanics',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full MIT engineering problem sets across 6.002 Circuits, 2.001 Mechanics, and Robotics.',
      },
      {
        title: 'All About Circuits & PhET Circuit Construction Lab',
        url: 'https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc',
        domain: 'phet.colorado.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'University interactive circuit & physics simulators built for instant intuition.',
      },
    ],
    flashcards: [
      {
        id: 'eng1-fc-1',
        front: 'Two $10\\,\\Omega$ resistors in **Parallel** vs **Series** — which gives lower total resistance?',
        back: '**Parallel** ($5\\,\\Omega$)! Adding another parallel lane lets MORE current flow ($R_{\\text{eq}} = 10/2 = 5\\,\\Omega$), whereas Series adds to $20\\,\\Omega$.',
        hint: 'Opening a second highway lane lowers traffic resistance.',
      },
      {
        id: 'eng1-fc-2',
        front: 'In a Robotics PID controller, which term prevents overshoot & oscillation as the arm nears target?',
        back: '**D (Derivative term)** — reacts to rate of change, acting like a brake when approaching fast.',
        hint: 'D = Damping / Brake.',
      },
    ],
    challenges: [
      {
        id: 'eng1-q1',
        prompt: 'A $12\\text{V}$ battery drives a $4\\,\\Omega$ load. How much current $I$ flows and what power $P$ dissipates?',
        options: ['$I = 3\\text{A}, P = 36\\text{W}$', '$I = 48\\text{A}, P = 4\\text{W}$', '$I = 0.33\\text{A}, P = 12\\text{W}$', '$I = 3\\text{A}, P = 12\\text{W}$'],
        correctIndex: 0,
        explanation: '$I = V / R = 12 / 4 = 3\\text{A}$, and power $P = V \\cdot I = 12 \\cdot 3 = 36\\text{W}$.',
      },
    ],
  },
  {
    id: 'eng-civil-chem-energy',
    domain: 'professions',
    name: 'Civil, Chemical & Renewable Energy Engineering',
    subtitleTag: 'Structures ($\\sigma=E\\varepsilon$), Stoichiometry, Solar PV, Wind & Grid Storage',
    speechLang: 'en-US',
    difficulty: 'Intermediate+',
    oneLineHook: '**Civil** keeps bridges & water systems safe under load; **Chemical** scales reactions via Mass/Energy Balance; **Renewable Energy** captures Solar, Wind & Storage within physical efficiency limits.',
    funMemoryTrick: '**Wind Turbine Betz Limit (59.3%):** You can NEVER extract 100% of wind’s kinetic energy—if the air stopped completely behind the blades, no fresh wind could flow through!',
    quickCheatSheet: `$$\\sigma = \\frac{F}{A} = E\\varepsilon \\qquad \\eta_{\\text{Carnot}} = 1 - \\frac{T_C}{T_H} \\qquad P_{\\text{wind}} = \\frac{1}{2}\\rho A v^3$$
- **Notice $v^3$ in Wind:** Doubling wind speed gives **$2^3 = 8\\times$** the power!
- **Chemical Balance Rule:** $\\text{Input} + \\text{Generation} - \\text{Output} - \\text{Consumption} = \\text{Accumulation}$ (Steady State = $0$).`,
    bestSources: [
      {
        title: 'NREL (National Renewable Energy Laboratory .gov)',
        url: 'https://www.nrel.gov/research/learning.html',
        domain: 'nrel.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Premier U.S. government lab for Solar PV, Wind, Grid Storage, Hydrogen & Sustainability engineering.',
      },
      {
        title: 'U.S. Department of Energy Educational Library (.gov)',
        url: 'https://www.energy.gov/eere/education/energy-literacy-essential-principles-energy-education',
        domain: 'energy.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official DOE clean energy principles and grid decarbonization engineering data.',
      },
      {
        title: 'MIT OCW Civil & Chemical Engineering Courses',
        url: 'https://ocw.mit.edu/search/?q=civil+chemical+engineering',
        domain: 'ocw.mit.edu',
        sourceType: 'University (.edu)',
        verified: true,
        whyBest: 'Full MIT Structural Mechanics, Fluid Dynamics, and Chemical Thermodynamics courses.',
      },
    ],
    flashcards: [
      {
        id: 'eng2-fc-1',
        front: 'What does doubling wind speed ($v \\to 2v$) do to available wind turbine power?',
        back: 'Increases power **$8\\times$** ($2^3 = 8$) because kinetic energy flux scales with velocity cubed ($P \\propto v^3$).',
        hint: 'Check the $v^3$ exponent!',
      },
      {
        id: 'eng2-fc-2',
        front: 'Civil **Stress** vs **Strain** ($\\sigma = E\\varepsilon$)?',
        back: '**Stress ($\\sigma$)** = internal force per unit area ($F/A$); **Strain ($\\varepsilon$)** = fractional stretch ($\\Delta L / L_0$); $E$ = stiffness (Young’s modulus).',
        hint: 'Stress is force intensity; strain is deformation.',
      },
    ],
    challenges: [
      {
        id: 'eng2-q1',
        prompt: 'What is the theoretical maximum fraction of wind energy ANY open-rotor turbine can capture (Betz Limit)?',
        options: ['100%', '85.0%', '59.3%', '25.0%'],
        correctIndex: 2,
        explanation: 'Albert Betz proved momentum conservation caps ideal open-flow wind extraction at **16/27 $\\approx 59.3\\%$**.',
      },
    ],
  },
  {
    id: 'med-nursing-dentistry',
    domain: 'professions',
    name: 'Healthcare: Nursing (BSN), Medicine & Dentistry',
    subtitleTag: 'ABCs Clinical Priority, Pharmacology, Oral/Systemic Anatomy & NCLEX',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: 'In acute Nursing, Medicine & Dentistry, always stabilize **Airway -> Breathing -> Circulation (ABCs)** first, verify the **Right Patient/Drug/Dose/Route/Time**, and ground care in evidence-based physiology.',
    funMemoryTrick: '**NCLEX / Clinical Priority Ladder:** **A**irway -> **B**reathing -> **C**irculation -> Acute **S**afety/Unstable vitals ALWAYS beat chronic problems or paperwork!',
    quickCheatSheet: `- **ADPIE Nursing Process:** Assess -> Diagnose -> Plan -> Implement -> Evaluate
- **Universal Dental Numbering (Adults):** Upper Right #1 to Upper Left #16; Lower Left #17 to Lower Right #32 · Enamel = hardest tissue in body
- **Pharmacology Safety:** Narrow therapeutic index drugs (e.g. **Digoxin, Lithium, Warfarin, Vancomycin**) require close lab/trough monitoring.`,
    bestSources: [
      {
        title: 'MedlinePlus NIH Clinical & Drug Reference (.gov)',
        url: 'https://medlineplus.gov/',
        domain: 'medlineplus.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official NIH clinical protocols, lab ranges, dental/oral diseases, and medication safety sheets.',
      },
      {
        title: 'PubMed / NCBI Evidence-Based Medical Literature (.gov)',
        url: 'https://pubmed.ncbi.nlm.nih.gov/',
        domain: 'pubmed.ncbi.nlm.nih.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Peer-reviewed clinical trials across Nursing, Internal Medicine, Pharmacology, and Dentistry.',
      },
      {
        title: 'OpenStax Anatomy & Physiology 2e (Free Peer-Reviewed Book)',
        url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
        domain: 'openstax.org',
        sourceType: 'Textbook / Peer-Reviewed',
        verified: true,
        whyBest: 'Complete pre-nursing and medical foundation textbook.',
      },
    ],
    flashcards: [
      {
        id: 'med-fc-1',
        front: 'Patient A needs routine discharge teaching; Patient B has $SpO_2 = 86\\%$ and stridor. Who do you assess first?',
        back: '**Patient B immediately!** Airway/Breathing obstruction (stridor + hypoxia) overrides routine teaching.',
        hint: 'Use ABC clinical priority.',
      },
      {
        id: 'med-fc-2',
        front: 'Wait—check potassium ($K^+$) before giving **Furosemide (Lasix)** vs **Spironolactone**!',
        back: '**Furosemide** wastes potassium (**hypo**kalemia risk); **Spironolactone** is potassium-sparing (**hyper**kalemia risk).',
        hint: 'Loop loses K+; Spiro saves K+.',
      },
    ],
    challenges: [
      {
        id: 'med-q1',
        prompt: 'What is the **first** action when an acute inpatient shows sudden new shortness of breath and $SpO_2$ drops from 97% to 88%?',
        options: [
          'Document it at the end of shift',
          'Assess airway, raise head of bed (High Fowler’s), check lung sounds & oxygen order',
          'Wait 2 hours and recheck',
          'Give oral water immediately',
        ],
        correctIndex: 1,
        explanation: 'Using ABCs and ADPIE: rapidly assess airway/lungs and position upright to maximize ventilation while initiating ordered oxygen/escalation.',
      },
    ],
  },
  {
    id: 'med-informatics-counseling',
    domain: 'professions',
    name: 'Health Informatics, Admin & Mental Health Counseling',
    subtitleTag: 'HL7 FHIR, HIPAA Privacy, Value-Based Care, CBT & Motivational Interviewing',
    speechLang: 'en-US',
    difficulty: 'Core Track',
    oneLineHook: '**Health Informatics** connects EHR data safely via **HL7 FHIR** & **HIPAA**; **Healthcare Admin** aligns quality + cost; **Counseling** drives behavioral change with **CBT** & **OARS Motivational Interviewing**.',
    funMemoryTrick: '**Motivational Interviewing OARS:** **O**pen-ended questions · **A**ffirmations · **R**eflective listening · **S**ummaries—build trust without lecturing!',
    quickCheatSheet: `- **Health Informatics Interoperability:** **HL7 FHIR** (JSON/REST Patient, Observation, MedicationRequest resources) · **SNOMED-CT** (clinical terms) · **ICD-10** (billing diagnoses)
- **HIPAA Core:** Privacy Rule (PHI minimum necessary) + Security Rule (Administrative, Physical & Technical safeguards)
- **CBT Triangle:** Thoughts <-> Feelings <-> Behaviors (reframing automatic cognitive distortions).`,
    bestSources: [
      {
        title: 'HealthIT.gov (ONC FHIR, EHR & HIPAA Standards .gov)',
        url: 'https://www.healthit.gov/',
        domain: 'healthit.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Official U.S. federal portal for Health Informatics, HL7 FHIR, interoperability, and HIPAA guides.',
      },
      {
        title: 'SAMHSA Evidence-Based Mental Health Counseling Guides (.gov)',
        url: 'https://www.samhsa.gov/resource-search/ebp',
        domain: 'samhsa.gov',
        sourceType: 'Federal Agency (.gov)',
        verified: true,
        whyBest: 'Federal clinical guidelines for CBT, Motivational Interviewing, trauma-informed care, and counseling.',
      },
    ],
    flashcards: [
      {
        id: 'hic-fc-1',
        front: 'What is **HL7 FHIR** in Health Informatics?',
        back: 'Modern REST/JSON healthcare API standard (*Fast Healthcare Interoperability Resources*) letting hospitals, labs & patient apps exchange records cleanly.',
        hint: 'JSON APIs for medical charts.',
      },
      {
        id: 'hic-fc-2',
        front: 'In Mental Health Counseling, what does **Reflective Listening** do?',
        back: 'Mirrors back the client’s underlying feeling & meaning without judgment, reducing resistance and building alliance.',
        hint: 'Core "R" of OARS.',
      },
    ],
    challenges: [
      {
        id: 'hic-q1',
        prompt: 'Under the HIPAA **Minimum Necessary** rule, who may view a hospitalized celebrity’s EHR chart?',
        options: [
          'Any hospital employee curious about their condition',
          'Only staff directly involved in treatment, payment, or authorized healthcare operations',
          'Any student nurse on any floor',
          'All registered local doctors',
        ],
        correctIndex: 1,
        explanation: 'HIPAA strictly limits PHI access to individuals with a direct treatment, payment, or healthcare operations need.',
      },
    ],
  },
];

export const MASTERY_LIBRARY_SUMMARY = {
  codingCount: MASTERY_LIBRARY_TRACKS.filter((t) => t.domain === 'coding').length,
  languageCount: MASTERY_LIBRARY_TRACKS.filter((t) => t.domain === 'language').length,
  calculusCount: MASTERY_LIBRARY_TRACKS.filter((t) => t.domain === 'calculus').length,
  academicsCount: MASTERY_LIBRARY_TRACKS.filter((t) => t.domain === 'academics').length,
  professionsCount: MASTERY_LIBRARY_TRACKS.filter((t) => t.domain === 'professions').length,
};

