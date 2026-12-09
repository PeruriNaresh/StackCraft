# StackCraft Enterprise: Interactive Gamified Full-Stack Assessment Platform
## Architecture Blueprint & Engineering Artifact Repository

Welcome to the production-grade architectural and engineering specification repository for the **Interactive Gamified Full-Stack Assessment Platform** (Spring Boot 3.3+ & Angular 18+).

This repository contains the complete technical design, database schemas, API contracts, Kubernetes infrastructure manifests, and AI evaluation rubrics designed for universities, engineering colleges, corporate upskilling programs, and enterprise hiring organizations.

---

## 📁 Repository Structure

```
.
├── ARCHITECTURAL_SPECIFICATION.md    # Master 25-Section Architecture Specification
├── schema.sql                         # Complete PostgreSQL 16 Production Relational & Analytical DDL
├── api-spec.yaml                      # OpenAPI 3.0 REST & WebSocket Contract Definitions
├── kubernetes-sandbox-crd.yaml        # K8s CRD, gVisor RuntimeClass, NetworkPolicy & Pod Manifest
├── ai-evaluation-rubrics.json         # Level 4 Architecture Multimodal Rubrics, Weights & Prompts
└── README.md                          # Executive Overview & Repository Guide
```

---

## 🚀 Key Architectural Pillars

### 1. In-Situ Full-Stack Sandboxing
- **Fast Startup:** Kubernetes Operator with pre-warmed pod pool delivering live interactive Spring Boot + Angular + Monaco IDE environments in **$\le 2.5\text{ seconds}$**.
- **Kernel-Level Isolation:** Sandboxed using **gVisor (`runsc`)** to intercept all untrusted user-space system calls, preventing host escapes or cross-tenant contamination.
- **Live Preview Gateway:** Dynamic subdomain routing (`*.preview.codearena.io`) allowing candidates to interact directly with running Angular apps and view live Spring Boot logs.

### 2. Four-Tier Progressive Assessment Journey
- **Level 1: Environment & Integration Debugging:** Diagnose port mismatches, CORS restrictions, missing properties, and broken dependencies.
- **Level 2: API Contract & Payload Alignment:** Reconcile `@RequestParam` vs `@RequestBody`, date serialization, DTO mismatches, and HTTP headers.
- **Level 3: Core Feature Implementation:** Build complete features across Angular UI forms, Spring REST controllers, Service layers, and JPA Specifications, evaluated by hidden automated test suites.
- **Level 4: AI-Evaluated System Architecture:** Model distributed enterprise systems on an interactive HTML5 canvas evaluated across 10 dimensions using multimodal vision LLMs and deterministic graph traversal.

### 3. Gamification & Economic Incentives
- **Dynamic Hint Economy:** Multi-tier hints (Small clue: -5%, Guided direction: -10%, Detailed explanation: -20%) penalize final scores mathematically.
- **Item Response Theory (2PL IRT):** Measures true latent candidate capability ($\theta$) independent of test difficulty.
- **XP Progression & Leaderboards:** Real-time XP awarding, streak multipliers, and tiered badges (*Zero-Hint Grandmaster*, *Clean Architecture Champion*).

---

## 🛠️ Quickstart: Initializing the Database

To initialize the PostgreSQL 16 schema:

```bash
psql -U postgres -d stackcraft_db -f schema.sql
```

---

## 📄 Documentation Reference

For the comprehensive 25-section architectural document covering all product requirements, C4 diagrams, microservices, security threat models, and release roadmaps, refer to:
- [ARCHITECTURAL_SPECIFICATION.md](file:///C:/Users/MounaSumaMandava/Desktop/FullStackAssessmentPlatform/ARCHITECTURAL_SPECIFICATION.md)
- Artifact Document: [FULL_STACK_ASSESSMENT_PLATFORM_MASTER_SPEC.md](file:///C:/Users/MounaSumaMandava/.gemini/antigravity/brain/877e8681-e461-46fe-b289-ad3f8e8ea1d9/FULL_STACK_ASSESSMENT_PLATFORM_MASTER_SPEC.md)

