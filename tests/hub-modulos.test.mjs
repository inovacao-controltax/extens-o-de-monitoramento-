// Guarda da divisão do painel em módulos (0.45.28): sem navegador, confere por texto que todo `import { nome } from './x.js'` aponta para um arquivo que existe
// e que exporta esse nome, e que ninguém usa o estado antigo (variáveis soltas). Pega o erro mais comum ao mover código entre módulos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const hubDir = join(raiz, 'hub');
const arquivos = readdirSync(hubDir).filter(f => f.endsWith('.js'));
const texto = f => readFileSync(f, 'utf8');
const exportados = t => {
  const s = new Set();
  for (const m of t.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class)\s+([A-Za-z0-9_$]+)/gm)) s.add(m[1]);
  // `export const a = 1, b = 2;` (várias na mesma linha): pega cada nome antes de um "="
  for (const m of t.matchAll(/^export\s+(?:const|let|var)\s+([^\n]*)/gm)) for (const n of m[1].matchAll(/(?:^|,\s*)([A-Za-z0-9_$]+)\s*=(?!=|>)/g)) s.add(n[1]);
  for (const m of t.matchAll(/^export\s*\{([^}]*)\}/gm)) for (const n of m[1].split(',')) { const p = n.trim().split(/\s+as\s+/); if (p[0]) s.add((p[1] || p[0]).trim()); }
  return s;
};

test('painel: todo import aponta para um arquivo que existe e exporta o nome pedido', () => {
  const problemas = [];
  for (const f of arquivos) {
    const caminho = join(hubDir, f), t = texto(caminho);
    for (const m of t.matchAll(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';/gm)) {
      const alvo = resolve(dirname(caminho), m[2]);
      if (!existsSync(alvo)) { problemas.push(`${f}: ${m[2]} não existe`); continue; }
      const ex = exportados(texto(alvo));
      for (const n of m[1].split(',')) { const nome = n.trim().split(/\s+as\s+/)[0].trim(); if (nome && !ex.has(nome)) problemas.push(`${f}: ${m[2]} não exporta ${nome}`); }
    }
  }
  assert.deepEqual(problemas, []);
});

test('painel: o estado mutável vive em hub/estado.js (nenhum `let` solto no topo dos módulos)', () => {
  const soltos = [];
  for (const f of arquivos) { if (f === 'estado.js') continue; for (const [i, l] of texto(join(hubDir, f)).split('\n').entries()) if (/^let\s/.test(l)) soltos.push(`${f}:${i + 1}`); }
  assert.deepEqual(soltos, [], 'use E.<nome> (hub/estado.js) em vez de variável let no topo do módulo');
});

test('painel: só o util.js é usado na carga entre módulos (nenhum módulo importa o ponto de entrada)', () => {
  for (const f of arquivos) {
    if (f === 'hub.js') continue;
    assert.ok(!/from\s*'\.\/hub\.js'/.test(texto(join(hubDir, f))), `${f} importa o hub.js (ponto de entrada)`);
  }
  const util = texto(join(hubDir, 'util.js'));
  const deOutros = [...util.matchAll(/^import\s*\{[^}]*\}\s*from\s*'(\.\/[^']+)';/gm)].map(m => m[1]).filter(m => m !== './estado.js');
  assert.deepEqual(deOutros, [], 'util.js é folha: o que ele precisa na carga (ícones, $) não pode vir de outro módulo do painel');
});
