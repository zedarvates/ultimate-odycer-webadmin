import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Grid from '@mui/material/Grid'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { filterAddonCatalog } from './addonCatalogSearch'

import '../../i18n/addonRegistration'

interface AddonCatalogEntry {
  id: string
  name: string
  version: string
  publishedAt: string
  thumbnail: string
  stage: string
  summary: string
  searchAliases?: string[]
}

interface AddonCatalogCardsProps {
  entries: readonly AddonCatalogEntry[]
  search: string
  thumbnailUrl: (path: string) => string | undefined
  renderAction?: (id: string) => ReactNode
}

export default function AddonCatalogCards({ entries, search, thumbnailUrl, renderAction }: AddonCatalogCardsProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'fr'
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  const sortedEntries = [...entries].sort((left, right) =>
    right.publishedAt.localeCompare(left.publishedAt) || left.name.localeCompare(right.name, locale),
  )
  const results = filterAddonCatalog(sortedEntries, search, (entry) => [
    entry.name, entry.id, `v${entry.version}`, entry.summary, ...(entry.searchAliases ?? []),
  ])
  const emptyMessage = entries.length === 0
    ? t('addonRegistration.catalogEmpty')
    : t('addonRegistration.catalogNoResults')

  return (
    <Box component="section" aria-label={t('addonRegistration.catalogRegion')} sx={{ mb: 3 }}>
      <Typography component="h3" variant="h6" sx={{ mb: 1.5 }}>{t('addonRegistration.catalogTitle')}</Typography>
      {results.length === 0 ? (
        <Alert severity="info">{emptyMessage}</Alert>
      ) : (
        <Grid container spacing={1.5}>
          {results.map(({ id, name, version, publishedAt, thumbnail, stage, summary }) => (
            <Grid key={id} size={{ xs: 12, sm: 6, lg: 4 }}>
              <Box component="article" sx={{ border: '1px solid #25313a', borderRadius: 1, overflow: 'hidden', height: '100%' }}>
                <Box
                  component="img"
                  src={thumbnailUrl(thumbnail)}
                  alt=""
                  loading="lazy"
                  sx={{ display: 'block', width: '100%', height: 'auto', aspectRatio: '16 / 9', objectFit: 'cover', bgcolor: '#172537' }}
                />
                <Stack spacing={1.25} sx={{ p: 2 }}>
                  <Typography component="h4" variant="subtitle1" fontWeight={800}>{name}</Typography>
                  <Typography variant="body2">{summary}</Typography>
                  <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                    <Typography variant="caption"><bdi>v{version}</bdi></Typography>
                    <Typography variant="caption" component="time" dateTime={publishedAt}>
                      {t(stage === 'preview' ? 'addonRegistration.catalogPreviewDate' : 'addonRegistration.catalogPublishedDate', {
                        date: formatDate.format(new Date(publishedAt)),
                      })}
                    </Typography>
                  </Stack>
                  {renderAction?.(id)}
                </Stack>
              </Box>
            </Grid>
          ))}
        </Grid>
      )}
    </Box>
  )
}
