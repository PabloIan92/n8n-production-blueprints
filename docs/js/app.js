import { auditN8nWorkflow, estimateMonthlyRiskUsd, formatMarkdownReport, SAMPLES } from './n8n-engine.js';

const jsonInput = document.getElementById('json-input');
const inputModeBadge = document.getElementById('input-mode-badge');
const statusMsg = document.getElementById('status-msg');
const workflowTitle = document.getElementById('workflow-title');
const parseError = document.getElementById('parse-error');
const scoreBox = document.getElementById('score-box');
const scoreNum = document.getElementById('score-num');
const scoreGrade = document.getElementById('score-grade');
const mCrit = document.getElementById('m-crit');
const mHigh = document.getElementById('m-high');
const mMed = document.getElementById('m-med');
const mNodes = document.getElementById('m-nodes');
const nodeInventory = document.getElementById('node-inventory');
const findingList = document.getElementById('finding-list');
const limitationsList = document.getElementById('limitations-list');
const roiLeads = document.getElementById('roi-leads');
const roiDeal = document.getElementById('roi-deal');
const roiConv = document.getElementById('roi-conv');
const roiDollars = document.getElementById('roi-dollars');
const roiNote = document.getElementById('roi-note');
const dropzone = document.getElementById('json-dropzone');
const fileInput = document.getElementById('json-file-input');

let currentFilter = 'ALL';
let lastResult = null;
let lastRoi = null;

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function flashStatus(msg) {
  statusMsg.textContent = msg;
  window.setTimeout(() => {
    if (statusMsg.textContent === msg) statusMsg.textContent = '';
  }, 2600);
}

function copyText(text, successMsg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => flashStatus(successMsg)).catch(() => flashStatus('Copy failed'));
  } else {
    flashStatus('Clipboard unavailable');
  }
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function updateRoi() {
  const score = lastResult ? lastResult.score : 50;
  lastRoi = estimateMonthlyRiskUsd({
    monthlyLeads: roiLeads.value,
    avgDealValueUsd: roiDeal.value,
    conversionRatePct: roiConv.value,
    score
  });
  roiDollars.textContent = `~$${lastRoi.estimatedMonthlyRiskUsd.toLocaleString('en-US')} / mo`;
  roiNote.textContent = `${lastRoi.estimatedLostLeads.toLocaleString('en-US')} est. dropped/unretried events/mo · ${lastRoi.assumptionNote}`;
}

function renderFindings(result) {
  const visible = currentFilter === 'ALL'
    ? result.findings
    : result.findings.filter((f) => f.severity === currentFilter);

  if (result.findings.length === 0) {
    findingList.innerHTML = `
      <div class="pass-banner">
        <strong>Production Readiness Checks Passed (${result.score}/100 · Grade ${escapeHtml(result.grade)}).</strong>
        <p class="pass-banner-note">Zero static reliability or security issues detected across ${result.nodeCount} nodes.</p>
      </div>`;
    return;
  }

  if (visible.length === 0) {
    findingList.innerHTML = `<p class="node-tag">No ${escapeHtml(currentFilter)} findings in this workflow.</p>`;
    return;
  }

  findingList.innerHTML = visible.map((f) => `
    <article class="finding-card sev-${escapeHtml(f.severity)}">
      <div class="finding-top">
        <span class="sev-tag sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span>
        <span class="rule-tag">${escapeHtml(f.ruleId)}</span>
        <span class="node-tag">${escapeHtml(f.nodeName)}</span>
      </div>
      <h3 class="finding-title">${escapeHtml(f.title)}</h3>
      <p class="finding-evidence">${escapeHtml(f.evidence)}</p>
      <p class="finding-fix"><strong>Fix:</strong> ${escapeHtml(f.remediation)}</p>
    </article>
  `).join('');
}

