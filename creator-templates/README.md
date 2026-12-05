# n8n Creator Templates

Three sanitized workflow exports are ready to import through **n8n → Add workflow → Import from file**. They are inactive by default. Review the sticky notes on each canvas, set environment variables in your n8n instance, attach HTTP authentication credentials, and test every branch with synthetic events before activating.

| File | Setup contract |
| --- | --- |
| `01-zero-loss-webhook-dlq.json` | Set `WEBHOOK_HMAC_SECRET`, `FORWARD_URL`, `DLQ_API_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Provide a durable DLQ API with `POST /items`, `GET /items`, and `DELETE /items/{id}`. The destination must be idempotent. On self-hosted n8n, allow the built-in `crypto` module for the validation Code node. Verify raw-body signature handling against your webhook sender. |
| `02-whatsapp-ai-lead-qualifier.json` | Set `SESSION_API_URL`, `LLM_API_URL`, `CALENDAR_API_URL`, `HANDOFF_API_URL`, `CRM_API_URL`. The session API must atomically claim message IDs. Have the LLM API return JSON with `intent`, `score`, `book`, and `summary`. Configure WhatsApp webhook verification and HTTP authentication. |
| `03-infra-downtime-auto-triage.json` | Set `DIAGNOSTIC_API_URL`, `AI_SUMMARY_API_URL`, `RECOVERY_API_URL`, `INCIDENT_API_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Keep router credentials in the diagnostic service, and allowlist recovery actions. The summary API must return `summary` and `route` (`auto` or `P1`). |

These are integration templates: their external APIs and credentials are intentionally left for the importer. The DLQ workflow acknowledges only after forwarding or durable storage succeeds, but an outage of n8n or the DLQ service can still prevent intake. Configure upstream retries, monitor failed executions, and test replay idempotency before calling the flow loss resistant.

## Submit to n8n Creator Hub

1. Import each JSON into a current n8n instance, configure sandbox endpoints and credentials, and capture a successful execution for each branch. Remove execution data and any secrets before exporting a submission copy.
2. Open [n8n.io/creators](https://n8n.io/creators), choose **Join now**, create a Creator Hub account, and follow its current submission guide and dashboard prompts.
3. Submit the first free template with a clear use case, setup steps, and a sanitized workflow export. New creators submit one at a time; submit the next after approval. Three approved templates currently qualify for Verified Creator status. Approval and verification are decided by n8n, not by importing these files.

Creator Hub policy can change. Check the [official Creator Hub FAQ](https://support.n8n.io/article/becoming-an-n8n-template-creator-and-getting-help) when submitting.
