import { describe, it, expect } from 'vitest';
import { validatePublicWebsiteUrl, extractCleanTextFromHtml } from './websiteSync';

describe('websiteSync', () => {
  it('acepta URLs públicas y agrega https:// si falta', () => {
    expect(validatePublicWebsiteUrl('smartflow-suite.com').toString()).toBe('https://smartflow-suite.com/');
    expect(validatePublicWebsiteUrl('https://miempresa.cr/precios').pathname).toBe('/precios');
  });

  it('bloquea direcciones privadas, localhost y protocolos no permitidos', () => {
    expect(() => validatePublicWebsiteUrl('http://localhost:3000')).toThrow();
    expect(() => validatePublicWebsiteUrl('http://127.0.0.1/admin')).toThrow();
    expect(() => validatePublicWebsiteUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => validatePublicWebsiteUrl('http://192.168.1.1')).toThrow();
    expect(() => validatePublicWebsiteUrl('file:///etc/passwd')).toThrow();
  });

  it('extrae título y texto limpio sin scripts ni estilos', () => {
    const html = `
      <html>
        <head><title>Clínica &amp; Estética</title><style>.x{color:red}</style></head>
        <body>
          <nav>Menu inicio contacto</nav>
          <script>alert("hola")</script>
          <h1>Servicios Dentales</h1>
          <p>Limpieza dental por $45 USD.&nbsp;Horario lunes a viernes.</p>
          <footer>Copyright 2026</footer>
        </body>
      </html>
    `;
    const res = extractCleanTextFromHtml(html);
    expect(res.title).toBe('Clínica & Estética');
    expect(res.text).toContain('Servicios Dentales');
    expect(res.text).toContain('Limpieza dental por $45 USD.');
    expect(res.text).not.toContain('alert');
    expect(res.text).not.toContain('color:red');
    expect(res.text).not.toContain('Copyright 2026');
  });
});
