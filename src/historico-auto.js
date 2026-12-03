// Mantém o histórico em dia sem abrir o painel: a cada leitura nova, compara as pendências com as da vez anterior (fase 6).
import { loadConfig } from './config.js';
import { loadSnapshot, loadSnapshotCompleto, snapshotEstavel } from './snapshot.js';
import { analyze } from './rules.js';
import { CHAVE_HIST, atualizarHistorico } from './historico.js';
import { assinaturaTreinadas } from './solicitacoes.js';

const st = () => chrome.storage.local;
let rodando = false;
export async function rodarHistorico() {
  if (rodando) return;
  rodando = true;
  try {
    const cfg = await loadConfig(), snap = snapshotEstavel(await loadSnapshot(), await loadSnapshotCompleto());   // lendo: compara com a última completa, nunca com um parcial
    // 0.44.0 (avisos do Chrome): o histórico passa a acompanhar também as permissões do Gestta e usa a demanda e o padrão de pastas do Hub, para os avisos
    // dizerem o mesmo que a tela (sem a demanda, "sem envio" incluiria empresa sem demanda; sem o padrão de pastas, "pastas" divergiria)
    const r = await st().get(['monitor-notificacoes', 'monitor-solicitacoes', 'monitor-gestta', 'monitor-demanda', 'monitor-pastas-modelo', CHAVE_HIST]);
    const notif = r['monitor-notificacoes'] || null, solic = r['monitor-solicitacoes'] || null, h = r[CHAVE_HIST] || null;
    const gest = r['monitor-gestta'] || null, dem = r['monitor-demanda'] || null, modelo = r['monitor-pastas-modelo'] || null;
    const real = snap && snap.fonte === 'onvio' && !snap.lendo && !snap.parcial && snap.qualidade && snap.qualidade.lidas > 0;
    const fontes = [real ? Math.max(snap.coletadoEm || 0, snap.rapidaEm || 0) : 0, notif ? notif.em : 0, solic ? solic.em : 0, (cfg.trained || []).length, cfg.diasSemEnvio, JSON.stringify(cfg.silenciadas || []), gest ? gest.coletadoEm : 0, dem ? dem.em : 0, modelo ? modelo.em : 0, JSON.stringify((cfg.trained || []).map(t => [t.cnpj, t.treinadoEm, t.demanda])), cfg.filePattern, JSON.stringify(cfg.allowedFolders || []), cfg.carenciaTreinoDias, JSON.stringify(cfg.notifModelo || null), cfg.gesttaPermNaoRec].join('|');      // 0.45.25: a conta também refaz quando muda o CONTEÚDO da lista de treinados, o padrão de nome, as pastas ou o modelo (antes só o tamanho da lista)
    if (h && h.fontes === fontes) return;                       // nada mudou desde a última conta
    const prontos = new Set();
    if (real) { prontos.add('nomenclatura'); prontos.add('pastas'); }
    if (real && (cfg.trained || []).length && solic && solic.escopo === 'todas-v2' && solic.assinatura === assinaturaTreinadas(cfg.trained)) prontos.add('semEnvio');   // sem as Solicitações lidas, "sem envio" daria alarme falso
    if (notif) prontos.add('notificacoes');
    if (gest && gest.permissao && Array.isArray(gest.users)) prontos.add('permissoes');      // sem a permissão identificada no Gestta, "ninguém com a permissão" seria falso
    if (!prontos.size) return;
    const R = analyze({ docs: real ? snap.docs : [], trained: [], notif, solic: solic && solic.porCnpj, users: gest && gest.permissao ? gest.users : [], demanda: dem && dem.mapa, pastasModelo: modelo && modelo.nomes }, cfg);
    await st().set({ [CHAVE_HIST]: atualizarHistorico(h, R, new Date(), { prontos, fontes }) });
  } catch (e) { /* o histórico é um extra: nunca derruba a leitura */ }
  finally { rodando = false; }
}
