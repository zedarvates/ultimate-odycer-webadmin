import React from 'react';
import { Box } from '@mui/material';
import { useUISettings } from '../../contexts/UISettingsContext';

const PremiumBackground: React.FC = () => {
  const { motionReduced } = useUISettings();

  return (
    <Box className="aurora-bg">
      <Box 
        className="aurora-element" 
        sx={{ 
          width: '600px', 
          height: '600px', 
          background: 'var(--primary-glow)', 
          top: '-200px', 
          left: '-200px',
          animation: motionReduced ? 'none' : undefined
        }} 
      />
      <Box 
        className="aurora-element" 
        sx={{ 
          width: '500px', 
          height: '500px', 
          background: 'var(--secondary-glow)', 
          bottom: '-150px', 
          right: '-150px',
          animationDelay: '-5s',
          animation: motionReduced ? 'none' : undefined
        }} 
      />
      <Box 
        className="aurora-element" 
        sx={{ 
          width: '400px', 
          height: '400px', 
          background: 'var(--primary-glow)', 
          top: '30%', 
          right: '20%',
          opacity: 0.1,
          animationDelay: '-10s',
          animation: motionReduced ? 'none' : undefined
        }} 
      />
    </Box>
  );
};

export default PremiumBackground;
