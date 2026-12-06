import { useId, useState } from 'react'
import type { MouseEvent } from 'react'
import { Button, IconButton, Menu, MenuItem } from '@mui/material'
import LanguageIcon from '@mui/icons-material/Language'
import { useTranslation } from 'react-i18next'
import { languages } from '../../i18n/config'

export default function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { i18n, t } = useTranslation()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const id = useId()
  const current = i18n.resolvedLanguage ?? 'fr'

  const trigger = {
    id,
    'aria-label': t('interface.language'),
    'aria-haspopup': 'menu' as const,
    'aria-expanded': Boolean(anchor),
    'aria-controls': anchor ? id + '-menu' : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget),
  }

  return <>
    {compact ? (
      <IconButton {...trigger} color="inherit" sx={{ width: 44, height: 44 }}>
        <LanguageIcon />
      </IconButton>
    ) : (
      <Button {...trigger} color="inherit" size="small" startIcon={<LanguageIcon />}>
        {current.toUpperCase()}
      </Button>
    )}
    <Menu id={id + '-menu'} anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
      slotProps={{ list: { 'aria-labelledby': id } }}>
      {languages.map(([code, name]) => (
        <MenuItem key={code} role="menuitemradio" aria-checked={code === current}
          selected={code === current} onClick={() => { setAnchor(null); void i18n.changeLanguage(code); }}>
          <bdi lang={code}>{name}</bdi>
        </MenuItem>
      ))}
    </Menu>
  </>
}
