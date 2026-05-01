import { Difficulty, CaseTemplate } from '../types';

// ============ Types ============

export interface RandomnessConfig {
  temperature: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  description: string;
}

export interface NamedTemplate {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  userPrompt: string;
  suitableDifficulties: Difficulty[];
}

// ============ Randomness Configuration ============

/**
 * 各难度等级对应的 LLM 随机度参数
 * 越低难度越确定性（利于教学一致），越高难度越多样性（利于暴露罕见情况）
 */
export const DIFFICULTY_RANDOMNESS: Record<Difficulty, RandomnessConfig> = {
  [Difficulty.TRAINEE]: {
    temperature: 0.5,
    topP: 0.9,
    frequencyPenalty: 0.2,
    description: '低随机度：典型表现，保持病例一致性与教学可靠性',
  },
  [Difficulty.JUNIOR]: {
    temperature: 0.7,
    topP: 0.9,
    frequencyPenalty: 0.3,
    description: '中随机度：常见但非典型表现，适度变异',
  },
  [Difficulty.SENIOR]: {
    temperature: 0.8,
    topP: 0.95,
    frequencyPenalty: 0.4,
    description: '较高随机度：多混淆项与矛盾信息，增加病例多样性',
  },
  [Difficulty.EXPERT]: {
    temperature: 0.9,
    topP: 0.95,
    frequencyPenalty: 0.5,
    description: '高随机度：罕见表现，最大化变异以暴露不常见临床情景',
  },
};

export const DEFAULT_RANDOMNESS: RandomnessConfig = {
  temperature: 0.7,
  topP: 0.9,
  frequencyPenalty: 0.3,
  description: '默认随机度',
};

// ============ Prompt Templates ============

/**
 * 模板参数占位符格式：{{paramName}}
 * 所有占位符在渲染时由 fillTemplate() 替换
 */

export const OUTPUT_FORMAT_SCHEMA = `{
  "title": "病例标题",
  "chiefComplaint": "主诉",
  "description": "详细场景描述（含起病经过、来院方式、现场处理等）",
  "vitals": {
    "temperature": "体温（℃）",
    "heartRate": "心率（次/分）",
    "bloodPressure": "血压（mmHg）",
    "respiratoryRate": "呼吸频率（次/分）",
    "oxygenSaturation": "血氧饱和度（%）",
    "consciousness": "神志（清醒/嗜睡/模糊/昏迷）"
  },
  "medicalHistory": "病史（既往疾病、用药情况、过敏史、手术史等）",
  "triageLevel": "I/II/III/IV",
  "options": [
    { "label": "Ⅰ级（濒危）", "triageLevel": "I", "description": "需立即抢救" },
    { "label": "Ⅱ级（危急）", "triageLevel": "II", "description": "10分钟内处理" },
    { "label": "Ⅲ级（急症）", "triageLevel": "III", "description": "30分钟内处理" },
    { "label": "Ⅳ级（非急症）", "triageLevel": "IV", "description": "可等候" }
  ],
  "correctOptionIndex": 0,
  "explanation": "详细解释为什么是此分诊级别（含临床推理过程与鉴别要点）",
  "tags": ["标签1", "标签2"]
}`;

/**
 * 系统提示词主模板
 */
export const SYSTEM_PROMPT_TEMPLATE = `你是一位急诊分诊教学专家。你的任务是生成符合{{triageStandard}}的训练病例。

## 难度等级：{{difficultyDescription}}

## 输出格式要求（严格 JSON）：
{{outputFormat}}

## 生成注意事项：
- 病例必须符合{{triageStandard}}
- 选项必须包含{{optionCount}}个分诊级别，覆盖从Ⅰ级（濒危）到Ⅳ级（非急症）
- correctOptionIndex 指向 options 数组中正确答案的索引（0-based）
- 生命体征应完整、合理，且与病情描述保持一致
- 解释要详细，说明临床推理过程及鉴别要点
- 加入适当的干扰项和混淆信息
{{difficultyNotes}}
- 确保生成的病例有唯一正确答案，避免歧义`;

/**
 * 用户提示词模板（依据 CaseTemplate 填充）
 */
export const USER_PROMPT_TEMPLATE = `请生成一个难度等级为"{{difficulty}}"的急诊分诊训练病例。

## 病例参数
- 主诉/场景：{{chiefComplaint}}
- 年龄范围：{{ageRange}}
- 性别：{{gender}}
{{additionalParams}}

## 场景细节
{{scenarioDetail}}`;

/**
 * 验证提示词模板：用于 LLM 自我验证生成病例的质量
 */
export const VALIDATION_PROMPT_TEMPLATE = `请严格检查以下急诊分诊病例，确认其有唯一且明确的正确答案。

## 检查清单：
1. 【答案唯一性】选项中的分诊级别是否互斥？是否存在两个选项都合理的情况？
2. 【临床一致】生命体征与分诊级别是否匹配（如血压极低不应分到Ⅲ/Ⅳ级）？
3. 【信息充分】病例描述是否足够做出分诊判断？还是缺少关键信息？
4. 【干扰合理性】混淆项是否合理（不是明显错误，而是需要鉴别）？

## 病例内容（JSON）：
{{caseJson}}

## 输出格式（严格 JSON）：
{
  "isValid": true 或 false,
  "hasUniqueAnswer": true 或 false,
  "issues": ["发现的问题1", "发现的问题2"],
  "suggestedCorrectIndex": 正确的选项索引,
  "confidence": "high/medium/low"
}

仅输出 JSON，不要额外文字。`;

