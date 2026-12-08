export const SITE_URL = 'https://doc.maskrail.com'
export const GITHUB_REPO_URL = 'https://github.com/seakee/MaskRail'
export const MAIN_APP_URL = 'https://www.maskrail.com'
export const OPEN_DEMO_URL = 'https://seakee.github.io/MaskRail/'

export const LOCALES = ['en', 'zh-CN']

export const UI_TEXT = {
  en: {
    langAttr: 'en',
    siteTitle: 'MaskRail Docs',
    brandTag: 'Docs',
    skipToContent: 'Skip to main content',
    searchBtn: 'Search docs',
    searchPlaceholder: 'Search documentation (CLI, MCP, rules, privacy)…',
    searchEmpty: 'No matching documentation pages found.',
    searchHint: 'Type to search locally · Esc to close',
    tocTitle: 'On this page',
    prevLabel: 'Previous',
    nextLabel: 'Next',
    editOnGitHub: 'View source on GitHub',
    copyBtn: 'Copy',
    copiedBtn: 'Copied ✓',
    menuBtn: 'Menu',
    themeToggleAria: 'Toggle light or dark theme',
    switchLangLabel: '简体中文',
    switchLangTarget: 'zh-CN',
    navLinks: {
      workbench: 'Web Tool',
      demo: 'Open Demo',
      github: 'GitHub',
    },
    footerNote: 'MaskRail Open-Source Documentation · AGPL-3.0-only · Static & zero-tracking build',
    homeDescription:
      'Official open-source documentation for MaskRail: local-first text redaction, CLI, MCP server, rule packs, self-hosting, and security model.',
  },
  'zh-CN': {
    langAttr: 'zh-CN',
    siteTitle: 'MaskRail 文档',
    brandTag: '文档',
    skipToContent: '跳到正文',
    searchBtn: '搜索文档',
    searchPlaceholder: '搜索文档（CLI、MCP、规则、自部署、隐私）…',
    searchEmpty: '未找到匹配的文档页面。',
    searchHint: '纯本地即时搜索 · 按 Esc 关闭',
    tocTitle: '本页目录',
    prevLabel: '上一篇',
    nextLabel: '下一篇',
    editOnGitHub: '在 GitHub 查看源文件',
    copyBtn: '复制',
    copiedBtn: '已复制 ✓',
    menuBtn: '目录',
    themeToggleAria: '切换浅色或深色主题',
    switchLangLabel: 'English',
    switchLangTarget: 'en',
    navLinks: {
      workbench: '在线工具',
      demo: '开源演示',
      github: 'GitHub',
    },
    footerNote: 'MaskRail 开源文档 · AGPL-3.0-only · 纯静态构建，无第三方追踪',
    homeDescription:
      'MaskRail 开源官方文档：本地优先文本脱敏、CLI、MCP、规则包编写与覆盖、自部署指南以及隐私安全模型。',
  },
}

/**
 * Canonical sidebar order per locale.
 * Every markdown file under docs/{locale}/ (besides index.md) MUST appear here;
 * Docs Gate will fail the build if a file is omitted or missing on disk.
 */
export const SIDEBAR = {
  en: [
    {
      title: 'Overview',
      items: [{ slug: 'index', label: 'Documentation Home' }],
    },
    {
      title: 'Product',
      items: [
        { slug: 'product/capabilities', label: 'Capabilities' },
        { slug: 'product/privacy-model', label: 'Privacy Model' },
        { slug: 'product/how-local-processing-works', label: 'How Local Processing Works' },
      ],
    },
    {
      title: 'Tools',
      items: [
        { slug: 'tools/image-redactor', label: 'Image Redactor' },
        { slug: 'tools/pdf-redactor', label: 'PDF Redactor' },
        { slug: 'tools/cli', label: 'MaskRail CLI' },
        { slug: 'tools/mcp', label: 'MaskRail MCP' },
        { slug: 'tools/agent-skill', label: 'Agent Skill' },
        { slug: 'tools/agent-setup', label: 'Agent Auto-Setup' },
      ],
    },
    {
      title: 'Deployment',
      items: [
        { slug: 'deployment/self-hosting', label: 'Self-Hosting' },
        { slug: 'deployment/github-pages', label: 'GitHub Pages' },
      ],
    },
    {
      title: 'Development',
      items: [
        { slug: 'development/project-structure', label: 'Project Structure' },
        { slug: 'development/rule-coverage', label: 'Rule Coverage' },
        { slug: 'development/rule-authoring', label: 'Rule Authoring' },
      ],
    },
    {
      title: 'Policy & License',
      items: [
        { slug: 'legal/privacy', label: 'Privacy' },
        { slug: 'legal/security', label: 'Security' },
        { slug: 'legal/trademark', label: 'Trademark' },
        { slug: 'legal/license', label: 'License' },
      ],
    },
  ],
  'zh-CN': [
    {
      title: '总览',
      items: [{ slug: 'index', label: '文档首页' }],
    },
    {
      title: '产品',
      items: [
        { slug: 'product/capabilities', label: '功能能力' },
        { slug: 'product/privacy-model', label: '隐私模型' },
        { slug: 'product/how-local-processing-works', label: '本地处理机制' },
      ],
    },
    {
      title: '工具',
      items: [
        { slug: 'tools/image-redactor', label: '图片打码' },
        { slug: 'tools/pdf-redactor', label: 'PDF 脱敏' },
        { slug: 'tools/cli', label: 'MaskRail CLI' },
        { slug: 'tools/mcp', label: 'MaskRail MCP' },
        { slug: 'tools/agent-skill', label: 'Agent Skill' },
        { slug: 'tools/agent-setup', label: 'Agent 自动配置' },
      ],
    },
    {
      title: '部署',
      items: [
        { slug: 'deployment/self-hosting', label: '自部署指南' },
        { slug: 'deployment/github-pages', label: 'GitHub Pages 部署' },
      ],
    },
    {
      title: '开发',
      items: [
        { slug: 'development/project-structure', label: '项目结构' },
        { slug: 'development/rule-coverage', label: '规则覆盖' },
        { slug: 'development/rule-authoring', label: '规则编写' },
      ],
    },
    {
      title: '政策与许可',
      items: [
        { slug: 'legal/privacy', label: '隐私政策' },
        { slug: 'legal/security', label: '安全政策' },
        { slug: 'legal/trademark', label: '商标规范' },
        { slug: 'legal/license', label: '开源许可证' },
      ],
    },
  ],
}

export function slugToUrl(locale, slug) {
  if (slug === 'index') return `/${locale}/`
  return `/${locale}/${slug}/`
}
