// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

// O pouco do `Buffer` do Node que a loja falsa dos testes usa (e2e/lojaFalsa.js), para ela correr no navegador da
// demonstração: `Buffer.from(texto, 'base64' | 'base64url')` e `.toString('utf8')`. Tem de correr antes de a loja
// falsa ser importada (ligar.js importa este módulo primeiro).
class BufferDaDemonstracao extends Uint8Array {
  static from(valor, codificacao) {
    if (codificacao === 'base64' || codificacao === 'base64url') {
      let b64 = String(valor).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const binario = atob(b64);
      const out = new BufferDaDemonstracao(binario.length);
      for (let i = 0; i < binario.length; i += 1) out[i] = binario.charCodeAt(i);
      return out;
    }
    const bytes = new TextEncoder().encode(String(valor));
    const out = new BufferDaDemonstracao(bytes.length);
    out.set(bytes);
    return out;
  }

  toString() {
    return new TextDecoder().decode(this);
  }
}

if (typeof globalThis.Buffer === 'undefined') globalThis.Buffer = BufferDaDemonstracao;
