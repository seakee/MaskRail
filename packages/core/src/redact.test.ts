import { describe, expect, it } from 'vitest'
import { redactText, scanText, type Finding, type RedactionRule } from './index.js'

const tokenRule: RedactionRule = {
  id: 'token',
  name: 'Token',
  description: 'Test token',
  risk: 'high',
  category: 'credential',
  pattern: /token_[A-Za-z0-9]+/g,
  placeholder: 'TOKEN',
}

const assignmentRule: RedactionRule = {
  id: 'assignment',
  name: 'Assignment',
  description: 'Test assignment',
  risk: 'high',
  category: 'credential',
  pattern: /secret=[A-Za-z0-9]+/g,
  placeholder: 'SECRET',
  replace: (value, index) => value.replace(/=.*/, `=[SECRET_${index}]`),
}

function scan(input: string, rules = [tokenRule]) {
  return scanText(input, rules)
}

describe('redaction core', () => {
  it('scans matching rules and creates stable placeholders', () => {
    const findings = scan('a token_abc b token_abc')

    expect(findings).toHaveLength(2)
    expect(findings[0]?.replacement).toBe('[REDACTED_TOKEN_1]')
    expect(findings[1]?.replacement).toBe('[REDACTED_TOKEN_1]')
  })

  it('uses rule replacement callbacks without knowing rule-specific ids', () => {
    const findings = scan('secret=abc123', [assignmentRule])

    expect(findings[0]?.replacement).toBe('secret=[SECRET_1]')
    expect(redactText('secret=abc123', findings).output).toBe('secret=[SECRET_1]')
  })

  it('does not replace disabled findings', () => {
    const input = 'token_abc'
    const findings = scan(input).map((finding) => ({ ...finding, enabled: false }))

    expect(redactText(input, findings).output).toBe(input)
  })

  it('resolves overlapping findings before applying replacements', () => {
    const input = 'token_abcdef'
    const findings = scanText(input, [
      tokenRule,
      {
        id: 'short-token',
        name: 'Short Token',
        description: 'Lower priority overlap',
        risk: 'medium',
        category: 'credential',
        pattern: /token_abc/g,
        placeholder: 'SHORT_TOKEN',
      },
    ])

    expect(findings).toHaveLength(1)
    expect(findings[0]?.ruleId).toBe('token')
    expect(redactText(input, findings).output).toBe('[REDACTED_TOKEN_1]')
  })

  it('keeps repeated custom finding replacements consistent', () => {
    const input = 'abc abc'
    const findings: Finding[] = [
      {
        id: 'one',
        ruleId: 'test',
        ruleName: 'Test',
        category: 'test',
        risk: 'high',
        start: 0,
        end: 3,
        value: 'abc',
        maskedPreview: 'a*c',
        replacement: '[TOKEN_1]',
        enabled: true,
      },
      {
        id: 'two',
        ruleId: 'test',
        ruleName: 'Test',
        category: 'test',
        risk: 'high',
        start: 4,
        end: 7,
        value: 'abc',
        maskedPreview: 'a*c',
        replacement: '[TOKEN_1]',
        enabled: true,
      },
    ]

    expect(redactText(input, findings).output).toBe('[TOKEN_1] [TOKEN_1]')
  })

  it('uses each matching rule instance even when two rules share an id', () => {
    const firstRule: RedactionRule = {
      id: 'shared-id',
      name: 'First Rule',
      description: 'First rule sharing an id',
      risk: 'high',
      category: 'credential',
      pattern: /ALPHA_[0-9]{4}/g,
      placeholder: 'ALPHA',
      replace: (_value, index) => `[FIRST_RULE_${index}]`,
    }
    const secondRule: RedactionRule = {
      id: 'shared-id',
      name: 'Second Rule',
      description: 'Second rule sharing an id',
      risk: 'high',
      category: 'credential',
      pattern: /BETA_[0-9]{4}/g,
      placeholder: 'BETA',
      replace: (_value, index) => `[SECOND_RULE_${index}]`,
    }

    const input = 'first=BETA_1234 second=ALPHA_5678'
    const findings = scanText(input, [firstRule, secondRule])

    expect(findings).toHaveLength(2)
    expect(findings[0]?.replacement).toBe('[SECOND_RULE_1]')
    expect(findings[1]?.replacement).toBe('[FIRST_RULE_1]')
    expect('rule' in findings[0]!).toBe(false)
    expect(redactText(input, findings).output).toBe('first=[SECOND_RULE_1] second=[FIRST_RULE_1]')
  })

  it('assigns consecutive placeholder indices when filter excludes earlier matches', () => {
    const input = 'token_skip token_keepA token_keepB'
    const findings = scanText(input, [tokenRule], {
      filter: (candidate) => candidate.value !== 'token_skip',
    })

    expect(findings).toHaveLength(2)
    expect(findings[0]?.id).toBe('finding-1')
    expect(findings[0]?.replacement).toBe('[REDACTED_TOKEN_1]')
    expect(findings[1]?.id).toBe('finding-2')
    expect(findings[1]?.replacement).toBe('[REDACTED_TOKEN_2]')
    expect(redactText(input, findings).output).toBe('token_skip [REDACTED_TOKEN_1] [REDACTED_TOKEN_2]')
  })
})
