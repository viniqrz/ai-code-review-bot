# 🔍 Code Review Bot

An AI-powered code review assistant that analyzes pull requests, identifies issues, suggests improvements, and provides actionable feedback — integrated with GitHub/GitLab.

---

## 🎯 Overview

This project showcases AI engineering and DevOps skills by building a production-ready code review automation tool that combines static analysis, LLM-based review, and seamless GitHub integration.

### Key Features

- **Automated PR Analysis**: Triggered on every pull request
- **Multi-layer Review**: Static analysis + LLM deep review
- **Inline Comments**: Feedback directly on changed lines
- **Fix Suggestions**: GitHub-native suggested changes
- **Custom Rules**: Define team-specific patterns
- **Multi-language**: Python, TypeScript, Go, Java, and more

---

## 📋 Specifications

### Functional Requirements

| ID | Requirement | Priority |
|----|-------------|----------|
| FR1 | Receive GitHub webhook on PR create/update | P0 |
| FR2 | Fetch PR diff and changed file contents | P0 |
| FR3 | Run static analysis (linting, security) | P0 |
| FR4 | Perform LLM-based code review | P0 |
| FR5 | Post inline comments on specific lines | P0 |
| FR6 | Post summary comment with overall assessment | P0 |
| FR7 | Suggest code fixes using GitHub suggestions | P1 |
| FR8 | Support custom review rules per repository | P1 |
| FR9 | Incremental review (only new changes) | P2 |
| FR10 | Learn from accepted/rejected suggestions | P2 |

### Non-Functional Requirements

| ID | Requirement | Target |
|----|-------------|--------|
| NFR1 | Review latency (small PR <10 files) | < 30 seconds |
| NFR2 | Review latency (large PR 50+ files) | < 3 minutes |
| NFR3 | Webhook response time | < 200ms |
| NFR4 | Concurrent PR processing | 20 simultaneous |
| NFR5 | False positive rate | < 15% |

---

## 👥 Use Cases

### UC1: Automatic PR Review

**Actor**: Developer  
**Trigger**: Pull request created or updated  
**Flow**:
1. Developer opens a pull request
2. GitHub sends webhook to bot
3. Bot fetches PR diff and context
4. Bot runs static analysis tools
5. Bot performs LLM analysis
6. Bot posts inline comments and summary
7. Developer addresses feedback

### UC2: Request Re-review

**Actor**: Developer  
**Precondition**: PR has been reviewed  
**Flow**:
1. Developer pushes new commits
2. Bot detects incremental changes
3. Bot reviews only new/modified code
4. Bot updates existing comments if resolved
5. Bot posts new findings

### UC3: Configure Custom Rules

**Actor**: Team Lead  
**Precondition**: Repository has bot installed  
**Flow**:
1. Team lead creates `.codereview.yml` in repo
2. Lead defines custom patterns and rules
3. Bot loads configuration on next review
4. Bot enforces custom rules alongside defaults

---

## 🔄 User Flows

### PR Review Flow

```mermaid
flowchart TD
    A[PR Created/Updated] --> B[GitHub Webhook]
    B --> C[Queue Job]
    C --> D[Fetch PR Data]
    
    D --> E{Incremental?}
    E -->|Yes| F[Get Only New Changes]
    E -->|No| G[Get Full Diff]
    
    F & G --> H[Fetch File Contents]
    H --> I[Load Repo Config]
    
    I --> J[Static Analysis]
    I --> K[LLM Review]
    I --> L[Custom Rules]
    
    J & K & L --> M[Aggregate Findings]
    M --> N[Deduplicate Issues]
    N --> O[Generate Comments]
    
    O --> P[Post Inline Comments]
    O --> Q[Post Summary]
    O --> R[Update Check Status]
```

### Analysis Pipeline

```mermaid
flowchart LR
    subgraph Input
        DIFF[PR Diff]
        FILES[File Contents]
        CTX[Repo Context]
    end
    
    subgraph Analysis
        subgraph Static
            LINT[Linting]
            SEC[Security Scan]
            TYPE[Type Check]
        end
        
        subgraph LLM
            BUGS[Bug Detection]
            STYLE[Style Review]
            PERF[Performance]
            ARCH[Architecture]
        end
        
        subgraph Rules
            CUSTOM[Custom Patterns]
            BLOCK[Blocklist]
        end
    end
    
    subgraph Output
        ISSUES[Issue List]
        FIXES[Suggested Fixes]
        SCORE[Health Score]
    end
    
    DIFF & FILES & CTX --> Static & LLM & Rules
    Static & LLM & Rules --> ISSUES & FIXES & SCORE
```

