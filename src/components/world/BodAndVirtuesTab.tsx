import React from 'react';
import { Alert, Button } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/api';
import { systemReadError } from '../../services/systemContracts';

export const BodAndVirtuesTab: React.FC = () => {
  const bodQuery = useQuery({ queryKey: ['system', 'bods'], queryFn: () => apiService.getSystemBods(), retry: false });
  const peerlessQuery = useQuery({ queryKey: ['system', 'peerless'], queryFn: () => apiService.getSystemPeerless(), retry: false });
  const virtueQuery = useQuery({ queryKey: ['system', 'virtues'], queryFn: () => apiService.getSystemVirtues(), retry: false });
  const reads = [['BOD', bodQuery], ['Peerless', peerlessQuery], ['Vertus', virtueQuery]] as const;
  const bods = bodQuery.isError ? undefined : bodQuery.data?.data;
  const peerless = peerlessQuery.isError ? undefined : peerlessQuery.data?.data;
  const virtues = virtueQuery.isError ? undefined : virtueQuery.data?.data;

  return (
    <div style={{ padding: '20px', color: '#e0e0e0', backgroundColor: '#1e1e24', borderRadius: '8px' }}>
      <h2 style={{ color: '#81c784', display: 'flex', alignItems: 'center', gap: '10px' }}>
        ⚒️ Bulk Order Deeds (BODs), Bosses Peerless & Système des 8 Vertus
      </h2>
      <p style={{ color: '#aaa' }}>
        Suivi des contrats d'artisanat, des instances de Boss légendaires isolées et du système d'alignement des 8 Vertus.
      </p>
      <Button onClick={() => { reads.forEach(([, query]) => void query.refetch()); }} disabled={reads.some(([, query]) => query.isFetching)}>Actualiser</Button>
      {reads.map(([label, query]) => (
        <React.Fragment key={label}>
          {query.isPending && <p role="status">{label} : lecture en cours…</p>}
          {query.isError && <Alert severity="warning">{label} : {systemReadError(query.error)}</Alert>}
          {query.isSuccess && <p>{label} — source : {query.data.source} ; mesure du {new Date(query.data.measured_at_ms).toLocaleString()}</p>}
        </React.Fragment>
      ))}

      {/* Cartes 3 Colonnes */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '20px', marginBottom: '20px' }}>
        {/* BODs */}
        {bods && (
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ffb74d' }}>⚒️ Bulk Order Deeds (BODs)</h3>
            <p><strong>Contrats Générés:</strong> {bods.total_bods_generated}</p>
            <p><strong>Contrats Complétés:</strong> {bods.total_bods_completed}</p>
            <p><strong>Points Artisanat Distribués:</strong> {bods.crafting_reward_points_distributed} pts</p>
            <p><strong>Marteaux Runiques Actifs:</strong> <span style={{ color: '#81c784', fontWeight: 'bold' }}>{bods.active_runic_hammers_count}</span></p>
          </div>
        )}

        {/* Peerless Stats */}
        {peerless && (
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ef5350' }}>🐉 Donjons Peerless Instanciés</h3>
            <p><strong>Instances Simultanées Max:</strong> {peerless.max_instances}</p>
            <p><strong>Instances Actives:</strong> <span style={{ color: '#ef5350', fontWeight: 'bold' }}>{peerless.active_instances_count}/{peerless.max_instances}</span></p>
            <p><strong>Clés d'Offrande Requises:</strong> 4 Clés / Instance</p>
          </div>
        )}

        {/* Vertus */}
        {virtues && (
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#4fc3f7' }}>⚖️ Système des 8 Vertus</h3>
            <p><strong>Chevaliers d'Honneur (Honor):</strong> {virtues.knights_of_honor_count}</p>
            <p><strong>Chevaliers de Valeur (Valor):</strong> {virtues.knights_of_valor_count}</p>
            <p><strong>Dîmes Totales aux Autels:</strong> {virtues.total_gold_tithed.toLocaleString()} Gold</p>
            <p><strong>Autels Actifs:</strong> {virtues.active_shrines_count}/8 Autels</p>
          </div>
        )}
      </div>

      {/* Instances Peerless Actives Table */}
      {peerless && (
        <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
          <h3 style={{ marginTop: 0, color: '#ef5350' }}>🔥 Instances Peerless en cours</h3>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #444', textAlign: 'left' }}>
                <th style={{ padding: '8px' }}>Instance ID</th>
                <th style={{ padding: '8px' }}>Boss Peerless</th>
                <th style={{ padding: '8px' }}>Chef de Groupe</th>
                <th style={{ padding: '8px' }}>PV du Boss</th>
                <th style={{ padding: '8px' }}>Temps Restant</th>
              </tr>
            </thead>
            <tbody>
              {peerless.instances.map((inst) => (
                <tr key={inst.instance_id} style={{ borderBottom: '1px solid #333' }}>
                  <td style={{ padding: '8px', fontWeight: 'bold' }}>#{inst.instance_id}</td>
                  <td style={{ padding: '8px', color: '#ff8a80' }}>{inst.boss_name}</td>
                  <td style={{ padding: '8px', color: '#81c784' }}>{inst.leader}</td>
                  <td style={{ padding: '8px' }}>{inst.hp_percent}% PV</td>
                  <td style={{ padding: '8px', color: '#ffb74d' }}>⏳ {inst.time_remaining_mins} minutes</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default BodAndVirtuesTab;
