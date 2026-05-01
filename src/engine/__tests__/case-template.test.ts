import {
  Difficulty,
  CaseTemplate,
  CaseOption,
  TriageLevel,
} from '../../types';
import {
  DIFFICULTY_CONFIGS,
  calculateComplexity,
  getExpectedOptionCount,
  calculateInfoCompleteness,
  meetsMinInfoCompleteness,
  classifyDifficulty,
  validateDifficultyMatch,
  validateTemplate,
  validateOptions,
  createTemplate,
  ComplexityFactors,
  InfoCompleteness,
} from '../case-template';

describe('DIFFICULTY_CONFIGS', () => {
  it('应为每个难度等级定义配置', () => {
    const difficulties = Object.values(Difficulty);
    for (const d of difficulties) {
      expect(DIFFICULTY_CONFIGS[d]).toBeDefined();
      expect(DIFFICULTY_CONFIGS[d].complexityRange).toHaveLength(2);
      expect(DIFFICULTY_CONFIGS[d].distractorsRange).toHaveLength(2);
      expect(DIFFICULTY_CONFIGS[d].minInfoCompleteness).toBeGreaterThan(0);
      expect(DIFFICULTY_CONFIGS[d].timeLimitSeconds).toBeGreaterThan(0);
    }
  });

  it('难度越高时间限制应越短', () => {
    const traineeTime = DIFFICULTY_CONFIGS[Difficulty.TRAINEE].timeLimitSeconds;
    const expertTime = DIFFICULTY_CONFIGS[Difficulty.EXPERT].timeLimitSeconds;
    expect(expertTime).toBeLessThan(traineeTime);
  });

  it('难度越高信息完整性要求应越低', () => {
    const traineeInfo = DIFFICULTY_CONFIGS[Difficulty.TRAINEE].minInfoCompleteness;
    const expertInfo = DIFFICULTY_CONFIGS[Difficulty.EXPERT].minInfoCompleteness;
    expect(expertInfo).toBeLessThan(traineeInfo);
  });
});

describe('calculateComplexity', () => {
  it('应正确计算低复杂度病例', () => {
    const factors: ComplexityFactors = {
      bodySystemsInvolved: 1,
      symptomAmbiguity: 1,
      comorbidityCount: 0,
      vitalSignsAnomaly: 1,
    };
    const score = calculateComplexity(factors);
    expect(score).toBeGreaterThanOrEqual(1);
    expect(score).toBeLessThanOrEqual(10);
  });

  it('应正确计算高复杂度病例', () => {
    const factors: ComplexityFactors = {
      bodySystemsInvolved: 5,
      symptomAmbiguity: 5,
      comorbidityCount: 5,
      vitalSignsAnomaly: 5,
    };
    const score = calculateComplexity(factors);
    expect(score).toBe(10); // 应当封顶到 10
  });

  it('复杂度分数应在 1-10 范围内', () => {
    const testCases: ComplexityFactors[] = [
      { bodySystemsInvolved: 1, symptomAmbiguity: 1, comorbidityCount: 0, vitalSignsAnomaly: 1 },
      { bodySystemsInvolved: 2, symptomAmbiguity: 2, comorbidityCount: 1, vitalSignsAnomaly: 2 },
      { bodySystemsInvolved: 3, symptomAmbiguity: 3, comorbidityCount: 3, vitalSignsAnomaly: 3 },
      { bodySystemsInvolved: 4, symptomAmbiguity: 4, comorbidityCount: 4, vitalSignsAnomaly: 4 },
      { bodySystemsInvolved: 5, symptomAmbiguity: 5, comorbidityCount: 5, vitalSignsAnomaly: 5 },
    ];
    for (const tc of testCases) {
      const score = calculateComplexity(tc);
      expect(score).toBeGreaterThanOrEqual(1);
      expect(score).toBeLessThanOrEqual(10);
    }
  });
});

describe('getExpectedOptionCount', () => {
  it('TRAINEE 级别应返回 3 个选项', () => {
    expect(getExpectedOptionCount(Difficulty.TRAINEE)).toBe(3);
  });

  it('JUNIOR/SENIOR/EXPERT 级别应返回 4 个选项', () => {
    expect(getExpectedOptionCount(Difficulty.JUNIOR)).toBe(4);
    expect(getExpectedOptionCount(Difficulty.SENIOR)).toBe(4);
    expect(getExpectedOptionCount(Difficulty.EXPERT)).toBe(4);
  });
});

