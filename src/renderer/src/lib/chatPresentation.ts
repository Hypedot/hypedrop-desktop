import type { CSSProperties } from 'react';
import type { ProfileProgress } from './profileProgress';

// Drops guest and malformed messages. Broadcast channels are public, so this is not proof of identity.
export function isChatMessage(message: any) {
  return !!message
    && typeof message.user_id === 'string' && /^[0-9a-f-]{36}$/i.test(message.user_id)
    && typeof message.username === 'string' && !!message.username.trim() && message.username.length <= 40
    && message.username.toLowerCase() !== 'guest'
    && typeof message.text === 'string' && !!message.text.trim() && message.text.length <= 240;
}

export function chatFlairStyle(flair: unknown): CSSProperties {
  if (typeof flair !== 'string' || !flair.trim()) return {};
  const value = flair.trim().toLowerCase();
  if (/^#[0-9a-f]{3,8}$/i.test(value) || /^(rgb|hsl)a?\(/.test(value)) return { color: flair, textShadow: `0 0 8px ${flair}` };
  if (value === 'gold' || value === 'royal') return { color: '#FCD34D', textShadow: '0 0 9px rgba(251,191,36,.75)' };
  if (value === 'fire') return { color: '#FB7185', textShadow: '0 0 9px rgba(255,70,85,.8)' };
  if (value === 'ice' || value === 'neon') return { color: '#67E8F9', textShadow: '0 0 9px rgba(6,182,212,.8)' };
  if (value === 'rainbow') {
    return {
      background: 'linear-gradient(90deg,#22d3ee,#a78bfa,#f472b6,#fbbf24)',
      WebkitBackgroundClip: 'text',
      color: 'transparent'
    };
  }
  return {};
}

export function nameAuraStyle(profile: Pick<ProfileProgress, 'nameAuraEnabled' | 'nameAuraColor' | 'nameGlow' | 'nameColor'>): CSSProperties {
  const enabled = profile.nameAuraEnabled ?? profile.nameGlow;
  const color = profile.nameAuraColor || profile.nameColor || '#06B6D4';
  return {
    color,
    textShadow: enabled ? `0 0 8px ${color}, 0 0 18px ${color}66` : undefined
  };
}

