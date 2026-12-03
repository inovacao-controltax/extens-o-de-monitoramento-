// Junta o que a extensão tem guardado e monta o diagnóstico (src/diagnostico.js) para o botão "Copiar diagnóstico". Só leitura.
import { montarDiagnostico } from './diagnostico.js';
import { lerErros } from './registro-erros.js';

export async function diagnosticoAgora() {
  const st = chrome.storage.local;
  const g = async k => { try { return (await st.get(k))[k] || null; } catch (e) { return null; } };
  const abas = { onvio: '—', gestta: '—' };
  try { abas.onvio = (await chrome.tabs.query({ url: 'https://onvio.com.br/*' })).length; abas.gestta = (await chrome.tabs.query({ url: 'https://app.gestta.com.br/*' })).length; } catch (e) { /* sem acesso às abas */ }
  return montarDiagnostico({
    versao: chrome.runtime.getManifest().version, navegador: navigator.userAgent, abas,
    config: await g('monitor-config'), snapshot: await g('monitor-snapshot'), completo: await g('monitor-snapshot-completo'),
    coleta: await g('monitor-coleta-estado'), gestta: await g('monitor-gestta'), notif: await g('monitor-notificacoes'), hub: await g('monitor-hub-estado'),
    erros: await lerErros(),
  });
}
