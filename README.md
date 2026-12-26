<div align="center">

# ShadowSelf

**Explore how your online writing may come across.**

An AI-powered reflection workspace for bringing together writing from GitHub, Reddit and other sources.

[Live deployment](https://shadowself-web.3hp22d1nwrf20.ap-southeast-2.cs.amazonlightsail.com/) · [Getting started](#-quick-start) · [AWS deployment](deploy/aws/README.md)

</div>

---

## Overview

ShadowSelf collects writing you choose to share and generates a reflection on its tone, communication style, recurring topics and estimated Big Five patterns. Browse your sources, generate a reflection and revisit previous snapshots.

These AI-generated estimates describe patterns in the submitted writing. They are exploratory and do not constitute a clinical assessment.

## ✨ Features

| Feature | Description |
| --- | --- |
| GitHub import | Collect public profile information, repositories and recent public activity by username. |
| Reddit import | Read public posts and comments from RSS/Atom feeds by username when available. The local build also accepts account-owner ZIP exports. |
| Gmail import | Import messages through Google OAuth after configuring the Google integration. |
| Social exports | Upload supported LinkedIn, Facebook and Instagram archives. Available fields depend on the export format. |
| Manual writing | Paste posts, notes or messages. Longer samples are split into chunks for analysis. |
| Collection controls | Review source counts, remove imported items or disconnect the browser workspace. Saved snapshots remain in history. |
| Big Five reflection | Explore estimates of openness, conscientiousness, extraversion, agreeableness and neuroticism. |
| Sentiment and topics | Identify emotional tone and recurring themes across submitted writing. |
| Profile synthesis | Combine agent outputs into a narrative with strengths, areas to consider and communication style. |
| History | Revisit saved analysis snapshots in PostgreSQL. |
| Help and navigation | Use the question-mark guide and responsive Sources, Reflection and History pages on desktop or mobile. |

Reddit RSS availability depends on Reddit allowing the requests. ZIP upload is available in the local build for account-owner exports. Local development and testing are possible with the local build. Gmail requires Google OAuth configuration.

## 🛠 Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite, React Router, Lucide | Responsive pages, navigation, icons and production builds |
| Backend | Python, FastAPI, Uvicorn, Pydantic | Async HTTP API, request validation and application serving |
| Database | PostgreSQL, SQLAlchemy asyncio, asyncpg | Stores workspaces, normalized posts and profile snapshots |
| AI orchestration | LangChain, LangChain Groq, Groq | Coordinates sentiment, topic and personality agents and synthesizes reflections |
| Ingestion | HTTPX, RSS/Atom XML, CSV/JSON/ZIP parsers | Fetches and normalizes source material |
| Google integration | Google Auth, Google API client | Gmail OAuth and message retrieval |
| Browser tooling | Playwright, Beautiful Soup | Optional LinkedIn rendering and HTML extraction helper |
| Search | Tavily | Optional public-profile search helper |
| Background processing | Celery, Redis | Task app and broker scaffolding for future background analysis |
| Packaging | Docker, Docker Compose, uv, npm | Container builds, local services and dependency management |
| Cloud | Amazon Lightsail, CloudFormation | Container hosting, managed PostgreSQL and infrastructure definitions |

The current analysis endpoint runs in the request. The Celery analysis task remains a TODO. The compact AWS image excludes Playwright browser binaries; the full Dockerfile supports optional browser installation.

The example configuration uses OpenAI's GPT-OSS 20B model hosted by Groq.

## 🏗 Architecture

```mermaid
flowchart LR
    U[User] --> UI[React web app]
    UI --> API[FastAPI routes]
    API --> I[Source importers]
    S[GitHub / Reddit RSS / Gmail / uploads] --> I
    I --> DB[(PostgreSQL)]
    API --> R[Read collected posts]
    DB --> R
    R --> O[LangChain orchestrator]
    O --> P[PersonalityAgent]
    O --> T[TopicsAgent]
    O --> E[SentimentAgent]
    P --> B[ProfileBuilder]
    T --> B
    E --> B
    P <--> G[Groq via ChatGroq]
    T <--> G
    E <--> G
    B <--> G
    B --> DB
    DB --> API
```

The analysis route runs the LangChain workflow asynchronously within the request. The three analysis chains receive the same formatted posts through `RunnablePassthrough.assign`; the profile builder receives their outputs. Celery and Redis scaffolding is separate from this active path.

## LangChain agents and prompts

The [orchestrator](backend/agents/orchestrator.py) coordinates three analysis agents and a final profile builder. Each chain builds a prompt, calls `ChatGroq` and parses the JSON response using the shared [LLM client](backend/agents/llm_json.py). The client formats up to 40 posts, truncating each to 1,500 characters.

| Component | Prompt instructions | Output |
| --- | --- | --- |
| [PersonalityAgent](backend/agents/personality_agent.py) | Estimate Big Five traits from linguistic signals, with evidence and confidence. Avoid diagnosis. | `ocean`, `confidence`, `rationale` |
| [TopicsAgent](backend/agents/topics_agent.py) | Cluster posts into recurring themes, assign weights and provide short examples. | `topics` with `theme`, `weight`, `example_posts` |
| [SentimentAgent](backend/agents/sentiment_agent.py) | Summarize dominant emotions, valence and changes in tone. | `dominant`, `valence`, `arc`, `rationale` |
| [ProfileBuilder](backend/agents/profile_builder.py) | Synthesize the three outputs into a specific, evidence-grounded reflection in second person. Avoid clinical or offline-behavior claims. | Headline, summary, Big Five estimates, strengths, blind spots, topics and communication guidance |

Prompt templates live in [backend/agents/prompts](backend/agents/prompts/). Each chain adds its output instructions and input data at runtime.

- [Personality prompt](backend/agents/prompts/personality.txt) asks for evidence-driven scores and confidence from 0 to 1.
- [Topics prompt](backend/agents/prompts/topics.txt) asks for weighted themes and examples.
- [Sentiment prompt](backend/agents/prompts/sentiment.txt) asks for dominant tone, valence from -1 to 1 and an emotional arc.
- [Profile merge prompt](backend/agents/prompts/profile_merge.txt) requests a warm, specific JSON profile grounded in the agent outputs.

### Prompt excerpts

```text
PersonalityAgent
Read the posts below and estimate OCEAN trait scores based on actual linguistic signals.
For each trait also estimate your confidence (0 = wild guess, 1 = very clear evidence).

TopicsAgent
Cluster posts into themes with weights and examples.

SentimentAgent
Summarize dominant emotions, valence, and any notable shifts.

ProfileBuilder
Ground every claim in actual evidence from the posts.
Do NOT diagnose mental health conditions.
Do NOT make claims about offline behavior — only online presence.
```

The linked templates contain the complete instructions. The Python chains append JSON schemas and the formatted posts or agent outputs.

Model scores and confidence are generated estimates. They have no clinical validation.

## 📂 Project structure

```text
Shadowself/
├── backend/
│   ├── agents/           # AI analysis
│   ├── ingestion/        # Source clients and parsers
│   ├── routers/          # API endpoints
│   └── schemas/          # Request and response models
├── db/                   # Database models and sessions
├── frontend/             # React and TypeScript source
├── frontend_static/      # Built frontend
├── deploy/aws/          # Lightsail and CloudFormation deployment
├── scripts/             # Local checks and smoke tests
└── main.py              # FastAPI entry point
```

## 🚀 Quick start

### Prerequisites

- Python 3.11–3.13 and [uv](https://docs.astral.sh/uv/)
- Node.js 20+ and npm
- Docker Desktop
- A Groq API key for AI analysis

### 1. Install dependencies

```powershell
uv sync
npm --prefix frontend ci
npm --prefix frontend run build
```

### 2. Configure the application

```powershell
Copy-Item .env.example .env
```

Set `GROQ_API_KEY` in `.env`. Choose a model available to your Groq account using `GROQ_MODEL`. The example database URL matches the local Compose service. Keep your local `.env` out of Git.

### 3. Start PostgreSQL and the app

```powershell
docker compose up -d
uv run uvicorn main:app --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). API documentation is available at [/docs](http://127.0.0.1:8000/docs).

For frontend development, run `npm --prefix frontend run dev` in a second terminal while the API is running.

## 📖 Using ShadowSelf

1. Open **Sources** and add writing or a public username.
2. Review the collection and remove unwanted sources.
3. Select **Analyze my writing**.
4. Explore **Reflection** and **History**.

Disconnecting a workspace clears its selection in the browser. Removing a source deletes its imported items from that workspace. Previously saved snapshots remain.

## 🧪 Checks

```powershell
.\scripts\test.ps1
npm --prefix frontend run build
.\scripts\smoke_mvp.ps1 -Source github -Account octocat
```

The smoke test requires a running API and calls the configured AI provider. Reddit RSS can be tested with `-Source reddit -Account <username>`, subject to feed availability.

## ☁️ AWS deployment

The deployment guide covers [Lightsail, PostgreSQL and CloudFormation](deploy/aws/README.md). The estimated base cost is $45/month before usage charges and external AI costs. The $75 target is not a hard spending cap.

The last confirmed deployment was `web.2`. Later local Reddit changes have not been published. Check the deployment state before relying on the live URL.

## Limitations

- The public prototype has no user account system. Avoid submitting sensitive writing.
- Public source availability and provider rate limits can affect imports.
- Only submit material you have permission to use.
- AI reflections are estimates and should not be used for clinical or consequential decisions.

## Contributing

Issues and pull requests are welcome. Include steps to reproduce bugs and run the local checks before submitting changes.
