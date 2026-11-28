import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { runPython } from '../scripts/python-runtime.mjs';
import { inspectInputs, presentDesign, approveDesign, compilePlan, createHandoff, claimGeneration, saveResult, read, STYLE_FIELDS, styleLock } from '../scripts/workflow.mjs';
import { presentOutputCount, setOutputCount } from '../scripts/workflow.mjs';
import { previewHD, approveHD, splitHD, claimHDBatch, nextSequentialHD, saveHD, finishHD } from '../scripts/hd-workflow.mjs';
import { CREATIVE_CHECKS, auditCreative } from '../scripts/creative-direction.mjs';
import { INFORMATION_TOPICS } from '../scripts/interaction.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'xixi-output-count-'));
test.after(() => fs.rmSync(temp, { recursive: true, force: true }));
const make = runPython(['-c',
  'from PIL import Image; from pathlib import Path; import sys; p=Path(sys.argv[1]); colors=["red","green","blue","yellow","purple"]; [Image.new("RGB",(64,64),c).save(p/(str(i)+".png")) for i,c in enumerate(colors)]; Image.new("RGB",(128,192),"gray").save(p/"output.png"); Image.new("RGB",(128,128),"orange").save(p/"generated-sample.png"); Image.new("RGB",(128,128),"cyan").save(p/"generated-hd.png")', temp],
  { encoding: 'utf8', timeout: 15000 });
assert.equal(make.status, 0, make.stderr);
const cap = { available: true, tool: 'image_gen__imagegen', explicit_image_paths: true };
const json = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2));

function fixture({ output_count = null, platform = 'Amazon US' } = {}) {
  const input = { product_images: [0, 1, 2].map(i => path.join(temp, `${i}.png`)), style_image: path.join(temp, '4.png'), platform, user_text: '真实产品描述', workflow_mode: 'plan' };
  if (output_count != null) input.output_count = output_count;
  const { run_dir: run } = inspectInputs(input, temp), m = read(path.join(run, 'inputs.json'));
  const p = { status: 'reviewed', product_id: 'MAIN', name: '合约测试对象', category: '模拟数据', identity_summary: '颜色块',
    sources: m.products.map((s, i) => ({ id: s.id, product_id: 'MAIN', membership: 'main_product', role: ['primary_identity', 'side', 'detail'][i % 3], quality: 0.9, visual_summary: '证据', unique_contribution: `视角 ${i}`, observed_facts: ['形态'], visible_text: { status: 'not_visible', items: [] }, uncertainty_notes: [] })),
    facts: [{ id: 'F1', statement: '简约外观', source: 'generic', source_ids: [], evidence: '通用外观描述' }], selling_points: [{ text: '简约外观', fact_ids: ['F1'] }], unknowns: [],
    identity_lock: { silhouette: '方块', proportions: '比例', color: '原色', structure: '结构', material_appearance: '不推断', logo_policy: '不加标志', components: ['本体'], accessories: [], must_preserve: ['轮廓'], forbidden_changes: ['不加部件'], geometry_constraints: ['保持宽高'] } };
  const s = { status: 'reviewed', origin: 'reference', option_id: '', name: '测试风格', reference_intent: { mode: 'selective', basis: '只借鉴层级' }, creative_summary: '浅色背景与清晰层级，细腻摄影。', ...Object.fromEntries(Object.entries(STYLE_FIELDS).map(([g, ks]) => [g, Object.fromEntries(ks.map(k => [k, `规则 ${g}/${k}`]))])), transferable: ['浅背景'], do_not_copy: ['参考商品'], set_rules: ['统一字体'], uncertainties: [] };
  const b = { status: 'reviewed', global_style_lock_id: styleLock(s).id, audience: '受众', planning_rationale: '六个逻辑面板', knowledge_basis: { mode: 'local', application: '本地品类规划' }, platform_rules: { status: 'confirmed', basis: 'MOCK', first_panel_white_background: true }, global_review: { style_coherent: true, product_truth_checked: true, distinct_content: true, notes: '审查' }, panels: Array.from({ length: 6 }, (_, i) => ({ index: i + 1, purpose: `用途 ${i}`, buyer_question: `问题 ${i}`, objective: '外观', creative_direction: `创意 ${i}`, angle: `角度 ${i}`, distance: i % 2 ? '整体' : '中景', focus: '轮廓', presentation: '摆放', composition: `构图 ${i}`, typography: '标题', title_position: i % 2 ? '左侧' : '右侧', decoration: '无', text_product_relation: '图文并置', visual_focus: '商品', rhythm: '中等', difference: `差异 ${i}`, lighting_materials: '柔光', scene_physics: '无人物', visual_hierarchy: '先商品', background: i === 0 ? '#FFFFFF' : '空间', product_only: i === 0, title: i === 0 ? '' : 'Simple Form', subtitle: '', extra_copy: [], copy_zh: '简洁', source_ids: ['P1'], fact_ids: ['F1'], angle_evidence: { mode: 'visible_only', source_ids: ['P1'], basis: '可见面', limits: '不展示未知背面' } })) };
  const interaction = read(path.join(run, 'interaction.json'));
  interaction.information = { status: 'sufficient', known: ['数据'], questions: [], response: null, notes: '资料充分', coverage: Object.fromEntries(INFORMATION_TOPICS.map(k => [k, { status: 'known', evidence: 'fixture' }])), angles: { distinct_count: 3, status: 'known', evidence: 'fixture' } };
  const persist = () => { const audit = auditCreative(b, p, styleLock(s)); b.creative_review = { digest: audit.digest, checks: Object.fromEntries(CREATIVE_CHECKS.map(k => [k, { status: 'pass', notes: 'MOCK' }])), accepted_repetitions: audit.findings.map(f => ({ code: f.code, reason: 'Synthetic fixture: uniform rhythm accepted for contract test' })) }; const current = read(path.join(run, 'interaction.json')); Object.assign(current, { information: interaction.information }); json(path.join(run, 'interaction.json'), current); json(path.join(run, 'product-understanding.json'), p); json(path.join(run, 'style-analysis.json'), s); json(path.join(run, 'six-image-blueprint.json'), b); };
  persist();
  return { run, m, persist, interaction };
}

