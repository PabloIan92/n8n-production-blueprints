# Production n8n Automation Blueprints & Readiness Auditor (Browser Scanner + GitHub Action)

Catch silent lead loss before it hits production. Drop any exported n8n workflow JSON into our zero-upload browser scanner or GitHub Action CI gate to detect unauthenticated webhooks, missing Dead-Letter Queues (DLQ), retry/timeout gaps, hardcoded secrets, and infinite graph loops in under 1 second. Built for automation engineers, agencies, and DevOps teams running mission-critical n8n pipelines.

- **Try Now (100% In-Browser n8n Auditor, Zero Upload):** [https://pabloian92.github.io/n8n-production-blueprints/](https://pabloian92.github.io/n8n-production-blueprints/?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)
- **Production FastAPI DLQ Upgrade (`$99` Blueprint / `$499` 72h DFY):** [https://pablian.gumroad.com/l/dtczmd](https://pablian.gumroad.com/l/dtczmd?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)
- **Hosted Apify MCP Auditor (`$0.05/audit`):** [https://apify.com/pabloian92/mcp-n8n-reliability-auditor](https://apify.com/pabloian92/mcp-n8n-reliability-auditor?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)

## Quickstart: Run the CI Gate or Local Audit in 30 Seconds

Add the automated reliability gate to any repository via GitHub Actions:

```yaml
- uses: PabloIan92/n8n-production-blueprints@v1
  with:
    path: './workflows'
    min-score: '80'
```

Or clone and run the zero-dependency Node.js CLI and test suite locally (`5/5` tests passing in `90ms`):

```bash
git clone https://github.com/PabloIan92/n8n-production-blueprints.git
cd n8n-production-blueprints
node --test tests/*.mjs
node scripts/audit-n8n-ci.mjs ./03-zero-loss-lead-reconciliation-dlq.json
```

Sample verified CLI output catching 5 concrete reliability findings across 4 nodes:

```text
# n8n Production Readiness Report
- Readiness Score: 27/100 (F) · Risk: CRITICAL
- Nodes Scanned: 4 (1 webhook, 1 external calls)
- Findings: 5 total (1 CRITICAL, 3 HIGH, 1 MEDIUM)
  CRITICAL N8N-001: Webhook authentication is missing or disabled
  HIGH     N8N-002: Webhook lacks DLQ or idempotency protection
  HIGH     N8N-003: External API / DB node lacks retry-on-failure
  HIGH     N8N-007: Workflow has no Error Trigger or errorWorkflow configured
  MEDIUM   N8N-004: HTTP Request node missing request timeout
```

## Included Free Production Templates (Open-Source, MIT License)

1. **`01-whatsapp-redis-debouncer-chatwoot.json`:** Buffers rapid-fire WhatsApp/chat bursts in Redis (8-second rolling debounce) so LLMs respond once with full context, with instant AI-to-human handoff in Chatwoot.
2. **`02-isp-mikrotik-outage-triage-noc.json`:** Multi-vendor WISP/ISP outage webhook receiver with flap-suppression cooldown and automated Tier-1 ticket triage.
3. **`03-zero-loss-lead-reconciliation-dlq.json`:** Zero-loss CRM/webhook lead reconciliation pipeline with Dead-Letter Queue (DLQ) logging and instant Slack/Telegram replay alerts.
4. **`creator-templates/`:** Validated n8n Creator Hub templates ready for direct import.

## Pricing & Production Upgrade Path

The browser scanner, GitHub Action, and 3 core templates in this repo are **100% free (MIT License)**. When your agency or SaaS needs dedicated infrastructure or expanded coverage:

| Option | Best For | Pricing |
| :--- | :--- | :--- |
| **Browser Auditor & GitHub Action (`@v1`)** | Local workflow checks & PR CI gates (9 deterministic rules) | **Free (`$0`)** · MIT License |
| **[n8n AI & Revenue 12-Workflow Pack](https://pablian.gumroad.com/l/zvzqmv?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)** | 12 hardened n8n v1 templates (lead gen, e-commerce, RAG, DevOps) | **`$39` one-time** · MIT License |
| **[Webhook DLQ Shield](https://pablian.gumroad.com/l/dtczmd?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)** | FastAPI + SQLite WAL webhook intake, SHA-256 dedupe & replay | **`$99` Blueprint** / **`$499` 72h DFY** |
| **[Apify MCP n8n Reliability Auditor](https://apify.com/pabloian92/mcp-n8n-reliability-auditor?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)** | Automated audits inside Cursor, Claude & Windsurf | **`$0.05/audit`** Pay-Per-Event (`$0` on errors) |
| **[Apify MCP Webhook Endpoint Auditor](https://apify.com/pabloian92/mcp-webhook-endpoint-auditor?utm_source=github&utm_medium=readme&utm_campaign=n8n-blueprints-cro)** | Live webhook TLS, latency & retry-header validation | **`$0.03/audit`** Pay-Per-Event |

## Security, Privacy & Trust Guarantees

- **Zero-Credentials & Read-Only:** The browser scanner and CLI inspect exported JSON statically without connecting to your n8n server or requesting API keys.
- **Local-First & Sandboxed (`connect-src 'none'`):** The GitHub Pages app enforces a strict Content Security Policy with no data stored and zero outbound network calls.
- **Secret Redaction:** When rule `N8N-005` flags a hardcoded credential, raw secret values are masked in reports.

## FAQ

### Does the in-browser auditor upload my n8n JSON to a backend?
No. All 9 rules (`N8N-001` through `N8N-009`) and the monthly silent lead-loss ROI calculator run locally inside your browser tab under `connect-src 'none'`.

### How do I enforce a minimum readiness score on Pull Requests?
Add `uses: PabloIan92/n8n-production-blueprints@v1` to `.github/workflows/n8n-audit.yml` and set `min-score: '80'`. The action exits non-zero whenever any changed workflow falls below your threshold.

### Related Free Tools
- **[Supabase RLS Guard (In-Browser SQL Auditor)](https://pabloian92.github.io/supabase-rls-auditor/)**
- **[24-Tool DevOps & Automation Hub](https://pabloian92.github.io/dev-automation-tools-hub/)**
