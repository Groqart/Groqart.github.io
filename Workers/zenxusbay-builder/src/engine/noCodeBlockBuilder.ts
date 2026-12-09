import type { PluginPropSchema } from './types.ts';

export type BuilderPrimitiveKind =
  | 'badge'
  | 'heading'
  | 'text'
  | 'timer'
  | 'button'
  | 'image';

export interface NoCodeBlockPrimitive {
  id: string;
  kind: BuilderPrimitiveKind;
  label: string;
  content: string;
  accentColor?: string;
  minutes?: number;
  imageUrl?: string;
}

export function createBuilderPrimitive(kind: BuilderPrimitiveKind): NoCodeBlockPrimitive {
  const id = `prim-${kind}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
  switch (kind) {
    case 'badge':
      return { id, kind, label: 'Badge', content: 'NEW RELEASE', accentColor: '#2563EB' };
    case 'heading':
      return { id, kind, label: 'Heading', content: 'Instant Digital License' };
    case 'text':
      return {
        id,
        kind,
        label: 'Text',
        content: 'Delivered instantly to your Purchases Vault after on-chain confirmation.',
      };
    case 'timer':
      return { id, kind, label: 'Timer', content: 'Launch offer ends in', minutes: 45 };
    case 'button':
      return { id, kind, label: 'Button', content: 'Get Instant Access', accentColor: '#18181B' };
    case 'image':
      return {
        id,
        kind,
        label: 'Image',
        content: 'Release preview',
        imageUrl: '/assets/aistudio/image_37eabc2e.png',
      };
  }
}

export function compileNoCodePrimitivesToPlugin(params: {
  blockName: string;
  primitives: NoCodeBlockPrimitive[];
  accentColor?: string;
  bgColor?: string;
  skuId?: string;
}): { sourceCode: string; propsSchema: PluginPropSchema[] } {
  const safeName =
    (params.blockName || 'CustomVisualBlock')
      .replace(/[^A-Za-z0-9]/g, '')
      .replace(/^[0-9]/, 'B') || 'CustomVisualBlock';

  const propsSchema: PluginPropSchema[] = [
    {
      key: 'accentColor',
      label: 'Accent Color',
      labelRu: 'Акцентный цвет',
      type: 'color',
      defaultValue: params.accentColor || '#2563EB',
    },
    {
      key: 'bgColor',
      label: 'Background Color',
      labelRu: 'Цвет фона',
      type: 'color',
      defaultValue: params.bgColor || '#FFFFFF',
    },
    {
      key: 'skuId',
      label: 'Bound Product',
      labelRu: 'Товар',
      type: 'sku-binding',
      defaultValue: params.skuId || 'demo-sku-01',
    },
  ];

  const hasTimer = params.primitives.some((p) => p.kind === 'timer');
  const firstTimer = params.primitives.find((p) => p.kind === 'timer');
  const jsxBlocks: string[] = [];

  params.primitives.forEach((prim, idx) => {
    const propKey = `item_${idx}_${prim.kind}`;
    if (prim.kind === 'badge') {
      propsSchema.push({
        key: propKey,
        label: `Badge ${idx + 1}`,
        labelRu: `Бейдж ${idx + 1}`,
        type: 'text',
        defaultValue: prim.content,
      });
      jsxBlocks.push(
        `<span style={{ backgroundColor: props.accentColor || '#2563EB' }} className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider text-white">{props.${propKey} || ${JSON.stringify(prim.content)}}</span>`,
      );
    } else if (prim.kind === 'heading') {
      propsSchema.push({
        key: propKey,
        label: `Heading ${idx + 1}`,
        labelRu: `Заголовок ${idx + 1}`,
        type: 'text',
        defaultValue: prim.content,
      });
      jsxBlocks.push(
        `<h3 className="text-lg font-bold text-zinc-950 tracking-tight">{props.${propKey} || ${JSON.stringify(prim.content)}}</h3>`,
      );
    } else if (prim.kind === 'text') {
      propsSchema.push({
        key: propKey,
        label: `Text ${idx + 1}`,
        labelRu: `Текст ${idx + 1}`,
        type: 'text',
        defaultValue: prim.content,
      });
      jsxBlocks.push(
        `<p className="text-xs text-zinc-600 leading-relaxed">{props.${propKey} || ${JSON.stringify(prim.content)}}</p>`,
      );
    } else if (prim.kind === 'timer') {
      propsSchema.push({
        key: propKey,
        label: `Timer Label ${idx + 1}`,
        labelRu: `Подпись таймера ${idx + 1}`,
        type: 'text',
        defaultValue: prim.content,
      });
      jsxBlocks.push(
        `<div className="flex items-center gap-2 text-xs font-mono font-semibold text-zinc-900"><span>{props.${propKey} || ${JSON.stringify(prim.content)}}</span><span style={{ backgroundColor: props.accentColor || '#2563EB' }} className="px-2 py-0.5 rounded text-white tabular-nums">{hrs}:{mins}:{secs}</span></div>`,
      );
    } else if (prim.kind === 'image') {
      propsSchema.push({
        key: propKey,
        label: `Image URL ${idx + 1}`,
        labelRu: `URL фото ${idx + 1}`,
        type: 'text',
        defaultValue: prim.imageUrl || '/assets/aistudio/image_37eabc2e.png',
      });
      jsxBlocks.push(
        `<img src={props.${propKey} || ${JSON.stringify(prim.imageUrl || '/assets/aistudio/image_37eabc2e.png')}} alt={${JSON.stringify(prim.content)}} className="w-full h-40 object-cover rounded-lg border border-zinc-200" />`,
      );
    } else if (prim.kind === 'button') {
      propsSchema.push({
        key: propKey,
        label: `Button ${idx + 1}`,
        labelRu: `Кнопка ${idx + 1}`,
        type: 'text',
        defaultValue: prim.content,
      });
      jsxBlocks.push(
        `<button type="button" onClick={(e) => { e.stopPropagation(); if (sku) addToCart(sku, 'License'); }} style={{ backgroundColor: props.accentColor || '#18181B' }} className="px-4 py-2 rounded-md text-xs font-semibold text-white hover:opacity-90 w-fit">{props.${propKey} || ${JSON.stringify(prim.content)}}{sku ? \` · $\${sku.price.toFixed(2)}\` : ''}</button>`,
      );
    }
  });

  const timerHooks = hasTimer
    ? `const [secLeft, setSecLeft] = useState(${Math.max(60, (firstTimer?.minutes || 45) * 60)});
  useEffect(() => {
    const t = setInterval(() => setSecLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, []);
  const hrs = String(Math.floor(secLeft / 3600)).padStart(2, '0');
  const mins = String(Math.floor((secLeft % 3600) / 60)).padStart(2, '0');
  const secs = String(secLeft % 60).padStart(2, '0');`
    : '';

  const sourceCode = `export default function ${safeName}({ props }) {
  const { getSkuById } = useCatalog();
  const { addToCart } = useCart();
  const sku = getSkuById(props.skuId);
  ${timerHooks}
  return (
    <div
      style={{
        backgroundColor: props.bgColor || '#FFFFFF',
        borderColor: props.accentColor || '#E4E4E7',
      }}
      className="rounded-xl border p-5 flex flex-col gap-3"
    >
      ${jsxBlocks.join('\n      ')}
    </div>
  );
}`;

  return { sourceCode, propsSchema };
}
