import type { Map as MapLibreMap } from 'maplibre-gl';
import type { StationHealthStatus, StationHealthSummary } from '@/types/gridpulse';

export interface PrismHitBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface HudExclusionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cardLeft: number;
  cardTop: number;
  cardRight: number;
  cardBottom: number;
}

export interface PrismRenderParams {
  ctx: CanvasRenderingContext2D;
  map: MapLibreMap;
  cw: number;
  ch: number;
  time: number;
  stations: StationHealthSummary[];
  selectedArea: string;
  statusFilter: StationHealthStatus | null;
  selectedId: string | null;
  hoveredId: string | null;
  theme: 'dark' | 'light';
  towerScale: number;
  showArcs: boolean;
  hudBox: HudExclusionBox | null;
}

interface PlacedBadge {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  status: StationHealthStatus;
  isSelected: boolean;
}

const OPS_HUB_COORDS: [number, number] = [90.40302, 23.7841];

/**
 * Pure 2D high-DPI canvas renderer that draws sculpted 3D faceted crystal prism
 * monoliths, octagonal pads, parabolic energy arcs, rising micro-sparks, shockwaves,
 * targeting reticles, non-overlapping badges, and the animated HUD leader line.
 */
export function renderPrismOverlay({
  ctx,
  map,
  cw,
  ch,
  time,
  stations,
  selectedArea,
  statusFilter,
  selectedId,
  hoveredId,
  theme,
  towerScale,
  showArcs,
  hudBox,
}: PrismRenderParams): PrismHitBox[] {
  ctx.clearRect(0, 0, cw, ch);

  const zoom = map.getZoom();
  const pitch = map.getPitch();
  const isDark = theme === 'dark';

  const zFactor = Math.max(0.92, Math.min(1.48, 0.92 + (zoom - 11.5) * 0.14));
  const pitchFactor = Math.max(0.35, Math.sin((Math.max(22, pitch) * Math.PI) / 180));
  const scaleMult = zFactor * towerScale;

  const top3CritIds = new Set(
    stations
      .filter((s) => s.status === 'critical')
      .slice(0, 3)
      .map((s) => s.station.station_id)
  );

  const activeId = hoveredId ?? selectedId;

  // 0. Glowing parabolic grid energy arcs from Central Ops Hub -> visible Critical stations
  if (showArcs) {
    const hubPt = map.project(OPS_HUB_COORDS);
    stations.forEach((s, idx) => {
      if (s.status !== 'critical') return;
      const areaMatch = selectedArea === 'ALL' || s.station.area === selectedArea;
      const statusMatch = !statusFilter || s.status === statusFilter;
      if (!areaMatch || !statusMatch) return;

      const dest = map.project([s.station.lng, s.station.lat]);
      const dist = Math.hypot(dest.x - hubPt.x, dest.y - hubPt.y);
      if (dist < 24) return;

      const arcLift = Math.min(130, Math.max(44, dist * 0.34)) * pitchFactor;
      const cpX = (hubPt.x + dest.x) * 0.5;
      const cpY = (hubPt.y + dest.y) * 0.5 - arcLift;

      ctx.save();
      const arcGrad = ctx.createLinearGradient(hubPt.x, hubPt.y, dest.x, dest.y);
      arcGrad.addColorStop(
        0,
        isDark ? 'rgba(34, 211, 238, 0.50)' : 'rgba(2, 132, 199, 0.44)'
      );
      arcGrad.addColorStop(
        1,
        isDark ? 'rgba(239, 68, 68, 0.66)' : 'rgba(220, 38, 38, 0.56)'
      );
      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = s.station.station_id === activeId ? 2.1 : 1.25;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -time * 0.025;
      ctx.beginPath();
      ctx.moveTo(hubPt.x, hubPt.y);
      ctx.quadraticCurveTo(cpX, cpY, dest.x, dest.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Traveling telemetry pulse along the quadratic curve
      const t = (time * 0.00036 + idx * 0.19) % 1;
      const inv = 1 - t;
      const px = inv * inv * hubPt.x + 2 * inv * t * cpX + t * t * dest.x;
      const py = inv * inv * hubPt.y + 2 * inv * t * cpY + t * t * dest.y;
      ctx.fillStyle = isDark ? '#67E8F9' : '#0284C7';
      ctx.shadowColor = isDark ? '#22D3EE' : '#0284C7';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(px, py, s.station.station_id === activeId ? 3.4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  // Depth-sort back-to-front by projected screen base.y
  const items = stations
    .map((summary) => ({
      summary,
      base: map.project([summary.station.lng, summary.station.lat]),
    }))
    .sort((a, b) => a.base.y - b.base.y);

  const hitBoxes: PrismHitBox[] = [];
  const placedBadges: PlacedBadge[] = [];
  let activeTopPoint: { x: number; y: number } | null = null;

  for (const { summary, base } of items) {
    if (base.x < -120 || base.x > cw + 120 || base.y < -120 || base.y > ch + 220) {
      continue;
    }

    const id = summary.station.station_id;
    const areaMatch = selectedArea === 'ALL' || summary.station.area === selectedArea;
    const statusMatch = !statusFilter || summary.status === statusFilter;
    const isVisible = areaMatch && statusMatch;
    const isSelected = id === selectedId;
    const isHovered = id === hoveredId;
    const isCrit = summary.status === 'critical';
    const isWarn = summary.status === 'warning';

    const alpha = isVisible ? 1 : 0.16;
    const liftBoost = isSelected || isHovered ? 1.2 : 1.0;

    const baseH = isCrit ? 92 : isWarn ? 60 : 38;
    const baseW = isCrit ? 23 : isWarn ? 17 : 13;
    const H = baseH * scaleMult * liftBoost * (0.48 + 0.52 * pitchFactor);
    const halfW = baseW * 0.5 * scaleMult * (isSelected || isHovered ? 1.12 : 1.0);
    const depthY = halfW * 0.44 * (0.55 + 0.45 * pitchFactor);

    let rgb: string;
    let leftCol: string;
    let rightCol: string;
    let coreCol: string;
    let edgeCol: string;
    let capCol: string;

    if (isCrit) {
      rgb = '239, 68, 68';
      leftCol = isDark ? 'rgba(248, 113, 113, 0.86)' : 'rgba(239, 68, 68, 0.90)';
      rightCol = isDark ? 'rgba(153, 27, 27, 0.88)' : 'rgba(185, 28, 28, 0.92)';
      coreCol = 'rgba(255, 232, 232, 0.65)';
      edgeCol = 'rgba(255, 241, 242, 0.94)';
      capCol = isDark ? 'rgba(254, 202, 202, 0.95)' : 'rgba(252, 165, 165, 0.96)';
    } else if (isWarn) {
      rgb = '245, 158, 11';
      leftCol = isDark ? 'rgba(251, 191, 36, 0.86)' : 'rgba(245, 158, 11, 0.90)';
      rightCol = isDark ? 'rgba(180, 83, 9, 0.88)' : 'rgba(194, 65, 12, 0.90)';
      coreCol = 'rgba(254, 249, 195, 0.62)';
      edgeCol = 'rgba(254, 243, 199, 0.94)';
      capCol = 'rgba(253, 230, 138, 0.95)';
    } else {
      rgb = '16, 185, 129';
      leftCol = isDark ? 'rgba(52, 211, 153, 0.84)' : 'rgba(16, 185, 129, 0.88)';
      rightCol = isDark ? 'rgba(6, 95, 70, 0.88)' : 'rgba(4, 120, 87, 0.90)';
      coreCol = 'rgba(209, 250, 229, 0.56)';
      edgeCol = 'rgba(236, 253, 245, 0.92)';
      capCol = 'rgba(167, 243, 208, 0.95)';
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    // 1. Ground contact ambient occlusion shadow
    ctx.fillStyle = isDark ? 'rgba(0, 0, 0, 0.52)' : 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(base.x + 2, base.y + 3, halfW * 1.45, depthY * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1b. Architectural octagonal charging pad base ring
    if (isVisible) {
      const padRadX = halfW * 1.62;
      const padRadY = padRadX * 0.46;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
        const ox = base.x + Math.cos(ang) * padRadX;
        const oy = base.y + Math.sin(ang) * padRadY;
        if (k === 0) ctx.moveTo(ox, oy);
        else ctx.lineTo(ox, oy);
      }
      ctx.closePath();
      ctx.fillStyle = isDark ? `rgba(${rgb}, 0.14)` : `rgba(${rgb}, 0.10)`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgb}, ${isSelected ? 0.85 : 0.45})`;
      ctx.lineWidth = isSelected ? 1.4 : 0.9;
      ctx.stroke();
    }

    // 2. Soft ground glow pad
    const padR = halfW * (isCrit ? 2.8 : 2.1);
    const padGrad = ctx.createRadialGradient(base.x, base.y, 1, base.x, base.y, padR);
    padGrad.addColorStop(0, `rgba(${rgb}, ${isDark ? 0.58 : 0.44})`);
    padGrad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = padGrad;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, padR, padR * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Dual animated radar shockwave rings
    if (isVisible && (isCrit || isSelected)) {
      const rings = isCrit ? 2 : 1;
      for (let r = 0; r < rings; r++) {
        const phase = (time * 0.00055 + r * 0.5) % 1;
        const rx = halfW * (1.2 + phase * 3.4);
        const ry = rx * 0.46;
        ctx.beginPath();
        ctx.ellipse(base.x, base.y, rx, ry, 0, 0, Math.PI * 2);
        const rRgb = isSelected && !isCrit ? '34, 211, 238' : rgb;
        ctx.strokeStyle = `rgba(${rRgb}, ${(1 - phase) * 0.82})`;
        ctx.lineWidth = isSelected ? 2.1 : 1.6;
        ctx.stroke();
      }
    }

    // 4. Rotating dashed targeting reticle
    if (isVisible && (isSelected || isHovered)) {
      const retR = halfW * 2.15;
      ctx.save();
      ctx.translate(base.x, base.y);
      ctx.scale(1, 0.46);
      ctx.rotate(time * 0.0011);
      ctx.beginPath();
      ctx.arc(0, 0, retR, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#22D3EE' : '#0284C7';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Sculpted 3D isometric diamond prism coordinates
    const bL = { x: base.x - halfW, y: base.y };
    const bF = { x: base.x, y: base.y + depthY };
    const bR = { x: base.x + halfW, y: base.y };

    const topY = base.y - H;
    const tL = { x: base.x - halfW * 0.94, y: topY };
    const tF = { x: base.x, y: topY + depthY * 0.94 };
    const tR = { x: base.x + halfW * 0.94, y: topY };
    const tB = { x: base.x, y: topY - depthY * 0.94 };

    // 6. Vertical light shaft above critical & selected towers
    if (isVisible && (isCrit || isSelected)) {
      const beamTopY = topY - H * 0.45;
      const beamGrad = ctx.createLinearGradient(base.x, topY, base.x, beamTopY);
      beamGrad.addColorStop(0, `rgba(${rgb}, 0.42)`);
      beamGrad.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = halfW * 0.92;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(base.x, topY);
      ctx.lineTo(base.x, beamTopY);
      ctx.stroke();
    }

    // 7. Lit left face & shaded right face
    const leftGrad = ctx.createLinearGradient(bL.x, bL.y, tF.x, tF.y);
    leftGrad.addColorStop(0, leftCol);
    leftGrad.addColorStop(1, `rgba(${rgb}, 0.62)`);

    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(bF.x, bF.y);
    ctx.lineTo(tF.x, tF.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.closePath();
    ctx.fillStyle = leftGrad;
    ctx.fill();

    const rightGrad = ctx.createLinearGradient(bF.x, bF.y, tR.x, tR.y);
    rightGrad.addColorStop(0, rightCol);
    rightGrad.addColorStop(1, `rgba(${rgb}, 0.48)`);

    ctx.beginPath();
    ctx.moveTo(bF.x, bF.y);
    ctx.lineTo(bR.x, bR.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(tF.x, tF.y);
    ctx.closePath();
    ctx.fillStyle = rightGrad;
    ctx.fill();

    // 8. Luminous inner energy core pillar
    const coreW = halfW * 0.28;
    const coreGrad = ctx.createLinearGradient(base.x, base.y, base.x, topY);
    coreGrad.addColorStop(0, coreCol);
    coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(base.x - coreW * 0.5, topY + depthY * 0.6, coreW, H - depthY * 0.6);

    // 9. Animated rising holographic scanline shimmer
    if (isVisible) {
      const shT = (time * 0.00065 + summary.urgencyScore * 0.017) % 1;
      const shY = base.y - shT * H;
      const shH = Math.max(6, H * 0.14);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.28 * (1 - Math.abs(shT - 0.5) * 1.4)})`;
      ctx.beginPath();
      ctx.moveTo(bL.x, shY);
      ctx.lineTo(bF.x, shY + depthY * 0.85);
      ctx.lineTo(bR.x, shY);
      ctx.lineTo(bR.x, Math.max(topY, shY - shH));
      ctx.lineTo(bF.x, Math.max(topY + depthY * 0.85, shY - shH + depthY * 0.85));
      ctx.lineTo(bL.x, Math.max(topY, shY - shH));
      ctx.closePath();
      ctx.fill();
    }

    // 10. Crisp specular wireframe edges
    ctx.strokeStyle = isSelected ? (isDark ? '#22D3EE' : '#0284C7') : edgeCol;
    ctx.lineWidth = isSelected ? 1.8 : 1.15;
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(bF.x, bF.y);
    ctx.lineTo(tF.x, tF.y);
    ctx.moveTo(bR.x, bR.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(bF.x, bF.y);
    ctx.lineTo(bR.x, bR.y);
    ctx.stroke();

    // 11. Beveled diamond top cap
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y);
    ctx.lineTo(tF.x, tF.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(tB.x, tB.y);
    ctx.closePath();
    ctx.fillStyle = capCol;
    ctx.fill();
    ctx.strokeStyle = isSelected ? '#67E8F9' : '#FFFFFF';
    ctx.lineWidth = isSelected ? 1.8 : 1.25;
    ctx.stroke();

    // 12. Lightning glyph + rising crystalline micro-sparks
    if (isCrit && isVisible && H > 55) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(Math.max(10, halfW * 0.92))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', base.x, topY + H * 0.3);
    }

    if (isVisible && (isCrit || isSelected)) {
      for (let sp = 0; sp < 4; sp++) {
        const pPhase = (time * 0.00048 + sp * 0.25 + summary.urgencyScore * 0.013) % 1;
        const sx = base.x + Math.sin(pPhase * Math.PI * 2 + sp * 1.7) * (halfW * 1.12);
        const sy = base.y - pPhase * (H * 1.26);
        const sAlpha = Math.sin(pPhase * Math.PI) * 0.85;
        ctx.fillStyle =
          isSelected && !isCrit
            ? `rgba(103, 232, 249, ${sAlpha})`
            : `rgba(255, 255, 255, ${sAlpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, isSelected ? 1.7 : 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    hitBoxes.push({
      id,
      minX: base.x - halfW - 6,
      maxX: base.x + halfW + 6,
      minY: topY - depthY - 6,
      maxY: base.y + depthY + 6,
    });

    if (id === activeId) {
      activeTopPoint = { x: base.x, y: topY - depthY };
    }

    // 13a. Collect non-overlapping micro-badges (avoiding HUD card box)
    if (isVisible && (top3CritIds.has(id) || isSelected)) {
      const labelText = `${id} • ${summary.status.toUpperCase()}`;
      ctx.font = '700 9.5px var(--font-mono), monospace';
      const bw = ctx.measureText(labelText).width + 12;
      const bh = 18;
      const bx = base.x - bw * 0.5;
      const by = topY - depthY - 24;

      const collidesHud =
        hudBox !== null &&
        !(
          bx + bw < hudBox.x ||
          bx > hudBox.x + hudBox.w ||
          by + bh < hudBox.y ||
          by > hudBox.y + hudBox.h
        );
      const collides =
        collidesHud ||
        placedBadges.some(
          (p) =>
            !(
              bx + bw < p.x - 4 ||
              bx > p.x + p.w + 4 ||
              by + bh < p.y - 4 ||
              by > p.y + p.h + 4
            )
        );
      if (!collides && by > 12 && bx > 10 && bx + bw < cw - 10) {
        placedBadges.push({
          x: bx,
          y: by,
          w: bw,
          h: bh,
          text: labelText,
          status: summary.status,
          isSelected,
        });
      }
    }
  }

  // 13b. Render non-overlapping micro-badges
  for (const b of placedBadges) {
    ctx.save();
    ctx.fillStyle = isDark ? 'rgba(8, 15, 26, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = b.isSelected
      ? isDark
        ? '#22D3EE'
        : '#0284C7'
      : 'rgba(239, 68, 68, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle =
      b.status === 'critical'
        ? isDark
          ? '#FCA5A5'
          : '#DC2626'
        : isDark
          ? '#F1F5F9'
          : '#0F172A';
    ctx.font = '700 9.5px var(--font-mono), monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, b.x + b.w * 0.5, b.y + b.h * 0.5 + 0.5);
    ctx.restore();
  }

  // 14. Glowing angled leader line anchored cleanly to the nearest outer HUD card edge (never crossing card text)
  if (
    activeTopPoint &&
    hudBox &&
    activeTopPoint.x > 0 &&
    activeTopPoint.x < cw &&
    activeTopPoint.y > 0 &&
    activeTopPoint.y < ch
  ) {
    const { x: tx, y: ty } = activeTopPoint;
    const { cardLeft, cardTop, cardRight, cardBottom } = hudBox;
    const insideCard =
      tx >= cardLeft - 2 &&
      tx <= cardRight + 2 &&
      ty >= cardTop - 2 &&
      ty <= cardBottom + 2;

    if (!insideCard) {
      let anchorX: number;
      let anchorY: number;
      let elbowX: number;
      let elbowY: number;

      if (tx < cardLeft - 6) {
        // Connect to outer LEFT edge of HUD card
        anchorX = cardLeft - 1;
        anchorY = Math.max(cardTop + 18, Math.min(cardBottom - 18, ty));
        elbowX = Math.max(tx + 8, anchorX - 20);
        elbowY = anchorY;
      } else if (ty > cardBottom + 6) {
        // Tower sits below HUD card: route to outer BOTTOM edge cleanly
        anchorX = Math.max(cardLeft + 24, Math.min(cardRight - 24, tx));
        anchorY = cardBottom + 1;
        elbowX = anchorX;
        elbowY = Math.min(ty - 8, anchorY + 16);
      } else if (tx > cardRight + 6) {
        // Tower sits right of HUD card: route to outer RIGHT edge cleanly
        anchorX = cardRight + 1;
        anchorY = Math.max(cardTop + 18, Math.min(cardBottom - 18, ty));
        elbowX = Math.min(tx - 8, anchorX + 18);
        elbowY = anchorY;
      } else {
        // Tower sits above HUD card: route to outer TOP edge cleanly
        anchorX = Math.max(cardLeft + 24, Math.min(cardRight - 24, tx));
        anchorY = cardTop - 1;
        elbowX = anchorX;
        elbowY = Math.max(ty + 8, anchorY - 14);
      }

      ctx.save();
      ctx.strokeStyle = isDark ? 'rgba(34, 211, 238, 0.88)' : 'rgba(2, 132, 199, 0.92)';
      ctx.lineWidth = 1.7;
      ctx.shadowColor = isDark ? '#22D3EE' : '#0284C7';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(anchorX, anchorY);
      ctx.stroke();

      // Traveling glowing data bead along the leader line
      const lt = (time * 0.00095) % 1;
      let bx: number;
      let by: number;
      if (lt < 0.78) {
        const f = lt / 0.78;
        bx = tx + (elbowX - tx) * f;
        by = ty + (elbowY - ty) * f;
      } else {
        const f = (lt - 0.78) / 0.22;
        bx = elbowX + (anchorX - elbowX) * f;
        by = elbowY + (anchorY - elbowY) * f;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(bx, by, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isDark ? '#67E8F9' : '#0284C7';
      ctx.beginPath();
      ctx.arc(tx, ty, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return hitBoxes;
}
