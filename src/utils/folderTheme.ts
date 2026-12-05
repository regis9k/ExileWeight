import React from 'react';
import {
  Bookmark,
  Coins,
  Compass,
  Crown,
  Flame,
  Folder,
  FolderOpen,
  Gem,
  Hammer,
  Scroll,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sword,
  Target,
  Zap,
} from 'lucide-react';
import { FolderColorId, FolderIconId } from '../types/poe2';

export interface FolderColorTheme {
  id: FolderColorId;
  label: string;
  swatchHex: string;
  iconClass: string;
  openIconClass: string;
  accentBarClass: string;
  hoverBgClass: string;
  badgeClass: string;
}

export const FOLDER_COLORS: readonly FolderColorTheme[] = [
  {
    id: 'slate',
    label: 'Default Slate',
    swatchHex: '#8f8c83',
    iconClass: 'text-[#9c9990]',
    openIconClass: 'text-[#c89b3c]',
    accentBarClass: 'bg-transparent',
    hoverBgClass: 'hover:bg-[#191922]',
    badgeClass: 'text-[#9c9990]',
  },
  {
    id: 'gold',
    label: 'Unique Gold',
    swatchHex: '#d4a64a',
    iconClass: 'text-[#d9ae54]',
    openIconClass: 'text-[#e8c36c]',
    accentBarClass: 'bg-[#c89b3c]',
    hoverBgClass: 'hover:bg-[#c89b3c]/10',
    badgeClass: 'text-[#e0b455]',
  },
  {
    id: 'crimson',
    label: 'Vaal Crimson',
    swatchHex: '#e05a65',
    iconClass: 'text-[#e05a65]',
    openIconClass: 'text-[#f07580]',
    accentBarClass: 'bg-[#d14350]',
    hoverBgClass: 'hover:bg-[#d14350]/10',
    badgeClass: 'text-[#f07580]',
  },
  {
    id: 'emerald',
    label: 'Dex Emerald',
    swatchHex: '#34d399',
    iconClass: 'text-[#34d399]',
    openIconClass: 'text-[#5eead4]',
    accentBarClass: 'bg-[#10b981]',
    hoverBgClass: 'hover:bg-[#10b981]/10',
    badgeClass: 'text-[#34d399]',
  },
  {
    id: 'sapphire',
    label: 'Int Sapphire',
    swatchHex: '#60a5fa',
    iconClass: 'text-[#60a5fa]',
    openIconClass: 'text-[#93c5fd]',
    accentBarClass: 'bg-[#3b82f6]',
    hoverBgClass: 'hover:bg-[#3b82f6]/10',
    badgeClass: 'text-[#60a5fa]',
  },
  {
    id: 'violet',
    label: 'Desecrated Violet',
    swatchHex: '#a78bfa',
    iconClass: 'text-[#a78bfa]',
    openIconClass: 'text-[#c4b5fd]',
    accentBarClass: 'bg-[#8b5cf6]',
    hoverBgClass: 'hover:bg-[#8b5cf6]/10',
    badgeClass: 'text-[#a78bfa]',
  },
  {
    id: 'cyan',
    label: 'Essence Cyan',
    swatchHex: '#22d3ee',
    iconClass: 'text-[#22d3ee]',
    openIconClass: 'text-[#67e8f9]',
    accentBarClass: 'bg-[#06b6d4]',
    hoverBgClass: 'hover:bg-[#06b6d4]/10',
    badgeClass: 'text-[#22d3ee]',
  },
  {
    id: 'amber',
    label: 'Currency Amber',
    swatchHex: '#f59e0b',
    iconClass: 'text-[#f59e0b]',
    openIconClass: 'text-[#fbbf24]',
    accentBarClass: 'bg-[#d97706]',
    hoverBgClass: 'hover:bg-[#d97706]/10',
    badgeClass: 'text-[#fbbf24]',
  },
] as const;

export const FOLDER_COLOR_MAP: Record<FolderColorId, FolderColorTheme> = FOLDER_COLORS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<FolderColorId, FolderColorTheme>
);

export function getFolderColorTheme(color?: FolderColorId): FolderColorTheme {
  if (color && FOLDER_COLOR_MAP[color]) {
    return FOLDER_COLOR_MAP[color];
  }
  return FOLDER_COLOR_MAP.slate;
}

export interface FolderIconOption {
  id: FolderIconId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const FOLDER_ICONS: readonly FolderIconOption[] = [
  { id: 'folder', label: 'Folder', Icon: Folder },
  { id: 'sword', label: 'Sword', Icon: Sword },
  { id: 'shield', label: 'Shield', Icon: Shield },
  { id: 'crown', label: 'Crown', Icon: Crown },
  { id: 'flame', label: 'Flame', Icon: Flame },
  { id: 'gem', label: 'Gem', Icon: Gem },
  { id: 'sparkles', label: 'Sparkles', Icon: Sparkles },
  { id: 'hammer', label: 'Crafting', Icon: Hammer },
  { id: 'coins', label: 'Currency', Icon: Coins },
  { id: 'skull', label: 'Bossing', Icon: Skull },
  { id: 'star', label: 'Favorite', Icon: Star },
  { id: 'compass', label: 'Atlas', Icon: Compass },
  { id: 'target', label: 'Target', Icon: Target },
  { id: 'zap', label: 'Speed', Icon: Zap },
  { id: 'scroll', label: 'Scroll', Icon: Scroll },
  { id: 'bookmark', label: 'Bookmark', Icon: Bookmark },
] as const;

export function getFolderIconComponent(
  iconId?: FolderIconId,
  isExpanded?: boolean
): React.ComponentType<{ className?: string }> {
  if (!iconId || iconId === 'folder') {
    return isExpanded ? FolderOpen : Folder;
  }
  const found = FOLDER_ICONS.find((entry) => entry.id === iconId);
  return found ? found.Icon : isExpanded ? FolderOpen : Folder;
}