// Choose output count through the new interaction step (1 = main image only).
function chooseOne(f) {
  const shown = presentOutputCount(f.run);
  assert.match(shown.preview, /只做主图 1 张/);
  return setOutputCount(f.run, { role: 'user', message: '1', message_id: 'MOCK-count-1' });
}
const approve = f => { const a = presentDesign(f.run); return approveDesign(f.run, { role: 'user', message: '确认生成', message_id: 'MOCK-user-turn', version: a.version, digest: a.digest }); };

test('output count defaults to six and preserves the original flow', () => {
  const f = fixture();
  assert.equal(f.m.output_count, 6);
  const a = presentDesign(f.run);
  assert.equal(a.preview.split('\n').filter(x => /^\| 0[1-6]/.test(x)).length, 6);
  assert.match(a.preview, /六张/);
});

test('reply 1 records main-image-only output count and rejects invalid replies', () => {
  const f = fixture();
  presentOutputCount(f.run);
  assert.throws(() => setOutputCount(f.run, { role: 'user', message: '3', message_id: 'MOCK-count-x' }), /1|2/);
  const r = setOutputCount(f.run, { role: 'user', message: '1', message_id: 'MOCK-count-1' });
  assert.equal(r.count, 1);
  assert.equal(read(path.join(f.run, 'inputs.json')).output_count, 1);
  assert.throws(() => setOutputCount(f.run, { role: 'user', message: '1', message_id: 'MOCK-again' }), /wait for a reply/);
});

test('main-image-only path compiles one square job and delivers one HD image', () => {
  const f = fixture();
  chooseOne(f); f.persist();
  const a = presentDesign(f.run);
  assert.match(a.preview, /主图/);
  assert.doesNotMatch(a.preview, /六宫格/);
  assert.equal(a.preview.split('\n').filter(x => /^\| 0[1-6]/.test(x)).length, 1);
  approveDesign(f.run, { role: 'user', message: '确认生成', message_id: 'MOCK-user-turn', version: a.version, digest: a.digest });
  const plan = compilePlan(f.run);
  assert.equal(plan.output_count, 1);
  assert.equal(plan.logical_panel_count, 1);
  assert.equal(plan.jobs.length, 1);
  assert.equal(plan.jobs[0].id, 'MAIN-01');
  assert.equal(plan.jobs[0].canvas.canvas_ratio, '1:1');
  assert.equal(plan.jobs[0].canvas.panels, 1);
  const handoff = createHandoff(f.run, cap);
  assert.equal(handoff.canvas_ratio, '1:1');
  assert.match(handoff.tool_arguments.prompt, /1 张/);
  assert.doesNotMatch(handoff.tool_arguments.prompt, /2:3竖版合集/);
  claimGeneration(f.run, cap);
  // sample: save the single generated square as the preview
  const sample = saveResult(f.run, path.join(temp, 'generated-sample.png'), 'MOCK single main-image generation');
  assert.equal(sample.image_path.endsWith('composite-preview.png'), true);
  const hp = previewHD(f.run);
  assert.match(hp.preview, /主图小样/);
  assert.doesNotMatch(hp.preview, /六宫格小样/);
  approveHD(f.run, { role: 'user', message: '2', message_id: 'MOCK-hd-choice', intent: 'approve_hd', overall_approved: true, pending_changes: false, version: hp.version, digest: hp.digest });
  const crops = splitHD(f.run);
  assert.equal(crops.panels.length, 1);
  const batch = claimHDBatch(f.run, cap);
  assert.equal(batch.jobs.length, 1);
  const next = nextSequentialHD(f.run);
  assert.equal(next.status, 'submit_once');
  saveHD(f.run, next.index, next.attempt, path.join(temp, 'generated-hd.png'), 'MOCK HD main image');
  assert.equal(nextSequentialHD(f.run).status, 'ready_to_finish');
  const report = finishHD(f.run);
  assert.equal(report.status, 'complete');
  assert.equal(report.panels.length, 1);
  assert.match(report.message, /主图高清/);
});

test('reply 2 keeps the full six-image contract', () => {
  const f = fixture();
  presentOutputCount(f.run);
  const r = setOutputCount(f.run, { role: 'user', message: '2', message_id: 'MOCK-count-2' });
  assert.equal(r.count, 6);
  f.persist(); approve(f);
  const plan = compilePlan(f.run);
  assert.equal(plan.jobs[0].id, 'COMPOSITE-01');
  assert.equal(plan.jobs[0].canvas.canvas_ratio, '2:3');
  assert.equal(createHandoff(f.run, cap).canvas_ratio, '2:3');
});
