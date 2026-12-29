# StudyTrack AI — Complete Feature Documentation & How It Works

**StudyTrack AI** is an AI-powered, personalized learning operating system designed to unify coursework management, adaptive tutoring, micro-learning Shorts, 3D & simulation labs, live meeting capture, peer study tools, and an all-majors verified knowledge library inside one connected workspace.

---

## Architecture & Navigation Overview

The workspace is organized around **4 primary tabs** plus a universal **Global `+ Drop` Engine** and top utility controls:

1. **Home** (`Overview`) — Daily focus dashboard, catch-up sprints, semester gap reports, learning DNA insights, and quick-launch tiles.
2. **Study** (`Study Studio`) — 5 integrated study pillars: **Shorts**, **Practice**, **AI Tutor**, **3D & Code Lab**, and **Roadmaps & Maps**.
3. **Library** — Uploaded course materials & PDF annotator, the **All-Majors Knowledge & Mastery Library**, **Databases & `.gov` Scholarships**, **Video Catch-Up**, **Snip & Record Studio**, and **Smart Notebook**.
4. **Schedule** — **Classwork & Backlog Tracker**, **Gmail / Calendar / Google Docs Sync**, and **Live Meetings Assistant**.
5. **Global `+ Drop` Button** — Persistent anywhere in the app to drop a PDF, video, audio file, code snippet, image, or link once and convert it in one click into Study Shorts, quizzes, 3D twins, audio lessons, or flashcard sets.

### Simple Mode vs. Power Tools
Inside **Settings (`General & Modes`)**, students can switch between:
- **Calm Simple Mode** (default): Focuses the interface on core daily studying across Home, Study, Library, and Schedule to prevent cognitive overload.
- **Power Tools Mode**: Unlocks advanced engineering and power-user modules across tabs, including the **GitHub Repo & Gist Analyzer**, **Chrome Web Clipper Extension**, **Live Classmate Duels**, **`.GLB` 3D/AR Export**, and the **Full Feature Constellation Map**.

### Data Persistence & Offline Resilience
- **Cloud Sync (Firebase Firestore & Auth)**: Courses, tasks, lecture/module analyses, Smart Notes, quizzes, tutor threads, study sets, Study Shorts, mistake logs, roadmaps, meeting archives, XP/badges, and shared challenges sync per authenticated student.
- **Local & Offline Storage (PWA + IndexedDB + `localStorage`)**: Uploaded PDF binaries save locally in IndexedDB so annotations remain available offline; active form drafts, rapid-learning track progress, and session resume checkpoints persist automatically across refreshes or weak connections.

---

## 1. Home Dashboard & Smart Learning Engine

### Smart Learning Engine (`+ Drop Anything`)
- **What it does**: Eliminates duplicate uploading across tools.
- **How it works**:
  1. Click **`+ Drop`** in the navigation bar (or use the Home quick bar) and upload or paste any PDF, lecture slide, audio/video clip, screenshot, or code snippet and assign a course tag.
  2. The engine extracts and bundles the material context (`IngestedLearningBundle`).
  3. Choose any 1-click destination—**Turn into Study Shorts**, **Generate Adaptive Quiz**, **Build 3D Digital Twin**, **Listen in Audio Story Coach**, or **Save Flashcard Set / Smart Note**—without re-uploading.

### Catch-Up Sprint Planner & Progress Gap Analyzer
- **Catch-Up Sprint**: Enter how many study hours you have available and an optional focus goal. The AI reviews pending classwork tasks and builds a step-by-step timed sprint checklist. Checking off a sprint step automatically marks linked Classwork items as completed and awards XP.
- **Cross-Source Progress Report**: Analyzes courses, open assignments, lectures, module guides, and synced Gmail messages together to surface weak topics and generate a prioritized recovery plan.

### Quick-Launch Hub, Constellation Map & First-Win Onboarding
- **First-Win Onboarding & Spotlight Tour**: Guides new users through picking a preferred learning vibe (`Auditory`, `Visual`, `Hands-On`, or `Reading`), running a quick win, or replaying an interactive spotlight tour.
- **Customizable Tool Tiles & Feature Search**: Search any tool from Home, pin favorite modules, open the **24h Urgent Deadline Alert** modal, or preview live code in the **Mini Code Preview Widget**.

---

## 2. Study Studio (5 Core Pillars)

