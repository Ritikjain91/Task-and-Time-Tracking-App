import { env } from '../config/env';

export interface EnhancedTaskSuggestion {
  title: string;
  description: string;
  source: 'gemini' | 'openai' | 'smart-parser';
  rawInput: string;
}

const ROLE_EXPANSIONS: Record<string, string> = {
  designer: 'UI Designer',
  'ui designer': 'UI Designer',
  'ux designer': 'UX Designer',
  pm: 'Product Manager',
  'product manager': 'Product Manager',
  qa: 'QA Engineer',
  backend: 'Backend Engineer',
  frontend: 'Frontend Engineer',
  client: 'Client Stakeholder',
  devops: 'DevOps Engineer',
  manager: 'Engineering Manager'
};

function toTitleCase(text: string): string {
  const smallWords = new Set(['with', 'and', 'or', 'for', 'the', 'to', 'on', 'in', 'of', 'a', 'an']);
  return text
    .trim()
    .split(/\s+/)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && smallWords.has(lower)) {
        return lower;
      }
      if (/^[A-Z0-9]{2,5}$/.test(word)) {
        return word;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function expandRole(target: string): string {
  const cleaned = target.trim().toLowerCase();
  return ROLE_EXPANSIONS[cleaned] || toTitleCase(target);
}

export function smartParseNaturalLanguageTask(rawInput: string): EnhancedTaskSuggestion {
  const trimmed = rawInput.trim().replace(/[.!?]+$/, '');
  const lower = trimmed.toLowerCase();

  // Pattern 1: follow up with <person/role> [about <topic>]
  const followUpMatch = lower.match(/^follow\s*up\s+(?:with\s+)?(.+?)(?:\s+(?:about|on|regarding)\s+(.+))?$/);
  if (followUpMatch) {
    const person = expandRole(followUpMatch[1]);
    const topic = followUpMatch[2]?.trim();
    const isDesigner = /designer/i.test(person);
    return {
      rawInput,
      source: 'smart-parser',
      title: topic ? `Follow up with ${person} on ${toTitleCase(topic)}` : `Follow up with ${person}`,
      description: topic
        ? `Send a message to ${person} to confirm the latest status and next steps for ${topic}.`
        : isDesigner
          ? 'Send a Slack message to confirm wireframe and design asset delivery status.'
          : `Reach out to ${person} via message or email to confirm progress and unblock pending items.`
    };
  }

  // Pattern 2: fix / debug / resolve <subject>
  const fixMatch = lower.match(/^(?:fix|debug|resolve|patch)\s+(.+)$/);
  if (fixMatch) {
    const subject = toTitleCase(fixMatch[1]);
    return {
      rawInput,
      source: 'smart-parser',
      title: `Resolve ${subject}`,
      description: `Reproduce the ${fixMatch[1]} issue, identify the root cause, implement a fix, and verify with automated tests.`
    };
  }

  // Pattern 3: review / check <subject>
  const reviewMatch = lower.match(/^(?:review|check|audit)\s+(.+)$/);
  if (reviewMatch) {
    const subject = toTitleCase(reviewMatch[1]);
    return {
      rawInput,
      source: 'smart-parser',
      title: `Review ${subject}`,
      description: `Inspect ${reviewMatch[1]} for completeness, edge cases, and quality, and leave actionable feedback.`
    };
  }

  // Pattern 4: prepare / draft / write <subject>
  const writeMatch = lower.match(/^(?:prepare|draft|write|create|build|implement)\s+(.+)$/);
  if (writeMatch) {
    const verb = trimmed.split(/\s+/)[0];
    const cleanVerb = verb.charAt(0).toUpperCase() + verb.slice(1).toLowerCase();
    const subject = toTitleCase(writeMatch[1]);
    return {
      rawInput,
      source: 'smart-parser',
      title: `${cleanVerb} ${subject}`,
      description: `Outline requirements, complete the ${writeMatch[1]} deliverables, and verify readiness for review.`
    };
  }

  // Pattern 5: call / meet / sync with <person>
  const syncMatch = lower.match(/^(?:call|meet|sync(?:\s+up)?)\s+(?:with\s+)?(.+)$/);
  if (syncMatch) {
    const person = expandRole(syncMatch[1]);
    return {
      rawInput,
      source: 'smart-parser',
      title: `Sync with ${person}`,
      description: `Schedule and run a focused sync with ${person} to align on priorities, blockers, and action items.`
    };
  }

  // Pattern 6: deploy / release / ship <subject>
  const deployMatch = lower.match(/^(?:deploy|release|ship)\s+(.+)$/);
  if (deployMatch) {
    const subject = toTitleCase(deployMatch[1]);
    return {
      rawInput,
      source: 'smart-parser',
      title: `Deploy ${subject}`,
      description: `Verify environment variables, run pre-deployment checks, deploy ${deployMatch[1]}, and confirm health endpoints.`
    };
  }

  // Default intelligent structuring
  const title = toTitleCase(trimmed).slice(0, 120);
  return {
    rawInput,
    source: 'smart-parser',
    title,
    description: `Complete "${trimmed}" — break down key action items, track execution progress, and confirm completion.`
  };
}

function extractJsonPayload(text: string): { title?: string; description?: string } | null {
  try {
    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonText = fenced ? fenced[1].trim() : trimmed;
    const parsed = JSON.parse(jsonText) as { title?: unknown; description?: unknown };
    if (typeof parsed.title === 'string' && typeof parsed.description === 'string') {
      return {
        title: parsed.title.trim().slice(0, 200),
        description: parsed.description.trim().slice(0, 1000)
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function tryGeminiEnhance(rawInput: string): Promise<EnhancedTaskSuggestion | null> {
  if (!env.geminiApiKey) return null;

  const prompt = `Convert this informal task note into a clear professional task title (max 10 words) and a concise, actionable 1-2 sentence description.
Input: "${rawInput}"
Respond ONLY with valid JSON: {"title": "...", "description": "..."}`;

  const candidateModels = Array.from(
    new Set([
      env.geminiModel,
      'gemini-3.8-flash',
      'gemini-flash-latest',
      'gemini-flash-lite-latest'
    ])
  );

  for (const model of candidateModels) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: 'application/json'
          }
        })
      });
      if (!response.ok) continue;

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      const parsed = extractJsonPayload(rawText);
      if (!parsed?.title || !parsed?.description) continue;

      return {
        title: parsed.title,
        description: parsed.description,
        source: 'gemini',
        rawInput
      };
    } catch {
      continue;
    }
  }

  return null;
}

async function tryOpenAiEnhance(rawInput: string): Promise<EnhancedTaskSuggestion | null> {
  if (!env.openaiApiKey) return null;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openaiApiKey}`
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        model: env.openaiModel,
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You turn casual task notes into crisp, actionable work tasks. Reply ONLY with JSON {"title": string, "description": string}.'
          },
          {
            role: 'user',
            content: `Transform this note into a clearer title and structured 1-2 sentence description: "${rawInput}"`
          }
        ]
      })
    });
    if (!response.ok) return null;

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = data.choices?.[0]?.message?.content;
    if (!rawText) return null;

    const parsed = extractJsonPayload(rawText);
    if (!parsed?.title || !parsed?.description) return null;

    return {
      title: parsed.title,
      description: parsed.description,
      source: 'openai',
      rawInput
    };
  } catch {
    return null;
  }
}

export async function enhanceTaskInput(rawInput: string): Promise<EnhancedTaskSuggestion> {
  const geminiResult = await tryGeminiEnhance(rawInput);
  if (geminiResult) return geminiResult;

  const openAiResult = await tryOpenAiEnhance(rawInput);
  if (openAiResult) return openAiResult;

  return smartParseNaturalLanguageTask(rawInput);
}
