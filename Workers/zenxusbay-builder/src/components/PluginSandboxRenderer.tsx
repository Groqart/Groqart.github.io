import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertTriangle, Code2 } from 'lucide-react';
import {
  CartItem,
  PageTemplateId,
  ProductSku,
  StorePlugin,
  ThemeTokens,
} from '../engine/types';
import {
  compilePluginForSandbox,
  validatePluginCodeSecurity,
} from '../engine/pluginEngine';
import { eventLogger } from '../engine/eventLogger';

export interface StoreSdkValue {
  catalog: ProductSku[];
  cart: CartItem[];
  themeTokens: ThemeTokens;
  getSkuById: (id?: string) => ProductSku | undefined;
  addToCart: (sku: ProductSku, size?: string, variantId?: string) => void;
  navigate: (page: PageTemplateId, skuId?: string) => void;
}

const StoreSdkContext = createContext<StoreSdkValue | null>(null);

export const StoreSdkProvider: React.FC<{
  value: StoreSdkValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <StoreSdkContext.Provider value={value}>{children}</StoreSdkContext.Provider>
);

export function useStoreSdk(): StoreSdkValue {
  const ctx = useContext(StoreSdkContext);
  if (!ctx) {
    throw new Error('useStoreSdk must be used within StoreSdkProvider');
  }
  return ctx;
}

