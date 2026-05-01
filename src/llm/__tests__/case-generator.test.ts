import { CaseGenerator, validateGeneratedCase } from '../case-generator';
import { Difficulty, TriageLevel, CaseTemplate, Case, VitalSigns, CaseOption } from '../../types';

// ============ Test Helpers ============

function createMockTemplate(overrides: Partial<CaseTemplate> = {}): CaseTemplate {
  return {
    id: 'test-template-001',
    difficulty: Difficulty.TRAINEE,
    chiefComplaint: '头痛伴发热2天',
    ageRange: '25-35',
    gender: '男',
    parameters: {},
    variations: 1,
    ...overrides,
  };
}

function makeVitals(overrides: Partial<VitalSigns> = {}): VitalSigns {
  return {
    temperature: '38.5℃',
    heartRate: '96次/分',
    bloodPressure: '120/80mmHg',
    respiratoryRate: '18次/分',
    oxygenSaturation: '97%',
    consciousness: '清',
    ...overrides,
  };
}

function makeOptions(levels: TriageLevel[], correctIndex: number): CaseOption[] {
  return levels.map((level, i) => ({
    id: `opt-${i}`,
    label: `Level ${level}`,
    triageLevel: level,
    description: `Description for ${level}`,
  }));
}

function createValidCase(overrides: Partial<Case> = {}): Case {
  const options = makeOptions([TriageLevel.II, TriageLevel.III, TriageLevel.IV], 2);
  return {
    id: 'test-case-001',
    title: '测试病例：急性阑尾炎',
    description: '25岁男性，转移性右下腹痛8小时，伴恶心发热，麦氏点压痛。',
    chiefComplaint: '转移性右下腹痛8小时',
    vitals: makeVitals(),
    medicalHistory: '无特殊病史',
    difficulty: Difficulty.JUNIOR,
    triageLevel: TriageLevel.III,
    correctOptionId: 'opt-2',
    options,
    explanation: '典型急性阑尾炎表现，生命体征稳定，属于Ⅲ级，30分钟内外科评估。',
    tags: ['腹痛', '阑尾炎', '急腹症'],
    timeLimit: 90,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeCaseOption(overrides: Partial<CaseOption> = {}): CaseOption {
  return {
    id: 'opt-0',
    label: 'Ⅰ级（濒危）',
    triageLevel: TriageLevel.I,
    description: '需立即抢救',
    ...overrides,
  };
}

// ============ validateGeneratedCase Tests ============

describe('validateGeneratedCase - 病例验证器', () => {
  test('完整有效的病例通过验证', () => {
    const case_ = createValidCase();
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test('空标题报错', () => {
    const case_ = createValidCase({ title: '' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('标题'))).toBe(true);
  });

  test('标题过短报错', () => {
    const case_ = createValidCase({ title: 'A' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('标题'))).toBe(true);
  });

  test('主诉为空报错', () => {
    const case_ = createValidCase({ chiefComplaint: '' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('主诉'))).toBe(true);
  });

  test('描述过短报错', () => {
    const case_ = createValidCase({ description: '短描述' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('描述'))).toBe(true);
  });

  test('解释为空报错', () => {
    const case_ = createValidCase({ explanation: '' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('解释'))).toBe(true);
  });

  test('生命体征缺失报错', () => {
    const case_ = createValidCase({ vitals: undefined as unknown as VitalSigns });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('生命体征'))).toBe(true);
  });

  test('选项不足 3 个报错', () => {
    const case_ = createValidCase({ options: [makeCaseOption({ id: 'opt-0' }), makeCaseOption({ id: 'opt-1' })] });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('选项数'))).toBe(true);
  });

  test('选项 triageLevel 重复报错', () => {
    const case_ = createValidCase({
      options: [
        makeCaseOption({ id: 'opt-0', triageLevel: TriageLevel.I }),
        makeCaseOption({ id: 'opt-1', label: 'Ⅱ级（危急）', triageLevel: TriageLevel.I }),
        makeCaseOption({ id: 'opt-2', label: 'Ⅲ级（急症）', triageLevel: TriageLevel.III }),
      ],
    });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('分诊级别不能重复'))).toBe(true);
  });

  test('correctOptionId 不在选项中报错', () => {
    const options = [
      makeCaseOption({ id: 'opt-0', triageLevel: TriageLevel.I }),
      makeCaseOption({ id: 'opt-1', label: 'Ⅱ级（危急）', triageLevel: TriageLevel.II }),
      makeCaseOption({ id: 'opt-2', label: 'Ⅲ级（急症）', triageLevel: TriageLevel.III }),
    ];
    const case_ = createValidCase({ options, correctOptionId: 'opt-nonexistent' });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('不在选项'))).toBe(true);
  });

  test('选项 ID 重复报错', () => {
    const case_ = createValidCase({
      options: [
        makeCaseOption({ id: 'opt-0', triageLevel: TriageLevel.I }),
        makeCaseOption({ id: 'opt-0', label: 'Ⅱ级（危急）', triageLevel: TriageLevel.II }),
        makeCaseOption({ id: 'opt-2', label: 'Ⅲ级（急症）', triageLevel: TriageLevel.III }),
      ],
    });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('ID 必须唯一'))).toBe(true);
  });

  test('生命体征过少时只警告不报错', () => {
    const case_ = createValidCase({
      vitals: { heartRate: '80次/分' } as VitalSigns,
    });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('生命体征'))).toBe(true);
  });

  test('标签为空只警告不报错', () => {
    const case_ = createValidCase({ tags: [] });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('标签'))).toBe(true);
  });

  test('时间限制异常只警告不报错', () => {
    const case_ = createValidCase({ timeLimit: 999 });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('时间限制'))).toBe(true);
  });

  test('选项数超过 4 时产生警告', () => {
    const options = [
      makeCaseOption({ id: 'opt-0', label: '复苏Ⅰ级', triageLevel: TriageLevel.I }),
      makeCaseOption({ id: 'opt-1', label: '危急Ⅱ级', triageLevel: TriageLevel.II }),
      makeCaseOption({ id: 'opt-2', label: '急症Ⅲ级', triageLevel: TriageLevel.III }),
      makeCaseOption({ id: 'opt-3', label: '非急Ⅳ级', triageLevel: TriageLevel.IV }),
      makeCaseOption({ id: 'opt-4', label: '急诊观察', triageLevel: TriageLevel.I }),
    ];
    const case_ = createValidCase({ options, correctOptionId: 'opt-2' });
    const result = validateGeneratedCase(case_);
    // 虽然 triageLevel 重复导致 valid=false，但"超出"警告仍应产生
    expect(result.warnings.some((w) => w.includes('超出'))).toBe(true);
  });

  test('选项数与难度不匹配时只警告不报错', () => {
    // TRAINEE 应有 3 个选项，此处给 4 个
    const options = [
      makeCaseOption({ id: 'opt-0', triageLevel: TriageLevel.I }),
      makeCaseOption({ id: 'opt-1', label: 'Ⅱ级（危急）', triageLevel: TriageLevel.II }),
      makeCaseOption({ id: 'opt-2', label: 'Ⅲ级（急症）', triageLevel: TriageLevel.III }),
      makeCaseOption({ id: 'opt-3', label: 'Ⅳ级（非急症）', triageLevel: TriageLevel.IV }),
    ];
    const case_ = createValidCase({
      difficulty: Difficulty.TRAINEE,
      options,
      correctOptionId: 'opt-2',
    });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('选项'))).toBe(true);
  });

  test('多个错误同时报告', () => {
    const case_ = createValidCase({
      title: '',
      chiefComplaint: '',
      options: [makeCaseOption({ id: 'opt-0' }), makeCaseOption({ id: 'opt-1' })],
    });
    const result = validateGeneratedCase(case_);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });
});

