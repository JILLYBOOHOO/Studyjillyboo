import type { ExternalKnowledgeResult } from '../types';

export type KnowledgeSubjectId =
  | 'all'
  | 'cs_coding'
  | 'world_languages'
  | 'calculus'
  | 'grammar_citation'
  | 'education'
  | 'business_econ_ops'
  | 'engineering_energy'
  | 'healthcare_admin'
  | 'cybersecurity'
  | 'big_tech'
  | 'universities'
  | 'law'
  | 'math'
  | 'english'
  | 'physics'
  | 'biology_med'
  | 'chemistry'
  | 'scholarships';

export const KNOWLEDGE_SUBJECT_OPTIONS: Array<{
  id: KnowledgeSubjectId;
  label: string;
  defaultQuery: string;
}> = [
  { id: 'all', label: 'All Subjects', defaultQuery: '' },
  {
    id: 'grammar_citation',
    label: 'Grammar & Citations (APA/MLA/IEEE)',
    defaultQuery: 'APA 7th MLA 9th Chicago IEEE citation guide Purdue OWL grammar',
  },
  {
    id: 'education',
    label: 'Education (Special Ed / STEM / ECE)',
    defaultQuery: 'IDEA special education IEP UDL STEM teaching early childhood literacy',
  },
  {
    id: 'business_econ_ops',
    label: 'Business, Accounting, Econ & Ops',
    defaultQuery: 'accounting finance macroeconomics FRED SEC EDGAR supply chain analytics',
  },
  {
    id: 'engineering_energy',
    label: 'Engineering, Robotics & Energy',
    defaultQuery: 'electrical mechanical robotics civil chemical NREL renewable energy',
  },
  {
    id: 'healthcare_admin',
    label: 'Nursing, Informatics & Counseling',
    defaultQuery: 'nursing dentistry health informatics HL7 FHIR HIPAA mental health counseling',
  },
  {
    id: 'cs_coding',
    label: 'Tech, AI, Data & Coding',
    defaultQuery: 'AI machine learning data science cybersecurity Python HTML Angular Rust CS50',
  },
  {
    id: 'world_languages',
    label: 'World Languages (9)',
    defaultQuery: 'Spanish Greek Latin Italian French Chinese Japanese Portuguese Korean free course',
  },
  {
    id: 'calculus',
    label: 'Calculus, Algebra & Statistics',
    defaultQuery: 'MIT OCW 18.01 Calculus Algebra Statistics OpenStax Paul Online Math Notes',
  },
  {
    id: 'cybersecurity',
    label: 'Cybersecurity',
    defaultQuery: 'NIST CISA Google MIT cybersecurity free course',
  },
  {
    id: 'big_tech',
    label: 'Google / Meta / Microsoft',
    defaultQuery: 'Google Meta Microsoft free career training AI cloud courses',
  },
  {
    id: 'universities',
    label: 'Harvard / MIT / Stanford Free',
    defaultQuery: 'Harvard CS50 MIT OpenCourseWare Stanford free courses',
  },
  {
    id: 'law',
    label: 'Law & Legal',
    defaultQuery: 'Cornell LII Harvard law Yale politics free law course',
  },
  {
    id: 'math',
    label: 'Math',
    defaultQuery: 'MIT OpenCourseWare Calculus Linear Algebra Algebra Statistics OpenStax Math',
  },
  {
    id: 'english',
    label: 'English & Writing',
    defaultQuery: 'Purdue OWL APA MLA OpenStax Writing Guide grammar free course',
  },
  {
    id: 'physics',
    label: 'Physics',
    defaultQuery: 'MIT OpenCourseWare Physics OpenStax University Physics PhET',
  },
  {
    id: 'biology_med',
    label: 'Biology, Nursing & Dentistry',
    defaultQuery: 'PubMed MedlinePlus OpenStax Anatomy Biology nursing clinical',
  },
  {
    id: 'chemistry',
    label: 'Chemistry',
    defaultQuery: 'OpenStax Chemistry PubChem NIH MIT chemistry free course',
  },
  {
    id: 'scholarships',
    label: 'Scholarships (.gov)',
    defaultQuery: 'Federal .gov scholarships HRSA nursing TEACH grant NSF STEM FAFSA',
  },
];

