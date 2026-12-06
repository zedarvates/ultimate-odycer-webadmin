import React, { createContext, useContext, useState, useEffect } from 'react';

interface UISettingsContextType {
  motionReduced: boolean;
  setMotionReduced: (value: boolean) => void;
  glassmorphismEnabled: boolean;
  setGlassmorphismEnabled: (value: boolean) => void;
}

const UISettingsContext = createContext<UISettingsContextType | undefined>(undefined);

export const UISettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [motionReduced, setMotionReduced] = useState(() => {
    const saved = localStorage.getItem('ui_motion_reduced');
    return saved === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [glassmorphismEnabled, setGlassmorphismEnabled] = useState(() => {
    const saved = localStorage.getItem('ui_glassmorphism_enabled');
    return saved !== 'false'; // Default to true
  });

  useEffect(() => {
    localStorage.setItem('ui_motion_reduced', String(motionReduced));
    if (motionReduced) {
      document.body.classList.add('reduce-motion');
    } else {
      document.body.classList.remove('reduce-motion');
    }
  }, [motionReduced]);

  useEffect(() => {
    localStorage.setItem('ui_glassmorphism_enabled', String(glassmorphismEnabled));
    if (glassmorphismEnabled) {
      document.body.classList.remove('no-glass');
    } else {
      document.body.classList.add('no-glass');
    }
  }, [glassmorphismEnabled]);

  return (
    <UISettingsContext.Provider value={{ 
        motionReduced, 
        setMotionReduced, 
        glassmorphismEnabled, 
        setGlassmorphismEnabled 
    }}>
      {children}
    </UISettingsContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- Provider and its context hook form one public module.
export const useUISettings = () => {
  const context = useContext(UISettingsContext);
  if (context === undefined) {
    throw new Error('useUISettings must be used within a UISettingsProvider');
  }
  return context;
};
