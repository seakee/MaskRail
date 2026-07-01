import type { RulePack } from '@maskrail/core'

const openAiApiKeyExample = `sk-proj-${'a'.repeat(24)}`
const anthropicApiKeyExample = `sk-ant-api03-${'a'.repeat(24)}`
const openRouterApiKeyExample = `sk-or-v1-${'a'.repeat(24)}`

export const aiApiPack: RulePack = {
  id: 'ai-api',
  name: 'AI API',
  description: 'API keys for OpenAI-compatible providers and AI coding tools.',
  defaultEnabled: true,
  examples: [openAiApiKeyExample, anthropicApiKeyExample],
  rules: [
    {
      id: 'openai-api-key',
      name: 'OpenAI API Key',
      description: 'OpenAI or OpenAI-compatible sk key.',
      risk: 'high',
      category: 'credential',
      pattern: /\bsk-(?!(?:ant-|or-v1-))(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}\b/g,
      placeholder: 'OPENAI_API_KEY',
      priority: 80,
      preserve: 'structure',
      examples: [openAiApiKeyExample],
    },
    {
      id: 'anthropic-api-key',
      name: 'Anthropic / Claude API Key',
      description: 'Anthropic API key.',
      risk: 'high',
      category: 'credential',
      pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g,
      placeholder: 'ANTHROPIC_API_KEY',
      priority: 80,
      preserve: 'structure',
      examples: [anthropicApiKeyExample],
    },
    {
      id: 'openrouter-api-key',
      name: 'OpenRouter API Key',
      description: 'OpenRouter sk-or key.',
      risk: 'high',
      category: 'credential',
      pattern: /\bsk-or-v1-[A-Za-z0-9_-]{20,}\b/g,
      placeholder: 'OPENROUTER_API_KEY',
      priority: 80,
      preserve: 'none',
      examples: [openRouterApiKeyExample],
    },
    {
      id: 'gemini-api-key',
      name: 'Gemini API Key',
      description: 'Google Gemini API key pattern.',
      risk: 'high',
      category: 'credential',
      pattern: /\bAIza[0-9A-Za-z_-]{30,}\b/g,
      placeholder: 'GEMINI_API_KEY',
      priority: 80,
      preserve: 'none',
      examples: ['AIzaSyAabc1234567890abc1234567890abc12'],
    },
  ],
}
