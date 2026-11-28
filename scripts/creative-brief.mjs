import { languageName } from './copy-language.mjs';
import { panelDirection, PHOTOGRAPHIC_STANDARD, productIdentityText } from './creative-direction.mjs';

import { isDomestic, domesticSetPolicy, noCopyPanels } from './market-profile.mjs';
import { buildDomesticPrompt } from './domestic-brief.mjs';

// Detailed analysis stays in the run; only these semantic summaries reach imagegen.
export function buildPrompt(p, lock, b, platform = 'Amazon US', locale = 'en-US', market = {}) {
  if (isDomestic(market)) return buildDomesticPrompt(p, lock, b, platform, locale, market);
  const domestic = isDomestic(market);
  const arrangement = domestic ? '按已确认国内平台图片角色编排六张图，白底商品图的位置以逐图方案为准' : '1张白底首图加5张副图';
  const domesticRules = domestic ? domesticSetPolicy(market, b, lock) : '';
  const creativePolicy = domestic
    ? '让卖点成为可见内容：以已确认方案为准，组合商品、局部或使用展示、品类纹理、信息分区与前后景；用框架底栏、大字层级、色块叠压和适合本品的轮廓光、光晕或动势建立饱满商业感。吸引注意、组织阅读和营造促销气氛也是有效设计作用；不要把丰富设计简化成浅色背景、单件直立产品和少量胶囊标签。纹理、光效和图形有明确位置与强弱，不遮产品关键结构和文字；不同卖点用不同可见内容，整套有强弱节奏。用户明确风格及白底商品角色优先。'
    : '将六张作为完整商业作品：在已确认的角度、关键构图和排版策略内，自主设计主体大小、文字层级、场景、留白、光影与必要装饰。让画面表达卖点，六张构图丰富、疏密强弱有节奏；统一品牌语言，允许统一标题区域和标注样式；先安排第一眼重点、第二眼信息与文字留白，按语义断行，删去无任务的装饰；';
  const identity = productIdentityText(p);
  const used = new Set(b.panels.flatMap(x => x.fact_ids));
  const facts = p.facts.filter(x => used.has(x.id)).map(x => x.statement).join('；');
  const boundaries = [...new Set(b.panels.map(x => x.angle_evidence.limits))].join('；');
  return `【商品与目标】\n为${p.name}设计六张高质量${platform}电商主图，面向${b.audience}，图片文案语言：${languageName(locale)}（${locale}）：${arrangement}，回答不同购买问题。${identity}。事实：${facts}。\n\n` +
    `【整体视觉风格】\n${lock.creative_summary}\n采用的设计语言：${lock.transferable.join("；")}。执行标准：${lock.set_rules.join("；")}。不迁移：${lock.do_not_copy.join("；")}。${domesticRules}\n\n` +
    `【六张内容与确定文案】\n从左到右、从上到下：\n` +
    b.panels.map(x => `${x.index}. ${x.purpose}：${x.objective}；主标题「${x.title}」${x.subtitle ? `；副标题「${x.subtitle}」` : ''}${x.extra_copy.length ? `；其他上图文字${x.extra_copy.map(t => `「${t}」`).join('、')}` : ''}；${panelDirection(x)}。`).join('\n') +
    `\n仅逐字渲染已确认的标题、副标题与其他上图文字，不添加或改写；仅供理解的释义不上图；文案按指定语言的阅读方向与语义断行，保留真实商品标识。${!domestic && b.platform_rules.first_panel_white_background ? '首格RGB纯白背景，商品完整不裁切、约占画面85%，只呈现所售商品及已确认包含物，不叠加标题、徽章、边框或营销图形。' : ''}\n\n` +
    `【专业创意设计】\n${creativePolicy}${PHOTOGRAPHIC_STANDARD}各材质保留真实反射与纹理区别，商品和环境光线相容，人物接触、比例与受力可信，不用过度磨皮、统一高光或全景散景代替摄影；场景和动作必须直接说明用途与买家利益，环境清晰可辨但产品仍醒目；避免连续相似直立摆拍或局部特写，不用换背景替代内容变化，不重复购买信息或空泛口号。\n\n` +
    `【基础硬性约束】\n一次只生成一张2:3竖版合集，两列三行、六格独立1:1正方形，边界整齐、元素不跨格，便于后期切分。六格紧密拼接，不添加合集外边距、白色留缝或分隔描线；单格内部有意设计的边框、留白和白底背景保留，不扩展成合集分隔框。以产品附件为真实依据，保持结构、比例、颜色、标识、材质及配件；${boundaries}。不虚构功能性能或添加未确认宣传；场景、尺度、配件和动作也不能暗示未经确认的能力。商品事实和已确认文案优先。不得复制风格参考中的商品，不添加水印或无意义标记。\n`;
}

