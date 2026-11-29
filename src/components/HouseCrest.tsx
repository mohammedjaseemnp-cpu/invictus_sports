import { useState } from 'react';
import type { House } from '../domain/types';

interface HouseCrestProps {
  house: House;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
};

const CREST_BACKGROUNDS: Record<string, string> = {
  'group-a': '#6A040B',
  'group-b': '#F6F5F3',
  'group-c': '#E6E6E6',
  'group-d': '#000000',
};

export function HouseCrest({ house, size = 'md' }: HouseCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-lg overflow-hidden shrink-0 border border-stone-200/90 flex items-center justify-center p-0.5`}
      style={{
        backgroundColor: CREST_BACKGROUNDS[house.id] ?? house.brandHex,
      }}
    >
      {!imgFailed ? (
        <img
          src={house.logoAsset}
          alt={`${house.name} (${house.group}) official house emblem`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      ) : (
        <span
          className="font-display font-bold text-lg tracking-wider"
          style={{ color: house.accentTextHex }}
        >
          {house.name.slice(0, 2)}
        </span>
      )}
    </div>
  );
}
