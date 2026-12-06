import React from 'react';
import { Alert, Button } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/api';
import { systemReadError } from '../../services/systemContracts';

export const ChampionAndFactionWarTab: React.FC = () => {
  const champions = useQuery({ queryKey: ['system', 'champions'], queryFn: () => apiService.getSystemChampions(), retry: false });
  const paragonQuery = useQuery({ queryKey: ['system', 'paragons'], queryFn: () => apiService.getSystemParagons(), retry: false });
  const factionQuery = useQuery({ queryKey: ['system', 'factions'], queryFn: () => apiService.getSystemFactions(), retry: false });
  const reads = [['Champions', champions], ['Paragons', paragonQuery], ['Factions', factionQuery]] as const;
  const altars = champions.isError ? [] : champions.data?.data ?? [];
  const paragons = paragonQuery.isError ? undefined : paragonQuery.data?.data;
  const factions = factionQuery.isError ? undefined : factionQuery.data?.data;

  return (
    <div style={{ padding: '20px', color: '#e0e0e0', backgroundColor: '#1e1e24', borderRadius: '8px' }}>
      <h2 style={{ color: '#ffb74d', display: 'flex', alignItems: 'center', gap: '10px' }}>
        🏆 Champion Spawns, Mobs Paragons & Guerre Vice vs Virtue
      </h2>
      <p style={{ color: '#aaa' }}>
        Observations des autels de champions, des mutations Paragon et du contrôle territorial, lorsqu'un collecteur serveur est raccordé.
      </p>
      <Button onClick={() => { reads.forEach(([, query]) => void query.refetch()); }} disabled={reads.some(([, query]) => query.isFetching)}>Actualiser</Button>
      {reads.map(([label, query]) => (
        <React.Fragment key={label}>
          {query.isPending && <p role="status">{label} : lecture en cours…</p>}
          {query.isError && <Alert severity="warning">{label} : {systemReadError(query.error)}</Alert>}
          {query.isSuccess && <p>{label} — source : {query.data.source} ; mesure du {new Date(query.data.measured_at_ms).toLocaleString()}</p>}
        </React.Fragment>
      ))}
      {champions.isSuccess && altars.length === 0 && <p>Aucun autel de champion observé dans cette mesure.</p>}

      {/* Altars de Champions */}
      <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px', marginBottom: '20px' }}>
        <h3 style={{ marginTop: 0, color: '#4fc3f7' }}>⚡ Altars de Champions Actifs</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #444', textAlign: 'left' }}>
              <th style={{ padding: '8px' }}>Altar ID</th>
              <th style={{ padding: '8px' }}>Boss Champion</th>
              <th style={{ padding: '8px' }}>Région</th>
              <th style={{ padding: '8px' }}>Vague</th>
              <th style={{ padding: '8px' }}>Progression (Bougies / Skulls)</th>
              <th style={{ padding: '8px' }}>Statut Boss</th>
            </tr>
          </thead>
          <tbody>
            {altars.map((altar) => (
              <tr key={altar.altar_id} style={{ borderBottom: '1px solid #333' }}>
                <td style={{ padding: '8px', fontWeight: 'bold' }}>#{altar.altar_id}</td>
                <td style={{ padding: '8px', color: '#81c784' }}>{altar.boss_name}</td>
                <td style={{ padding: '8px' }}>{altar.region}</td>
                <td style={{ padding: '8px' }}>Vague {altar.wave}/4</td>
                <td style={{ padding: '8px' }}>
                  🕯️ {altar.red_candlesticks}/16 Bougies | 💀 {altar.white_skulls}/4 Skulls
                </td>
                <td style={{ padding: '8px' }}>
                  {altar.is_boss_active ? (
                    <span style={{ color: '#ef5350', fontWeight: 'bold' }}>🔥 BOSS ÉVEILLÉ !</span>
                  ) : (
                    <span style={{ color: '#aaa' }}>En progression</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Statistiques Paragon & Guerre Vice vs Virtue */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        {/* Paragons */}
        {paragons && (
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ffd54f' }}>✨ Statistiques Monstres Paragons</h3>
            <p><strong>Taux de Spawn Paragon:</strong> {paragons.spawn_paragon_chance_pct}%</p>
            <p><strong>Paragons Mutés:</strong> {paragons.total_paragons_mutated}</p>
            <p><strong>Paragon Chests Dropped:</strong> {paragons.total_paragon_chests_dropped}</p>
            <p><strong>Paragons Vivants:</strong> <span style={{ color: '#ffd54f', fontWeight: 'bold' }}>{paragons.active_paragon_mobs} Mobs</span></p>
          </div>
        )}

        {/* Vice vs Virtue */}
        {factions && (
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ab47bc' }}>⚔️ Guerre Vice vs Virtue (VvV)</h3>
            <p>
              <strong style={{ color: '#4fc3f7' }}>Virtue Points:</strong> {factions.virtue_points} |{' '}
              <strong style={{ color: '#ef5350' }}>Vice Points:</strong> {factions.vice_points}
            </p>
            <h4 style={{ margin: '10px 0 5px 0' }}>Contrôle des Cités Voxel:</h4>
            <ul style={{ margin: 0, paddingLeft: '20px' }}>
              {factions.cities.map((city) => (
                <li key={city.city_name} style={{ marginBottom: '4px' }}>
                  <strong>{city.city_name}:</strong>{' '}
                  <span style={{ color: city.controlling_side === 'Virtue' ? '#4fc3f7' : '#ef5350' }}>
                    {city.controlling_side}
                  </span>{' '}
                  (Corruption: {city.corruption_level}%)
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChampionAndFactionWarTab;
