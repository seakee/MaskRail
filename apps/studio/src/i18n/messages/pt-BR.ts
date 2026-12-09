import type { MessageOverrides } from './en'

export const ptBRMessages = {
    'app.loading': 'Carregando ferramenta local…',
    'app.language': 'Idioma',

    'nav.primary': 'Navegação principal',
    'nav.home': 'Início',
    'nav.log': 'Sanitizador de logs',
    'nav.rules': 'Testador de regras',
    'nav.privacy': 'Privacidade',
    'nav.security': 'Segurança',
    'nav.selfHosting': 'Auto-hospedagem',
    'nav.localProcessing': 'Processamento local',

    'seo.home.title': 'MaskRail — Ferramentas de redação somente no navegador',
    'seo.home.description': 'Ferramentas open-source de redação que rodam localmente no navegador. Sem upload. Sem conta. Auto-hospedável.',
    'seo.log.title': 'Sanitizador de logs — MaskRail',
    'seo.log.description': 'Escaneie e redija logs localmente no navegador antes de compartilhar.',
    'seo.rules.title': 'Testador de regras — MaskRail',
    'seo.rules.description': 'Teste localmente os pacotes de regras de redação do MaskRail.',
    'seo.privacy.title': 'Privacidade — MaskRail',
    'seo.privacy.description': 'Compromissos de privacidade do MaskRail e limites do processamento local.',
    'seo.security.title': 'Segurança — MaskRail',
    'seo.selfHosting.title': 'Auto-hospedagem — MaskRail',
    'seo.selfHosting.description': 'Execute o MaskRail como uma aplicação estática de navegador.',
    'seo.localProcessing.title': 'Como funciona o processamento local — MaskRail',

    'common.copied': 'Copiado',
    'common.copyMarkdown': 'Copiar Markdown',
    'common.clear': 'Limpar',
    'common.undo': 'Desfazer',
    'common.redo': 'Refazer',
    'common.enabled': 'Ativado',
    'common.noFindings': 'Ainda não há achados.',
    'common.high': 'Alto',
    'common.medium': 'Médio',
    'common.low': 'Baixo',
    'common.localProcessingLabel': 'Processamento local:',
    'common.localProcessingDefault': 'Todo o processamento acontece localmente no seu navegador. Nada é enviado.',

    'home.eyebrow': 'Workspace open-source de redação local',
    'home.cta.log': 'Testar sanitizador de logs',
    'home.tool.log.description': 'Escaneie logs, arquivos de configuração, stack traces e saídas de API em busca de secrets antes de publicar.',

    'log.eyebrow': 'Sanitizador de logs',
    'log.title': 'Escaneie logs e redija secrets antes de publicar.',
    'log.description': 'Cole logs, stack traces, HAR, JSON, YAML, ENV, TOML ou arquivos de configuração. Revise os achados e exporte texto seguro.',
    'log.placeholder': 'Cole aqui logs, arquivos .env, saídas de API ou stack traces. Nada é salvo ou enviado.',
    'log.scan': 'Escanear',
    'log.redact': 'Redigir',
    'log.rulePacks': 'Pacotes de regras',
    'log.downloadTxt': 'Baixar .txt',
    'log.downloadMd': 'Baixar .md',
    'log.outputPlaceholder': 'O resultado redigido aparece aqui.',




    'rules.eyebrow': 'Testador de regras',
    'rules.title': 'Teste pacotes de regras localmente.',
    'rules.description': 'Use esta ferramenta de desenvolvimento para validar regras de redação, exemplos e seletores de pacotes.',

    'privacy.eyebrow': 'Privacidade',
    'privacy.title': 'Sem upload. Sem conta. Sem coleta de conteúdo.',
    'privacy.description': 'O MaskRail foi projetado para manter entradas sensíveis no runtime do navegador.',
    'privacy.commitments': 'Compromissos de privacidade',
    'privacy.logs': 'Logs são processados no seu navegador.',
    'privacy.noUpload': 'O MVP não envia conteúdo de arquivos.',
    'privacy.noLogin': 'Não é necessário login.',

    'security.eyebrow': 'Segurança',
    'security.title': 'Modelo de segurança local-first com limites explícitos.',
    'security.description': 'O MaskRail reduz o risco de divulgação acidental, mas usuários devem revisar as saídas antes de publicar.',
    'security.caveats': 'Ressalvas importantes',
    'security.rulesMiss': 'Regras automáticas podem deixar passar secrets ou gerar falsos positivos.',
    'security.report': 'Reporte problemas de segurança de forma privada seguindo SECURITY.md.',

    'selfHosting.eyebrow': 'Auto-hospedagem',
    'selfHosting.title': 'Implante o MaskRail como aplicação estática de navegador.',
    'selfHosting.description': 'Gere uma vez e hospede a saída estática no provedor de sua preferência.',
    'selfHosting.commands': 'Comandos',
    'selfHosting.deploy': 'Implante o diretório apps/studio/dist/ gerado no Cloudflare Pages, Vercel, Netlify, hospedagem estática interna ou outro ambiente estático sob seu controle.',

    'local.title': 'Como funciona o processamento somente no navegador.',
    'local.logs.title': 'Logs',
    'local.logs.body': 'O texto é escaneado com regras TypeScript locais e redigido em memória.',
} satisfies MessageOverrides
