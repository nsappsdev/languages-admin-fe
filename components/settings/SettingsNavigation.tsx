'use client';

import { useEffect, useRef, useState } from 'react';

const sections = [
  ['word-audio', 'Word audio'],
  ['lesson-authoring', 'Authoring'],
  ['library', 'Library'],
  ['reader-appearance', 'Appearance'],
  ['reading-modes', 'Reading modes'],
  ['timing', 'Timing'],
  ['app-updates', 'Updates'],
];

export function SettingsNavigation() {
  const [active, setActive] = useState('word-audio');
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const panels = sections.map(([id]) => document.getElementById(id)).filter(panel => panel !== null);
    // A link from a lesson can arrive before the settings request has resolved.
    panels.find(panel => panel.id === location.hash.slice(1))?.scrollIntoView?.();
    const track = () => {
      const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1;
      const panel = atBottom ? panels.at(-1) : panels.findLast(panel => panel.getBoundingClientRect().top <= 100);
      setActive(panel?.id ?? 'word-audio');
    };
    track();
    window.addEventListener('scroll', track, { passive: true });
    return () => window.removeEventListener('scroll', track);
  }, []);

  useEffect(() => {
    const menu = nav.current;
    const link = menu?.querySelector<HTMLElement>('[aria-current]');
    if (!link || !menu) return;
    if (link.offsetLeft < menu.scrollLeft) menu.scrollLeft = link.offsetLeft;
    else if (link.offsetLeft + link.offsetWidth > menu.scrollLeft + menu.clientWidth)
      menu.scrollLeft = link.offsetLeft + link.offsetWidth - menu.clientWidth;
  }, [active]);

  return (
    <nav ref={nav} aria-label="App settings" className="sticky top-0 z-20 flex gap-5 overflow-x-auto border-b border-slate-200 bg-slate-50 text-sm sm:gap-6">
      {sections.map(([id, title]) => (
        <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}
          className="whitespace-nowrap border-b-2 border-transparent py-3 font-medium text-slate-600 hover:text-brand-600 focus-visible:outline-offset-[-2px] aria-[current]:border-brand-600 aria-[current]:text-brand-600">
          {title}
        </a>
      ))}
    </nav>
  );
}
