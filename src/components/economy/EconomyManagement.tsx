import React, { useState } from 'react';
import {
  Box,
  Tabs,
  Tab,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  FormControlLabel,
  Switch,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Card,
  CardContent,
  CardHeader,
  IconButton,
  Alert,
  CircularProgress,
  Divider,
  LinearProgress,
} from '@mui/material';
import {
  MonetizationOn,
  ShoppingCart,
  Gavel,
  Assessment,
  Settings,
  Add,
  Edit,
  AccountBalance,
  Storefront as BoutiqueIcon,
  DeleteSweep as ClearIcon,
  Casino as LootIcon,
} from '@mui/icons-material';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from 'notistack';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { format } from 'date-fns';
import { apiService } from '../../services/api';
import LootCurvesTab from './LootCurvesTab';
import SubscriptionBillingPanel from './SubscriptionBillingPanel';
import { useWebSocket } from '../../hooks/useWebSocket';
import type {
  Currency,
  ShopItem,
  EconomicConfig,
  WebSocketMessage,
} from '../../types/api';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`economy-tabpanel-${index}`}
      aria-labelledby={`economy-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

const EconomyManagement: React.FC = () => {
  const [tabValue, setTabValue] = useState(0);
  const [openDialog, setOpenDialog] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency | null>(null);
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  // Local state for forms
  const [currencyForm, setCurrencyForm] = useState({
    name: '',
    symbol: '',
    max_supply: undefined as number | undefined,
    is_active: true
  });

  const [localConfig, setLocalConfig] = useState<EconomicConfig | null>(null);

  // Shop state
  const [shopDialogOpen, setShopDialogOpen] = useState(false);
  const [selectedShopItem, setSelectedShopItem] = useState<ShopItem | null>(null);
  const [shopForm, setShopForm] = useState({
    name: '',
    category: '',
    price: 0,
    currency: 'Or',
    stock: 'unlimited' as number | 'unlimited',
    template_id: 0,
    is_active: true
  });

  // WebSocket for real-time updates
  useWebSocket({
    onMessage: (message: WebSocketMessage) => {
      if (message.type === 'economy_update') {
        const updateData = message.data as { type: string };
        // Invalidate relevant queries to refresh data
        if (updateData.type === 'currency') {
          queryClient.invalidateQueries({ queryKey: ['currencies'] });
          queryClient.invalidateQueries({ queryKey: ['balances'] });
        } else if (updateData.type === 'marketplace') {
          queryClient.invalidateQueries({ queryKey: ['marketplace-transactions'] });
        } else if (updateData.type === 'auction') {
          queryClient.invalidateQueries({ queryKey: ['auctions'] });
        } else if (updateData.type === 'report') {
          queryClient.invalidateQueries({ queryKey: ['economic-report'] });
        }
      }
    },
  });

  // Queries
  const { data: currencies, isLoading: currenciesLoading, isError: currenciesError, refetch: refetchCurrencies } = useQuery({
    queryKey: ['currencies'],
    queryFn: () => apiService.getCurrencies(),
  });

  const { data: balances, isLoading: balancesLoading, isError: balancesError, refetch: refetchBalances } = useQuery({
    queryKey: ['balances'],
    queryFn: () => apiService.getCurrencyBalances(),
  });

  const { data: transactions, isLoading: transactionsLoading, isError: transactionsError, refetch: refetchTransactions } = useQuery({
    queryKey: ['marketplace-transactions'],
    queryFn: () => apiService.getMarketplaceTransactions(50),
  });

  const { data: auctions, isLoading: auctionsLoading, isError: auctionsError, refetch: refetchAuctions } = useQuery({
    queryKey: ['auctions'],
    queryFn: () => apiService.getAuctions(),
  });

  const { data: report, isLoading: reportLoading, isError: reportError, refetch: refetchReport } = useQuery({
    queryKey: ['economic-report'],
    queryFn: () => apiService.getEconomicReport(),
  });

  const { data: config, isLoading: configLoading, isError: configError, refetch: refetchConfig } = useQuery({
    queryKey: ['economic-config'],
    queryFn: () => apiService.getEconomicConfig(),
  });

  // Mutations
  const currencyMutation = useMutation({
    mutationFn: (data: Partial<Currency>) => 
      selectedCurrency 
        ? apiService.updateCurrency(selectedCurrency.id, data)
        : apiService.createCurrency(data as Omit<Currency, 'id' | 'created_at' | 'updated_at'>),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['currencies'] });
      handleCloseDialog();
      enqueueSnackbar(selectedCurrency ? 'Monnaie mise à jour' : 'Monnaie créée', { variant: 'success' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  const configMutation = useMutation({
    mutationFn: (data: Partial<EconomicConfig>) => apiService.updateEconomicConfig(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['economic-config'] });
      enqueueSnackbar('Configuration mise à jour', { variant: 'success' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  const shopMutation = useMutation({
    mutationFn: (data: Partial<ShopItem>) => 
      selectedShopItem 
        ? apiService.updateShopItem(selectedShopItem.id, data)
        : apiService.createShopItem(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shop-items'] });
      handleCloseShopDialog();
      enqueueSnackbar(selectedShopItem ? 'Article mis à jour' : 'Article ajouté au catalogue', { variant: 'success' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  const deleteShopMutation = useMutation({
    mutationFn: (id: number) => apiService.deleteShopItem(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shop-items'] });
      enqueueSnackbar('Article supprimé du catalogue', { variant: 'info' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  const cancelMarketplaceMutation = useMutation({
    mutationFn: (id: string) => apiService.cancelMarketplaceListing(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketplace-transactions'] });
      enqueueSnackbar('Transaction annulée', { variant: 'info' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  const cancelAuctionMutation = useMutation({
    mutationFn: (id: string) => apiService.cancelAuction(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auctions'] });
      enqueueSnackbar('Enchère annulée', { variant: 'info' });
    },
    onError: (err: Error) => {
      enqueueSnackbar(`Erreur: ${err.message}`, { variant: 'error' });
    }
  });

  React.useEffect(() => {
    if (config) {
      setLocalConfig(config);
    }
  }, [config]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleCreateCurrency = () => {
    setSelectedCurrency(null);
    setOpenDialog(true);
  };

  const handleEditCurrency = (currency: Currency) => {
    setSelectedCurrency(currency);
    setCurrencyForm({
      name: currency.name,
      symbol: currency.symbol,
      max_supply: currency.max_supply,
      is_active: currency.is_active
    });
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedCurrency(null);
    setCurrencyForm({
      name: '',
      symbol: '',
      max_supply: undefined,
      is_active: true
    });
  };

  const handleEditShopItem = (item: ShopItem) => {
    setSelectedShopItem(item);
    setShopForm({
      name: item.name,
      category: item.category,
      price: item.price,
      currency: item.currency,
      stock: item.stock,
      template_id: item.template_id,
      is_active: item.is_active
    });
    setShopDialogOpen(true);
  };

  const handleCloseShopDialog = () => {
    setShopDialogOpen(false);
    setSelectedShopItem(null);
    setShopForm({
      name: '',
      category: '',
      price: 0,
      currency: 'Or',
      stock: 'unlimited',
      template_id: 0,
      is_active: true
    });
  };

  const renderCurrenciesTab = () => (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6" className="gradient-text">Gestion des Monnaies</Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={handleCreateCurrency}
          className="shimmer-bg"
          sx={{ borderRadius: 2 }}
        >
          Nouvelle Monnaie
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Nom</TableCell>
              <TableCell>Symbole</TableCell>
              <TableCell align="right">Offre Totale</TableCell>
              <TableCell align="right">Offre Circulante</TableCell>
              <TableCell>Statut</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {currencies?.map((currency) => (
              <TableRow key={currency.id}>
                <TableCell>{currency.name}</TableCell>
                <TableCell>{currency.symbol}</TableCell>
                <TableCell align="right">{currency.total_supply.toLocaleString()}</TableCell>
                <TableCell align="right">{currency.circulating_supply.toLocaleString()}</TableCell>
                <TableCell>
                  <Chip
                    label={currency.is_active ? 'Active' : 'Inactive'}
                    color={currency.is_active ? 'success' : 'default'}
                    size="small"
                  />
                </TableCell>
                <TableCell>
                  <IconButton size="small" onClick={() => handleEditCurrency(currency)}>
                    <Edit />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );

  const renderBalancesTab = () => (
    <Box>
      <Typography variant="h6" sx={{ mb: 2 }}>Currency Balances</Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Joueur</TableCell>
              <TableCell>Monnaie</TableCell>
              <TableCell align="right">Solde</TableCell>
              <TableCell>Dernière Transaction</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {balances?.map((balance) => (
              <TableRow key={`${balance.player_id}-${balance.currency_id}`}>
                <TableCell>{balance.player_username}</TableCell>
                <TableCell>{balance.currency_name}</TableCell>
                <TableCell align="right">{balance.balance.toLocaleString()}</TableCell>
                <TableCell>
                  {balance.last_transaction
                    ? format(new Date(balance.last_transaction), 'MMM dd, yyyy HH:mm')
                    : 'Never'
                  }
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );

  const renderMarketplaceTab = () => (
    <Box>
      <Typography variant="h6" sx={{ mb: 2 }}>Marketplace Transactions</Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Article</TableCell>
              <TableCell>Vendeur</TableCell>
              <TableCell>Acheteur</TableCell>
              <TableCell align="right">Quantité</TableCell>
              <TableCell align="right">Prix</TableCell>
              <TableCell>Monnaie</TableCell>
              <TableCell>Statut</TableCell>
              <TableCell>Date</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {transactions?.map((transaction) => (
              <TableRow key={transaction.id}>
                <TableCell>{transaction.item_name}</TableCell>
                <TableCell>{transaction.seller_username}</TableCell>
                <TableCell>{transaction.buyer_username || '-'}</TableCell>
                <TableCell align="right">{transaction.quantity}</TableCell>
                <TableCell align="right">{transaction.price.toLocaleString()}</TableCell>
                <TableCell>{transaction.currency_symbol}</TableCell>
                <TableCell>
                  <Chip
                    label={transaction.status}
                    color={
                      transaction.status === 'completed' ? 'success' :
                      transaction.status === 'pending' ? 'warning' :
                      transaction.status === 'cancelled' ? 'error' : 'default'
                    }
                    size="small"
                  />
                </TableCell>
                <TableCell>{format(new Date(transaction.created_at), 'MMM dd, yyyy HH:mm')}</TableCell>
                <TableCell align="right">
                  {transaction.status === 'pending' && (
                    <IconButton 
                      size="small" 
                      color="error" 
                      onClick={() => {
                        if (window.confirm('Annuler cette transaction ?')) {
                          cancelMarketplaceMutation.mutate(transaction.id);
                        }
                      }}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );

  const renderAuctionsTab = () => (
    <Box>
      <Typography variant="h6" sx={{ mb: 2 }}>Auction House</Typography>

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Article</TableCell>
              <TableCell>Vendeur</TableCell>
              <TableCell align="right">Prix de Départ</TableCell>
              <TableCell align="right">Enchère Actuelle</TableCell>
              <TableCell>Offres</TableCell>
              <TableCell>Fin</TableCell>
              <TableCell>Statut</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {auctions?.map((auction) => (
              <TableRow key={auction.id}>
                <TableCell>{auction.item_name} (x{auction.quantity})</TableCell>
                <TableCell>{auction.seller_username}</TableCell>
                <TableCell align="right">{auction.starting_price.toLocaleString()}</TableCell>
                <TableCell align="right">
                  {auction.current_bid ? auction.current_bid.toLocaleString() : '-'}
                </TableCell>
                <TableCell>{auction.bid_count}</TableCell>
                <TableCell>{format(new Date(auction.end_time), 'MMM dd, yyyy HH:mm')}</TableCell>
                <TableCell>
                  <Chip
                    label={auction.status}
                    color={
                      auction.status === 'active' ? 'success' :
                      auction.status === 'ended' ? 'primary' : 'error'
                    }
                    size="small"
                  />
                </TableCell>
                <TableCell align="right">
                  {auction.status === 'active' && (
                    <IconButton 
                      size="small" 
                      color="error" 
                      onClick={() => {
                        if (window.confirm('Annuler cette enchère ?')) {
                          cancelAuctionMutation.mutate(auction.id);
                        }
                      }}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );

  const renderReportsTab = () => (
    <Box>
      <Typography variant="h6" sx={{ mb: 2 }}>Economic Reports & Analytics</Typography>

      {reportLoading ? (
        <CircularProgress />
      ) : report ? (
        <Grid container spacing={3}>
          {/* Key Metrics */}
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography color="textSecondary" gutterBottom>Transactions Totales</Typography>
                <Typography variant="h4" fontWeight="bold" className="primary-gradient-text">
                  {report.total_transactions.toLocaleString()}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography color="textSecondary" gutterBottom>Volume Total</Typography>
                <Typography variant="h4" fontWeight="bold" sx={{ color: '#00d2ff' }}>
                  {report.total_volume.toLocaleString()} {currencies?.[0]?.symbol || ''}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography color="textSecondary" gutterBottom>Enchères Actives</Typography>
                <Typography variant="h4" fontWeight="bold" color="success">
                  {report.active_auctions}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, md: 6, lg: 3 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography color="textSecondary" gutterBottom>Monnaies Actives</Typography>
                <Typography variant="h4" fontWeight="bold">
                  {report.total_currencies}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Fiscal Optimizer Section */}
          <Grid size={{ xs: 12 }}>
            <Box sx={{ mt: 4, mb: 2 }}>
                <Typography variant="h6" className="gradient-text" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Assessment color="primary" /> Optimiseur Fiscal & Masse Monétaire
                </Typography>
                <Typography variant="caption" color="text.secondary">Analyse de l'équilibre entre génération (Faucets) et destruction (Sinks) de monnaie.</Typography>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <Card className="premium-card" sx={{ borderLeft: '4px solid #ff9800' }}>
                <CardContent>
                    <Typography variant="subtitle2" gutterBottom>Indice d'Inflation</Typography>
                    <Typography variant="h3" fontWeight="bold" color="warning.main">
                        {(report.total_volume / (report.total_transactions || 1) / 100).toFixed(1)}%
                    </Typography>
                    <LinearProgress 
                        variant="determinate" 
                        value={Math.min(100, (report.total_volume / (report.total_transactions || 1) / 10))} 
                        color="warning" 
                        sx={{ mt: 1, mb: 1, height: 8, borderRadius: 4 }} 
                    />
                    <Typography variant="caption" color="text.secondary">Statut : {report.total_volume > 1000000 ? 'Critique' : 'Stable'} (Ajustement auto actif)</Typography>
                </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 8 }}>
            <Card className="premium-card">
                <CardHeader title="Faucets vs Sinks (Masse Monétaire)" subheader="Comparaison hebdomadaire" />
                <CardContent>
                    <Box sx={{ height: 300 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={report.daily_stats}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                                <XAxis dataKey="date" />
                                <YAxis />
                                <Tooltip 
                                    contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none', borderRadius: 8 }}
                                />
                                <Bar dataKey="transactions" name="Génération (Quêtes/Loots)" fill="#4caf50" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="volume" name="Destruction (Taxes/Boutique)" fill="#f44336" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </Box>
                </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardHeader title="Volume de Transactions Quotidien" />
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={report.daily_stats}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip contentStyle={{ backgroundColor: 'rgba(0,0,0,0.8)', border: 'none', borderRadius: 8 }} />
                    <Line type="monotone" dataKey="volume" stroke="#8884d8" strokeWidth={3} dot={{ r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardHeader title="Articles les Plus Vendus" />
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={report.top_selling_items}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="item_name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="total_sold" fill="#82ca9d" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      ) : (
        <Alert severity="info">No economic data available</Alert>
      )}
    </Box>
  );

  const renderConfigTab = () => (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6">Economic Configuration</Typography>
        <Button 
          variant="contained" 
          onClick={() => {
            if (!localConfig) return;
            const invoiceOptionChanged = localConfig.stripe_paid_gem_invoices !== config?.stripe_paid_gem_invoices;
            configMutation.mutate({
              ...localConfig,
              stripe_paid_gem_invoices: invoiceOptionChanged ? localConfig.stripe_paid_gem_invoices : undefined,
            });
          }}
          disabled={configMutation.isPending || !localConfig}
          className="shimmer-bg"
        >
          {configMutation.isPending ? 'Enregistrement...' : 'Enregistrer les modifications'}
        </Button>
      </Box>

      {configLoading || !localConfig ? (
        <CircularProgress />
      ) : (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardHeader title="Marketplace Settings" />
              <CardContent>
                <TextField
                  fullWidth
                  label="Transaction Fee (%)"
                  type="number"
                  value={localConfig.transaction_fee}
                  onChange={(e) => setLocalConfig({ ...localConfig, transaction_fee: parseFloat(e.target.value) })}
                  sx={{ mb: 2 }}
                />
                <TextField
                  fullWidth
                  label="Tax Rate (%)"
                  type="number"
                  value={localConfig.tax_rate}
                  onChange={(e) => setLocalConfig({ ...localConfig, tax_rate: parseFloat(e.target.value) })}
                  sx={{ mb: 2 }}
                />
                <TextField
                  fullWidth
                  label="Max Listings per Player"
                  type="number"
                  value={localConfig.max_listings_per_player}
                  onChange={(e) => setLocalConfig({ ...localConfig, max_listings_per_player: parseInt(e.target.value) })}
                />
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }}>
            <Card>
              <CardHeader title="Auction House Settings" />
              <CardContent>
                <TextField
                  fullWidth
                  label="Auction House Fee (%)"
                  type="number"
                  value={localConfig.auction_house_fee}
                  onChange={(e) => setLocalConfig({ ...localConfig, auction_house_fee: parseFloat(e.target.value) })}
                  sx={{ mb: 2 }}
                />
                <TextField
                  fullWidth
                  label="Max Auction Duration (hours)"
                  type="number"
                  value={localConfig.max_auction_duration_hours}
                  onChange={(e) => setLocalConfig({ ...localConfig, max_auction_duration_hours: parseInt(e.target.value) })}
                  sx={{ mb: 2 }}
                />
                <TextField
                  fullWidth
                  label="Minimum Starting Price"
                  type="number"
                  value={localConfig.min_starting_price}
                  onChange={(e) => setLocalConfig({ ...localConfig, min_starting_price: parseInt(e.target.value) })}
                />
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Card>
              <CardHeader title="Feature Toggles" />
              <CardContent>
                <FormControl fullWidth sx={{ mb: 2 }}>
                  <InputLabel>Marketplace Status</InputLabel>
                  <Select 
                    value={localConfig.marketplace_enabled ? 'enabled' : 'disabled'}
                    label="Marketplace Status"
                    title="Toggle Marketplace"
                    onChange={(e) => setLocalConfig({ ...localConfig, marketplace_enabled: e.target.value === 'enabled' })}
                  >
                    <MenuItem value="enabled">Enabled</MenuItem>
                    <MenuItem value="disabled">Disabled</MenuItem>
                  </Select>
                </FormControl>
                <FormControl fullWidth sx={{ mb: 2 }}>
                  <InputLabel>Auction House Status</InputLabel>
                  <Select 
                    value={localConfig.auction_house_enabled ? 'enabled' : 'disabled'}
                    label="Auction House Status"
                    title="Toggle Auction House"
                    onChange={(e) => setLocalConfig({ ...localConfig, auction_house_enabled: e.target.value === 'enabled' })}
                  >
                    <MenuItem value="enabled">Enabled</MenuItem>
                    <MenuItem value="disabled">Disabled</MenuItem>
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel>Currency Exchange Status</InputLabel>
                  <Select 
                    value={localConfig.currency_exchange_enabled ? 'enabled' : 'disabled'}
                    label="Currency Exchange Status"
                    title="Toggle Currency Exchange"
                    onChange={(e) => setLocalConfig({ ...localConfig, currency_exchange_enabled: e.target.value === 'enabled' })}
                  >
                    <MenuItem value="enabled">Enabled</MenuItem>
                    <MenuItem value="disabled">Disabled</MenuItem>
                  </Select>
                </FormControl>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Card>
              <CardHeader title="Onboarding & Monetization" />
              <CardContent>
                <Alert severity="info" sx={{ mb: 2 }}>
                  Welcome gems are granted once when a new account is created. Starter packs
                  introduce free cosmetic/utility options that guide players toward paid gem offers.
                </Alert>
                <TextField
                  fullWidth
                  label="Welcome Gems (new accounts)"
                  type="number"
                  value={localConfig.welcome_gems ?? 100}
                  onChange={(e) =>
                    setLocalConfig({
                      ...localConfig,
                      welcome_gems: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                    })
                  }
                  helperText="Default: 100 gems for each newly created account"
                  sx={{ mb: 2 }}
                />
                <TextField
                  fullWidth
                  label="First Purchase Bonus (%)"
                  type="number"
                  value={localConfig.first_purchase_bonus_pct ?? 50}
                  onChange={(e) =>
                    setLocalConfig({
                      ...localConfig,
                      first_purchase_bonus_pct: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                    })
                  }
                  helperText="Bonus gems on the first gem package purchase (default 50%)"
                  sx={{ mb: 2 }}
                />
                <FormControl fullWidth>
                  <InputLabel>Starter Pack Campaign</InputLabel>
                  <Select
                    value={(localConfig.starter_pack_enabled ?? true) ? 'enabled' : 'disabled'}
                    label="Starter Pack Campaign"
                    title="Toggle starter pack campaign"
                    onChange={(e) =>
                      setLocalConfig({
                        ...localConfig,
                        starter_pack_enabled: e.target.value === 'enabled',
                      })
                    }
                  >
                    <MenuItem value="enabled">Enabled</MenuItem>
                    <MenuItem value="disabled">Disabled</MenuItem>
                  </Select>
                </FormControl>
              </CardContent>
            </Card>
          </Grid>
          {typeof localConfig.stripe_paid_gem_invoices === 'boolean' && (
            <Grid size={{ xs: 12 }}>
              <Card>
                <CardHeader title="Facturation des gemmes" />
                <CardContent>
                  <FormControlLabel
                    label="Créer une facture acquittée avec Stripe Checkout"
                    control={
                      <Switch
                        checked={localConfig.stripe_paid_gem_invoices}
                        onChange={(_, checked) => setLocalConfig({ ...localConfig, stripe_paid_gem_invoices: checked })}
                      />
                    }
                  />
                  <Typography variant="body2">
                    Pour les nouvelles commandes via la page de paiement Stripe. Activez aussi les reçus automatiques
                    dans Stripe pour l’envoi par e-mail.
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          )}
          <Grid size={{ xs: 12 }}>
            <SubscriptionBillingPanel
              load={() => apiService.getSubscriptionBilling()}
              save={(offer) => apiService.saveSubscriptionOffer(offer)}
            />
          </Grid>
        </Grid>
      )}
    </Box>
  );

  const { data: shopItems = [], isLoading: shopLoading, isError: shopError } = useQuery({
    queryKey: ['shop-items'],
    queryFn: () => apiService.getShopItems(),
  });

  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<string>('all');

  const { data: conversion } = useQuery({
    queryKey: ['gem-conversion'],
    queryFn: () => apiService.getGemConversionDashboard(),
  });

  const categories = Array.from(new Set(shopItems.map((i) => i.category).filter(Boolean))).sort();
  const filteredShopItems = shopItems.filter((item) => {
    const q = catalogSearch.toLowerCase();
    const name = (item.name || '').toLowerCase();
    const category = (item.category || '').toLowerCase();
    const matchText =
      name.includes(q) ||
      category.includes(q) ||
      String(item.template_id ?? '').includes(q) ||
      String(item.id ?? '').includes(q);
    const matchCategory = catalogCategory === 'all' || item.category === catalogCategory;
    return matchText && matchCategory;
  });
  
  const renderBoutiquesTab = () => (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Box>
            <Typography variant="h6" className="gradient-text">Catalogue de la Boutique Impériale</Typography>
            <Typography variant="caption" color="text.secondary">Gérez les articles vendus directement par le système.</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
            <TextField 
                size="small" 
                placeholder="Rechercher un article..." 
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
            />
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <InputLabel>Catégorie</InputLabel>
              <Select
                label="Catégorie"
                value={catalogCategory}
                onChange={(e) => setCatalogCategory(e.target.value)}
              >
                <MenuItem value="all">Toutes</MenuItem>
                {categories.map((c) => (
                  <MenuItem key={c} value={c}>{c}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button
                variant="contained"
                startIcon={<Add />}
                className="shimmer-bg"
                sx={{ borderRadius: 2 }}
                onClick={() => setShopDialogOpen(true)}
            >
                Ajouter un Article
            </Button>
        </Box>
      </Box>

      <Grid container spacing={3} sx={{ mb: 3 }}>
         <Grid size={{ xs: 12, md: 8 }}>
            <TableContainer component={Paper} className="premium-card">
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Article</TableCell>
                            <TableCell>Catégorie</TableCell>
                            <TableCell align="right">Prix</TableCell>
                            <TableCell>Devise</TableCell>
                            <TableCell align="right">Stock</TableCell>
                            <TableCell align="right">Ventes</TableCell>
                            <TableCell align="right">Actions</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {shopLoading ? (
                            <TableRow><TableCell colSpan={7} align="center">Chargement...</TableCell></TableRow>
                        ) : shopError ? (
                            <TableRow><TableCell colSpan={7} align="center">Catalogue indisponible — aucune donnée substituée.</TableCell></TableRow>
                        ) : filteredShopItems.length === 0 ? (
                            <TableRow><TableCell colSpan={7} align="center">Aucun article enregistré.</TableCell></TableRow>
                        ) : (
                            filteredShopItems.map((item) => (
                                <TableRow key={item.id} hover>
                                    <TableCell sx={{ fontWeight: 'bold' }}>
                                      {item.name}
                                      <Typography variant="caption" display="block" color="text.secondary">
                                        template #{item.template_id}
                                      </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                          label={item.category}
                                          size="small"
                                          variant="outlined"
                                          color={
                                            item.category === 'starter_pack'
                                              ? 'success'
                                              : item.category === 'cosmetic' || item.category === 'premium_starter'
                                                ? 'secondary'
                                                : 'default'
                                          }
                                        />
                                    </TableCell>
                                    <TableCell align="right">{item.price.toLocaleString()}</TableCell>
                                    <TableCell>
                                        <Chip 
                                            label={item.currency || 'gold'} 
                                            size="small" 
                                            color={(item.currency || '').toLowerCase().includes('gem') ? 'secondary' : 'warning'}
                                            variant="filled"
                                        />
                                    </TableCell>
                                    <TableCell align="right">
                                      {item.stock === 'unlimited' || item.stock === -1 || item.stock >= 9999
                                        ? 'Illimité'
                                        : item.stock}
                                    </TableCell>
                                    <TableCell align="right">{item.sales}</TableCell>
                                    <TableCell align="right">
                                        <IconButton size="small" onClick={() => handleEditShopItem(item)}><Edit fontSize="small" /></IconButton>
                                        <IconButton 
                                            size="small" 
                                            color="error" 
                                            onClick={() => {
                                                if (window.confirm('Supprimer cet article du catalogue ?')) {
                                                    deleteShopMutation.mutate(item.id);
                                                }
                                            }}
                                        >
                                            <ClearIcon fontSize="small" />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
         </Grid>
         
                  <Grid size={{ xs: 12, md: 4 }}>
            <Card className="premium-card">
                <CardHeader
                    title="Conversion Gems"
                    titleTypographyProps={{ variant: 'subtitle1', fontWeight: 'bold' }}
                />
                <CardContent>
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Welcome gems / compte
                        </Typography>
                        <Typography variant="h5" fontWeight="bold" color="secondary.main">
                          {conversion?.welcome_gems ?? localConfig?.welcome_gems ?? 100}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          Bonus 1er achat: {conversion?.first_purchase_bonus_pct ?? localConfig?.first_purchase_bonus_pct ?? 50}%
                        </Typography>
                    </Box>
                    <Box sx={{ mb: 2 }}>
                        <Typography variant="caption" color="text.secondary" display="block">
                          Conversion welcome -&gt; 1er pack gems
                        </Typography>
                        <Typography variant="h5" fontWeight="bold" color="success.main">
                          {(conversion?.conversion_rate_pct ?? 0).toFixed(1)}%
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {conversion?.first_buyers ?? 0} acheteurs / {conversion?.accounts_tracked ?? 0} comptes
                        </Typography>
                        <LinearProgress
                          variant="determinate"
                          value={Math.max(0, Math.min(100, conversion?.conversion_rate_pct ?? 0))}
                          sx={{ mt: 1, height: 8, borderRadius: 1 }}
                        />
                    </Box>
                    <Divider sx={{ my: 2, opacity: 0.1 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="body2">Starter claims (1e login)</Typography>
                        <Typography variant="body2" fontWeight="bold">{conversion?.starter_claims ?? 0}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="body2">Gems achetees</Typography>
                        <Typography variant="body2" fontWeight="bold">{(conversion?.total_gems_bought ?? 0).toLocaleString()}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2">Bonus gems distribues</Typography>
                        <Typography variant="body2" fontWeight="bold">{(conversion?.total_bonus_gems ?? 0).toLocaleString()}</Typography>
                    </Box>
                </CardContent>
            </Card>
         </Grid>
      </Grid>

      <Alert severity="info">
        Funnel marketing: welcome gems (compte) -&gt; starter pack gratuit (1e login personnage) -&gt; first purchase bonus -&gt; cosmetics gems only.
      </Alert>
    </Box>
  );

  return (
    <Box sx={{ width: '100%' }} className="page-transition">
      <Typography variant="h4" className="gradient-text" sx={{ mb: 3 }}>Gestion Économique</Typography>
      {(() => {
        const states = {
          0: { loading: currenciesLoading, error: currenciesError, count: currencies?.length, refetch: refetchCurrencies },
          1: { loading: balancesLoading, error: balancesError, count: balances?.length, refetch: refetchBalances },
          3: { loading: transactionsLoading, error: transactionsError, count: transactions?.length, refetch: refetchTransactions },
          4: { loading: auctionsLoading, error: auctionsError, count: auctions?.length, refetch: refetchAuctions },
          5: { loading: reportLoading, error: reportError, count: undefined, refetch: refetchReport },
          6: { loading: configLoading, error: configError, count: undefined, refetch: refetchConfig },
        };
        const state = states[tabValue as keyof typeof states];
        if (!state) return null;
        if (state.loading) return <Typography>Chargement des données économiques…</Typography>;
        if (state.error) return <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => state.refetch()}>Réessayer</Button>}>Les données de cet onglet sont indisponibles ou incomplètes dans l’API du serveur.</Alert>;
        if (state.count === 0) return <Alert severity="info" sx={{ mb: 2 }}>Aucune entrée renvoyée par le serveur pour cet onglet.</Alert>;
        return null;
      })()}
      {tabValue === 5 && <Alert severity="warning" sx={{ mb: 2 }}>Les rapports de cette version du serveur contiennent encore des séries de démonstration. Ils ne constituent pas une comptabilité réelle validée.</Alert>}

      <Paper className="premium-card" sx={{ width: '100%' }}>
        <Tabs
          value={tabValue}
          onChange={handleTabChange}
          aria-label="economy management tabs"
          variant="fullWidth"
          sx={{ borderBottom: 1, borderColor: 'rgba(255,255,255,0.05)' }}
        >
          <Tab icon={<MonetizationOn />} label="Monnaies" />
          <Tab icon={<AccountBalance />} label="Soldes" />
          <Tab icon={<BoutiqueIcon />} label="Boutiques" />
          <Tab icon={<ShoppingCart />} label="Marché" />
          <Tab icon={<Gavel />} label="Enchères" />
          <Tab icon={<Assessment />} label="Rapports" />
          <Tab icon={<Settings />} label="Configuration" />
          <Tab icon={<LootIcon />} label="Loot & Courbes" />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          {renderCurrenciesTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={1}>
          {renderBalancesTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={2}>
          {renderBoutiquesTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={3}>
          {renderMarketplaceTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={4}>
          {renderAuctionsTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={5}>
          {renderReportsTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={6}>
          {renderConfigTab()}
        </TabPanel>
        <TabPanel value={tabValue} index={7}>
          <LootCurvesTab />
        </TabPanel>
      </Paper>

      {/* Currency Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle>
          {selectedCurrency ? 'Edit Currency' : 'Create Currency'}
        </DialogTitle>
        <DialogContent>
          <TextField
            fullWidth
            label="Name"
            sx={{ mt: 2, mb: 2 }}
            value={currencyForm.name}
            onChange={(e) => setCurrencyForm({ ...currencyForm, name: e.target.value })}
          />
          <TextField
            fullWidth
            label="Symbol"
            sx={{ mb: 2 }}
            value={currencyForm.symbol}
            onChange={(e) => setCurrencyForm({ ...currencyForm, symbol: e.target.value })}
          />
          <TextField
            fullWidth
            label="Max Supply (optional)"
            type="number"
            sx={{ mb: 2 }}
            value={currencyForm.max_supply || ''}
            onChange={(e) => setCurrencyForm({ ...currencyForm, max_supply: e.target.value ? parseInt(e.target.value) : undefined })}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Annuler</Button>
          <Button 
            variant="contained" 
            onClick={() => currencyMutation.mutate(currencyForm)}
            disabled={currencyMutation.isPending}
          >
            {currencyMutation.isPending ? 'Sauvegarde...' : 'Sauvegarder'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Shop Item Dialog */}
      <Dialog open={shopDialogOpen} onClose={handleCloseShopDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{selectedShopItem ? 'Modifier l\'Article' : 'Nouvel Article Boutique'}</DialogTitle>
        <DialogContent sx={{ pt: 2 }}>
            <Grid container spacing={2} sx={{ mt: 1 }}>
                <Grid size={{ xs: 12, md: 8 }}>
                    <TextField
                        fullWidth
                        label="Nom de l'Article"
                        value={shopForm.name}
                        onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })}
                    />
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                    <TextField
                        fullWidth
                        label="Template ID"
                        type="number"
                        value={shopForm.template_id}
                        onChange={(e) => setShopForm({ ...shopForm, template_id: parseInt(e.target.value) })}
                    />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <FormControl fullWidth>
                        <InputLabel>Catégorie</InputLabel>
                        <Select
                            value={shopForm.category}
                            label="Catégorie"
                            onChange={(e) => setShopForm({ ...shopForm, category: e.target.value })}
                        >
                            <MenuItem value="Armes">Armes</MenuItem>
                            <MenuItem value="Armures">Armures</MenuItem>
                            <MenuItem value="Consommables">Consommables</MenuItem>
                            <MenuItem value="Cosmétiques">Cosmétiques</MenuItem>
                            <MenuItem value="Montures">Montures</MenuItem>
                        </Select>
                    </FormControl>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <FormControl fullWidth>
                        <InputLabel>Devise</InputLabel>
                        <Select
                            value={shopForm.currency}
                            label="Devise"
                            onChange={(e) => setShopForm({ ...shopForm, currency: e.target.value })}
                        >
                            <MenuItem value="Or">Or (Standard)</MenuItem>
                            <MenuItem value="Aether">Aether (Premium)</MenuItem>
                        </Select>
                    </FormControl>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                        fullWidth
                        label="Prix"
                        type="number"
                        value={shopForm.price}
                        onChange={(e) => setShopForm({ ...shopForm, price: parseInt(e.target.value) })}
                    />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                        fullWidth
                        label="Stock"
                        placeholder="unlimited ou nombre"
                        value={shopForm.stock}
                        onChange={(e) => setShopForm({ ...shopForm, stock: e.target.value === 'unlimited' ? 'unlimited' : parseInt(e.target.value) || 0 })}
                    />
                </Grid>
            </Grid>
        </DialogContent>
        <DialogActions>
            <Button onClick={handleCloseShopDialog}>Annuler</Button>
            <Button 
                variant="contained" 
                onClick={() => shopMutation.mutate(shopForm)}
                disabled={shopMutation.isPending}
                className="shimmer-bg"
            >
                {shopMutation.isPending ? 'Action en cours...' : (selectedShopItem ? 'Mettre à jour' : 'Créer')}
            </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default EconomyManagement;
