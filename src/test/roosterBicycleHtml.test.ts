import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const html = readFileSync(resolve(process.cwd(), 'rooster-bicycle.html'), 'utf8');

describe('standalone rooster bicycle page', () => {
  it('provides accessible illustration and Chinese page metadata', () => {
    const dom = new JSDOM(html);
    const { document } = dom.window;

    expect(document.documentElement.lang).toBe('zh-CN');
    expect(document.title).toContain('公鸡');
    expect(document.querySelector('svg[role="img"] title')?.textContent).toContain('自行车');
    expect(document.querySelector('svg[role="img"] desc')?.textContent).toContain('车轮');
    expect(document.querySelector('button[aria-pressed="false"]')).not.toBeNull();
    expect(document.querySelector('#rear-wheel')?.classList.contains('wheel-spin--rear')).toBe(true);
    expect(document.querySelector('#front-wheel')?.classList.contains('wheel-spin--front')).toBe(true);

    dom.window.close();
  });

  it('pauses and resumes the bicycle animation with accessible labels', () => {
    const dom = new JSDOM(html, { runScripts: 'dangerously' });
    const { document } = dom.window;
    const button = document.querySelector<HTMLButtonElement>('#motion-toggle');

    expect(button).not.toBeNull();
    button!.click();
    expect(document.documentElement.classList.contains('is-paused')).toBe(true);
    expect(button!.getAttribute('aria-pressed')).toBe('true');
    expect(button!.getAttribute('aria-label')).toBe('继续骑行');
    expect(document.querySelector('#motion-status')?.textContent).toBe('在路边歇一会儿');

    button!.click();
    expect(document.documentElement.classList.contains('is-paused')).toBe(false);
    expect(button!.getAttribute('aria-pressed')).toBe('false');
    expect(button!.getAttribute('aria-label')).toBe('暂停动画');

    dom.window.close();
  });

  it('is self-contained and respects reduced-motion preferences', () => {
    expect(html).not.toMatch(/<(?:script|link|img)\b[^>]*(?:src|href)=["']https?:\/\//i);
    expect(html).toContain('@media (prefers-reduced-motion: reduce)');
    expect(html).toContain('id="rear-wheel"');
    expect(html).toContain('id="front-wheel"');
  });
});
