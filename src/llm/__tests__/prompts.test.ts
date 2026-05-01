import { Difficulty, CaseTemplate } from '../../types';
import {
  fillTemplate,
  buildSystemPrompt,
  buildUserPrompt,
  buildValidationPrompt,
  getRandomnessConfig,
  getTemplateLibrary,
  DIFFICULTY_RANDOMNESS,
  SYSTEM_PROMPT_TEMPLATE,
  USER_PROMPT_TEMPLATE,
  VALIDATION_PROMPT_TEMPLATE,
  DEFAULT_RANDOMNESS,
} from '../prompts';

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

// ============ fillTemplate Tests ============

describe('fillTemplate - 参数替换', () => {
  test('应替换单个占位符', () => {
    const result = fillTemplate('Hello {{name}}!', { name: 'World' });
    expect(result).toBe('Hello World!');
  });

  test('应替换多个占位符', () => {
    const result = fillTemplate('{{greeting}} {{name}}!', {
      greeting: '你好',
      name: '测试',
    });
    expect(result).toBe('你好 测试!');
  });

  test('未匹配的占位符应保留原样', () => {
    const result = fillTemplate('Hello {{name}}, {{unknown}}!', { name: 'World' });
    expect(result).toBe('Hello World, {{unknown}}!');
  });

  test('应支持模板中的重复占位符', () => {
    const result = fillTemplate('{{a}} + {{a}} = {{b}}', { a: '1', b: '2' });
    expect(result).toBe('1 + 1 = 2');
  });

  test('空参数对象应保留所有占位符不变', () => {
    const result = fillTemplate('Hello {{name}}!', {});
    expect(result).toBe('Hello {{name}}!');
  });

  test('空模板应返回空字符串', () => {
    const result = fillTemplate('', { key: 'value' });
    expect(result).toBe('');
  });

  test('占位符含特殊字符时应精确匹配', () => {
    const result = fillTemplate('{{a}} {{b}} {{c}}', { a: 'x', c: 'z' });
    expect(result).toBe('x {{b}} z');
  });

  test('不需要占位符的模板应返回原文', () => {
    const result = fillTemplate('纯文本模板，无占位符', { key: 'value' });
    expect(result).toBe('纯文本模板，无占位符');
  });

  test('占位符值含花括号不应影响替换', () => {
    const result = fillTemplate('值: {{val}}', { val: '{ "a": 1 }' });
    expect(result).toBe('值: { "a": 1 }');
  });
});

// ============ buildSystemPrompt Tests ============

describe('buildSystemPrompt - 系统提示词构建', () => {
  test('TRAINEE 难度应生成包含新手描述的提示词', () => {
    const prompt = buildSystemPrompt(Difficulty.TRAINEE);
    expect(prompt).toContain('TRAINEE');
    expect(prompt).toContain('新手');
    expect(prompt).toContain('典型症状');
    expect(prompt).toContain('中国急诊四色分诊标准');
    expect(prompt).toContain('3个分诊级别');
  });

  test('JUNIOR 难度应包含 4 个选项要求', () => {
    const prompt = buildSystemPrompt(Difficulty.JUNIOR);
    expect(prompt).toContain('JUNIOR');
    expect(prompt).toContain('4个分诊级别');
    expect(prompt).toContain('1-2 项合并症');
  });

  test('SENIOR 难度应包含混淆项说明', () => {
    const prompt = buildSystemPrompt(Difficulty.SENIOR);
    expect(prompt).toContain('SENIOR');
    expect(prompt).toContain('混淆信息');
    expect(prompt).toContain('矛盾信息');
  });

  test('EXPERT 难度应包含罕见疾病提示', () => {
    const prompt = buildSystemPrompt(Difficulty.EXPERT);
    expect(prompt).toContain('EXPERT');
    expect(prompt).toContain('罕见');
    expect(prompt).toContain('红鲱鱼');
    expect(prompt).toContain('误导性');
  });

  test('应包含标准 JSON 输出格式', () => {
    const prompt = buildSystemPrompt(Difficulty.TRAINEE);
    expect(prompt).toContain('"title"');
    expect(prompt).toContain('"chiefComplaint"');
    expect(prompt).toContain('"options"');
    expect(prompt).toContain('"correctOptionIndex"');
    expect(prompt).toContain('"explanation"');
  });

  test('应支持覆盖默认参数', () => {
    const prompt = buildSystemPrompt(Difficulty.TRAINEE, {
      triageStandard: '自定义标准',
    });
    expect(prompt).toContain('自定义标准');
    expect(prompt).not.toContain('中国急诊四色分诊标准');
  });

  test('不同难度生成不同内容', () => {
    const traineePrompt = buildSystemPrompt(Difficulty.TRAINEE);
    const expertPrompt = buildSystemPrompt(Difficulty.EXPERT);
    expect(traineePrompt).not.toBe(expertPrompt);
    expect(traineePrompt.length).toBeLessThan(expertPrompt.length);
  });
});