### Pillar A: Study Shorts Feed
A vertical, TikTok/YouTube Shorts-inspired snap-scroll learning feed (`ArrowUp`/`ArrowDown` keyboard or swipe navigation) with fullscreen theater mode, auto-voice narration, and auto-advance.
- **7 Interactive Card Formats**:
  1. **Concept Hook**: Fast intuition cards built from coursework.
  2. **10-Second Quiz Challenge**: Quick multiple-choice drills with instant rationale.
  3. **Tap-to-Flip Flashcard**: Active recall cards with hints.
  4. **Code Output Puzzle**: Predict console or expression output.
  5. **Interactive "Fix-the-Bug" Coding & SQL Shorts**: Live editable Python, JavaScript, React, or SQL mini-editor right inside the feed where you patch the broken line and verify the fix via AI/server evaluation for combo XP.
  6. **Audio Story Hook**: Bite-sized spoken explainers.
  7. **Roadmap Step**: Micro-milestones pulled from active Mastery Roadmaps.
- **AI Shorts Generator & Storytelling Vibes**: Generate fresh batches from any topic, video segment, audio memo, screenshot, or flashcard set in 5 vibes: **Hype MC**, **Juicy Tea**, **World Cup Call**, **Exam Speedrun**, or **Visual Mental Map**.

### Pillar B: Practice, Drills & Peer Study
- **Adaptive Quizzes & "Quiz Until Mastered (100%)"**: Generates multiple-choice and short-answer quizzes from uploaded lectures, modules, or topics. Short answers receive AI grading with feedback. When **Mastery Until 100%** is enabled, missed concepts automatically trigger targeted follow-up questions until every concept is passed.
- **Flashcards & Study Sets**: Create sets from live voice dictation, recorded audio, handwritten/file scans, or typed notes. Includes an AI-formatted **Optimal Study Guide**, **SM-2 Spaced Repetition** scheduling, a timed **Match Game** (tracking personal best seconds), and full **Practice Tests**.
- **Mistake Vault (`Cuòtíběn`) & Visual Skill Tree**: Automatically captures every missed question from Quizzes, Study Shorts, Boss Rush, and Coach sessions. Students log a *Hansei* root-cause reflection note, track mistake counts, schedule spaced reviews, and watch weak topic nodes turn green on the visual mastery tree as concepts are cleared.
- **60-Second Boss Rush**: High-speed daily timed blitz with a 3-lives bar and combo multipliers pulling specifically from weakest topics and the Mistake Vault.
- **Emergency Exam SOS**: Enter an exam title and hours remaining; creates a triage survival schedule, high-yield cheat points, and rapid survival drills ranked by exam ROI.
- **Study Buddies & Live Duels**: Host or join real-time multiplayer quiz duel rooms and shared flashcard decks via shareable challenge codes, complete with live participant scoreboards (accuracy, combo streak, elapsed time).
- **Community Q&A**: Post coursework questions tagged with courses and verified reference URLs, upvote helpful posts, write peer explanations, and mark accepted solutions.

### Pillar C: AI Tutor (7 Unified Modes)
- **AI Chat**: Course-aware Q&A chatbot referencing uploaded lectures, modules, Smart Notes, meeting logs, Study Sets, and synced emails, displaying clickable source citations.
- **Live Voice Tutor**: Hands-free conversational voice tutoring with microphone speech capture, live status feedback, and spoken AI responses.
- **Socratic Coach**: Guides you step by step with probing questions instead of giving away answers, tracking mastered concepts in your persistent thread.
- **Audio Story Coach**: Converts any course topic into a narrated audio lesson across 5 personas (**Gossip**, **Event MC**, **Sports Cast**, **Storyteller**, **Mentor**) and 6 AI voices (**Kore**, **Puck**, **Aoede**, **Charon**, **Fenrir**, **Zephyr**) with adjustable playback speed (`0.75x–1.5x`) and persistent replay/continuation memory.
- **Teach AI (Protégé Effect)**: Reverses roles—the AI acts as a curious beginner while you teach the concept, pointing out missing logic or unclear steps.
- **Live Camera Tutor**: Uses your device camera/webcam to analyze handwritten equations, textbook pages, hardware, or lab diagrams on the spot.
- **NotebookLM Studio**: Combines multiple course sources into synthesized study briefings, multi-host style **Audio Overviews**, and source-grounded deep dives.

### Pillar D: 3D, Simulation & Code Lab
- **Visualize Anything 3D Studio & Explodable Digital Twins**:
  - **How it works**: Upload a PDF, note, lecture, image, URL, or text prompt to generate a multi-part interactive **Three.js 3D Digital Twin** alongside a **Code Walkthrough**, **Study Poster**, **SVG Diagram**, and **Mind Map**.
  - **3D Controls**: Smooth **Explode All slider (`0–100%`)**, **Studio / Hologram / X-Ray** render shaders, **Isometric / Cutaway Front / Top Blueprint / Focus Part** camera presets, animated signal-flow pulses between connected parts, click-to-inspect part cards with real-world analogies and LaTeX formulas, audio tour narration, conversational **AI 3D Iterator** ("split part X into deeper layers"), and **`.GLB` export** with **Google AR/3D Model Viewer** support.
