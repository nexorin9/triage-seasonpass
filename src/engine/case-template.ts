import { Difficulty, CaseTemplate, CaseOption, TriageLevel } from '../types';

// ============ Difficulty Configuration ============

export interface DifficultyConfig {
  complexityRange: [number, number];
  distractorsRange: [number, number];
  minInfoCompleteness: number;
  timeLimitSeconds: number;
  description: string;
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  [Difficulty.TRAINEE]: {
    complexityRange: [1, 2],
    distractorsRange: [2, 2],
    minInfoCompleteness: 0.8,
    timeLimitSeconds: 120,
    description: '典型症状、单一系统、信息完整',
  },
  [Difficulty.JUNIOR]: {
    complexityRange: [2, 3],
    distractorsRange: [2, 3],
    minInfoCompleteness: 0.6,
    timeLimitSeconds: 90,
    description: '需区分轻重、常见但非典型表现',
  },
  [Difficulty.SENIOR]: {
    complexityRange: [3, 4],
    distractorsRange: [3, 3],
    minInfoCompleteness: 0.4,
    timeLimitSeconds: 60,
    description: '多个混淆项、信息不完整、时间压力',
  },
  [Difficulty.EXPERT]: {
    complexityRange: [4, 5],
    distractorsRange: [3, 3],
    minInfoCompleteness: 0.3,
    timeLimitSeconds: 45,
    description: '罕见表现、多系统受累、信息残缺',
  },
};

// ============ Complexity Scoring ============

export interface ComplexityFactors {
  bodySystemsInvolved: number;
  symptomAmbiguity: number;
  comorbidityCount: number;
  vitalSignsAnomaly: number;
}

/**
 * 计算病情复杂度分数 (1-10)
 * 基于涉及系统数、症状模糊度、合并症数和生命体征异常程度
 */
export function calculateComplexity(factors: ComplexityFactors): number {
  const rawScore =
    factors.bodySystemsInvolved * 1.5 +
    factors.symptomAmbiguity * 1.2 +
    factors.comorbidityCount * 0.8 +
    factors.vitalSignsAnomaly * 1.0;

  return Math.min(10, Math.max(1, Math.round(rawScore)));
}

// ============ Distractor Count ============

/**
 * 根据难度等级返回应生成的选项总数（含正确答案）
 */
export function getExpectedOptionCount(difficulty: Difficulty): number {
  switch (difficulty) {
    case Difficulty.TRAINEE:
      return 3;
    case Difficulty.JUNIOR:
      return 4;
    case Difficulty.SENIOR:
      return 4;
    case Difficulty.EXPERT:
      return 4;
  }
}

// ============ Information Completeness ============

export interface InfoCompleteness {
  hasVitals: boolean;
  hasMedicalHistory: boolean;
  hasChiefComplaint: boolean;
  hasOnsetInfo: boolean;
  hasContextInfo: boolean;
}

/**
 * 计算信息完整性分数 (0-1)
 */
export function calculateInfoCompleteness(info: InfoCompleteness): number {
  const items = [
    info.hasVitals,
    info.hasMedicalHistory,
    info.hasChiefComplaint,
    info.hasOnsetInfo,
    info.hasContextInfo,
  ];
  const filled = items.filter(Boolean).length;
  return filled / items.length;
}

/**
 * 根据难度判定病例信息是否满足最低完整性要求
 */
export function meetsMinInfoCompleteness(
  info: InfoCompleteness,
  difficulty: Difficulty
): boolean {
  const score = calculateInfoCompleteness(info);
  const threshold = DIFFICULTY_CONFIGS[difficulty].minInfoCompleteness;
  return score >= threshold;
}

// ============ Difficulty Classification ============

export interface DifficultyInput {
  complexity: number;
  infoCompleteness: number;
  distractorCount: number;
}

/**
 * 根据输入参数自动推荐难度等级
 */
export function classifyDifficulty(input: DifficultyInput): Difficulty {
  const { complexity, infoCompleteness, distractorCount } = input;

  // Expert: 高复杂度 + 极低完整性
  if (complexity >= 8 && infoCompleteness < 0.5) {
    return Difficulty.EXPERT;
  }

  // Senior: 中高复杂度 or 低完整性
  if (complexity >= 6 || infoCompleteness < 0.5) {
    return Difficulty.SENIOR;
  }

  // Junior: 中等复杂度
  if (complexity >= 4 || infoCompleteness < 0.7) {
    return Difficulty.JUNIOR;
  }

  // Trainee: 低复杂度 + 高完整性
  return Difficulty.TRAINEE;
}

