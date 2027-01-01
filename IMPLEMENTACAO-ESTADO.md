# Estado de Implementação

Última atualização: 01/01/2027 (Fase 6 concluída + validação E2E estabilizada)

## Concluído

### Fase 1 — Estrutura, modelo, schema, import/export
- Modelo canónico `*.trip.json` com Zod e `schemaVersion: "1.0"`.
- Geração de schema em `schema/trip.schema.json`.
- Importação com validação, pré-visualização, conflitos e backup automático.
- Exportação de plano, cópia completa e gastos CSV.

### Fase 2 — Consulta
- Vistas **Hoje**, **Agenda** e **Bases**.
- Pesquisa global e filtros por dia/base/categoria/estado.
- Bloco de trajeto do dia + atalhos de navegação externa.

### Fase 3 — Execução, edição e histórico
- Marcar atividades: por fazer/feito/saltado.
- Avaliação (1-5) e nota curta.
- Edição de atividade, base e dia.
- Histórico local com **Anular última ação** e **Restaurar valor anterior**.
- Lixo (soft delete) e recuperação de atividades.

### Fase 4 — Gastos e orçamento
- Registo rápido de gasto (valor, categoria, data, notas/descrição).
- Categorias simplificadas.
- Câmbios e preferências em **Configurações**.
- Cada gasto guarda taxa (`perEurRate`) e valor EUR (`amountEur`) no momento do registo.
- Orçamento global por cenário com contingência e avisos 80%/100%.
- Orçamento por categoria (orçado/gasto/disponível + aviso).
- Totais pagos por categoria, dia e base.
- Edição e remoção de gastos, integradas no histórico/undo/restauro.

### Fase 5 — Opções, percursos e mapa
- Separador **Opções** com comparação lado a lado por grupo (`optionGroups`).
- Escolha e limpeza de opção ativa (`activeOptionId`, incluindo `null`).
- Sem opção ativa: apresentação do intervalo de preços do grupo.
- Alterações de opção ativa ligadas ao histórico/undo/restauro.
- Separador **Percursos** com pesquisa/filtros por dia/base.
- Transferências com principal/alternativa, duração/margem, notas e navegação externa.
- Percursos a pé com paragens ordenadas, distância, duração, exigência e navegação com coordenadas (quando existem).
- Separador **Mapa** com Leaflet/OpenStreetMap para pontos por dia ou base.
- Marcadores para locais com coordenadas e popup com detalhes.

### Fase 6 — Checklists, resumo final, PWA offline e acabamentos
- Separador **Checklists** com pesquisa/filtro por estado e atualização rápida.
- Bloco de prazos próximos incluindo fim de cancelamento gratuito.
- Destaque visual para prazos vencidos e para prazos até 7 dias.
- Separador **Resumo** com feito vs planeado, por base/categoria, favoritos, km a pé e orçamento vs gasto.
- Exportação de resumo em HTML imprimível.
- Acabamentos UX/PWA: indicador online/offline, ações rápidas (FAB) e estados vazios com próximo passo.
- Testes Playwright de fluxo principal (PC e Android): importar, marcar feito, registar gasto e anular.
- Suites de testes separadas: `vitest` para unitários (`src/**/*.test.ts`) e `playwright` para E2E (`tests/e2e`).

## Em falta

Sem pendências funcionais nas fases definidas.

## Em progresso (iterações futuras)
- Melhorias adicionais de performance (otimizações de chunk e carregamento progressivo).
- Expansão da suíte E2E para casos de erro/import update e regressões de histórico.
- Publicação privada para convidados via Cloudflare Pages + Access (substitui GitHub Pages).

## Iteração pós-fases (otimização)
- Code-splitting aplicado a separadores mais pesados (Mapa, Opções, Gastos, Resumo, Configurações) com `React.lazy` + `Suspense`.
- Redução do custo de carregamento inicial do módulo principal de consulta.

## Regras de atualização deste ficheiro
- Atualizar este ficheiro no fim de cada bloco funcional relevante.
- Mover itens de **Em falta** para **Concluído** quando ficarem entregues e validados.
- Manter datas e descrições curtas para rastreio rápido.
