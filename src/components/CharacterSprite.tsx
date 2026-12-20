import React from 'react';
import { Direction, SkinId } from '../types/game';

interface CharacterSpriteProps {
  skin: SkinId;
  direction?: Direction;
  isPushing?: boolean;
  isVictory?: boolean;
  size?: number | string;
  className?: string;
}

export const CharacterSprite: React.FC<CharacterSpriteProps> = ({
  skin,
  direction = 'down',
  isPushing = false,
  isVictory = false,
  size = '100%',
  className = '',
}) => {
  const lookX = direction === 'left' ? -3.5 : direction === 'right' ? 3.5 : 0;
  const lookY = direction === 'up' ? -3 : direction === 'down' ? 1.5 : 0;
  const isBack = direction === 'up' && !isVictory;

  const animClass = isVictory
    ? 'animate-victory-hop'
    : isPushing
      ? 'animate-push'
      : 'animate-bob';

  const renderEyes = (eyeColor = '#2C241D') => {
    if (isBack) return null;
    if (isVictory) {
      return (
        <g stroke={eyeColor} strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d={`M ${22 + lookX} ${33 + lookY} Q ${25 + lookX} ${29 + lookY} ${28 + lookX} ${33 + lookY}`} />
          <path d={`M ${36 + lookX} ${33 + lookY} Q ${39 + lookX} ${29 + lookY} ${42 + lookX} ${33 + lookY}`} />
        </g>
      );
    }
    return (
      <g>
        <circle cx={25 + lookX} cy={32 + lookY} r="2.8" fill={eyeColor} />
        <circle cx={39 + lookX} cy={32 + lookY} r="2.8" fill={eyeColor} />
        <circle cx={24.2 + lookX} cy={31 + lookY} r="1" fill="#FFFFFF" />
        <circle cx={38.2 + lookX} cy={31 + lookY} r="1" fill="#FFFFFF" />
      </g>
    );
  };

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${animClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full overflow-visible drop-shadow-[0_3px_4px_rgba(44,36,29,0.22)]">
        {/* Ground contact shadow */}
        <ellipse cx="32" cy="57" rx="16" ry="4.5" fill="rgba(44,36,29,0.16)" />

        {skin === 'shiba' && (
          <g>
            {/* Fluffy curled tail */}
            <path
              d={
                direction === 'left'
                  ? 'M 47 45 Q 57 41 53 33 Q 49 30 46 36'
                  : 'M 17 45 Q 7 41 11 33 Q 15 30 18 36'
              }
              fill="#F6B25E"
              stroke="#C97728"
              strokeWidth="1.6"
            />
            {/* Body */}
            <rect x="17" y="34" width="30" height="21" rx="11" fill="#F6B25E" stroke="#C97728" strokeWidth="1.8" />
            {!isBack && <ellipse cx="32" cy="46" rx="9" ry="7" fill="#FFF7EB" />}
            {/* Red bandana */}
            <path d="M 18 38 Q 32 45 46 38 L 43 43 Q 32 49 21 43 Z" fill="#E14D43" />
            {isBack && <circle cx="32" cy="40" r="3" fill="#C7382F" />}
            {/* Ears */}
            <path d="M 16 24 L 13 9 L 25 16 Z" fill="#E89A3C" stroke="#C97728" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M 48 24 L 51 9 L 39 16 Z" fill="#E89A3C" stroke="#C97728" strokeWidth="1.8" strokeLinejoin="round" />
            {!isBack && (
              <>
                <path d="M 17 21 L 16 13 L 22 17 Z" fill="#FAD2C3" />
                <path d="M 47 21 L 48 13 L 42 17 Z" fill="#FAD2C3" />
              </>
            )}
            {/* Head */}
            <ellipse cx="32" cy="29" rx="18" ry="15.5" fill="#F6B25E" stroke="#C97728" strokeWidth="1.8" />
            {!isBack && (
              <>
                {/* Cream shiba cheeks */}
                <path
                  d={`M ${15} ${31} Q ${23 + lookX * 0.5} ${28 + lookY} ${32 + lookX} ${31 + lookY} Q ${41 + lookX * 0.5} ${28 + lookY} ${49} ${31} Q ${48} ${43} ${32} ${44} Q ${16} ${43} ${15} ${31} Z`}
                  fill="#FFF7EB"
                />
                {/* Cute cream eyebrows */}
                <ellipse cx={25 + lookX} cy={26 + lookY} rx="2.4" ry="1.4" fill="#FFF7EB" />
                <ellipse cx={39 + lookX} cy={26 + lookY} rx="2.4" ry="1.4" fill="#FFF7EB" />
                {renderEyes()}
                {/* Rosy cheeks */}
                <ellipse cx={20 + lookX} cy={36 + lookY} rx="3" ry="1.8" fill="#F48A8A" opacity="0.55" />
                <ellipse cx={44 + lookX} cy={36 + lookY} rx="3" ry="1.8" fill="#F48A8A" opacity="0.55" />
                {/* Nose & smile */}
                <ellipse cx={32 + lookX} cy={35.5 + lookY} rx="2.6" ry="1.9" fill="#2C241D" />
                <path
                  d={`M ${29 + lookX} ${38.5 + lookY} Q ${32 + lookX} ${41 + lookY} ${35 + lookX} ${38.5 + lookY}`}
                  stroke="#2C241D"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}
          </g>
        )}

        {skin === 'bunny' && (
          <g>
            {/* Fluffy cotton tail */}
            <circle cx={isBack ? 32 : direction === 'left' ? 47 : 17} cy={46} r="5.5" fill="#FFFFFF" stroke="#E2B6C4" strokeWidth="1.5" />
            {/* Long floppy ears */}
            <g>
              <ellipse cx="22" cy="14" rx="5.2" ry="12" transform="rotate(-10 22 14)" fill="#FFFDFD" stroke="#DF9BB0" strokeWidth="1.8" />
              <ellipse cx="42" cy="14" rx="5.2" ry="12" transform="rotate(10 42 14)" fill="#FFFDFD" stroke="#DF9BB0" strokeWidth="1.8" />
              {!isBack && (
                <>
                  <ellipse cx="22" cy="15" rx="2.5" ry="7.8" transform="rotate(-10 22 15)" fill="#FBCFE0" />
                  <ellipse cx="42" cy="15" rx="2.5" ry="7.8" transform="rotate(10 42 15)" fill="#FBCFE0" />
                </>
              )}
            </g>
            {/* Strawberry bow on left ear */}
            <g transform="translate(17, 19) rotate(-14)">
              <path d="M -5 -3 L 0 0 L -5 3 Z" fill="#F26B93" />
              <path d="M 5 -3 L 0 0 L 5 3 Z" fill="#F26B93" />
              <circle cx="0" cy="0" r="2.2" fill="#FFE0EB" />
            </g>
            {/* Body */}
            <rect x="18" y="36" width="28" height="19" rx="10" fill="#FFFDFD" stroke="#DF9BB0" strokeWidth="1.8" />
            {/* Soft pink vest */}
            <path d="M 20 40 Q 32 45 44 40 L 44 50 Q 32 54 20 50 Z" fill="#FCE2EC" />
            {/* Head */}
            <ellipse cx="32" cy="31" rx="17" ry="14.5" fill="#FFFDFD" stroke="#DF9BB0" strokeWidth="1.8" />
            {!isBack && (
              <>
                {renderEyes('#3B2A31')}
                <ellipse cx={20 + lookX} cy={35.5 + lookY} rx="3.4" ry="2" fill="#F99BB8" opacity="0.6" />
                <ellipse cx={44 + lookX} cy={35.5 + lookY} rx="3.4" ry="2" fill="#F99BB8" opacity="0.6" />
                {/* Pink triangle nose */}
                <polygon
                  points={`${32 + lookX},${36.5 + lookY} ${29.5 + lookX},${34 + lookY} ${34.5 + lookX},${34 + lookY}`}
                  fill="#F26B93"
                />
                <path
                  d={`M ${29.5 + lookX} ${38 + lookY} Q ${32 + lookX} ${40.2 + lookY} ${34.5 + lookX} ${38 + lookY}`}
                  stroke="#3B2A31"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}
          </g>
        )}

        {skin === 'panda' && (
          <g>
            {/* Little tail */}
            <circle cx={isBack ? 32 : direction === 'left' ? 47 : 17} cy={47} r="4.5" fill="#2A2D34" />
            {/* Body */}
            <rect x="17" y="35" width="30" height="20" rx="10.5" fill="#FFFFFF" stroke="#2A2D34" strokeWidth="1.8" />
            {/* Black shoulder band */}
            <path d="M 18 39 Q 32 44 46 39 L 46 44 Q 32 48 18 44 Z" fill="#2A2D34" />
            {/* Round black ears */}
            <circle cx="17" cy="18" r="6" fill="#2A2D34" />
            <circle cx="47" cy="18" r="6" fill="#2A2D34" />
            {/* Bamboo sprout on head */}
            <path d="M 32 16 Q 32 9 36 7" stroke="#22A06B" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <ellipse cx="38.5" cy="7.5" rx="4" ry="2.2" transform="rotate(-18 38.5 7.5)" fill="#34D399" stroke="#15803D" strokeWidth="1.2" />
            {/* Head */}
            <ellipse cx="32" cy="30" rx="17.5" ry="15" fill="#FFFFFF" stroke="#2A2D34" strokeWidth="1.8" />
            {!isBack && (
              <>
                {/* Panda eye patches */}
                <ellipse cx={24.5 + lookX} cy={31.5 + lookY} rx="5.2" ry="6.2" transform={`rotate(-14 ${24.5 + lookX} ${31.5 + lookY})`} fill="#2A2D34" />
                <ellipse cx={39.5 + lookX} cy={31.5 + lookY} rx="5.2" ry="6.2" transform={`rotate(14 ${39.5 + lookX} ${31.5 + lookY})`} fill="#2A2D34" />
                {isVictory ? (
                  <g stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" fill="none">
                    <path d={`M ${22 + lookX} ${32 + lookY} Q ${24.5 + lookX} ${28.5 + lookY} ${27 + lookX} ${32 + lookY}`} />
                    <path d={`M ${37 + lookX} ${32 + lookY} Q ${39.5 + lookX} ${28.5 + lookY} ${42 + lookX} ${32 + lookY}`} />
                  </g>
                ) : (
                  <g>
                    <circle cx={24.8 + lookX} cy={31.5 + lookY} r="2" fill="#FFFFFF" />
                    <circle cx={39.2 + lookX} cy={31.5 + lookY} r="2" fill="#FFFFFF" />
                    <circle cx={25.2 + lookX} cy={31.7 + lookY} r="1" fill="#111827" />
                    <circle cx={39.6 + lookX} cy={31.7 + lookY} r="1" fill="#111827" />
                  </g>
                )}
                <ellipse cx={19 + lookX} cy={37 + lookY} rx="2.8" ry="1.7" fill="#FCA5A5" opacity="0.65" />
                <ellipse cx={45 + lookX} cy={37 + lookY} rx="2.8" ry="1.7" fill="#FCA5A5" opacity="0.65" />
                <ellipse cx={32 + lookX} cy={36 + lookY} rx="2.5" ry="1.7" fill="#2A2D34" />
                <path
                  d={`M ${29.5 + lookX} ${38.8 + lookY} Q ${32 + lookX} ${41 + lookY} ${34.5 + lookX} ${38.8 + lookY}`}
                  stroke="#2A2D34"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}
          </g>
        )}

        {skin === 'cat' && (
          <g>
            {/* Swishing cat tail */}
            <path
              d={
                direction === 'left'
                  ? 'M 46 47 Q 58 46 56 32 Q 55 27 51 29'
                  : 'M 18 47 Q 6 46 8 32 Q 9 27 13 29'
              }
              stroke="#F59E0B"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
            />
            {/* Body */}
            <rect x="18" y="35" width="28" height="20" rx="10" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" />
            {!isBack && <ellipse cx="32" cy="47" rx="8" ry="6.5" fill="#FEF3C7" />}
            {/* Collar & gold bell */}
            <path d="M 19 38 Q 32 43 45 38" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" fill="none" />
            {!isBack && (
              <g>
                <circle cx="32" cy="42.5" r="3.4" fill="#FDE047" stroke="#B45309" strokeWidth="1.2" />
                <line x1="30.5" y1="43" x2="33.5" y2="43" stroke="#B45309" strokeWidth="1" />
              </g>
            )}
            {/* Pointy cat ears */}
            <path d="M 16 25 L 14 9 L 26 17 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M 48 25 L 50 9 L 38 17 Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
            {!isBack && (
              <>
                <path d="M 17 22 L 16.5 13.5 L 23 18 Z" fill="#FBCFE8" />
                <path d="M 47 22 L 47.5 13.5 L 41 18 Z" fill="#FBCFE8" />
              </>
            )}
            {/* Head */}
            <ellipse cx="32" cy="30" rx="17.5" ry="14.5" fill="#FBBF24" stroke="#B45309" strokeWidth="1.8" />
            {/* Tabby stripes on forehead */}
            <path d={`M ${32 + lookX * 0.6} ${17} L ${32 + lookX * 0.6} ${22}`} stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
            <path d={`M ${27 + lookX * 0.6} ${18} L ${28 + lookX * 0.6} ${22}`} stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
            <path d={`M ${37 + lookX * 0.6} ${18} L ${36 + lookX * 0.6} ${22}`} stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
            {!isBack && (
              <>
                {renderEyes('#451A03')}
                <ellipse cx={20 + lookX} cy={35.5 + lookY} rx="3" ry="1.8" fill="#FB7185" opacity="0.55" />
                <ellipse cx={44 + lookX} cy={35.5 + lookY} rx="3" ry="1.8" fill="#FB7185" opacity="0.55" />
                {/* Whiskers */}
                <g stroke="#92400E" strokeWidth="1.2" strokeLinecap="round" opacity="0.7">
                  <line x1={12 + lookX * 0.3} y1={33 + lookY} x2={18 + lookX * 0.5} y2={34 + lookY} />
                  <line x1={12 + lookX * 0.3} y1={36.5 + lookY} x2={18 + lookX * 0.5} y2={36 + lookY} />
                  <line x1={52 + lookX * 0.3} y1={33 + lookY} x2={46 + lookX * 0.5} y2={34 + lookY} />
                  <line x1={52 + lookX * 0.3} y1={36.5 + lookY} x2={46 + lookX * 0.5} y2={36 + lookY} />
                </g>
                <polygon
                  points={`${32 + lookX},${36 + lookY} ${30 + lookX},${34 + lookY} ${34 + lookX},${34 + lookY}`}
                  fill="#F43F5E"
                />
                <path
                  d={`M ${28.5 + lookX} ${37.5 + lookY} Q ${30.2 + lookX} ${39.5 + lookY} ${32 + lookX} ${37.5 + lookY} Q ${33.8 + lookX} ${39.5 + lookY} ${35.5 + lookX} ${37.5 + lookY}`}
                  stroke="#451A03"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  fill="none"
                />
              </>
            )}
          </g>
        )}

        {skin === 'penguin' && (
          <g>
            {/* Flippers */}
            <ellipse cx="14" cy="43" rx="4.5" ry="9" transform="rotate(18 14 43)" fill="#334155" stroke="#1E293B" strokeWidth="1.6" />
            <ellipse cx="50" cy="43" rx="4.5" ry="9" transform="rotate(-18 50 43)" fill="#334155" stroke="#1E293B" strokeWidth="1.6" />
            {/* Cute orange feet */}
            <ellipse cx="25" cy="54.5" rx="5" ry="2.6" fill="#F59E0B" />
            <ellipse cx="39" cy="54.5" rx="5" ry="2.6" fill="#F59E0B" />
            {/* Chubby egg-shaped body */}
            <ellipse cx="32" cy="36" rx="18" ry="20" fill="#3B5578" stroke="#1E293B" strokeWidth="1.8" />
            {/* White belly & face */}
            {!isBack && (
              <>
                <ellipse cx="32" cy="43" rx="12.5" ry="11.5" fill="#F8FAFC" />
                <path
                  d={`M ${19} ${28} Q ${25 + lookX * 0.5} ${21 + lookY} ${32 + lookX} ${25 + lookY} Q ${39 + lookX * 0.5} ${21 + lookY} ${45} ${28} Q ${46} ${37} ${32} ${38} Q ${18} ${37} ${19} ${28} Z`}
                  fill="#F8FAFC"
                />
              </>
            )}
            {/* Cozy coral scarf */}
            <path d="M 16 36 Q 32 42 48 36 L 47 41 Q 32 46 17 41 Z" fill="#FB7185" />
            <rect x="37" y="39" width="5" height="9" rx="2" fill="#F43F5E" />
            {/* Little tuft on head */}
            <path d="M 30 16 Q 32 10 35 15" stroke="#3B5578" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            {!isBack && (
              <>
                {renderEyes('#0F172A')}
                <ellipse cx={20 + lookX} cy={33.5 + lookY} rx="3" ry="1.8" fill="#FDA4AF" opacity="0.7" />
                <ellipse cx={44 + lookX} cy={33.5 + lookY} rx="3" ry="1.8" fill="#FDA4AF" opacity="0.7" />
                {/* Golden beak */}
                <ellipse cx={32 + lookX} cy={33.5 + lookY} rx="4.2" ry="2.6" fill="#FBBF24" stroke="#D97706" strokeWidth="1.2" />
              </>
            )}
          </g>
        )}
      </svg>
    </div>
  );
};
