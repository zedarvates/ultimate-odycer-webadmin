import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GdprDashboard from './GdprDashboard';

describe('GdprDashboard', () => {
  it('reste non vérifié et fail-closed sans sujet explicite', () => {
    render(<GdprDashboard />);

    expect(screen.getByText('NON VÉRIFIÉ')).toBeInTheDocument();
    expect(screen.getByText('Aucune personne sélectionnée')).toBeInTheDocument();
    expect(screen.queryByText('RGPD CONFORME')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export indisponible' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Effacement indisponible' })).toBeDisabled();
  });
});