function runAudit() {
  parseError.hidden = true;
  try {
    lastResult = auditN8nWorkflow(jsonInput.value);
  } catch (err) {
    parseError.hidden = false;
    parseError.textContent = err?.message || 'Unable to parse n8n workflow JSON.';
    return;
  }

  workflowTitle.textContent = `2. Verdict: ${lastResult.workflowName}`;
  scoreNum.textContent = String(lastResult.score);
  scoreGrade.textContent = `Grade ${lastResult.grade}`;
  scoreBox.className = 'score-box ' + (
    lastResult.score >= 85 ? 'tone-pass' : lastResult.score >= 60 ? 'tone-high' : 'tone-critical'
  );

  mCrit.textContent = String(lastResult.stats.critical);
  mHigh.textContent = String(lastResult.stats.high);
  mMed.textContent = String(lastResult.stats.medium);
  mNodes.textContent = String(lastResult.nodeCount);

  nodeInventory.innerHTML = lastResult.nodeInventory.map((n) => `
    <span class="node-pill ${n.issuesCount > 0 ? 'has-issues' : 'is-clean'}">
      ${escapeHtml(n.name)} <em>(${escapeHtml(n.type)})</em>${n.issuesCount > 0 ? ` · ${n.issuesCount} issue${n.issuesCount > 1 ? 's' : ''}` : ' · OK'}
    </span>
  `).join('');

  limitationsList.innerHTML = lastResult.limitations.map((l) => `<li>${escapeHtml(l)}</li>`).join('');
  renderFindings(lastResult);
  updateRoi();
}

function loadSample(key) {
  const sample = SAMPLES[key];
  if (!sample) return;
  inputModeBadge.textContent = `Sample: ${sample.label}`;
  jsonInput.value = JSON.stringify(sample.workflow, null, 2);
  runAudit();
}

document.querySelectorAll('.sample-btn').forEach((btn) => {
  btn.addEventListener('click', () => loadSample(btn.dataset.sample));
});

document.querySelectorAll('.filter-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    currentFilter = btn.dataset.filter || 'ALL';
    document.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('is-active', b === btn));
    if (lastResult) renderFindings(lastResult);
  });
});

jsonInput.addEventListener('input', () => {
  inputModeBadge.textContent = 'Custom JSON (Local)';
});

[roiLeads, roiDeal, roiConv].forEach((el) => el.addEventListener('input', updateRoi));

document.getElementById('run-audit-btn').addEventListener('click', () => {
  runAudit();
  flashStatus('Workflow audited locally.');
});

document.getElementById('clear-json-btn').addEventListener('click', () => {
  inputModeBadge.textContent = 'Custom JSON (Local)';
  jsonInput.value = '{\n  "name": "My Workflow",\n  "nodes": [],\n  "connections": {},\n  "settings": {}\n}';
  runAudit();
});

document.getElementById('copy-dlq-btn').addEventListener('click', () => {
  if (lastResult) copyText(lastResult.dlqSnippetJson, 'DLQ Guard workflow JSON copied.');
});

document.getElementById('export-md-btn').addEventListener('click', () => {
  if (lastResult) downloadFile('n8n-readiness-report.md', formatMarkdownReport(lastResult, lastRoi), 'text/markdown;charset=utf-8');
});

document.getElementById('export-json-btn').addEventListener('click', () => {
  if (lastResult) downloadFile('n8n-readiness-report.json', JSON.stringify({ audit: lastResult, roi: lastRoi }, null, 2), 'application/json;charset=utf-8');
});

document.getElementById('copy-ci-btn').addEventListener('click', () => {
  copyText(document.getElementById('ci-yaml-block').textContent || '', 'GitHub Action YAML copied.');
});

function loadLocalFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    inputModeBadge.textContent = `Local File: ${file.name}`;
    jsonInput.value = String(reader.result || '');
    runAudit();
    flashStatus(`Loaded ${file.name} locally.`);
  };
  reader.readAsText(file);
}

fileInput.addEventListener('change', (e) => loadLocalFile(e.target.files?.[0]));
dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('is-dragover');
  loadLocalFile(e.dataTransfer?.files?.[0]);
});

// Initialize with clearly-labeled sample fixture for instant 3-second aha moment
loadSample('leakyWebhookCrm');
