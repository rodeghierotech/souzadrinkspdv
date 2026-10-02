import { z } from "zod";

export const despesaSchema = z.object({ descricao: z.string().trim().min(1).max(200), categoria: z.string().trim().min(1).max(100), valorCentavos: z.number().int().positive().refine(Number.isSafeInteger), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
