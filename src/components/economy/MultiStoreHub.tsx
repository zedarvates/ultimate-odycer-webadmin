import { StripeGemOfferForm } from './StripeGemOfferForm'
import React, { useMemo, useState } from 'react'
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  TextField,
  Divider,
  Chip,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Slider,
  Switch,
  FormControlLabel,
  IconButton,
  CircularProgress,
  Alert,
} from '@mui/material'
import {
  Diamond as CashShopIcon,
  Gavel as AuctionIcon,
  Person as NpcIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material'
import { useQuery } from '@tanstack/react-query'
import { useSnackbar } from 'notistack'
import { apiService } from '../../services/api'
import type { ShopItem } from '../../types/api'

function isGemsCurrency(currency?: string): boolean {
  return (currency || '').toLowerCase().includes('gem')
}

function isPremiumCatalogItem(item: ShopItem): boolean {
  const category = (item.category || '').toLowerCase()
  return (
    isGemsCurrency(item.currency) ||
    category === 'cosmetic' ||
    category === 'premium_starter' ||
    category === 'mount' ||
    category === 'vip'
  )
}

function stockLabel(stock: ShopItem['stock']): string {
  if (stock === 'unlimited' || stock === -1 || (typeof stock === 'number' && stock >= 9999)) {
    return 'Illimite'
  }
  return String(stock ?? 0)
}

function queueStatusLabel(value: string): string {
  switch (value) {
    case 'pending':
      return 'En attente'
    case 'processing':
      return 'À vérifier'
    case 'applied':
      return 'Livree'
    case 'refused':
      return 'Refusee'
    case 'all':
      return 'Toutes'
    default:
      return value
  }
}

export const MultiStoreHub: React.FC = () => {
  const { enqueueSnackbar } = useSnackbar()
  const [activeTab, setActiveTab] = useState(0)
  const [queueStatus, setQueueStatus] = useState<'pending' | 'processing' | 'applied' | 'refused' | 'all'>('pending')
  const [premiumFilter, setPremiumFilter] = useState<'all' | 'cosmetic' | 'premium_starter' | 'other'>('all')

  const {
    data: shopItems = [],
    isLoading: shopLoading,
    isError: shopError,
    refetch: refetchShop,
    isFetching: shopFetching,
  } = useQuery({
    queryKey: ['multi-store-premium-catalog'],
    queryFn: () => apiService.getShopItems(),
  })

  const {
    data: gemPackages = [],
    isLoading: packagesLoading,
    refetch: refetchPackages,
  } = useQuery({
    queryKey: ['multi-store-gem-packages'],
    queryFn: () => apiService.getGemPackages(),
  })

  const {
    data: queuePage,
    isLoading: queueLoading,
    isError: queueError,
    refetch: refetchQueue,
  } = useQuery({
    queryKey: ['multi-store-offline-queue', queueStatus],
    queryFn: () => apiService.getShopQueue(queueStatus),
    // La file ne se charge que si son onglet est ouvert : un echec sur cette route ne
    // doit pas peser sur les autres onglets de l economie.
    enabled: activeTab === 3,
  })

  const queueOrders = queuePage?.orders ?? []

  const premiumItems = useMemo(
    () => shopItems.filter(isPremiumCatalogItem),
    [shopItems]
  )

  const filteredPremiumItems = useMemo(() => {
    return premiumItems.filter((item) => {
      const category = (item.category || '').toLowerCase()
      if (premiumFilter === 'all') return true
      if (premiumFilter === 'cosmetic') return category === 'cosmetic' || category === 'mount'
      if (premiumFilter === 'premium_starter') return category === 'premium_starter'
      return category !== 'cosmetic' && category !== 'premium_starter' && category !== 'mount'
    })
  }, [premiumItems, premiumFilter])

  // Auction House Config state
  const [taxRate, setTaxRate] = useState<number>(5.0)
  const [listingFee, setListingFee] = useState<number>(10)
  const [autoFlagSuspicious, setAutoFlagSuspicious] = useState<boolean>(true)

  const {
    data: auctionPage,
    isLoading: auctionsLoading,
    isError: auctionsError,
    refetch: refetchAuctions,
    isFetching: auctionsFetching,
  } = useQuery({
    queryKey: ['multi-store-active-auctions'],
    queryFn: () => apiService.getAdminAuctionListings(),
    enabled: activeTab === 1,
  })

  const auctionListings = auctionPage?.auctions ?? []

  // NPC Vendor Multipliers state
  const [npcBuyMultiplier, setNpcBuyMultiplier] = useState<number>(1.0)
  const [npcSellMultiplier, setNpcSellMultiplier] = useState<number>(0.5)

  const handleRetryOrder = async (orderId: number) => {
    try {
      await apiService.retryShopQueueOrder(orderId)
      enqueueSnackbar(`Commande ${orderId} remise en attente`, { variant: 'success' })
      await refetchQueue()
    } catch {
      enqueueSnackbar(`Commande ${orderId} non relancee : le serveur a refuse la relance`, { variant: 'error' })
    }
  }

  const handleCancelAuction = async (auctionId: number) => {
    try {
      await apiService.cancelAuction(String(auctionId))
      enqueueSnackbar(`Enchere ${auctionId} annulee`, { variant: 'success' })
      await refetchAuctions()
    } catch {
      enqueueSnackbar(`Enchere ${auctionId} non annulee : le serveur a refuse`, { variant: 'error' })
    }
  }

  const handleRefreshPremium = async () => {
    await Promise.all([refetchShop(), refetchPackages()])
    enqueueSnackbar('Catalogue premium rafraichi', { variant: 'info' })
  }

  return (
    <Box p={3}>
      <Typography variant="h4" className="gradient-text" fontWeight="bold" gutterBottom>
        Centre de Controle Multi-Boutiques & Economie
      </Typography>
      <Typography variant="body1" color="text.secondary" paragraph>
        Gestion unifiee de l'economie de cette instance : Cash Shop gems-only, Hotel de Ventes et Marchands PNJ.
      </Typography>

      <Paper sx={{ bgcolor: 'rgba(20, 20, 25, 0.7)', backdropFilter: 'blur(10px)', mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          textColor="primary"
          indicatorColor="primary"
        >
          <Tab icon={<CashShopIcon />} label="Cash Shop Premium (Joueurs)" />
          <Tab icon={<AuctionIcon />} label="Hotel de Ventes (Auction House)" />
          <Tab icon={<NpcIcon />} label="Marchands & Prix PNJ" />
          <Tab label="File de livraison" />
        </Tabs>
      </Paper>

      {activeTab === 0 && (
        <Box>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
            <Box>
              <Typography variant="h6" fontWeight="bold">
                Catalogue Cash Shop (gems only / cosmetics / premium starter)
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Source live: /api/shop/items filtre currency=gems + categories premium
              </Typography>
            </Box>
            <Box display="flex" gap={1}>
              <Button
                variant="outlined"
                startIcon={shopFetching ? <CircularProgress size={14} /> : <RefreshIcon />}
                onClick={handleRefreshPremium}
              >
                Rafraichir
              </Button>
              <Button variant="contained" startIcon={<AddIcon />} className="shimmer-bg" disabled>
                Ajouter (via Economy &gt; Boutiques)
              </Button>
            </Box>
          </Box>

          <Box display="flex" gap={1} mb={2} flexWrap="wrap">
            {([
              ['all', 'Tous'],
              ['cosmetic', 'Cosmetics / Mounts'],
              ['premium_starter', 'Premium Starter'],
              ['other', 'Autres gems'],
            ] as const).map(([value, label]) => (
              <Chip
                key={value}
                label={label}
                color={premiumFilter === value ? 'secondary' : 'default'}
                variant={premiumFilter === value ? 'filled' : 'outlined'}
                onClick={() => setPremiumFilter(value)}
              />
            ))}
          </Box>

          {shopError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              Catalogue premium indisponible. Aucun article ni volume de ventes n’a été substitué.
            </Alert>
          )}

          {shopError ? null : shopLoading ? (
            <Box display="flex" justifyContent="center" py={6}>
              <CircularProgress />
            </Box>
          ) : filteredPremiumItems.length === 0 ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              Aucun article gems/cosmetic actif. Lancez le seed catalogue admin puis rafraichissez.
            </Alert>
          ) : (
            <Grid container spacing={3} sx={{ mb: 3 }}>
              {filteredPremiumItems.map((item) => {
                const featured = (item.category || '').toLowerCase() === 'premium_starter' || item.sales > 0
                return (
                  <Grid size={{ xs: 12, sm: 6, md: 3 }} key={item.id}>
                    <Card className="premium-card">
                      <CardContent>
                        <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={1}>
                          <Typography variant="subtitle1" fontWeight="bold">
                            {item.name || `Item #${item.id}`}
                          </Typography>
                          {featured && <Chip label="FEATURED" color="secondary" size="small" />}
                        </Box>
                        <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
                          Categorie : {item.category || 'general'}
                        </Typography>
                        <Typography variant="caption" display="block" color="text.secondary">
                          template #{item.template_id}
                        </Typography>
                        <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />
                        <Box display="flex" justifyContent="space-between" alignItems="center">
                          <Typography variant="h6" fontWeight="bold" color="primary">
                            {item.price.toLocaleString()} {item.currency || 'gems'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Stock: {stockLabel(item.stock)}
                          </Typography>
                        </Box>
                        <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                          Ventes: {item.sales ?? 0}
                        </Typography>
                        <Box mt={2} display="flex" justifyContent="flex-end" gap={1}>
                          <IconButton size="small" color="primary" disabled title="Edition via Economy > Boutiques">
                            <EditIcon fontSize="small" />
                          </IconButton>
                          <IconButton size="small" color="error" disabled>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                )
              })}
            </Grid>
          )}

          <Card className="premium-card">
            <CardContent>
              <Typography variant="h6" fontWeight="bold" gutterBottom>
                Packs Gems (first-purchase bonus)
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Offres d acquisition de gems. Le bonus first purchase est applique cote serveur au premier achat du compte.
              </Typography>
              <StripeGemOfferForm onSaved={() => { void refetchPackages() }} />
              {packagesLoading ? (
                <CircularProgress size={22} />
              ) : gemPackages.length === 0 ? (
                <Alert severity="info">Aucun package gems expose par /api/gems/packages.</Alert>
              ) : (
                <TableContainer component={Paper} sx={{ bgcolor: 'rgba(15, 15, 20, 0.7)' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Package</TableCell>
                        <TableCell align="right">Gems</TableCell>
                        <TableCell align="right">Bonus pack</TableCell>
                        <TableCell align="right">Bonus 1er achat</TableCell>
                        <TableCell align="right">Prix USD</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {gemPackages.map((pkg) => (
                        <TableRow key={pkg.id} hover>
                          <TableCell>
                            <Typography fontWeight="bold">{pkg.name}</Typography>
                            <Typography variant="caption" color="text.secondary">{pkg.id}</Typography>
                          </TableCell>
                          <TableCell align="right">{pkg.gems}</TableCell>
                          <TableCell align="right">{pkg.bonus_gems}</TableCell>
                          <TableCell align="right">{pkg.first_purchase_bonus_pct ?? 0}%</TableCell>
                          <TableCell align="right">{pkg.price_usd.toFixed(2)} {(pkg.currency ?? "usd").toUpperCase()}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </CardContent>
          </Card>
        </Box>
      )}

      {activeTab === 1 && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Regulation Economique Hotel de Ventes
                </Typography>
                <Divider sx={{ my: 1.5, borderColor: 'rgba(255,255,255,0.08)' }} />

                <Box mb={3}>
                  <Typography variant="body2" gutterBottom>
                    Taxe de Vente (%) retenue par le serveur : <b>{taxRate}%</b>
                  </Typography>
                  <Slider
                    value={taxRate}
                    min={0}
                    max={25}
                    step={0.5}
                    onChange={(_, v) => setTaxRate(v as number)}
                    valueLabelDisplay="auto"
                  />
                </Box>

                <Box mb={3}>
                  <Typography variant="body2" gutterBottom>
                    Frais de depot fixe (Po) : <b>{listingFee} Po</b>
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    value={listingFee}
                    onChange={e => setListingFee(Number(e.target.value))}
                  />
                </Box>

                <FormControlLabel
                  control={
                    <Switch
                      checked={autoFlagSuspicious}
                      onChange={e => setAutoFlagSuspicious(e.target.checked)}
                      color="primary"
                    />
                  }
                  label="Signalement auto si prix > 1 000 000 Po (Anti-RMT)"
                />

                <Box mt={3}>
                  <Alert severity="warning" sx={{ mb: 1.5 }}>
                    Ces reglages ne sont pas relies a un point d entree serveur verifie : rien n est
                    enregistre depuis cet ecran.
                  </Alert>
                  <Button variant="contained" fullWidth className="shimmer-bg" disabled>
                    Enregistrer les Regles (non cable)
                  </Button>
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, md: 8 }}>
            <Card className="premium-card">
              <CardContent>
                <Typography variant="h6" fontWeight="bold" gutterBottom>
                  Moderation des Ventes Actives
                </Typography>
                                <Box display="flex" justifyContent="space-between" alignItems="flex-start" gap={1}>
                  <Typography variant="caption" color="text.secondary">
                    Source live : auction_listings (statut actif). La table ne porte ni nom d objet
                    ni pseudo de vendeur : l interface n affiche que la reference et les montants.
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={auctionsFetching ? <CircularProgress size={14} /> : <RefreshIcon />}
                    onClick={() => refetchAuctions()}
                  >
                    Rafraichir
                  </Button>
                </Box>

                {auctionsError && (
                  <Alert severity="error" sx={{ my: 2 }}>
                    Hotel de ventes indisponible. Aucune enchere d exemple n est affichee.
                  </Alert>
                )}

                {auctionsError ? null : auctionsLoading ? (
                  <Box display="flex" justifyContent="center" py={4}>
                    <CircularProgress />
                  </Box>
                ) : auctionListings.length === 0 ? (
                  <Alert severity="info" sx={{ my: 2 }}>
                    Aucune enchere active sur le serveur.
                  </Alert>
                ) : (
                  <TableContainer component={Paper} sx={{ bgcolor: 'rgba(15, 15, 20, 0.7)', mt: 2 }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ color: 'primary.main', fontWeight: 'bold' }}>#</TableCell>
                          <TableCell sx={{ color: 'primary.main', fontWeight: 'bold' }}>Objet (reference)</TableCell>
                          <TableCell align="right" sx={{ color: 'primary.main', fontWeight: 'bold' }}>Mise actuelle</TableCell>
                          <TableCell align="right" sx={{ color: 'primary.main', fontWeight: 'bold' }}>Achat immediat</TableCell>
                          <TableCell align="right" sx={{ color: 'primary.main', fontWeight: 'bold' }}>Action</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {auctionListings.map((auction) => (
                          <TableRow key={auction.id}>
                            <TableCell>{auction.id}</TableCell>
                            <TableCell sx={{ fontWeight: 'bold' }}>{auction.item_id}</TableCell>
                            <TableCell align="right">{auction.current_bid.toLocaleString()} Po</TableCell>
                            <TableCell align="right">
                              {auction.buyout_price > 0 ? `${auction.buyout_price.toLocaleString()} Po` : 'aucun'}
                            </TableCell>
                            <TableCell align="right">
                              <Button size="small" color="warning" onClick={() => handleCancelAuction(auction.id)}>
                                Annuler
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {activeTab === 2 && (
        <Card className="premium-card">
          <CardContent>
            <Typography variant="h6" fontWeight="bold" gutterBottom>
              Ajustement Dynamique des Prix Marchands PNJ
            </Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Coefficients globaux d achat/revente PNJ. Persistence serveur encore a brancher (UI locale).
            </Typography>
            <Divider sx={{ my: 2, borderColor: 'rgba(255,255,255,0.08)' }} />

            <Grid container spacing={4}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                  Multiplicateur d Achat PNJ : <b>x{npcBuyMultiplier}</b>
                </Typography>
                <Slider
                  value={npcBuyMultiplier}
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  onChange={(_, v) => setNpcBuyMultiplier(v as number)}
                  valueLabelDisplay="auto"
                />
              </Grid>

              <Grid size={{ xs: 12, md: 6 }}>
                <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                  Multiplicateur de Rachat PNJ : <b>x{npcSellMultiplier}</b>
                </Typography>
                <Slider
                  value={npcSellMultiplier}
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  onChange={(_, v) => setNpcSellMultiplier(v as number)}
                  valueLabelDisplay="auto"
                />
              </Grid>
            </Grid>

            <Box mt={3} display="flex" justifyContent="flex-end">
              <Alert severity="warning" sx={{ mb: 1.5 }}>
                Ces multiplicateurs ne sont pas relies a un point d entree serveur verifie : rien n est
                enregistre depuis cet ecran.
              </Alert>
              <Button variant="contained" className="shimmer-bg" disabled>
                Appliquer les Multiplicateurs Globaux (non cable)
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {activeTab === 3 && (
        <Box>
          <Typography variant="h6" sx={{ color: '#fff', mb: 1 }}>
            File des livraisons hors jeu
          </Typography>
          <Typography variant="body2" sx={{ color: '#9e9e9e', mb: 2 }}>
            Commandes enregistrees par l administration ou par le client, appliquees par le serveur de
            jeu : debit du portefeuille du personnage et livraison de l objet. L administration ne
            debite ni ne livre elle-meme. Une commande refusee peut etre remise en attente.
          </Typography>

          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2 }}>
            {(['pending', 'processing', 'applied', 'refused', 'all'] as const).map((value) => (
              <Button
                key={value}
                size="small"
                variant={queueStatus === value ? 'contained' : 'outlined'}
                onClick={() => setQueueStatus(value)}
              >
                {queueStatusLabel(value)}
              </Button>
            ))}
            <IconButton onClick={() => refetchQueue()} aria-label="Rafraichir la file">
              <RefreshIcon />
            </IconButton>
          </Box>

          {queueStatus === 'processing' && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              Ces commandes demandent une vérification de l’or et de l’inventaire.
              Elles ne sont jamais relancées automatiquement.
            </Alert>
          )}

          {queueError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              File des livraisons indisponible. Aucune commande n’a été substituée.
            </Alert>
          )}

          {queueLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : queueError ? null : queueOrders.length === 0 ? (
            <Alert severity="info">Aucune commande pour ce filtre.</Alert>
          ) : (
            <TableContainer component={Paper} sx={{ bgcolor: 'rgba(15, 15, 20, 0.7)' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>#</TableCell>
                    <TableCell>Personnage</TableCell>
                    <TableCell>Objet</TableCell>
                    <TableCell align="right">Prix (or)</TableCell>
                    <TableCell>Statut</TableCell>
                    <TableCell>Note</TableCell>
                    <TableCell>Enregistree</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {queueOrders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell>{order.id}</TableCell>
                      <TableCell>{order.character_db_id}</TableCell>
                      <TableCell>{order.item_name}</TableCell>
                      <TableCell align="right">{order.price_gold}</TableCell>
                      <TableCell>
                        <Chip size="small" label={queueStatusLabel(order.status)} />
                      </TableCell>
                      <TableCell>{order.note || 'aucune'}</TableCell>
                      <TableCell>{order.created_at || '-'}</TableCell>
                      <TableCell>
                        {order.status === 'refused' && (
                          <Button size="small" onClick={() => handleRetryOrder(order.id)}>
                            Relancer
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      )}

    </Box>
  )
}

export default MultiStoreHub
