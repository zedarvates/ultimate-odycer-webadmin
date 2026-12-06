import React, { useEffect, useRef, useState } from 'react';
import { Box, Typography, Paper, Chip, Tooltip, Stack } from '@mui/material';

interface GridCellData {
  x: number;
  z: number;
  density: number;
  entityTypes: { players: number; mobs: number; boss: boolean };
}

export const SpatialAoiHeatmapCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeEntities, setActiveEntities] = useState<number>(48);
  const [activeCellsCount, setActiveCellsCount] = useState<number>(14);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let time = 0;

    const gridCols = 16;
    const gridRows = 10;
    const cellWidth = canvas.width / gridCols;
    const cellHeight = canvas.height / gridRows;

    const render = () => {
      time += 0.03;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background cell rendering with SpatialGrid2D 32x32m representation
      for (let c = 0; c < gridCols; c++) {
        for (let r = 0; r < gridRows; r++) {
          const px = c * cellWidth;
          const py = r * cellHeight;

          // Compute simulated density wave
          const wave = Math.sin(time * 1.5 + c * 0.4 + r * 0.3);
          const density = Math.max(0, Math.min(1, (wave + 1) / 2 * ((c + r) % 3 === 0 ? 0.9 : 0.2)));

          // Cell background color (Heatmap: dark blue -> emerald -> amber -> crimson)
          if (density > 0.7) {
            ctx.fillStyle = `rgba(239, 68, 68, ${0.2 + density * 0.4})`; // Crimson
          } else if (density > 0.4) {
            ctx.fillStyle = `rgba(245, 158, 11, ${0.15 + density * 0.3})`; // Amber
          } else if (density > 0.1) {
            ctx.fillStyle = `rgba(16, 185, 129, ${0.1 + density * 0.2})`; // Emerald
          } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.4)'; // Dark Slate
          }

          ctx.fillRect(px + 1, py + 1, cellWidth - 2, cellHeight - 2);

          // Grid line stroke
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, cellWidth, cellHeight);
        }
      }

      // Render Boss Entity Marker (Center-Right Zone)
      const bossX = cellWidth * 11 + cellWidth / 2;
      const bossY = cellHeight * 4 + cellHeight / 2;
      const pulse = Math.sin(time * 4) * 4 + 10;

      ctx.beginPath();
      ctx.arc(bossX, bossY, pulse + 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.3)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(bossX, bossY, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 12;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BOSS', bossX, bossY);

      // Render Player Nodes
      for (let p = 0; p < 12; p++) {
        const px = cellWidth * (3 + (p % 4)) + Math.sin(time + p) * 15;
        const py = cellHeight * (2 + Math.floor(p / 4)) + Math.cos(time * 0.8 + p) * 12;

        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8'; // Cyan Player
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(5, 10, 25, 0.75)', borderRadius: 3, border: '1px solid rgba(56, 189, 248, 0.25)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <Typography variant="subtitle1" fontWeight="bold" color="#38bdf8">
            Carte Thermique AOI (SpatialGrid2D - 32x32m)
          </Typography>
          <Chip label="O(1) Spatial Indexing" size="small" sx={{ bgcolor: 'rgba(56,189,248,0.15)', color: '#38bdf8', border: '1px solid #38bdf8' }} />
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center">
          <Chip label={`${activeEntities} Entités Actives`} size="small" sx={{ bgcolor: 'rgba(16,185,129,0.15)', color: '#10b981' }} />
          <Chip label={`${activeCellsCount} Cellules Occupées`} size="small" sx={{ bgcolor: 'rgba(245,158,11,0.15)', color: '#f59e0b' }} />
        </Stack>
      </Box>

      <Box display="flex" justifyContent="center">
        <canvas ref={canvasRef} width={580} height={260} style={{ borderRadius: 8, background: 'rgba(2, 6, 16, 0.95)', border: '1px solid rgba(255,255,255,0.05)' }} />
      </Box>

      {/* Legend Footer */}
      <Box display="flex" justifyContent="center" gap={3} mt={1.5}>
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#38bdf8', boxShadow: '0 0 6px #38bdf8' }} />
          <Typography variant="caption" color="gray">Joueur</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#ef4444', boxShadow: '0 0 6px #ef4444' }} />
          <Typography variant="caption" color="gray">Boss Raid</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: 'rgba(239, 68, 68, 0.4)', border: '1px solid #ef4444' }} />
          <Typography variant="caption" color="gray">Haute Densité (&gt;70%)</Typography>
        </Box>
        <Box display="flex" alignItems="center" gap={1}>
          <Box sx={{ width: 12, height: 12, borderRadius: 1, bgcolor: 'rgba(16, 185, 129, 0.3)', border: '1px solid #10b981' }} />
          <Typography variant="caption" color="gray">Zone Calme (&lt;40%)</Typography>
        </Box>
      </Box>
    </Paper>
  );
};
