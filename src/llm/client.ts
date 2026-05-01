import { LLMConfig, GeneratedCaseResult, Case, CaseTemplate, Difficulty, TriageLevel, CaseOption } from '../types';
import { getRandomCases } from '../data/cases';

// ============ Default Configuration ============

const DEFAULT_CONFIG: LLMConfig = {
  provider: 'mock',
  temperature: 0.7,
  maxTokens: 1024,
};

/** Retry configuration for API calls */
const MAX_RETRIES = 1;
const RETRY_BASE_DELAY_MS = 1000;
const REQUEST_TIMEOUT_MS = 10000;

// ============ Prompt Templates ============

/**
 * System prompt for triage case generation
 */
const SYSTEM_PROMPT = `你是一位急诊分诊教学专家。你的任务是生成符合中国急诊四色分诊标准的训练病例。

输出格式要求（严格 JSON）：
{
  "title": "病例标题",
  "chiefComplaint": "主诉",
  "description": "详细场景描述",
  "vitals": {
    "temperature": "体温（℃）",
    "heartRate": "心率（次/分）",
    "bloodPressure": "血压（mmHg）",
    "respiratoryRate": "呼吸频率（次/分）",
    "oxygenSaturation": "血氧饱和度（%）",
    "consciousness": "神志"
  },
  "medicalHistory": "病史",
  "triageLevel": "I/II/III/IV",
  "options": [
    { "label": "Ⅰ级（濒危）", "triageLevel": "I", "description": "需立即抢救" },
    { "label": "Ⅱ级（危急）", "triageLevel": "II", "description": "10分钟内处理" },
    { "label": "Ⅲ级（急症）", "triageLevel": "III", "description": "30分钟内处理" },
    { "label": "Ⅳ级（非急症）", "triageLevel": "IV", "description": "可等候" }
  ],
  "correctOptionIndex": 0,
  "explanation": "详细解释为什么是此分诊级别",
  "tags": ["标签1", "标签2"]
}

注意事项：
- 病例必须符合中国急诊分诊标准
- 选项必须包含4个分诊级别（I/II/III/IV）
- correctOptionIndex 指向 options 数组中正确答案的索引（0-based）
- 生命体征应完整、合理
- 解释要详细，说明临床推理过程
- 加入适当的干扰项和混淆信息`;

// ============ LLMClient ============

/**
 * LLM 客户端
 * 支持 OpenAI / Anthropic API 和 mock 模式
 * 无 API key 时自动启用 mock 模式
 * API 调用失败时自动降级到 mock
 */
export class LLMClient {
  private config: LLMConfig;

  constructor(config?: Partial<LLMConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };

