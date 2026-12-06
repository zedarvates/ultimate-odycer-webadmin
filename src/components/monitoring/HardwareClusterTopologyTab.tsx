import React from 'react';
import { Alert, Button } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiService } from '../../services/api';
import { systemReadError } from '../../services/systemContracts';

interface ActiveStrategy {
  memory_strategy: string;
  threading_strategy: string;
  compute_strategy: string;
  cacheline_alignment_bytes: number;
  simd_vector_batch_size: number;
  gpu_compute_offload_enabled: boolean;
}

interface LocalHardwareInfo {
  hostname: string;
  cpu_model: string;
  cpu_architecture: string;
  physical_cores: number;
  logical_threads: number;
  numa_nodes_count: number;
  has_avx2: boolean;
  has_avx512: boolean;
  total_ram_gb: number;
  memory_type: string;
  memory_channel_config: string;
  memory_speed_mts: number;
  peak_memory_bandwidth_gbs: number;
  gpu_accelerator_type: string;
  pcie_generation: number;
  pcie_lanes: number;
  vram_capacity_gb: number;
  is_headless_server: boolean;
  active_strategy: ActiveStrategy;
}

interface ClusterNode {
  node_id: number;
  hostname: string;
  is_master: boolean;
  cpu_model: string;
  ram_gb: number;
  ram_channel: string;
  gpu_type: string;
  cpu_load_pct: number;
  ram_load_pct: number;
  status: string;
}