// ============ buildUserPrompt Tests ============

describe('buildUserPrompt - 用户提示词构建', () => {
  test('应从 CaseTemplate 生成用户提示词', () => {
    const template = createMockTemplate({
      chiefComplaint: '胸痛伴呼吸困难',
      ageRange: '45-65',
      gender: '男',
    });
    const prompt = buildUserPrompt(template);
    expect(prompt).toContain('胸痛伴呼吸困难');
    expect(prompt).toContain('45-65');
    expect(prompt).toContain('男');
    expect(prompt).toContain('TRAINEE');
  });

  test('应包含额外参数', () => {
    const template = createMockTemplate({
      parameters: { painType: '压榨性', radiation: '左肩放射' },
    });
    const prompt = buildUserPrompt(template);
    expect(prompt).toContain('painType');
    expect(prompt).toContain('压榨性');
    expect(prompt).toContain('radiation');
    expect(prompt).toContain('左肩放射');
  });

  test('无额外参数时应显示默认提示', () => {
    const template = createMockTemplate({ parameters: {} });
    const prompt = buildUserPrompt(template);
    expect(prompt).toContain('无额外参数');
  });

  test('应支持自定义场景描述', () => {
    const template = createMockTemplate();
    const prompt = buildUserPrompt(template, '老年患者由家属搀扶入院……');
    expect(prompt).toContain('老年患者由家属搀扶入院');
  });

  test('不同模板应生成不同提示词', () => {
    const t1 = createMockTemplate({ chiefComplaint: '头痛' });
    const t2 = createMockTemplate({ chiefComplaint: '腹痛' });
    expect(buildUserPrompt(t1)).not.toBe(buildUserPrompt(t2));
  });
});

// ============ buildValidationPrompt Tests ============

describe('buildValidationPrompt - 验证提示词构建', () => {
  test('应包含病例 JSON', () => {
    const caseJson = JSON.stringify({ title: '测试病例', triageLevel: 'I' });
    const prompt = buildValidationPrompt(caseJson);
    expect(prompt).toContain('测试病例');
    expect(prompt).toContain('triageLevel');
    expect(prompt).toContain('"I"');
  });

  test('应包含检查清单项', () => {
    const prompt = buildValidationPrompt('{}');
    expect(prompt).toContain('答案唯一性');
    expect(prompt).toContain('临床一致');
    expect(prompt).toContain('信息充分');
    expect(prompt).toContain('干扰合理性');
    expect(prompt).toContain('hasUniqueAnswer');
    expect(prompt).toContain('suggestedCorrectIndex');
  });

  test('空病例 JSON 应保留空对象', () => {
    const prompt = buildValidationPrompt('{}');
    expect(prompt).toContain('{}');
  });

  test('复杂病例 JSON 应完整包含', () => {
    const complexCase = {
      title: '复杂病例',
      vitals: { bloodPressure: '70/40', heartRate: '130' },
      options: [
        { triageLevel: 'I', description: '立即抢救' },
        { triageLevel: 'II', description: '10分钟内' },
      ],
      correctOptionIndex: 0,
    };
    const prompt = buildValidationPrompt(JSON.stringify(complexCase, null, 2));
    expect(prompt).toContain('70/40');
    expect(prompt).toContain('立即抢救');
  });
});

// ============ getRandomnessConfig Tests ============

describe('getRandomnessConfig - 随机度配置', () => {
  test('TRAINEE 应有最低温度', () => {
    const config = getRandomnessConfig(Difficulty.TRAINEE);
    expect(config.temperature).toBeLessThan(
      getRandomnessConfig(Difficulty.EXPERT).temperature
    );
  });

  test('EXPERT 应有最高温度', () => {
    const expert = getRandomnessConfig(Difficulty.EXPERT);
    const allDifficulties = Object.values(Difficulty);
    const maxTemp = Math.max(
      ...allDifficulties.map((d) => getRandomnessConfig(d).temperature)
    );
    expect(expert.temperature).toBe(maxTemp);
  });

  test('所有难度都应定义随机度配置', () => {
    const difficulties = Object.values(Difficulty);
    for (const d of difficulties) {
      const config = getRandomnessConfig(d);
      expect(config).toBeDefined();
      expect(config.temperature).toBeGreaterThanOrEqual(0);
      expect(config.temperature).toBeLessThanOrEqual(2);
      expect(config.description).toBeTruthy();
    }
  });

  test('随机度随难度递增', () => {
    const temps = Object.values(Difficulty).map(
      (d) => getRandomnessConfig(d).temperature
    );
    for (let i = 1; i < temps.length; i++) {
      expect(temps[i]).toBeGreaterThanOrEqual(temps[i - 1]);
    }
  });

  test('每个难度应含 topP 配置', () => {
    const difficulties = Object.values(Difficulty);
    for (const d of difficulties) {
      expect(getRandomnessConfig(d).topP).toBeDefined();
    }
  });

  test('每个难度应含 frequencyPenalty 配置', () => {
    const difficulties = Object.values(Difficulty);
    for (const d of difficulties) {
      expect(getRandomnessConfig(d).frequencyPenalty).toBeDefined();
    }
  });
});