    // Auto-detect: if no API key configured, switch to mock
    if (this.config.provider !== 'mock') {
      const envKey = this.resolveApiKey();
      if (!envKey) {
        this.config.provider = 'mock';
      }
    }
  }

  /**
   * 从环境变量或配置中读取 API key
   */
  private resolveApiKey(): string | undefined {
    if (this.config.apiKey) return this.config.apiKey;

    if (this.config.provider === 'openai') {
      return process.env.OPENAI_API_KEY;
    }
    if (this.config.provider === 'anthropic') {
      return process.env.ANTHROPIC_API_KEY;
    }
    return undefined;
  }

  /**
   * 根据模板生成一个病例
   * 优先调用 LLM API，失败则降级到 mock
   */
  async generateCase(template: CaseTemplate): Promise<GeneratedCaseResult> {
    if (this.config.provider !== 'mock') {
      try {
        const result = await this.callWithRetry(() => this.callLLM(template));
        if (result.success) return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[LLM] API call failed (${this.config.provider}), falling back to mock: ${message}`);
      }
    }

    return this.mockGenerate(template);
  }

  /**
   * 批量生成多个病例
   */
  async batchGenerate(templates: CaseTemplate[]): Promise<GeneratedCaseResult[]> {
    const results: GeneratedCaseResult[] = [];
    for (const template of templates) {
      const result = await this.generateCase(template);
      results.push(result);
    }
    return results;
  }

  // ============ Retry Logic ============

  /**
   * 带重试的 API 调用
   * 使用指数退避策略
   */
  private async callWithRetry<T>(fn: () => Promise<T>, retries = MAX_RETRIES): Promise<T> {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        if (attempt < retries) {
          const delay = RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
          console.warn(`[LLM] Retry ${attempt + 1}/${retries} after ${delay}ms`);
          await new Promise((resolve) => setTimeout(resolve, delay));
        } else {
          throw err;
        }
      }
    }
    throw new Error('Unreachable');
  }

  // ============ Mock Mode ============

  /**
   * Mock 模式：从硬编码病例库中随机返回匹配的病例
   */
  private mockGenerate(template: CaseTemplate): GeneratedCaseResult {
    const cases = getRandomCases(1, template.difficulty);
    if (cases.length > 0) {
      const matchedCase = cases[0];
      return {
        success: true,
        case: {
          ...matchedCase,
          // Override with template info to simulate generated case
          title: `${matchedCase.title}（${template.chiefComplaint}）`,
        },
        fromMock: true,
      };
    }

    return {
      success: false,
      error: `No matching cases in mock library for difficulty: ${template.difficulty}`,
      fromMock: true,
    };
  }

  // ============ API Calls ============

  /**
   * 带超时的 fetch 请求
   */
  private async fetchWithTimeout(url: string, options: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      return response;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 调用 LLM API 生成病例
   * 根据 provider 分发到具体实现
   */
  private async callLLM(template: CaseTemplate): Promise<GeneratedCaseResult> {
    const apiKey = this.resolveApiKey();
    if (!apiKey) {
      throw new Error(`API key not configured for ${this.config.provider}`);
    }

    if (this.config.provider === 'openai') {
      return this.callOpenAI(template, apiKey);
    }
    if (this.config.provider === 'anthropic') {
      return this.callAnthropic(template, apiKey);
    }

    throw new Error(`Unknown provider: ${this.config.provider}`);
  }

  /**
   * 调用 OpenAI Chat Completions API
   */
  private async callOpenAI(template: CaseTemplate, apiKey: string): Promise<GeneratedCaseResult> {
    const userMessage = `请生成一个难度等级为"${template.difficulty}"的急诊分诊训练病例。
- 主诉/场景：${template.chiefComplaint}
- 年龄范围：${template.ageRange}
- 性别：${template.gender}
- 其他参数：${JSON.stringify(template.parameters)}`;

    const response = await this.fetchWithTimeout('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
        temperature: this.config.temperature ?? 0.7,
        max_tokens: this.config.maxTokens ?? 1536,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`OpenAI API ${response.status}: ${errBody || response.statusText}`);
    }

    const data = await response.json() as {
      choices: Array<{ message: { content: string } }>;
    };

    if (!data.choices?.[0]?.message?.content) {
      throw new Error('OpenAI returned empty response');
    }

    return this.parseLLMResponse(data.choices[0].message.content, template);
  }

  /**
   * 调用 Anthropic Messages API
   */
  private async callAnthropic(template: CaseTemplate, apiKey: string): Promise<GeneratedCaseResult> {
    const userMessage = `请生成一个难度等级为"${template.difficulty}"的急诊分诊训练病例。
- 主诉/场景：${template.chiefComplaint}
- 年龄范围：${template.ageRange}
- 性别：${template.gender}
- 其他参数：${JSON.stringify(template.parameters)}`;

    const response = await this.fetchWithTimeout('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.config.model || 'claude-sonnet-4-20250514',
        messages: [{ role: 'user', content: userMessage }],
        system: SYSTEM_PROMPT,
        temperature: this.config.temperature ?? 0.7,
        max_tokens: this.config.maxTokens ?? 1536,
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Anthropic API ${response.status}: ${errBody || response.statusText}`);
    }

    const data = await response.json() as {
      content: Array<{ type: string; text: string }>;
    };

    const textContent = data.content?.find((c) => c.type === 'text')?.text;
    if (!textContent) {
      throw new Error('Anthropic returned empty response');
    }

    return this.parseLLMResponse(textContent, template);
  }

  // ============ Response Parsing ============

  /**
   * 解析 LLM 返回的 JSON 文本为 Case
   */
  private parseLLMResponse(jsonText: string, template: CaseTemplate): GeneratedCaseResult {
    try {
      const parsed = JSON.parse(jsonText);

      // Validate required fields
      if (!parsed.title || !parsed.chiefComplaint || !parsed.description || !parsed.explanation) {
        throw new Error('LLM response missing required fields');
      }

      const options: CaseOption[] = (parsed.options || []).map((opt: Record<string, string>, i: number) => ({
        id: `opt-${i}`,
        label: opt.label || `Level ${opt.triageLevel}`,
        triageLevel: opt.triageLevel as TriageLevel,
        description: opt.description || '',
      }));

      const correctIndex = parsed.correctOptionIndex ?? 0;
      const correctOption = options[correctIndex];

      if (!correctOption) {
        throw new Error(`Invalid correctOptionIndex: ${correctIndex}`);
      }

      const generatedCase: Case = {
        id: `llm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: parsed.title,
        description: parsed.description,
        chiefComplaint: parsed.chiefComplaint,
        vitals: {
          temperature: parsed.vitals?.temperature,
          heartRate: parsed.vitals?.heartRate,
          bloodPressure: parsed.vitals?.bloodPressure,
          respiratoryRate: parsed.vitals?.respiratoryRate,
          oxygenSaturation: parsed.vitals?.oxygenSaturation,
          consciousness: parsed.vitals?.consciousness,
        },
        medicalHistory: parsed.medicalHistory,
        difficulty: template.difficulty,
        triageLevel: correctOption.triageLevel,
        options,
        correctOptionId: correctOption.id,
        explanation: parsed.explanation,
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        timeLimit: template.difficulty === Difficulty.TRAINEE ? 120
          : template.difficulty === Difficulty.JUNIOR ? 90
          : template.difficulty === Difficulty.SENIOR ? 60 : 45,
        createdAt: new Date(),
      };

      return { success: true, case: generatedCase, fromMock: false };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(`Failed to parse LLM response: ${message}`);
    }
  }

  // ============ Accessors ============

  /**
   * 获取当前使用的 provider
   */
  getProvider(): string {
    return this.config.provider;
  }

  /**
   * 是否处于 mock 模式
   */
  isMockMode(): boolean {
    return this.config.provider === 'mock';
  }

  /**
   * 获取当前配置（用于调试/展示）
   */
  getConfig(): LLMConfig {
    return { ...this.config };
  }
}
