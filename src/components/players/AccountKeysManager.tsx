import React from 'react'

import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'

/**
 * [Scaffolding] Gestion des clés de création de comptes joueur.
 *
 * Le serveur Zig connaît déjà les types de compte (AccountTier dans
 * src/game/account_system.zig) activés par clé :
 *   - guest  : compte d'essai immédiat, 30j, restrictions actives
 *   - trial  : essai étendu via clé promo
 *   - free   : compte pleinement activé via clé de création (niveau de base)
 *   - supporter / patron / vip : paliers payants
 *
 * Mais aucune route admin ne permet encore de créer/lister/révoquer ces clés
 * (la création de joueur côté webadmin renvoie 501 "Player creation not
 * implemented"). Ce panneau documente les types et sera branché sur l'API
 * dès que /admin/players/... exposera la gestion des clés.
 */
const ACCOUNT_TIERS = [
  { tier: 'guest', keyType: '— (inscription libre)', note: "Essai 30j, restrictions actives, pas d'email requis", restricted: true },
  { tier: 'trial', keyType: 'Clé promo', note: "Essai à durée étendue, légèrement moins restreint", restricted: true },
  { tier: 'free', keyType: 'Clé de création', note: "Compte pleinement activé, niveau de base", restricted: false },
  { tier: 'supporter', keyType: 'Clé supporter', note: 'Palier payant — ventajas cosmétiques', restricted: false },
  { tier: 'patron', keyType: 'Clé patron', note: 'Palier payant supérieur', restricted: false },
  { tier: 'vip', keyType: 'Clé VIP', note: 'Palier le plus élevé', restricted: false },
]

const AccountKeysManager: React.FC = () => {
  return (
    <Box>
      <Box display="flex" alignItems="center" gap={2} mb={3}>
        <Typography variant="h4" component="h1" className="gradient-text">
          Clés de création de comptes joueur
        </Typography>
        <Chip label="[Scaffolding]" color="warning" variant="outlined" />
      </Box>

      <Alert severity="warning" sx={{ mb: 2 }}>
        [Scaffolding] Le modèle de tiers existe côté serveur
        (<code>AccountTier</code> dans <code>src/game/account_system.zig</code> : guest, trial,
        free, supporter, patron, vip) mais <strong>aucune route admin</strong> ne permet encore de
        créer, lister ou révoquer les clés de création de compte (création joueur = 501 côté
        serveur). Aucune clé ne peut être générée depuis ce panneau pour l'instant.
      </Alert>

      <Card className="premium-card">
        <CardContent>
          <Typography variant="h6" gutterBottom>Types de compte activables par clé</Typography>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Tier serveur</TableCell>
                  <TableCell>Type de clé</TableCell>
                  <TableCell>Effet</TableCell>
                  <TableCell>Statut</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {ACCOUNT_TIERS.map((t) => (
                  <TableRow key={t.tier}>
                    <TableCell><code>{t.tier}</code></TableCell>
                    <TableCell>{t.keyType}</TableCell>
                    <TableCell>{t.note}</TableCell>
                    <TableCell>
                      <Chip
                        size="small"
                        label={t.restricted ? 'restreint (essai)' : 'actif'}
                        color={t.restricted ? 'warning' : 'success'}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  )
}

export default AccountKeysManager
