import { LLMClient } from '../client';
import { Difficulty, CaseTemplate } from '../../types';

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

// ============ Constructor Tests ============

describe('LLMClient - 构造函数', () => {
  beforeEach(() => {
    // Clear env before each test
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
  });

  test('无参构造默认使用 mock 模式', () => {
    const client = new LLMClient();
    expect(client.isMockMode()).toBe(true);
    expect(client.getProvider()).toBe('mock');
  });

  test('显式指定 mock 模式', () => {
    const client = new LLMClient({ provider: 'mock' });
    expect(client.isMockMode()).toBe(true);
    expect(client.getProvider()).toBe('mock');
  });

  test('指定 openai 但无 API key 时自动降级为 mock', () => {
    const client = new LLMClient({ provider: 'openai' });
    expect(client.isMockMode()).toBe(true);
    expect(client.getProvider()).toBe('mock');
  });

  test('指定 anthropic 但无 API key 时自动降级为 mock', () => {
    const client = new LLMClient({ provider: 'anthropic' });
    expect(client.isMockMode()).toBe(true);
  });

  test('环境变量中有 API key 时不降级', () => {
    process.env.OPENAI_API_KEY = 'sk-test-key';
    const client = new LLMClient({ provider: 'openai' });
    expect(client.isMockMode()).toBe(false);
    expect(client.getProvider()).toBe('openai');
  });

  test('配置中传入 apiKey 时不降级', () => {
    const client = new LLMClient({ provider: 'openai', apiKey: 'sk-test-key' });
    expect(client.isMockMode()).toBe(false);
  });

  test('保留自定义温度参数', () => {
    const client = new LLMClient({ provider: 'mock', temperature: 0.3 });
    const config = client.getConfig();
    expect(config.temperature).toBe(0.3);
  });

  test('保留自定义模型参数', () => {
    const client = new LLMClient({ provider: 'mock', model: 'gpt-4' });
    const config = client.getConfig();
    expect(config.model).toBe('gpt-4');
  });
});

// ============ Mock Generation Tests ============

describe('LLMClient - Mock 模式病例生成', () => {
  let client: LLMClient;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    client = new LLMClient({ provider: 'mock' });
  });

  test('mock generateCase 返回成功结果', async () => {
    const template = createMockTemplate();
    const result = await client.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.fromMock).toBe(true);
  });

  test('mock 返回的病例包含 fromMock 标记', async () => {
    const template = createMockTemplate();
    const result = await client.generateCase(template);

    expect(result.case).toBeDefined();
  });

  test('mock 返回的病例包含必填字段', async () => {
    const template = createMockTemplate();
    const result = await client.generateCase(template);

    expect(result.case).toBeDefined();
    expect(result.case!.id).toBeDefined();
    expect(result.case!.title).toBeDefined();
    expect(result.case!.chiefComplaint).toBeDefined();
    expect(result.case!.options.length).toBeGreaterThanOrEqual(3);
    expect(result.case!.correctOptionId).toBeDefined();
    expect(result.case!.explanation).toBeDefined();
  });

  test('mock 返回的病例难度与模板匹配', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.EXPERT });
    const result = await client.generateCase(template);

    expect(result.case).toBeDefined();
    expect(result.case!.difficulty).toBe(Difficulty.EXPERT);
  });

  test('mock 返回的病例标题包含模板主诉信息', async () => {
    const template = createMockTemplate({ chiefComplaint: '胸痛伴呼吸困难' });
    const result = await client.generateCase(template);

    expect(result.case).toBeDefined();
    expect(result.case!.title).toContain('胸痛伴呼吸困难');
  });

  test('TRAINEE 难度生成返回 case', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.TRAINEE });
    const result = await client.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
  });

  test('JUNIOR 难度生成返回 case', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.JUNIOR });
    const result = await client.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
  });

  test('SENIOR 难度生成返回 case', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.SENIOR });
    const result = await client.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
  });

  test('EXPERT 难度生成返回 case', async () => {
    const template = createMockTemplate({ difficulty: Difficulty.EXPERT });
    const result = await client.generateCase(template);

    expect(result.success).toBe(true);
    expect(result.case).toBeDefined();
  });
});

