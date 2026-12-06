import React, { useEffect, useRef } from 'react';
import { Box, Typography, Paper, Chip } from '@mui/material';

export const VrTelemetryCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let time = 0;

    const render = () => {
      time += 0.02;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw background grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
      ctx.lineWidth = 1;
      const step = 30;
      for (let x = 0; x < canvas.width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw 25 VR Station Nodes on radar grid
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

      for (let i = 1; i <= 25; i++) {
        const angle = (i / 25) * Math.PI * 2 + time * 0.2;
        const radius = 60 + (i % 3) * 35;
        const x = centerX + Math.cos(angle) * radius;
        const y = centerY + Math.sin(angle) * radius;

        // Draw connections
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.lineTo(x, y);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
        ctx.stroke();

        // Node glow
        const nodeGlow = Math.sin(time * 3 + i) * 3 + 6;
        ctx.beginPath();
        ctx.arc(x, y, nodeGlow, 0, Math.PI * 2);
        ctx.fillStyle = i === 10 || i === 18 || i === 22 || i === 25 ? '#00ff88' : '#38bdf8';
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Label
        ctx.fillStyle = '#ffffff';
        ctx.font = '9px monospace';
        ctx.fillText(`ST-${i}`, x + 8, y + 3);
      }

      // Draw central VR Hub
      ctx.beginPath();
      ctx.arc(centerX, centerY, 12, 0, Math.PI * 2);
      ctx.fillStyle = '#eab308';
      ctx.shadowColor = '#eab308';
      ctx.shadowBlur = 15;
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = '#000000';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VR', centerX, centerY);

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <Paper sx={{ p: 2, bgcolor: 'rgba(5, 10, 25, 0.7)', borderRadius: 3, border: '1px solid rgba(56, 189, 248, 0.2)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Typography variant="subtitle1" fontWeight="bold" color="#38bdf8">
          Télémétrie 3D & 25 Stations VR (Temps Réel)
        </Typography>
        <Chip label="25/25 En Ligne (7777 UDP)" size="small" sx={{ bgcolor: 'rgba(0,255,136,0.15)', color: '#00ff88', border: '1px solid #00ff88' }} />
      </Box>
      <Box display="flex" justifyContent="center">
        <canvas ref={canvasRef} width={500} height={260} style={{ borderRadius: 8, background: 'rgba(2, 6, 16, 0.9)' }} />
      </Box>
    </Paper>
  );
};