// Single main-image brief: one standalone 1:1 image built only from the approved first panel.
// No grid, no collage, no other panels. All product facts and exact copy come from the reviewed plan.
export function buildSinglePrompt(p, lock, b, platform = 'Amazon US', locale = 'en-US', market = {}) {
  if (isDomestic(market)) return buildDomesticSinglePrompt(p, lock, b, platform, locale, market);
  const panel = b.panels[0];
  const identity = productIdentityText(p);
  const used = new Set(panel.fact_ids || []);
  const facts = p.facts.filter(x => used.has(x.id)).map(x => x.statement).join('；');
  const boundaries = panel.angle_evidence?.limits || '';
  const copy = [panel.title, panel.subtitle, ...(panel.extra_copy || [])].filter(Boolean);
  const white = b.platform_rules?.first_panel_white_background === true;
  return `【商品与目标】\n为${p.name}设计 1 张${platform}电商主图（仅首图/主图这一张，不制作整套）。面向${b.audience}，图片文案语言：${languageName(locale)}（${locale}）。${identity}。事实：${facts}。\n\n` +
    `【视觉风格】\n${lock.creative_summary}\n采用：${lock.transferable.join("；")}。执行标准：${lock.set_rules.join("；")}。不迁移：${lock.do_not_copy.join("；")}。\n\n` +
    `【本张内容与确定文案】\n${panel.purpose}：${panel.objective}；${panelDirection(panel)}。\n唯一上图文案：${copy.length ? copy.map(t => `「${t}」`).join('、') : '无（本张不叠加营销文字）'}；释义仅供理解、不上图。${white ? '纯白 RGB 背景，商品完整不裁切、约占画面 85%，只呈现所售商品及已确认包含物，不叠加标题、徽章、边框或营销图形。' : ''}\n\n` +
    `【专业创意设计】\n${PHOTOGRAPHIC_STANDARD}以产品附件为真实依据，保持结构、比例、颜色、标识、材质及配件；${boundaries}。场景、动作、人体比例与道具须有依据，不虚构功能、参数、配件或认证。只渲染上面列出的确定文案，逐字保留、不临场添加。\n\n` +
    `【基础硬性约束】\n只生成 1 张独立 1:1 正方形图片，不生成合集、不拼接、不出现任何其他格位或缩略图。${white ? '白底商品图遵守其专属角色。' : ''}不复制风格参考中的商品，不加水印或无意义标记。\n`;
}

function buildDomesticSinglePrompt(p, lock, b, platform, locale, market) {
  const panel = b.panels[0];
  const used = new Set(panel.fact_ids || []);
  const facts = p.facts.filter(x => used.has(x.id) && x.source !== 'generic').map(x => x.statement);
  const identity = productIdentityText(p);
  const limits = panel.angle_evidence?.limits || '';
  const copy = { 主标题: panel.title, 副标题: panel.subtitle, 辅助文案: panel.extra_copy || [] };
  const noCopy = (noCopyPanels(market, b) || []).includes(1);
  return `【任务】\n为${p.name}制作 1 张${platform}商品主图（仅首图这一张，不制作整套、不生成合集）。只输出 1 张 1:1 正方形图片。语言：${languageName(locale)}（${locale}）。\n\n` +
    `【产品依据】\n${identity}。${facts.length ? `本品资料：${[...new Set(facts)].join('；')}。` : ''}${limits ? `展示边界：${limits}。` : ''}\n\n` +
    `【参考风格与图片角色】\n${domesticSetPolicy(market, b, lock)}\n\n` +
    `【本张画面与完整文案】\n${panel.purpose}\n画面：${[...new Set([panel.presentation, panel.composition].filter(Boolean))].join('；')}。角度：${panel.angle}。\n排版：${panel.typography}。\n材质与光线：${panel.lighting_materials}。空间与动作：${panel.scene_physics}。\n${noCopy ? '本张为白底商品图：完整商品及已确认包含物、纯白背景、无营销文字、人物或装饰。' : `全部上图文字：${JSON.stringify(copy)}`}\n\n` +
    `【执行边界】\n${noCopy ? '' : '只有“全部上图文字”是新增文字，逐字完整渲染，不改写、不漏小字或临场添加宣传。'}产品附件锁定结构、比例、颜色、标识和材质；风格特征及本张画面锁定视觉方向。只执行有依据的场景与动作，不虚构功效、参数、配件、价格、认证或权益，不加水印。\n`;
}