// ============ Batch Generation Tests ============

describe('LLMClient - 批量生成', () => {
  let client: LLMClient;

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    client = new LLMClient({ provider: 'mock' });
  });

  test('batchGenerate 返回结果数组', async () => {
    const templates = [
      createMockTemplate({ id: 't1', chiefComplaint: '头痛' }),
      createMockTemplate({ id: 't2', chiefComplaint: '腹痛' }),
      createMockTemplate({ id: 't3', chiefComplaint: '发热' }),
    ];

    const results = await client.batchGenerate(templates);

    expect(Array.isArray(results)).toBe(true);
    expect(results).toHaveLength(3);
  });

  test('批量生成每个结果都成功', async () => {
    const templates = [
      createMockTemplate({ id: 't1' }),
      createMockTemplate({ id: 't2' }),
    ];

    const results = await client.batchGenerate(templates);
    for (const result of results) {
      expect(result.success).toBe(true);
    }
  });

  test('批量生成每个结果都标记来自 mock', async () => {
    const templates = [
      createMockTemplate({ id: 't1' }),
      createMockTemplate({ id: 't2' }),
    ];

    const results = await client.batchGenerate(templates);
    for (const result of results) {
      expect(result.fromMock).toBe(true);
    }
  });
});

// ============ Fallback Tests ============

describe('LLMClient - 降级逻辑', () => {
  test('没有 API key 的 openai provider 自动降级为 mock 且能生成病例', async () => {
    delete process.env.OPENAI_API_KEY;
    const client = new LLMClient({ provider: 'openai' });

    expect(client.isMockMode()).toBe(true);
    expect(client.getProvider()).toBe('mock');

    const template = createMockTemplate();
    const result = await client.generateCase(template);
    expect(result.success).toBe(true);
    expect(result.fromMock).toBe(true);
  });

  test('没有 API key 的 anthropic provider 自动降级为 mock 且能生成病例', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const client = new LLMClient({ provider: 'anthropic' });

    expect(client.isMockMode()).toBe(true);

    const template = createMockTemplate();
    const result = await client.generateCase(template);
    expect(result.success).toBe(true);
    expect(result.fromMock).toBe(true);
  });

  test('API key 存在时 provider 保持且 API 失败时降级到 mock', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-key-placeholder';
    const client = new LLMClient({ provider: 'openai' });

    expect(client.isMockMode()).toBe(false);
    expect(client.getProvider()).toBe('openai');

    // Mock fetch to reject immediately (simulate network failure)
    const originalFetch = globalThis.fetch;
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('Network error'));

    try {
      const template = createMockTemplate();
      const result = await client.generateCase(template);
      expect(result.success).toBe(true);
      expect(result.case).toBeDefined();
      // Should fallback to mock despite having an API key
      expect(result.fromMock).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

// ============ Config Accessor Tests ============

describe('LLMClient - 访问器', () => {
  test('getConfig 返回不可变的配置副本', () => {
    const client = new LLMClient({ provider: 'mock', temperature: 0.5 });
    const config = client.getConfig();
    expect(config.temperature).toBe(0.5);
    expect(config.provider).toBe('mock');

    // Modify the returned config - should not affect internal state
    (config as any).temperature = 0.9;
    expect(client.getConfig().temperature).toBe(0.5);
  });

  test('isMockMode 在 mock 模式下返回 true', () => {
    const client = new LLMClient({ provider: 'mock' });
    expect(client.isMockMode()).toBe(true);
  });

  test('getProvider 返回当前 provider 名称', () => {
    const client = new LLMClient({ provider: 'mock' });
    expect(client.getProvider()).toBe('mock');
  });
});