const SANDBOX_UTILITY_CSS = `
*,*::before,*::after{box-sizing:border-box;border-width:0;border-style:solid;border-color:#e4e4e7}
html,body{margin:0;padding:0;background:transparent;font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden}
button,input,select,textarea{font:inherit;color:inherit;background:transparent}
button{cursor:pointer}
img,svg{display:block;max-width:100%}
.flex{display:flex}.inline-flex{display:inline-flex}.inline-block{display:inline-block}.block{display:block}.hidden{display:none}
.grid{display:grid}.grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}
@media(min-width:640px){.sm\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.sm\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.sm\\:text-xl{font-size:1.25rem;line-height:1.75rem}.sm\\:text-sm{font-size:0.875rem;line-height:1.25rem}}
@media(min-width:768px){.md\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.md\\:grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.md\\:grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}.flex-1{flex:1 1 0%}.shrink-0{flex-shrink:0}
.items-center{align-items:center}.items-start{align-items:flex-start}.items-end{align-items:flex-end}.items-baseline{align-items:baseline}
.justify-between{justify-content:space-between}.justify-center{justify-content:center}
.gap-1{gap:0.25rem}.gap-1\\.5{gap:0.375rem}.gap-2{gap:0.5rem}.gap-2\\.5{gap:0.625rem}.gap-3{gap:0.75rem}.gap-4{gap:1rem}.gap-5{gap:1.25rem}.gap-6{gap:1.5rem}
.space-y-1>*+*{margin-top:0.25rem}.space-y-1\\.5>*+*{margin-top:0.375rem}.space-y-2>*+*{margin-top:0.5rem}.space-y-2\\.5>*+*{margin-top:0.625rem}.space-y-3>*+*{margin-top:0.75rem}.space-y-4>*+*{margin-top:1rem}
.mt-0\\.5{margin-top:0.125rem}.mt-1{margin-top:0.25rem}.mt-2{margin-top:0.5rem}.mt-auto{margin-top:auto}.ml-1{margin-left:0.25rem}.ml-2{margin-left:0.5rem}.mr-1{margin-right:0.25rem}.mx-auto{margin-left:auto;margin-right:auto}
.p-2{padding:0.5rem}.p-3{padding:0.75rem}.p-4{padding:1rem}.p-5{padding:1.25rem}.p-6{padding:1.5rem}
.px-1\\.5{padding-left:0.375rem;padding-right:0.375rem}.px-2{padding-left:0.5rem;padding-right:0.5rem}.px-3{padding-left:0.75rem;padding-right:0.75rem}.px-3\\.5{padding-left:0.875rem;padding-right:0.875rem}.px-4{padding-left:1rem;padding-right:1rem}.px-5{padding-left:1.25rem;padding-right:1.25rem}.px-6{padding-left:1.5rem;padding-right:1.5rem}
.py-0\\.5{padding-top:0.125rem;padding-bottom:0.125rem}.py-1{padding-top:0.25rem;padding-bottom:0.25rem}.py-1\\.5{padding-top:0.375rem;padding-bottom:0.375rem}.py-2{padding-top:0.5rem;padding-bottom:0.5rem}.py-2\\.5{padding-top:0.625rem;padding-bottom:0.625rem}.py-3{padding-top:0.75rem;padding-bottom:0.75rem}.py-4{padding-top:1rem;padding-bottom:1rem}.py-5{padding-top:1.25rem;padding-bottom:1.25rem}
.pt-1{padding-top:0.25rem}.pt-2{padding-top:0.5rem}.pb-1{padding-bottom:0.25rem}.pb-3{padding-bottom:0.75rem}
.w-full{width:100%}.w-auto{width:auto}.w-2{width:0.5rem}.w-3{width:0.75rem}.w-4{width:1rem}.w-6{width:1.5rem}.w-7{width:1.75rem}.w-8{width:2rem}
.h-full{height:100%}.h-2{height:0.5rem}.h-3{height:0.75rem}.h-4{height:1rem}.h-6{height:1.5rem}.h-7{height:1.75rem}.h-8{height:2rem}.h-32{height:8rem}.h-48{height:12rem}
.min-w-0{min-width:0}.min-h-\\[180px\\]{min-height:180px}.min-h-\\[210px\\]{min-height:210px}.max-h-full{max-height:100%}.max-w-md{max-width:28rem}.max-w-lg{max-width:32rem}.max-w-4xl{max-width:56rem}
.aspect-\\[4\\/3\\]{aspect-ratio:4 / 3}
.relative{position:relative}.absolute{position:absolute}.inset-0{inset:0}.top-2{top:0.5rem}.left-2{left:0.5rem}.z-10{z-index:10}
.overflow-hidden{overflow:hidden}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.border{border-width:1px}.border-2{border-width:2px}.border-t{border-top-width:1px}
.rounded{border-radius:0.25rem}.rounded-md{border-radius:0.375rem}.rounded-lg{border-radius:0.5rem}.rounded-xl{border-radius:0.75rem}.rounded-full{border-radius:9999px}
.text-left{text-align:left}.text-center{text-align:center}
.text-\\[9px\\]{font-size:9px;line-height:1.2}.text-\\[10px\\]{font-size:10px;line-height:1.3}.text-\\[11px\\]{font-size:11px;line-height:1.4}.text-xs{font-size:0.75rem;line-height:1.1rem}.text-sm{font-size:0.875rem;line-height:1.25rem}.text-base{font-size:1rem;line-height:1.5rem}.text-lg{font-size:1.125rem;line-height:1.75rem}.text-xl{font-size:1.25rem;line-height:1.75rem}.text-2xl{font-size:1.5rem;line-height:2rem}
.font-medium{font-weight:500}.font-semibold{font-weight:600}.font-bold{font-weight:700}.font-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace}
.uppercase{text-transform:uppercase}.tracking-tight{letter-spacing:-0.025em}.tracking-wide{letter-spacing:0.025em}.tracking-wider{letter-spacing:0.05em}.tracking-widest{letter-spacing:0.1em}
.leading-tight{line-height:1.25}.leading-relaxed{line-height:1.6}.line-through{text-decoration-line:line-through}.tabular-nums{font-variant-numeric:tabular-nums}
.object-cover{object-fit:cover}.object-contain{object-fit:contain}
.text-white{color:#ffffff}.text-zinc-200{color:#e4e4e7}.text-zinc-300{color:#d4d4d8}.text-zinc-400{color:#a1a1aa}.text-zinc-500{color:#71717a}.text-zinc-600{color:#52525b}.text-zinc-700{color:#3f3f46}.text-zinc-800{color:#27272a}.text-zinc-900{color:#18181b}.text-zinc-950{color:#09090b}
.text-amber-500{color:#f59e0b}.text-amber-600{color:#d97706}.text-rose-400{color:#fb7185}.text-emerald-400{color:#34d399}.text-emerald-600{color:#059669}.text-emerald-800{color:#065f46}.text-blue-600{color:#2563eb}
.bg-white{background-color:#ffffff}.bg-white\\/10{background-color:rgba(255,255,255,0.1)}.bg-white\\/15{background-color:rgba(255,255,255,0.15)}
.bg-zinc-50{background-color:#fafafa}.bg-zinc-100{background-color:#f4f4f5}.bg-zinc-900{background-color:#18181b}.bg-zinc-950{background-color:#09090b}
.bg-emerald-50{background-color:#ecfdf5}.bg-emerald-600{background-color:#059669}.bg-blue-50{background-color:#eff6ff}.bg-blue-600{background-color:#2563eb}
.border-zinc-200{border-color:#e4e4e7}.border-zinc-300{border-color:#d4d4d8}.border-zinc-900{border-color:#18181b}.border-emerald-200{border-color:#a7f3d0}.border-blue-500{border-color:#3b82f6}
.shadow-sm{box-shadow:0 1px 2px 0 rgba(0,0,0,0.05)}.shadow-md{box-shadow:0 4px 6px -1px rgba(0,0,0,0.1)}
.transition-opacity{transition:opacity 150ms ease}.hover\\:opacity-90:hover{opacity:0.9}.disabled\\:opacity-40:disabled{opacity:0.4}.disabled\\:opacity-50:disabled{opacity:0.5}
`;

