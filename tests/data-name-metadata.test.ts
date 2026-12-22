/**
 * `data-name` is not reserved for SimpleCMP: design tools write it as plain
 * metadata. Adobe Illustrator puts `data-name="Layer_1"` on every exported
 * SVG group and gradient, so an inline SVG on a page that loads SimpleCMP
 * must survive applyConsents() untouched. Only elements that carry a gating
 * marker (data-src, data-href, data-type, data-blocked-source, or the state
 * the engine itself writes) belong to a service that is not configured.
 *
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ConsentConfig } from '../src/engine/index.js';
import { getManager, resetManagers } from '../src/engine/index.js';
import '../src/ui/components/contextual-notice.js';

function makeConfig(extra: Partial<ConsentConfig> = {}): ConsentConfig {
  return {
    storageName: 'simplecmp-data-name-metadata-test',
    storageMethod: 'localStorage',
    services: [{ name: 'youtube', purposes: ['marketing'], default: false }],
    ...extra,
  };
}

const ILLUSTRATOR_SVG = `
  <svg id="intro" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="grad" data-name="Unbenannter Verlauf">
        <stop offset="0" stop-color="#b43200"></stop>
      </linearGradient>
    </defs>
    <g id="Ebene_1" data-name="Ebene_1">
      <circle cx="50" cy="50" r="40" fill="url(#grad)"></circle>
    </g>
  </svg>`;

describe('data-name used as foreign metadata', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    resetManagers();
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('leaves an Illustrator SVG with data-name attributes visible', () => {
    document.body.innerHTML = ILLUSTRATOR_SVG;
    const manager = getManager(makeConfig());
    manager.applyConsents();

    const group = document.getElementById('Ebene_1');
    const gradient = document.getElementById('grad');
    expect(group?.getAttribute('style') ?? '').not.toContain('display');
    expect(gradient?.getAttribute('style') ?? '').not.toContain('display');
    expect(group?.hasAttribute('data-original-display')).toBe(false);
  });

  it('inserts no click-to-enable notice next to metadata-only elements', () => {
    document.body.innerHTML = ILLUSTRATOR_SVG;
    const manager = getManager(makeConfig());
    manager.applyConsents();

    expect(document.querySelector('[data-simplecmp-auto-placeholder]')).toBeNull();
  });

  it('still gates an unconfigured embed marked by the server-side rewriter', () => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-name', 'example.org');
    iframe.setAttribute('data-blocked-source', 'host');
    iframe.setAttribute('data-src', 'https://example.org/embed');
    iframe.setAttribute('src', 'about:blank');
    document.body.appendChild(iframe);

    const manager = getManager(makeConfig());
    manager.applyConsents();

    const blocked = document.querySelector<HTMLIFrameElement>('iframe[data-name="example.org"]');
    expect(blocked?.getAttribute('src')).toBe('about:blank');
    expect(blocked?.style.display).toBe('none');
  });

  it('still gates an unconfigured embed once it gets consent', () => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-name', 'example.org');
    iframe.setAttribute('data-blocked-source', 'host');
    iframe.setAttribute('data-src', 'https://example.org/embed');
    iframe.setAttribute('src', 'about:blank');
    document.body.appendChild(iframe);

    const manager = getManager(makeConfig());
    manager.updateConsent('example.org', true);
    manager.applyConsents();

    const active = document.querySelector<HTMLIFrameElement>('iframe[data-name="example.org"]');
    expect(active?.getAttribute('src')).toBe('https://example.org/embed');
  });

  it('keeps hiding marker-less elements of a configured service (Klaro contract)', () => {
    const div = document.createElement('div');
    div.setAttribute('data-name', 'youtube');
    div.textContent = 'Shown only with YouTube consent';
    document.body.appendChild(div);

    const manager = getManager(makeConfig());
    manager.applyConsents();

    expect(div.style.display).toBe('none');
  });

  it('touches only the gated element when metadata shares its name', () => {
    document.body.innerHTML = `
      <div><svg><g id="meta" data-name="example.org"></g></svg></div>
      <iframe id="embed" data-name="example.org" data-blocked-source="host"
        data-src="https://example.org/embed" src="about:blank"></iframe>`;
    const manager = getManager(makeConfig());
    manager.applyConsents();

    expect(document.getElementById('meta')?.getAttribute('style') ?? '').not.toContain('display');
    const embed = document.querySelector<HTMLIFrameElement>('iframe[data-name="example.org"]');
    expect(embed?.style.display).toBe('none');
  });
});
