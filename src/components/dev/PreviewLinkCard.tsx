import { useState } from 'react';
import { ExternalLink, Globe, Image as ImageIcon, Play } from 'lucide-react';
import { cn } from '../../lib/cn';

interface ParsedPreview {
  valid: boolean;
  href: string;
  host: string;
  platform: string;
  displayPath: string;
  kind: 'youtube' | 'image' | 'bookmark';
  thumbnailUrl: string | null;
}

function parsePreviewUrl(raw: string): ParsedPreview | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/uploads/')) {
    return {
      valid: true,
      href: trimmed,
      host: 'Uploaded Media',
      platform: 'Image Attachment',
      displayPath: trimmed.split('/').pop() || trimmed,
      kind: 'image',
      thumbnailUrl: trimmed,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const displayPath = `${parsed.pathname}${parsed.search}`.replace(/^\/$/, '') || '/';

  // YouTube detection
  let youtubeId: string | null = null;
  if (host === 'youtu.be') {
    youtubeId = parsed.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (parsed.pathname === '/watch') {
      youtubeId = parsed.searchParams.get('v');
    } else if (parsed.pathname.startsWith('/shorts/')) {
      youtubeId = parsed.pathname.split('/')[2] || null;
    } else if (parsed.pathname.startsWith('/embed/')) {
      youtubeId = parsed.pathname.split('/')[2] || null;
    }
  }

  if (youtubeId && /^[a-zA-Z0-9_-]{6,20}$/.test(youtubeId)) {
    return {
      valid: true,
      href: parsed.toString(),
      host,
      platform: 'YouTube Video',
      displayPath: `Video ID: ${youtubeId}`,
      kind: 'youtube',
      thumbnailUrl: `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`,
    };
  }

  // Direct image detection
  if (/\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(parsed.pathname)) {
    return {
      valid: true,
      href: parsed.toString(),
      host,
      platform: 'Image Preview',
      displayPath: parsed.pathname.split('/').pop() || displayPath,
      kind: 'image',
      thumbnailUrl: parsed.toString(),
    };
  }

  // Known FiveM / Dev platforms
  let platform = host;
  if (host.includes('github.com')) platform = 'GitHub';
  else if (host.includes('cfx.re')) platform = 'Cfx.re Forum';
  else if (host.includes('tebex.io')) platform = 'Tebex Store';
  else if (host.includes('streamable.com')) platform = 'Streamable Clip';
  else if (host.includes('discord.com') || host.includes('discord.gg')) platform = 'Discord';
  else if (host.includes('notion.so') || host.includes('notion.site')) platform = 'Notion';
  else if (host.includes('figma.com')) platform = 'Figma';
  else if (host.includes('medal.tv')) platform = 'Medal Clip';
  else if (host.includes('imgur.com')) platform = 'Imgur';

  return {
    valid: true,
    href: parsed.toString(),
    host,
    platform,
    displayPath: displayPath.length > 68 ? `${displayPath.slice(0, 68)}...` : displayPath,
    kind: 'bookmark',
    thumbnailUrl: null,
  };
}

export function PreviewLinkCard({
  url,
  compact = false,
  className,
}: {
  url: string | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  if (!url || !url.trim()) return null;

  const info = parsePreviewUrl(url);
  if (!info) return null;

  const showMedia = Boolean(info.thumbnailUrl) && !imgFailed;

  return (
    <a
      href={info.href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        'group flex overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] transition-colors hover:border-violet-400/45',
        compact ? 'items-center gap-3 p-2.5' : 'flex-col sm:flex-row',
        className
      )}
    >
      {showMedia && info.thumbnailUrl ? (
        <div
          className={cn(
            'relative shrink-0 overflow-hidden bg-black',
            compact ? 'h-12 w-20 rounded-lg' : 'h-36 w-full sm:h-auto sm:w-44'
          )}
        >
          <img
            src={info.thumbnailUrl}
            alt={`${info.platform} preview`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
          {info.kind === 'youtube' ? (
            <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
              <Play className={cn(compact ? 'h-4 w-4' : 'h-6 w-6', 'fill-current')} />
            </span>
          ) : null}
        </div>
      ) : null}

      <div className={cn('min-w-0 flex-1', compact ? '' : 'p-3.5')}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-300">
            {info.kind === 'image' ? (
              <ImageIcon className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Globe className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">{info.platform}</span>
          </span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-white/45 transition-colors group-hover:text-violet-300" />
        </div>
        <p className="mt-1 truncate font-mono text-xs text-white/80">{info.host}</p>
        {!compact ? (
          <p className="mt-0.5 truncate text-[11px] text-white/50">{info.displayPath}</p>
        ) : null}
      </div>
    </a>
  );
}
