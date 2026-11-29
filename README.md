# Production n8n Automation Blueprints (Docker / Redis / Chatwoot / ISP NOC)

Ready-to-import n8n workflow templates engineered for high-reliability agency, SaaS, and ISP operations:

1. **`01-whatsapp-redis-debouncer-chatwoot.json`** — Buffers rapid-fire WhatsApp/chat bursts in Redis (8-second rolling debounce) so LLMs respond once with full context, with instant AI-to-human handoff in Chatwoot.
2. **`02-isp-mikrotik-outage-triage-noc.json`** — Multi-vendor WISP/ISP outage webhook receiver with flap-suppression cooldown and automated Tier-1 ticket triage.
3. **`03-zero-loss-lead-reconciliation-dlq.json`** — Zero-loss CRM/webhook lead reconciliation pipeline with Dead-Letter Queue (DLQ) logging and instant Slack/Telegram replay alerts.

## Related Open-Source Tools & Architecture
- **ISP Network Monitor (FastAPI + Docker):** https://github.com/PabloIan92/isp-network-monitor
- **Apify Standby MCP Server (MikroTik Auditor + ROI Calculator):** https://github.com/PabloIan92/mcp-isp-network-auditor
- **Case Studies & 72-Hour Turnkey Deployments:** https://pabloian92.github.io/netops-automation-global/