# Prevenção de timeout do pooler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evitar que leituras crescentes de estoque e comandas monopolizem a conexão única do pooler.

**Architecture:** Limitar listas de histórico no limite da API e fazer o saldo de estoque com `SUM` e `GROUP BY` no PostgreSQL. Preservar os formatos de resposta existentes para que telas e invalidações não precisem mudar.

**Tech Stack:** Next.js, TypeScript, Drizzle ORM, PostgreSQL.

**Spec:** Relatos de `FUNCTION_INVOCATION_TIMEOUT` ao carregar produtos em produção.

## Global Constraints

- Manter uma conexão PostgreSQL por instância (`max: 1`).
- Não alterar dados comerciais nem o formato dos objetos da API.
- Não executar testes locais sem autorização específica.

## Review Focus

- Histórico de estoque maior que o limite deve permanecer ordenado do mais recente para o mais antigo.
- Saldo agregado deve somar quantidades negativas e positivas sem perder precisão inteira.
- PDV deve continuar carregando comandas abertas sem solicitar uma lista ilimitada.

---

### Task 1: Limitar leitura de movimentos e comandas

**Files:**
- Modify: `src/app/api/estoque/movimentos/route.ts`
- Modify: `src/hooks/use-estoque.ts`
- Modify: `src/hooks/use-comandas.ts`

- [ ] Aplicar limite padrão de 200 movimentos, limitado a 500 quando informado, e enviá-lo no hook.
- [ ] Fazer `useComandasAbertas` solicitar no máximo 100 comandas abertas.

### Task 2: Agregar saldo no banco

**Files:**
- Modify: `src/lib/services/inventory-service.ts`

- [ ] Substituir a leitura integral de `movimento_estoque` por `SUM(quantidade_base)` agrupado por produto e tipo de saldo.
- [ ] Converter e validar o total agregado como inteiro seguro antes de montar a resposta atual.

### Task 3: Revisar e publicar

**Files:**
- Review: arquivos das Tasks 1 e 2

- [ ] Revisar o diff para confirmar limites, ordenação e formato de resposta.
- [ ] Publicar no Vercel e confirmar o status do deployment.
