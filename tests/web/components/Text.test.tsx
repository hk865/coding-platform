/**
 * The text parts (polish.md “文字件”, decision 121-178): Markdown, InlineText, Code and StructuredOutput. The four
 * Markdown safety cases are old `tests/app/session-rendering.test.ts`'s (structure, injected HTML, link schemes, remote
 * images), checked on the drawn elements instead of an HTML string; links keep only http and https (polish.md).
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { marked } from 'marked';
import { describe, expect, it, vi } from 'vitest';
import { Code, InlineText, Markdown, StructuredOutput } from '../../../src/web/components/Text/index.js';
import { structuredOf } from '../../../src/web/view-model/text.js';

const md = (text: string) => render(<Markdown text={text} />).container;

describe('Markdown', () => {
  it('draws the structure as elements, a heading as one plain bold line, and a single newline as a break', () => {
    const box = md(['# 标题', '', '段落 **粗体** 与 `inline`', '第二行', '', '- 一', '- 二', '', '> 引用', '', '```ts', 'const x = 1;', '```',
      '', '| a | b |', '| - | - |', '| 1 | 2 |'].join('\n'));
    expect(screen.getByText('标题').tagName).toBe('P');
    expect(box.textContent).not.toMatch(/[#*`|]/);
    expect(screen.getByText('粗体').tagName).toBe('STRONG');
    expect(screen.getByText('inline').tagName).toBe('CODE');
    expect(box.querySelector('br')).not.toBeNull();
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['一', '二']);
    expect(box.querySelector('blockquote')?.textContent).toBe('引用');
    expect(box.querySelector('pre')?.textContent).toBe('const x = 1;');
    expect(within(screen.getByRole('table')).getAllByRole('cell').map((c) => c.textContent)).toEqual(['1', '2']);
  });

  it('shows injected HTML as text and never as markup', () => {
    const box = md('<script>alert(1)</script>\n\n<img src=x onerror=alert(2)> and ![`<img src=x onerror=alert(2)>`](https://example.com/x.png)');
    expect(box.querySelector('script, img')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
  });

  it('keeps an href only for http and https; every other or obfuscated scheme is plain text', () => {
    const safe = md('[https](https://example.com/a) [http](http://example.com)');
    expect([...safe.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://example.com/a', 'http://example.com']);
    for (const to of ['mailto:a@b.c', 'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java&#115;cript:alert(1)', 'java\t&#9;script:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=', 'vbscript:msgbox(1)', 'ftp://example.com/x', `java${String.fromCharCode(0)}script:alert(1)`]) {
      expect(md(`[x](${to})`).querySelector('[href]')).toBeNull();
    }
  });

  it('never loads a remote image: its words stay', () => {
    const box = md('![remote](https://evil.example/x.png)');
    expect(box.querySelector('img')).toBeNull();
    expect(box.textContent).toBe('remote');
  });

  it('B14 named entities read as their characters, like the numeric ones; a code block’s bar names its language’s first word', () => {
    const box = md('a &amp; b &lt;c&gt; &#38; d\n\n```ts title=x\nconst a = 1;\n```');
    expect([box.querySelector('p')?.textContent, box.querySelector('.code-lang')?.textContent]).toEqual(['a & b <c> & d', 'ts']);
    expect(render(<InlineText text={'a &amp; b'} />).container.textContent).toBe('a & b');
  });
});

describe('InlineText and Code', () => {
  it('InlineText keeps inline code and bold, drops block marks and joins a list with “ · ”', () => {
    const { container } = render(<InlineText text={'**粗** 与 `x`\n\n- 一\n- 二'} />);
    expect(container.textContent).toBe('粗 与 x 一 · 二');
    expect(container.querySelector('strong')?.textContent).toBe('粗');
    expect(container.querySelector('code')?.textContent).toBe('x');
    expect(container.querySelector('li, p')).toBeNull();
  });

  it('D9 InlineText lexes its text once however often it is drawn', () => {
    const lexer = vi.spyOn(marked, 'lexer');
    const { rerender } = render(<InlineText text="x" />);
    rerender(<InlineText text="x" />);
    expect(lexer).toHaveBeenCalledTimes(1);
    lexer.mockRestore();
  });

  it('a command past three lines folds behind 展开; 复制 copies all of it', async () => {
    const user = userEvent.setup();
    const { container } = render(<Code text={'a\nb\nc\nd'} />);
    expect(container.querySelector('pre')?.textContent).toBe('a\nb\nc');
    await user.click(screen.getByRole('button', { name: '展开（共 4 行）' }));
    expect(container.querySelector('pre')?.textContent).toBe('a\nb\nc\nd');
    await user.click(screen.getByRole('button', { name: '复制' }));
    expect(await navigator.clipboard.readText()).toBe('a\nb\nc\nd');
  });

  it('one long command that wraps past three lines folds behind 展开 too (its box measured taller than three)', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(66);
    const { container } = render(<Code text={'node -e ' + 'x'.repeat(300)} />);
    await user.click(screen.getByRole('button', { name: '展开' }));
    expect(container.querySelector('.code-box')).toHaveClass('is-open');
    expect(screen.getByRole('button', { name: '收起' })).toHaveAttribute('aria-expanded', 'true');
    vi.restoreAllMocks();
  });

  it('a fenced block scrolls until 换行 is pressed', async () => {
    const user = userEvent.setup();
    const { container } = render(<Code text="x" lang="ts" block />);
    const wrap = screen.getByRole('button', { name: '换行' });
    expect(wrap).toHaveAttribute('aria-pressed', 'false');
    await user.click(wrap);
    expect(wrap).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.code-box')).toHaveClass('is-wrap');
  });
});

describe('StructuredOutput', () => {
  const draw = (text: string, command?: string) => {
    const value = structuredOf(text);
    if (value.kind === 'text') throw new Error('not structured');
    return render(<StructuredOutput value={value} command={command} />).container;
  };

  it('a plan: its summary as Markdown, the task titles, the checks it installs, the whole output folded', () => {
    const box = draw(JSON.stringify({ schemaVersion: 2, kind: 'plan', summary: '只改 **README**', plan: { tasks: [{ title: '追加一行' }] },
      setup: { checks: [{}, {}] } }));
    expect(screen.getByText('README').tagName).toBe('STRONG');
    expect(within(screen.getByRole('list', { name: '候选任务' })).getByRole('listitem')).toHaveTextContent('追加一行');
    expect(screen.getByText('采用后会装上 2 条检查')).toBeInTheDocument();
    expect(box.querySelector('details:not([open]) > summary')?.textContent).toBe('完整结构化输出');
  });

  it('open questions are listed; unknown JSON is one fold that counts its characters', () => {
    draw(JSON.stringify({ schemaVersion: 2, kind: 'needs_decision', summary: '要你定', questions: ['抛错还是 `?? 0`？'] }));
    expect(within(screen.getByRole('list', { name: '需要你确认' })).getByRole('listitem')).toHaveTextContent('抛错还是 ?? 0？');
    expect(screen.getByText('?? 0').tagName).toBe('CODE');
    expect(draw('{"a":1}').querySelector('summary')?.textContent).toBe('结构化输出（7 字）');
  });

  it('a check report: the command, result, exit code, seconds and the output tail', () => {
    draw(JSON.stringify({ kind: 'registered-check-report', checkId: 'node-test', outcome: 'PASS', observation: { exitCode: 0,
      startedAt: '2026-11-28T11:00:00Z', finishedAt: '2026-11-28T11:00:03Z', stdout: { text: 'ok 1\n' }, stderr: { text: '' } } }), 'node --test');
    expect(screen.getByText('node --test')).toBeInTheDocument();
    expect(screen.getByText('通过，退出码 0，3 秒')).toBeInTheDocument();
    expect(screen.getByText('ok 1')).toBeInTheDocument();
  });
});
