// n8n-engine.js — Deterministic n8n Production Readiness & Webhook DLQ Auditor
// Co-authored by Experiential GPT-6 Luna + Antigravity. Zero external dependencies.
// Runs identically in browsers and Node.js 20+.

export const RULES = Object.freeze({
  'N8N-001': Object.freeze({
    id: 'N8N-001',
    severity: 'CRITICAL',
    penalty: 20,
    title: 'Webhook authentication is missing or disabled',
    description: 'Public webhook endpoints without header/basic/HMAC auth can be spoofed by anyone.'
  }),
  'N8N-002': Object.freeze({
    id: 'N8N-002',
    severity: 'HIGH',
    penalty: 18,
    title: 'Webhook lacks DLQ or idempotency protection',
    description: 'Protect webhooks against duplicate deliveries and silent lead loss during downstream outages.'
  }),
  'N8N-003': Object.freeze({
    id: 'N8N-003',
    severity: 'HIGH',
    penalty: 12,
    title: 'External API / DB node lacks retry-on-failure',
    description: 'HTTP, CRM, AI, and database nodes should enable retryOnFail with bounded backoff.'
  }),
  'N8N-004': Object.freeze({
    id: 'N8N-004',
    severity: 'MEDIUM',
    penalty: 8,
    title: 'HTTP Request node missing request timeout',
    description: 'Set parameters.options.timeout (>0 ms) to prevent hung workers on slow third-party APIs.'
  }),
  'N8N-005': Object.freeze({
    id: 'N8N-005',
    severity: 'CRITICAL',
    penalty: 25,
    title: 'Hardcoded secret or token in node parameters',
    description: 'Store API keys and tokens in n8n Credentials or $env, never hardcoded inside workflow JSON.'
  }),
  'N8N-006': Object.freeze({
    id: 'N8N-006',
    severity: 'CRITICAL',
    penalty: 25,
    title: 'Unbounded connection cycle / infinite loop risk',
    description: 'Node graph contains a self-reference or cycle without a bounded SplitInBatches exit.'
  }),
  'N8N-007': Object.freeze({
    id: 'N8N-007',
    severity: 'HIGH',
    penalty: 15,
    title: 'Workflow has no Error Trigger or errorWorkflow configured',
    description: 'Without an Error Trigger or settings.errorWorkflow, production failures happen silently.'
  }),
  'N8N-008': Object.freeze({
    id: 'N8N-008',
    severity: 'MEDIUM',
    penalty: 8,
    title: 'Node silently swallows errors (continueOnFail / continueRegularOutput)',
    description: 'Route node errors explicitly to an error/DLQ branch instead of continuing silently.'
  }),
  'N8N-009': Object.freeze({
    id: 'N8N-009',
    severity: 'MEDIUM',
    penalty: 6,
    title: 'Error execution forensics disabled (saveDataErrorExecution = none)',
    description: 'Retain failed execution payloads so engineers can replay dropped events.'
  })
});

const SEVERITY_RANK = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
const EXTERNAL_TYPES = new Set([
  'httprequest', 'postgres', 'mysql', 'supabase', 'slack',
  'hubspot', 'stripe', 'openai', 'gmail', 'airtable', 'pipedrive'
]);

const own = (obj, key) => obj !== null && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key);
const asObject = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {});
const nodeTypeKey = (node) => String(node?.type ?? '').split('.').pop().toLowerCase();
const isWebhook = (node) => ['webhook', 'webhooktrigger'].includes(nodeTypeKey(node));
const isErrorTrigger = (node) => nodeTypeKey(node) === 'errortrigger';
const isExternalCall = (node) => EXTERNAL_TYPES.has(nodeTypeKey(node));
const getNodeName = (node, idx) => (typeof node?.name === 'string' && node.name.trim() ? node.name.trim() : `Node ${idx + 1}`);
const hasRetry = (node) => node?.retryOnFail === true || node?.settings?.retryOnFail === true;
const isExpression = (val) => typeof val === 'string' && val.trimStart().startsWith('=');

function getAuthentication(node) {
  if (own(node?.parameters, 'authentication')) return node.parameters.authentication;
  return node?.authentication;
}

