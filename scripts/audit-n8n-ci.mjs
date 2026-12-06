#!/usr/bin/env node
/**
 * CI CLI for n8n Production Readiness Auditor.
 * Scans a JSON file or directory of exported n8n workflow JSONs and outputs Markdown.
 */
import fs from 'node:fs';
import path from 'node:path';
import { auditN8nWorkflow, formatMarkdownReport } from '../docs/js/n8n-engine.js';

const targetArg = process.argv[2] || '.';
const minScore = Number(process.env.MIN_SCORE ?? 70);

function collectJsonFiles(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  const results = [];
  for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'docs') continue;
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) results.push(...collectJsonFiles(full));
    else if (entry.name.endsWith('.json') && entry.name !== 'package.json' && entry.name !== 'package-lock.json') {
      results.push(full);
    }
  }
  return results;
}

const files = collectJsonFiles(targetArg);
let failed = false;
let auditedCount = 0;

for (const file of files) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    continue;
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.nodes)) continue;
  auditedCount += 1;
  const result = auditN8nWorkflow(parsed);
  console.log(formatMarkdownReport(result));
  console.log('');
  if (result.score < minScore) {
    failed = true;
  }
}

if (auditedCount === 0) {
  console.log(`No n8n workflow JSON files (with a "nodes" array) found under "${targetArg}".`);
}

if (failed) {
  console.error(`CI Gate failed: one or more n8n workflows scored below MIN_SCORE=${minScore}.`);
  process.exit(1);
}