describe('calculateInfoCompleteness', () => {
  it('完整信息应返回 1.0', () => {
    const info: InfoCompleteness = {
      hasVitals: true,
      hasMedicalHistory: true,
      hasChiefComplaint: true,
      hasOnsetInfo: true,
      hasContextInfo: true,
    };
    expect(calculateInfoCompleteness(info)).toBe(1.0);
  });

  it('只有基本信息应返回 0.6', () => {
    const info: InfoCompleteness = {
      hasVitals: true,
      hasMedicalHistory: false,
      hasChiefComplaint: true,
      hasOnsetInfo: false,
      hasContextInfo: true,
    };
    expect(calculateInfoCompleteness(info)).toBe(0.6);
  });

  it('全空信息应返回 0.0', () => {
    const info: InfoCompleteness = {
      hasVitals: false,
      hasMedicalHistory: false,
      hasChiefComplaint: false,
      hasOnsetInfo: false,
      hasContextInfo: false,
    };
    expect(calculateInfoCompleteness(info)).toBe(0.0);
  });
});

describe('meetsMinInfoCompleteness', () => {
  it('TRAINEE 级别要求信息完整', () => {
    const info: InfoCompleteness = {
      hasVitals: true,
      hasMedicalHistory: true,
      hasChiefComplaint: true,
      hasOnsetInfo: true,
      hasContextInfo: true,
    };
    expect(meetsMinInfoCompleteness(info, Difficulty.TRAINEE)).toBe(true);
  });

  it('TRAINEE 级别缺少部分信息应不满足', () => {
    const info: InfoCompleteness = {
      hasVitals: true,
      hasMedicalHistory: true,
      hasChiefComplaint: true,
      hasOnsetInfo: false,
      hasContextInfo: false,
    };
    expect(meetsMinInfoCompleteness(info, Difficulty.TRAINEE)).toBe(false);
  });

  it('EXPERT 级别可接受较低信息完整性', () => {
    const info: InfoCompleteness = {
      hasVitals: true,
      hasMedicalHistory: false,
      hasChiefComplaint: true,
      hasOnsetInfo: false,
      hasContextInfo: false,
    };
    expect(meetsMinInfoCompleteness(info, Difficulty.EXPERT)).toBe(true);
  });
});

describe('classifyDifficulty', () => {
  it('低复杂度高完整性应归为 TRAINEE', () => {
    const result = classifyDifficulty({
      complexity: 2,
      infoCompleteness: 0.9,
      distractorCount: 2,
    });
    expect(result).toBe(Difficulty.TRAINEE);
  });

  it('中等复杂度应归为 JUNIOR', () => {
    const result = classifyDifficulty({
      complexity: 4,
      infoCompleteness: 0.8,
      distractorCount: 3,
    });
    expect(result).toBe(Difficulty.JUNIOR);
  });

  it('中高复杂度/低完整性应归为 SENIOR', () => {
    const result = classifyDifficulty({
      complexity: 6,
      infoCompleteness: 0.6,
      distractorCount: 3,
    });
    expect(result).toBe(Difficulty.SENIOR);
  });

  it('高复杂度极低完整性应归为 EXPERT', () => {
    const result = classifyDifficulty({
      complexity: 8,
      infoCompleteness: 0.3,
      distractorCount: 3,
    });
    expect(result).toBe(Difficulty.EXPERT);
  });
});

