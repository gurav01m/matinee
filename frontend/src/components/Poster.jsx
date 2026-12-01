import { useState } from 'react';

/*
  A film poster: the real poster image when the film has one, otherwise (or if the image
  fails to load) a typeset poster drawn from the film's palette and motif.
*/
function Motif({ motif, a, ink }) {
  switch (motif) {
    case 'sun':
      return (
        <g>
          <circle cx="100" cy="112" r="54" fill={a} />
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x="20" y={176 + i * 7} width="160" height="2" fill={ink} opacity={0.12 + i * 0.05} />
          ))}
        </g>
      );
    case 'rings':
      return (
        <g fill="none" stroke={a}>
          {[70, 54, 38].map((r, i) => (
            <ellipse key={r} cx="100" cy="118" rx={r} ry={r * 0.36} strokeWidth={1.4} opacity={1 - i * 0.25} transform="rotate(-18 100 118)" />
          ))}
          <circle cx="100" cy="118" r="16" fill={a} stroke="none" />
          <circle cx="150" cy="70" r="2" fill={ink} stroke="none" />
          <circle cx="48" cy="160" r="1.5" fill={ink} stroke="none" />
        </g>
      );
    case 'bars':
      return (
        <g>
          {Array.from({ length: 11 }, (_, i) => (
            <rect key={i} x={22 + i * 15} y={70 + (i % 3) * 8} width="6" height={118 - (i % 4) * 14} fill={i === 6 ? a : ink} opacity={i === 6 ? 1 : 0.18} />
          ))}
        </g>
      );
    case 'grid':
      return (
        <g>
          {Array.from({ length: 5 }, (_, r) =>
            Array.from({ length: 5 }, (_, c) => (
              <rect key={`${r}${c}`} x={38 + c * 26} y={58 + r * 26} width="18" height="18" rx="3" fill={r === 2 && c === 3 ? a : 'none'} stroke={ink} strokeOpacity="0.35" />
            ))
          )}
        </g>
      );
    case 'wave':
      return (
        <g fill="none" stroke={a} strokeWidth="2">
          {Array.from({ length: 7 }, (_, i) => (
            <path key={i} d={`M10 ${80 + i * 16} q 22 -14 45 0 t 45 0 t 45 0 t 45 0`} opacity={1 - i * 0.12} />
          ))}
        </g>
      );
    case 'moon':
      return (
        <g>
          <circle cx="118" cy="96" r="40" fill={a} />
          <circle cx="134" cy="86" r="36" fill="var(--poster-bg)" />
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={20 + ((i * 53) % 160)} cy={150 + ((i * 29) % 46)} r="1.6" fill={a} opacity={0.4 + (i % 3) * 0.2} />
          ))}
        </g>
      );
    case 'beam':
      return (
        <g>
          <path d="M170 52 L22 120 L22 196 Z" fill={ink} opacity="0.1" />
          <path d="M170 52 L22 140 L22 176 Z" fill={a} opacity="0.55" />
          <rect x="160" y="44" width="22" height="16" rx="3" fill={a} />
        </g>
      );
    default:
      return (
        <g>
          {Array.from({ length: 7 }, (_, r) =>
            Array.from({ length: 9 }, (_, c) => (
              <circle key={`${r}${c}`} cx={28 + c * 18} cy={64 + r * 18} r={(r + c) % 5 === 0 ? 5 : 2} fill={(r + c) % 5 === 0 ? a : ink} opacity={(r + c) % 5 === 0 ? 1 : 0.25} />
            ))
          )}
        </g>
      );
  }
}

export default function Poster({ movie, size = 'md', className = '' }) {
  const [broken, setBroken] = useState(false);
  if (!movie) return null;
  const { bg, ink, accent } = movie.palette || { bg: '#1c1a18', ink: '#efe9de', accent: '#f0b44c' };
  const words = movie.title.split(' ');
  const long = movie.title.length > 16;
  return (
    <div className={`poster poster-${size} ${movie.posterUrl && !broken ? 'has-img' : ''} ${className}`} style={{ '--poster-bg': bg, '--poster-ink': ink, '--poster-accent': accent }}>
      {movie.posterUrl && !broken ? (
        <img
          src={movie.posterUrl}
          alt={`${movie.title} poster`}
          loading={size === 'lg' || size === 'xl' ? 'eager' : 'lazy'}
          decoding="async"
          draggable="false"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      ) : (
        <>
          <div className="poster-top mono">
            <span>{movie.certificate}</span>
            <span>{movie.language}</span>
          </div>
          <svg className="poster-art" viewBox="0 0 200 210" aria-hidden="true">
            <Motif motif={movie.motif} a={accent} ink={ink} />
          </svg>
          <div className={`poster-title ${long ? 'long' : ''}`}>
            {words.map((w, i) => (
              <span key={i}>{w} </span>
            ))}
          </div>
          {movie.director && <div className="poster-credit">A film by {movie.director}</div>}
        </>
      )}
    </div>
  );
}
