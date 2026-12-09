# StackCraft Enterprise: Prototype Assessment Platform (V2 Multi-Role)
## Interactive Gamified Full-Stack Assessment Ecosystem (Spring Boot 3.3 & Angular 18)
**Stack:** 100% Free & Open-Source Built-ins (Node.js + HTML5 / CSS3 / Vanilla JS)  
**Zero External Dependencies:** Runs out of the box with zero npm packages and zero paid cloud services.

---

## ⚡ Instant Quickstart

In your PowerShell or terminal, run:

```bash
cd C:\Users\MounaSumaMandava\Desktop\FullStackAssessmentPlatform\prototype
node server.js
```

Or:
```bash
npm start
```

Then open your browser at:
👉 **[http://localhost:3000](http://localhost:3000)**

---

## 🌟 What's New in V2: Enterprise Multi-Role Support

The prototype has been upgraded with a top-header **Role Switcher Dropdown** allowing instant switching between five core enterprise personas:

### 1. 👨‍🎓 Student / Trainee
- **Assessment Arena:** Interactive in-browser IDE (Monaco style with file explorer, line numbers, terminal, live preview, console, and network logs).
- **All 4 Levels Supported:**
  - *Level 1:* Port & CORS configuration debugging.
  - *Level 2:* `@RequestParam` vs `@RequestBody` API contract reconciliation.
  - *Level 3:* Certification service domain logic & reactive form validation.
  - *Level 4:* Interactive HTML5 vector architecture canvas with 10-dimension AI evaluation.
- **Gamification:** Dynamic hint economy (-5%, -10%, -20%), XP, streaks, and leaderboards.

### 2. ✍️ Question Author Studio
- **Question Bank Inventory:** Live table of all challenges with status tags (`PUBLISHED`, `DRAFT`, `UNDER_REVIEW`).
- **AI-Assisted Challenge Generator:** Enter a natural language directive (e.g. *"Create a Level 2 challenge involving Spring Security JWT filter and Angular HttpInterceptor"*). The AI agent synthesizes code, defects, reference solutions, and test rules in real time.
- **Canary Solver Bot:** Spawns an ephemeral test runner that executes the reference solution against the test harness to verify a 0% false-positive rate.
- **Submit for Review:** Enqueues the draft challenge into the review workflow.

### 3. 🔍 Technical Reviewer Hub
- **Review Queue:** Displays all submitted questions awaiting QA.
- **Diff & Asset Inspection:** Inspects author problem statements, injected defects, and reference solutions.
- **Canary Bot Trigger:** Re-runs automated canary tests directly from the reviewer view.
- **One-Click Decisions:** Approve for publishing, reject with feedback, or request author modifications.
- **Review Audit Logs:** Displays timestamped history of review decisions.

### 4. 📊 Instructor / Mentor Analytics
- **Cohort KPIs:** Active trainee count (48), completion rate (87.5%), and cohort average score (3,420 pts).
- **Interactive Competency Heatmap:** Real-time visualization of cohort mastery across 6 engineering dimensions.
- **Frequent Defect Patterns:** Highlights the most common candidate mistakes (e.g., 64.2% CORS errors, 48.5% RequestBody mismatches).

### 5. ⚙️ Platform Admin Console
- **Interactive RBAC Permission Matrix:** Full dynamic mapping of permissions (`SESSION_LAUNCH`, `CHALL_CREATE`, `CANARY_EXEC`, `CHALL_REVIEW`, `BATCH_ANALYTICS`, `USER_MANAGE`) across all five roles.
- **Security & Governance:** Demonstrates tenant-isolated access controls and system configuration rules.

---

## 📂 Prototype Directory Layout

```
prototype/
├── package.json               # Standard npm scripts
├── server.js                  # Pure Node.js V2 server with Question Bank, RBAC, Studio & Canary bot
├── README.md                  # This guide
├── public/
│   ├── index.html             # Multi-role UI layout with role switcher & views
│   ├── css/
│   │   └── style.css          # Dark-theme styles for IDE, Studio, Reviewer, and Admin
│   └── js/
│       ├── app.js             # V2 controller managing roles, question bank, canary bots & test runs
│       └── canvas.js          # Pure HTML5 vector architecture canvas engine
└── challenges/
    ├── level1/                # Port & CORS challenge
    ├── level2/                # DTO contract challenge
    ├── level3/                # Certification service challenge
    └── level4/                # System architecture problem
```
