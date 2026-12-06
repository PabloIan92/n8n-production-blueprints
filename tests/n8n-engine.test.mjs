import test from 'node:test';
import assert from 'node:assert/strict';
import { auditN8nWorkflow, estimateMonthlyRiskUsd, formatMarkdownReport, SAMPLES } from '../docs/js/n8n-engine.js';

test('hardenedDlqWorkflow passes with score 100 and 0 findings', () => {
  const res = auditN8nWorkflow(SAMPLES.hardenedDlqWorkflow.workflow);
  assert.equal(res.score, 100);
  assert.equal(res.grade, 'A+');
  assert.equal(res.findings.length, 0);
});

test('leakyWebhookCrm catches N8N-001, N8N-002, N8N-003, N8N-004, N8N-007, N8N-008, N8N-009', () => {
  const res = auditN8nWorkflow(SAMPLES.leakyWebhookCrm.workflow);
  const rules = new Set(res.findings.map((f) => f.ruleId));
  for (const expected of ['N8N-001', 'N8N-002', 'N8N-003', 'N8N-004', 'N8N-007', 'N8N-008', 'N8N-009']) {
    assert.ok(rules.has(expected), `expected rule ${expected}`);
  }
  assert.ok(res.score < 30);
});

test('fragileAiAgent catches hardcoded secret (N8N-005) and cycle (N8N-006) without leaking raw secret', () => {
  const res = auditN8nWorkflow(SAMPLES.fragileAiAgent.workflow);
  const rules = new Set(res.findings.map((f) => f.ruleId));
  assert.ok(rules.has('N8N-005'));
  assert.ok(rules.has('N8N-006'));
  const sec = res.findings.find((f) => f.ruleId === 'N8N-005');
  assert.ok(!sec.evidence.includes('sk-demoLeakToken9876543210abcdef'));
});

test('invalid JSON throws descriptive error', () => {
  assert.throws(() => auditN8nWorkflow('{broken'), /Invalid workflow JSON/);
  assert.throws(() => auditN8nWorkflow({ name: 'no nodes' }), /missing required "nodes" array/);
});

test('estimateMonthlyRiskUsd returns 0 at score 100 and positive exposure at low score', () => {
  const clean = estimateMonthlyRiskUsd({ monthlyLeads: 1000, avgDealValueUsd: 200, conversionRatePct: 10, score: 100 });
  const risky = estimateMonthlyRiskUsd({ monthlyLeads: 1000, avgDealValueUsd: 200, conversionRatePct: 10, score: 20 });
  assert.equal(clean.estimatedMonthlyRiskUsd, 0);
  assert.ok(risky.estimatedMonthlyRiskUsd > 0);
  const md = formatMarkdownReport(auditN8nWorkflow(SAMPLES.leakyWebhookCrm.workflow), risky);
  assert.ok(md.includes('n8n Production Readiness Report'));
});
