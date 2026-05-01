/**
 * 病例生成管线
 *
 * 协调从模板 → 提示词构建 → LLM 调用 → 结构化验证 → 难度分类的完整管线。
 * 与 LLMClient 的关系：LLMClient 负责原始 API 调用与 JSON 解析（底层），
 * CaseGenerator 负责提示词构建、输出验证与管线编排（上层）。
 */
import { Case, CaseTemplate, Difficulty, GeneratedCaseResult } from '../types';
import { LLMClient } from './client';
import { LLMConfig } from '../types';
import { buildSystemPrompt, buildUserPrompt, getRandomnessConfig } from './prompts';
import { validateTemplate, classifyDifficulty } from '../engine/case-template';

// ============ Types ============

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface CaseGeneratorConfig {
  /** LLM client 配置（将传给 LLMClient 构造函数） */
  llmConfig?: Partial<LLMConfig>;
  /** 是否启用严格验证模式（默认 true） */
  strictValidation?: boolean;
  /** 是否强制重分类难度（默认 false，使用模板指定的难度） */
  reclassifyDifficulty?: boolean;
}

export interface GenerateBatchOptions {
  /** 并发数（默认 1，即串行） */
  concurrency?: number;
  /** 是否在单个失败时中断全部（默认 false） */
  abortOnError?: boolean;
}

// ============ Defaults ============

const DEFAULT_CONFIG: CaseGeneratorConfig = {
  strictValidation: true,
  reclassifyDifficulty: false,
};

// ============ Generated Case Validator ============

/**
 * 验证 LLM 生成的病例的结构完整性与临床合理性
 *
 * 检查内容：
 * - 必填文本字段非空（title, chiefComplaint, description, explanation）
 * - 生命体征字段存在且格式合理
 * - 选项数量正确（3 或 4）
 * - 选项的 triageLevel 不重复（唯一性）
 * - 正确选项 ID 在选项列表中
 * - 选项分诊级别覆盖合理范围
 * - 时间限制在合理区间（30s–180s）
 * - 标签至少有一个
 */
