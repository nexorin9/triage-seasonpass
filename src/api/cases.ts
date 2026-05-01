import { Router, Request, Response } from 'express';
import { Case, Difficulty, ApiResponse } from '../types';
import { getAllCases } from '../data/cases';

const router = Router();

// In-memory mutable case store (seeded from the static case library)
let store: Case[] = [...getAllCases()];
let nextAutoId = 10000;

/** Reset the store to its initial state (useful for testing) */
export function getCaseStore(): Case[] { return store; }

export function resetCasesStore(): void {
  store = [...getAllCases()];
  nextAutoId = 10000;
}

/** Generate a simple auto-increment ID for new cases */
function generateNewId(): string {
  return `case-auto-${nextAutoId++}`;
}

/** Check whether the request carries the admin marker */
function isAdminRequest(req: Request): boolean {
  if (process.env.ADMIN_KEY && req.headers['x-admin-key'] === process.env.ADMIN_KEY) {
    return true;
  }
  return req.query.admin === 'true';
}

/**
 * Strip correct-answer fields for non-admin consumers.
 * Returns a partial Case without correctOptionId.
 */
function toPublicView(caseItem: Case) {
  const { correctOptionId, ...rest } = caseItem;
  return rest;
}

// ── GET /api/cases ───────────────────────────────────────────────────────
router.get('/', (req: Request, res: Response) => {
  try {
    let result = [...store];
    const { difficulty, limit } = req.query;

    // Filter by difficulty
    if (difficulty) {
      const diff = (difficulty as string).toUpperCase();
      if (Object.values(Difficulty).includes(diff as Difficulty)) {
        result = result.filter((c) => c.difficulty === diff);
      } else {
        res.status(400).json({
          success: false,
          error: `Invalid difficulty. Must be one of: ${Object.values(Difficulty).join(', ')}`,
        } satisfies ApiResponse);
        return;
      }
    }

    // Limit results
    const limitNum = limit ? parseInt(limit as string, 10) : 0;
    if (limitNum > 0) {
      result = result.slice(0, limitNum);
    }

    res.json({
      success: true,
      data: isAdminRequest(req) ? result : result.map(toPublicView),
      total: result.length,
      // Keep total unfiltered count so client knows about hidden cases
      totalAvailable: store.length,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ── GET /api/cases/:id ───────────────────────────────────────────────────
router.get('/:id', (req: Request, res: Response) => {
  try {
    const caseItem = store.find((c) => c.id === req.params.id);
    if (!caseItem) {
      res.status(404).json({
        success: false,
        error: `Case with id "${req.params.id}" not found`,
      } satisfies ApiResponse);
      return;
    }

    res.json({
      success: true,
      data: isAdminRequest(req) ? caseItem : toPublicView(caseItem),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ── POST /api/cases ──────────────────────────────────────────────────────
router.post('/', (req: Request, res: Response) => {
  try {
    // Simple admin guard
    if (!isAdminRequest(req)) {
      res.status(403).json({
        success: false,
        error: 'Admin access required. Set x-admin-key header or ?admin=true.',
      } satisfies ApiResponse);
      return;
    }

    const body = req.body;

    // ── Required field validation ──
    const requiredFields = [
      'title', 'description', 'chiefComplaint',
      'difficulty', 'triageLevel', 'options', 'correctOptionId',
    ] as const;
    const missing = requiredFields.filter((f) => !body[f]);
    if (missing.length > 0) {
      res.status(400).json({
        success: false,
        error: `Missing required fields: ${missing.join(', ')}`,
      } satisfies ApiResponse);
      return;
    }

    // ── Enum validation ──
    if (!Object.values(Difficulty).includes(body.difficulty)) {
      res.status(400).json({
        success: false,
        error: `Invalid difficulty "${body.difficulty}". Must be one of: ${Object.values(Difficulty).join(', ')}`,
      } satisfies ApiResponse);
      return;
    }

    // ── Options validation ──
    if (!Array.isArray(body.options) || body.options.length < 2) {
      res.status(400).json({
        success: false,
        error: 'At least 2 options are required',
      } satisfies ApiResponse);
      return;
    }

    const validOptionIds = body.options.map((o: { id: string }) => o.id);
    if (!validOptionIds.includes(body.correctOptionId)) {
      res.status(400).json({
        success: false,
        error: 'correctOptionId must match one of the option IDs',
      } satisfies ApiResponse);
      return;
    }

    const newCase: Case = {
      id: body.id || generateNewId(),
      title: body.title,
      description: body.description,
      chiefComplaint: body.chiefComplaint,
      vitals: body.vitals ?? {},
      medicalHistory: body.medicalHistory ?? undefined,
      difficulty: body.difficulty,
      triageLevel: body.triageLevel,
      options: body.options,
      correctOptionId: body.correctOptionId,
      explanation: body.explanation ?? '',
      tags: body.tags ?? [],
      timeLimit: body.timeLimit ?? 120,
      createdAt: new Date(),
    };

    store.push(newCase);

    res.status(201).json({
      success: true,
      data: newCase,
      message: 'Case created successfully',
    } satisfies ApiResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ── PUT /api/cases/:id ───────────────────────────────────────────────────
router.put('/:id', (req: Request, res: Response) => {
  try {
    if (!isAdminRequest(req)) {
      res.status(403).json({
        success: false,
        error: 'Admin access required. Set x-admin-key header or ?admin=true.',
      } satisfies ApiResponse);
      return;
    }

    const index = store.findIndex((c) => c.id === req.params.id);
    if (index === -1) {
      res.status(404).json({
        success: false,
        error: `Case with id "${req.params.id}" not found`,
      } satisfies ApiResponse);
      return;
    }

    const body = req.body;
    const existing = store[index];

    // ── Partial update - only overwrite provided fields ──
    const updated: Case = {
      ...existing,
      title: body.title ?? existing.title,
      description: body.description ?? existing.description,
      chiefComplaint: body.chiefComplaint ?? existing.chiefComplaint,
      vitals: body.vitals ?? existing.vitals,
      medicalHistory: body.medicalHistory !== undefined ? body.medicalHistory : existing.medicalHistory,
      difficulty: body.difficulty ?? existing.difficulty,
      triageLevel: body.triageLevel ?? existing.triageLevel,
      options: body.options ?? existing.options,
      correctOptionId: body.correctOptionId ?? existing.correctOptionId,
      explanation: body.explanation ?? existing.explanation,
      tags: body.tags ?? existing.tags,
      timeLimit: body.timeLimit ?? existing.timeLimit,
    };

    // ── Validate if options or correctOptionId changed ──
    if (body.options && body.correctOptionId) {
      if (!Array.isArray(body.options) || body.options.length < 2) {
        res.status(400).json({
          success: false,
          error: 'At least 2 options are required',
        } satisfies ApiResponse);
        return;
      }
      const validIds = body.options.map((o: { id: string }) => o.id);
      if (!validIds.includes(body.correctOptionId)) {
        res.status(400).json({
          success: false,
          error: 'correctOptionId must match one of the option IDs',
        } satisfies ApiResponse);
        return;
      }
    }

    // Validate if difficulty changed
    if (body.difficulty && !Object.values(Difficulty).includes(body.difficulty)) {
      res.status(400).json({
        success: false,
        error: `Invalid difficulty "${body.difficulty}". Must be one of: ${Object.values(Difficulty).join(', ')}`,
      } satisfies ApiResponse);
      return;
    }

    store[index] = updated;

    res.json({
      success: true,
      data: updated,
      message: 'Case updated successfully',
    } satisfies ApiResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

// ── DELETE /api/cases/:id ────────────────────────────────────────────────
router.delete('/:id', (req: Request, res: Response) => {
  try {
    if (!isAdminRequest(req)) {
      res.status(403).json({
        success: false,
        error: 'Admin access required. Set x-admin-key header or ?admin=true.',
      } satisfies ApiResponse);
      return;
    }

    const index = store.findIndex((c) => c.id === req.params.id);
    if (index === -1) {
      res.status(404).json({
        success: false,
        error: `Case with id "${req.params.id}" not found`,
      } satisfies ApiResponse);
      return;
    }

    const removed = store.splice(index, 1)[0];
    res.json({
      success: true,
      data: { id: removed.id },
      message: 'Case deleted successfully',
    } satisfies ApiResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: process.env.NODE_ENV === 'development' ? message : undefined,
    } satisfies ApiResponse);
  }
});

export default router;
