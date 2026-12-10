import { z } from 'zod';
import type { ConfigValue } from './models';

export const MAX_CONFIG_DEPTH = 10;
export const MAX_CONFIG_KEYS = 500;
export const MAX_CONFIG_LEAVES = 2000;

const configValueSchema: z.ZodType<ConfigValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(configValueSchema),
    z.record(z.string(), configValueSchema),
  ]),
);

/** Configuration is always a JSON object whose values may nest objects and arrays. */
export const configurationDataSchema = z
  .record(z.string(), configValueSchema)
  .superRefine((config, ctx) => {
    let leaves = 0;
    let keys = 0;

    const walk = (value: ConfigValue, depth: number, path: string) => {
      if (depth > MAX_CONFIG_DEPTH) {
        ctx.addIssue({
          code: 'custom',
          message: `Configuration nesting exceeds ${MAX_CONFIG_DEPTH} levels at "${path}"`,
        });
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, depth + 1, `${path}[${index}]`));
        return;
      }
      if (value !== null && typeof value === 'object') {
        for (const [key, child] of Object.entries(value)) {
          keys += 1;
          walk(child, depth + 1, path ? `${path}.${key}` : key);
        }
        return;
      }
      leaves += 1;
    };

    walk(config, 1, 'config');

    if (keys > MAX_CONFIG_KEYS) {
      ctx.addIssue({ code: 'custom', message: `Configuration has too many keys (max ${MAX_CONFIG_KEYS})` });
    }
    if (leaves > MAX_CONFIG_LEAVES) {
      ctx.addIssue({ code: 'custom', message: `Configuration has too many values (max ${MAX_CONFIG_LEAVES})` });
    }
  })
  .refine((config) => Object.keys(config).length > 0, 'config must contain at least one key');

export const createApplicationSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required').max(100),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const createSnapshotSchema = z
  .object({
    applicationId: z.string().trim().min(1, 'applicationId is required'),
    environment: z.string().trim().min(1, 'environment is required').max(64),
    config: configurationDataSchema,
  })
  .strict();

export const compareSnapshotsSchema = z
  .object({
    fromId: z.string().trim().min(1, 'fromId is required'),
    toId: z.string().trim().min(1, 'toId is required'),
  })
  .strict();
