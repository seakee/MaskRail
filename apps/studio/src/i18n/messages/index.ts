import { enMessages, type MessageCatalog, type MessageKey } from './en'
import { zhCNMessages } from './zh-CN'
import { esMessages } from './es'
import { jaMessages } from './ja'
import { deMessages } from './de'
import { ptBRMessages } from './pt-BR'

export type Locale = 'en' | 'zh-CN' | 'es' | 'ja' | 'de' | 'pt-BR'

export const supportedLocales: Locale[] = ['en', 'zh-CN', 'es', 'ja', 'de', 'pt-BR']

export type { MessageCatalog, MessageKey }

export const messages: Record<Locale, MessageCatalog> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
  es: { ...enMessages, ...esMessages },
  ja: { ...enMessages, ...jaMessages },
  de: { ...enMessages, ...deMessages },
  'pt-BR': { ...enMessages, ...ptBRMessages },
}