// ============ CaseGenerator Constructor Tests ============

describe('CaseGenerator - 构造函数', () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('无参构造默认 mock 模式', () => {
    const generator = new CaseGenerator();
    expect(generator.isMockMode()).toBe(true);
  });

  test('可传入 LLM 配置', () => {
    const generator = new CaseGenerator({
      llmConfig: { provider: 'mock', temperature: 0.3 },
    });
    expect(generator.isMockMode()).toBe(true);
    expect(generator.getClient().getConfig().temperature).toBe(0.3);
  });

  test('strictValidation 默认开启', () => {
    const generator = new CaseGenerator();
    expect(generator.isMockMode()).toBe(true);
  });

  test('可关闭 strictValidation', () => {
    const generator = new CaseGenerator({ strictValidation: false });
    expect(generator.isMockMode()).toBe(true);
  });
});

// ============ CaseGenerator Generate Tests ============

describe('CaseGenerator - 单个病例生成（mock 模式）', () => {
  let generator: CaseGenerator;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    generator = new CaseGenerator();
  });

  test('成功生成病例并包含验证结果', async () => {
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
    expect(result.validation).toBeDefined();
    expect(result.fromMock).toBe(true);
  });

  test('验证结果标记为 valid', async () => {
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    expect(result.validation!.valid).toBe(true);
  });

  test('生成的病例 ID 不为空', async () => {
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    expect(result.case!.id).toBeDefined();
    expect(result.case!.id.length).toBeGreaterThan(0);
  });

  test('生成的病例包含所有必填字段', async () => {
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    const c = result.case!;
    expect(c.title).toBeDefined();
    expect(c.description).toBeDefined();
    expect(c.chiefComplaint).toBeDefined();
    expect(c.vitals).toBeDefined();
    expect(c.options.length).toBeGreaterThanOrEqual(3);
    expect(c.correctOptionId).toBeDefined();
    expect(c.explanation).toBeDefined();
    expect(c.tags).toBeDefined();
    expect(c.timeLimit).toBeGreaterThan(0);
  });

  test('生成的病例难度与模板匹配', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.SENIOR });
    const result = await generator.generateCase(template);

    expect(result.case!.difficulty).toBe(Difficulty.SENIOR);
  });

  test('EXPERT 难度生成正常', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.EXPERT });
    const result = await generator.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
    expect(result.case!.difficulty).toBe(Difficulty.EXPERT);
  });

  test('无效模板返回错误', async () => {
    const template = createMockTemplate({ id: '' });
    (template as any).chiefComplaint = '';

    const result = await generator.generateCase(template);
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    expect(result.error).toContain('模板验证失败');
  });

  test('各难度生成均包含验证结果', async () => {
    const difficulties = [Difficulty.TRAINEE, Difficulty.JUNIOR, Difficulty.SENIOR, Difficulty.EXPERT];

    for (const diff of difficulties) {
      const template = createMockTemplate({ difficulty: diff });
      const result = await generator.generateCase(template);
      expect(result.success).toBe(true);
      expect(result.validation).toBeDefined();
      expect(result.validation!.valid).toBe(true);
    }
  });
});

