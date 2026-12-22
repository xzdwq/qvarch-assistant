import { describe, expect, it } from 'vitest'
import { htmlText } from '../../src/shared/web/htmlText'

const BASE = 'https://example.com/docs/page'

describe('a page’s HTML as text for an agent', () => {
  it('takes the title and the main part, not the menus around it', () => {
    const r = htmlText('<html><head><title>Док &amp; гайд</title><style>p{}</style></head><body><nav>Меню</nav><main><h1>Установка</h1><p>Шаг <b>один</b></p></main></body></html>', BASE)
    expect(r.title).toBe('Док & гайд')
    expect(r.text).toBe('# Установка\nШаг один')
  })
  it('keeps links absolute (where to go next — from them), drops anchors and scripts', () => {
    const r = htmlText('<body><p><a href="../api/x.md">API</a> <a href="#top">наверх</a> <a href="javascript:void 0">js</a></p></body>', BASE)
    expect(r.text).toBe('[API](https://example.com/api/x.md) наверх js')
  })
  it('code as it is: lines, indents, signs', () => {
    const r = htmlText('<body><p>Код:</p><pre><code>if (a &lt; b) {\n    go()\n}</code></pre></body>', BASE)
    expect(r.text).toBe('Код:\n```\nif (a < b) {\n    go()\n}\n```')
  })
  it('lists and table rows read as lines; scripts and comments gone', () => {
    const r = htmlText('<body><!-- x --><script>alert(1)</script><ul><li>один</li><li>два</li></ul><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table></body>', BASE)
    expect(r.text).toBe('- один\n- два\n| A | B\n| 1 | 2')
  })
  it('a page built by its scripts reads as (almost) nothing', () => {
    expect(htmlText('<html><body><div id="app"></div><script src="/a.js"></script></body></html>', BASE).text).toBe('')
  })
})
