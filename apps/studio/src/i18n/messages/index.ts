import { enMessages, type MessageCatalog, type MessageKey } from './en'
import { zhCNMessages } from './zh-CN'

// Unpublished locale catalogs (es, ja, de, pt-BR) are kept in this directory
// for future translation review and intentionally excluded from the M1 bundle.
export type Locale = 'en' | 'zh-CN'

export const supportedLocales: Locale[] = ['en', 'zh-CN']

export type { MessageCatalog, MessageKey }

export const messages: Record<Locale, MessageCatalog> = {
  en: enMessages,
  'zh-CN': zhCNMessages,
}