export const CURATED_KNOWLEDGE_DIRECTORY: ExternalKnowledgeResult[] = [
  // ================= FREE MAJOR UNIVERSITY COURSES =================
  {
    id: 'uni-harvard-cs50x',
    title: 'Harvard University CS50x: Introduction to Computer Science (100% Free)',
    url: 'https://cs50.harvard.edu/x/',
    domain: 'cs50.harvard.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'CS, IT & Coding · Harvard University',
    authorsOrAgency: 'Harvard University (Prof. David J. Malan)',
    publishedYear: '2025–2026',
    summary:
      'World-famous full university CS curriculum teaching C, Python, SQL, HTML/CSS/JavaScript, algorithms, memory, and cybersecurity — completely free open courseware with problem sets & video lectures.',
    citationNote: 'Verified official Harvard University domain (cs50.harvard.edu).',
  },
  {
    id: 'uni-harvard-cs50p',
    title: 'Harvard CS50P: Introduction to Programming with Python (Free)',
    url: 'https://cs50.harvard.edu/python/',
    domain: 'cs50.harvard.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'CS, IT & Coding · Harvard University',
    authorsOrAgency: 'Harvard University',
    publishedYear: '2025–2026',
    summary:
      'Complete free Harvard Python course covering functions, exceptions, unit tests, file I/O, regex, and object-oriented programming.',
    citationNote: 'Verified official Harvard University open course (cs50.harvard.edu).',
  },
  {
    id: 'uni-harvard-cybersecurity',
    title: 'Harvard CS50: Introduction to Cybersecurity (Free Open Course)',
    url: 'https://cs50.harvard.edu/cybersecurity/',
    domain: 'cs50.harvard.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Cybersecurity · Harvard University',
    authorsOrAgency: 'Harvard University',
    publishedYear: '2025–2026',
    summary:
      'Learn how to secure accounts, data, systems, and software from phishing, SQL injection, ransomware, and cryptographic attacks directly from Harvard lectures.',
    citationNote: 'Verified official Harvard University courseware (cs50.harvard.edu).',
  },
  {
    id: 'uni-mit-ocw-all',
    title: 'MIT OpenCourseWare (Free MIT Courses: CS, Math, Physics, Biology, Chemistry)',
    url: 'https://ocw.mit.edu/',
    domain: 'ocw.mit.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'CS, Math, Physics, Chemistry, Biology · MIT',
    authorsOrAgency: 'Massachusetts Institute of Technology',
    summary:
      'Over 2,500 full university courses from MIT—syllabi, lecture notes, exams with solutions, and full video playlists—openly licensed and free worldwide.',
    citationNote: 'Verified MIT OpenCourseWare domain (ocw.mit.edu).',
  },
  {
    id: 'uni-stanford-see',
    title: 'Stanford Online & Engineering Everywhere Free Courses (AI, CS, Databases)',
    url: 'https://online.stanford.edu/free-courses',
    domain: 'online.stanford.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'CS, AI & Math · Stanford University',
    authorsOrAgency: 'Stanford University',
    summary:
      'Curated free Stanford courses spanning Machine Learning foundations, Relational Databases, Algorithms, Statistical Learning, and Health.',
    citationNote: 'Verified Stanford University domain (online.stanford.edu).',
  },
  {
    id: 'uni-yale-open',
    title: 'Open Yale Courses (Law, Politics, English Literature, Physics, Biology)',
    url: 'https://oyc.yale.edu/courses',
    domain: 'oyc.yale.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Law, English, Physics, Biology · Yale University',
    authorsOrAgency: 'Yale University',
    summary:
      'Full recorded Yale undergraduate semesters with syllabi and reading lists across Moral Foundations of Politics, Constitutional Law, Modern Poetry, and Fundamentals of Physics.',
    citationNote: 'Verified Yale University open courseware (oyc.yale.edu).',
  },

  // ================= BIG TECH FREE ACADEMIES (GOOGLE, META, MICROSOFT) =================
  {
    id: 'tech-google-skills',
    title: 'Google Cloud Skills Boost & Grow with Google (AI, Cybersecurity, Data & IT)',
    url: 'https://www.cloudskillsboost.google/',
    domain: 'cloudskillsboost.google',
    sourceDatabase: 'Big Tech Free Academy',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Google · Cloud, Generative AI & Cybersecurity',
    authorsOrAgency: 'Google',
    summary:
      'Official Google hands-on learning paths covering Generative AI Fundamentals, Cybersecurity operations, Data Analytics, Python/Go on Google Cloud, and Kubernetes.',
    citationNote: 'Official Google training portal (cloudskillsboost.google).',
  },
  {
    id: 'tech-grow-google',
    title: 'Grow with Google Free Career & Prompting / IT Foundations',
    url: 'https://grow.google/enroll-certificates/',
    domain: 'grow.google',
    sourceDatabase: 'Big Tech Free Academy',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Google · IT Support, Cybersecurity & AI Essentials',
    authorsOrAgency: 'Google',
    summary:
      'Industry-designed curricula built by Google engineers for IT Support, Cybersecurity Analyst, UX Design, Project Management, and Data Analytics (audit free via Coursera).',
    citationNote: 'Official Grow with Google portal (grow.google).',
  },
  {
    id: 'tech-microsoft-learn',
    title: 'Microsoft Learn: Free Interactive Courses (AI, Azure, Python, Cybersecurity, C#)',
    url: 'https://learn.microsoft.com/en-us/training/',
    domain: 'learn.microsoft.com',
    sourceDatabase: 'Big Tech Free Academy',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Microsoft · Cloud, AI, Cybersecurity & Software Engineering',
    authorsOrAgency: 'Microsoft',
    summary:
      'Thousands of completely free interactive modules, sandboxes, and certification prep paths covering Azure AI, Python for Beginners, GitHub, TypeScript, Power BI, and Cybersecurity Architect.',
    citationNote: 'Official Microsoft Learn training platform (learn.microsoft.com).',
  },
  {
    id: 'tech-meta-react-devs',
    title: 'Meta Open Engineering Curriculum & Developer Training (React, Mobile, Front-End)',
    url: 'https://developers.facebook.com/',
    domain: 'developers.facebook.com',
    sourceDatabase: 'Big Tech Free Academy',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Meta · React, Front-End & Back-End Software Dev',
    authorsOrAgency: 'Meta (Engineering & Meta Blueprint)',
    summary:
      'Official Meta developer resources, PyTorch AI ecosystem, React foundational guides, and free-audit Meta Front-End & Back-End Developer courses.',
    citationNote: 'Official Meta Developer & training ecosystem (developers.facebook.com).',
  },

  // ================= CYBERSECURITY & IT =================
  {
    id: 'sec-nist-cisa',
    title: 'CISA & NIST Free Cybersecurity Training, Frameworks & Threat Advisories (.gov)',
    url: 'https://www.cisa.gov/cybersecurity-training-exercises',
    domain: 'cisa.gov',
    sourceDatabase: 'MedlinePlus (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Cybersecurity & IT · U.S. Federal Standard',
    authorsOrAgency: 'U.S. Cybersecurity & Infrastructure Security Agency (CISA)',
    summary:
      'Official U.S. government free cybersecurity training, federal NICE career role maps, vulnerability alerts, and Zero Trust incident response playbooks.',
    citationNote: 'Verified official U.S. government cybersecurity agency (cisa.gov).',
  },
  {
    id: 'sec-owasp-top10',
    title: 'OWASP Top 10 Web Application Security Risks & Developer Cheat Sheets',
    url: 'https://owasp.org/www-project-top-ten/',
    domain: 'owasp.org',
    sourceDatabase: 'Accredited Medical / .org',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Cybersecurity & Application Security',
    authorsOrAgency: 'Open Worldwide Application Security Project (OWASP)',
    summary:
      'Industry standard guide to Broken Access Control, SQL/Command Injection, Cryptographic Failures, XSS, and secure authentication.',
    citationNote: 'Verified nonprofit global application security authority (owasp.org).',
  },

  // ================= LAW & LEGAL =================
  {
    id: 'law-cornell-lii',
    title: 'Cornell Legal Information Institute (LII): U.S. Code, Constitution & Supreme Court',
    url: 'https://www.law.cornell.edu/',
    domain: 'law.cornell.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Law & Pre-Law · Cornell Law School',
    authorsOrAgency: 'Cornell Law School',
    summary:
      'Free, authoritative primary U.S. legal database—annotated Constitution, U.S. Code, Federal Rules of Evidence/Civil Procedure, and plain-English Wex legal encyclopedia.',
    citationNote: 'Verified Cornell Law School academic domain (law.cornell.edu).',
  },
  {
    id: 'law-congress-gov',
    title: 'Library of Congress & Congress.gov: Official U.S. Legislation & Case Resources',
    url: 'https://www.congress.gov/',
    domain: 'congress.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Law & Government · U.S. Federal Library',
    authorsOrAgency: 'Library of Congress (.gov)',
    summary:
      'Official federal legislative record with full statutory texts, Congressional Research Service (CRS) briefs, and constitutional history archives.',
    citationNote: 'Verified official U.S. government domain (congress.gov).',
  },

  // ================= MATH, ENGLISH, PHYSICS & CHEMISTRY =================
  {
    id: 'math-mit-calculus-linalg',
    title: 'MIT OpenCourseWare 18.06 Linear Algebra & 18.01 Calculus (Prof. Gilbert Strang)',
    url: 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/',
    domain: 'ocw.mit.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Mathematics · Linear Algebra & Calculus',
    authorsOrAgency: 'MIT Mathematics (Prof. Gilbert Strang)',
    summary:
      'Gold-standard university mathematics lectures, worked exams, and matrix-theory notes powering AI, engineering, physics, and economics.',
    citationNote: 'Verified MIT OpenCourseWare academic course (ocw.mit.edu).',
  },
  {
    id: 'math-openstax',
    title: 'OpenStax Free Peer-Reviewed Textbooks (Calculus, Algebra, Statistics)',
    url: 'https://openstax.org/subjects/math',
    domain: 'openstax.org',
    sourceDatabase: 'OpenAlex Books & Journals',
    verified: true,
    trustTier: 'verified_book',
    category: 'textbook_research',
    subjectArea: 'Mathematics · Free College Textbooks',
    authorsOrAgency: 'Rice University OpenStax',
    summary:
      'Free peer-reviewed digital textbooks with worked solutions for College Algebra, Precalculus, Calculus Vol. 1–3, and Introductory Statistics.',
    citationNote: 'Verified Rice University peer-reviewed textbook library (openstax.org).',
  },
  {
    id: 'english-purdue-owl',
    title: 'Purdue OWL (Online Writing Lab): Academic Essays, APA/MLA Citations & Grammar',
    url: 'https://owl.purdue.edu/owl/',
    domain: 'owl.purdue.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'English & Writing · Purdue University',
    authorsOrAgency: 'Purdue University',
    summary:
      'Trusted university standard for thesis development, rhetorical analysis, technical writing, grammar mechanics, and APA/MLA/Chicago citation formatting.',
    citationNote: 'Verified Purdue University domain (owl.purdue.edu).',
  },
  {
    id: 'physics-phet-openstax',
    title: 'PhET Interactive Physics & Chemistry Simulations + OpenStax University Physics',
    url: 'https://phet.colorado.edu/',
    domain: 'phet.colorado.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Physics & Science · University of Colorado Boulder',
    authorsOrAgency: 'University of Colorado Boulder',
    summary:
      'Research-backed interactive simulations for mechanics, circuits, optics, waves, quantum tunneling, gas laws, and acid-base titrations.',
    citationNote: 'Verified University of Colorado .edu domain (phet.colorado.edu).',
  },
  {
    id: 'chem-pubchem-nih',
    title: 'PubChem NIH (.gov) & OpenStax Chemistry 2e Textbook',
    url: 'https://pubchem.ncbi.nlm.nih.gov/',
    domain: 'pubchem.ncbi.nlm.nih.gov',
    sourceDatabase: 'PubMed / NCBI',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Chemistry & Biochemistry · NIH / NLM',
    authorsOrAgency: 'National Library of Medicine (NIH)',
    summary:
      'World’s largest free chemical information database—molecular 3D structures, molar masses, toxicity, reactions, and spectroscopy data.',
    citationNote: 'Verified U.S. government NIH chemical database (pubchem.ncbi.nlm.nih.gov).',
  },

  // ================= NURSING / BIOLOGY / MEDICAL =================
  {
    id: 'med-pubmed',
    title: 'PubMed / NCBI Biomedical Literature Index (.gov)',
    url: 'https://pubmed.ncbi.nlm.nih.gov/',
    domain: 'pubmed.ncbi.nlm.nih.gov',
    sourceDatabase: 'PubMed / NCBI',
    verified: true,
    trustTier: 'verified_peer_reviewed',
    category: 'clinical_database',
    subjectArea: 'Biology, Nursing & Medicine',
    authorsOrAgency: 'U.S. National Library of Medicine (NIH)',
    summary:
      'Over 37 million peer-reviewed citations across nursing clinical trials, cardiology, pharmacology, genetics, and evidence-based care.',
    citationNote: 'Verified peer-reviewed U.S. federal biomedical index.',
  },
  {
    id: 'med-medlineplus',
    title: 'MedlinePlus NIH Clinical Health & Pharmacology Reference (.gov)',
    url: 'https://medlineplus.gov/',
    domain: 'medlineplus.gov',
    sourceDatabase: 'MedlinePlus (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'clinical_database',
    subjectArea: 'Biology, Nursing & Medicine',
    authorsOrAgency: 'National Institutes of Health (NIH)',
    summary:
      'Official NIH encyclopedia of diseases, diagnostic lab tests, drug safety precautions, and patient-education clinical care standards.',
    citationNote: 'Verified official .gov clinical guideline.',
  },
  {
    id: 'bio-openstax-anat',
    title: 'OpenStax Anatomy & Physiology 2e + Biology 2e (Free Peer-Reviewed Textbooks)',
    url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
    domain: 'openstax.org',
    sourceDatabase: 'OpenAlex Books & Journals',
    verified: true,
    trustTier: 'verified_book',
    category: 'textbook_research',
    subjectArea: 'Biology & Pre-Med / Nursing',
    authorsOrAgency: 'Rice University OpenStax',
    summary:
      'Full peer-reviewed college Anatomy & Physiology and Biology 2e textbooks covering cellular respiration, genetics, cardiovascular, musculoskeletal, and renal systems.',
    citationNote: 'Verified peer-reviewed college textbook (openstax.org).',
  },

  // ================= OFFICIAL .GOV SCHOLARSHIPS & GRANTS =================
  {
    id: 'schol-hrsa-nurse',
    title: 'HRSA Nurse Corps Scholarship & Loan Repayment Program (.gov)',
    url: 'https://bhw.hrsa.gov/funding/apply-scholarship/nurse-corps',
    domain: 'bhw.hrsa.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'scholarship_grant',
    subjectArea: 'Scholarships (.gov) · Nursing & Healthcare',
    authorsOrAgency: 'U.S. Health Resources & Services Administration',
    summary:
      'Federal scholarship paying tuition, fees, and monthly stipend for accepted RN/NP/nursing students serving in critical shortage facilities.',
    citationNote: 'Verified official U.S. government nursing scholarship (bhw.hrsa.gov).',
  },
  {
    id: 'schol-fafsa-studentaid',
    title: 'Federal Student Aid (FAFSA, Pell Grant & TEACH Grant) (.gov)',
    url: 'https://studentaid.gov/understand-aid/types/grants',
    domain: 'studentaid.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'scholarship_grant',
    subjectArea: 'Scholarships (.gov) · All Majors',
    authorsOrAgency: 'U.S. Department of Education',
    summary:
      'Official federal portal for Pell Grants, FSEOG, Work-Study, and federal aid across every accredited degree program.',
    citationNote: 'Verified official U.S. Department of Education portal (studentaid.gov).',
  },
  {
    id: 'schol-cybercorps-sfs',
    title: 'NSF / OPM CyberCorps Scholarship for Service (Full Cybersecurity Tuition + Stipend)',
    url: 'https://sfs.opm.gov/',
    domain: 'sfs.opm.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'scholarship_grant',
    subjectArea: 'Scholarships (.gov) · Cybersecurity & IT',
    authorsOrAgency: 'National Science Foundation & U.S. OPM',
    summary:
      'Full tuition, academic fees, and generous living stipends ($27k–$37k/yr) for undergraduate & graduate cybersecurity students entering public service.',
    citationNote: 'Verified official U.S. government scholarship portal (sfs.opm.gov).',
  },
  {
    id: 'schol-nih-ugsp',
    title: 'NIH Undergraduate Scholarship Program (UGSP) (.gov)',
    url: 'https://www.training.nih.gov/research-training/pb/ugsp/',
    domain: 'training.nih.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'scholarship_grant',
    subjectArea: 'Scholarships (.gov) · Biology, Chemistry & Health Research',
    authorsOrAgency: 'National Institutes of Health',
    summary:
      'Up to $20,000 per academic year plus paid NIH biomedical summer research internships for students from disadvantaged backgrounds.',
    citationNote: 'Verified official NIH .gov scholarship.',
  },

  {
    id: 'lang-world-hub',
    title: 'Cervantes (Spanish), Perseus Tufts (Greek/Latin), NHK (Japanese) & King Sejong (Korean)',
    url: 'https://www.perseus.tufts.edu/hopper/',
    domain: 'perseus.tufts.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'World Languages · Spanish, Greek, Latin, Italian, French, Chinese, Japanese, Portuguese, Korean',
    authorsOrAgency: 'Tufts University, Cervantes, NHK & King Sejong Institute',
    summary:
      'Official cultural institutes & university corpora covering Spanish (cvc.cervantes.es), Greek & Latin (perseus.tufts.edu, dcc.dickinson.edu), Italian (treccani.it), French (apprendre.tv5monde.com), Chinese (ocw.mit.edu), Japanese (nhk.or.jp), Portuguese (coerll.utexas.edu), and Korean (nuri.iksi.or.kr).',
    citationNote: 'Verified official university & cultural language institutes.',
  },
  {
    id: 'calc-pauls-notes-mit',
    title: "MIT OCW 18.01/18.02 & Paul's Online Math Notes (Complete Calculus I–III)",
    url: 'https://tutorial.math.lamar.edu/',
    domain: 'tutorial.math.lamar.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Calculus · Limits, Derivatives, Integrals, Series & Multivariable',
    authorsOrAgency: 'Lamar University & MIT OpenCourseWare',
    summary:
      'Step-by-step university calculus cheat sheets, worked problems, and full video lecture series across Limits, Derivatives, Chain Rule, Integration, Taylor Series, and Multivariable Calculus.',
    citationNote: 'Verified university mathematics .edu resources (lamar.edu & mit.edu).',
  },

  // ================= GRAMMAR & CITATIONS (APA / MLA / CHICAGO / IEEE) =================
  {
    id: 'cite-apa-official',
    title: 'APA Style 7th Edition Official Reference & In-Text Citation Guide',
    url: 'https://apastyle.apa.org/style-grammar-guidelines/references',
    domain: 'apastyle.apa.org',
    sourceDatabase: 'Accredited Medical / .org',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Grammar & Citations · APA 7th Edition',
    authorsOrAgency: 'American Psychological Association',
    summary:
      'Primary authoritative source for APA 7th reference lists, DOI URL formatting, narrative vs. parenthetical citations, and bias-free academic grammar.',
    citationNote: 'Official American Psychological Association style authority (apastyle.apa.org).',
  },
  {
    id: 'cite-mla-style-center',
    title: 'MLA Style Center (9th Edition Works Cited & Formatting)',
    url: 'https://style.mla.org/',
    domain: 'style.mla.org',
    sourceDatabase: 'Accredited Medical / .org',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Grammar & Citations · MLA 9th Edition',
    authorsOrAgency: 'Modern Language Association',
    summary:
      'Official MLA 9th core-elements templates, interactive works-cited builders, and humanities writing mechanics.',
    citationNote: 'Official Modern Language Association domain (style.mla.org).',
  },
  {
    id: 'cite-excelsior-owl',
    title: 'Excelsior Online Writing Lab (OWL): Grammar Mechanics, APA/MLA/Chicago & Avoiding Plagiarism',
    url: 'https://owl.excelsior.edu/',
    domain: 'owl.excelsior.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Grammar, Rhetoric & Citations · Excelsior University',
    authorsOrAgency: 'Excelsior University',
    summary:
      'Interactive college grammar refreshers (comma splices, modifiers, active voice) and side-by-side APA, MLA, and Chicago citation examples.',
    citationNote: 'Verified accredited university writing lab (owl.excelsior.edu).',
  },

  // ================= EDUCATION (SPECIAL ED, STEM TEACHING, EARLY CHILDHOOD) =================
  {
    id: 'edu-idea-ed-gov',
    title: 'U.S. Department of Education: IDEA Statute, IEP & LRE Official Regulations (.gov)',
    url: 'https://sites.ed.gov/idea/',
    domain: 'sites.ed.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Education · Special Education (IDEA / IEP / FAPE)',
    authorsOrAgency: 'U.S. Department of Education',
    summary:
      'Official federal portal for the Individuals with Disabilities Education Act (IDEA), Free Appropriate Public Education (FAPE), IEPs, and Least Restrictive Environment rules.',
    citationNote: 'Verified official U.S. Department of Education website (sites.ed.gov).',
  },
  {
    id: 'edu-vanderbilt-iris',
    title: 'Vanderbilt IRIS Center: Special Education, UDL, PBIS & MTSS Evidence Modules',
    url: 'https://iris.peabody.vanderbilt.edu/',
    domain: 'iris.peabody.vanderbilt.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Education · Special Education & Classroom Intervention',
    authorsOrAgency: 'Vanderbilt University Peabody College (Funded by U.S. Dept. of Ed)',
    summary:
      'Free, peer-reviewed case studies and interactive training modules on accommodations vs. modifications, behavior plans, UDL, and early literacy.',
    citationNote: 'Verified Vanderbilt University domain (iris.peabody.vanderbilt.edu).',
  },
  {
    id: 'edu-ies-wwc-stem',
    title: 'IES What Works Clearinghouse (.gov) & UW STEM Teaching Tools',
    url: 'https://ies.ed.gov/ncee/wwc/',
    domain: 'ies.ed.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Education · Early Childhood Literacy, Elementary & STEM Pedagogy',
    authorsOrAgency: 'Institute of Education Sciences (U.S. Dept. of Education)',
    summary:
      'Evidence-rated practice guides on Science of Reading foundational phonics, elementary math fluency, and K-12 STEM inquiry pedagogy.',
    citationNote: 'Verified U.S. federal education research clearinghouse (ies.ed.gov).',
  },

  // ================= BUSINESS, ACCOUNTING, ECONOMICS, SUPPLY CHAIN & ANALYTICS =================
  {
    id: 'biz-fred-stlouisfed',
    title: 'FRED Federal Reserve Economic Data & Macroeconomics Education (.org)',
    url: 'https://fred.stlouisfed.org/',
    domain: 'fred.stlouisfed.org',
    sourceDatabase: 'Accredited Medical / .org',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Business & Economics · Macroeconomics, CPI, GDP & Monetary Policy',
    authorsOrAgency: 'Federal Reserve Bank of St. Louis',
    summary:
      'Over 800,000 real-time economic time series (GDP, CPI inflation, unemployment, federal funds rate) plus EconLowdown classroom modules.',
    citationNote: 'Official Federal Reserve Bank of St. Louis research database (fred.stlouisfed.org).',
  },
  {
    id: 'biz-sec-edgar-bls',
    title: 'SEC EDGAR 10-K Financial Filings & U.S. Bureau of Labor Statistics (.gov)',
    url: 'https://www.sec.gov/edgar/searchedgar/companysearch',
    domain: 'sec.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Accounting, Finance & Business Analytics · Public Financial Statements',
    authorsOrAgency: 'U.S. Securities and Exchange Commission & BLS',
    summary:
      'Primary source for real GAAP Balance Sheets, Income Statements, Cash Flow statements (10-K/10-Q), and BLS employment/inflation datasets.',
    citationNote: 'Verified official U.S. government financial filings portal (sec.gov).',
  },
  {
    id: 'biz-openstax-business',
    title: 'OpenStax Free Business Textbooks (Financial Accounting, Microeconomics, Macroeconomics, Operations)',
    url: 'https://openstax.org/subjects/business',
    domain: 'openstax.org',
    sourceDatabase: 'OpenAlex Books & Journals',
    verified: true,
    trustTier: 'verified_book',
    category: 'textbook_research',
    subjectArea: 'Business, Accounting, Economics, Supply Chain & Information Systems',
    authorsOrAgency: 'Rice University OpenStax',
    summary:
      'Full peer-reviewed college textbooks covering Principles of Accounting, Finance, Economics, Organizational Behavior, Supply Chain Management, and Information Systems.',
    citationNote: 'Verified peer-reviewed textbook collection (openstax.org).',
  },

  // ================= ENGINEERING & RENEWABLE ENERGY =================
  {
    id: 'eng-nrel-energy-gov',
    title: 'NREL & U.S. Department of Energy Renewable Energy & Grid Engineering (.gov)',
    url: 'https://www.nrel.gov/research/learning.html',
    domain: 'nrel.gov',
    sourceDatabase: 'Gov Scholarships (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'textbook_research',
    subjectArea: 'Engineering & Sustainability · Solar, Wind, Grid & Thermodynamics',
    authorsOrAgency: 'National Renewable Energy Laboratory (U.S. DOE)',
    summary:
      'Official federal engineering guides, solar PV efficiency datasets, wind Betz-limit turbine physics, and sustainable power-grid modeling.',
    citationNote: 'Verified U.S. National Laboratory domain (nrel.gov).',
  },
  {
    id: 'eng-mit-ocw-engineering',
    title: 'MIT OpenCourseWare Engineering (Electrical, Mechanical Robotics, Civil & Chemical)',
    url: 'https://ocw.mit.edu/search/?t=Engineering',
    domain: 'ocw.mit.edu',
    sourceDatabase: 'Free University Course',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Engineering · Circuits, Robotics Kinematics, Statics & Thermodynamics',
    authorsOrAgency: 'Massachusetts Institute of Technology',
    summary:
      'Complete free MIT undergraduate & graduate engineering syllabi across Circuits (6.002), Robotics, Structural Mechanics, Fluid Dynamics, and Chemical Thermodynamics.',
    citationNote: 'Verified MIT OpenCourseWare academic domain (ocw.mit.edu).',
  },

  // ================= HEALTH INFORMATICS, HEALTH ADMIN & MENTAL HEALTH COUNSELING =================
  {
    id: 'med-healthit-gov',
    title: 'ONC HealthIT.gov: Electronic Health Records, HIPAA & HL7 FHIR Interoperability (.gov)',
    url: 'https://www.healthit.gov/',
    domain: 'healthit.gov',
    sourceDatabase: 'MedlinePlus (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'clinical_database',
    subjectArea: 'Health Informatics & Healthcare Administration (.gov)',
    authorsOrAgency: 'U.S. Dept. of Health & Human Services (ONC)',
    summary:
      'Official U.S. federal standards for EHR clinical workflows, HIPAA Privacy/Security rules, USCDI health data exchange, and HL7 FHIR APIs.',
    citationNote: 'Verified U.S. HHS HealthIT domain (healthit.gov).',
  },
  {
    id: 'med-samhsa-counseling',
    title: 'SAMHSA & NIMH: Evidence-Based Mental Health Counseling & Clinical Practice (.gov)',
    url: 'https://www.samhsa.gov/practitioner-training',
    domain: 'samhsa.gov',
    sourceDatabase: 'MedlinePlus (.gov)',
    verified: true,
    trustTier: 'verified_gov',
    category: 'clinical_database',
    subjectArea: 'Mental Health Counseling, CBT & Crisis Care (.gov)',
    authorsOrAgency: 'Substance Abuse & Mental Health Services Administration',
    summary:
      'Official clinical training manuals for CBT, Motivational Interviewing, trauma-informed care, and crisis intervention.',
    citationNote: 'Verified U.S. federal clinical health agency (samhsa.gov).',
  },

  // ================= AI, MACHINE LEARNING & DATA SCIENCE =================
  {
    id: 'ai-google-mlcc-nist',
    title: 'Google Machine Learning Crash Course & NIST AI Risk Management Framework',
    url: 'https://developers.google.com/machine-learning/crash-course',
    domain: 'developers.google.com',
    sourceDatabase: 'Big Tech Free Academy',
    verified: true,
    trustTier: 'verified_edu_org',
    category: 'textbook_research',
    subjectArea: 'Artificial Intelligence, Machine Learning & Data Science',
    authorsOrAgency: 'Google AI & NIST (.gov)',
    summary:
      'Interactive visualizations and coding labs on gradient descent, loss curves, transformers, fairness, and NIST AI governance.',
    citationNote: 'Official Google AI training curriculum (developers.google.com).',
  },

  // ================= EXPLICITLY LABELED UNVERIFIED WEB / MEDIA =================
  {
    id: 'media-youtube-study',
    title: 'YouTube Video Lectures (3Blue1Brown, Ninja Nerd, NetworkChuck, CrashCourse)',
    url: 'https://www.youtube.com/',
    domain: 'youtube.com',
    sourceDatabase: 'General Web / Media',
    verified: false,
    trustTier: 'unverified_web_media',
    category: 'web_media',
    subjectArea: 'All Subjects · Visual Video Supplement',
    authorsOrAgency: 'Independent Media Creators (Unverified)',
    summary:
      'Visual and audio explainer videos across linear algebra, coding, networking, anatomy, and chemistry. Great for intuition—always cross-check exam answers against textbooks or .edu/.gov sources.',
    citationNote: 'Unverified public media platform — cross-check facts against university textbooks or .gov references.',
  },
  {
    id: 'media-w3schools-freecodecamp',
    title: 'freeCodeCamp & W3Schools Open Community Coding Tutorials',
    url: 'https://www.freecodecamp.org/learn/',
    domain: 'freecodecamp.org',
    sourceDatabase: 'General Web / Media',
    verified: false,
    trustTier: 'unverified_web_media',
    category: 'web_media',
    subjectArea: 'CS, Web Dev & Data · Open Community',
    authorsOrAgency: 'Open Community Web Tutorials (Non-Academic)',
    summary:
      'Interactive browser coding exercises and quick syntax guides for HTML, CSS, JavaScript, Python, SQL, and InfoSec.',
    citationNote: 'Unverified community coding platform — pair with MDN, Harvard CS50, or official docs for exams.',
  },
];