---

## 🏗️ Technical Architecture

### System Architecture

```mermaid
flowchart TB
    subgraph GitHub
        PR[Pull Request]
        WH[Webhook]
        API[GitHub API]
    end
    
    subgraph Bot["Cloudflare Worker"]
        GW[Webhook Handler]
        
        subgraph Services
            FETCH[GitHub Service]
            STATIC[Pattern Matcher]
            LLM[Workers AI]
            RULES[Rules Engine]
            POST[Comment Service]
        end
    end
    
    subgraph Storage
        D1[(D1 SQLite)]
    end
    
    PR --> WH --> GW
    GW --> FETCH --> API
    GW --> STATIC
    GW --> LLM
    GW --> RULES
    GW --> POST --> API
    
    Services --> D1
```

### Webhook Processing

```mermaid
sequenceDiagram
    participant GH as GitHub
    participant WH as Webhook Handler
    participant LLM as Workers AI
    participant API as GitHub API
    
    GH->>WH: POST /webhook (PR event)
    WH->>WH: Verify signature
    WH->>API: Fetch PR diff
    API-->>WH: Diff data
    
    WH->>WH: Run pattern matching
    WH->>LLM: Analyze code
    LLM-->>WH: Review results
    
    WH->>WH: Merge findings
    WH->>API: Post comments
    WH-->>GH: 200 OK
```

### Data Models

```mermaid
erDiagram
    REPOSITORY {
        uuid id PK
        string github_id
        string owner
        string name
        jsonb config
        timestamp installed_at
    }
    
    PULL_REQUEST {
        uuid id PK
        uuid repo_id FK
        int pr_number
        string head_sha
        string state
        timestamp created_at
    }
    
    REVIEW {
        uuid id PK
        uuid pr_id FK
        string sha
        int total_issues
        float health_score
        timestamp completed_at
    }
    
    ISSUE {
        uuid id PK
        uuid review_id FK
        string file_path
        int line_number
        string severity
        string category
        text message
        text suggestion
    }
    
    FEEDBACK {
        uuid id PK
        uuid issue_id FK
        string action
        timestamp created_at
    }
    
    REPOSITORY ||--o{ PULL_REQUEST : has
    PULL_REQUEST ||--o{ REVIEW : has
    REVIEW ||--o{ ISSUE : contains
    ISSUE ||--o{ FEEDBACK : receives
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Runtime** | Cloudflare Workers | Edge serverless |
| **Language** | TypeScript | Type-safe development |
| **Framework** | Hono | Lightweight web framework |
| **LLM** | Workers AI (Llama 3) | Free self-hosted inference |
| **GitHub** | Octokit | GitHub API client |
| **Database** | D1 (SQLite edge) | Review history |
| **ORM** | Drizzle | Type-safe queries |
| **Deployment** | Wrangler | Cloudflare CLI |

> **💡 Workers AI Free Tier**: 10,000 neurons/day (~100-300 code reviews) at $0 cost!

---

## 📁 Project Structure

```
code-review-bot/
├── src/
│   ├── index.ts                    # Worker entry point
│   ├── router.ts                   # Hono router
│   │
│   ├── handlers/
│   │   ├── webhook.ts              # GitHub webhook handler
│   │   └── api.ts                  # REST API handlers
│   │
│   ├── services/
│   │   ├── github.ts               # Octokit wrapper
│   │   ├── review.ts               # Review orchestration
│   │   ├── llm.ts                  # Workers AI client
│   │   └── rules.ts                # Custom rules engine
│   │
│   ├── db/
│   │   ├── schema.ts               # Drizzle D1 schema
│   │   └── client.ts               # D1 client
│   │
│   ├── prompts/
│   │   └── review.ts               # LLM prompts
│   │
│   └── types/
│       └── index.ts                # Type definitions
│
├── test/
│   └── *.test.ts
│
├── wrangler.toml                   # Cloudflare config
├── drizzle.config.ts
├── package.json
└── README.md
```

---

## ⚙️ Configuration

### Repository Config (`.codereview.yml`)

```yaml
# Enable/disable features
enabled: true
auto_approve: false