function hasWebhookProtection(node) {
  const params = asObject(node?.parameters);
  const settings = asObject(node?.settings);
  return Boolean(
    params.idempotencyKey ||
    params.dlqQueue ||
    settings.enableDlq === true ||
    node?.idempotencyKey ||
    node?.dlqQueue
  );
}

function entropyBits(value) {
  const counts = new Map();
  for (const ch of value) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let entropy = 0;
  for (const c of counts.values()) {
    const p = c / value.length;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function detectSecret(value, key) {
  if (typeof value !== 'string' || isExpression(value)) return null;
  const text = value.trim();
  if (!text) return null;

  const patterns = [
    { regex: /\bBearer\s+([^\s"'`]{10,})/i, label: 'Bearer token' },
    { regex: /\bsk_live_[A-Za-z0-9_-]{8,}\b/, label: 'Stripe live key' },
    { regex: /\bsk-[A-Za-z0-9_-]{12,}\b/, label: 'API secret token' },
    { regex: /\bghp_[A-Za-z0-9]{12,}\b/, label: 'GitHub PAT' },
    { regex: /\bxoxb-[A-Za-z0-9-]{12,}\b/, label: 'Slack bot token' },
    { regex: /\beyJhbGciOi[A-Za-z0-9._-]{12,}/i, label: 'JWT token' },
    { regex: /https?:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+/i, label: 'Slack webhook URL' },
    { regex: /https?:\/\/(?:canary\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+/i, label: 'Discord webhook URL' }
  ];

  for (const pat of patterns) {
    const m = text.match(pat.regex);
    if (m) {
      const token = pat.label === 'Bearer token' ? m[1] : m[0];
      if (!isExpression(token)) return pat.label;
    }
  }

  if (
    /(?:api.?key|token|secret|password|authorization)/i.test(String(key ?? '')) &&
    text.length >= 20 &&
    entropyBits(text) >= 3.2 &&
    new Set(text).size >= 8
  ) {
    return 'high-entropy credential value';
  }
  return null;
}

function scanParametersForSecrets(parameters) {
  const matches = [];
  const seen = new WeakSet();
  function visit(val, path, key) {
    if (typeof val === 'string') {
      const label = detectSecret(val, key);
      if (label) matches.push({ path, label });
      return;
    }
    if (!val || typeof val !== 'object' || seen.has(val)) return;
    seen.add(val);
    if (Array.isArray(val)) {
      val.forEach((entry, i) => visit(entry, `${path}[${i}]`, key));
      return;
    }
    for (const [k, v] of Object.entries(val)) {
      visit(v, path ? `${path}.${k}` : k, k);
    }
  }
  visit(parameters, 'parameters', '');
  return matches;
}

function buildGraph(workflow, nodes) {
  const aliases = new Map();
  nodes.forEach((node, idx) => {
    aliases.set(getNodeName(node, idx), idx);
    if (node?.id !== undefined && node?.id !== null) aliases.set(String(node.id), idx);
  });

  const connections = asObject(workflow.connections);
  const adjacency = nodes.map(() => new Set());

  function addTargets(val, srcIdx) {
    if (!val || typeof val !== 'object') return;
    if (!Array.isArray(val) && typeof val.node === 'string') {
      const targetIdx = aliases.get(val.node);
      if (targetIdx !== undefined) adjacency[srcIdx].add(targetIdx);
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) addTargets(item, srcIdx);
      return;
    }
    for (const nested of Object.values(val)) addTargets(nested, srcIdx);
  }

  for (const [srcRef, outputs] of Object.entries(connections)) {
    const srcIdx = aliases.get(srcRef);
    if (srcIdx === undefined) continue;
    addTargets(outputs, srcIdx);
  }
  return adjacency;
}

function findGraphCycle(nodes, adjacency) {
  const state = new Array(nodes.length).fill(0);
  const parent = new Array(nodes.length).fill(-1);
  let cycle = null;

  const isBoundedSplitLoop = (src, dst) => src !== dst && nodeTypeKey(nodes[dst]).includes('splitinbatches');

  function visit(cur) {
    state[cur] = 1;
    for (const next of adjacency[cur]) {
      if (isBoundedSplitLoop(cur, next)) continue;
      if (state[next] === 0) {
        parent[next] = cur;
        if (visit(next)) return true;
      } else if (state[next] === 1) {
        const path = [next];
        let cursor = cur;
        while (cursor !== next && cursor !== -1) {
          path.push(cursor);
          cursor = parent[cursor];
        }
        path.push(next);
        path.reverse();
        cycle = path;
        return true;
      }
    }
    state[cur] = 2;
    return false;
  }

  for (let i = 0; i < nodes.length; i += 1) {
    if (state[i] === 0 && visit(i)) break;
  }
  return cycle;
}

function downstreamHasGuard(startIdx, nodes, adjacency) {
  const visited = new Set();
  const queue = [...adjacency[startIdx]];
  while (queue.length) {
    const idx = queue.shift();
    if (visited.has(idx)) continue;
    visited.add(idx);
    const node = nodes[idx];
    const identity = `${nodeTypeKey(node)} ${String(node?.name ?? '')}`.toLowerCase();
    if (/\b(error|dlq|dead.?letter|failure.?handler|idempoten|dedup)\b/.test(identity) || node?.parameters?.isDlq === true) {
      return true;
    }
    for (const next of adjacency[idx] ?? []) {
      if (!visited.has(next)) queue.push(next);
    }
  }
  return false;
}

function categoryFor(node) {
  if (isWebhook(node)) return 'webhook';
  if (isErrorTrigger(node)) return 'error-handler';
  if (isExternalCall(node)) return 'external';
  const t = nodeTypeKey(node);
  if (/if|switch|merge|splitinbatches|loop|wait|code|function/.test(t)) return 'logic';
  return 'other';
}

function gradeForScore(score) {
  if (score === 100) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 55) return 'D';
  return 'F';
}

function riskLevelForScore(score) {
  if (score >= 90) return 'low';
  if (score >= 75) return 'medium';
  if (score >= 50) return 'high';
  return 'critical';
}

function buildDlqSnippet(workflowName) {
  return JSON.stringify({
    name: `${workflowName} — Zero-Loss DLQ & Alert Guard`,
    nodes: [
      {
        name: 'Error Trigger',
        type: 'n8n-nodes-base.errorTrigger',
        typeVersion: 1,
        position: [240, 300]
      },
      {
        name: 'Persist to Webhook DLQ Shield',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.2,
        retryOnFail: true,
        maxTries: 3,
        waitBetweenTries: 2000,
        parameters: {
          method: 'POST',
          url: '={{ $env.DLQ_SHIELD_URL + "/ingest/n8n-error" }}',
          sendHeaders: true,
          headerParameters: {
            parameters: [{ name: 'X-Idempotency-Key', value: '={{ $json.execution.id }}' }]
          },
          options: { timeout: 8000 }
        },
        position: [480, 300]
      }
    ],
    connections: {
      'Error Trigger': { main: [[{ node: 'Persist to Webhook DLQ Shield', type: 'main', index: 0 }]] }
    },
    settings: { saveDataErrorExecution: 'all' }
  }, null, 2);
}

export function auditN8nWorkflow(input) {
  let workflow;
  if (typeof input === 'string') {
    try {
      workflow = JSON.parse(input);
    } catch (err) {
      throw new Error(`Invalid workflow JSON: ${err?.message ?? 'parse error'}`);
    }
  } else if (input && typeof input === 'object' && !Array.isArray(input)) {
    workflow = input;
  } else {
    throw new Error('Expected an n8n workflow JSON string or object.');
  }

  if (!Array.isArray(workflow.nodes)) {
    throw new Error('Invalid n8n workflow: missing required "nodes" array.');
  }

  const nodes = workflow.nodes;
  const workflowName = String(workflow.name || 'Unnamed n8n Workflow');
  const adjacency = buildGraph(workflow, nodes);
  const findings = [];
  const issuesPerNode = new Array(nodes.length).fill(0);
  let webhookCount = 0;
  let externalCallCount = 0;
  let seq = 1;

  const addFinding = (ruleId, node, idx, evidence, remediation) => {
    const rule = RULES[ruleId];
    if (idx >= 0) issuesPerNode[idx] += 1;
    findings.push({
      id: `${ruleId}-${seq++}`,
      ruleId,
      severity: rule.severity,
      nodeName: idx >= 0 ? getNodeName(node, idx) : 'Workflow Settings',
      nodeType: idx >= 0 ? String(node?.type ?? 'unknown') : 'workflow',
      title: rule.title,
      evidence,
      remediation
    });
  };

  nodes.forEach((node, idx) => {
    if (!node || typeof node !== 'object') return;

    if (isWebhook(node)) {
      webhookCount += 1;
      const auth = getAuthentication(node);
      if (auth === undefined || auth === null || auth === '' || String(auth).toLowerCase() === 'none') {
        addFinding(
          'N8N-001', node, idx,
          'Webhook authentication is missing or set to "none".',
          'Enable Header Auth or HMAC signature verification and store the shared secret in n8n Credentials.'
        );
      }

      const responseMode = node?.parameters?.responseMode ?? node?.responseMode;
      const missingProt = !hasWebhookProtection(node);
      const unguardedOnReceived = String(responseMode ?? '').toLowerCase() === 'onreceived' && !downstreamHasGuard(idx, nodes, adjacency);
      if (missingProt && !downstreamHasGuard(idx, nodes, adjacency)) {
        addFinding(
          'N8N-002', node, idx,
          `Webhook lacks idempotency/DLQ protection${unguardedOnReceived ? ' and responds immediately (onReceived) without a downstream DLQ guard' : ''}.`,
          'Hash an idempotency key (SHA-256) before downstream calls and buffer raw payloads in a Dead-Letter Queue before returning HTTP 200.'
        );
      }
    }

    if (isExternalCall(node)) {
      externalCallCount += 1;
      if (!hasRetry(node)) {
        addFinding(
          'N8N-003', node, idx,
          `Node "${getNodeName(node, idx)}" (${node.type}) does not enable retryOnFail.`,
          'Enable Settings → Retry On Fail (maxTries: 3, waitBetweenTries: 2000ms) to survive transient 429/502 API blips.'
        );
      }
    }

    if (nodeTypeKey(node) === 'httprequest') {
      const timeout = Number(node?.parameters?.options?.timeout);
      if (!Number.isFinite(timeout) || timeout <= 0) {
        addFinding(
          'N8N-004', node, idx,
          'HTTP Request has no positive parameters.options.timeout value.',
          'Set Options → Timeout to 8000–15000 ms so slow endpoints never stall n8n execution workers.'
        );
      }
    }

    const secrets = scanParametersForSecrets(node.parameters);
    if (secrets.length > 0) {
      const evidence = secrets.slice(0, 4).map((s) => `${s.path} (${s.label})`).join('; ');
      addFinding(
        'N8N-005', node, idx,
        `Potential hardcoded secret in ${evidence}. Raw values are omitted for safety.`,
        'Rotate the exposed secret immediately, remove it from workflow JSON, and reference n8n Credentials or {{ $env.* }}.'
      );
    }

    if (node.continueOnFail === true || node.onError === 'continueRegularOutput') {
      addFinding(
        'N8N-008', node, idx,
        `Node "${getNodeName(node, idx)}" uses ${node.continueOnFail === true ? 'continueOnFail: true' : 'onError: continueRegularOutput'}, masking failed items.`,
        'Switch to onError: "continueErrorOutput" and connect the error branch to a DLQ + Slack/Telegram alert.'
      );
    }
  });

  const cycle = findGraphCycle(nodes, adjacency);
  if (cycle) {
    const names = cycle.map((i) => getNodeName(nodes[i], i)).join(' → ');
    addFinding(
      'N8N-006', nodes[cycle[0]], cycle[0],
      `Unbounded connection cycle detected: ${names}.`,
      'Break the cycle with a bounded SplitInBatches loop or an explicit IF exit counter before production.'
    );
  }

  const hasErrTrigger = nodes.some(isErrorTrigger);
  const hasErrWorkflow = Boolean(workflow?.settings?.errorWorkflow);
  if (!hasErrTrigger && !hasErrWorkflow) {
    addFinding(
      'N8N-007', null, -1,
      'Neither an Error Trigger node nor settings.errorWorkflow is configured.',
      'Attach a dedicated Error Workflow in Workflow Settings so every uncaught crash alerts your team and writes to a DLQ.'
    );
  }

  if (String(workflow?.settings?.saveDataErrorExecution ?? '').toLowerCase() === 'none') {
    addFinding(
      'N8N-009', null, -1,
      'settings.saveDataErrorExecution is set to "none".',
      'Set saveDataErrorExecution to "all" so failed webhook payloads can be inspected and replayed.'
    );
  }

  findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);

  let score = 100;
  let critical = 0;
  let high = 0;
  let medium = 0;
  for (const f of findings) {
    score -= RULES[f.ruleId].penalty;
    if (f.severity === 'CRITICAL') critical += 1;
    else if (f.severity === 'HIGH') high += 1;
    else medium += 1;
  }
  score = Math.max(0, Math.min(100, score));

  const nodeInventory = nodes.map((n, idx) => ({
    name: getNodeName(n, idx),
    type: String(n?.type ?? 'unknown').replace(/^n8n-nodes-base\./, ''),
    category: categoryFor(n),
    hasRetry: hasRetry(n),
    issuesCount: issuesPerNode[idx]
  }));

  return {
    workflowName,
    nodeCount: nodes.length,
    webhookCount,
    externalCallCount,
    score,
    grade: gradeForScore(score),
    riskLevel: riskLevelForScore(score),
    stats: { critical, high, medium, totalFindings: findings.length },
    nodeInventory,
    findings,
    dlqSnippetJson: buildDlqSnippet(workflowName),
    limitations: [
      'Static JSON inspection runs 100% locally in your browser; no workflow data is transmitted.',
      'Cannot inspect secrets stored inside external n8n Credential vaults or runtime queue workers.',
      'Monthly revenue-at-risk figures are transparent mathematical estimates based on your inputs, not guaranteed outcomes.'
    ]
  };
}

export function estimateMonthlyRiskUsd({
  monthlyLeads = 1000,
  avgDealValueUsd = 200,
  conversionRatePct = 8,
  score = 45
} = {}) {
  const leads = Math.max(0, Number(monthlyLeads) || 0);
  const deal = Math.max(0, Number(avgDealValueUsd) || 0);
  const conv = Math.max(0, Math.min(100, Number(conversionRatePct) || 0));
  const sc = Math.max(0, Math.min(100, Number(score) || 0));

  // Transparent linear model: 0% drop risk at score 100, up to 5.5% silent drop/duplication exposure at score 0
  const estimatedDropRatePct = Number((((100 - sc) / 100) * 5.5).toFixed(2));
  const estimatedLostLeads = Math.round(leads * (estimatedDropRatePct / 100));
  const estimatedMonthlyRiskUsd = Math.round(estimatedLostLeads * (conv / 100) * deal);

  return {
    monthlyLeads: leads,
    avgDealValueUsd: deal,
    conversionRatePct: conv,
    score: sc,
    estimatedDropRatePct,
    estimatedLostLeads,
    estimatedMonthlyRiskUsd,
    assumptionNote: `Estimate assumes ${estimatedDropRatePct}% silent failure/drop rate at readiness score ${sc}/100 (linear 0%–5.5% model).`
  };
}

export function formatMarkdownReport(result, roi = null) {
  const lines = [
    `# n8n Production Readiness Report — \`${result.workflowName}\``,
    '',
    `- **Readiness Score:** **${result.score}/100 (${result.grade})** · Risk: **${result.riskLevel.toUpperCase()}**`,
    `- **Nodes Scanned:** ${result.nodeCount} (${result.webhookCount} webhook, ${result.externalCallCount} external calls)`,
    `- **Findings:** ${result.stats.totalFindings} total (${result.stats.critical} CRITICAL, ${result.stats.high} HIGH, ${result.stats.medium} MEDIUM)`
  ];
  if (roi) {
    lines.push(`- **Estimated Monthly Revenue at Risk:** ~$${roi.estimatedMonthlyRiskUsd.toLocaleString('en-US')}/mo (${roi.assumptionNote})`);
  }
  lines.push('');

  if (result.findings.length === 0) {
    lines.push('No static reliability or security risks detected in this n8n workflow JSON.');
  } else {
    lines.push('## Findings', '', '| Severity | Rule | Node | Issue |', '| :--- | :--- | :--- | :--- |');
    for (const f of result.findings) {
      lines.push(`| **${f.severity}** | \`${f.ruleId}\` | ${f.nodeName} | ${f.title} |`);
    }
  }
  lines.push('', '---', '_Audited locally in browser via [n8n Production Readiness Auditor](https://pabloian92.github.io/n8n-production-blueprints/)_');
  return lines.join('\n');
}

export const SAMPLES = Object.freeze({
  leakyWebhookCrm: {
    label: 'Leaky Stripe/CRM Webhook',
    workflow: {
      name: 'Stripe & HighLevel Lead Intake',
      nodes: [
        {
          id: '1',
          name: 'Incoming Lead Webhook',
          type: 'n8n-nodes-base.webhook',
          parameters: { path: 'new-lead', httpMethod: 'POST', authentication: 'none', responseMode: 'onReceived' }
        },
        {
          id: '2',
          name: 'Sync to HighLevel CRM',
          type: 'n8n-nodes-base.httpRequest',
          continueOnFail: true,
          parameters: { url: 'https://rest.gohighlevel.com/v1/contacts/', method: 'POST', options: {} }
        },
        {
          id: '3',
          name: 'Log to Postgres',
          type: 'n8n-nodes-base.postgres',
          parameters: { operation: 'insert', table: 'leads' }
        }
      ],
      connections: {
        'Incoming Lead Webhook': { main: [[{ node: 'Sync to HighLevel CRM', type: 'main', index: 0 }]] },
        'Sync to HighLevel CRM': { main: [[{ node: 'Log to Postgres', type: 'main', index: 0 }]] }
      },
      settings: { saveDataErrorExecution: 'none' }
    }
  },
  fragileAiAgent: {
    label: 'Fragile AI Qualifier (Key + Loop)',
    workflow: {
      name: 'AI WhatsApp Lead Qualifier',
      nodes: [
        {
          id: '1',
          name: 'WhatsApp Webhook',
          type: 'n8n-nodes-base.webhook',
          parameters: { path: 'wa-inbound', authentication: 'headerAuth' }
        },
        {
          id: '2',
          name: 'Call LLM API',
          type: 'n8n-nodes-base.httpRequest',
          parameters: {
            url: 'https://api.example.com/v1/chat/completions',
            headerParameters: {
              parameters: [{ name: 'Authorization', value: 'Bearer sk-demoLeakToken9876543210abcdef' }]
            }
          }
        },
        {
          id: '3',
          name: 'Retry Router',
          type: 'n8n-nodes-base.if',
          parameters: {}
        }
      ],
      connections: {
        'WhatsApp Webhook': { main: [[{ node: 'Call LLM API', type: 'main', index: 0 }]] },
        'Call LLM API': { main: [[{ node: 'Retry Router', type: 'main', index: 0 }]] },
        'Retry Router': { main: [[{ node: 'Call LLM API', type: 'main', index: 0 }]] }
      },
      settings: {}
    }
  },
  hardenedDlqWorkflow: {
    label: 'Hardened DLQ Workflow (A+)',
    workflow: {
      name: 'Zero-Loss Verified Lead Intake',
      nodes: [
        {
          id: '1',
          name: 'Verified Webhook',
          type: 'n8n-nodes-base.webhook',
          settings: { enableDlq: true },
          parameters: {
            path: 'verified-leads',
            authentication: 'headerAuth',
            idempotencyKey: '={{ $json.headers["x-idempotency-key"] }}',
            responseMode: 'lastNode'
          }
        },
        {
          id: '2',
          name: 'Push to CRM',
          type: 'n8n-nodes-base.httpRequest',
          retryOnFail: true,
          maxTries: 3,
          waitBetweenTries: 2000,
          parameters: {
            url: 'https://api.crm.example.com/leads',
            headerParameters: {
              parameters: [{ name: 'Authorization', value: '={{ "Bearer " + $env.CRM_API_TOKEN }}' }]
            },
            options: { timeout: 10000 }
          }
        },
        {
          id: '3',
          name: 'Workflow Error Trigger',
          type: 'n8n-nodes-base.errorTrigger',
          parameters: {}
        }
      ],
      connections: {
        'Verified Webhook': { main: [[{ node: 'Push to CRM', type: 'main', index: 0 }]] }
      },
      settings: {
        errorWorkflow: 'dlq-alert-handler',
        saveDataErrorExecution: 'all'
      }
    }
  }
});
