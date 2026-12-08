import { Link } from '../components/AppLink'
import { PageHeader } from '../components/PageHeader'
import { getDocsSiteUrl } from '../config'
import { docsTopicOrder, getDocsTopics, relatedDocsLinks, type DocsTopicId } from '../content/docsTopics'
import { useI18n } from '../i18n'

function DocsLayout({ topicId }: { topicId: DocsTopicId }) {
  const { locale, t } = useI18n()
  const topics = getDocsTopics(locale)
  const topic = topics[topicId]
  const docsOnlineHref = getDocsSiteUrl(locale)

  return (
    <>
      <PageHeader eyebrow={topic.eyebrow} title={topic.title} description={topic.description} />
      <section className="docs-layout">
        <aside className="panel docs-sidebar">
          <strong>{locale === 'zh-CN' ? '文档目录' : 'Documentation'}</strong>
          <nav>
            {docsTopicOrder.map((id) => (
              <Link key={id} href={topics[id].path} className={id === topicId ? 'active' : undefined}>
                {topics[id].title}
              </Link>
            ))}
          </nav>
          {docsOnlineHref ? (
            <a
              className="docs-sidebar-ext"
              href={docsOnlineHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>{t('docs.fullOnlineDocs')}</span>
              <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </aside>

        <article className="content-card docs-article">
          {topic.sections.map((section) => (
            <section key={section.title}>
              <h2>{section.title}</h2>
              {section.body ? <p>{section.body}</p> : null}
              {section.bullets ? (
                <ul>
                  {section.bullets.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
              {section.code ? (
                <pre>
                  <code>{section.code}</code>
                </pre>
              ) : null}
            </section>
          ))}
        </article>
      </section>

      <section className="docs-grid" style={{ marginTop: '1rem' }}>
        {relatedDocsLinks[topicId].map((id) => (
          <Link key={id} href={topics[id].path} className="card">
            <span className="icon-box">↗</span>
            <h2>{topics[id].title}</h2>
            <p>{topics[id].description}</p>
          </Link>
        ))}
      </section>
    </>
  )
}

export function DocsPage() {
  return <DocsLayout topicId="overview" />
}

export function GettingStartedDocsPage() {
  return <DocsLayout topicId="getting-started" />
}

export function CliDocsPage() {
  return <DocsLayout topicId="cli" />
}

export function McpDocsPage() {
  return <DocsLayout topicId="mcp" />
}

export function RulesDocsPage() {
  return <DocsLayout topicId="rules" />
}

export function GitHubPagesDocsPage() {
  return <DocsLayout topicId="github-pages" />
}