/**
 * 验证给定难度与输入参数是否匹配其配置范围
 */
export function validateDifficultyMatch(
  difficulty: Difficulty,
  input: DifficultyInput
): { valid: boolean; reasons: string[] } {
  const config = DIFFICULTY_CONFIGS[difficulty];
  const reasons: string[] = [];

  if (
    input.complexity < config.complexityRange[0] ||
    input.complexity > config.complexityRange[1]
  ) {
    reasons.push(
      `复杂度 ${input.complexity} 不在 ${difficulty} 的范围 [${config.complexityRange}] 内`
    );
  }

  if (input.distractorCount < config.distractorsRange[0]) {
    reasons.push(
      `选项数 ${input.distractorCount} 低于 ${difficulty} 的最低要求 ${config.distractorsRange[0]}`
    );
  }

  if (input.infoCompleteness < config.minInfoCompleteness) {
    reasons.push(
      `信息完整性 ${input.infoCompleteness} 低于 ${difficulty} 的最低要求 ${config.minInfoCompleteness}`
    );
  }

  return {
    valid: reasons.length === 0,
    reasons,
  };
}

// ============ Template Validation ============

export interface ValidationError {
  field: string;
  message: string;
}

/**
 * 验证病例模板的必填字段和结构有效性
 */
export function validateTemplate(template: CaseTemplate): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!template.id) {
    errors.push({ field: 'id', message: '模板ID不能为空' });
  }

  if (!template.chiefComplaint) {
    errors.push({ field: 'chiefComplaint', message: '主诉不能为空' });
  }

  if (!template.ageRange) {
    errors.push({ field: 'ageRange', message: '年龄段不能为空' });
  }

  if (!template.gender) {
    errors.push({ field: 'gender', message: '性别不能为空' });
  }

  if (!Object.values(Difficulty).includes(template.difficulty)) {
    errors.push({
      field: 'difficulty',
      message: `无效的难度等级: ${template.difficulty}`,
    });
  }

  if (!template.parameters || typeof template.parameters !== 'object') {
    errors.push({ field: 'parameters', message: '参数不能为空且需为对象' });
  }

  if (typeof template.variations !== 'number' || template.variations < 1) {
    errors.push({ field: 'variations', message: '变体数量必须大于0' });
  }

  return errors;
}

/**
 * 验证病例选项的有效性
 */
export function validateOptions(
  options: CaseOption[],
  correctOptionId: string,
  difficulty: Difficulty
): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!options || options.length < 3) {
    errors.push({ field: 'options', message: '选项至少需要3个' });
    return errors;
  }

  const expectedCount = getExpectedOptionCount(difficulty);
  if (options.length !== expectedCount) {
    errors.push({
      field: 'options',
      message: `${difficulty} 级别应生成 ${expectedCount} 个选项，当前 ${options.length} 个`,
    });
  }

  const correctOption = options.find((o) => o.id === correctOptionId);
  if (!correctOption) {
    errors.push({ field: 'correctOptionId', message: '正确选项ID不在选项中' });
  }

  const ids = options.map((o) => o.id);
  if (new Set(ids).size !== ids.length) {
    errors.push({ field: 'options', message: '选项ID必须唯一' });
  }

  const triageLevels = options.map((o) => o.triageLevel);
  if (new Set(triageLevels).size !== triageLevels.length) {
    errors.push({ field: 'options', message: '选项的分诊级别不能重复' });
  }

  return errors;
}

/**
 * 创建新病例模板的工厂函数
 */
export function createTemplate(params: {
  id: string;
  difficulty: Difficulty;
  chiefComplaint: string;
  ageRange: string;
  gender: string;
  parameters?: Record<string, string>;
  variations?: number;
}): CaseTemplate {
  return {
    id: params.id,
    difficulty: params.difficulty,
    chiefComplaint: params.chiefComplaint,
    ageRange: params.ageRange,
    gender: params.gender,
    parameters: params.parameters || {},
    variations: params.variations || 1,
  };
}