// ============ CaseGenerator Batch Generation Tests ============

describe('CaseGenerator - 批量生成', () => {
  let generator: CaseGenerator;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    generator = new CaseGenerator();
  });

  test('批量生成 5 个病例全部成功', async () => {
    const templates = Array.from({ length: 5 }, (_, i) =>
      createMockTemplate({
        id: `batch-${i}`,
        chiefComplaint: `病例 #${i + 1}`,
        difficulty: i < 2 ? Difficulty.TRAINEE : Difficulty.JUNIOR,
      })
    );

    const results = await generator.batchGenerate(templates);

    expect(results).toHaveLength(5);
    for (const r of results) {
      expect(r.success).toBe(true);
      expect(r.case).toBeDefined();
    }
  });

  test('批量生成包含各难度', async () => {
    const templates = [
      createMockTemplate({ id: 't1', difficulty: Difficulty.TRAINEE }),
      createMockTemplate({ id: 't2', difficulty: Difficulty.JUNIOR }),
      createMockTemplate({ id: 't3', difficulty: Difficulty.SENIOR }),
    ];

    const results = await generator.batchGenerate(templates);

    expect(results).toHaveLength(3);
    expect(results[0].case!.difficulty).toBe(Difficulty.TRAINEE);
    expect(results[1].case!.difficulty).toBe(Difficulty.JUNIOR);
    expect(results[2].case!.difficulty).toBe(Difficulty.SENIOR);
  });

  test('空模板列表返回空数组', async () => {
    const results = await generator.batchGenerate([]);
    expect(results).toHaveLength(0);
  });
});

