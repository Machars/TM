/**
 * 轻量 HTML 消毒器：白名单标签 + 属性过滤，供富文本公告渲染使用。
 * 只允许基础排版标签，剥离 script/style/iframe 与事件属性、javascript: 协议等。
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'div', 'span', 'hr',
  'strong', 'b', 'em', 'i', 'u', 's', 'strike',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'img'
])

// 直接整体移除（连同内容），防止样式/脚本泄漏为可见文本
const DROP_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'link', 'meta',
  'form', 'input', 'textarea', 'button', 'select', 'option'
])

const SAFE_HREF = /^(https?:|mailto:|#)/i
const SAFE_SRC = /^(https?:|data:image\/)/i

export function sanitizeHtml(input) {
  if (!input) return ''
  let doc
  try {
    doc = new DOMParser().parseFromString(String(input), 'text/html')
  } catch {
    return ''
  }
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT)
  const nodes = []
  while (walker.nextNode()) nodes.push(walker.currentNode)

  for (const el of nodes) {
    const tag = el.tagName.toLowerCase()
    if (DROP_TAGS.has(tag)) {
      el.remove()
      continue
    }
    if (!ALLOWED_TAGS.has(tag)) {
      // 非白名单元素：保留其文本内容（解包），不渲染标签本身
      el.replaceWith(...Array.from(el.childNodes))
      continue
    }
    // 属性白名单
    const keeps = []
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase()
      const value = (attr.value || '').trim()
      if (tag === 'a' && name === 'href' && SAFE_HREF.test(value)) keeps.push(['href', value])
      else if (tag === 'img' && name === 'src' && SAFE_SRC.test(value)) keeps.push(['src', value])
      else if (tag === 'a' && name === 'target' && value === '_blank') keeps.push(['target', value])
      else if (tag === 'img' && name === 'alt') keeps.push(['alt', value.slice(0, 200)])
    }
    // 移除全部原有属性后重建白名单属性
    for (const attr of Array.from(el.attributes)) el.removeAttribute(attr.name)
    for (const [name, value] of keeps) el.setAttribute(name, value)
    // 外链新窗口打开并加安全标记
    if (tag === 'a' && el.getAttribute('href')) {
      el.setAttribute('target', '_blank')
      el.setAttribute('rel', 'noopener noreferrer')
    }
  }
  return doc.body.innerHTML
}

// 简单缓存，避免列表渲染时反复消毒同一段 HTML
const cache = new Map()
export function safeHtml(html) {
  if (!html) return ''
  if (cache.has(html)) return cache.get(html)
  const out = sanitizeHtml(html)
  if (cache.size > 500) cache.clear()
  cache.set(html, out)
  return out
}
