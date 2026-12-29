import type { DevResourceCategory, DevResourceItem } from '../types';

export const DEV_RESOURCE_CATEGORIES: DevResourceCategory[] = [
  'Web Basics (HTML/CSS/JS)',
  'React, Vite & Angular',
  'Node, Backend & SQL',
  'Python, AI & Statistics',
  'UI & Animation Inspiration',
  'GitHub Repos & Playgrounds',
  'Entry-Level Software Guides',
];

export const VERIFIED_DEV_RESOURCES: DevResourceItem[] = [
  {
    id: 'builtin-mdn',
    title: 'MDN Web Docs (Mozilla)',
    url: 'https://developer.mozilla.org/en-US/docs/Learn',
    category: 'Web Basics (HTML/CSS/JS)',
    description:
      'Gold-standard, step-by-step curriculum for HTML, semantic accessibility, modern CSS layouts, and JavaScript.',
    tags: ['HTML', 'CSS', 'JavaScript', 'Accessibility'],
    learnerFit: ['reading', 'hands_on'],
    level: 'Beginner',
    isBuiltIn: true,
    howToUseSteps: [
      'Start with "Getting started with the web" or CSS Flexbox/Grid interactive tutorials.',
      'Open StudyTrack Code Studio side-by-side to test MDN code snippets live.',
    ],
  },
  {
    id: 'builtin-w3schools',
    title: 'W3Schools Tryit Interactive Guides',
    url: 'https://www.w3schools.com/',
    category: 'Web Basics (HTML/CSS/JS)',
    description:
      'Beginner-friendly bite-sized references and live examples for HTML, CSS, JavaScript, Python, and SQL.',
    tags: ['HTML', 'SQL', 'Python', 'Beginner'],
    learnerFit: ['hands_on', 'visual'],
    level: 'Beginner',
    isBuiltIn: true,
    howToUseSteps: [
      'Pick any short syntax example and modify values directly.',
      'Paste tricky SQL or JS snippets into StudyTrack Tutor for instant quizzes.',
    ],
  },
  {
    id: 'builtin-react',
    title: 'React Official Docs (react.dev)',
    url: 'https://react.dev/learn',
    category: 'React, Vite & Angular',
    description:
      'Modern hooks-first interactive React guide explaining state, effects, components, and UI mental models.',
    tags: ['React', 'Hooks', 'TypeScript', 'UI'],
    learnerFit: ['hands_on', 'visual', 'reading'],
    level: 'Intermediate',
    isBuiltIn: true,
    howToUseSteps: [
      'Read "Describing the UI" and "Managing State" interactive sandboxes.',
      'Try editing challenges inside each section without installing anything.',
    ],
  },
  {
    id: 'builtin-vite',
    title: 'Vite Official Documentation',
    url: 'https://vite.dev/guide/',
    category: 'React, Vite & Angular',
    description:
      'Lightning-fast frontend tooling guide covering dev servers, TypeScript templates, env variables, and production builds.',
    tags: ['Vite', 'TypeScript', 'Build Tools'],
    learnerFit: ['reading', 'hands_on'],
    level: 'Intermediate',
    isBuiltIn: true,
  },
  {
    id: 'builtin-sqlbolt',
    title: 'SQLBolt Interactive SQL Lessons',
    url: 'https://sqlbolt.com/',
    category: 'Node, Backend & SQL',
    description:
      'Hands-on browser SQL exercises covering SELECT, WHERE, JOIN, GROUP BY, HAVING, and aggregate functions.',
    tags: ['SQL', 'Database', 'Backend'],
    learnerFit: ['hands_on', 'visual'],
    level: 'Beginner',
    isBuiltIn: true,
  },
  {
    id: 'builtin-nodejs',
    title: 'Node.js Official Learn Portal',
    url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs',
    category: 'Node, Backend & SQL',
    description:
      'Official guide to asynchronous event loops, HTTP servers, TypeScript execution, and REST APIs.',
    tags: ['Node.js', 'Express', 'Backend', 'API'],
    learnerFit: ['reading', 'hands_on'],
    level: 'Intermediate',
    isBuiltIn: true,
  },
  {
    id: 'builtin-pytorch-tutorials',
    title: 'PyTorch Official Tutorials',
    url: 'https://pytorch.org/tutorials/',
    category: 'Python, AI & Statistics',
    description:
      'Hands-on deep learning, tensor basics, neural network backpropagation, and Transformer tutorials.',
    tags: ['Python', 'PyTorch', 'Deep Learning', 'AI'],
    learnerFit: ['hands_on', 'visual'],
    level: 'Intermediate',
    isBuiltIn: true,
  },
  {
    id: 'builtin-kaggle-learn',
    title: 'Kaggle Free Micro-Courses',
    url: 'https://www.kaggle.com/learn',
    category: 'Python, AI & Statistics',
    description:
      'Practical notebooks covering Python, Pandas, Machine Learning, SQL, and Data Visualization in 4 hours each.',
    tags: ['Python', 'Data Science', 'ML', 'Notebooks'],
    learnerFit: ['hands_on', 'visual'],
    level: 'Beginner',
    isBuiltIn: true,
  },
  {
    id: 'builtin-tailwind',
    title: 'Tailwind CSS Official Documentation',
    url: 'https://tailwindcss.com/docs',
    category: 'UI & Animation Inspiration',
    description:
      'Utility-first CSS framework reference with live spacing, responsive grid, and dark mode examples.',
    tags: ['CSS', 'Tailwind', 'Responsive UI'],
    learnerFit: ['visual', 'hands_on'],
    level: 'All Levels',
    isBuiltIn: true,
  },
  {
    id: 'builtin-codepen',
    title: 'CodePen Creative Frontend Sandboxes',
    url: 'https://codepen.io/trending',
    category: 'GitHub Repos & Playgrounds',
    description:
      'Explore live HTML/CSS/JS experiments and animations, fork them, and break down how they work.',
    tags: ['CodePen', 'CSS Animation', 'Sandbox'],
    learnerFit: ['visual', 'hands_on'],
    level: 'All Levels',
    isBuiltIn: true,
  },
  {
    id: 'builtin-roadmapsh',
    title: 'roadmap.sh Developer Roadmaps',
    url: 'https://roadmap.sh/',
    category: 'Entry-Level Software Guides',
    description:
      'Community-maintained visual skill trees for Frontend, Backend, Cybersecurity, AI Engineer, and Computer Science.',
    tags: ['Career', 'Roadmap', 'Visual Tree'],
    learnerFit: ['visual', 'reading'],
    level: 'All Levels',
    isBuiltIn: true,
  },
];
