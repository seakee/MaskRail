import type { RulePack } from '@maskrail/core'

const githubTokenExample = `ghp_${'a'.repeat(24)}`
const githubFineGrainedTokenExample = `github_pat_${'a'.repeat(24)}`

export const githubPack: RulePack = {
  id: 'github',
  name: 'GitHub',
  description: 'GitHub personal access tokens, fine-grained tokens, and OAuth tokens.',
  defaultEnabled: true,
  examples: [githubTokenExample, githubFineGrainedTokenExample],
  rules: [
    {
      id: 'github-token',
      name: 'GitHub Token',
      description: 'GitHub PAT, OAuth, user, server, or refresh token.',
      risk: 'high',
      category: 'credential',
      pattern: /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g,
      placeholder: 'GITHUB_TOKEN',
      priority: 80,
      preserve: 'none',
      examples: [githubTokenExample],
    },
  ],
}
