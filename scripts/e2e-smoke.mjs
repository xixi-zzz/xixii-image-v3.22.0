#!/usr/bin/env node
/**
 * 端到端冒烟测试：用合成图片模拟生图工具回件，通过真实 CLI 命令链
 * 完整跑通「输出 1 张主图」流程（init → 确认数量 → 方案 → 小样 → 高清 → 交付）。
 *
 * 运行：node scripts/e2e-smoke.mjs
 * 前提：Node >= 20、Python 3 + Pillow（仅用于生成合成测试图）
 * 说明：本脚本不调用任何真实生图服务，全部回件来自本地合成图片。
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runPython } from './python-runtime.mjs';
import { STYLE_FIELDS, styleLock } from './workflow.mjs';
import { CREATIVE_CHECKS, auditCreative } from './creative-direction.mjs';
import { INFORMATION_TOPICS } from './interaction.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cli = path.join(root, 'scripts', 'cli.mjs');
const workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'xixi-e2e-'));
const need = (ok, msg) => { if (!ok) throw new Error(msg); };
const json = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const steps = [];

// 执行一条 CLI 命令，返回解析后的收据；失败立即抛错并附带 stderr
function cliRun(command, args = {}) {
  const argv = [cli, command];
  for (const [k, v] of Object.entries(args)) argv.push(`--${k}`, String(v));
  const r = spawnSync(process.execPath, argv, { encoding: 'utf8', timeout: 120000, windowsHide: true });
  need(r.status === 0, `${command} 失败：${r.stderr || r.stdout}`);
  return JSON.parse(r.stdout);
}
function step(name, fn) {
  const t = Date.now();
  const result = fn();
  steps.push({ name, ms: Date.now() - t });
  console.log(`[OK] ${name} (${Date.now() - t}ms)`);
  return result;
}

// 1. 生成合成图片：3 张产品图、1 张风格图、1 张小样回件、1 张高清回件
step('生成合成测试图', () => {
  const py = runPython(['-c',
    'from PIL import Image; from pathlib import Path; import sys; p=Path(sys.argv[1]); ' +
    'colors=["red","green","blue","yellow"]; ' +
    '[Image.new("RGB",(96,96),c).save(p/(str(i)+".png")) for i,c in enumerate(colors)]; ' +
    'Image.new("RGB",(128,128),"orange").save(p/"gen-sample.png"); ' +
    'Image.new("RGB",(128,128),"cyan").save(p/"gen-hd.png")', workspace],
    { encoding: 'utf8', timeout: 15000 });
  need(py.status === 0, py.stderr);
});

// 2. init：声明 output_count=1，走「只做主图」分支
const intake = path.join(workspace, 'intake.json');
json(intake, {
  product_images: [0, 1, 2].map(i => path.join(workspace, `${i}.png`)),
  style_image: path.join(workspace, '3.png'),
  platform: 'Amazon US',
  user_text: '端到端冒烟测试产品',
  workflow_mode: 'plan',
  output_count: 1,
});
const initReceipt = step('init（output_count=1）', () => cliRun('init', { input: intake, workspace }));
const run = initReceipt.run_dir;
step('outline', () => cliRun('outline', { run }));

// 3. 填充视觉分析产物（真实运行时由宿主/Codex 看图生成，CLI 不负责）
step('填充产品/风格/蓝图分析', () => {
  const m = read(path.join(run, 'inputs.json'));
  const p = {
    status: 'reviewed', product_id: 'MAIN', name: '冒烟测试对象', category: '模拟数据', identity_summary: '颜色块',
    sources: m.products.map((s, i) => ({ id: s.id, product_id: 'MAIN', membership: 'main_product',
      role: ['primary_identity', 'side', 'detail'][i % 3], quality: 0.9, visual_summary: '证据',
      unique_contribution: `视角 ${i}`, observed_facts: ['形态'], visible_text: { status: 'not_visible', items: [] }, uncertainty_notes: [] })),
    facts: [{ id: 'F1', statement: '简约外观', source: 'generic', source_ids: [], evidence: '通用外观描述' }],
    selling_points: [{ text: '简约外观', fact_ids: ['F1'] }], unknowns: [],
    identity_lock: { silhouette: '方块', proportions: '比例', color: '原色', structure: '结构', material_appearance: '不推断',
      logo_policy: '不加标志', components: ['本体'], accessories: [], must_preserve: ['轮廓'], forbidden_changes: ['不加部件'], geometry_constraints: ['保持宽高'] },
  };
  const s = { status: 'reviewed', origin: 'reference', option_id: '', name: '测试风格',
    reference_intent: { mode: 'selective', basis: '只借鉴层级' }, creative_summary: '浅色背景与清晰层级，细腻摄影。',
    ...Object.fromEntries(Object.entries(STYLE_FIELDS).map(([g, ks]) => [g, Object.fromEntries(ks.map(k => [k, `规则 ${g}/${k}`]))])),
    transferable: ['浅背景'], do_not_copy: ['参考商品'], set_rules: ['统一字体'], uncertainties: [] };
  const b = { status: 'reviewed', global_style_lock_id: styleLock(s).id, audience: '受众', planning_rationale: '六个逻辑面板',
    knowledge_basis: { mode: 'local', application: '本地品类规划' },
    platform_rules: { status: 'confirmed', basis: 'MOCK', first_panel_white_background: true },
    global_review: { style_coherent: true, product_truth_checked: true, distinct_content: true, notes: '审查' },
    panels: Array.from({ length: 6 }, (_, i) => ({ index: i + 1, purpose: `用途 ${i}`, buyer_question: `问题 ${i}`,
      objective: '外观', creative_direction: `创意 ${i}`, angle: `角度 ${i}`, distance: i % 2 ? '整体' : '中景', focus: '轮廓',
      presentation: '摆放', composition: `构图 ${i}`, typography: '标题', title_position: i % 2 ? '左侧' : '右侧',
      decoration: '无', text_product_relation: '图文并置', visual_focus: '商品', rhythm: '中等', difference: `差异 ${i}`,
      lighting_materials: '柔光', scene_physics: '无人物', visual_hierarchy: '先商品', background: i === 0 ? '#FFFFFF' : '空间',
      product_only: i === 0, title: i === 0 ? '' : 'Simple Form', subtitle: '', extra_copy: [], copy_zh: '简洁',
      source_ids: ['P1'], fact_ids: ['F1'],
      angle_evidence: { mode: 'visible_only', source_ids: ['P1'], basis: '可见面', limits: '不展示未知背面' } })) };
  const audit = auditCreative(b, p, styleLock(s));
  b.creative_review = { digest: audit.digest,
    checks: Object.fromEntries(CREATIVE_CHECKS.map(k => [k, { status: 'pass', notes: 'MOCK' }])),
    accepted_repetitions: audit.findings.map(f => ({ code: f.code, reason: '合成测试接受统一节奏' })) };
  const it = read(path.join(run, 'interaction.json'));
  it.information = { status: 'sufficient', known: ['数据'], questions: [], response: null, notes: '资料充分',
    coverage: Object.fromEntries(INFORMATION_TOPICS.map(k => [k, { status: 'known', evidence: 'fixture' }])),
    angles: { distinct_count: 3, status: 'known', evidence: 'fixture' } };
  json(path.join(run, 'product-understanding.json'), p);
  json(path.join(run, 'style-analysis.json'), s);
  json(path.join(run, 'six-image-blueprint.json'), b);
  json(path.join(run, 'interaction.json'), it);
});

step('style（登记风格锁）', () => cliRun('style', { run }));
step('output-count-preview（询问 1/6）', () => cliRun('output-count-preview', { run }));
const ocResponse = path.join(run, 'oc-response.json');
json(ocResponse, { role: 'user', message: '1', message_id: 'E2E-count-1' });
step('output-count-confirm（回复 1 = 主图 1 张）', () => cliRun('output-count-confirm', { run, response: ocResponse }));
step('audit', () => cliRun('audit', { run }));

// 4. 方案确认 → 编译 → 领取 → 保存小样
const preview = step('preview', () => cliRun('preview', { run }));
const approveResponse = path.join(run, 'approve.json');
json(approveResponse, { role: 'user', message: '确认生成', message_id: 'E2E-approve', version: preview.version, digest: preview.digest });
step('approve（确认生成）', () => cliRun('approve', { run, response: approveResponse }));
step('compile', () => cliRun('compile', { run }));

const cap = path.join(workspace, 'cap.json');
// 使用 CLI 允许的原生工具名；本脚本只用合成图回件，不会真的调用生图服务。
json(cap, { available: true, tool: 'image_gen__imagegen', explicit_image_paths: true });
step('claim（领取单图任务）', () => cliRun('claim', { run, capability: cap }));
step('save（保存主图小样回件）', () => cliRun('save', {
  run, image: path.join(workspace, 'gen-sample.png'), 'host-evidence': 'E2E mock sample' }));

// 5. 高清：预览 → 选当前窗口 → 切分 → 批量 → 逐张保存 → 交付
const hdPreview = step('hd-preview', () => cliRun('hd-preview', { run }));
need(/主图小样/.test(hdPreview.preview) && !/六宫格小样/.test(hdPreview.preview), '小样文案应为 1 图分支');
const hdResponse = path.join(run, 'hd-approve.json');
json(hdResponse, { role: 'user', message: '2', message_id: 'E2E-hd', intent: 'approve_hd',
  overall_approved: true, pending_changes: false, version: hdPreview.version, digest: hdPreview.digest });
step('hd-approve（选当前窗口）', () => cliRun('hd-approve', { run, response: hdResponse }));
step('hd-split（1 图不切分）', () => cliRun('hd-split', { run }));
step('hd-batch（1 个任务）', () => cliRun('hd-batch', { run, capability: cap }));
const next = step('hd-sequential-next', () => cliRun('hd-sequential-next', { run }));
need(next.status === 'submit_once', `期望 submit_once，实得 ${next.status}`);
step('hd-save（保存高清回件）', () => cliRun('hd-save', {
  run, index: next.index, attempt: next.attempt, image: path.join(workspace, 'gen-hd.png'), 'host-evidence': 'E2E mock hd' }));
step('hd-sequential-next（应完成）', () => {
  const r = cliRun('hd-sequential-next', { run });
  need(r.status === 'ready_to_finish', `期望 ready_to_finish，实得 ${r.status}`);
});
const report = step('hd-finish（交付）', () => cliRun('hd-finish', { run }));

// 6. 断言：1 图分支只交付 1 张、状态 complete、文案为主图高清
need(report.status === 'complete', `期望 complete，实得 ${report.status}`);
need(report.panels.length === 1, `期望 1 张，实得 ${report.panels.length}`);
need(/主图高清/.test(report.message), `交付文案异常：${report.message}`);
need(fs.existsSync(report.panels[0].image_path), '成品文件不存在');

console.log('\n===== 端到端结果 =====');
console.log(JSON.stringify({
  status: 'pass',
  output_count: 1,
  delivered_images: report.panels.length,
  output_dir: report.output_dir,
  message: report.message,
  total_ms: steps.reduce((a, s) => a + s.ms, 0),
  steps,
}, null, 2));