- **Built-in Verified 3D Medical Anatomy Atlas**: Pre-loaded multi-part anatomical specimens for Nursing and Medical learners (**Human Heart & Great Vessels**, **Full Skeleton**, **Muscular System**, **Brain & Nerves**, **Lungs & Airway**, and **Digestive & Renal**), complete with procedural anatomical textures and clinical formulas.
- **Virtual Simulation Labs (6 Interactive Sandbox Labs)**:
  1. **Nursing Triage (`NURS-201`)**: Adjust O2 liters, head-of-bed elevation, bronchodilators, and IV fluid bolus while watching live SpO2, RR, HR, and systolic BP stabilize.
  2. **Packet Routing (`NET-110`)**: Tune bandwidth, hop count, packet loss %, and MTU bytes to inspect live RTT latency, effective throughput, and TCP congestion behavior.
  3. **SOC Firewall Defense (`SEC-220`)**: Configure WAF rules, rate limits, and MFA enforcement to measure SQL injection and credential-stuffing exposure.
  4. **Acid-Base Titration (`CHEM-105`)**: Titrate 0.1M HCl with 0.1M NaOH (`mL`) and observe real-time pH progression toward the equivalence point.
  5. **Ohm & RC Circuit (`EE-102`)**: Manipulate circuit parameters and inspect voltage/current/time-constant responses.
  6. **Algorithm Trace (`CS-201`)**: Step interactively through algorithmic execution states.
- **Live Code Sandbox & GitHub Analyzer**: Built-in HTML/CSS/JS live preview runner, interactive presets (Single Neuron Forward Pass, Gradient Descent Canvas, Python Self-Attention Trace, Binary Search Tree), AI **Code Visual Assistant** (step-by-step plain-English & visual-analogy breakdowns), Three.js visual presets, and **GitHub Repo & Gist Analyzer** (browse repo trees, inspect code/3D models, and generate visual guides).

### Pillar E: Roadmaps, Maps & Learning DNA
- **Syllabus & Mastery Roadmap Builder**: Upload a syllabus or enter a topic goal to generate staged mastery roadmaps incorporating spaced repetition intervals, Japanese/Chinese mastery techniques (*Kaizen*, *Hansei*, *Cuòtíběn*), assistive scripts, and verified reference links.
- **Universal Knowledge Map**: Cross-course visual graph showing how concepts across different classes reinforce one another (e.g., Linear Algebra -> Gradient Descent -> Neural Networks).
- **Adaptive Learning DNA**: Automatically computes real accuracy and engagement performance across `Auditory`, `Visual`, `Hands-On`, and `Reading` modalities so you see which study mode actually boosts your scores—not just what you prefer.
- **Learning Marketplace**: Publish and 1-click import peer-created Study Decks, Quizzes, Exams, 3D Model Blueprints, WCAG Themes, Templates, Simulations, and Roadmaps.

---

## 3. Library Workspace

### Study Materials & Interactive PDF Annotator
- Upload **Zoom Transcripts / Audio Recordings** (extracts plain-English summaries, speaker name mentions, classified moments, tips/warnings, check questions, and classwork action items) or **Course Modules / PDFs / Slides** (extracts overview, learning objectives, topic breakdowns, and difficulty notes).
- **Offline-Ready PDF Viewer & Annotator**: Stores uploaded PDF files locally in browser IndexedDB so you can re-open and annotate them even without internet. Supports multi-color text **Highlights** and draggable **Sticky Notes** synced to Firestore, plus manual/AI tag editing.

