import { z } from 'zod';

export const OrchestrationRequestSchema = z.object({
  sessionId: z.string().min(1),
  messages: z.array(z.object({
    role: z.enum(['user','assistant','system']),
    content: z.string().min(1),
    metadata: z.record(z.any()).optional()
  })).min(1),
  specialization: z.string().optional(),
  metadata: z.record(z.any()).optional()
});
