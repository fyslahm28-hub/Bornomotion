/**
 * JSON generation with recovery.
 * If an agent returns truncated/invalid JSON, retry up to 3 times:
 * first with a compact-output instruction, then (when other providers
 * remain) on a different provider. Throws a structured
 * AgentExecutionError with errorCategory 'invalid_json' when all
 * attempts fail, so the UI reports the real cause instead of "network".
 */
import { executeAgentAIRequest, AgentExecutionError } from './providerManager.ts';
import type { UnifiedLLMRequest, UnifiedLLMResponse } from './providerManager.ts';
import { parseJsonLoose } from './jsonRepair.ts';

/**
 * Retry rules for truncated/invalid JSON. The old COMPACT text forced
 * "visualPrompt max 160 characters" and "keep every text field short" —
 * recovery then silently threw away visual detail, narration units and
 * scene mappings to fit the limit. Recovery must preserve production
 * information, not shrink the plan.
 */
export const RECOVERY_OUTPUT_RULES =
  '\n\nOUTPUT RULES (must follow): Return ONLY one compact JSON object, no markdown, no comments. Max 2 elements and max 2 sfx per scene. Never exceed the requested number of scenes. visualPrompt must be 250-500 characters: subject, action, environment, props, composition, shot size, camera movement, lighting, visual style, character appearance, expression, animation, layer relationships and continuity — never pad with filler words. NEVER drop any narration line, SRT cue, scene mapping, timing, skill assignment or character-continuity detail from the original request.';

const COMPACT = RECOVERY_OUTPUT_RULES;

export async function generateJsonWithRecovery<T>(
  req: UnifiedLLMRequest,
  validate?: (o: any) => string | null,
): Promise<{ parsed: T; res: UnifiedLLMResponse }> {
  const tried: string[] = [];
  let lastRes: UnifiedLLMResponse | undefined;
  let lastErr = '';
  for (let n = 0; n < 3; n++) {
    const base = {
      ...req,
      maxOutputTokens: 16000,
      prompt: n === 0 ? req.prompt : req.prompt + COMPACT,
    };
    let res: UnifiedLLMResponse;
    try {
      res = await executeAgentAIRequest({
        ...base,
        ...(n > 0 && tried.length ? { excludeProviderIds: tried } : {}),
      });
    } catch (e) {
      // অন্য কোনো প্রোভাইডার বাকি নেই হলে একই প্রোভাইডারে সংক্ষিপ্ত প্রম্পটে আবার চেষ্টা
      if (
        n > 0 &&
        e instanceof AgentExecutionError &&
        e.diagnostics.errorCategory === 'no_active_provider'
      ) {
        res = await executeAgentAIRequest(base);
      } else throw e;
    }
    lastRes = res;
    tried.push(res.providerId);
    try {
      const parsed = parseJsonLoose(res.text) as T;
      const bad = validate ? validate(parsed) : null;
      if (!bad) return { parsed, res };
      lastErr = bad;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  throw new AgentExecutionError(
    {
      agent: lastRes?.agentRole ?? 'orchestrator',
      agentName: lastRes?.agentName ?? 'Master Orchestrator Agent',
      providerId: lastRes?.providerId ?? 'none',
      providerName: lastRes?.providerName ?? 'Unresolved',
      modelId: lastRes?.modelId ?? 'none',
      errorCategory: 'invalid_json',
      message: 'এজেন্ট ৩ বার চেষ্টা করেও সম্পূর্ণ JSON দিতে পারেনি: ' + lastErr,
      failoverAttempted: new Set(tried).size > 1,
      compatibleProviderAvailable: true,
      compatibleProvidersCount: new Set(tried).size,
      attempts: lastRes?.attempts ?? [],
    },
    502,
  );
}