// ============ DIFFICULTY_RANDOMNESS Structure Tests ============

describe('DIFFICULTY_RANDOMNESS - 配置结构', () => {
  test('应为所有 4 个难度定义配置', () => {
    expect(Object.keys(DIFFICULTY_RANDOMNESS)).toHaveLength(4);
    for (const d of Object.values(Difficulty)) {
      expect(DIFFICULTY_RANDOMNESS[d]).toBeDefined();
    }
  });

  test('每个配置应包含完整字段', () => {
    for (const config of Object.values(DIFFICULTY_RANDOMNESS)) {
      expect(config).toHaveProperty('temperature');
      expect(config).toHaveProperty('topP');
      expect(config).toHaveProperty('frequencyPenalty');
      expect(config).toHaveProperty('description');
      expect(typeof config.temperature).toBe('number');
      expect(typeof config.description).toBe('string');
    }
  });
});

// ============ DEFAULT_RANDOMNESS Tests ============

describe('DEFAULT_RANDOMNESS - 默认配置', () => {
  test('应定义默认随机度', () => {
    expect(DEFAULT_RANDOMNESS.temperature).toBe(0.7);
    expect(DEFAULT_RANDOMNESS.description).toBeTruthy();
  });
});

// ============ Template Library Tests ============

describe('getTemplateLibrary - 模板库', () => {
  test('应返回模板列表', () => {
    const library = getTemplateLibrary();
    expect(Array.isArray(library)).toBe(true);
    expect(library.length).toBeGreaterThanOrEqual(1);
  });

  test('每个模板应包含必要字段', () => {
    const library = getTemplateLibrary();
    for (const tmpl of library) {
      expect(tmpl.id).toBeTruthy();
      expect(tmpl.name).toBeTruthy();
      expect(tmpl.description).toBeTruthy();
      expect(tmpl.systemPrompt).toBeTruthy();
      expect(tmpl.userPrompt).toBeTruthy();
      expect(tmpl.suitableDifficulties.length).toBeGreaterThan(0);
    }
  });

  test('标准分诊模板应适用于所有难度', () => {
    const library = getTemplateLibrary();
    const standard = library.find((t) => t.id === 'standard-triage');
    expect(standard).toBeDefined();
    expect(standard!.suitableDifficulties).toEqual(Object.values(Difficulty));
  });

  test('模板中的提示词模板应包含占位符', () => {
    const library = getTemplateLibrary();
    for (const tmpl of library) {
      expect(tmpl.systemPrompt).toContain('{{');
      expect(tmpl.userPrompt).toContain('{{');
    }
  });
});

// ============ Template Constants Tests ============

describe('提示词模板常量', () => {
  test('SYSTEM_PROMPT_TEMPLATE 应包含关键占位符', () => {
    expect(SYSTEM_PROMPT_TEMPLATE).toContain('{{triageStandard}}');
    expect(SYSTEM_PROMPT_TEMPLATE).toContain('{{difficultyDescription}}');
    expect(SYSTEM_PROMPT_TEMPLATE).toContain('{{outputFormat}}');
    expect(SYSTEM_PROMPT_TEMPLATE).toContain('{{optionCount}}');
    expect(SYSTEM_PROMPT_TEMPLATE).toContain('{{difficultyNotes}}');
  });

  test('USER_PROMPT_TEMPLATE 应包含关键占位符', () => {
    expect(USER_PROMPT_TEMPLATE).toContain('{{difficulty}}');
    expect(USER_PROMPT_TEMPLATE).toContain('{{chiefComplaint}}');
    expect(USER_PROMPT_TEMPLATE).toContain('{{ageRange}}');
    expect(USER_PROMPT_TEMPLATE).toContain('{{gender}}');
    expect(USER_PROMPT_TEMPLATE).toContain('{{additionalParams}}');
    expect(USER_PROMPT_TEMPLATE).toContain('{{scenarioDetail}}');
  });

  test('VALIDATION_PROMPT_TEMPLATE 应包含检查清单', () => {
    expect(VALIDATION_PROMPT_TEMPLATE).toContain('{{caseJson}}');
    expect(VALIDATION_PROMPT_TEMPLATE).toContain('hasUniqueAnswer');
    expect(VALIDATION_PROMPT_TEMPLATE).toContain('isValid');
    expect(VALIDATION_PROMPT_TEMPLATE).toContain('suggestedCorrectIndex');
  });
});