### All-Majors Knowledge & Mastery Library
A dedicated rapid-learning hub organized into **5 domains**, pairing 60-second cheat sheets, 15-second memory tricks, interactive flip cards, 60-second mini-sprints, verified source links, 1-click "Quiz Until Mastered" / "Audio Lesson" launches, and on-demand **AI Custom Turbo Packs**:
1. **Tech, AI & Coding (`14+` Tracks)**: Python, HTML5 & CSS3, TypeScript, JavaScript, Angular, React, Java, C++, Rust, Go, SQL & PostgreSQL, **Artificial Intelligence & Machine Learning**, **Data Science & Analytics**, and **Cybersecurity & CS Systems**.
2. **World Languages (`9` Tracks with Native Audio)**: Spanish, Modern & Classical Greek, Latin, Italian, French, Mandarin Chinese, Japanese, Portuguese, and Korean—with native script tables, romanization/pronunciation guides, false-friend alerts, and Web Speech native audio playback.
3. **Math & Calculus (`5` Tracks + Live Interactive Graph)**: Calculus I (Limits & Derivatives), Calculus II (Integrals & Series), Calculus III (Multivariable & Vectors), **Algebra & Linear Systems**, and **Statistics & Probability**—paired with an interactive SVG function, derivative tangent, definite integral area, and normal-curve visualizer.
4. **Grammar, Citations & Education**:
   - **Grammar, Rhetoric & Citations**: Official APA 7th Edition, MLA 9th Edition, Chicago 17th Notes/Author-Date, IEEE numeric bracket rules, Purdue OWL, Excelsior OWL, and high-frequency grammar fixes (comma splices, active voice, dangling modifiers).
   - **Special Education**: IDEA statute, IEP measurable goals, FAPE, Least Restrictive Environment (LRE), UDL, and accommodations vs. modifications (U.S. Dept. of Ed & Vanderbilt IRIS).
   - **STEM Teaching & Early Childhood / Elementary Ed**: NGSS 5E Inquiry cycle, Science of Reading (Scarborough's Rope / Phonics), and Piaget/Vygotsky Zone of Proximal Development.
5. **Business, Engineering & Healthcare**:
   - **Accounting & Finance**: GAAP equation, DEAD CLIC debits/credits, 3 financial statements, DCF/NPV, SEC EDGAR 10-K filings.
   - **Economics (Micro & Macro)**: Supply/demand equilibrium, elasticity, GDP, monetary/fiscal policy, FRED & BLS datasets.
   - **Supply Chain, Operations & Business Analytics / IS**: Little's Law ($L = \lambda W$), Bullwhip Effect, EOQ inventory, Lean Six Sigma DMAIC, ERP & SQL/BI analytics.
   - **Electrical, Mechanical & Robotics Engineering**: Ohm's/Kirchhoff's laws, $F=ma$, torque, forward kinematics, PID control loops.
   - **Civil, Chemical & Renewable Energy Engineering**: Stress-strain ($\sigma = E\varepsilon$), mass/energy balance, Carnot efficiency, Solar PV, Wind Betz Limit (59.3%), NREL & DOE grid engineering.
   - **Nursing (BSN), Medicine & Dentistry**: NCLEX ABCs prioritization, ADPIE nursing process, ADA Universal tooth numbering, pharmacology safety rights, PubMed/MedlinePlus.
   - **Health Informatics, Admin & Mental Health Counseling**: HL7 FHIR APIs, HIPAA Privacy/Security Minimum Necessary rule, EHR workflows (`HealthIT.gov`), CBT cognitive triangle, Motivational Interviewing (`OARS`), and SAMHSA clinical guides.

### Universal Course Databases, Trusted `.gov` Scholarships & Dev Directory
- **Multi-Database Live Search**: Queries **PubMed / NCBI**, **MedlinePlus NIH (`.gov`)**, **OpenAlex Books & Peer-Reviewed Papers**, and **Google Search Grounding** simultaneously across 18 subject filters (Harvard CS50, MIT OCW, Stanford, Yale, Cornell LII, Purdue OWL, SEC EDGAR, FRED, NREL, U.S. Dept. of Ed, Google/Meta/Microsoft Academies, HRSA/FAFSA/TEACH/CyberCorps `.gov` Scholarships).
- **Verified vs. Unverified Source Trust Badges**: Explicitly distinguishes **Verified Official `.gov`**, **Verified Academic / `.org`**, **Verified Peer-Reviewed DB**, and **Verified Textbook / Book** from **Unverified Web / Media** (e.g., YouTube, freeCodeCamp, W3Schools) so students always know which sources are exam-safe.
- **Dev & AI Resource Directory**: Searchable library of web, React/Angular, backend/SQL, Python/AI, and UI resources where students can also save custom resources.

### Video Catch-Up, Snip & Record Studio, Smart Notebook & Web Clipper
- **Video Catch-Up**: Upload recorded lectures to extract key frames, stream chapters, clip timestamps directly into Study Shorts, and ask questions about specific moments in the video.
- **Snip & Record Studio**: Upload up to 6 screenshots/photos at once for OCR text/task extraction, or record a **Voice Memo** with live audio waveform & real-time speech preview that automatically transcribes and files Smart Notes.
- **Smart Notebook**: Visual card notebook supporting 5 card types (**Code** with syntax/line numbers/wrap settings, **Checklist**, **Note**, **Flashcard**, **Template**), 5 color tags, pinning, reminders, and AI auto-sorting across 12 folders (`School`, `Work`, `Code`, `Images`, `Receipts`, `Passwords`, `Links`, `Contacts`, `Addresses`, `Meeting Notes`, `Screenshots`, `AI Chat`).
- **Chrome Extension Web Clipper** *(Power Tools)*: Downloadable ready-to-load Chrome extension ZIP that sends clipped web pages, selections, or screenshots straight into StudyTrack AI.

---

## 4. Schedule Workspace & Live Meetings

### Classwork & Backlog Board
- Track assignments, labs, quizzes, module readings, lecture catch-ups, and projects across `Urgent Catch-Up`, `In Progress`, `Upcoming`, and `Completed` statuses with estimated completion time, source tags, and course filters.

### Google Workspace Integration (Gmail, Calendar & Docs)
- **Gmail Sync**: Fetches course-related emails via client-side OAuth Bearer token and extracts actionable deadlines, syllabus updates, or notes straight into Classwork or Smart Notes.
- **Two-Way Google Calendar Sync**: View upcoming events, push Classwork tasks onto Google Calendar with duration/reminders, or edit and delete calendar blocks from inside StudyTrack AI.
- **Google Docs Hub**: Browse your Google Docs, import a Google Doc as a Library Module Guide, create a new Google Doc from your Catch-Up Sprint or Progress Report, or append notes to an existing document.

### Live Meeting Assistant & Listener Bot
- Supports **Google Meet**, **Zoom**, **Microsoft Teams**, and **Webex** workflows with configurable STT providers (`Whisper V3`, `Google Speech`, `Deepgram`), speaker diarization, E2EE status tracking, and auto slide capture.
- **Live Class Tools**:
  - Real-time audio recording & transcription.
  - Slide screenshot capture & visual explanation carousel.
  - **Live Ask / Live Bridge**: Ask the AI privately about what the instructor just said without interrupting class.
  - **Teacher Chat Extractor**: Pulls links, exam hints, and announcements from pasted class chat logs.
- **Post-Meeting Archive**: Generates executive overviews, key decisions, open questions, action items (1-click add to Classwork), Q&A logs, **Study Posters**, **Mind Maps**, **Flashcards**, and **Mastery Drills**.

---

## 5. Gamification, Accessibility, Themes & Integrations

### Gamification & Pomodoro Focus Timer
- **XP & Leveling**: Earn Study XP across Study Shorts, Quizzes, Mastery Cards, Mistake Vault clears, Meeting reviews, Roadmaps, and Accessibility usage.
- **Streaks & Streak Freezes**: Tracks active study calendar days and lets you spend earned XP to buy **Streak Freezes** (or retroactively apply a shield to protect yesterday's streak).
- **Knowledge Badges**: 14+ unlockable badges spanning Streaks, Tutor, Library, Meetings, Roadmaps, and Inclusive Learning.
- **Pomodoro Study & Reward Widget**: Built-in focus sprint timer in the top bar that awards bonus XP on completion.

### Accessibility Bar & Inclusive Controls
- **Text & Visual Comfort**: Adjustable text scale (`100%–200%`), High-Contrast mode, **Dyslexia-Friendly** typography & spacing, Reduced Motion, Light/Dark mode, and Simplified Focus Mode.
- **Screen Reader & Speech**: TalkBack-style live ARIA region announcements, natural voice read-aloud (`0.75x–1.5x` speed), hands-free **Voice Navigation Commands**, voice-to-input dictation into focused fields, and a full Keyboard Shortcuts reference.

### Custom Theme Studio & WCAG Contrast Guard
- Customize background modes (presets, multi-stop gradients, custom uploaded image/video wallpapers), glass/solid card surfaces, font families, **App Icon Slots** (switch Lucide or Emoji icons per tab), and optional **Sci-Fi HUD + Particle Cursor**.
- Includes a real-time **WCAG AA / AAA Contrast Checker** with 1-click **Auto-Fix Contrast** plus JSON theme save, import, and export.

### Offline PWA & Integrations Hub
- **Installable PWA**: Home-screen installation on desktop, Android, and iOS with offline app-shell caching, network-resilience badge (`Online`, `Slow 2G`, `Offline`), auto-saved field drafts drawer, and 1-click session resume checkpoints.
- **Integrations Hub** *(in Settings)*: Multi-LLM provider status (Gemini, OpenAI, Anthropic), **Notion** database sync, **Jira** issue export, custom outbound **Webhooks**, downloadable **`.ics` Calendar**, **`.csv`**, **`.xml`** exports, and live **OpenAPI (`openapi.json`)** specification.
