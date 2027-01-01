# Viagens da Família

PWA React para planear viagens em modo pessoal/offline-first. A v1 guarda dados no browser (IndexedDB) e sincroniza entre dispositivos por exportação/importação de ficheiros `*.trip.json`.

## Executar localmente

```powershell
npm install
npm run dev
```

O projeto funciona sem variáveis de ambiente.

Estado funcional por fases: [IMPLEMENTACAO-ESTADO.md](./IMPLEMENTACAO-ESTADO.md)

## Estrutura

- `src/features/trips`: modelo canónico, migrações, repositório local e import/export.
- `src/features/trips/TripConsultation.tsx`: consulta de roteiro (Hoje, Agenda, Bases, Percursos, Mapa, Opções, Gastos, Checklists, Resumo, Configurações).
- `src/features/trips/TripMapPanel.tsx`: mapa Leaflet/OpenStreetMap com pontos por dia ou base.
- `src/features/trips/TripSummaryPanel.tsx`: resumo final e exportação HTML imprimível.
- `src/features/trips/TripExpensesPanel.tsx`: registo rápido de gastos e painéis de orçamento.
- `src/features/trips/TripOptionsPanel.tsx`: comparação de opções por local e escolha de opção ativa.
- `src/features/trips/TripSettingsPanel.tsx`: câmbios e preferências rápidas de gastos.
- `src/domain`, `src/storage`, `src/ui`: legado da versão anterior (não usado nesta versão).
- `src/config`: configuração, etiquetas e constantes.
- `schema/trip.schema.json`: JSON Schema gerado a partir de Zod.
- `examples/asia-2027.example.trip.json`: exemplo fictício.

## Modelo local e importação/exportação

- O ficheiro canónico é `*.trip.json` com `schemaVersion: "1.0"`.
- Antes de cada importação, a app cria backup automático local.
- Importação em dois modos: **nova viagem** e **atualizar existente**.
- A atualização preserva dados pessoais locais (gastos, estado de execução, avaliações e notas).
- Em caso de conflito na atualização, a app mostra os conflitos e permite escolher entre manter dados locais ou usar os dados importados.
- A pré-visualização de importação mostra totais e exemplos de IDs novos/alterados/removidos por secção.
- Exportação disponível em três formatos:
  - plano (sem execução),
  - cópia completa (inclui histórico de backups),
  - gastos em CSV.

## Consulta (Fase 2 em curso)

- Pesquisa global para a consulta (aplicada em Hoje, Agenda e Bases).
- **Hoje**: dia atual (ou primeiro dia), base, atividades, filtro rápido de pendentes, próximo passo com **Navegar** (Google Maps) e atalho para abrir a agenda do dia.
- **Hoje**: inclui também o trajeto do dia (principal/alternativa, margem) com botões de navegação por modo (carro/transportes/a pé).
- **Hoje**: cartão de base atual com dica, aviso e apps úteis.
- **Agenda**: timeline por dia com blocos por período (manhã/tarde/fim de tarde/noite), destaque da próxima ação, estado, pesquisa e filtros por dia/base/categoria/estado.
- **Bases**: informação essencial por base + pesquisa e filtro por base.

## Execução e histórico (Fase 3 em curso)

- Marcar atividades como **Feito**, **Saltado** ou **Por fazer** na vista de consulta.
- Registar **avaliação (1-5)** e **nota curta** por atividade.
- Editar atividade na app (título, horas, categoria e prioridade).
- Editar bases na app (nome, check-in/out, zonas e pagamento).
- Editar dias na app (base associada, resumo, notas e estado).
- Registo de histórico local por alteração (antes/depois, data/hora).
- Botão **Anular última ação** para reverter a última alteração manual.
- A partir do histórico, é possível **restaurar um valor anterior específico** de uma atividade.
- **Soft delete (lixo)** para atividades, com recuperação posterior.

## Gastos e orçamento (Fase 4 iniciado)

- Separador **Gastos** com registo simplificado (valor, categoria, data e notas/descrição).
- Categorias simplificadas: Alojamento, Transportes, Comida, Atividades, Compras e Outros.
- Cada gasto guarda `perEurRate` e `amountEur`, preservando o histórico cambial.
- Painel de orçamento por cenário (Económico, Realista, Confortável), com:
  - orçado com contingência,
  - gasto pago acumulado,
  - disponível,
  - avisos a 80% e 100%.
