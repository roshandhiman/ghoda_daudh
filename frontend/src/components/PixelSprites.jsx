import React from 'react'

/**
 * Crisp 16x14 pixel-art galloping horse facing RIGHT.
 * Alternates leg positions via `frame` (0 or 1) when racing.
 */
export function PixelHorseSprite({ coat = '#C66B27', mane = '#4A2511', jockey = '#FF3355', frame = 0, isWinner = false }) {
  return (
    <svg
      width="56"
      height="48"
      viewBox="0 0 16 14"
      shapeRendering="crispEdges"
      style={{
        display: 'block',
        filter: isWinner
          ? 'drop-shadow(0 0 4px #FFD700) drop-shadow(1px 1px 0 #000)'
          : 'drop-shadow(1px 2px 0 rgba(0,0,0,0.65))',
      }}
    >
      {/* Jockey helmet & jersey */}
      <rect x="7" y="1" width="3" height="2" fill={jockey} />
      <rect x="9" y="2" width="2" height="1" fill="#FFD1A4" />
      <rect x="6" y="3" width="3" height="2" fill={jockey} />
      <rect x="7" y="5" width="3" height="1" fill="#FFFFFF" />

      {/* Horse ears & head (facing right) */}
      <rect x="11" y="2" width="1" height="1" fill={coat} />
      <rect x="11" y="3" width="3" height="2" fill={coat} />
      <rect x="14" y="4" width="2" height="2" fill={coat} />
      {/* Eye */}
      <rect x="13" y="3" width="1" height="1" fill="#111111" />
      {/* Bridle */}
      <rect x="14" y="5" width="1" height="1" fill="#FFD700" />

      {/* Mane & neck */}
      <rect x="10" y="3" width="1" height="3" fill={mane} />
      <rect x="10" y="4" width="2" height="3" fill={coat} />

      {/* Body */}
      <rect x="4" y="6" width="7" height="3" fill={coat} />
      <rect x="5" y="5" width="5" height="1" fill={coat} />
      {/* Saddle */}
      <rect x="6" y="5" width="3" height="2" fill={jockey} />

      {/* Tail */}
      {frame === 0 ? (
        <>
          <rect x="2" y="6" width="2" height="1" fill={mane} />
          <rect x="1" y="7" width="2" height="2" fill={mane} />
        </>
      ) : (
        <>
          <rect x="2" y="5" width="2" height="1" fill={mane} />
          <rect x="1" y="5" width="2" height="2" fill={mane} />
        </>
      )}

      {/* Animated Legs (2-frame gallop!) */}
      {frame === 0 ? (
        <>
          {/* Back legs extended back */}
          <rect x="3" y="9" width="1" height="2" fill={coat} />
          <rect x="2" y="11" width="1" height="2" fill={mane} />
          <rect x="5" y="9" width="1" height="3" fill={coat} />
          <rect x="5" y="12" width="1" height="1" fill={mane} />
          {/* Front legs reaching forward */}
          <rect x="10" y="9" width="1" height="2" fill={coat} />
          <rect x="11" y="11" width="2" height="1" fill={mane} />
          <rect x="9" y="9" width="1" height="3" fill={coat} />
          <rect x="9" y="12" width="1" height="1" fill={mane} />
        </>
      ) : (
        <>
          {/* Legs tucked / opposite stride */}
          <rect x="4" y="9" width="1" height="2" fill={coat} />
          <rect x="5" y="11" width="1" height="2" fill={mane} />
          <rect x="6" y="9" width="1" height="2" fill={coat} />
          <rect x="7" y="11" width="1" height="1" fill={mane} />
          <rect x="9" y="9" width="1" height="2" fill={coat} />
          <rect x="8" y="11" width="1" height="2" fill={mane} />
          <rect x="10" y="9" width="1" height="3" fill={coat} />
          <rect x="10" y="12" width="1" height="1" fill={mane} />
        </>
      )}
    </svg>
  )
}

/**
 * Pixel-art green bush with highlights and berries/flowers.
 */
export function PixelBush({ variant = 0 }) {
  const accent = variant % 2 === 0 ? '#FF4D6D' : '#FFE066'
  return (
    <svg width="40" height="28" viewBox="0 0 12 9" shapeRendering="crispEdges" style={{ display: 'block' }}>
      <rect x="3" y="1" width="6" height="2" fill="#1E7D22" />
      <rect x="1" y="3" width="10" height="4" fill="#1E7D22" />
      <rect x="2" y="7" width="8" height="2" fill="#145318" />
      {/* Highlights */}
      <rect x="4" y="2" width="3" height="1" fill="#4ADE80" />
      <rect x="2" y="3" width="3" height="2" fill="#22C55E" />
      <rect x="6" y="3" width="4" height="2" fill="#22C55E" />
      <rect x="3" y="5" width="6" height="2" fill="#16A34A" />
      {/* Pixel flowers/berries */}
      <rect x="3" y="4" width="1" height="1" fill={accent} />
      <rect x="8" y="3" width="1" height="1" fill={accent} />
      <rect x="6" y="6" width="1" height="1" fill={accent} />
    </svg>
  )
}

/**
 * Pixel-art cloud for the cartoonish sky.
 */
export function PixelCloud() {
  return (
    <svg width="64" height="28" viewBox="0 0 16 7" shapeRendering="crispEdges" style={{ display: 'block' }}>
      <rect x="5" y="1" width="5" height="2" fill="#FFFFFF" />
      <rect x="3" y="2" width="10" height="3" fill="#FFFFFF" />
      <rect x="1" y="4" width="14" height="2" fill="#FFFFFF" />
      <rect x="2" y="6" width="12" height="1" fill="#CBE7FF" />
    </svg>
  )
}

/**
 * Pixel-art golden trophy.
 */
export function PixelTrophy() {
  return (
    <svg width="72" height="72" viewBox="0 0 16 16" shapeRendering="crispEdges" style={{ margin: '0 auto', display: 'block' }}>
      <rect x="4" y="2" width="8" height="2" fill="#FFD700" />
      <rect x="2" y="3" width="2" height="3" fill="#FFA500" />
      <rect x="12" y="3" width="2" height="3" fill="#FFA500" />
      <rect x="4" y="4" width="8" height="4" fill="#FFD700" />
      <rect x="5" y="4" width="2" height="3" fill="#FFF3A1" />
      <rect x="5" y="8" width="6" height="2" fill="#E6A100" />
      <rect x="7" y="10" width="2" height="2" fill="#E6A100" />
      <rect x="4" y="12" width="8" height="2" fill="#B8860B" />
      <rect x="3" y="14" width="10" height="1" fill="#8B6508" />
    </svg>
  )
}
