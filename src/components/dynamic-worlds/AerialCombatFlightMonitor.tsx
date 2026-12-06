import React, { useEffect, useRef, useState } from 'react';
import { Box, Paper, Typography, Chip, LinearProgress, Stack, Tooltip } from '@mui/material';
import FlightIcon from '@mui/icons-material/Flight';
import SpeedIcon from '@mui/icons-material/Speed';
import LocalHospitalIcon from '@mui/icons-material/LocalHospital';

interface FlyerTelemetry {
  entityId: number;
  name: string;
  altitude: number;
  speed: number;
  stamina: number;
  maxStamina: number;
  flightState: 'grounded' | 'taking_off' | 'hovering' | 'active_flight' | 'aerial_combat' | 'falling';
  maneuver: 'none' | 'barrel_roll' | 'immelmann' | 'dive_attack' | 'strafing';
}

export const AerialCombatFlightMonitor: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [flyers, setFlyers] = useState<FlyerTelemetry[]>([
    { entityId: 101, name: 'Vanguard Gryphon', altitude: 145.2, speed: 68.5, stamina: 82.0, maxStamina: 100.0, flightState: 'aerial_combat', maneuver: 'barrel_roll' },
    { entityId: 102, name: 'Shadow Wyvern', altitude: 182.0, speed: 84.0, stamina: 44.5, maxStamina: 100.0, flightState: 'active_flight', maneuver: 'dive_attack' },
    { entityId: 103, name: 'Aetheric Glider', altitude: 92.4, speed: 42.0, stamina: 18.0, maxStamina: 100.0, flightState: 'hovering', maneuver: 'none' },
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let time = 0;

    const render = () => {
      time += 0.04;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Sky Horizon & Altitude Grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      for (let y = 30; y < canvas.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.3)';
        ctx.font = '9px monospace';
        ctx.fillText(`${Math.round((canvas.height - y) * 1.5)}m`, 8, y - 3);
      }

      // Draw Flight Paths & Pitch Roll Vectors
      flyers.forEach((flyer, index) => {
        const x = 80 + index * 160 + Math.sin(time + index) * 20;
        const y = canvas.height - (flyer.altitude / 200) * (canvas.height - 50) - 20;

        // Altitude Projection Line
        ctx.beginPath();
        ctx.moveTo(x, canvas.height);
        ctx.lineTo(x, y);
        ctx.strokeStyle = flyer.stamina < 25 ? 'rgba(239,68,68,0.3)' : 'rgba(56,189,248,0.2)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Flight Node Icon & Wings
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.sin(time * 2 + index) * 0.15);

        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(14, 10);
        ctx.lineTo(0, 4);
        ctx.lineTo(-14, 10);
        ctx.closePath();

        const color = flyer.stamina < 25 ? '#ef4444' : index === 0 ? '#10b981' : '#38bdf8';
        ctx.fillStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.restore();

        // Label Tag
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${flyer.name}`, x, y - 20);
        ctx.fillStyle = flyer.stamina < 25 ? '#ef4444' : '#38bdf8';
        ctx.fillText(`${flyer.speed.toFixed(0)} km/h`, x, y - 9);
      });

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [flyers]);

  return (
    <Paper sx={{ p: 2.5, bgcolor: 'rgba(5, 10, 25, 0.8)', borderRadius: 3, border: '1px solid rgba(56, 189, 248, 0.25)' }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
        <Box display="flex" alignItems="center" gap={1.5}>
          <FlightIcon sx={{ color: '#38bdf8' }} />
          <Typography variant="subtitle1" fontWeight="bold" color="#38bdf8">
            Télémétrie Combat Aérien & Montures Volantes (`AerialCombatSystem`)
          </Typography>
        </Box>
        <Chip label="Vol 3D Déterministe" size="small" sx={{ bgcolor: 'rgba(56,189,248,0.15)', color: '#38bdf8' }} />
      </Box>

      {/* Altimeter Canvas */}
      <Box display="flex" justifyContent="center">
        <canvas ref={canvasRef} width={580} height={200} style={{ borderRadius: 8, background: 'rgba(2, 6, 16, 0.95)', border: '1px solid rgba(255,255,255,0.08)' }} />
      </Box>

      {/* Stamina & Flight Gauges */}
      <Box mt={2}>
        {flyers.map(f => (
          <Box key={f.entityId} mb={1.5}>
            <Box display="flex" justifyContent="space-between" mb={0.5}>
              <Typography variant="caption" color="white" fontWeight="bold">
                {f.name} (Alt: {f.altitude.toFixed(1)}m | {f.maneuver !== 'none' ? `Manœuvre: ${f.maneuver}` : 'Vol normal'})
              </Typography>
              <Typography variant="caption" color={f.stamina < 25 ? '#ef4444' : '#10b981'} fontWeight="bold">
                Stamina Vol: {f.stamina.toFixed(0)} / {f.maxStamina}
              </Typography>
            </Box>
            <LinearProgress
              variant="determinate"
              value={f.stamina}
              sx={{
                height: 6,
                borderRadius: 3,
                bgcolor: 'rgba(255,255,255,0.08)',
                '& .MuiLinearProgress-bar': {
                  bgcolor: f.stamina < 25 ? '#ef4444' : '#10b981',
                  borderRadius: 3,
                },
              }}
            />
          </Box>
        ))}
      </Box>
    </Paper>
  );
};
