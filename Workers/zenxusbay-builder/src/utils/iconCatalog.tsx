import React from 'react';
import {
  ArrowRight,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  Compass,
  Cpu,
  CreditCard,
  Crown,
  Download,
  FileCode2,
  Flame,
  Gift,
  Globe,
  Headphones,
  Heart,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MessageCircle,
  Moon,
  Package,
  Palette,
  Percent,
  RefreshCw,
  Rocket,
  Send,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Tag,
  Terminal,
  ThumbsUp,
  Ticket,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';

export interface IconCatalogEntry {
  name: string;
  label: string;
  labelRu: string;
  tags: string[];
  Component: React.FC<{ className?: string; color?: string; strokeWidth?: number; size?: number }>;
}

export const ICON_CATALOG: IconCatalogEntry[] = [
  { name: 'Sparkles', label: 'Sparkles', labelRu: 'Искры / Премиум', tags: ['magic', 'new', 'featured', 'highlight', 'звезды'], Component: Sparkles },
  { name: 'KeyRound', label: 'License Key', labelRu: 'Ключ лицензии', tags: ['key', 'license', 'serial', 'token', 'ключ', 'лицензия'], Component: KeyRound },
  { name: 'Download', label: 'Instant Download', labelRu: 'Мгновенная загрузка', tags: ['download', 'file', 'zip', 'vault', 'загрузка', 'файл'], Component: Download },
  { name: 'Code2', label: 'Source Code', labelRu: 'Исходный код', tags: ['code', 'dev', 'script', 'saas', 'код'], Component: Code2 },
  { name: 'Terminal', label: 'CLI / Script', labelRu: 'Терминал / CLI', tags: ['cli', 'terminal', 'bash', 'dev', 'скрипт'], Component: Terminal },
  { name: 'Cpu', label: 'AI / Engine', labelRu: 'AI / Движок', tags: ['ai', 'cpu', 'model', 'agent', 'нейросеть'], Component: Cpu },
  { name: 'FileCode2', label: 'Template / SDK', labelRu: 'Шаблон / SDK', tags: ['template', 'sdk', 'docs', 'шаблон'], Component: FileCode2 },
  { name: 'Star', label: 'Star', labelRu: 'Звезда / Рейтинг', tags: ['rating', 'review', 'favorite', 'рейтинг'], Component: Star },
  { name: 'ShieldCheck', label: 'Shield Check', labelRu: 'Гарантия / Эскроу', tags: ['warranty', 'safe', 'secure', 'verified', 'защита', 'эскроу'], Component: ShieldCheck },
  { name: 'Clock', label: 'Clock', labelRu: 'Время / Срок', tags: ['timer', 'fast', 'schedule', 'таймер', 'часы'], Component: Clock },
  { name: 'Zap', label: 'Zap', labelRu: 'Молния / Мгновенно', tags: ['flash', 'sale', 'speed', 'instant', 'быстро', 'скидка'], Component: Zap },
  { name: 'Heart', label: 'Heart', labelRu: 'Избранное', tags: ['wishlist', 'love', 'like', 'лайк'], Component: Heart },
  { name: 'Award', label: 'Award', labelRu: 'Награда / Качество', tags: ['badge', 'best', 'winner', 'качество'], Component: Award },
  { name: 'CheckCircle2', label: 'Check', labelRu: 'Галочка / Готово', tags: ['done', 'ok', 'success', 'успех'], Component: CheckCircle2 },
  { name: 'Mail', label: 'Mail', labelRu: 'Почта', tags: ['email', 'contact', 'message', 'письмо'], Component: Mail },
  { name: 'Flame', label: 'Flame', labelRu: 'Хит / Огонь', tags: ['hot', 'trend', 'drop', 'хит'], Component: Flame },
  { name: 'Tag', label: 'Tag', labelRu: 'Тег / Цена', tags: ['price', 'label', 'promo', 'цена'], Component: Tag },
  { name: 'Gift', label: 'Gift', labelRu: 'Бонус', tags: ['bonus', 'present', 'promo', 'бонус'], Component: Gift },
  { name: 'Compass', label: 'Compass', labelRu: 'Компас / Гид', tags: ['explore', 'guide', 'nav', 'навигация'], Component: Compass },
  { name: 'Layers', label: 'Layers', labelRu: 'UI Слои / Стек', tags: ['stack', 'design', 'ui', 'слои'], Component: Layers },
  { name: 'Package', label: 'Digital Bundle', labelRu: 'Пакет / Бандл', tags: ['bundle', 'pack', 'release', 'пакет'], Component: Package },
  { name: 'CreditCard', label: 'Crypto / Pay', labelRu: 'Оплата', tags: ['pay', 'checkout', 'crypto', 'оплата'], Component: CreditCard },
  { name: 'Lock', label: 'Lock', labelRu: 'Безопасность', tags: ['ssl', 'security', 'privacy', 'замок'], Component: Lock },
  { name: 'Globe', label: 'Globe', labelRu: 'Домен / Веб', tags: ['world', 'web', 'domain', 'сайт'], Component: Globe },
  { name: 'Send', label: 'Send', labelRu: 'Отправить / Telegram', tags: ['telegram', 'submit', 'plane', 'телеграм'], Component: Send },
  { name: 'MessageCircle', label: 'Chat', labelRu: 'Чат / Поддержка', tags: ['support', 'chat', 'чат'], Component: MessageCircle },
  { name: 'ArrowRight', label: 'Arrow Right', labelRu: 'Стрелка вперёд', tags: ['cta', 'next', 'go', 'стрелка'], Component: ArrowRight },
  { name: 'Sun', label: 'Sun', labelRu: 'Светлая тема', tags: ['light', 'day', 'bright', 'солнце'], Component: Sun },
  { name: 'Moon', label: 'Moon', labelRu: 'Тёмная тема', tags: ['dark', 'night', 'луна'], Component: Moon },
  { name: 'Camera', label: 'Camera', labelRu: 'Скриншот / Медиа', tags: ['photo', 'media', 'preview', 'камера'], Component: Camera },
  { name: 'Headphones', label: 'Headphones', labelRu: 'Аудио / Поддержка', tags: ['audio', 'tech', 'support', 'наушники'], Component: Headphones },
  { name: 'Palette', label: 'Palette', labelRu: 'Палитра / Дизайн', tags: ['color', 'design', 'style', 'цвет'], Component: Palette },
  { name: 'Percent', label: 'Percent', labelRu: 'Скидка / Процент', tags: ['sale', 'discount', 'promo', 'скидка'], Component: Percent },
  { name: 'RefreshCw', label: 'Updates', labelRu: 'Обновления', tags: ['update', 'sync', 'changelog', 'обновления'], Component: RefreshCw },
  { name: 'ThumbsUp', label: 'Thumbs Up', labelRu: 'Рекомендуем', tags: ['like', 'approve', 'good', 'класс'], Component: ThumbsUp },
  { name: 'Users', label: 'Users', labelRu: 'Команда / Лицензии', tags: ['team', 'seats', 'community', 'люди'], Component: Users },
  { name: 'TrendingUp', label: 'Trending', labelRu: 'Рост / Аналитика', tags: ['growth', 'analytics', 'stats', 'рост'], Component: TrendingUp },
  { name: 'Crown', label: 'Crown', labelRu: 'VIP / Pro', tags: ['vip', 'pro', 'premium', 'корона'], Component: Crown },
  { name: 'Ticket', label: 'Ticket', labelRu: 'Промокод', tags: ['coupon', 'voucher', 'promo', 'купон'], Component: Ticket },
  { name: 'Shield', label: 'Shield', labelRu: 'Щит / Защита', tags: ['security', 'trust', 'щит'], Component: Shield },
  { name: 'Rocket', label: 'Rocket', labelRu: 'Запуск / Старт', tags: ['launch', 'fast', 'startup', 'запуск'], Component: Rocket },
  { name: 'Sliders', label: 'Sliders', labelRu: 'Настройки', tags: ['settings', 'filter', 'controls', 'фильтры'], Component: Sliders },
];

const ICON_MAP = new Map<string, IconCatalogEntry['Component']>(
  ICON_CATALOG.map((entry) => [entry.name.toLowerCase(), entry.Component]),
);

export const DynamicLucideIcon: React.FC<{
  name?: string;
  color?: string;
  strokeWidth?: number;
  size?: number;
  className?: string;
}> = ({ name = 'Sparkles', color = '#18181B', strokeWidth = 2, size = 28, className }) => {
  const IconComp = ICON_MAP.get(name.toLowerCase()) ?? Sparkles;
  return <IconComp color={color} strokeWidth={strokeWidth} size={size} className={className} />;
};