describe('validateDifficultyMatch', () => {
  it('匹配的参数应返回 valid: true', () => {
    const result = validateDifficultyMatch(Difficulty.TRAINEE, {
      complexity: 1,
      infoCompleteness: 0.9,
      distractorCount: 2,
    });
    expect(result.valid).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  it('超出范围的复杂度应返回 valid: false 和原因', () => {
    const result = validateDifficultyMatch(Difficulty.TRAINEE, {
      complexity: 5,
      infoCompleteness: 0.9,
      distractorCount: 2,
    });
    expect(result.valid).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });

  it('过低信息完整性应返回 valid: false', () => {
    const result = validateDifficultyMatch(Difficulty.TRAINEE, {
      complexity: 1,
      infoCompleteness: 0.3,
      distractorCount: 2,
    });
    expect(result.valid).toBe(false);
    expect(result.reasons.length).toBeGreaterThan(0);
  });
});

describe('validateTemplate', () => {
  it('有效的模板应返回空错误数组', () => {
    const template: CaseTemplate = {
      id: 'test-001',
      difficulty: Difficulty.JUNIOR,
      chiefComplaint: '腹痛伴发热3天',
      ageRange: '25-35',
      gender: '男',
      parameters: { painLocation: '右下腹' },
      variations: 2,
    };
    const errors = validateTemplate(template);
    expect(errors).toHaveLength(0);
  });

  it('空主诉应返回验证错误', () => {
    const template: CaseTemplate = {
      id: 'test-002',
      difficulty: Difficulty.TRAINEE,
      chiefComplaint: '',
      ageRange: '20-30',
      gender: '女',
      parameters: {},
      variations: 1,
    };
    const errors = validateTemplate(template);
    expect(errors.some((e) => e.field === 'chiefComplaint')).toBe(true);
  });

  it('空年龄段应返回验证错误', () => {
    const template: CaseTemplate = {
      id: 'test-003',
      difficulty: Difficulty.TRAINEE,
      chiefComplaint: '头痛',
      ageRange: '',
      gender: '女',
      parameters: {},
      variations: 1,
    };
    const errors = validateTemplate(template);
    expect(errors.some((e) => e.field === 'ageRange')).toBe(true);
  });

  it('零变体数应返回验证错误', () => {
    const template: CaseTemplate = {
      id: 'test-004',
      difficulty: Difficulty.TRAINEE,
      chiefComplaint: '咳嗽',
      ageRange: '30-40',
      gender: '男',
      parameters: {},
      variations: 0,
    };
    const errors = validateTemplate(template);
    expect(errors.some((e) => e.field === 'variations')).toBe(true);
  });
});

describe('validateOptions', () => {
  const makeOptions = (count: number, ids?: string[]): CaseOption[] => {
    const levels = [TriageLevel.I, TriageLevel.II, TriageLevel.III, TriageLevel.IV];
    return Array.from({ length: count }, (_, i) => ({
      id: ids?.[i] || `opt-${i}`,
      label: `${levels[i]}级`,
      triageLevel: levels[i],
      description: `选项 ${i} 描述`,
    }));
  };

  it('有效的 TRAINEE 级别选项应通过验证', () => {
    const options = makeOptions(3);
    const errors = validateOptions(options, 'opt-0', Difficulty.TRAINEE);
    expect(errors).toHaveLength(0);
  });

  it('有效的 SENIOR 级别选项应通过验证', () => {
    const options = makeOptions(4);
    const errors = validateOptions(options, 'opt-0', Difficulty.SENIOR);
    expect(errors).toHaveLength(0);
  });

  it('选项少于3个应返回错误', () => {
    const options = makeOptions(2);
    const errors = validateOptions(options, 'opt-0', Difficulty.TRAINEE);
    expect(errors.some((e) => e.field === 'options')).toBe(true);
  });

  it('正确选项ID不在选项中应返回错误', () => {
    const options = makeOptions(3);
    const errors = validateOptions(options, 'nonexistent', Difficulty.TRAINEE);
    expect(errors.some((e) => e.field === 'correctOptionId')).toBe(true);
  });

  it('重复的分诊级别应返回错误', () => {
    const levels = [TriageLevel.I, TriageLevel.I, TriageLevel.II];
    const options: CaseOption[] = levels.map((level, i) => ({
      id: `opt-${i}`,
      label: `${level}级`,
      triageLevel: level,
      description: `描述 ${i}`,
    }));
    const errors = validateOptions(options, 'opt-0', Difficulty.TRAINEE);
    expect(errors.some((e) => e.field === 'options')).toBe(true);
  });
});

describe('createTemplate', () => {
  it('应生成符合 CaseTemplate 接口的对象', () => {
    const template = createTemplate({
      id: 'chest-pain-template',
      difficulty: Difficulty.JUNIOR,
      chiefComplaint: '胸痛伴气促2小时',
      ageRange: '45-65',
      gender: '男',
      parameters: { painType: '压榨性', radiation: '左肩' },
      variations: 3,
    });

    expect(template.id).toBe('chest-pain-template');
    expect(template.difficulty).toBe(Difficulty.JUNIOR);
    expect(template.chiefComplaint).toBe('胸痛伴气促2小时');
    expect(template.ageRange).toBe('45-65');
    expect(template.gender).toBe('男');
    expect(template.parameters).toEqual({ painType: '压榨性', radiation: '左肩' });
    expect(template.variations).toBe(3);
  });

  it('未指定参数时应使用默认值', () => {
    const template = createTemplate({
      id: 'minimal-template',
      difficulty: Difficulty.TRAINEE,
      chiefComplaint: '发热',
      ageRange: '20-30',
      gender: '女',
    });

    expect(template.parameters).toEqual({});
    expect(template.variations).toBe(1);
  });
});
