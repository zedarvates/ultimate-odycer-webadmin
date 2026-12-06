import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from './common/ErrorBoundary';
import CodexRequest from './common/CodexRequest';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const Broken = () => { throw new TypeError('Cannot read properties of undefined'); };
describe('admin module recovery and request preparation', () => {
  it('a failed module cannot poison navigation to another module', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function App() { const [path, setPath] = useState('/players'); return <><button onClick={() => setPath('/guilds')}>Guildes</button><ErrorBoundary key={path}>{path === '/players' ? <Broken /> : <p>Guildes accessibles</p>}</ErrorBoundary></>; }
    render(<App />);
    expect(screen.getByText('Ce module n’a pas pu s’afficher')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Guildes'));
    expect(screen.getByText('Guildes accessibles')).toBeInTheDocument();
    expect(screen.queryByText('Réinitialiser le Flux')).not.toBeInTheDocument();
  });
  it('a request contains the route but no query token and sends nothing automatically', async () => {
    const copy = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
    render(<MemoryRouter initialEntries={['/players?token=secret']}><CodexRequest /></MemoryRouter>);
    fireEvent.click(screen.getByText('Demander une amélioration à Codex / ChatGPT'));
    const draft = screen.getByLabelText('Demande à copier') as HTMLTextAreaElement;
    expect(draft.value).toContain('page /players'); expect(draft.value).not.toContain('secret');
    expect(copy).not.toHaveBeenCalled();
    fireEvent.change(draft, { target: { value: 'Ma demande explicite' } });
    fireEvent.click(screen.getByText('Copier la demande'));
    expect(await screen.findByText('Demande copiée. Collez-la dans votre conversation.')).toBeInTheDocument();
    expect(copy).toHaveBeenCalledWith('Ma demande explicite');
  });
  it('clipboard failure leaves the request available for manual copying', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    render(<MemoryRouter><CodexRequest /></MemoryRouter>);
    fireEvent.click(screen.getByText('Demander une amélioration à Codex / ChatGPT'));
    fireEvent.click(screen.getByText('Copier la demande'));
    expect(await screen.findByText(/Copie automatique indisponible/)).toBeInTheDocument();
    expect(screen.getByLabelText('Demande à copier')).toBeInTheDocument();
  });
});
