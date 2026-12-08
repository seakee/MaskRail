import { lazy, type ComponentType } from 'react'
import type { MessageKey } from './i18n'

const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })))
const LogSanitizerPage = lazy(() => import('./pages/LogSanitizerPage').then((module) => ({ default: module.LogSanitizerPage })))
const ImageRedactorPage = lazy(() =>
  import('./pages/ImageRedactorPage').then((module) => ({ default: module.ImageRedactorPage })),
)
const PdfRedactorPage = lazy(() =>
  import('./pages/PdfRedactorPage').then((module) => ({ default: module.PdfRedactorPage })),
)
const PrivacyPage = lazy(() => import('./pages/PrivacyPage').then((module) => ({ default: module.PrivacyPage })))
const SecurityPage = lazy(() => import('./pages/SecurityPage').then((module) => ({ default: module.SecurityPage })))
const SelfHostingPage = lazy(() => import('./pages/SelfHostingPage').then((module) => ({ default: module.SelfHostingPage })))
const LocalProcessingPage = lazy(() =>
  import('./pages/LocalProcessingPage').then((module) => ({ default: module.LocalProcessingPage })),
)
const RuleTesterPage = lazy(() => import('./pages/RuleTesterPage').then((module) => ({ default: module.RuleTesterPage })))
const DocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.DocsPage })))
const GettingStartedDocsPage = lazy(() =>
  import('./pages/DocsPage').then((module) => ({ default: module.GettingStartedDocsPage })),
)
const CliDocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.CliDocsPage })))
const McpDocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.McpDocsPage })))
const RulesDocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.RulesDocsPage })))
const GitHubPagesDocsPage = lazy(() =>
  import('./pages/DocsPage').then((module) => ({ default: module.GitHubPagesDocsPage })),
)
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))

export type RouteDefinition = {
  path: string
  labelKey: MessageKey
  titleKey: MessageKey
  descriptionKey: MessageKey
  component: ComponentType
}

export const routes: RouteDefinition[] = [
  {
    path: '/',
    labelKey: 'nav.home',
    titleKey: 'seo.home.title',
    descriptionKey: 'seo.home.description',
    component: HomePage,
  },
  {
    path: '/log-sanitizer',
    labelKey: 'nav.log',
    titleKey: 'seo.log.title',
    descriptionKey: 'seo.log.description',
    component: LogSanitizerPage,
  },
  {
    path: '/image-redactor',
    labelKey: 'nav.image',
    titleKey: 'seo.image.title',
    descriptionKey: 'seo.image.description',
    component: ImageRedactorPage,
  },
  {
    path: '/pdf-redactor',
    labelKey: 'nav.pdf',
    titleKey: 'seo.pdf.title',
    descriptionKey: 'seo.pdf.description',
    component: PdfRedactorPage,
  },
  {
    path: '/rules',
    labelKey: 'nav.rules',
    titleKey: 'seo.rules.title',
    descriptionKey: 'seo.rules.description',
    component: RuleTesterPage,
  },
  {
    path: '/docs',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.title',
    descriptionKey: 'seo.docs.description',
    component: DocsPage,
  },
  {
    path: '/docs/getting-started',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.gettingStarted.title',
    descriptionKey: 'seo.docs.gettingStarted.description',
    component: GettingStartedDocsPage,
  },
  {
    path: '/docs/cli',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.cli.title',
    descriptionKey: 'seo.docs.cli.description',
    component: CliDocsPage,
  },
  {
    path: '/docs/mcp',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.mcp.title',
    descriptionKey: 'seo.docs.mcp.description',
    component: McpDocsPage,
  },
  {
    path: '/docs/rules',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.rules.title',
    descriptionKey: 'seo.docs.rules.description',
    component: RulesDocsPage,
  },
  {
    path: '/docs/github-pages',
    labelKey: 'nav.docs',
    titleKey: 'seo.docs.githubPages.title',
    descriptionKey: 'seo.docs.githubPages.description',
    component: GitHubPagesDocsPage,
  },
  {
    path: '/privacy',
    labelKey: 'nav.privacy',
    titleKey: 'seo.privacy.title',
    descriptionKey: 'seo.privacy.description',
    component: PrivacyPage,
  },
  {
    path: '/security',
    labelKey: 'nav.security',
    titleKey: 'seo.security.title',
    descriptionKey: 'seo.security.description',
    component: SecurityPage,
  },
  {
    path: '/self-hosting',
    labelKey: 'nav.selfHosting',
    titleKey: 'seo.selfHosting.title',
    descriptionKey: 'seo.selfHosting.description',
    component: SelfHostingPage,
  },
  {
    path: '/how-local-processing-works',
    labelKey: 'nav.localProcessing',
    titleKey: 'seo.localProcessing.title',
    descriptionKey: 'seo.localProcessing.description',
    component: LocalProcessingPage,
  },
]

export const notFoundRoute: RouteDefinition = {
  path: '*',
  labelKey: 'nav.home',
  titleKey: 'seo.notFound.title',
  descriptionKey: 'seo.notFound.description',
  component: NotFoundPage,
}
