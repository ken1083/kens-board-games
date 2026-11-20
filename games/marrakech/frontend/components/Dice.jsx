import React from 'react';
import { cn } from '@utils/utils';

/**
 * Marrakech Dice Component - Premium 3D Beveled Version
 * 
 * Features:
 * - Reduced size for better proportions with dots
 * - Beveled edges and realistic lighting gradients
 * - Carved-in pips with depth
 * - Subtle ambient shadow
 */
export function Dice({ t, value, isRolling, onClick, size = 'large', className }) {
  const isSmall = size === 'small';
  const diceValue = value || 1;
  const filterId = React.useId().replace(/:/g, "");

  // Carved Dot component with deeper "burnt-in" look
  const Dot = ({ className }) => (
    <div
      className={cn(
        "rounded-full bg-[#1a0c00] shadow-[inset_0_3px_4px_rgba(0,0,0,1),0_1px_1px_rgba(255,255,255,0.1)]",
        isSmall ? "w-2.5 h-2.5" : "w-4 h-4",
        className
      )}
    />
  );

  // Wood texture overlay
  const textureOverlay = (
    <div
      className="absolute inset-0 pointer-events-none opacity-25 mix-blend-overlay rounded-xl border border-black/10"
      style={{
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='w'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.012 0.15' numOctaves='3'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23w)'/%3E%3C/svg%3E")`,
        backgroundSize: '150% 150%',
      }}
    />
  );

  // Render pips
  const renderPips = (val) => {
    switch (val) {
      case 1:
        return <Dot className={isSmall ? "w-3.5 h-3.5" : "w-6 h-6"} />;
      case 2:
        return (
          <div className="w-full h-full p-2.5 grid grid-cols-2 grid-rows-2">
            <Dot className="col-start-2 justify-self-center self-center" />
            <Dot className="col-start-1 row-start-2 justify-self-center self-center" />
          </div>
        );
      case 3:
        return (
          <div className="w-full h-full p-2 grid grid-cols-3 grid-rows-3">
            <Dot className="col-start-3 row-start-1 justify-self-center self-center" />
            <Dot className="col-start-2 row-start-2 justify-self-center self-center" />
            <Dot className="col-start-1 row-start-3 justify-self-center self-center" />
          </div>
        );
      case 4:
        return (
          <div className="w-full h-full p-3 grid grid-cols-2 grid-rows-2 gap-2">
            <Dot className="justify-self-center self-center" />
            <Dot className="justify-self-center self-center" />
            <Dot className="justify-self-center self-center" />
            <Dot className="justify-self-center self-center" />
          </div>
        );
      default:
        return null;
    }
  };

  const getRotation = (val) => {
    if (isRolling) return undefined;

    // For small dice, show exactly one face flat for better readability
    if (isSmall) {
      switch (val) {
        case 1: return "rotateX(0deg) rotateY(0deg)";
        case 2: return "rotateX(-90deg) rotateY(0deg)";
        case 3: return "rotateY(-90deg) rotateX(0deg)";
        case 4: return "rotateY(90deg) rotateX(0deg)";
        default: return "rotateX(0deg) rotateY(0deg)";
      }
    }

    // Add a slight perspective tilt for LARGE rolling dice
    const tiltX = -20; // Tilt down to show top
    const tiltY = 25;  // Tilt right to show side

    switch (val) {
      case 1: return `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
      case 2: return `rotateX(${tiltX - 90}deg) rotateY(${tiltY}deg)`;
      case 3: return `rotateX(${tiltX}deg) rotateY(${tiltY - 90}deg)`;
      case 4: return `rotateX(${tiltX}deg) rotateY(${tiltY + 90}deg)`;
      default: return `rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
    }
  };

  const diceBaseSize = isSmall ? 48 : 64; // Small: 48px, Large: 64px
  const diceBaseClass = isSmall ? "w-12 h-12" : "w-16 h-16";
  const faceTranslate = `${diceBaseSize / 2}px`;

  // Base Face Styles: Lighter wood color for corners
  const sharedFaceStyles = cn(
    "absolute inset-0 backface-hidden flex items-center justify-center overflow-visible bg-[#78350f] rounded-sm",
    "shadow-[0_0_1px_rgba(0,0,0,0.5)]"
  );

  // Inner Face Styles: More rounded (2xl)
  const innerFaceClass = cn(
    "absolute inset-0 rounded-3xl overflow-hidden flex items-center justify-center",
    "shadow-[inset_0_0_10px_rgba(0,0,0,0.3),0_0_1px_rgba(255,255,255,0.1)]"
  );
  const Root = onClick ? 'button' : 'div';
  const rootProps = onClick ? {
    type: 'button',
    disabled: isRolling,
    onClick,
    'aria-label': isRolling ? t('action.rolling') : t('action.rollDieShowing', { value: diceValue }),
  } : {};

  return (
    <Root
      className={cn(
        "relative transition-all duration-300",
        diceBaseClass,
        onClick && "cursor-pointer border-0 bg-transparent p-0 appearance-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-700 focus-visible:ring-offset-2 disabled:cursor-wait",
        className
      )}
      style={{ perspective: '1000px' }}
      {...rootProps}
    >
      {/* Ambient Shadow (Only for large dice) */}
      {!isRolling && !isSmall && (
        <div
          className="absolute -bottom-2 left-1/2 -translate-x-1/2 w-[80%] h-4 bg-black/20 blur-md rounded-[100%] pointer-events-none"
          style={{ transform: 'rotateX(90deg) translateZ(-60px)' }}
        />
      )}

      <div
        className={cn(
          "w-full h-full relative transition-transform duration-700 ease-out",
          isRolling && "animate-dice-tumble"
        )}
        style={{
          transformStyle: 'preserve-3d',
          transform: getRotation(diceValue)
        }}
      >
        {/* Face 1 (Front) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateY(0deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-br from-[#A65E2E] to-[#8B4513]")}>
            {textureOverlay}
            {renderPips(1)}
          </div>
        </div>

        {/* Face 2 (Top) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateX(90deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-br from-[#B87333] to-[#A65E2E]")}>
            {textureOverlay}
            {renderPips(2)}
          </div>
        </div>

        {/* Face 3 (Right) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateY(90deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-bl from-[#8B4513] to-[#78350F]")}>
            {textureOverlay}
            {renderPips(3)}
          </div>
        </div>

        {/* Face 4 (Left) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateY(-90deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-br from-[#8B4513] to-[#78350F]")}>
            {textureOverlay}
            {renderPips(4)}
          </div>
        </div>

        {/* Face 5 (Bottom) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateX(-90deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-t from-[#3D1D02] to-[#5D2E12]")}>
            {textureOverlay}
            {renderPips(2)}
          </div>
        </div>

        {/* Face 6 (Back) */}
        <div
          className={sharedFaceStyles}
          style={{ transform: `rotateY(180deg) translateZ(${faceTranslate})` }}
        >
          <div className={cn(innerFaceClass, "bg-gradient-to-b from-[#3D1D02] to-[#311100]")}>
            {textureOverlay}
            {renderPips(3)}
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes dice-tumble {
          0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg); }
          25% { transform: rotateX(180deg) rotateY(90deg) rotateZ(45deg); }
          50% { transform: rotateX(360deg) rotateY(180deg) rotateZ(90deg); }
          75% { transform: rotateX(540deg) rotateY(270deg) rotateZ(135deg); }
          100% { transform: rotateX(720deg) rotateY(360deg) rotateZ(180deg); }
        }
        .animate-dice-tumble {
          animation: dice-tumble 0.6s linear infinite;
        }
        .backface-hidden {
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
        }
      `}} />
    </Root>
  );
}