# Languages to review
languages:
  - typescript
  - python

# Severity threshold for blocking merge
block_on: critical

# Custom rules
rules:
  - pattern: "console.log"
    message: "Remove debug logging before merge"
    severity: warning
    
  - pattern: "TODO|FIXME"
    message: "Unresolved TODO found"
    severity: info

# Excluded paths
exclude:
  - "**/*.test.ts"
  - "**/vendor/**"
  - "docs/**"

# LLM settings
llm:
  model: llama-3-8b       # Workers AI model (free)
  # model: gpt-4          # Or use OpenAI (paid)
  focus:
    - security
    - performance
    - best-practices
```

---

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- Cloudflare account (free)
- GitHub App credentials

### Installation

```bash
# Clone repository
git clone https://github.com/yourusername/code-review-bot.git
cd code-review-bot

# Install dependencies
npm install

# Login to Cloudflare
npx wrangler login

# Create D1 database
npx wrangler d1 create code-review-db

# Run migrations
npm run db:migrate

# Start local dev server
npm run dev
```

### Wrangler Configuration

`wrangler.toml`:

```toml
name = "code-review-bot"
main = "src/index.ts"
compatibility_date = "2024-01-01"

# D1 Database
[[d1_databases]]
binding = "DB"
database_name = "code-review-db"
database_id = "your-database-id"

# Workers AI (free!)
[ai]
binding = "AI"

# Secrets (set via wrangler secret put)
# GITHUB_APP_ID
# GITHUB_PRIVATE_KEY
# GITHUB_WEBHOOK_SECRET
```

### Environment Secrets

```bash
# Set secrets
npx wrangler secret put GITHUB_APP_ID
npx wrangler secret put GITHUB_PRIVATE_KEY
npx wrangler secret put GITHUB_WEBHOOK_SECRET

# Optional: for OpenAI fallback
npx wrangler secret put OPENAI_API_KEY
```

### Deploy to Cloudflare

```bash
# Deploy to production
npm run deploy
# or
npx wrangler deploy
```

### Workers AI Usage Example

```typescript
// src/services/llm.ts
export async function reviewCode(env: Env, diff: string): Promise<ReviewResult> {
  const response = await env.AI.run('@cf/meta/llama-3-8b-instruct', {
    messages: [
      {
        role: 'system',
        content: 'You are a senior code reviewer. Analyze the diff and provide feedback.'
      },
      {
        role: 'user', 
        content: `Review this code change:\n\n${diff}`
      }
    ],
    max_tokens: 1024
  });

  return parseReviewResponse(response);
}
```

---

## 📊 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/webhook` | GitHub webhook receiver |
| `GET` | `/api/repos` | List installed repositories |
| `GET` | `/api/repos/{id}/reviews` | Get review history |
| `GET` | `/api/reviews/{id}` | Get review details |
| `POST` | `/api/repos/{id}/config` | Update repository config |
| `GET` | `/health` | Health check |

---

## 🧪 Testing Strategy

- **Unit Tests**: Individual analyzers, parsers, formatters
- **Integration Tests**: GitHub API mocking, webhook handling
- **E2E Tests**: Real PR reviews on test repository
- **Accuracy Tests**: Measure false positive/negative rates

### Test Commands

```bash
npm run test           # Unit tests
npm run test:int       # Integration tests
npm run test:e2e       # End-to-end tests
npm run test:accuracy  # Review quality metrics
```

---

## 📈 Metrics & Monitoring

| Metric | Description |
|--------|-------------|
| `review_latency_seconds` | Time from webhook to completion |
| `issues_found_total` | Count by severity and category |
| `comments_posted_total` | Comments per PR |
| `suggestions_accepted_rate` | % of suggestions developers accept |
| `queue_depth` | Pending jobs in queue |

---

## 📈 Future Enhancements

- [ ] GitLab and Bitbucket support
- [ ] Self-hosted LLM option (Llama, CodeLlama)
- [ ] PR size recommendations
- [ ] Auto-fix for simple issues
- [ ] Team analytics dashboard
- [ ] Slack/Discord notifications

---

## 📄 License

MIT License - See [LICENSE](LICENSE) for details.