export const HardwareClusterTopologyTab: React.FC = () => {
  const hostQuery = useQuery({ queryKey: ['system', 'hardware'], queryFn: () => apiService.getSystemHardware(), retry: false });
  const clusterQuery = useQuery({ queryKey: ['system', 'cluster-hardware'], queryFn: () => apiService.getSystemClusterHardware(), retry: false });
  const reads = [['Hôte local', hostQuery], ['Cluster matériel', clusterQuery]] as const;
  const hardware = hostQuery.isError ? undefined : hostQuery.data?.data;
  const clusterNodes = clusterQuery.isError ? [] : clusterQuery.data?.data ?? [];

  return (
    <div style={{ padding: '20px', color: '#e0e0e0', backgroundColor: '#1e1e24', borderRadius: '8px' }}>
      <h2 style={{ color: '#66bb6a', display: 'flex', alignItems: 'center', gap: '10px' }}>
        🖥️ Télémétrie Matérielle & Topologie Cluster Hardware
      </h2>
      <p style={{ color: '#aaa' }}>
        Les spécifications hôtes et la topologie ne sont affichées que lorsqu'elles proviennent d'une sonde connectée.
      </p>

      <Button onClick={() => { reads.forEach(([, query]) => void query.refetch()); }} disabled={reads.some(([, query]) => query.isFetching)}>Actualiser</Button>
      {reads.map(([label, query]) => (
        <React.Fragment key={label}>
          {query.isPending && <p role="status">{label} : lecture en cours…</p>}
          {query.isError && <Alert severity="warning">{label} : {systemReadError(query.error)}</Alert>}
          {query.isSuccess && <p>{label} — source : {query.data.source} ; mesure du {new Date(query.data.measured_at_ms).toLocaleString()}</p>}
        </React.Fragment>
      ))}

      {/* Cartes Hôte Local */}
      {hardware && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '15px', marginBottom: '20px' }}>
          {/* Spécifications CPU & NUMA */}
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#4fc3f7' }}>⚡ Processeur & Topologie CPU</h3>
            <p><strong>Modèle:</strong> {hardware.cpu_model}</p>
            <p><strong>Architecture:</strong> {hardware.cpu_architecture} (AVX2: {hardware.has_avx2 ? '✅' : '❌'}, AVX-512: {hardware.has_avx512 ? '✅' : '❌'})</p>
            <p><strong>Cœurs Physiques / Threads:</strong> {hardware.physical_cores} Cœurs / {hardware.logical_threads} Threads</p>
            <p><strong>Nœuds NUMA:</strong> {hardware.numa_nodes_count} Nœud(s) NUMA</p>
          </div>

          {/* Spécifications RAM & Canaux */}
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ffb74d' }}>🧠 Mémoire Vive & Bande Passante</h3>
            <p><strong>Capacité RAM:</strong> {hardware.total_ram_gb} GB {hardware.memory_type}</p>
            <p><strong>Configuration Canaux:</strong> <span style={{ color: '#81c784', fontWeight: 'bold' }}>{hardware.memory_channel_config}</span></p>
            <p><strong>Vitesse RAM:</strong> {hardware.memory_speed_mts} MT/s</p>
            <p><strong>Bande Passante Max:</strong> {hardware.peak_memory_bandwidth_gbs} GB/s</p>
          </div>

          {/* Accélérateurs GPU & PCIe */}
          <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
            <h3 style={{ marginTop: 0, color: '#ab47bc' }}>🎮 GPU & Accélérateurs PCIe</h3>
            <p><strong>Type Accélérateur:</strong> {hardware.gpu_accelerator_type}</p>
            <p><strong>Bus PCIe:</strong> PCIe {hardware.pcie_generation}.0 x{hardware.pcie_lanes}</p>
            <p><strong>VRAM Dédiée:</strong> {hardware.vram_capacity_gb} GB</p>
            <p><strong>Mode Serveur:</strong> {hardware.is_headless_server ? 'Headless (No Display)' : 'Standard Display Ready'}</p>
          </div>
        </div>
      )}

      {/* Blueprint des Stratégies Actives */}
      {hardware && (
        <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px', marginBottom: '20px' }}>
          <h3 style={{ marginTop: 0, color: '#66bb6a' }}>⚙️ Stratégies d'Optimisation Matérielle Actives</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '15px' }}>
            <div style={{ backgroundColor: '#1e1e24', padding: '10px', borderRadius: '4px' }}>
              <span style={{ color: '#aaa', fontSize: '0.85em' }}>Stratégie Stockage RAM</span>
              <p style={{ margin: '5px 0 0 0', fontWeight: 'bold', color: '#81c784' }}>{hardware.active_strategy.memory_strategy}</p>
            </div>
            <div style={{ backgroundColor: '#1e1e24', padding: '10px', borderRadius: '4px' }}>
              <span style={{ color: '#aaa', fontSize: '0.85em' }}>Threading & NUMA</span>
              <p style={{ margin: '5px 0 0 0', fontWeight: 'bold', color: '#4fc3f7' }}>{hardware.active_strategy.threading_strategy}</p>
            </div>
            <div style={{ backgroundColor: '#1e1e24', padding: '10px', borderRadius: '4px' }}>
              <span style={{ color: '#aaa', fontSize: '0.85em' }}>Offloading Compute</span>
              <p style={{ margin: '5px 0 0 0', fontWeight: 'bold', color: '#ab47bc' }}>{hardware.active_strategy.compute_strategy}</p>
            </div>
            <div style={{ backgroundColor: '#1e1e24', padding: '10px', borderRadius: '4px' }}>
              <span style={{ color: '#aaa', fontSize: '0.85em' }}>Alignement Cacheline</span>
              <p style={{ margin: '5px 0 0 0', fontWeight: 'bold', color: '#ffb74d' }}>{hardware.active_strategy.cacheline_alignment_bytes} Octets</p>
            </div>
          </div>
        </div>
      )}

      {/* Topologie Hardware du Cluster */}
      <div style={{ backgroundColor: '#282832', padding: '15px', borderRadius: '6px' }}>
        <h3 style={{ marginTop: 0, color: '#4fc3f7' }}>🌐 Matrice Topologique Hardware du Cluster</h3>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #444', textAlign: 'left' }}>
              <th style={{ padding: '8px' }}>ID Nœud</th>
              <th style={{ padding: '8px' }}>Hostname</th>
              <th style={{ padding: '8px' }}>Processeur</th>
              <th style={{ padding: '8px' }}>RAM & Canaux</th>
              <th style={{ padding: '8px' }}>GPU / PCIe</th>
              <th style={{ padding: '8px' }}>Charge CPU / RAM</th>
              <th style={{ padding: '8px' }}>Statut</th>
            </tr>
          </thead>
          <tbody>
            {clusterNodes.length === 0 && (
              <tr>
                <td colSpan={7} style={{ padding: '16px', color: '#ffb74d', textAlign: 'center' }}>
                  {clusterQuery.isSuccess ? 'Aucun nœud observé dans cette mesure.' : 'Inventaire du cluster indisponible.'}
                </td>
              </tr>
            )}
            {clusterNodes.map((node) => (
              <tr key={node.node_id} style={{ borderBottom: '1px solid #333' }}>
                <td style={{ padding: '8px', fontWeight: 'bold' }}>
                  #{node.node_id} {node.is_master && <span style={{ color: '#ffb74d' }}>(Master 👑)</span>}
                </td>
                <td style={{ padding: '8px', color: '#81c784' }}>{node.hostname}</td>
                <td style={{ padding: '8px' }}>{node.cpu_model}</td>
                <td style={{ padding: '8px' }}>{node.ram_gb} GB ({node.ram_channel})</td>
                <td style={{ padding: '8px', color: '#90caf9' }}>{node.gpu_type}</td>
                <td style={{ padding: '8px' }}>
                  CPU: {node.cpu_load_pct}% | RAM: {node.ram_load_pct}%
                </td>
                  <td style={{ padding: '8px' }}>{node.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default HardwareClusterTopologyTab;
