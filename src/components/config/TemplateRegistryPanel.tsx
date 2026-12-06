import { useState } from 'react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CircularProgress,
  List,
  ListItem,
  ListItemSecondaryAction,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from '@mui/material'

export interface RegistryHit {
  name: string
  kind: string
  version: string
  status: string
  file: string
  sha256: string
  family: string
  style: string
  theme: string
  ref: string
  tags: string[]
  experimental: boolean
}

export interface RegistrySearchFilters {
  q: string
  family: string
  style: string
  theme: string
}

interface TemplateRegistryPanelProps {
  defaultFamily: string
  canImportDraft: boolean
  onSearch: (filters: RegistrySearchFilters) => Promise<RegistryHit[]>
  onImportDraft: (hit: RegistryHit) => Promise<void>
}

export function TemplateRegistryPanel({
  defaultFamily,
  canImportDraft,
  onSearch,
  onImportDraft,
}: TemplateRegistryPanelProps) {
  const [query, setQuery] = useState('')
  const [family, setFamily] = useState(defaultFamily)
  const [style, setStyle] = useState('')
  const [theme, setTheme] = useState('')
  const [results, setResults] = useState<RegistryHit[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const search = async () => {
    setLoading(true)
    setError(null)
    try {
      setResults(await onSearch({ q: query, family, style, theme }))
    } catch (reason) {
      setResults([])
      setError(reason instanceof Error ? reason.message : 'Registre indisponible')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Typography variant="h6" gutterBottom>Registre UltOd</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Les modèles distants restent expérimentaux. Une importation crée uniquement un brouillon local.
        </Typography>

        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }}>
          <TextField size="small" label="Recherche" value={query} onChange={(event) => setQuery(event.target.value)} />
          <TextField size="small" label="Famille" value={family} onChange={(event) => setFamily(event.target.value)} />
          <TextField size="small" label="Style" value={style} onChange={(event) => setStyle(event.target.value)} />
          <TextField size="small" label="Thème" value={theme} onChange={(event) => setTheme(event.target.value)} />
          <Button variant="contained" onClick={search} disabled={loading}>Rechercher</Button>
        </Stack>

        {error && <Alert severity="error">{error}</Alert>}
        {loading ? <CircularProgress size={22} /> : (
          <List>
            {results.map((hit) => (
              <ListItem key={`${hit.file}@${hit.version}`} divider>
                <ListItemText
                  primary={`${hit.name} v${hit.version}`}
                  secondary={`${hit.family} · ${hit.kind} · ${hit.status} · ${hit.style || 'sans style'} · ${hit.theme || 'sans thème'}${hit.tags.length ? ` · ${hit.tags.join(' · ')}` : ''}`}
                />
                <ListItemSecondaryAction>
                  <Button
                    size="small"
                    disabled={!canImportDraft}
                    onClick={() => onImportDraft(hit)}
                  >
                    Importer en brouillon
                  </Button>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        )}
      </CardContent>
    </Card>
  )
}
