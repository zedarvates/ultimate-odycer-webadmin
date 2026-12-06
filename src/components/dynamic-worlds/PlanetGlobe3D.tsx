import React, { useRef, useEffect, useState } from 'react';
import { Box, Typography, Button, Paper, Stack, Chip } from '@mui/material';
import { RotateLeft, Public, Security, CloudQueue } from '@mui/icons-material';

interface PlanetGlobe3DProps {
  planetName: string;
  killZoneEnabled: boolean;
  offsetMeters: number;
  radiusMeters: number;
  atmosphereCeilingMeters?: number;
  respawnX?: number;
  respawnY?: number;
  respawnZ?: number;
}

export const PlanetGlobe3D: React.FC<PlanetGlobe3DProps> = ({
  planetName,
  killZoneEnabled,
  offsetMeters,
  radiusMeters,
  atmosphereCeilingMeters = 5000,
  respawnX = 0,
  respawnY = 10,
  respawnZ = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rotationX, setRotationX] = useState<number>(0.3);
  const [rotationY, setRotationY] = useState<number>(0.5);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const render = () => {
      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = 80;

      ctx.clearRect(0, 0, width, height);

      // Background space glow
      const spaceGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, width / 2);
      spaceGrad.addColorStop(0, '#0a0d1a');
      spaceGrad.addColorStop(1, '#020308');
      ctx.fillStyle = spaceGrad;
      ctx.fillRect(0, 0, width, height);

      // 3D Projection helper
      const project = (x: number, y: number, z: number) => {
        // Rotate Y
        const cosY = Math.cos(rotationY);
        const sinY = Math.sin(rotationY);
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;

        // Rotate X
        const cosX = Math.cos(rotationX);
        const sinX = Math.sin(rotationX);
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        const scale = 300 / (300 + z2);
        return {
          px: cx + x1 * scale,
          py: cy + y2 * scale,
          z: z2,
          scale,
        };
      };

      // 1. Render Atmosphere Ceiling Sphere (+5000m)
      const atmRadius = baseRadius + (atmosphereCeilingMeters / 5000) * 35;
      ctx.beginPath();
      ctx.arc(cx, cy, atmRadius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 180, 255, 0.06)';
      ctx.strokeStyle = 'rgba(0, 210, 255, 0.4)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. Render Deepest Point Abyssal Killzone Sphere (-800m)
      if (killZoneEnabled) {
        const kzOffsetY = (offsetMeters / 1000) * 15;
        const kzRadius = (radiusMeters / 1000) * 45;
        const kzCenter = project(0, -kzOffsetY, 0);

        ctx.beginPath();
        ctx.arc(kzCenter.px, kzCenter.py, kzRadius * kzCenter.scale, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 30, 60, 0.15)';
        ctx.strokeStyle = 'rgba(255, 50, 80, 0.8)';
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      }

      // 3. Render Planet Body Sphere
      const planetGrad = ctx.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, baseRadius);
      planetGrad.addColorStop(0, '#2b6cb0');
      planetGrad.addColorStop(0.5, '#1a365d');
      planetGrad.addColorStop(1, '#0f172a');

      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.fillStyle = planetGrad;
      ctx.shadowColor = 'rgba(0, 212, 255, 0.3)';
      ctx.shadowBlur = 15;
      ctx.fill();
      // Draw Hydrography & River Arcs
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let lat = -0.4; lat <= 0.4; lat += 0.2) {
        const p1 = project(Math.sin(lat) * baseRadius, Math.cos(lat) * baseRadius * 0.8, baseRadius * 0.5);
        const p2 = project(Math.sin(lat + 0.3) * baseRadius, Math.cos(lat + 0.3) * baseRadius * 0.4, baseRadius * 0.2);
        if (p1.z > -30 && p2.z > -30) {
          ctx.moveTo(p1.px, p1.py);
          ctx.lineTo(p2.px, p2.py);
        }
      }
      ctx.stroke();

      // Draw SimCity POIs & Painted Zones (Sanctuary, Cemetery, Farm, Urban)
      const pois = [
        { label: '⛩️ Sanctuaire', x: 25, y: 15, z: 65, color: '#f59e0b' },
        { label: '🪦 Cimetière', x: -35, y: -20, z: 55, color: '#94a3b8' },
        { label: '⚔️ Zone Farm Lv.45', x: 45, y: -30, z: 40, color: '#ef4444' },
        { label: '🟩 Capitale', x: -10, y: 35, z: 50, color: '#10b981' }
      ];

      pois.forEach(poi => {
        const p = project(poi.x, poi.y, poi.z);
        if (p.z > -20) {
          ctx.fillStyle = poi.color;
          ctx.beginPath();
          ctx.arc(p.px, p.py, 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = poi.color;
          ctx.font = '10px sans-serif';
          ctx.fillText(poi.label, p.px + 6, p.py + 3);
        }
      });
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // 4. Render Latitude / Longitude 3D Lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let first = true;
        for (let lon = 0; lon <= 360; lon += 15) {
          const radLat = (lat * Math.PI) / 180;
          const radLon = (lon * Math.PI) / 180;
          const x = baseRadius * Math.cos(radLat) * Math.sin(radLon);
          const y = baseRadius * Math.sin(radLat);
          const z = baseRadius * Math.cos(radLat) * Math.cos(radLon);

          const pt = project(x, y, z);
          if (pt.z < 0) { // Front side only
            if (first) {
              ctx.moveTo(pt.px, pt.py);
              first = false;
            } else {
              ctx.lineTo(pt.px, pt.py);
            }
          }
        }
        ctx.stroke();
      }

      // 5. Render Spawn Point Marker (3D)
      const spawnPt = project(respawnX * 0.1, baseRadius + respawnY * 0.1, respawnZ * 0.1);
      if (spawnPt.z < 0) {
        ctx.beginPath();
        ctx.arc(spawnPt.px, spawnPt.py, 5 * spawnPt.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#00ff88';
        ctx.shadowColor = '#00ff88';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = '#ffffff';
        ctx.font = '10px monospace';
        ctx.fillText('SPAWN', spawnPt.px + 8, spawnPt.py + 3);
      }
    };

    render();
  }, [rotationX, rotationY, killZoneEnabled, offsetMeters, radiusMeters, atmosphereCeilingMeters, respawnX, respawnY, respawnZ]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;

    setRotationY((prev) => prev + dx * 0.01);
    setRotationX((prev) => Math.max(-1.2, Math.min(1.2, prev + dy * 0.01)));
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  return (
    <Paper className="premium-card" sx={{ p: 2, bgcolor: 'rgba(5,10,25,0.7)', borderRadius: 2 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Public color="primary" fontSize="small" />
          <Typography variant="subtitle2" fontWeight="bold">
            Radar 3D Planétaire - {planetName}
          </Typography>
        </Stack>
        <Button
          size="small"
          variant="outlined"
          startIcon={<RotateLeft fontSize="small" />}
          onClick={() => {
            setRotationX(0.3);
            setRotationY(0.5);
          }}
        >
          Reset Vue
        </Button>
      </Box>

      <Box position="relative" display="flex" justifyContent="center">
        <canvas
          ref={canvasRef}
          width={340}
          height={260}
          style={{ cursor: isDragging ? 'grabbing' : 'grab', borderRadius: 8 }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        />
      </Box>

      <Stack direction="row" spacing={1} justifyContent="center" mt={1} flexWrap="wrap" gap={0.5}>
        <Chip
          icon={<Security style={{ color: '#ff3050' }} />}
          label={`Killzone (-${offsetMeters}m)`}
          size="small"
          variant="outlined"
          sx={{ borderColor: 'rgba(255,48,80,0.4)', color: '#ff7080', fontSize: '0.7rem' }}
        />
        <Chip
          icon={<CloudQueue style={{ color: '#00d2ff' }} />}
          label={`Ciel (+${atmosphereCeilingMeters}m)`}
          size="small"
          variant="outlined"
          sx={{ borderColor: 'rgba(0,210,255,0.4)', color: '#70e0ff', fontSize: '0.7rem' }}
        />
        <Chip
          label="🌊 Hydrographie : 3 Rivières / 1 Lac"
          size="small"
          variant="outlined"
          sx={{ borderColor: 'rgba(0,240,255,0.4)', color: '#00f0ff', fontSize: '0.7rem' }}
        />
        <Chip
          label="🖌️ POIs : ⛩️ Safe / 🪦 Crypt / ⚔️ Farm"
          size="small"
          variant="outlined"
          sx={{ borderColor: 'rgba(245,158,11,0.4)', color: '#f59e0b', fontSize: '0.7rem' }}
        />
      </Stack>
    </Paper>
  );
};
