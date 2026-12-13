# Lista de Tarefas em Camadas

CRUD de tarefas (título e status) usado para demonstrar uma infraestrutura em camadas: front, API, banco, proxy reverso e monitoramento, tudo em containers, com pipeline de CI/CD.

## Equipe
- Lucas ([@lucazle](https://github.com/lucazle)): todas as camadas (front, back, banco, Compose, Nginx, pipeline e monitoramento). Projeto feito individualmente.

## Endereço da aplicação
- Deploy: **simulado no runner do GitHub Actions**, por falta de acesso a uma conta de nuvem. Não há URL pública nem HTTPS.
- Em desenvolvimento/produção local: http://localhost (aplicação) e http://localhost/grafana (monitoramento).

## Arquitetura

```mermaid
flowchart TD
    N[Navegador] --> X[Nginx]
    X -->|/| F[Front]
    X -->|/api| B[Back - API REST]
    X -->|/grafana| G[Grafana]
    B --> D[(PostgreSQL + volume)]
    P[Prometheus] -->|coleta /metrics| B
    G --> P
```

| Serviço | Função |
|---|---|
| nginx | Proxy reverso e única porta publicada (80) |
| front | Página estática (HTML + JavaScript) |
| back | API REST do CRUD, `/api/health` e `/metrics` |
| db | PostgreSQL com volume para persistência |
| prometheus | Coleta métricas do back a cada 15 s |
| grafana | Painel de requisições e memória, protegido por senha |

## Tecnologias e versões
Node 20.18 (Alpine 3.20), Express 4.19.2, pg 8.12.0, prom-client 15.1.3, PostgreSQL 16.4-alpine, nginx-unprivileged 1.27-alpine, Prometheus 2.54.1, Grafana 11.2.0.

## Pré-requisitos
WSL2 (no Windows), Docker com Compose v2 e Git.

## Como rodar em desenvolvimento
```bash
git clone https://github.com/lucazle/projeto-final-so.git
cd projeto-final-so
cp .env.example .env
```
Edite o `.env` e troque as senhas. Depois:
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
```
Esperado: db, back e front `healthy`; nginx, prometheus e grafana rodando. Acesse http://localhost (3 tarefas de exemplo) e http://localhost:9090/targets (alvos UP).

No desenvolvimento, o código do back e do front é montado por volume: alterar `back/server.js` reinicia o back (nodemon com polling) e alterar `front/index.html` aparece ao atualizar a página. As portas de depuração (back, banco e Prometheus) ficam abertas só no localhost.

## Variáveis de ambiente
| Variável | Função | Exemplo |
|---|---|---|
| DB_USER | Usuário do PostgreSQL | usuario |
| DB_PASSWORD | Senha do PostgreSQL | troque_esta_senha |
| DB_NAME | Nome do banco | tarefas |
| GRAFANA_PASSWORD | Senha do usuário `admin` do Grafana | troque_esta_senha |

Crie o `.env` com `cp .env.example .env` e preencha. O `.env` não é versionado.

## Como rodar em produção
Usa as imagens publicadas no GHCR (sem build), só o Nginx expõe porta e todos os serviços têm `restart: unless-stopped`:
```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

## Pipeline de CI/CD
Dispara em push na `main` e em pull requests (`.github/workflows/ci.yml`):
1. **test-back**: sobe um PostgreSQL temporário e roda os testes da API.
2. **integration**: sobe a stack com Compose e testa `/api/health` e gravação/leitura pelo Nginx.
3. **push-images**: publica back e front no GHCR com as tags `sha` e `latest` (só na `main`).
4. **deploy-simulado**: sobe a stack de produção com as imagens do GHCR e faz o teste pós-deploy com `curl` (só na `main`).

Se qualquer etapa falha, as seguintes não rodam.

## Testes
Cobrem `/api/health` e criação/listagem de tarefa. Localmente, com a stack de dev no ar:
```bash
cd back
npm test
```

## Deploy
Simulado no runner do GitHub Actions. Segredos necessários no GitHub: `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `GRAFANA_PASSWORD`. O login no GHCR usa o `GITHUB_TOKEN` automático.

## Monitoramento
O Prometheus coleta as métricas do back (`/metrics`, acessível só na rede interna). O Grafana, em `/grafana` (usuário `admin`, senha em `GRAFANA_PASSWORD`), traz o painel "Back - Visão geral" com requisições por segundo por rota e memória do back. A fonte de dados e o painel são provisionados por arquivo, então aparecem sozinhos ao subir a stack.

## Decisões técnicas
- **Node + Express no back:** é simples, tem poucas dependências e já traz um test runner (`node --test`), então não precisei instalar framework de testes. Como o foco do trabalho é a infraestrutura, escolhi uma stack que eu conseguisse deixar pronta rápido.
- **Front estático (HTML + JavaScript puro):** não precisa de etapa de build, então a imagem é só um Nginx servindo um arquivo. As chamadas usam caminhos relativos (`/api/...`), o que faz o mesmo front funcionar em desenvolvimento e produção.
- **Imagens Alpine com versão fixa:** são pequenas e deixam o ambiente reproduzível; nada de `latest` nas imagens base. Usei `nginx-unprivileged` para o Nginx já rodar como usuário comum, e `USER node` no back.
- **Nginx como única porta pública:** o back, o banco, o Prometheus e o Grafana ficam só na rede interna do Compose. O `/metrics` do back não é exposto, porque o Nginx só encaminha `/api/`.
- **Compose em três arquivos (base, dev e prod):** o base guarda o que é comum; o dev acrescenta volumes de código, nodemon, seed e portas no localhost; o prod troca o `build` pelas imagens do GHCR e adiciona `restart: unless-stopped`. Assim a produção roda exatamente as imagens que o pipeline testou.
- **HEALTHCHECK e `service_healthy`:** cada serviço só inicia quando suas dependências estão realmente prontas (o back espera o banco, o Nginx espera o front e o back). O `/api/health` também consulta o banco, então responde 503 se ele cair.
- **Monitoramento provisionado em arquivo:** a fonte de dados e o painel do Grafana ficam no repositório, então o ambiente se recria igual em qualquer máquina.
- **O que eu faria diferente:** publicaria em uma VM com HTTPS (Let's Encrypt) e redirecionamento de HTTP para HTTPS, o que não foi possível sem conta de nuvem; configuraria o Nginx para resolver os nomes dos serviços dinamicamente (hoje ele guarda o IP na inicialização e precisa ser reiniciado se um container for recriado); ampliaria os testes (atualização e remoção) e trataria as vulnerabilidades que o `npm install` reporta nas dependências; e fixaria as imagens por digest, não só por tag.

## Problemas encontrados
1. **HEALTHCHECK do front falhava:** `localhost` resolvia para IPv6 no Alpine; resolvido usando `127.0.0.1`.
2. **Bind mount de arquivo inexistente virava pasta:** o arquivo foi salvo com nome errado (`default..config`) e o Docker criou uma pasta `default.conf`, quebrando o Nginx. Aconteceu de novo com o `dashboards.yml` do Grafana. Resolvido apagando a pasta e criando o arquivo com o nome exato.
3. **nodemon não reiniciava no Windows:** eventos de arquivo não atravessam o Docker Desktop; resolvido com a flag `-L` (polling).
4. **Seed não aparecia:** o Postgres só executa o `seed.sql` na primeira criação do volume; resolvido com `down -v`.
5. **`docker compose down` sem `-f` falhava:** o arquivo base não tem `image` nem `build`; passou-se a informar sempre os arquivos.
6. **Push no GHCR negado:** faltava permissão de escrita; resolvido em Settings → Actions → Workflow permissions.
7. **Painel do Grafana sem dados:** o `uid` da fonte de dados estava com maiúscula no `datasources.yml` e minúscula no no `back.json`, e o Grafana diferencia as duas. Resolvido deixando os dois iguais, em minúsculo, e recriando o volume do Grafana.

## Custos e limpeza
O deploy simulado roda no runner gratuito do GitHub e não deixa recursos ativos. Localmente: `docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v`.

## Contribuição
Lucas: 100% do projeto.
