# 🔄 Sheets ↔ Notion Sync

Sincroniza dados entre Google Sheets e Notion automaticamente, nos dois sentidos.

![Node.js](https://img.shields.io/badge/Node.js-18+-green) ![License](https://img.shields.io/badge/license-MIT-blue)

## O que faz?

Conecta uma planilha do Google Sheets com um banco de dados do Notion. Você escolhe a direção:

- **Sheets → Notion**: lê a planilha e cria páginas no Notion (sem duplicar)
- **Notion → Sheets**: lê o banco do Notion e escreve na planilha

**Roda com um comando. Sem interface. Automatizável via cron/agendador.**

## Casos de uso

| Cenário | Como usar |
|---|---|
| 📋 **CRM simples** | Vendedor preenche Sheets no celular, dados aparecem no Notion do time |
| 📦 **Controle de estoque** | Notion como painel visual, Sheets como input rápido |
| 🎓 **Gestão escolar** | Professor lança notas no Sheets, coordenação vê no Notion |
| 💼 **Freelancer** | Controle de projetos/clientes sincronizado entre as duas plataformas |
| 📊 **Relatórios** | Exporta dados do Notion pra Sheets pra fazer gráficos e análises |

## Setup

### 1. Google Sheets API

1. Acesse o [Google Cloud Console](https://console.cloud.google.com/)
2. Crie um projeto → Ative a **Google Sheets API**
3. Crie uma **Service Account** → Baixe o JSON como `credentials.json`
4. Compartilhe a planilha com o email da service account

### 2. Notion API

1. Acesse [notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Crie uma integração → Copie o **token**
3. No Notion, abra o banco de dados → **...** → **Conexões** → Adicione sua integração
4. Copie o **Database ID** da URL (`notion.so/xxx?v=yyy` → xxx é o ID)

### 3. Configurar

```bash
git clone https://github.com/SEU_USUARIO/sheets-notion-sync.git
cd sheets-notion-sync
npm install
cp .env.example .env
```

Edite `.env` com seus tokens e IDs. Coloque `credentials.json` na raiz.

### 4. Rodar

```bash
# Sheets → Notion
node index.js

# Notion → Sheets
SYNC_DIRECTION=notion-to-sheets node index.js
```

## Como funciona

### Sheets → Notion
1. Lê a planilha (primeira linha = cabeçalho = nomes das propriedades)
2. Primeira coluna vira o **título** da página no Notion
3. Valores numéricos viram propriedade `number`, o resto vira `rich_text`
4. Não duplica: se já existe uma página com o mesmo título, pula

### Notion → Sheets
1. Lê todas as páginas do banco
2. Escreve no Sheets com cabeçalho + dados
3. Sobrescreve o range configurado

## Estrutura da planilha

| Nome | Email | Valor | Status |
|---|---|---|---|
| João Silva | joao@email.com | 1500 | Ativo |
| Maria Santos | maria@email.com | 2300 | Pendente |

A primeira coluna **sempre** vira o título da página no Notion.

## Automatizar

Rode a cada hora com cron:

```bash
crontab -e
0 * * * * cd /path/to/sheets-notion-sync && node index.js
```

Ou com PM2:

```bash
pm2 start index.js --name sync --cron "0 * * * *" --no-autorestart
```

## Tecnologias

- **googleapis** — Google Sheets API v4
- **@notionhq/client** — Notion API oficial
- **dotenv** — variáveis de ambiente

## Licença

MIT — use como quiser.
