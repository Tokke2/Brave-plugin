/** Build a safe article DOM from untrusted page HTML, without copying active content. */
const ALLOWED = new Set('article section div p h1 h2 h3 h4 h5 h6 ul ol li blockquote pre code strong em b i u s small sub sup br hr figure figcaption img a table thead tbody tfoot tr th td caption'.split(' '));
const DROP = new Set('script style iframe object embed svg math template form input button textarea select video audio canvas link meta base'.split(' '));
const ATTRS = new Set(['alt', 'title', 'colspan', 'rowspan', 'scope', 'width', 'height']);

export function safeArticleUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

export function sanitizeArticle(html, doc = document) {
  const parsed = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const result = doc.createDocumentFragment();
  const copy = (node, parent) => {
    if (node.nodeType === 3) { parent.appendChild(doc.createTextNode(node.nodeValue)); return; }
    if (node.nodeType !== 1) return;
    const tag = node.localName.toLowerCase();
    if (DROP.has(tag) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;
    if (!ALLOWED.has(tag)) { for (const child of node.childNodes) copy(child, parent); return; }
    const element = doc.createElement(tag);
    for (const attribute of node.attributes) {
      const name = attribute.name.toLowerCase();
      if (ATTRS.has(name)) element.setAttribute(name, attribute.value.slice(0, 500));
      if ((tag === 'a' && name === 'href') || (tag === 'img' && name === 'src')) {
        const url = safeArticleUrl(attribute.value);
        if (url) element.setAttribute(name, url);
      }
    }
    for (const child of node.childNodes) copy(child, element);
    parent.appendChild(element);
  };
  for (const child of parsed.body.childNodes) copy(child, result);
  return result;
}