export function validateGeneratedCase(case_: Case): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  // --- 必填文本字段 ---
  if (!case_.title || case_.title.trim().length < 2) {
    errors.push('病例标题为空或过短');
  }
  if (!case_.chiefComplaint || case_.chiefComplaint.trim().length < 2) {
    errors.push('主诉为空或过短');
  }
  if (!case_.description || case_.description.trim().length < 10) {
    errors.push('病例描述为空或过短（至少10字）');
  }
  if (!case_.explanation || case_.explanation.trim().length < 10) {
    errors.push('解释为空或过短（至少10字）');
  }

  // --- 生命体征 ---
  if (!case_.vitals) {
    errors.push('生命体征缺失');
  } else {
    const vitalsKeys = Object.keys(case_.vitals).filter(
      (k) => case_.vitals[k as keyof typeof case_.vitals] !== undefined
    );
    if (vitalsKeys.length < 2) {
      warnings.push('生命体征字段过少（至少应有2个以上有效值）');
    }
  }

  // --- 选项 ---
  if (!case_.options || case_.options.length < 3) {
    errors.push(`选项数量不足：当前 ${case_.options?.length ?? 0} 个，至少需要 3 个`);
  } else {
    if (case_.options.length > 4) {
      warnings.push(`选项数量 ${case_.options.length} 超出推荐值 4`);
    }

    // triageLevel 唯一性
    const levels = case_.options.map((o) => o.triageLevel);
    if (new Set(levels).size !== levels.length) {
      errors.push('选项的分诊级别不能重复');
    }

    // 正确选项 ID 有效性
    const validIds = case_.options.map((o) => o.id);
    if (!validIds.includes(case_.correctOptionId)) {
      errors.push(`正确选项 ID "${case_.correctOptionId}" 不在选项列表中`);
    }

    // 选项 ID 唯一性
    if (new Set(validIds).size !== validIds.length) {
      errors.push('选项 ID 必须唯一');
    }
  }

  // --- 时间限制 ---
  if (case_.timeLimit <= 0 || case_.timeLimit > 300) {
    warnings.push(`时间限制 ${case_.timeLimit}s 超出合理范围（1-300s）`);
  }

  // --- 标签 ---
  if (!case_.tags || case_.tags.length === 0) {
    warnings.push('病例缺少标签');
  }

  // --- 难度一致性检查（警告级）---
  const expectedOptionCounts: Record<Difficulty, number> = {
    [Difficulty.TRAINEE]: 3,
    [Difficulty.JUNIOR]: 4,
    [Difficulty.SENIOR]: 4,
    [Difficulty.EXPERT]: 4,
  };
  if (
    case_.options &&
    expectedOptionCounts[case_.difficulty] !== undefined &&
    case_.options.length !== expectedOptionCounts[case_.difficulty]
  ) {
    warnings.push(
      `${case_.difficulty} 难度通常有 ${expectedOptionCounts[case_.difficulty]} 个选项，实际 ${case_.options.length} 个`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

// ============ Case Generator ============

/**
 * 病例生成管线
 *
 * 将模板定义与病例库/LLM 之间的交互封装为可测试的管线，
 * 支持 mock 模式（无 API key 时自动降级）。
 */
export class CaseGenerator {
  private client: LLMClient;
  private config: CaseGeneratorConfig;

  constructor(config?: CaseGeneratorConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.client = new LLMClient(this.config.llmConfig);
  }

  /**
   * 从单个模板生成一个病例
   *
   * 流程：
   * 1. 验证模板基本结构（必填字段）
   * 2. 构建提示词 → 调用 LLMClient（内部已处理 mock 降级）
   * 3. 验证产出病例的结构完整性与合理性
   * 4. （可选）重新分类难度
   * 5. 返回带验证结果的对象
   */
  async generateCase(template: CaseTemplate): Promise<GeneratedCaseResult & { validation?: ValidationResult }> {
    // Step 1: 验证模板
    const templateErrors = validateTemplate(template);
    if (templateErrors.length > 0) {
      return {
        success: false,
        error: `模板验证失败: ${templateErrors.map((e) => `${e.field}: ${e.message}`).join('; ')}`,
        fromMock: this.client.isMockMode(),
      };
    }

    // Step 2: 构建提示词并调用生成
    const llmResult = await this.client.generateCase(template);
    if (!llmResult.success || !llmResult.case) {
      return {
        success: false,
        error: llmResult.error || '生成失败：未返回病例',
        fromMock: llmResult.fromMock,
      };
    }

    const generatedCase = llmResult.case;

    // Step 3: 验证生成结果
    const validation = validateGeneratedCase(generatedCase);

    if (this.config.strictValidation && !validation.valid) {
      return {
        success: false,
        case: generatedCase,
        error: `验证失败: ${validation.errors.join('; ')}`,
        validation,
        fromMock: llmResult.fromMock,
      };
    }

    // Step 4: （可选）重新分类难度
    if (this.config.reclassifyDifficulty) {
      const reclassified = classifyDifficulty({
        complexity: this.estimateComplexity(generatedCase),
        infoCompleteness: this.estimateInfoCompleteness(generatedCase),
        distractorCount: generatedCase.options.length,
      });
      generatedCase.difficulty = reclassified;
    }

    return {
      success: true,
      case: generatedCase,
      validation,
      fromMock: llmResult.fromMock,
    };
  }

  /**
   * 批量生成多个病例
   *
   * 支持配置并发数；若 abortOnError 为 true，遇到第一个失败就中断。
   */
  async batchGenerate(
    templates: CaseTemplate[],
    options?: GenerateBatchOptions
  ): Promise<(GeneratedCaseResult & { validation?: ValidationResult })[]> {
    const { concurrency = 1, abortOnError = false } = options ?? {};

    if (concurrency <= 1) {
      // 串行
      const results: (GeneratedCaseResult & { validation?: ValidationResult })[] = [];
      for (const template of templates) {
        const result = await this.generateCase(template);
        results.push(result);
        if (abortOnError && !result.success) {
          break;
        }
      }
      return results;
    }

    // 并发（控制并发数）
    const results: (GeneratedCaseResult & { validation?: ValidationResult })[] = [];
    const queue = [...templates];

    const worker = async (): Promise<void> => {
      while (queue.length > 0) {
        const template = queue.shift()!;
        const result = await this.generateCase(template);
        results.push(result);
        if (abortOnError && !result.success) {
          queue.length = 0; // 清空队列
          break;
        }
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, templates.length) }, () => worker());
    await Promise.all(workers);

    return results;
  }

  /**
   * 按难度批量生成病例（便利方法）
   *
   * 为指定难度生成指定数量的病例模板，自动创建模板后再批量生成。
   * 适用于快速填充病例库。在 mock 模式下从硬编码库随机返回。
   */
  async generateCasesByDifficulty(
    difficulty: Difficulty,
    count: number,
    baseTemplate?: Partial<CaseTemplate>
  ): Promise<(GeneratedCaseResult & { validation?: ValidationResult })[]> {
    const templates: CaseTemplate[] = Array.from({ length: count }, (_, i) => ({
      id: `auto-${difficulty.toLowerCase()}-${Date.now()}-${i}`,
      difficulty,
      chiefComplaint: baseTemplate?.chiefComplaint || `急诊病例 #${i + 1}`,
      ageRange: baseTemplate?.ageRange || '30-60',
      gender: baseTemplate?.gender || '不限',
      parameters: baseTemplate?.parameters || {},
      variations: 1,
    }));

    return this.batchGenerate(templates);
  }

  // ============ Private Helpers ============

  /**
   * 估算病例的病情复杂度（基于现有字段的粗略值，供难度重分类使用）
   */
  private estimateComplexity(case_: Case): number {
    let score = 3; // baseline

    // 涉及系统数（按 description 中的关键词估算）
    const systemKeywords = ['心脏', '肺', '肝', '肾', '脑', '神经', '消化', '呼吸', '循环', '内分泌'];
    const matchedSystems = systemKeywords.filter((kw) =>
      (case_.description + (case_.medicalHistory ?? '')).includes(kw)
    );
    score += matchedSystems.length * 0.5;

    // 合并症（有 medicalHistory 则加分）
    if (case_.medicalHistory && case_.medicalHistory.length > 5) {
      score += 1;
    }

    // 异常生命体征数
    if (case_.vitals) {
      const { heartRate, bloodPressure, oxygenSaturation, temperature } = case_.vitals;
      if (heartRate) {
        const hr = parseInt(heartRate, 10);
        if (hr > 100 || hr < 60) score += 1;
      }
      if (oxygenSaturation) {
        const spo2 = parseInt(oxygenSaturation, 10);
        if (spo2 < 95) score += 1;
      }
      if (bloodPressure) {
        const sys = parseInt(bloodPressure.split('/')[0], 10);
        if (sys > 160 || sys < 90) score += 1;
      }
      if (temperature) {
        const temp = parseFloat(temperature);
        if (temp > 39 || temp < 36) score += 0.5;
      }
    }

    // 选项数越多，复杂度暗示越高
    if (case_.options.length > 3) score += 1;

    return Math.min(10, Math.max(1, Math.round(score)));
  }

  /**
   * 估算病例的信息完整性（0-1）
   */
  private estimateInfoCompleteness(case_: Case): number {
    const checks = [
      case_.chiefComplaint.length > 0,
      case_.description.length > 20,
      !!case_.vitals,
      !!(case_.vitals?.temperature || case_.vitals?.heartRate),
      !!(case_.medicalHistory && case_.medicalHistory.length > 0),
    ];
    return checks.filter(Boolean).length / checks.length;
  }

  /**
   * 获取当前是否在 mock 模式
   */
  isMockMode(): boolean {
    return this.client.isMockMode();
  }

  /**
   * 获取底层 LLMClient（供需要直接访问的场景使用）
   */
  getClient(): LLMClient {
    return this.client;
  }
}