function buildSandboxSrcDoc(compiledCode: string, token: string): string {
  const safeCodeLiteral = JSON.stringify(compiledCode);
  const safeTokenLiteral = JSON.stringify(token);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>${SANDBOX_UTILITY_CSS}</style>
</head>
<body>
<div id="root"></div>
<script>
(function () {
  var TOKEN = ${safeTokenLiteral};
  var COMPILED_CODE = ${safeCodeLiteral};
  var rootEl = document.getElementById('root');
  var hostState = {
    props: {},
    sku: undefined,
    catalog: [],
    cart: [],
    themeTokens: {},
    baseOrigin: ''
  };
  var hooks = [];
  var effects = [];
  var hookIndex = 0;
  var PluginComp = null;
  var fatalError = null;
  var renderQueued = false;

  function post(type, payload) {
    try {
      window.parent.postMessage(Object.assign({ type: type, token: TOKEN }, payload || {}), '*');
    } catch (_) {}
  }

  function reportError(err) {
    var msg = err && err.message ? String(err.message) : String(err || 'Unknown sandbox error');
    var stack = err && err.stack ? String(err.stack) : '';
    fatalError = msg;
    post('PLUGIN_ERROR', { message: msg, stack: stack });
  }

  function resolveUrl(src) {
    if (!src || typeof src !== 'string') return src;
    if (src.startsWith('/') && hostState.baseOrigin) {
      return hostState.baseOrigin + src;
    }
    return src;
  }

  function Fragment(p) {
    return p && p.children ? p.children : null;
  }

  function createElement(type, props) {
    var children = [];
    for (var i = 2; i < arguments.length; i++) {
      children.push(arguments[i]);
    }
    var nextProps = props ? Object.assign({}, props) : {};
    if (children.length === 1) {
      nextProps.children = children[0];
    } else if (children.length > 1) {
      nextProps.children = children;
    }
    return { $$vnode: true, type: type, props: nextProps };
  }

  var ReactRuntime = {
    createElement: createElement,
    Fragment: Fragment
  };

  function useState(initial) {
    var idx = hookIndex++;
    if (idx >= hooks.length) {
      hooks[idx] = typeof initial === 'function' ? initial() : initial;
    }
    var setState = function (next) {
      var prev = hooks[idx];
      var resolved = typeof next === 'function' ? next(prev) : next;
      if (!Object.is(prev, resolved)) {
        hooks[idx] = resolved;
        scheduleRender();
      }
    };
    return [hooks[idx], setState];
  }

  function depsChanged(prevDeps, nextDeps) {
    if (!prevDeps || !nextDeps || prevDeps.length !== nextDeps.length) return true;
    for (var i = 0; i < nextDeps.length; i++) {
      if (!Object.is(prevDeps[i], nextDeps[i])) return true;
    }
    return false;
  }

  function useEffect(effectFn, deps) {
    var idx = hookIndex++;
    var prev = hooks[idx];
    var changed = !prev || depsChanged(prev.deps, deps);
    hooks[idx] = {
      deps: deps,
      cleanup: prev ? prev.cleanup : undefined
    };
    if (changed) {
      effects.push({ idx: idx, fn: effectFn });
    }
  }

  function useMemo(factory, deps) {
    var idx = hookIndex++;
    var prev = hooks[idx];
    if (!prev || depsChanged(prev.deps, deps)) {
      var val = factory();
      hooks[idx] = { value: val, deps: deps };
      return val;
    }
    return prev.value;
  }

  function useCatalog() {
    return {
      catalog: hostState.catalog || [],
      getSkuById: function (id) {
        if (!id) return undefined;
        var list = hostState.catalog || [];
        for (var i = 0; i < list.length; i++) {
          if (list[i].id === id) return list[i];
        }
        return undefined;
      }
    };
  }

  function useCart() {
    var list = hostState.cart || [];
    var count = 0;
    for (var i = 0; i < list.length; i++) {
      count += list[i].quantity || 0;
    }
    return {
      cart: list,
      itemCount: count,
      addToCart: function (sku, size, variantId) {
        if (!sku) return;
        post('PLUGIN_ADD_TO_CART', {
          skuId: sku.id,
          size: size,
          variantId: variantId
        });
      }
    };
  }

  function useThemeTokens() {
    return hostState.themeTokens || {};
  }

  function navigate(page, skuId) {
    post('PLUGIN_NAVIGATE', { page: page, skuId: skuId });
  }

  function submitLead(payload) {
    post('PLUGIN_SUBMIT_LEAD', { payload: payload });
  }

  function ProductArtwork(p) {
    var sku = p && p.sku;
    var className = (p && p.className) || 'max-h-full w-auto object-contain';
    if (!sku) return null;
    if (sku.customImageUrl) {
      return createElement('img', {
        src: resolveUrl(sku.customImageUrl),
        alt: sku.title || 'Product',
        className: className
      });
    }
    return createElement(
      'svg',
      { viewBox: '0 0 120 90', className: className, role: 'img', 'aria-label': sku.title || 'SKU' },
      createElement('rect', { x: 8, y: 8, width: 104, height: 74, rx: 10, fill: '#0f172a' }),
      createElement('rect', { x: 18, y: 18, width: 84, height: 54, rx: 6, fill: '#1e293b' }),
      createElement('circle', { cx: 60, cy: 40, r: 14, fill: '#38bdf8' }),
      createElement('rect', { x: 34, y: 60, width: 52, height: 5, rx: 2.5, fill: '#94a3b8' })
    );
  }

  var UNITLESS_CSS = {
    opacity: 1, fontWeight: 1, zIndex: 1, lineHeight: 1, flex: 1, flexGrow: 1, flexShrink: 1, zoom: 1
  };

  function applyStyle(el, styleObj) {
    if (!styleObj || typeof styleObj !== 'object') return;
    var keys = Object.keys(styleObj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var v = styleObj[k];
      if (v === undefined || v === null) continue;
      if (typeof v === 'number' && !UNITLESS_CSS[k]) {
        el.style[k] = v + 'px';
      } else {
        el.style[k] = String(v);
      }
    }
  }

  function renderVNode(node, isSvgCtx) {
    if (node === null || node === undefined || node === false || node === true) {
      return null;
    }
    if (Array.isArray(node)) {
      var frag = document.createDocumentFragment();
      for (var i = 0; i < node.length; i++) {
        var childDom = renderVNode(node[i], isSvgCtx);
        if (childDom) frag.appendChild(childDom);
      }
      return frag;
    }
    if (typeof node === 'string' || typeof node === 'number') {
      return document.createTextNode(String(node));
    }
    if (!node || typeof node !== 'object') return null;

    if (node.type === Fragment) {
      return renderVNode(node.props ? node.props.children : null, isSvgCtx);
    }

    if (typeof node.type === 'function') {
      return renderVNode(node.type(node.props || {}), isSvgCtx);
    }

    if (typeof node.type !== 'string') return null;

    var tag = node.type;
    var nextSvg = isSvgCtx || tag === 'svg';
    var el = nextSvg
      ? document.createElementNS('http://www.w3.org/2000/svg', tag)
      : document.createElement(tag);

    var p = node.props || {};
    var propKeys = Object.keys(p);
    for (var j = 0; j < propKeys.length; j++) {
      var key = propKeys[j];
      var val = p[key];
      if (key === 'children' || key === 'key' || key === 'ref' || val === undefined || val === null) {
        continue;
      }
      if (key === 'className') {
        if (nextSvg) {
          el.setAttribute('class', String(val));
        } else {
          el.className = String(val);
        }
      } else if (key === 'style') {
        applyStyle(el, val);
      } else if (key.indexOf('on') === 0 && typeof val === 'function') {
        var evtName = key.slice(2).toLowerCase();
        if (evtName === 'doubleclick') evtName = 'dblclick';
        if (evtName === 'change' && (tag === 'input' || tag === 'textarea')) {
          el.addEventListener('input', val);
        } else {
          el.addEventListener(evtName, val);
        }
      } else if (key === 'disabled' || key === 'checked' || key === 'readOnly') {
        if (val) el.setAttribute(key.toLowerCase(), '');
        el[key] = Boolean(val);
      } else if (key === 'src' && tag === 'img') {
        el.setAttribute('src', resolveUrl(String(val)));
      } else if (key === 'value' && (tag === 'input' || tag === 'textarea' || tag === 'select')) {
        el.value = String(val);
      } else if (typeof val !== 'boolean' || val === true) {
        var attrName = key === 'htmlFor' ? 'for' : key;
        el.setAttribute(attrName, val === true ? '' : String(val));
      }
    }

    if (p.children !== undefined && p.children !== null) {
      var renderedChildren = renderVNode(p.children, nextSvg);
      if (renderedChildren) el.appendChild(renderedChildren);
    }
    return el;
  }

  function flushEffects() {
    var pending = effects.slice();
    effects = [];
    for (var i = 0; i < pending.length; i++) {
      var item = pending[i];
      var slot = hooks[item.idx];
      if (slot && typeof slot.cleanup === 'function') {
        try { slot.cleanup(); } catch (_) {}
      }
      try {
        var cleanup = item.fn();
        if (slot) slot.cleanup = typeof cleanup === 'function' ? cleanup : undefined;
      } catch (err) {
        reportError(err);
      }
    }
  }

  function measureHeight() {
    var h = Math.ceil(document.documentElement.scrollHeight || (rootEl ? rootEl.scrollHeight : 0) || 64);
    post('PLUGIN_RESIZE', { height: Math.max(40, h) });
  }

  function renderNow() {
    renderQueued = false;
    if (fatalError || !PluginComp || !rootEl) return;
    try {
      hookIndex = 0;
      effects = [];
      var vnode = PluginComp({
        props: hostState.props || {},
        sku: hostState.sku
      });
      var dom = renderVNode(vnode, false);
      var activeEl = document.activeElement;
      var focusInfo = null;
      if (activeEl && rootEl.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        var allInputs = rootEl.querySelectorAll('input,textarea');
        var activeIdx = Array.prototype.indexOf.call(allInputs, activeEl);
        focusInfo = { idx: activeIdx, selStart: activeEl.selectionStart, selEnd: activeEl.selectionEnd };
      }
      rootEl.innerHTML = '';
      if (dom) rootEl.appendChild(dom);
      if (focusInfo && focusInfo.idx >= 0) {
        var nextInputs = rootEl.querySelectorAll('input,textarea');
        var target = nextInputs[focusInfo.idx];
        if (target) {
          target.focus();
          try {
            if (typeof focusInfo.selStart === 'number') {
              target.setSelectionRange(focusInfo.selStart, focusInfo.selEnd);
            }
          } catch (_) {}
        }
      }
      flushEffects();
      measureHeight();
    } catch (err) {
      reportError(err);
    }
  }

  function scheduleRender() {
    if (renderQueued || fatalError) return;
    renderQueued = true;
    Promise.resolve().then(renderNow);
  }

  function compileAndBoot() {
    try {
      var factory = new Function(
        'React',
        'useState',
        'useEffect',
        'useMemo',
        'useCatalog',
        'useCart',
        'useThemeTokens',
        'navigate',
        'ProductArtwork',
        'submitLead',
        COMPILED_CODE
      );
      var Comp = factory(
        ReactRuntime,
        useState,
        useEffect,
        useMemo,
        useCatalog,
        useCart,
        useThemeTokens,
        navigate,
        ProductArtwork,
        submitLead
      );
      if (typeof Comp !== 'function') {
        throw new Error('Plugin must export a default React component function.');
      }
      PluginComp = Comp;
      renderNow();
    } catch (err) {
      reportError(err);
    }
  }

  window.addEventListener('error', function (evt) {
    reportError(evt.error || new Error(evt.message || 'Sandbox runtime exception'));
  });

  document.addEventListener('click', function () {
    post('PLUGIN_CLICK', {});
  });

  if (typeof ResizeObserver !== 'undefined' && rootEl) {
    var ro = new ResizeObserver(function () {
      measureHeight();
    });
    ro.observe(rootEl);
  }

  window.addEventListener('message', function (evt) {
    var data = evt.data;
    if (!data || data.token !== TOKEN) return;
    if (data.type === 'INIT_PLUGIN' || data.type === 'UPDATE_PROPS') {
      hostState.props = data.props || {};
      hostState.sku = data.sku;
      hostState.catalog = data.catalog || [];
      hostState.cart = data.cart || [];
      hostState.themeTokens = data.themeTokens || {};
      if (data.baseOrigin) hostState.baseOrigin = data.baseOrigin;
      if (!PluginComp && !fatalError) {
        compileAndBoot();
      } else {
        renderNow();
      }
    }
  });

  post('PLUGIN_READY', {});
})();
</script>
</body>
</html>`;
}

interface PluginSandboxRendererProps {
  plugin: StorePlugin;
  props: Record<string, any>;
  sku?: ProductSku;
  onOpenIde?: () => void;
  onSelectNode?: () => void;
}

export const PluginSandboxRenderer: React.FC<PluginSandboxRendererProps> = ({
  plugin,
  props: pluginProps,
  sku,
  onOpenIde,
  onSelectNode,
}) => {
  const sdk = useStoreSdk();
  const instanceId = useId();
  const sandboxToken = useMemo(
    () => `sb-${plugin.id}-${instanceId.replace(/[^a-zA-Z0-9_-]/g, '')}`,
    [plugin.id, instanceId],
  );

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeHeight, setIframeHeight] = useState<number>(120);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const compiled = useMemo(() => {
    const sec = validatePluginCodeSecurity(plugin.sourceCode);
    if (!sec.valid) {
      return {
        compiledCode: null as string | null,
        compileError: {
          message: `Security policy blocked execution: ${sec.violations.join(' ')}`,
          line: undefined as number | undefined,
        },
      };
    }

    const res = compilePluginForSandbox(plugin.sourceCode, `${plugin.id}.tsx`);
    if (res.error || !res.compiledCode) {
      return {
        compiledCode: null as string | null,
        compileError: res.error ?? { message: 'Empty plugin output' },
      };
    }

    return {
      compiledCode: res.compiledCode,
      compileError: null,
    };
  }, [plugin.id, plugin.sourceCode]);

  const compileErrorMessage = compiled.compileError?.message;
  const compileErrorLine = compiled.compileError?.line;

  useEffect(() => {
    if (!compileErrorMessage) return;
    eventLogger.error(
      'PluginSandbox',
      `Compile error in "${plugin.name}"${compileErrorLine ? ` (L${compileErrorLine})` : ''}: ${compileErrorMessage}`,
      { pluginId: plugin.id, line: compileErrorLine },
    );
  }, [compileErrorLine, compileErrorMessage, plugin.id, plugin.name]);

  useEffect(() => {
    setRuntimeError(null);
  }, [plugin.id, plugin.sourceCode, plugin.version]);

  const srcDoc = useMemo(() => {
    if (!compiled.compiledCode) return '';
    return buildSandboxSrcDoc(compiled.compiledCode, sandboxToken);
  }, [compiled.compiledCode, sandboxToken]);

  const sendPayloadToIframe = useMemo(
    () => (type: 'INIT_PLUGIN' | 'UPDATE_PROPS') => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(
        {
          type,
          token: sandboxToken,
          props: pluginProps,
          sku,
          catalog: sdk.catalog,
          cart: sdk.cart,
          themeTokens: sdk.themeTokens,
          baseOrigin: typeof window !== 'undefined' ? window.location.origin : '',
        },
        '*',
      );
    },
    [sandboxToken, pluginProps, sku, sdk.catalog, sdk.cart, sdk.themeTokens],
  );

  useEffect(() => {
    if (!compiled.compiledCode || runtimeError) return;
    sendPayloadToIframe('UPDATE_PROPS');
  }, [compiled.compiledCode, runtimeError, sendPayloadToIframe]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== 'object' || data.token !== sandboxToken) return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;

      switch (data.type) {
        case 'PLUGIN_READY': {
          sendPayloadToIframe('INIT_PLUGIN');
          break;
        }
        case 'PLUGIN_RESIZE': {
          if (typeof data.height === 'number' && Number.isFinite(data.height)) {
            setIframeHeight(Math.max(40, Math.min(1800, Math.ceil(data.height))));
          }
          break;
        }
        case 'PLUGIN_ADD_TO_CART': {
          const targetSku = sdk.getSkuById(data.skuId);
          if (targetSku) {
            sdk.addToCart(targetSku, data.size, data.variantId);
          }
          break;
        }
        case 'PLUGIN_NAVIGATE': {
          if (data.page) {
            sdk.navigate(data.page, data.skuId);
          }
          break;
        }
        case 'PLUGIN_SUBMIT_LEAD': {
          const payload = data.payload && typeof data.payload === 'object' ? data.payload : null;
          if (payload) {
            eventLogger.info('LeadForm', 'Lead captured in preview', payload);
          }
          break;
        }
        case 'PLUGIN_CLICK': {
          onSelectNode?.();
          break;
        }
        case 'PLUGIN_ERROR': {
          const msg = String(data.message || 'Unknown sandbox runtime error');
          setRuntimeError(msg);
          eventLogger.error(
            'PluginRuntime',
            `Runtime error in "${plugin.name}": ${msg}`,
            {
              pluginId: plugin.id,
              pluginName: plugin.name,
              errorMessage: msg,
              stack: typeof data.stack === 'string' ? data.stack.split('\n').slice(0, 4) : undefined,
            },
          );
          break;
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [sandboxToken, sendPayloadToIframe, sdk, onSelectNode, plugin.id, plugin.name]);

  if (compiled.compileError) {
    return (
      <div
        data-testid="plugin-compile-error"
        className="rounded-lg border border-rose-500/40 bg-rose-950/90 text-rose-100 p-3 text-xs space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-rose-200">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>
              Plugin Error · {plugin.name}
              {compiled.compileError.line ? ` (Line ${compiled.compileError.line})` : ''}
            </span>
          </div>
          {onOpenIde && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenIde();
              }}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-medium flex items-center gap-1"
            >
              <Code2 className="w-3 h-3" />
              <span>Edit Code</span>
            </button>
          )}
        </div>
        <pre className="font-mono text-[11px] text-rose-200/90 whitespace-pre-wrap break-words bg-black/30 rounded p-2">
          {compiled.compileError.message}
        </pre>
      </div>
    );
  }

  if (runtimeError) {
    return (
      <div
        data-testid="plugin-error-boundary"
        className="rounded-lg border border-rose-500/40 bg-rose-950/90 text-rose-100 p-3 text-xs space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-rose-200">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <span>Plugin Runtime Error · {plugin.name}</span>
          </div>
          {onOpenIde && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenIde();
              }}
              className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-medium flex items-center gap-1"
            >
              <Code2 className="w-3 h-3" />
              <span>Fix in IDE</span>
            </button>
          )}
        </div>
        <pre className="font-mono text-[11px] text-rose-200/90 whitespace-pre-wrap break-words bg-black/30 rounded p-2">
          {runtimeError}
        </pre>
      </div>
    );
  }

  return (
    <iframe
      ref={iframeRef}
      key={`${plugin.id}:${plugin.version}:${compiled.compiledCode?.length ?? 0}`}
      sandbox="allow-scripts allow-forms"
      title={`Plugin Sandbox: ${plugin.name}`}
      data-testid={`plugin-sandbox-iframe-${plugin.id}`}
      srcDoc={srcDoc}
      style={{ height: `${iframeHeight}px` }}
      className="w-full border-0 bg-transparent block overflow-hidden"
    />
  );
};