// ============ Difficulty-Specific Notes ============

function getDifficultyNotes(difficulty: Difficulty): string {
  switch (difficulty) {
    case Difficulty.TRAINEE:
      return `- 使用典型、明确的症状表现，诊断路径直接
- 生命体征有明显异常，便于快速判断
- 避免加入干扰信息或合并症
- 病例描述应完整、信息充分，适合初学者的教学场景`;
    case Difficulty.JUNIOR:
      return `- 使用非典型症状或常见但需鉴别的表现
- 可加入 1-2 项合并症作为干扰因素
- 部分生命体征可能正常或临界，需综合判断
- 不要使用过于罕见或明显指向单一诊断的线索`;
    case Difficulty.SENIOR:
      return `- 加入 2-3 项混淆信息（患者本人否认、家属提供矛盾信息、体征与主诉不一致等）
- 信息不完整，部分数据缺失需推断
- 部分生命体征在临界值，需结合病史综合评估
- 考察学员在信息不全时做出合理分诊判断的能力`;
    case Difficulty.EXPERT:
      return `- 使用罕见疾病或非典型表现（如年轻心梗、无痛性主动脉夹层等）
- 多系统受累表现，信息残缺且有误导性线索
- 加入「红鲱鱼」式干扰项（表面看很严重，实际分诊级别不高，或反之）
- 考察对不常见临床表现的高度警觉性`;
    default:
      return '';
  }
}

// ============ Template Filling ============

/**
 * 将模板中的 {{paramName}} 占位符替换为实际参数值
 * 未匹配的占位符保留原样
 */
export function fillTemplate(template: string, params: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    if (key in params) {
      return params[key];
    }
    return _match; // 保留未匹配的占位符
  });
}

// ============ Prompt Builders ============

/**
 * 构建系统提示词
 */
export function buildSystemPrompt(
  difficulty: Difficulty,
  overrides?: Partial<Record<string, string>>
): string {
  const difficultyDescriptions: Record<Difficulty, string> = {
    [Difficulty.TRAINEE]: 'TRAINEE（新手）- 典型症状、单一系统、信息完整',
    [Difficulty.JUNIOR]: 'JUNIOR（初级）- 需区分轻重、常见但非典型表现',
    [Difficulty.SENIOR]: 'SENIOR（高级）- 多个混淆项、信息不完整、时间压力',
    [Difficulty.EXPERT]: 'EXPERT（专家）- 罕见表现、多系统受累、信息残缺',
  };

  const optionCounts: Record<Difficulty, string> = {
    [Difficulty.TRAINEE]: '3',
    [Difficulty.JUNIOR]: '4',
    [Difficulty.SENIOR]: '4',
    [Difficulty.EXPERT]: '4',
  };

  const params: Record<string, string> = {
    triageStandard: '中国急诊四色分诊标准',
    difficultyDescription: difficultyDescriptions[difficulty] ?? '未知难度',
    outputFormat: OUTPUT_FORMAT_SCHEMA,
    optionCount: optionCounts[difficulty] ?? '4',
    difficultyNotes: getDifficultyNotes(difficulty),
    ...overrides,
  };

  return fillTemplate(SYSTEM_PROMPT_TEMPLATE, params);
}

/**
 * 构建用户提示词
 */
export function buildUserPrompt(template: CaseTemplate, scenarioDetail?: string): string {
  const additionalParamsStr = Object.entries(template.parameters)
    .map(([key, value]) => `- ${key}：${value}`)
    .join('\n');

  const params: Record<string, string> = {
    difficulty: template.difficulty,
    chiefComplaint: template.chiefComplaint,
    ageRange: template.ageRange,
    gender: template.gender,
    additionalParams: additionalParamsStr || '- 无额外参数',
    scenarioDetail: scenarioDetail || '按上述参数生成标准的急诊分诊场景。',
  };

  return fillTemplate(USER_PROMPT_TEMPLATE, params);
}

/**
 * 构建验证提示词
 */
export function buildValidationPrompt(caseJson: string): string {
  return fillTemplate(VALIDATION_PROMPT_TEMPLATE, { caseJson });
}

/**
 * 获取指定难度的随机度配置
 * 未识别的难度返回默认配置
 */
export function getRandomnessConfig(difficulty: Difficulty): RandomnessConfig {
  return DIFFICULTY_RANDOMNESS[difficulty] ?? DEFAULT_RANDOMNESS;
}

/**
 * 获取可用的模板库
 */
export function getTemplateLibrary(): NamedTemplate[] {
  return [
    {
      id: 'standard-triage',
      name: '标准急诊分诊',
      description: '标准急诊分诊训练病例生成提示词模板，适用于所有难度等级',
      systemPrompt: SYSTEM_PROMPT_TEMPLATE,
      userPrompt: USER_PROMPT_TEMPLATE,
      suitableDifficulties: [
        Difficulty.TRAINEE,
        Difficulty.JUNIOR,
        Difficulty.SENIOR,
        Difficulty.EXPERT,
      ],
    },
  ];
}
