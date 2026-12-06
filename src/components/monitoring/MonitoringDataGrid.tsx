import { useEffect } from 'react';
import { DataGrid, type DataGridProps } from '@mui/x-data-grid';
import { reportMonitoringDataGridLoaded } from '../../utils/clientPerformance';

const MonitoringDataGrid = (props: DataGridProps) => {
  useEffect(() => {
    reportMonitoringDataGridLoaded();
  }, []);

  return <DataGrid {...props} disableEval />;
};

export default MonitoringDataGrid;
