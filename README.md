# Production n8n Automation Blueprints & Readiness Auditor

> **Live In-Browser n8n Workflow Auditor (Zero Upload):** https://pabloian92.github.io/n8n-production-blueprints/

Drop any exported n8n workflow JSON into the browser scanner to catch unauthenticated webhooks, missing Dead-Letter Queues (DLQ), retry/timeout gaps, hardcoded secrets, infinite graph loops, and estimate monthly silent lead loss — 100% locally in your browser.

### Add to GitHub Actions CI
```yaml
- uses: PabloIan92/n8n-production-blueprints@v1
  with:
    path: './workflows'
    min-score: '80'
```

### Included Production Templates
1. **`01-whatsapp-redis-debouncer-chatwoot.json`** — Buffers rapid-fire WhatsApp/chat bursts in Redis (8-second rolling debounce) so LLMs respond once with full context, with instant AI-to-human handoff in Chatwoot.
2. **`02-isp-mikrotik-outage-triage-noc.json`** — Multi-vendor WISP/ISP outage webhook receiver with flap-suppression cooldown and automated Tier-1 ticket triage.
3. **`03-zero-loss-lead-reconciliation-dlq.json`** — Zero-loss CRM/webhook lead reconciliation pipeline with Dead-Letter Queue (DLQ) logging and instant Slack/Telegram replay alerts.

## Zero-Loss Webhook Infrastructure & MCP
- **Webhook DLQ Shield ($99 Blueprint / $499 DFY 72h):** https://pablian.gumroad.com/l/dtczmd
- **Apify MCP Actor — n8n Reliability Auditor ($0.05/audit):** https://apify.com/pabloian92/mcp-n8n-reliability-auditor
- **Apify MCP Actor — Webhook Endpoint Auditor ($0.03/audit):** https://apify.com/pabloian92/mcp-webhook-endpoint-auditor
- **Supabase RLS Guard (In-Browser SQL Auditor):** https://pabloian92.github.io/supabase-rls-auditor/
- **Case Studies & 72-Hour Turnkey Deployments:** https://pabloian92.github.io/netops-automation-global/