- Totais por dia, categoria e base para gastos pagos (EUR).
- Lista de últimos gastos com edição e remoção, integrada no histórico/undo/restauro.
- Separador **Configurações** com:
  - câmbios por EUR (editáveis),
  - moeda predefinida dos gastos,
  - estado predefinido do gasto.

## Opções por local (Fase 5 iniciado)

- Separador **Opções** com comparação lado a lado por grupo.
- Escolha de opção ativa por grupo (`activeOptionId`) com ação para limpar seleção (`null`).
- Quando não existe opção ativa, mostra intervalo de preços do grupo.
- Mostra comparação simples com orçamento realista por categoria (quando encontrado).

## Percursos (Fase 5 iniciado)

- Separador **Percursos** com pesquisa e filtros por dia/base.
- Cartões de transferências (carro/transportes/outros) com principal, alternativa, margem, notas e botão **Navegar**.
- Cartões de percursos a pé com distância, duração, exigência, dicas e paragens ordenadas.
- Navegação de percurso a pé abre Google Maps com coordenadas quando existem; sem coordenadas usa nomes das paragens.

## Mapa (Fase 5 iniciado)

- Separador **Mapa** com Leaflet/OpenStreetMap.
- Filtros para pontos por dia ou por base.
- Marcadores apenas para locais com coordenadas.
- Popup por ponto com nome, categoria e morada.

## Checklists e prazos (Fase 6 iniciado)

- Separador **Checklists** com pesquisa e filtro por estado.
- Mudança rápida de estado da tarefa (por fazer, em curso, concluído).
- Bloco de **prazos próximos**, incluindo fim de cancelamento gratuito das opções.
- Destaque visual para prazos vencidos e para prazos até 7 dias.

## Resumo final (Fase 6 iniciado)

- Separador **Resumo** com:
  - feito vs planeado,
  - execução por base e categoria,
  - favoritos (avaliação alta),
  - quilómetros a pé planeados vs concluídos,
  - orçamento realista vs gasto pago vs disponível.
- Exportação de resumo em **HTML imprimível**.

## Acabamentos UX/PWA (Fase 6 iniciado)

- Indicador de estado de rede (online/offline) no topo da app.
- Ações rápidas com botão flutuante: gasto, atividade e nota.
- Estados vazios com indicação do próximo passo.
- Carregamento lazy (`React.lazy` + `Suspense`) nos separadores mais pesados para reduzir o custo inicial.

## Validar

```powershell
npm run test
npm run lint
npm run build
npm run test:e2e
npm run generate:schema
```

## Publicação privada (só convidados)

Recomendado: Cloudflare Pages + Cloudflare Access para acesso apenas por convidados.

1. Publicar o projeto em Cloudflare Pages com:
   - Build command: `npm run build`
   - Output directory: `dist`
2. No Cloudflare Zero Trust, criar aplicação Access para o domínio `*.pages.dev` do projeto.
3. Criar política **Allow** com os emails dos convidados.

## Alterar o schema

### IndexedDB/Dexie

1. Alterar os tipos dos documentos em `src/features/trips/model/tripSchema.ts`.
2. Incrementar `this.version(...)` em `src/features/trips/data/tripDocumentDatabase.ts`.
3. Se a estrutura dos índices mudou, atualizar `stores(...)`.
4. Se os dados existentes precisam de transformação, acrescentar `.upgrade(...)` à nova versão e testar com dados reais antigos.

Não reduzir diretamente a versão do Dexie nem apagar a base de utilizadores sem migração explícita.

### Schema canónico (`*.trip.json`)

1. Alterar os esquemas Zod em [tripSchema.ts](./src/features/trips/model/tripSchema.ts).
2. Executar `npm run generate:schema` para atualizar [trip.schema.json](./schema/trip.schema.json).
3. Se a alteração quebrar compatibilidade, adicionar migração em [migrations.ts](./src/features/trips/model/migrations.ts) e avançar `schemaVersion`.
