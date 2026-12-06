import { Box, FormControl, InputLabel, NativeSelect, Typography } from '@mui/material'
import {
  WEATHER_PROFILES,
  type WeatherProfile,
} from '../../utils/planetBinding'

interface PlanetWeatherProfileEditorProps {
  value: WeatherProfile
  onChange: (profile: WeatherProfile) => void
}

export function PlanetWeatherProfileEditor({
  value,
  onChange,
}: PlanetWeatherProfileEditorProps) {
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
        Météo initiale
      </Typography>
      <FormControl fullWidth size="small">
        <InputLabel htmlFor="planet-weather-profile">Profil météo initial</InputLabel>
        <NativeSelect
          id="planet-weather-profile"
          value={value}
          onChange={event => onChange(event.target.value as WeatherProfile)}
        >
          {WEATHER_PROFILES.map(profile => (
            <option key={profile || 'automatic'} value={profile}>
              {profile ? profile.replaceAll('_', ' ') : 'Cycle automatique'}
            </option>
          ))}
        </NativeSelect>
      </FormControl>
      <Typography variant="caption" color="text.secondary">
        Le profil est forcé au démarrage de la planète primaire. Le cycle automatique laisse le système météo évoluer librement.
      </Typography>
    </Box>
  )
}
