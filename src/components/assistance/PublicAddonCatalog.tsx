import AddonCatalogCards from './AddonCatalogCards'
import catalog from './addon-catalog-public/index.json'

const thumbnails = import.meta.glob<string>('./addon-catalog-public/thumbnails/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
})

export default function PublicAddonCatalog({ search }: { search: string }) {
  return (
    <AddonCatalogCards
      entries={catalog.addons}
      search={search}
      thumbnailUrl={path => thumbnails[`./addon-catalog-public/${path}`]}
    />
  )
}
