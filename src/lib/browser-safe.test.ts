import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { gerarUuidSeguro, mensagemErroHttp } from "./browser-safe";

describe("gerarUuidSeguro", () => {
  it("prefere crypto.randomUUID quando disponível", () => {
    const uuid = "5b1d2ca9-1491-4fc7-a8e2-245f08860364";
    assert.equal(gerarUuidSeguro({ crypto: { randomUUID: () => uuid } }), uuid);
  });

  it("gera UUID v4 com getRandomValues quando randomUUID não existe", () => {
    const crypto = { getRandomValues: (bytes: Uint8Array) => { bytes.set(new Uint8Array(16)); return bytes; } };
    assert.equal(gerarUuidSeguro({ crypto }), "00000000-0000-4000-8000-000000000000");
  });

  it("usa um fallback local UUID v4 distinto sem crypto", () => {
    let agora = 100;
    const fontes = { now: () => agora++, random: () => 0 };
    const primeira = gerarUuidSeguro({ ...fontes, crypto: null });
    const segunda = gerarUuidSeguro({ ...fontes, crypto: null });
    assert.match(primeira, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(segunda, primeira);
  });
});

describe("mensagemErroHttp", () => {
  it("prioriza a mensagem de negócio do servidor", () => {
    assert.equal(mensagemErroHttp({ error: "Estoque insuficiente para este produto" }, "Não foi possível salvar a compra."), "Estoque insuficiente para este produto");
  });

  it("ignora texto técnico genérico e retorna uma mensagem amigável", () => {
    assert.equal(mensagemErroHttp({ error: "Internal Server Error", status: 500 }, "Não foi possível registrar a venda."), "Não foi possível registrar a venda.");
  });

  it("aceita `message` quando a API não fornece `error`", () => {
    assert.equal(mensagemErroHttp({ message: "Comanda já encerrada" }, "Não foi possível atualizar a comanda."), "Comanda já encerrada");
  });
});
