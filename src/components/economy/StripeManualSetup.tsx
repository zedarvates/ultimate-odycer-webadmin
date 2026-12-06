import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiService } from '../../services/api'
import { Alert, Button, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material'

export function StripeManualSetup() {
  const [base, setBase] = useState('')
  const [copied, setCopied] = useState(false)
  const client = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const settings = useQuery({
    queryKey: ['economic-config'],
    queryFn: () => apiService.getEconomicConfig(),
    enabled: expanded,
  })
  const invoice = useMutation({
    mutationFn: (enabled: boolean) => apiService.updateEconomicConfig({ stripe_paid_gem_invoices: enabled }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['economic-config'] }),
  })
  const tax = useMutation({
    mutationFn: (enabled: boolean) => apiService.updateEconomicConfig({ stripe_gem_tax_inclusive: enabled }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['economic-config'] }),
  })
  let origin = ''
  try {
    const url = new URL(base.trim())
    const loopback = ['localhost', '127.0.0.1'].includes(url.hostname)
    if ((url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) &&
        !url.username && !url.password && !url.hash && !url.search && url.pathname === '/') origin = url.origin
  } catch { /* The address is incomplete while the operator is typing. */ }
  const template = [
    'STRIPE_CHECKOUT_MODE=test',
    'STRIPE_SECRET_KEY=<clÃ© secrÃ¨te de test>',
    'STRIPE_WEBHOOK_SECRET=<secret de signature de cette destination>',
    'STRIPE_CHECKOUT_RETURN_BASE_URL=' + origin,
  ].join('\n')
  return <details onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary>Configurer Stripe en mode test</summary>
    <Stack spacing={2} sx={{ mt: 2 }}>
      <TextField label="Adresse publique du serveur de test" placeholder="https://jeu.exemple.fr"
        value={base} onChange={event => { setBase(event.target.value); setCopied(false) }}
        error={!!base && !origin} helperText="Indiquez lâ€™origine HTTPS sans chemin. En local, utilisez http://127.0.0.1:PORT." />
      {origin && <>
        <TextField label="Destination du webhook" value={origin + '/api/payments/webhook/stripe'} inputProps={{ readOnly: true }} />
        <TextField label="Variables Ã  renseigner sur lâ€™hÃ©bergement" multiline value={template} inputProps={{ readOnly: true, 'aria-label': 'ModÃ¨le Stripe' }} />
        <Button onClick={async () => {
          try { await navigator.clipboard.writeText(template); setCopied(true) }
          catch { document.querySelector<HTMLTextAreaElement>('textarea[aria-label="ModÃ¨le Stripe"]')?.select() }
        }}>{copied ? 'ModÃ¨le copiÃ©' : 'Copier le modÃ¨le'}</Button>
      </>}
      <Typography component="div" variant="body2"><ol>
        <li>Ouvrez le bac Ã  sable de la boutique dans Stripe. CrÃ©ez dans Workbench une destination pour votre compte, au format Snapshot. Pour un pack de gemmes, sÃ©lectionnez <code>checkout.session.completed</code> et <code>payment_intent.succeeded</code>.</li>
        <li>Copiez la destination HTTPS indiquÃ©e ci-dessus dans Stripe. Pour un serveur local, transfÃ©rez ces Ã©vÃ©nements avec Stripe CLI et utilisez le secret du relais.</li>
        <li>Renseignez la clÃ© secrÃ¨te de test et le secret de signature dans lâ€™environnement privÃ© du serveur. RedÃ©marrez votre instance de test pour charger ces variables.</li>
        <li>Choisissez ci-dessous si les nouveaux achats de gemmes doivent gÃ©nÃ©rer une facture. Le bonus de premier achat se rÃ¨gle dans Ã‰conomie.</li>
      </ol></Typography>
      {typeof settings.data?.stripe_paid_gem_invoices === 'boolean' && <FormControlLabel
        label="CrÃ©er une facture acquittÃ©e pour les nouveaux packs achetÃ©s"
        control={<Switch checked={settings.data.stripe_paid_gem_invoices}
          disabled={invoice.isPending || settings.isFetching}
          onChange={(_, checked) => invoice.mutate(checked)} />}
      />}
      {typeof settings.data?.stripe_gem_tax_inclusive === 'boolean' && <>
        <FormControlLabel label="Prix TTC des packs avec Stripe Tax"
          control={<Switch checked={settings.data.stripe_gem_tax_inclusive}
            disabled={tax.isPending || settings.isFetching}
            onChange={(_, checked) => tax.mutate(checked)} />} />
        <Typography variant="body2">Configurez d’abord le siège, les immatriculations et la catégorie fiscale des packs dans Stripe Tax. Checkout utilise l’adresse du joueur pour calculer la taxe incluse dans le prix. Ce réglage s’applique aux nouvelles commandes de gemmes via Checkout.</Typography>
      </>}
      {tax.isError && <Alert severity="error">Le serveur a refusé la modification du mode TTC.</Alert>}
      {invoice.isError && <Alert severity="error">Le serveur a refusÃ© la modification de la facturation.</Alert>}
      {expanded && !settings.isFetching && typeof settings.data?.stripe_paid_gem_invoices !== 'boolean' &&
        <Alert severity="warning">Le serveur ne fournit pas le rÃ©glage de facturation pour cette session.</Alert>}
      <Alert severity="info">Ce formulaire prÃ©pare le paramÃ©trage des achats ponctuels en sandbox. Les identifiants secrets restent sur lâ€™hÃ©bergement.</Alert>
    </Stack>
  </details>
}