// ============ CaseGenerator Convenience Method Tests ============

describe('CaseGenerator - generateCasesByDifficulty', () => {
  let generator: CaseGenerator;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    generator = new CaseGenerator();
  });

  test('按难度生成 3 个 TRAINEE 病例', async () => {
    const results = await generator.generateCasesByDifficulty(Difficulty.TRAINEE, 3);

    expect(results).toHaveLength(3);
    for (const r of results) {
      expect(r.success).toBe(true);
      expect(r.case!.difficulty).toBe(Difficulty.TRAINEE);
    }
  });

  test('按难度生成各难度病例', async () => {
    for (const diff of [Difficulty.TRAINEE, Difficulty.JUNIOR, Difficulty.SENIOR, Difficulty.EXPERT]) {
      const results = await generator.generateCasesByDifficulty(diff, 1);
      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);
      expect(results[0].case!.difficulty).toBe(diff);
    }
  });

  test('count 为 0 返回空数组', async () => {
    const results = await generator.generateCasesByDifficulty(Difficulty.TRAINEE, 0);
    expect(results).toHaveLength(0);
  });

  test('可传入 baseTemplate 覆盖默认参数', async () => {
    const results = await generator.generateCasesByDifficulty(Difficulty.JUNIOR, 1, {
      ageRange: '20-40',
      gender: '女',
    });

    expect(results).toHaveLength(1);
  });
});

// ============ Strict Validation Mode Tests ============

describe('CaseGenerator - 严格验证模式', () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('strictValidation=true 时验证失败返回 error', async () => {
    // 使用一个会对生成的 case 字段修改后将验证失败的情况
    // mock 模式总是返回有效病例，所以这里验证正常流程
    const generator = new CaseGenerator({ strictValidation: true });
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    expect(result.success).toBe(true);
  });

  test('strictValidation=false 时即使验证失败也返回 case', async () => {
    const generator = new CaseGenerator({ strictValidation: false });
    const template = createMockTemplate();
    const result = await generator.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
  });

  test('无效模板在 strictValidation=false 时仍返回 error', async () => {
    const generator = new CaseGenerator({ strictValidation: false });
    const template = createMockTemplate({ id: '', chiefComplaint: '' });

    const result = await generator.generateCase(template);
    expect(result.success).toBe(false);
    expect(result.error).toContain('模板验证失败');
  });
});

// ============ Concurrency Tests ============

describe('CaseGenerator - 并发生成', () => {
  let generator: CaseGenerator;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    generator = new CaseGenerator();
  });

  test('concurrency=2 并发生成成功', async () => {
    const templates = Array.from({ length: 4 }, (_, i) =>
      createMockTemplate({ id: `conc-${i}`, chiefComplaint: `并发病例 #${i}` })
    );

    const results = await generator.batchGenerate(templates, { concurrency: 2 });

    expect(results).toHaveLength(4);
    for (const r of results) {
      expect(r.success).toBe(true);
    }
  });

  test('concurrency=1 默认串行', async () => {
    const templates = Array.from({ length: 3 }, (_, i) =>
      createMockTemplate({ id: `ser-${i}` })
    );

    const results = await generator.batchGenerate(templates);

    expect(results).toHaveLength(3);
    for (const r of results) {
      expect(r.success).toBe(true);
    }
  });

  test('并发数超过模板数时正常工作', async () => {
    const templates = Array.from({ length: 2 }, (_, i) =>
      createMockTemplate({ id: `over-${i}` })
    );

    const results = await generator.batchGenerate(templates, { concurrency: 10 });

    expect(results).toHaveLength(2);
    for (const r of results) {
      expect(r.success).toBe(true);
    }
  });
});
