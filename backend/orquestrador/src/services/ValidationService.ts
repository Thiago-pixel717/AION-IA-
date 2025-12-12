import { z } from 'zod';
import { OrchestrationRequest } from '../models/types';

export class ValidationService {
  private requestSchema = z.object({
    sessionId: z.string().min(1),
    messages: z.array(z.object({
      role: z.enum(['user','assistant','system']),
      content: z.string().min(1),
      metadata: z.record(z.any()).optional()
    })).min(1),
    specialization: z.string().optional(),
    metadata: z.record(z.any()).optional()
  });

  validateRequest(data: any): OrchestrationRequest {
    const parsed = this.requestSchema.parse(data);
    return parsed as OrchestrationRequest;
  }

  ensureNonEmpty(text: string, field = 'text') {
    if (!text || !text.trim()) throw new Error(`${field} is empty`);
  }
}
